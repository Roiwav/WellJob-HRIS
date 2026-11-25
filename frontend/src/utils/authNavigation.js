import { ROLES } from "../constants/roles.js";

export const DEFAULT_ROUTE_BY_ROLE = Object.freeze({
  [ROLES.SUPER_ADMIN]: "/",
  [ROLES.HR_MANAGER]: "/",
  [ROLES.HR_STAFF]: "/employees",
  [ROLES.HR_COORDINATOR]: "/employees",
  [ROLES.IT_SUPPORT]: "/settings",
});

export function getDefaultRouteByRole(role) {
  return DEFAULT_ROUTE_BY_ROLE[String(role || "").trim()] || "";
}

export function isSupportedRole(role) {
  return Boolean(getDefaultRouteByRole(role));
}

function normalizeReturnPath(locationState) {
  const from = locationState?.from;

  if (!from) {
    return "";
  }

  if (typeof from === "string") {
    return from.trim();
  }

  if (typeof from !== "object") {
    return "";
  }

  const pathname = String(from.pathname || "").trim();
  const search =
    typeof from.search === "string" &&
    (from.search === "" || from.search.startsWith("?"))
      ? from.search
      : "";
  const hash =
    typeof from.hash === "string" &&
    (from.hash === "" || from.hash.startsWith("#"))
      ? from.hash
      : "";

  return `${pathname}${search}${hash}`;
}

export function getSpecializedLoginReturnPath(locationState) {
  const value = normalizeReturnPath(locationState);

  if (
    !value.startsWith("/mobile-handoff") ||
    value.startsWith("//")
  ) {
    return "";
  }

  const suffix = value.slice("/mobile-handoff".length);

  return suffix === "" || suffix.startsWith("?") || suffix.startsWith("#")
    ? value
    : "";
}

export function getFreshLoginDestination(role, locationState) {
  return (
    getSpecializedLoginReturnPath(locationState) ||
    getDefaultRouteByRole(role)
  );
}