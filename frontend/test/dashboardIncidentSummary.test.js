import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  buildDashboardIncidentSummary,
} from "../src/utils/dashboard/dashboardIncidentSummary.js";
import { buildDashboardInsights } from "../src/utils/dashboard/dashboardInsights.js";
import {
  ALL_FORECAST_CATEGORIES,
  filterForecastCategories,
} from "../src/utils/dashboard/forecastCategoryFilter.js";
import { NORMALIZED_VIOLATION_RULES } from "../src/data/violationRules.js";
import { formatForecastCasesPer100 } from "../src/utils/dashboard/forecastPresentation.js";
import { formatCount } from "../src/utils/kpi/kpiPresentationHelpers.js";
import { buildExecutiveActionItems } from "../src/utils/dashboard/prescriptiveAnalytics.js";

test("selected-period incident severity totals reconcile", () => {
  const summary = buildDashboardIncidentSummary([
    { severity: "Minor", status: "Open" },
    { severity: "Major", status: "Investigating" },
    { severity: "Critical", status: "for_review" },
    { severity: "Minor", status: "Resolved" },
  ], 4);

  assert.equal(summary.total, 4);
  assert.equal(summary.severityTotal, 4);
  assert.equal(summary.statusTotal, 4);
  assert.deepEqual(summary.severityRows, [
    { label: "Minor", count: 2 },
    { label: "Major", count: 1 },
    { label: "Critical", count: 1 },
  ]);
  assert.deepEqual(summary.statusRows, [
    { label: "Open", count: 1 },
    { label: "Investigating", count: 1 },
    { label: "For Review", count: 1 },
    { label: "Closed", count: 1 },
  ]);
  assert.equal(summary.companyDifference, 0);
});

test("actual nonstandard incident values remain visible without inventing standard counts", () => {
  const summary = buildDashboardIncidentSummary([
    { severity: "", status: "Pending HR Action" },
  ], 0);

  assert.equal(summary.total, 1);
  assert.equal(summary.severityTotal, 1);
  assert.deepEqual(summary.severityRows.at(-1), {
    label: "Other / Unspecified",
    count: 1,
  });
  assert.deepEqual(summary.statusRows, [
    { label: "Pending Hr Action", count: 1 },
  ]);
  assert.equal(summary.companyDifference, 1);
});

test("Other / Unspecified is omitted when every incident has a supported severity", () => {
  const summary = buildDashboardIncidentSummary([
    { severity: "Minor" },
    { severity: "Major" },
    { severity: "Critical" },
  ]);

  assert.equal(summary.total, 3);
  assert.equal(summary.severityTotal, 3);
  assert.deepEqual(summary.severityRows, [
    { label: "Minor", count: 1 },
    { label: "Major", count: 1 },
    { label: "Critical", count: 1 },
  ]);
});

function forecastFixture(cases, totalEmployees = 100) {
  const now = new Date();
  const reportedAt = now.toISOString();
  return buildDashboardInsights({
    employees: Array.from({ length: totalEmployees }, () => ({ status: "Deployed" })),
    incidents: cases.flatMap(([violation, count]) =>
      Array.from({ length: count }, () => ({ violation, reportedAt }))
    ),
    selectedYear: String(now.getFullYear()),
  }).predictions;
}

const forecastCases = [
  ["absence", 15],
  ["fight", 22],
  ["insubordination", 21],
  ["neglect", 16],
  ["theft", 20],
  ["safety", 19],
  ["harassment", 17],
  ["recurring", 18],
];

const forecastIds = forecastCases.map((_, index) => `c${index + 1}`);
const expectedOrder = ["c2", "c3", "c5", "c6", "c8", "c7", "c4", "c1"];

for (const range of ["weekly", "monthly", "yearly"]) {
  test(`forecast category filtering selects by ID and restores ${range} card order`, () => {
    const generated = forecastFixture(forecastCases)[range];
    const before = structuredClone(generated);
    assert.deepEqual(filterForecastCategories(generated, ALL_FORECAST_CATEGORIES)
      .map(({ id }) => id), expectedOrder);

    for (const [index, id] of forecastIds.entries()) {
      const card = generated.find((prediction) => prediction.id === id);
      assert.equal(card?.count, forecastCases[index][1]);
      const selected = filterForecastCategories(generated, id);
      assert.deepEqual(selected.map((prediction) => prediction.id), [id]);
      assert.strictEqual(selected[0], card);
      if (["c2", "c3", "c5", "c6"].includes(id)) {
        assert.notEqual(card.category, NORMALIZED_VIOLATION_RULES[index].category);
      }
    }

    assert.deepEqual(filterForecastCategories(generated, ALL_FORECAST_CATEGORIES), before);
    assert.deepEqual(generated, before);
  });
}

const forecastGuardCases = [
  ["weekly", 2, "Approximately 5 cases may be recorded over 30 days if the current rate continues. That is 5.00 projected cases per 100 current employees.",
    "Refer the case to authorized HR personnel for immediate review and assessment of appropriate action."],
  ["monthly", 5, "Approximately 3 cases may be recorded over three months if the current rate continues. That is 3.00 projected cases per 100 current employees.",
    "Consider reviewing workplace reporting and response procedures."],
  ["yearly", 15, "1 case was recorded during the annual review period. That is 1.00 recorded cases per 100 current employees.",
    "Review employee awareness and reporting guidance."],
];

