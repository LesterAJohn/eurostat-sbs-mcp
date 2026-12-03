// Canonical endpoint-to-tool mapping for the Eurostat dissemination API.
//
// This module is the single source of truth shared by:
// - the service adapter (`listKnownEndpoints`),
// - the MCP tool registrations in `src/mcp/server.js`,
// - the reproducible inventory scripts (`npm run inventory:generate|check`),
// - the coverage tests in `tests/inventory.test.js`.
//
// Every operation below is grounded in the committed official OpenAPI
// snapshot `inventory/openapi/sdmx-rest.yaml` (see
// `inventory/openapi/PROVENANCE.md`). The Eurostat dissemination API is a
// public, read-only API: every documented operation uses HTTP GET and
// requires no upstream authentication.

export const EUROSTAT_API_SOURCE = {
  title: "Eurostat SDMX RESTful API",
  specVersion: "1.0",
  specFormat: "openapi-3.0.0",
  specPath: "inventory/openapi/sdmx-rest.yaml",
  specUrl: "https://ec.europa.eu/eurostat/api/dissemination/swagger-ui/sdmx-rest.yaml",
  specSha256: "8cc466bd116c92fa730e0069c836e8088502bc8be825d33a7b66993c4b4c16d5",
  retrievedAt: "2026-12-02",
  authentication: "none (public API)",
  servers: {
    main: "https://ec.europa.eu/eurostat/api/dissemination",
    comext: "https://ec.europa.eu/eurostat/api/comext/dissemination"
  }
};

