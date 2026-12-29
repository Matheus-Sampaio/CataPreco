# CataPreço

CataPreço is a self-hosted price tracker for Brazilian and international marketplaces. Add a product URL to track prices and availability over time, compare offers from other stores, and receive alerts for price drops, target prices, or restocks.

- Track price history and compare matched offers across stores.
- Search for alternatives by specification and exclude unwanted terms.
- Estimate Brazilian import costs when the listing has enough information.
- Send alerts through Telegram, Discord, Pushover, ntfy, or Gotify.
- Manage accounts and public registration from the admin interface.

## Run with Docker Compose

With Docker and Docker Compose installed, clone the repository:

```sh
git clone https://github.com/Matheus-Sampaio/CataPreco.git
cd CataPreco
cp .env.example .env
```

On PowerShell, use `Copy-Item .env.example .env` for the last step. Set a strong `DB_PASSWORD` in `.env`, then start the web app and worker with their dependencies:

```sh
docker compose up -d --build web worker
```

Open [localhost:3000](http://localhost:3000) and register. The first account on a fresh database becomes the administrator. The worker checks tracked products and delivers configured alerts. To stop the stack and retain its database volume, run `docker compose down`.

See [the example environment file](.env.example) for optional services and settings. AI providers can be configured from the app's settings.

## Develop locally

Use Node.js 22 and npm, matching the web container. Create an empty PostgreSQL 16 database for development and set `DATABASE_URL` to its connection string in the shell running these commands. `db:push` applies the Prisma schema to that database.

```sh
npm ci
npm run db:generate
npm run db:push
npm run dev:web
```

The dev server runs on port 3000. For background price checks, run `npm run dev:worker` in a second terminal with the same database URL. To exercise the tracker without external services, use the smoke test below.

## Run tests

After installing dependencies, run the workspace unit tests:

```sh
npm test
```

Run the repeatable HTTP smoke test with Docker Compose available:

```sh
node verification/run-smoke.mjs
```

The smoke test starts the real web app and a disposable PostgreSQL database on an internal network. It checks account registration, product creation with a target price, duplicate rejection, and the saved product list. It does not start the worker, call marketplaces, or send alerts. The command removes the test containers and database when it finishes. See the [verification guide](.cursor/skills/verify-catapreco/SKILL.md) for the expected results and failure logs.

## Repository layout

| Path | Purpose |
| --- | --- |
| `apps/web` | Next.js dashboard and HTTP API |
| `apps/worker` | Background extraction, offer discovery, and price checks |
| `packages/core` | Pricing, product matching, import estimates, and alert rules |
| `packages/scraper` | Listing extractors and search adapters |
| `packages/db` | Prisma schema and PostgreSQL client |

Marketplace coverage varies by store and listing. Follow the sites' terms of use and robots.txt when configuring checks.

## License

[MIT](LICENSE).
