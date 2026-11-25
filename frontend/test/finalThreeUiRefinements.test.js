import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const readSource = (relativePath) =>
  fs.readFileSync(path.resolve(testDirectory, relativePath), "utf8");

const deploymentsSource = readSource("../src/pages/Deployments.jsx");
const suggestionsSource = readSource(
  "../src/components/suggestions/SmartSuggestionsWidget.jsx"
);
const navbarSource = readSource("../src/components/Navbar.jsx");
const notificationTableSource = readSource(
  "../src/components/notifications/NotificationTable.jsx"
);
const deploymentPdfSource = readSource(
  "../src/utils/deployments/deploymentActivityPdfExport.js"
);

test("deployment activity removes only History Summary and preserves page order", () => {
  const filtersIndex = deploymentsSource.indexOf(
    'aria-label="Deployment activity history"'
  );
  const companySummaryIndex = deploymentsSource.indexOf(
    "Client Company Summary",
    filtersIndex
  );
  const recordsIndex = deploymentsSource.indexOf(
    "Deployment Activity Records",
    companySummaryIndex
  );

  assert.ok(filtersIndex >= 0);
  assert.ok(companySummaryIndex > filtersIndex);
  assert.ok(recordsIndex > companySummaryIndex);
  assert.doesNotMatch(deploymentsSource, /History Summary/);
  assert.doesNotMatch(deploymentsSource, /deployment-activity-breakdown/);
  assert.doesNotMatch(deploymentsSource, /getDeploymentActivityGroups/);
  assert.match(deploymentsSource, /summary\.totalEvents/);
});

test("Client Company Summary retains its original cards and View All behavior", () => {
  assert.match(
    deploymentsSource,
    /const previewCompanies =\s*companies\.slice\(\s*0,\s*2\s*\)/
  );
  assert.match(deploymentsSource, /hasAdditionalHistoryCompanies/);
  assert.match(deploymentsSource, /View All Companies \(\$\{companies\.length\}\)/);
  assert.match(deploymentsSource, /showAllHistoryCompanies/);
  assert.match(deploymentsSource, /<HistoryCompanyPreviewCard/);
  assert.match(
    deploymentsSource,
    /className="grid grid-cols-1 gap-3 p-4 sm:p-5 md:grid-cols-2"/
  );
  assert.match(deploymentsSource, /Activity breakdown/);
});

test("activity export and record pagination remain connected to existing behavior", () => {
  assert.match(deploymentsSource, /"Export Activity History"/);
  assert.match(deploymentsSource, /export:\s*"all"/);
  assert.match(deploymentsSource, /Showing \{events\.length\} of/);
  assert.match(deploymentsSource, /pagination\.total/);
  assert.match(deploymentPdfSource, /buildDeploymentActivityColumns/);
  assert.doesNotMatch(deploymentPdfSource, /getDeploymentActivityGroups/);
});

test("HR Recommendations drawer closes safely without invoking recommendation actions", () => {
  assert.match(suggestionsSource, /document\.addEventListener\(\s*"keydown"/);
  assert.match(suggestionsSource, /document\.removeEventListener\(\s*"keydown"/);
  assert.match(suggestionsSource, /event\.key !== "Escape"/);
  assert.match(suggestionsSource, /event\.target ===\s*event\.currentTarget/);
  assert.match(suggestionsSource, /topDialog !== drawerRef\.current/);
  assert.match(suggestionsSource, /role="dialog"/);
  assert.match(suggestionsSource, /aria-modal="true"/);
  assert.match(suggestionsSource, /aria-label="Close HR Recommendations"/);
  assert.match(suggestionsSource, /Mark as Reviewed/);
  assert.match(suggestionsSource, />\s*Dismiss\s*</);
  assert.doesNotMatch(
    suggestionsSource.slice(
      suggestionsSource.indexOf("const handleKeyDown"),
      suggestionsSource.indexOf("const {", suggestionsSource.indexOf("const handleKeyDown"))
    ),
    /handleReview|handleDismiss|takeSuggestionAction|dismissSuggestion/
  );
});

test("notification views hide priority labels while preserving statuses and navigation", () => {
  assert.doesNotMatch(navbarSource, /\{alert\.priority \|\|\s*"Low"\}/);
  assert.doesNotMatch(notificationTableSource, /function PriorityBadge/);
  assert.doesNotMatch(notificationTableSource, />\s*Priority\s*</);
  assert.match(navbarSource, /getAlertPriorityClasses\(\s*alert\.priority/);
  assert.match(navbarSource, /alert\.status \|\|\s*"Open"/);
  assert.match(navbarSource, /aria-label="Unread"/);
  assert.match(navbarSource, /openAlertTarget\(\s*alert/);
  assert.match(notificationTableSource, /function StatusBadge/);
  assert.match(notificationTableSource, /Mark as Read/);
  assert.match(notificationTableSource, /onViewAlert/);
  assert.match(notificationTableSource, /colSpan="6"/);
});
