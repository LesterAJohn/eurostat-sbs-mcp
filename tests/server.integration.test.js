import assert from "node:assert/strict";
import test from "node:test";

import { createMcpServer } from "../src/mcp/server.js";
import { listServiceToolNames } from "../src/services/eurostatEndpoints.js";

function setEnv(updates) {
  const previous = {};
  for (const [key, value] of Object.entries(updates)) {
    previous[key] = process.env[key];
    if (value === undefined || value === null) {
      delete process.env[key];
    } else {
      process.env[key] = String(value);
    }
  }

  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}

function createServiceClientMock() {
  const calls = {
    request: 0,
    sdmx21Data: [],
    sdmx21Structure: [],
    sdmx30Data: [],
    sdmx30Structure: [],
    statisticsData: [],
    listSbsDatasets: [],
    asyncStatus: [],
    catalogue: []
  };

  const client = {
    getConnectionInfo() {
      return {
        baseUrl: "https://ec.europa.eu/eurostat/api/dissemination",
        comextBaseUrl: "https://ec.europa.eu/eurostat/api/comext/dissemination",
        authMode: "none"
      };
    },
    listKnownEndpoints() {
      return [{ method: "GET", path: "/statistics/1.0/data/{datasetCode}", tool: "eurostat_statistics_data" }];
    },
    async healthCheck() {
      return { status: 200, data: "<xs:schema/>" };
    },
    async request(payload) {
      calls.request += 1;
      return { status: 200, ...payload };
    },
    async sdmx21Data(args) {
      calls.sdmx21Data.push(args);
      return { status: 200, path: "/sdmx/2.1/data", data: {} };
    },
    async sdmx21Structure(args) {
      calls.sdmx21Structure.push(args);
      return { status: 200, path: `/sdmx/2.1/${args.structureType}`, data: {} };
    },
    async sdmx30Data(args) {
      calls.sdmx30Data.push(args);
      return { status: 200, path: "/sdmx/3.0/data", data: {} };
    },
    async sdmx30Structure(args) {
      calls.sdmx30Structure.push(args);
      return { status: 200, path: `/sdmx/3.0/structure/${args.structureType}`, data: {} };
    },
    async asyncStatus(args) {
      calls.asyncStatus.push(args);
      return { status: 200, data: { status: "AVAILABLE" } };
    },
    async asyncData(args) {
      calls.asyncStatus.push(args);
      return { status: 200, data: "payload" };
    },
    async catalogueDcat(args) {
      calls.catalogue.push({ kind: "dcat", ...args });
      return { status: 200, data: "<rdf/>" };
    },
    async catalogueMetabase(args) {
      calls.catalogue.push({ kind: "metabase", ...args });
      return { status: 200, data: "dataset\tdim\tvalue" };
    },
    async catalogueRss(args) {
      calls.catalogue.push({ kind: "rss", ...args });
      return { status: 200, data: "<rss/>" };
    },
    async catalogueTocSchema(args) {
      calls.catalogue.push({ kind: "toc-schema", ...args });
      return { status: 200, data: "<xs:schema/>" };
    },
    async catalogueTocTxt(args) {
      calls.catalogue.push({ kind: "toc-txt", ...args });
      return { status: 200, data: '"title"\t"code"\t"type"' };
    },
    async catalogueTocXml(args) {
      calls.catalogue.push({ kind: "toc-xml", ...args });
      return { status: 200, data: "<tree/>" };
    },
    async statisticsData(args) {
      calls.statisticsData.push(args);
      return { status: 200, data: { version: "2.0", class: "dataset" } };
    },
    async listSbsDatasets(args) {
      calls.listSbsDatasets.push(args);
      return { status: 200, count: 1, datasets: [{ code: "sbs_ovw_act" }] };
    }
  };

  return { client, calls };
}

async function invokeTool(server, name, args = {}) {
  const registeredTools = server._registeredTools;
  assert.ok(registeredTools[name], `Expected tool ${name} to be registered`);
  const result = await registeredTools[name].handler(args);
  const payload = JSON.parse(result.content[0].text);
  return { result, payload };
}

test("service_health_check returns ok", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const { payload } = await invokeTool(server, "service_health_check");

    assert.equal(payload.ok, true);
    assert.equal(payload.status, 200);
    assert.equal(payload.data.status, 200);
  } finally {
    restoreEnv();
  }
});

test("every documented endpoint tool is registered", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    for (const toolName of listServiceToolNames()) {
      assert.ok(
        server._registeredTools[toolName],
        `Expected documented endpoint tool ${toolName} to be registered`
      );
    }
    assert.ok(server._registeredTools.eurostat_sbs_datasets, "Expected SBS convenience tool");
  } finally {
    restoreEnv();
  }
});

