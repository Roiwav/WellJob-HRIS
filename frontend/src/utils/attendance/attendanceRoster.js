export const ATTENDANCE_ROSTER_ELIGIBILITY_KEY =
  "ACTIVE_SINGLE_DEPLOYMENT_ASSIGNMENT_V1";

export const ATTENDANCE_ROSTER_PAGE_SIZE = 100;

function employeeIdOf(employee) {
  return String(
    employee?.id ?? employee?.employeeId ?? employee?.employee_id ?? ""
  ).trim();
}

function normalizePositiveInteger(value) {
  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

export async function loadCompleteAttendanceRoster({
  fetchPage,
  expectedCompany,
  pageSize = ATTENDANCE_ROSTER_PAGE_SIZE,
  signal,
}) {
  if (typeof fetchPage !== "function") {
    throw new TypeError("Attendance roster page loader is required.");
  }

  const normalizedCompany = String(expectedCompany || "").trim();
  const normalizedPageSize = normalizePositiveInteger(pageSize);

  if (!normalizedCompany || !normalizedPageSize) {
    throw new Error("Attendance roster scope is incomplete.");
  }

  const records = [];
  const seenEmployeeIds = new Set();
  let expectedTotal = null;
  let totalPages = null;

  for (let page = 1; totalPages === null || page <= totalPages; page += 1) {
    const payload = await fetchPage({
      page,
      pageSize: normalizedPageSize,
      signal,
    });

    const responseCompany = String(payload?.company || "").trim();
    const eligibilityKey = String(payload?.eligibility || "").trim();
    const pagination = payload?.pagination;
    const responsePage = normalizePositiveInteger(pagination?.page);
    const responsePageSize = normalizePositiveInteger(pagination?.pageSize);
    const responseTotal = Number(pagination?.total);
    const responseTotalPages = Number(pagination?.totalPages);

    if (
      responseCompany.localeCompare(normalizedCompany, undefined, {
        sensitivity: "accent",
      }) !== 0 ||
      eligibilityKey !== ATTENDANCE_ROSTER_ELIGIBILITY_KEY ||
      responsePage !== page ||
      responsePageSize !== normalizedPageSize ||
      !Number.isSafeInteger(responseTotal) ||
      responseTotal < 0 ||
      !Number.isSafeInteger(responseTotalPages) ||
      responseTotalPages < 0 ||
      responseTotalPages !==
        (responseTotal > 0
          ? Math.ceil(responseTotal / normalizedPageSize)
          : 0)
    ) {
      throw new Error("Attendance roster response is incomplete or inconsistent.");
    }

    if (expectedTotal === null) {
      expectedTotal = responseTotal;
      totalPages = responseTotalPages;
    } else if (
      responseTotal !== expectedTotal ||
      responseTotalPages !== totalPages
    ) {
      throw new Error("Attendance roster changed while it was loading.");
    }

    const pageRecords = Array.isArray(payload?.employees)
      ? payload.employees
      : [];

    for (const employee of pageRecords) {
      const employeeId = employeeIdOf(employee);

      if (!employeeId || seenEmployeeIds.has(employeeId)) {
        continue;
      }

      seenEmployeeIds.add(employeeId);
      records.push(employee);
    }
  }

  if (records.length !== (expectedTotal ?? 0)) {
    throw new Error("Attendance roster did not load every eligible employee.");
  }

  return records;
}