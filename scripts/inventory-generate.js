// Generate the deterministic machine-readable API inventory and the
// human-readable endpoint-to-tool coverage report from the committed
// official OpenAPI snapshot. See inventory/openapi/PROVENANCE.md.

import { writeFileSync } from "node:fs";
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

if (problems.length > 0) {
  console.error("Inventory validation failed:");
  for (const problem of problems) {
    console.error(`- ${problem}`);
  }
  process.exit(1);
}

writeFileSync(inventoryJsonPath, renderInventoryJson(inventory));
writeFileSync(coverageReportPath, renderCoverageReport(inventory));

console.log(
  `Inventory generated: ${inventory.totals.implementedOperations}/${inventory.totals.specOperations} operations covered by ${inventory.totals.distinctServiceTools} dedicated tools.`
);
console.log("- inventory/api-inventory.json");
console.log("- inventory/COVERAGE.md");