for (const [range, threshold, projection, advisory] of forecastGuardCases) {
  test(`forecast filtering preserves ${range} thresholds, figures and advisory copy`, () => {
    const generated = forecastFixture([
      ["absence", threshold - 1],
      ["fight", threshold],
      ["harassment", 1],
    ])[range];
    assert.deepEqual(generated.map(({ id }) => id), ["c2", "c7"]);
    assert.deepEqual(filterForecastCategories(generated, "c1"), []);
    const [conduct] = filterForecastCategories(generated, "c2");
    assert.equal(conduct.count, threshold);
    assert.equal(conduct.percentage, `${threshold}.00%`);
    const [referral] = filterForecastCategories(generated, "c7");
    assert.equal(referral.count, 1);
    assert.equal(referral.percentage, "1.00%");
    assert.equal(referral.action, `Forecast: ${projection} ${advisory}`);
  });
}

test("forecast display preserves rate precision and formats recorded case counts", () => {
  assert.equal(formatForecastCasesPer100("12.50%", 100), "12.50");
  assert.equal(formatForecastCasesPer100("0.00%", 100), "0.00");
  assert.equal(formatForecastCasesPer100(undefined, 100), "0");
  assert.equal(formatCount(1, "recorded case"), "1 recorded case");
  assert.equal(formatCount(5, "recorded case"), "5 recorded cases");
  assert.equal(formatCount(0, "recorded case"), "0 recorded cases");
  const { yearly } = forecastFixture([["harassment", 5]]);
  assert.match(yearly[0].action, /^Forecast: 5 cases were recorded during the annual review period\./);
});

test("zero workforce hides case rates without changing generated counts or calculations", () => {
  const generated = forecastFixture([["harassment", 1]], 0);
  assert.equal(generated.totalEmployees, 0);
  for (const [range, countText] of [
    ["weekly", "Approximately 5 cases"],
    ["monthly", "Approximately 3 cases"],
    ["yearly", "1 case was recorded"],
  ]) {
    const [card] = generated[range];
    assert.equal(card.count, 1);
    assert.equal(card.percentage, "100.00%");
    assert.equal(formatForecastCasesPer100(card.percentage, generated.totalEmployees), "Not available");
    assert.ok(card.action.startsWith(`Forecast: ${countText}`));
    assert.doesNotMatch(card.action, /per 100|%/);
  }
});

test("executive action items describe case rates without changing their trigger or priority", () => {
  const incidents = ["Critical", "Minor"].map((severity) => ({ severity, status: "Open", employeeId: "synthetic-1" }));
  const actions = buildExecutiveActionItems({ incidents, kpis: { total: 20 }, utilizationRate: 80 });
  assert.deepEqual(actions.map(({ id, priority }) => [id, priority]), [
    ["critical-incident-review", "High"], ["active-incident-surge", "High"],
  ]);
  assert.equal(actions[0].title, "Active Critical Cases for HR Review");
  assert.equal(actions[0].basis, "1 active critical case recorded. 5 active critical cases per 100 current employees.");
  assert.equal(actions[1].basis, "10 active cases per 100 current employees.");
  const zeroWorkforce = buildExecutiveActionItems({ incidents });
  assert.deepEqual(zeroWorkforce.map(({ id }) => id), ["critical-incident-review"]);
  assert.match(zeroWorkforce[0].basis, /Not available\.$/);
});

test("forecast panel uses stable option values and keeps the existing empty state", () => {
  const source = readFileSync(new URL("../src/pages/Dashboard.jsx", import.meta.url), "utf8");
  const panel = source.slice(source.indexOf("function PredictiveInsightsPanel("));
  const options = Array.from(panel.matchAll(/\{ value: (ALL_FORECAST_CATEGORIES|"c[1-8]"), label: "([^"]+)" \}/g));
  assert.equal(ALL_FORECAST_CATEGORIES, "all");
  assert.deepEqual(options.map(([, value, label]) => [value, label]), [
    ["ALL_FORECAST_CATEGORIES", "All Categories"],
    ...NORMALIZED_VIOLATION_RULES.map(({ category }, index) => [`"${forecastIds[index]}"`, category]),
  ]);
  assert.match(panel, /useState\(\s*ALL_FORECAST_CATEGORIES\s*\)/);
  assert.match(panel, /setSelectedCategory\(\s*event\.target\.value\s*\)/);
  assert.match(panel, /<option\s+key=\{value\}\s+value=\{value\}\s*>\s*\{label\}/);
  assert.match(panel, /filterForecastCategories\(\s*basePredictions,\s*selectedCategory\s*\)/);
  assert.match(panel, /activePredictions\.length\s*===\s*0\s*\?\s*\([\s\S]*?No Current Forecast Alerts[\s\S]*?No alerts to display for the selected category and period\./);
  assert.match(panel, /aria-labelledby="forecast-review-period-label"[\s\S]*?Incident Review Period/);
  assert.match(panel, /formatForecastCasesPer100\(prediction\?\.percentage, predictions\?\.totalEmployees\)/);
  assert.match(panel, /Cases per 100 Current Employees/);
  assert.match(panel, /formatCount\(caseCount, "recorded case"\)/);
  assert.match(panel, /rawAction\.includes\(\s*"Forecast:"\s*\)/);
  assert.match(panel, /rawAction\.replace\(\s*"Forecast: ",\s*""\s*\)/);
  assert.match(panel, /weekly: "30-Day Projection",\s*monthly: "Three-Month Projection",\s*yearly: "Annual Historical Case Count"/);
  assert.match(panel, /isForecast && \([\s\S]*?\{projectionLabel\}:[\s\S]*?\{actionText \|\|/);
});
