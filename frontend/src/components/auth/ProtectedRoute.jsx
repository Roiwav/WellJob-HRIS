import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import { useAuth } from "../../context/useAuth";
import { getDefaultRouteByRole } from "../../utils/authNavigation";

function shouldForceChangePassword(user) {
  return (
    user?.mustChangePassword === true ||
    user?.mustChangePassword === 1 ||
    user?.mustChangePassword === "1" ||
    user?.must_change_password === true ||
    user?.must_change_password === 1 ||
    user?.must_change_password === "1"
  );
}

export default function ProtectedRoute({
  allowedRoles,
}) {
  const {
    user,
  } = useAuth();

  const location =
    useLocation();

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{
          from: location,
        }}
        replace
      />
    );
  }

  if (
    shouldForceChangePassword(
      user
    ) &&
    location.pathname !==
      "/change-password"
  ) {
    return (
      <Navigate
        to="/change-password"
        replace
      />
    );
  }

  if (
    allowedRoles &&
    !allowedRoles.includes(
      user.role
    )
  ) {
    const defaultRoute =
      getDefaultRouteByRole(
        user.role
      );

    return (
      <Navigate
        to={defaultRoute || "/login"}
        replace
      />
    );
  }

  return <Outlet />;
}