// apiVersion values group operations by the Eurostat API family.
// classification is behavior-based: every documented operation is read-only.
export const EUROSTAT_ENDPOINTS = [
  {
    operationId: "sdmx21-data",
    method: "GET",
    path: "/sdmx/2.1/data/{flow}/{key}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_data",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Download data (full or filtered) for a dataflow following SDMX 2.1.",
    notes:
      "Optional format=TSV|SDMX-CSV|JSON query parameter is documented in the official SDMX 2.1 detailed guidelines (provenance: detailed-guidelines)."
  },
  {
    operationId: "sdmx30-data-full",
    method: "GET",
    path: "/sdmx/3.0/data/dataflow/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_data",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Download data for a dataflow following SDMX 3.0 (no series key).",
    notes: "Covered by eurostat_sdmx30_data when the optional key argument is omitted."
  },
  {
    operationId: "sdmx30-data-key",
    method: "GET",
    path: "/sdmx/3.0/data/dataflow/{agencyID}/{resourceID}/{version}/{key}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_data",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Download data for a dataflow and series key following SDMX 3.0.",
    notes: "Covered by eurostat_sdmx30_data when the optional key argument is provided."
  },
  {
    operationId: "sdmx21-dataflow",
    method: "GET",
    path: "/sdmx/2.1/dataflow/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_dataflow",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get dataflow definitions (dataset list / dataset metadata) following SDMX 2.1."
  },
  {
    operationId: "sdmx21-contentconstraint",
    method: "GET",
    path: "/sdmx/2.1/contentconstraint/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_contentconstraint",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get content constraints (valid dimension values) following SDMX 2.1."
  },
  {
    operationId: "sdmx21-datastructure",
    method: "GET",
    path: "/sdmx/2.1/datastructure/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_datastructure",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get data structure definitions (DSD) following SDMX 2.1."
  },
  {
    operationId: "sdmx21-conceptscheme",
    method: "GET",
    path: "/sdmx/2.1/conceptscheme/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_conceptscheme",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get concept schemes following SDMX 2.1."
  },
  {
    operationId: "sdmx21-codelist",
    method: "GET",
    path: "/sdmx/2.1/codelist/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_codelist",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get code lists (dimension values and labels) following SDMX 2.1."
  },
  {
    operationId: "sdmx30-structure-dataflow",
    method: "GET",
    path: "/sdmx/3.0/structure/dataflow/{agencyID}/{resourceID}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_dataflow",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get dataflow definitions following SDMX 3.0 (latest version).",
    notes: "Covered by eurostat_sdmx30_dataflow when the optional version argument is omitted."
  },
  {
    operationId: "sdmx30-structure-dataflow-version",
    method: "GET",
    path: "/sdmx/3.0/structure/dataflow/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_dataflow",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get a specific dataflow definition version following SDMX 3.0.",
    notes: "Covered by eurostat_sdmx30_dataflow when the optional version argument is provided."
  },
  {
    operationId: "sdmx30-structure-dataconstraint",
    method: "GET",
    path: "/sdmx/3.0/structure/dataconstraint/{agencyID}/{resourceID}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_dataconstraint",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get data constraints following SDMX 3.0 (latest version).",
    notes: "Covered by eurostat_sdmx30_dataconstraint when the optional version argument is omitted."
  },
  {
    operationId: "sdmx30-structure-dataconstraint-version",
    method: "GET",
    path: "/sdmx/3.0/structure/dataconstraint/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_dataconstraint",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get a specific data constraint version following SDMX 3.0.",
    notes: "Covered by eurostat_sdmx30_dataconstraint when the optional version argument is provided."
  },
  {
    operationId: "sdmx30-structure-datastructure",
    method: "GET",
    path: "/sdmx/3.0/structure/datastructure/{agencyID}/{resourceID}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_datastructure",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get data structure definitions following SDMX 3.0 (latest version).",
    notes: "Covered by eurostat_sdmx30_datastructure when the optional version argument is omitted."
  },
  {
    operationId: "sdmx30-structure-datastructure-version",
    method: "GET",
    path: "/sdmx/3.0/structure/datastructure/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_datastructure",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get a specific data structure definition version following SDMX 3.0.",
    notes: "Covered by eurostat_sdmx30_datastructure when the optional version argument is provided."
  },
  {
    operationId: "sdmx30-structure-conceptscheme",
    method: "GET",
    path: "/sdmx/3.0/structure/conceptscheme/{agencyID}/{resourceID}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_conceptscheme",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get concept schemes following SDMX 3.0 (latest version).",
    notes: "Covered by eurostat_sdmx30_conceptscheme when the optional version argument is omitted."
  },
  {
    operationId: "sdmx30-structure-conceptscheme-version",
    method: "GET",
    path: "/sdmx/3.0/structure/conceptscheme/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_conceptscheme",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get a specific concept scheme version following SDMX 3.0.",
    notes: "Covered by eurostat_sdmx30_conceptscheme when the optional version argument is provided."
  },
  {
    operationId: "sdmx30-structure-codelist",
    method: "GET",
    path: "/sdmx/3.0/structure/codelist/{agencyID}/{resourceID}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_codelist",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get code lists following SDMX 3.0 (latest version).",
    notes: "Covered by eurostat_sdmx30_codelist when the optional version argument is omitted."
  },
  {
    operationId: "sdmx30-structure-codelist-version",
    method: "GET",
    path: "/sdmx/3.0/structure/codelist/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 3.0",
    tool: "eurostat_sdmx30_codelist",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get a specific code list version following SDMX 3.0.",
    notes: "Covered by eurostat_sdmx30_codelist when the optional version argument is provided."
  },
  {
    operationId: "sdmx21-categoryscheme",
    method: "GET",
    path: "/sdmx/2.1/categoryscheme/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_categoryscheme",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get category schemes (navigation tree) following SDMX 2.1."
  },
  {
    operationId: "sdmx21-categorisation",
    method: "GET",
    path: "/sdmx/2.1/categorisation/{agencyID}/{resourceID}/{version}",
    apiVersion: "SDMX 2.1",
    tool: "eurostat_sdmx21_categorisation",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get categorisations (dataset-to-category links) following SDMX 2.1."
  },
  {
    operationId: "async-status",
    method: "GET",
    path: "/1.0/async/status/{uuid}",
    apiVersion: "ASYNC 1.0",
    tool: "eurostat_async_status",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Check the processing status of an asynchronous data extraction."
  },
  {
    operationId: "async-data",
    method: "GET",
    path: "/1.0/async/data/{uuid}",
    apiVersion: "ASYNC 1.0",
    tool: "eurostat_async_data",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Download the result of a completed asynchronous data extraction."
  },
  {
    operationId: "catalogue-dcat",
    method: "GET",
    path: "/catalogue/dcat/{agencyID}",
    apiVersion: "CATALOGUE",
    tool: "eurostat_catalogue_dcat",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get the DCAT-AP catalogue for an agency.",
    notes: "Covered by eurostat_catalogue_dcat when the optional extractionType argument is omitted."
  },
  {
    operationId: "catalogue-dcat-extraction",
    method: "GET",
    path: "/catalogue/dcat/{agencyID}/{extractionType}",
    apiVersion: "CATALOGUE",
    tool: "eurostat_catalogue_dcat",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get the DCAT-AP catalogue for an agency (FULL or UPDATES extraction).",
    notes: "Covered by eurostat_catalogue_dcat when the optional extractionType argument is provided."
  },
  {
    operationId: "catalogue-metabase",
    method: "GET",
    path: "/catalogue/metabase.txt.gz",
    apiVersion: "CATALOGUE",
    tool: "eurostat_catalogue_metabase",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Download the gzip metabase listing every dataset/dimension/value combination.",
    notes: "Large download; the tool gunzips and enforces the configured response size limit."
  },
  {
    operationId: "catalogue-rss",
    method: "GET",
    path: "/catalogue/rss/{language}/statistics-update.rss",
    apiVersion: "CATALOGUE",
    tool: "eurostat_catalogue_rss",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "RSS feed of dataset updates (en, fr or de)."
  },
  {
    operationId: "catalogue-toc-xsd",
    method: "GET",
    path: "/catalogue/toc/TableOfContent.xsd",
    apiVersion: "CATALOGUE",
    tool: "eurostat_catalogue_toc_schema",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "XML schema (XSD) of the table-of-contents XML format."
  },
  {
    operationId: "catalogue-toc-txt",
    method: "GET",
    path: "/catalogue/toc/txt",
    apiVersion: "CATALOGUE",
    tool: "eurostat_catalogue_toc_txt",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Tab-separated table of contents of all disseminated datasets."
  },
  {
    operationId: "catalogue-toc-xml",
    method: "GET",
    path: "/catalogue/toc/xml",
    apiVersion: "CATALOGUE",
    tool: "eurostat_catalogue_toc_xml",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "XML table of contents of all disseminated datasets."
  },
  {
    operationId: "statistics-data",
    method: "GET",
    path: "/statistics/1.0/data/{datasetCode}",
    apiVersion: "STATISTICS 1.0",
    tool: "eurostat_statistics_data",
    classification: "read-only",
    permissions: "public",
    status: "implemented",
    description: "Get dataset data in JSON-stat 2.0 with dimension filters (statistics API)."
  }
];

// Convenience tools that build on the documented operations above. They do
// not replace dedicated endpoint coverage; they are additive helpers.
export const EUROSTAT_CONVENIENCE_TOOLS = [
  {
    tool: "eurostat_sbs_datasets",
    buildsOn: ["catalogue-toc-txt"],
    classification: "read-only",
    description:
      "List Structural Business Statistics datasets by filtering the catalogue table of contents on SBS dataset code prefixes."
  }
];

export function listEndpointSummaries() {
  return EUROSTAT_ENDPOINTS.map(({ method, path, tool, apiVersion, description }) => ({
    method,
    path,
    tool,
    apiVersion,
    description
  }));
}

export function listServiceToolNames() {
  return [...new Set(EUROSTAT_ENDPOINTS.map((endpoint) => endpoint.tool))];
}
