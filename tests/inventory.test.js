import assert from "node:assert/strict";
import test from "node:test";

import {
  buildInventory,
  parseSpecOperations,
  renderCoverageReport,
  renderInventoryJson,
  specSha256,
  validateInventory
} from "../scripts/inventory-lib.js";
import {
  EUROSTAT_API_SOURCE,
  EUROSTAT_ENDPOINTS,
  listServiceToolNames
} from "../src/services/eurostatEndpoints.js";
import { createMcpServer } from "../src/mcp/server.js";

function createServiceClientStub() {
  return {
    getConnectionInfo: () => ({}),
    listKnownEndpoints: () => [],
    async healthCheck() {
      return { status: 200 };
    },
    async request() {
      return { status: 200 };
    }
  };
}

test("committed spec snapshot matches the recorded official hash", () => {
  assert.equal(specSha256(), EUROSTAT_API_SOURCE.specSha256);
});

test("every official spec operation is mapped exactly once and vice versa", () => {
  const specOperations = parseSpecOperations();
  assert.ok(specOperations.length >= 30, "Expected the full official operation list");

  const specKeys = new Set(specOperations.map((op) => `${op.method} ${op.path}`));
  const mappedKeys = EUROSTAT_ENDPOINTS.map((op) => `${op.method} ${op.path}`);

  assert.equal(new Set(mappedKeys).size, mappedKeys.length, "Duplicate endpoint mappings");
  assert.equal(specKeys.size, mappedKeys.length, "Mapping must cover the full spec");
  for (const key of mappedKeys) {
    assert.ok(specKeys.has(key), `Mapped operation missing from the spec: ${key}`);
  }
});

test("inventory validation passes with no uncovered operations", () => {
  const inventory = buildInventory();
  const problems = validateInventory(inventory);
  assert.deepEqual(problems, []);
  assert.equal(inventory.totals.implementedOperations, inventory.totals.specOperations);
});

test("all documented operations are read-only public GETs", () => {
  for (const endpoint of EUROSTAT_ENDPOINTS) {
    assert.equal(endpoint.method, "GET", `${endpoint.operationId} must be GET`);
    assert.equal(endpoint.classification, "read-only");
    assert.equal(endpoint.permissions, "public");
  }
});

test("every mapped tool is registered on the MCP server", () => {
  const previous = process.env.MCP_ADMIN_AUTH_KEY;
  process.env.MCP_ADMIN_AUTH_KEY = "";
  try {
    const server = createMcpServer({
      name: "eurostat-sbs-mcp",
      version: "0.1.0",
      serviceClient: createServiceClientStub()
    });
    for (const toolName of listServiceToolNames()) {
      assert.ok(server._registeredTools[toolName], `Tool ${toolName} is not registered`);
    }
  } finally {
    if (previous === undefined) delete process.env.MCP_ADMIN_AUTH_KEY;
    else process.env.MCP_ADMIN_AUTH_KEY = previous;
  }
});

test("generated artifacts are deterministic for the current mapping", () => {
  const first = buildInventory();
  const second = buildInventory();
  assert.equal(renderInventoryJson(first), renderInventoryJson(second));
  assert.equal(renderCoverageReport(first), renderCoverageReport(second));
});