test("eurostat data and discovery tools delegate to the service client", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "" });

  try {
    const { client, calls } = createServiceClientMock();
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const statistics = await invokeTool(server, "eurostat_statistics_data", {
      datasetCode: "sbs_ovw_act",
      lang: "en",
      filters: { geo: "FR", time: "2021" }
    });
    assert.equal(statistics.payload.ok, true);
    assert.equal(calls.statisticsData.length, 1);
    assert.deepEqual(calls.statisticsData[0].filters, { geo: "FR", time: "2021" });

    const sdmx21 = await invokeTool(server, "eurostat_sdmx21_data", {
      flow: "sbs_ovw_act",
      lastNObservations: 1,
      format: "JSON"
    });
    assert.equal(sdmx21.payload.ok, true);
    assert.equal(calls.sdmx21Data.length, 1);
    assert.equal(calls.sdmx21Data[0].flow, "sbs_ovw_act");

    const codelist = await invokeTool(server, "eurostat_sdmx21_codelist", {
      resourceID: "NACE_R2"
    });
    assert.equal(codelist.payload.ok, true);
    assert.equal(calls.sdmx21Structure.at(-1).structureType, "codelist");

    const dsd30 = await invokeTool(server, "eurostat_sdmx30_datastructure", {
      resourceID: "SBS_OVW_ACT"
    });
    assert.equal(dsd30.payload.ok, true);
    assert.equal(calls.sdmx30Structure.at(-1).structureType, "datastructure");

    const data30 = await invokeTool(server, "eurostat_sdmx30_data", {
      resourceID: "sbs_ovw_act",
      c: { TIME_PERIOD: "ge:2020" }
    });
    assert.equal(data30.payload.ok, true);
    assert.deepEqual(calls.sdmx30Data[0].c, { TIME_PERIOD: "ge:2020" });

    const sbs = await invokeTool(server, "eurostat_sbs_datasets", {});
    assert.equal(sbs.payload.ok, true);
    assert.equal(sbs.payload.data.datasets[0].code, "sbs_ovw_act");
  } finally {
    restoreEnv();
  }
});

test("eurostat read-only tools do not require authorizationKey even when admin key is configured", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "super-secret" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const { payload } = await invokeTool(server, "eurostat_catalogue_toc_txt", { lang: "en" });
    assert.equal(payload.ok, true);
  } finally {
    restoreEnv();
  }
});

test("generic service_api_request gates mutating methods behind authorizationKey", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "super-secret" });

  try {
    const { client, calls } = createServiceClientMock();
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const read = await invokeTool(server, "service_api_request", {
      method: "GET",
      path: "/catalogue/toc/txt",
      query: { lang: "en" }
    });
    assert.equal(read.payload.ok, true);
    assert.equal(calls.request, 1);

    const unauthorized = await invokeTool(server, "service_api_request", {
      method: "POST",
      path: "/catalogue/toc/txt"
    });
    assert.equal(unauthorized.result.isError, true);
    assert.equal(unauthorized.payload.status, 401);
    assert.equal(calls.request, 1);

    const authorized = await invokeTool(server, "service_api_request", {
      method: "POST",
      path: "/catalogue/toc/txt",
      authorizationKey: "super-secret"
    });
    assert.equal(authorized.payload.ok, true);
    assert.equal(calls.request, 2);
  } finally {
    restoreEnv();
  }
});

test("service_query_suggestion returns tool schemas and recommended flow", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const { payload } = await invokeTool(server, "service_query_suggestion", {
      intent: "discover SBS datasets and read business statistics data",
      method: "get",
      path: "statistics/1.0/data/sbs_ovw_act"
    });

    assert.equal(payload.ok, true);
    assert.equal(payload.status, 200);
    assert.equal(Array.isArray(payload.data.recommendedOrder), true);
    assert.equal(Array.isArray(payload.data.toolSchemas), true);
    assert.equal(payload.data.summary.operationIsMutating, false);

    const recommendedTools = payload.data.recommendedOrder.map((item) => item.tool);
    assert.ok(recommendedTools.includes("service_connection_info"));
    assert.ok(recommendedTools.includes("service_health_check"));
    assert.ok(recommendedTools.includes("eurostat_statistics_data"));

    const schemaTools = payload.data.toolSchemas.map((item) => item.name);
    assert.ok(schemaTools.includes("service_connection_info"));
    assert.ok(schemaTools.includes("service_scope_info"));
    assert.ok(schemaTools.includes("service_list_endpoints"));
    assert.ok(schemaTools.includes("service_health_check"));
    assert.ok(schemaTools.includes("service_api_request"));
    for (const toolName of listServiceToolNames()) {
      assert.ok(schemaTools.includes(toolName), `Expected ${toolName} in tool schema catalog`);
    }
    assert.ok(schemaTools.includes("eurostat_sbs_datasets"));
  } finally {
    restoreEnv();
  }
});

test("service_query_suggestion flags mutating operations when admin auth is enabled", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "super-secret" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const { payload } = await invokeTool(server, "service_query_suggestion", {
      operationType: "mutate",
      method: "patch",
      path: "/statistics/1.0/data/sbs_ovw_act"
    });

    assert.equal(payload.ok, true);
    assert.equal(payload.data.summary.operationIsMutating, true);
    assert.equal(payload.data.summary.adminAuthorizationKeyRequired, true);
    assert.ok(
      payload.data.safetyChecks.some((check) => check.includes("read-only")),
      "Expected read-only upstream warning in safety checks"
    );
  } finally {
    restoreEnv();
  }
});
