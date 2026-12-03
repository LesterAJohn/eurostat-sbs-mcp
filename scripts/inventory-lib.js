// Shared helpers for the reproducible API inventory.
//
// The committed official OpenAPI snapshot (inventory/openapi/sdmx-rest.yaml)
// is parsed with a minimal purpose-built reader (paths + methods only) so the
// check does not depend on a YAML library. The endpoint-to-tool mapping in
// src/services/eurostatEndpoints.js is the single source of truth used by the
// adapter, the MCP tool catalog, and the generated inventory artifacts.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  EUROSTAT_API_SOURCE,
  EUROSTAT_CONVENIENCE_TOOLS,
  EUROSTAT_ENDPOINTS
} from "../src/services/eurostatEndpoints.js";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const specPath = path.join(repoRoot, EUROSTAT_API_SOURCE.specPath);
export const inventoryJsonPath = path.join(repoRoot, "inventory", "api-inventory.json");
export const coverageReportPath = path.join(repoRoot, "inventory", "COVERAGE.md");

const TEST_MAPPING = {
  default: ["tests/eurostat-service.test.js", "tests/inventory.test.js"],
  "statistics-data": [
    "tests/eurostat-service.test.js",
    "tests/server.integration.test.js",
    "tests/inventory.test.js"
  ],
  "sdmx21-data": [
    "tests/eurostat-service.test.js",
    "tests/server.integration.test.js",
    "tests/inventory.test.js"
  ],
  "catalogue-toc-txt": [
    "tests/eurostat-service.test.js",
    "tests/server.integration.test.js",
    "tests/inventory.test.js"
  ]
};

export function readSpec() {
  return readFileSync(specPath, "utf8");
}

export function specSha256() {
  return createHash("sha256").update(readSpec()).digest("hex");
}

// Minimal OpenAPI path/method extraction for this specific document shape:
// top-level `paths:` entries are indented with two spaces and HTTP methods
// with four.
export function parseSpecOperations(specText = readSpec()) {
  const operations = [];
  const lines = specText.split("\n");
  let inPaths = false;
  let currentPath = null;

  for (const line of lines) {
    if (/^paths:\s*$/.test(line)) {
      inPaths = true;
      continue;
    }
    if (inPaths && /^[A-Za-z]/.test(line)) {
      inPaths = false;
    }
    if (!inPaths) {
      continue;
    }
    const pathMatch = line.match(/^ {2}(\/[^\s:]*):\s*$/);
    if (pathMatch) {
      currentPath = pathMatch[1];
      continue;
    }
    const methodMatch = line.match(/^ {4}(get|put|post|delete|options|head|patch|trace):\s*$/);
    if (methodMatch && currentPath) {
      operations.push({ method: methodMatch[1].toUpperCase(), path: currentPath });
    }
  }

  return operations;
}

export function buildInventory() {
  const checkedSha256 = specSha256();
  const specOperations = parseSpecOperations();

  const operations = EUROSTAT_ENDPOINTS.map((endpoint) => ({
    operationId: endpoint.operationId,
    apiVersion: endpoint.apiVersion,
    method: endpoint.method,
    path: endpoint.path,
    tool: endpoint.tool,
    classification: endpoint.classification,
    permissions: endpoint.permissions,
    status: endpoint.status,
    description: endpoint.description,
    ...(endpoint.notes ? { notes: endpoint.notes } : {}),
    tests: TEST_MAPPING[endpoint.operationId] ?? TEST_MAPPING.default
  })).sort((a, b) =>
    a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path)
  );

  return {
    source: {
      ...EUROSTAT_API_SOURCE,
      checkedSha256
    },
    totals: {
      specOperations: specOperations.length,
      documentedOperations: operations.length,
      implementedOperations: operations.filter((operation) => operation.status === "implemented")
        .length,
      distinctServiceTools: new Set(operations.map((operation) => operation.tool)).size
    },
    operations,
    convenienceTools: EUROSTAT_CONVENIENCE_TOOLS,
    specOperations
  };
}

