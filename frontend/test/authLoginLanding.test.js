import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_ROUTE_BY_ROLE,
  getDefaultRouteByRole,
  getFreshLoginDestination,
  getSpecializedLoginReturnPath,
  isSupportedRole,
} from "../src/utils/authNavigation.js";

const testDirectory = dirname(fileURLToPath(import.meta.url));

const EXPECTED_ROUTES = {
  SUPER_ADMIN: "/",
  HR_MANAGER: "/",
  HR_STAFF: "/employees",
  HR_COORDINATOR: "/employees",
  IT_SUPPORT: "/settings",
};

test("AUTH-REV-001 defines the exact intended home for all five roles", () => {
  assert.deepEqual(DEFAULT_ROUTE_BY_ROLE, EXPECTED_ROUTES);

  for (const [role, route] of Object.entries(EXPECTED_ROUTES)) {
    assert.equal(getDefaultRouteByRole(role), route);
    assert.equal(isSupportedRole(role), true);
  }
});

test("AUTH-REV-001 fresh login ignores stale secondary modules for every role", () => {
  const staleModules = {
    SUPER_ADMIN: "/operational-audit-logs",
    HR_MANAGER: "/kpi",
    HR_STAFF: "/employees",
    HR_COORDINATOR: "/attendance",
    IT_SUPPORT: "/system-maintenance",
  };

  for (const [role, stalePath] of Object.entries(staleModules)) {
    assert.equal(
      getFreshLoginDestination(role, {
        from: { pathname: stalePath, search: "?stale=1", hash: "#old" },
      }),
      EXPECTED_ROUTES[role]
    );
  }
});

test("AUTH-REV-001 role switching cannot leak the previous role destination", () => {
  assert.equal(
    getFreshLoginDestination("IT_SUPPORT", {
      from: "/attendance",
      previousRole: "HR_COORDINATOR",
    }),
    "/settings"
  );
  assert.equal(
    getFreshLoginDestination("HR_COORDINATOR", {
      from: "/system-maintenance",
      previousRole: "IT_SUPPORT",
    }),
    "/employees"
  );
});

test("AUTH-REV-001 preserves only the intentional mobile-handoff authentication return", () => {
  const handoff = "/mobile-handoff#synthetic-one-time-token";

  assert.equal(getSpecializedLoginReturnPath({ from: handoff }), handoff);
  assert.equal(
    getSpecializedLoginReturnPath({
      from: {
        pathname: "/mobile-handoff",
        search: "",
        hash: "#synthetic-one-time-token",
      },
    }),
    handoff
  );
  assert.equal(
    getFreshLoginDestination("HR_STAFF", { from: handoff }),
    handoff
  );
  assert.equal(getSpecializedLoginReturnPath({ from: "/notifications" }), "");
  assert.equal(getSpecializedLoginReturnPath({ from: "//malicious.invalid" }), "");
});

test("AUTH-REV-001 missing or invalid role metadata fails closed", () => {
  for (const role of [undefined, null, "", "ADMINISTRATOR", "HR-MANAGER"]) {
    assert.equal(isSupportedRole(role), false);
    assert.equal(getDefaultRouteByRole(role), "");
  }
});

test("AUTH-REV-001 source policy preserves refresh, direct navigation, deep links, recovery and failed-login behavior", async () => {
  const [
    loginSource,
    protectedRouteSource,
    navbarSource,
    appSource,
    notificationSource,
  ] = await Promise.all([
    readFile(resolve(testDirectory, "../src/pages/Login.jsx"), "utf8"),
    readFile(resolve(testDirectory, "../src/components/auth/ProtectedRoute.jsx"), "utf8"),
    readFile(resolve(testDirectory, "../src/components/Navbar.jsx"), "utf8"),
    readFile(resolve(testDirectory, "../src/App.jsx"), "utf8"),
    readFile(resolve(testDirectory, "../src/utils/notifications/notificationTarget.js"), "utf8"),
  ]);

  assert.match(loginSource, /if \(!response\.ok\)[\s\S]*setError\([\s\S]*return;/);
  assert.match(loginSource, /if \(!isSupportedRole\(normalizedUser\.role\)\)[\s\S]*return;/);
  assert.match(loginSource, /getFreshLoginDestination\([\s\S]*normalizedUser\.role/);
  assert.doesNotMatch(loginSource, /returnPath \|\|\s*redirectByRole/);
  assert.match(protectedRouteSource, /return <Outlet \/>/);
  assert.match(protectedRouteSource, /allowedRoles\.includes\([\s\S]*user\.role/);
  assert.match(navbarSource, /navigate\("\/login", \{[\s\S]*replace: true/);
  assert.match(appSource, /path="\/reset-password"/);
  assert.match(appSource, /path="\/verify-email"/);
  assert.match(appSource, /path="\/mobile-handoff"/);
  assert.match(notificationSource, /path:[ ]*"\/notifications"/);
  assert.match(notificationSource, /notificationKpiTarget|smartAlertEmployeeTarget|incidentId/);
});