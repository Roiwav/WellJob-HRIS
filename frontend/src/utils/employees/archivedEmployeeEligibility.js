function normalizeBooleanFlag(value) {
  if (value === true || value === 1) {
    return true;
  }

  return ["1", "true", "yes"].includes(
    String(value ?? "")
      .trim()
      .toLowerCase()
  );
}

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

const SEPARATED_EMPLOYMENT_STATUSES = new Set([
  "resigned",
  "terminated",
  "awol",
]);

export function getArchivedEmployeeRestoreEligibility(employee) {
  if (normalizeBooleanFlag(employee?.archived)) {
    return {
      eligible: true,
      reason: "This record was manually archived and may be restored.",
    };
  }

  const employmentStatus = normalizeStatus(
    employee?.employmentStatus ??
      employee?.employment_status
  );

  if (SEPARATED_EMPLOYMENT_STATUSES.has(employmentStatus)) {
    return {
      eligible: false,
      reason:
        "Employment-separated records are retained for history and cannot be restored from Archived Employees.",
    };
  }

  return {
    eligible: false,
    reason:
      "This inactive record was not manually archived and is not eligible for restoration.",
  };
}