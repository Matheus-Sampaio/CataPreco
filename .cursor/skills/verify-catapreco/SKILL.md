---
name: verify-catapreco
description: Run the CataPreço tracker API against an isolated database with a synthetic product.
---

From the repository root, run `node verification/run-smoke.mjs` with Docker Compose running. The command builds the web and schema images, starts an isolated PostgreSQL instance, then runs the tracker journey through the actual HTTP API.

The journey must reject unauthenticated product reads, register a test user, create a synthetic product with a price target, reject a duplicate and list exactly the saved product. The script prints the result and removes the temporary Compose project and data volume. On failure, capture the output and the reported database, migration and web logs.

The Compose network is internal and the workflow has no worker, marketplace access or notification delivery. Run `npm test` for workspace unit tests; that command does not replace the API journey.
