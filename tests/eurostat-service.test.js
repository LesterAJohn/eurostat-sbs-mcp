import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { gzipSync } from "node:zlib";

import { EurostatServiceClient } from "../src/services/eurostatService.js";
import { EUROSTAT_ENDPOINTS, listServiceToolNames } from "../src/services/eurostatEndpoints.js";

async function startMockServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    requests.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams) });
    handler(req, res, url);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    baseUrl,
    requests,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

function createClient(baseUrl, overrides = {}) {
  return new EurostatServiceClient({
    baseUrl,
    comextBaseUrl: `${baseUrl}/comext`,
    timeoutMs: 2000,
    maxRetries: 1,
    retryBaseDelayMs: 10,
    retryMaxDelayMs: 50,
    ...overrides
  });
}

test("adapter validates base URLs and rejects unsupported servers", () => {
  assert.throws(() => new EurostatServiceClient({ baseUrl: "not a url" }), /valid URL/);
  assert.throws(() => new EurostatServiceClient({ baseUrl: "ftp://example.org" }), /http or https/);

  const client = new EurostatServiceClient({});
  assert.equal(client.baseUrl, "https://ec.europa.eu/eurostat/api/dissemination");
  assert.throws(() => client.resolveBaseUrl("other"), /main, comext/);
});

test("adapter rejects mutating methods because the upstream API is read-only", async () => {
  const client = createClient("http://127.0.0.1:9");
  await assert.rejects(
    client.request({ method: "POST", path: "/catalogue/toc/txt" }),
    (error) => error.status === 405 && /read-only/.test(error.message)
  );
});

test("statisticsData builds documented query parameters and parses JSON-stat", async () => {
  const mock = await startMockServer((req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ version: "2.0", class: "dataset", label: "test" }));
  });

  try {
    const client = createClient(mock.baseUrl);
    const result = await client.statisticsData({
      datasetCode: "sbs_ovw_act",
      lang: "en",
      filters: { geo: "FR", time: ["2020", "2021"] },
      lastTimePeriod: 2
    });

    assert.equal(result.status, 200);
    assert.equal(result.data.class, "dataset");
    const request = mock.requests[0];
    assert.equal(request.path, "/statistics/1.0/data/sbs_ovw_act");
    assert.equal(request.query.lang, "en");
    assert.equal(request.query.geo, "FR");
    assert.equal(request.query.time, "2020,2021");
    assert.equal(request.query.lastTimePeriod, "2");
  } finally {
    await mock.close();
  }
});

test("statisticsData rejects unsafe filter dimension codes", async () => {
  const client = createClient("http://127.0.0.1:9");
  await assert.rejects(
    client.statisticsData({ datasetCode: "sbs_ovw_act", filters: { "geo=FR&x": "1" } }),
    /Invalid filter dimension code/
  );
});

test("sdmx21Data and sdmx21Structure build documented paths", async () => {
  const mock = await startMockServer((req, res) => {
    res.setHeader("content-type", "application/xml");
    res.end("<message/>");
  });

  try {
    const client = createClient(mock.baseUrl);
    await client.sdmx21Data({
      flow: "sbs_ovw_act",
      startPeriod: "2019",
      endPeriod: "2021",
      lastNObservations: 1,
      format: "JSON"
    });
    assert.equal(mock.requests[0].path, "/sdmx/2.1/data/sbs_ovw_act/all");
    assert.equal(mock.requests[0].query.startPeriod, "2019");
    assert.equal(mock.requests[0].query.format, "JSON");

    await client.sdmx21Structure({ structureType: "codelist", resourceID: "NACE_R2" });
    assert.equal(mock.requests[1].path, "/sdmx/2.1/codelist/ESTAT/NACE_R2/latest");

    await assert.rejects(
      client.sdmx21Structure({ structureType: "unknown", resourceID: "X" }),
      /structureType must be one of/
    );
    await assert.rejects(client.sdmx21Data({ flow: "" }), /flow is required/);
    await assert.rejects(client.sdmx21Data({ flow: "a/b" }), /single path segment/);
  } finally {
    await mock.close();
  }
});

test("sdmx30Data builds component filters and optional key segment", async () => {
  const mock = await startMockServer((req, res) => {
    res.setHeader("content-type", "application/json");
    res.end("{}");
  });

  try {
    const client = createClient(mock.baseUrl);
    await client.sdmx30Data({
      resourceID: "sbs_ovw_act",
      c: { TIME_PERIOD: "ge:2020+le:2021", GEO: "FR" }
    });
    assert.equal(mock.requests[0].path, "/sdmx/3.0/data/dataflow/ESTAT/sbs_ovw_act/+");
    assert.equal(mock.requests[0].query["c[TIME_PERIOD]"], "ge:2020+le:2021");
    assert.equal(mock.requests[0].query["c[GEO]"], "FR");

    await client.sdmx30Data({ resourceID: "sbs_ovw_act", version: "1.0", key: "A.FR" });
    assert.equal(mock.requests[1].path, "/sdmx/3.0/data/dataflow/ESTAT/sbs_ovw_act/1.0/A.FR");

    await client.sdmx30Structure({ structureType: "codelist", resourceID: "NACE_R2" });
    assert.equal(mock.requests[2].path, "/sdmx/3.0/structure/codelist/ESTAT/NACE_R2");

    await client.sdmx30Structure({ structureType: "codelist", resourceID: "NACE_R2", version: "1.0" });
    assert.equal(mock.requests[3].path, "/sdmx/3.0/structure/codelist/ESTAT/NACE_R2/1.0");
  } finally {
    await mock.close();
  }
});

