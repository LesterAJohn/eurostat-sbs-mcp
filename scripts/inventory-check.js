// Verify that the committed inventory artifacts are fresh, complete and
// consistent with the official OpenAPI snapshot and the endpoint-to-tool
// mapping. Fails on stale output, missing/duplicate mappings, invalid tool
// names, or uncovered required operations.

import { readFileSync } from "node:fs";
import {
  buildInventory,
  coverageReportPath,
  inventoryJsonPath,
  renderCoverageReport,
  renderInventoryJson,
  validateInventory
} from "./inventory-lib.js";

const inventory = buildInventory();
const problems = validateInventory(inventory);

function compareArtifact(path, expected, label) {
  let actual;
  try {
    actual = readFileSync(path, "utf8");
  } catch {
    problems.push(`${label} is missing; run: npm run inventory:generate`);
    return;
  }
  if (actual !== expected) {
    problems.push(`${label} is stale; run: npm run inventory:generate and commit the result`);
  }
}

compareArtifact(inventoryJsonPath, renderInventoryJson(inventory), "inventory/api-inventory.json");
compareArtifact(coverageReportPath, renderCoverageReport(inventory), "inventory/COVERAGE.md");

if (problems.length > 0) {
  console.error("Inventory check failed:");
  for (const problem of problems) {
    console.error(`- ${problem}`);
  }
  process.exit(1);
}

console.log(
  `Inventory check passed: ${inventory.totals.implementedOperations}/${inventory.totals.specOperations} documented operations covered.`
);
