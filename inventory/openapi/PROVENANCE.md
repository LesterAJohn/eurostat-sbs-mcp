# API Specification Provenance

## `sdmx-rest.yaml`

- Title: Eurostat SDMX RESTful API (consolidated Open API specification)
- Official source URL: https://ec.europa.eu/eurostat/api/dissemination/swagger-ui/sdmx-rest.yaml
- Online viewer: https://ec.europa.eu/eurostat/api/dissemination/swagger-ui
- Retrieved: 2026-12-02 (UTC)
- SHA-256: `8cc466bd116c92fa730e0069c836e8088502bc8be825d33a7b66993c4b4c16d5`
- Publisher: Eurostat, the statistical office of the European Union

This file is a verbatim snapshot of the official Eurostat consolidated
OpenAPI 3.0 specification for the dissemination API. It is committed so that
`npm run inventory:generate` and `npm run inventory:check` are reproducible
in CI without mutable live documentation downloads.

To refresh the snapshot:

```bash
curl -sSL -o inventory/openapi/sdmx-rest.yaml \
  "https://ec.europa.eu/eurostat/api/dissemination/swagger-ui/sdmx-rest.yaml"
shasum -a 256 inventory/openapi/sdmx-rest.yaml
npm run inventory:generate
```

Then update the SHA-256 and retrieval date above and commit the regenerated
inventory outputs together with the new snapshot.

## Supplementary documentation snapshots

- `docs/eurostat-api-introduction.html` — snapshot of
  https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-introduction
- `docs/structural-business-statistics.html` — snapshot of
  https://ec.europa.eu/eurostat/web/structural-business-statistics
- Retrieved: 2026-11-07 (see `API-DOCS.md`)

The optional `format` query parameter accepted by the SDMX 2.1 data endpoint
(`format=TSV|SDMX-CSV|JSON`) is documented in the official Eurostat
"API - Detailed guidelines - SDMX 2.1 API" online help rather than in the
consolidated OpenAPI snapshot; it is marked with `provenance:
"detailed-guidelines"` in the generated inventory.