test("async and catalogue helpers target documented endpoints", async () => {
  const mock = await startMockServer((req, res, url) => {
    if (url.pathname === "/catalogue/metabase.txt.gz") {
      res.setHeader("content-type", "application/octet-stream");
      res.end(gzipSync(Buffer.from("sbs_ovw_act\tgeo\tFR\n")));
      return;
    }
    res.setHeader("content-type", "text/plain");
    res.end("ok");
  });

  try {
    const client = createClient(mock.baseUrl);
    const uuid = "123e4567-e89b-42d3-a456-426614174000";

    await client.asyncStatus({ uuid });
    assert.equal(mock.requests.at(-1).path, `/1.0/async/status/${uuid}`);

    await client.asyncData({ uuid });
    assert.equal(mock.requests.at(-1).path, `/1.0/async/data/${uuid}`);

    await client.catalogueDcat({ extractionType: "full" });
    assert.equal(mock.requests.at(-1).path, "/catalogue/dcat/ESTAT/FULL");
    await assert.rejects(client.catalogueDcat({ extractionType: "bogus" }), /FULL, UPDATES/);

    await client.catalogueRss({ language: "fr" });
    assert.equal(mock.requests.at(-1).path, "/catalogue/rss/fr/statistics-update.rss");
    await assert.rejects(client.catalogueRss({ language: "es" }), /en, fr, de/);

    await client.catalogueTocSchema();
    assert.equal(mock.requests.at(-1).path, "/catalogue/toc/TableOfContent.xsd");

    await client.catalogueTocXml();
    assert.equal(mock.requests.at(-1).path, "/catalogue/toc/xml");

    const metabase = await client.catalogueMetabase();
    assert.equal(metabase.data, "sbs_ovw_act\tgeo\tFR\n");
  } finally {
    await mock.close();
  }
});

test("comext server routing uses the comext base URL", async () => {
  const mock = await startMockServer((req, res) => {
    res.setHeader("content-type", "text/plain");
    res.end("ok");
  });

  try {
    const client = createClient(mock.baseUrl);
    await client.catalogueTocTxt({ lang: "en", server: "comext" });
    assert.equal(mock.requests.at(-1).path, "/comext/catalogue/toc/txt");
  } finally {
    await mock.close();
  }
});

test("listSbsDatasets filters the table of contents by SBS prefixes", async () => {
  const toc = [
    '"title"\t"code"\t"type"\t"last update of data"',
    '"Annual enterprise statistics"\t"SBS_OVW_ACT"\t"dataset"\t"2026-01-01"',
    '"GDP aggregates"\t"NAMA_10_GDP"\t"dataset"\t"2026-01-01"',
    '"SBS folder"\t"sbs"\t"folder"\t""',
    '"Historical SBS"\t"sbs_sc_ovw"\t"dataset"\t"2025-06-01"'
  ].join("\n");

  const mock = await startMockServer((req, res) => {
    res.setHeader("content-type", "text/plain");
    res.end(toc);
  });

  try {
    const client = createClient(mock.baseUrl);
    const result = await client.listSbsDatasets({});
    assert.equal(result.count, 2);
    assert.deepEqual(
      result.datasets.map((dataset) => dataset.code.toLowerCase()),
      ["sbs_ovw_act", "sbs_sc_ovw"]
    );
    await assert.rejects(client.listSbsDatasets({ prefixes: [] }), /at least one/);
  } finally {
    await mock.close();
  }
});

test("upstream errors propagate status and parsed body", async () => {
  const mock = await startMockServer((req, res) => {
    res.statusCode = 404;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "Dataset not found" }));
  });

  try {
    const client = createClient(mock.baseUrl);
    await assert.rejects(
      client.statisticsData({ datasetCode: "nope" }),
      (error) => error.status === 404 && error.response?.error === "Dataset not found"
    );
  } finally {
    await mock.close();
  }
});

test("bounded retries recover from transient 503 responses", async () => {
  let attempts = 0;
  const mock = await startMockServer((req, res) => {
    attempts += 1;
    if (attempts === 1) {
      res.statusCode = 503;
      res.end("busy");
      return;
    }
    res.setHeader("content-type", "text/plain");
    res.end("ok");
  });

  try {
    const client = createClient(mock.baseUrl);
    const result = await client.catalogueTocTxt({});
    assert.equal(result.status, 200);
    assert.equal(attempts, 2);
  } finally {
    await mock.close();
  }
});

test("responses over the configured size limit are rejected with guidance", async () => {
  const mock = await startMockServer((req, res) => {
    res.setHeader("content-type", "text/plain");
    res.end("x".repeat(2048));
  });

  try {
    const client = createClient(mock.baseUrl, { maxResponseBytes: 1024 });
    await assert.rejects(
      client.catalogueTocTxt({}),
      (error) => error.status === 413 && /asynchronous API/.test(error.message)
    );
  } finally {
    await mock.close();
  }
});

test("requests time out with an actionable 504 error", async () => {
  const mock = await startMockServer(() => {
    // Never respond.
  });

  try {
    const client = createClient(mock.baseUrl, { timeoutMs: 100, maxRetries: 0 });
    await assert.rejects(
      client.catalogueTocTxt({}),
      (error) => error.status === 504 && /timed out/.test(error.message)
    );
  } finally {
    await mock.close();
  }
});

test("endpoint summaries expose every documented operation", () => {
  const client = new EurostatServiceClient({});
  const endpoints = client.listKnownEndpoints();
  assert.equal(endpoints.length, EUROSTAT_ENDPOINTS.length);
  assert.ok(listServiceToolNames().every((tool) => endpoints.some((endpoint) => endpoint.tool === tool)));
  const info = client.getConnectionInfo();
  assert.equal(info.authMode, "none");
  assert.ok(info.apiSource.specUrl.includes("ec.europa.eu"));
});
