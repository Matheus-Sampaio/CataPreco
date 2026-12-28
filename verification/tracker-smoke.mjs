import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const baseUrl = 'http://web:3000';

async function request(path, { cookie, body, method = 'GET' } = {}) {
  const headers = new Headers();
  if (cookie) headers.set('cookie', cookie);
  if (body) headers.set('content-type', 'application/json');
  return fetch(baseUrl + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(3000),
  });
}

const readyBy = Date.now() + 60_000;
let anonymous;
while (!anonymous && Date.now() < readyBy) {
  anonymous = await request('/api/products').catch(() => undefined);
  if (!anonymous) await delay(500);
}
assert.equal(anonymous?.status, 401, 'The running app must reject unauthenticated product access.');

const register = await request('/api/auth/register', {
  method: 'POST',
  body: { email: 'tracker@example.invalid', password: 'fixture-password', name: 'Fixture User' },
});
assert.equal(register.status, 200);
const session = register.headers.getSetCookie()[0]?.split(';', 1)[0];
assert.ok(session, 'Registration must create a session cookie.');

const empty = await request('/api/products', { cookie: session });
assert.equal(empty.status, 200);
assert.deepEqual((await empty.json()).products, []);

const body = { url: 'https://shop.example.invalid/products/fixture', targetCents: 12990 };
const create = await request('/api/products', { method: 'POST', cookie: session, body });
assert.equal(create.status, 201);
const { product } = await create.json();
assert.ok(product.id);
assert.equal(product.url, body.url);
assert.equal(product.targetCents, body.targetCents);
assert.equal(product.status, 'extracting');

const duplicate = await request('/api/products', { method: 'POST', cookie: session, body });
assert.equal(duplicate.status, 409);
const after = await request('/api/products', { cookie: session });
assert.equal(after.status, 200);
assert.deepEqual((await after.json()).products.map(({ id, targetCents }) => ({ id, targetCents })), [
  { id: product.id, targetCents: body.targetCents },
]);
console.log('Tracker API verified: registration, product creation, duplicate rejection and persisted listing.');
