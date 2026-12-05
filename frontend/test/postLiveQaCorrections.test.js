import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { getArchivedEmployeeRestoreEligibility } from "../src/utils/employees/archivedEmployeeEligibility.js";
import {
  formatFileSize,
  normalizeEvidenceFiles,
} from "../src/utils/incidents/evidenceFiles.js";
import { getSmartAlerts } from "../src/utils/incidentIntelligence.js";
import {
  createEmployeeDocuments,
  validateEmployeeForm,
} from "../src/utils/employees/employeeFormHelpers.js";

const testDirectory = dirname(fileURLToPath(import.meta.url));

test("QA-01 restores only manually archived employees and preserves separated records", async () => {
  assert.equal(
    getArchivedEmployeeRestoreEligibility({
      archived: 1,
      employment_status: "Active",
    }).eligible,
    true
  );

  for (const employmentStatus of ["Resigned", "Terminated", "AWOL"]) {
    const result = getArchivedEmployeeRestoreEligibility({
      archived: 0,
      status: "Inactive",
      employment_status: employmentStatus,
    });

    assert.equal(result.eligible, false);
    assert.match(result.reason, /retained for history/i);
  }

  const [controllerSource, routeSource, pageSource] = await Promise.all([
    readFile(
      resolve(testDirectory, "../../backend/controllers/employeeController.js"),
      "utf8"
    ),
    readFile(
      resolve(testDirectory, "../../backend/routes/employeeRoutes.js"),
      "utf8"
    ),
    readFile(
      resolve(testDirectory, "../src/pages/ArchivedEmployees.jsx"),
      "utf8"
    ),
  ]);

  assert.match(controllerSource, /Employee is not archived\./);
  assert.match(
    controllerSource,
    /UPDATE employees[\s\S]*SET archived = 0[\s\S]*AND archived = 1/
  );
  assert.match(
    routeSource,
    /employees\/restore\/:id[\s\S]*authorizeRoles\([\s\S]*"HR_MANAGER"/
  );
  assert.match(pageSource, /restoreEligibility\.eligible \?/);
});

test("QA-02 keeps exact attachment sizes and uses an honest missing-metadata fallback", () => {
  const fixtureBytes = new Uint8Array(1523);
  const normalized = normalizeEvidenceFiles({
    incidentId: 44,
    proofFiles: [
      {
        id: 7,
        file_name: "qa-investigation.pdf",
        file_size: fixtureBytes.byteLength,
      },
    ],
  });

  assert.equal(normalized[0].size, 1523);
  assert.equal(formatFileSize(normalized[0].size), "1.5 KB");

  const withoutMetadata = normalizeEvidenceFiles({
    proofFiles: [
      {
        id: 8,
        file_name: "historical-investigation.pdf",
      },
    ],
  });

  assert.equal(withoutMetadata[0].size, null);
  assert.equal(formatFileSize(withoutMetadata[0].size), "Size unavailable");
  assert.notEqual(formatFileSize(withoutMetadata[0].size), "0 B");
});

test("QA-03 pending-review alert matches the existing multi-role authorization", async () => {
  const alerts = getSmartAlerts({
    status: "For Review",
    severity: "Minor",
    reportedAt: new Date().toISOString(),
  });

  assert.equal(
    alerts.find((alert) => alert.id === "for-review")?.title,
    "Awaiting authorized review"
  );

  const controllerSource = await readFile(
    resolve(testDirectory, "../../backend/controllers/incidentController.js"),
    "utf8"
  );

  assert.match(
    controllerSource,
    /const REVIEWER_ROLES =[\s\S]*"HR_MANAGER"[\s\S]*"SUPER_ADMIN"/
  );
  assert.match(controllerSource, /evaluateIndependentIncidentReview/);
});

test("QA-04 registration guidance names required IDs while validation remains enforced", async () => {
  const modalSource = await readFile(
    resolve(testDirectory, "../src/components/employees/AddEmployeeModal.jsx"),
    "utf8"
  );

  assert.match(
    modalSource,
    /SSS, PhilHealth, and Pag-IBIG numbers and documents are required\. Other documents may be submitted later\./
  );

  const validation = validateEmployeeForm({
    formData: {
      name: "Fictional QA Employee",
      birthday: "2000-01-01",
      dateHired: "2026-11-25",
      status: "Floating / Standby",
      company: "Fictional Company",
      position: "Fictional Position",
      documents: createEmployeeDocuments(),
    },
  });

  assert.equal(validation.isValid, false);
  assert.match(
    validation.errors.documents.general,
    /SSS, PhilHealth, and Pag-IBIG documents and numbers are required/
  );
});