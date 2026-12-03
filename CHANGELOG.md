# Changelog

## 0.1.0 — Initial release

Initial standalone release of `eurostat-sbs-mcp`, generated from the
[skeleton-mcp](https://github.com/LesterAJohn/skeleton-mcp) reference
application at commit `bfbf26a6939a3c3c387a34bd2461f1bb5d0b8eec`.

- Eurostat dissemination API service adapter (`src/services/eurostatService.js`)
  with validated `main`/`comext` base URLs, read-only method enforcement,
  bounded retries, timeouts, response-size limits, and gzip payload decoding.
- Dedicated MCP tools covering all 30 documented operations of the official
  consolidated OpenAPI specification (SDMX 2.1, SDMX 3.0, STATISTICS 1.0,
  CATALOGUE, ASYNC 1.0) plus the `eurostat_sbs_datasets` convenience
  discovery tool for Structural Business Statistics.
- Reproducible API inventory: committed official OpenAPI snapshot with
  provenance, `npm run inventory:generate` / `npm run inventory:check`, and
  generated `inventory/api-inventory.json` + `inventory/COVERAGE.md`.
- Inherited and preserved from the skeleton: stdio/HTTP transports with
  optional native TLS, multi-provider OAuth2 introspection and scope
  authorization, Vault-backed multi-user token index and token lifecycle
  tools, tenant/principal-scoped Postgres configuration, LangGraph agent
  with A2A, durable pg-boss worker and scheduling, deployment-time agent
  configuration tools, and local/external/production compose stacks.
- GitHub Actions workflow enforcing inventory freshness, the full test
  suite, and disposable-Postgres integration tests with a controlled local
  OpenAI-compatible inference server; version-controlled pre-push hook
  (`npm run setup:hooks`).
