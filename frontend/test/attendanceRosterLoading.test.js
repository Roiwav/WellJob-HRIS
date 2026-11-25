import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ATTENDANCE_ROSTER_ELIGIBILITY_KEY,
  ATTENDANCE_ROSTER_PAGE_SIZE,
  loadCompleteAttendanceRoster,
} from "../src/utils/attendance/attendanceRoster.js";

const testDirectory = dirname(fileURLToPath(import.meta.url));
const COMPANY = "Synthetic Attendance Company";

function employee(id) {
  return {
    id,
    name: `Employee ${String(id).padStart(4, "0")}`,
    position: "Synthetic Position",
  };
}

function createPageLoader(total, { duplicateAcrossPages = false } = {}) {
  const records = Array.from({ length: total }, (_, index) => employee(index + 1));

  return async ({ page, pageSize }) => {
    const start = (page - 1) * pageSize;
    const pageRecords = records.slice(start, start + pageSize);

    if (duplicateAcrossPages && page === 2 && pageRecords.length > 0) {
      pageRecords.unshift(records[pageSize - 1]);
    }

    return {
      company: COMPANY,
      eligibility: ATTENDANCE_ROSTER_ELIGIBILITY_KEY,
      employees: pageRecords,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total > 0 ? Math.ceil(total / pageSize) : 0,
      },
    };
  };
}

for (const total of [0, 50, 100, 101, 200, 201, 500, 501]) {
  test(`QA-05 loads the complete ordered attendance roster for ${total} employees`, async () => {
    const pages = [];
    const baseLoader = createPageLoader(total);
    const records = await loadCompleteAttendanceRoster({
      expectedCompany: COMPANY,
      pageSize: ATTENDANCE_ROSTER_PAGE_SIZE,
      fetchPage: async (request) => {
        pages.push(request.page);
        return baseLoader(request);
      },
    });

    assert.equal(records.length, total);
    assert.deepEqual(
      records.map((record) => record.id),
      Array.from({ length: total }, (_, index) => index + 1)
    );
    assert.equal(
      pages.length,
      total > 0 ? Math.ceil(total / ATTENDANCE_ROSTER_PAGE_SIZE) : 1
    );
  });
}

test("QA-05 removes cross-page duplicates without changing first-seen ordering", async () => {
  const records = await loadCompleteAttendanceRoster({
    expectedCompany: COMPANY,
    fetchPage: createPageLoader(101, { duplicateAcrossPages: true }),
  });

  assert.equal(records.length, 101);
  assert.equal(new Set(records.map((record) => record.id)).size, 101);
  assert.deepEqual(
    records.map((record) => record.id),
    Array.from({ length: 101 }, (_, index) => index + 1)
  );
});

test("QA-05 rejects a failed later API page instead of returning a partial roster", async () => {
  const baseLoader = createPageLoader(201);

  await assert.rejects(
    loadCompleteAttendanceRoster({
      expectedCompany: COMPANY,
      fetchPage: async (request) => {
        if (request.page === 2) {
          throw new Error("Synthetic page failure");
        }

        return baseLoader(request);
      },
    }),
    /Synthetic page failure/
  );
});

test("QA-05 rejects company-scope and eligibility metadata mismatches", async () => {
  const validPage = await createPageLoader(50)({ page: 1, pageSize: 100 });

  await assert.rejects(
    loadCompleteAttendanceRoster({
      expectedCompany: COMPANY,
      fetchPage: async () => ({ ...validPage, company: "Unrelated Company" }),
    }),
    /incomplete or inconsistent/
  );

  await assert.rejects(
    loadCompleteAttendanceRoster({
      expectedCompany: COMPANY,
      fetchPage: async () => ({ ...validPage, eligibility: "BROAD_ACTIVE_SCOPE" }),
    }),
    /incomplete or inconsistent/
  );
});

test("QA-05 rejects changing totals and missing unique records", async () => {
  const baseLoader = createPageLoader(101);

  await assert.rejects(
    loadCompleteAttendanceRoster({
      expectedCompany: COMPANY,
      fetchPage: async (request) => {
        const page = await baseLoader(request);

        return request.page === 2
          ? {
              ...page,
              pagination: {
                ...page.pagination,
                total: 102,
                totalPages: 2,
              },
            }
          : page;
      },
    }),
    /changed while it was loading/
  );

  await assert.rejects(
    loadCompleteAttendanceRoster({
      expectedCompany: COMPANY,
      fetchPage: async ({ page, pageSize }) => ({
        company: COMPANY,
        eligibility: ATTENDANCE_ROSTER_ELIGIBILITY_KEY,
        employees: page === 1 ? [employee(1), employee(1)] : [],
        pagination: {
          page,
          pageSize,
          total: 2,
          totalPages: 1,
        },
      }),
    }),
    /did not load every eligible employee/
  );
});

test("QA-05 frontend and backend share canonical roster eligibility and block incomplete saves", async () => {
  const [pageSource, apiSource, controllerSource, routeSource] = await Promise.all([
    readFile(resolve(testDirectory, "../src/pages/Attendance.jsx"), "utf8"),
    readFile(resolve(testDirectory, "../src/utils/attendance/attendanceApi.js"), "utf8"),
    readFile(resolve(testDirectory, "../../backend/controllers/attendanceController.js"), "utf8"),
    readFile(resolve(testDirectory, "../../backend/routes/attendanceRoutes.js"), "utf8"),
  ]);

  assert.match(pageSource, /loadCompleteAttendanceRoster/);
  assert.match(pageSource, /setEmployees\(\[\]\)[\s\S]*setRosterComplete\(false\)/);
  assert.match(pageSource, /if \(!rosterComplete\)[\s\S]*complete attendance roster is not available/);
  assert.match(
    pageSource,
    /disabled=\{[\s\S]*?isLoading \|\|[\s\S]*?!rosterComplete \|\|[\s\S]*?employees\.length === 0/
  );
  assert.match(apiSource, /ATTENDANCE_API_URL\}\/roster/);
  assert.match(routeSource, /"\/attendance\/roster"[\s\S]*getAttendanceRoster/);
  assert.match(
    controllerSource,
    /exports\.getAttendanceRoster[\s\S]*await getScopedRoster\([\s\S]*actor\.company/
  );
  assert.match(
    controllerSource,
    /exports\.saveAttendance[\s\S]*await getScopedRoster\([\s\S]*actor\.company/
  );
  assert.match(controllerSource, /conflicting\.employee_id[\s\S]*conflicting\.status/);
});