export function validateInventory(inventory) {
  const problems = [];
  const specKeys = new Set(
    inventory.specOperations.map((operation) => `${operation.method} ${operation.path}`)
  );
  const mappedKeys = new Set();

  if (inventory.source.checkedSha256 !== EUROSTAT_API_SOURCE.specSha256) {
    problems.push(
      `Spec snapshot hash mismatch: expected ${EUROSTAT_API_SOURCE.specSha256} (recorded in src/services/eurostatEndpoints.js) but ${EUROSTAT_API_SOURCE.specPath} hashes to ${inventory.source.checkedSha256}. Update the recorded hash and regenerate the inventory.`
    );
  }

  for (const operation of inventory.operations) {
    const key = `${operation.method} ${operation.path}`;
    if (mappedKeys.has(key)) {
      problems.push(`Duplicate inventory mapping for ${key}`);
    }
    mappedKeys.add(key);
    if (!specKeys.has(key)) {
      problems.push(`Inventory operation not present in the official spec snapshot: ${key}`);
    }
    if (!/^[a-z][a-z0-9_]*$/.test(operation.tool)) {
      problems.push(`Invalid tool name for ${key}: ${operation.tool}`);
    }
    if (operation.status !== "implemented") {
      problems.push(
        `Uncovered required operation (status=${operation.status}): ${key}. Exclusions require explicit user approval.`
      );
    }
    if (!Array.isArray(operation.tests) || operation.tests.length === 0) {
      problems.push(`Missing test mapping for ${key}`);
    }
  }

  for (const key of specKeys) {
    if (!mappedKeys.has(key)) {
      problems.push(`Official spec operation has no inventory mapping: ${key}`);
    }
  }

  return problems;
}

export function renderInventoryJson(inventory) {
  return `${JSON.stringify(inventory, null, 2)}\n`;
}

export function renderCoverageReport(inventory) {
  const lines = [
    "# Eurostat Dissemination API — Endpoint-to-Tool Coverage",
    "",
    "Generated by `npm run inventory:generate`. Do not edit manually.",
    "",
    `- Source: [${inventory.source.title}](${inventory.source.specUrl}) (OpenAPI ${inventory.source.specVersion})`,
    `- Committed snapshot: \`${inventory.source.specPath}\` (SHA-256 \`${inventory.source.specSha256}\`, retrieved ${inventory.source.retrievedAt})`,
    `- Upstream authentication: ${inventory.source.authentication}`,
    `- Servers: main \`${inventory.source.servers.main}\`, comext \`${inventory.source.servers.comext}\``,
    "",
    `**Coverage: ${inventory.totals.implementedOperations}/${inventory.totals.specOperations} documented operations implemented (${inventory.totals.distinctServiceTools} dedicated service tools). No approved exclusions.**`,
    "",
    "| API | Method | Path | Tool | Classification | Permissions | Status | Tests |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |"
  ];

  for (const operation of inventory.operations) {
    lines.push(
      `| ${operation.apiVersion} | ${operation.method} | \`${operation.path}\` | \`${operation.tool}\` | ${operation.classification} | ${operation.permissions} | ${operation.status} | ${operation.tests.map((test) => `\`${test}\``).join(", ")} |`
    );
  }

  lines.push(
    "",
    "## Convenience tools (additive, do not replace endpoint coverage)",
    "",
    "| Tool | Builds on | Classification | Description |",
    "| --- | --- | --- | --- |"
  );
  for (const tool of inventory.convenienceTools) {
    lines.push(
      `| \`${tool.tool}\` | ${tool.buildsOn.map((id) => `\`${id}\``).join(", ")} | ${tool.classification} | ${tool.description} |`
    );
  }

  lines.push(
    "",
    "## Notes",
    "",
    "- Every documented operation is a public, unauthenticated HTTP GET; behavior-based classification is read-only for all operations.",
    "- Non-callable entries: none. Callbacks: none. Deprecated operations: none documented in the snapshot.",
    "- The SDMX 2.1 data `format` query parameter (TSV, SDMX-CSV, JSON) is documented in the official detailed guidelines rather than the OpenAPI snapshot (provenance: detailed-guidelines).",
    "- Large extractions can exceed the configured response size limit; use the ASYNC operations (`eurostat_async_status`, `eurostat_async_data`) for bulk downloads.",
    ""
  );

  return lines.join("\n");
}
