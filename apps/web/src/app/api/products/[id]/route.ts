import { NextResponse } from "next/server";
import { prisma } from "@catapreco/db";
import { computeSavings, hasNegativeSpec } from "@catapreco/core";
import { getSessionUser } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  const { id } = await params;

  const product = await prisma.product.findFirst({
    where: { id, userId: user.id },
    include: { listings: { orderBy: { priceCents: "asc" } } },
  });
  if (!product) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  return NextResponse.json({ product });
}

export async function PATCH(req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    targetCents?: number | null;
    intervalMin?: number;
    title?: string;
    dropAbsCents?: number | null;
    dropPct?: number | null;
    flexBrands?: boolean;
    specTokens?: string[];
    negativeSpecs?: string[];
  };

  const owned = await prisma.product.findFirst({ where: { id, userId: user.id } });
  if (!owned) return NextResponse.json({ error: "não encontrado" }, { status: 404 });

  const clean = (xs: string[]) => xs.map((t) => t.toLowerCase().trim()).filter((t) => t.length >= 2);
  // specs mudaram → re-busca exata + flex (PATCHes chegam agrupados pelo debounce da UI)
  const specsTouched = body.specTokens !== undefined || body.negativeSpecs !== undefined
    || (body.flexBrands !== undefined && body.flexBrands !== owned.flexBrands);

  // spec negativa nova → remove agora as listings já salvas que a batem
  // (nunca a primária: a URL que o usuário colou fica, marcada com badge)
  let removedListings = 0;
  if (body.negativeSpecs !== undefined) {
    const negs = clean(body.negativeSpecs);
    if (negs.length > 0) {
      const listed = await prisma.listing.findMany({
        where: { productId: id, isPrimary: false },
        select: { id: true, title: true },
      });
      const bad = listed.filter((l) => l.title && hasNegativeSpec(l.title, negs));
      if (bad.length > 0) {
        await prisma.listing.deleteMany({ where: { id: { in: bad.map((l) => l.id) } } });
        removedListings = bad.length;
      }
    }
  }

  const product = await prisma.product.update({
    where: { id },
    data: {
      ...(body.targetCents !== undefined ? { targetCents: body.targetCents } : {}),
      ...(body.intervalMin ? { intervalMin: body.intervalMin } : {}),
      ...(body.title ? { title: body.title } : {}),
      ...(body.dropAbsCents !== undefined ? { dropAbsCents: body.dropAbsCents } : {}),
      ...(body.dropPct !== undefined ? { dropPct: body.dropPct } : {}),
      ...(body.flexBrands !== undefined ? { flexBrands: body.flexBrands } : {}),
      ...(body.specTokens !== undefined ? { specTokens: clean(body.specTokens) } : {}),
      ...(body.negativeSpecs !== undefined ? { negativeSpecs: clean(body.negativeSpecs) } : {}),
      ...(specsTouched
        ? {
            lastFlexSearchAt: null,
            searchedAt: null,
            // produto ativo volta pra "searching" pra re-rodar a busca exata já
            ...(owned.status === "active" ? { status: "searching" } : {}),
          }
        : {}),
    },
  });
  return NextResponse.json({ product, removedListings });
}

/** Remove flow: "bought" (records savings) or "dismissed". */
export async function DELETE(req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    resolution?: "bought" | "dismissed" | "purge";
    paidCents?: number;
  };

  const product = await prisma.product.findFirst({
    where: { id, userId: user.id },
    include: { listings: { orderBy: { priceCents: "asc" } } },
  });
  if (!product) return NextResponse.json({ error: "não encontrado" }, { status: 404 });

  // exclusão definitiva: some com TUDO (ofertas, pontos, checks, compras ligadas)
  if (body.resolution === "purge") {
    await prisma.$transaction([
      prisma.purchase.deleteMany({ where: { productId: id } }),
      prisma.product.delete({ where: { id } }), // listings/pontos/checks caem em cascade
    ]);
    return NextResponse.json({ ok: true, purged: true });
  }
  if (body.resolution === "bought") {
    if (!body.paidCents || body.paidCents <= 0) {
      return NextResponse.json({ error: "informe quanto pagou" }, { status: 400 });
    }
    const reference = product.minPriceCents ?? product.listings[0]?.priceCents ?? body.paidCents;
    const savedCents = computeSavings(reference, body.paidCents);
    const purchase = await prisma.purchase.create({
      data: {
        userId: user.id,
        productId: product.id,
        paidCents: body.paidCents,
        referenceCents: reference,
        savedCents,
      },
    });
    await prisma.product.update({ where: { id }, data: { status: "archived_bought" } });
    return NextResponse.json({ ok: true, purchase });
  }

  await prisma.product.update({ where: { id }, data: { status: "archived_dismissed" } });
  return NextResponse.json({ ok: true });
}
