"use strict";

const express =
  require("express");

const {
  verifyToken,
} =
  require("../middleware/authMiddleware");

const {
  getAttendanceByDate,
  getAttendanceRoster,
  saveAttendance,
  getAttendanceHistory,
  getAttendanceHistoryDetail,
  getAttendancePerformance,
  getAttendanceEvidence,
  getEmployeeAttendanceHistory,
} =
  require("../controllers/attendanceController");

const {
  createAttendanceEvidenceUploadAuthorizations,
} =
  require("../controllers/storageUploadController");

const {
  finalizeAttendanceEvidenceDirectUpload,
} =
  require("../middleware/directUploadFinalizeMiddleware");

const router =
  express.Router();

function requireHrCoordinator(
  req,
  res,
  next
) {
  const role =
    String(
      req?.user?.role ||
      ""
    )
      .trim()
      .toUpperCase()
      .replace(
        /[\s-]+/g,
        "_"
      );

  if (
    role !==
    "HR_COORDINATOR"
  ) {
    return res
      .status(403)
      .json({
        success: false,

        error:
          "Attendance is restricted to HR Coordinators.",
      });
  }

  return next();
}

/*
 * Attendance authorization must be scoped only to
 * Attendance endpoints.
 *
 * This router is mounted at /api together with other
 * application routers. A router-wide auth middleware
 * would intercept sibling APIs such as /api/chat
 * before their own authorization middleware runs.
 */
router.use(
  "/attendance",
  verifyToken,
  requireHrCoordinator
);

router.post(
  "/attendance/upload-authorizations",
  createAttendanceEvidenceUploadAuthorizations
);

router.get(
  "/attendance/roster",
  getAttendanceRoster
);

router.get(
  "/attendance",
  getAttendanceByDate
);

router.get(
  "/attendance/history",
  getAttendanceHistory
);

router.get(
  "/attendance/history/:id/evidence",
  getAttendanceEvidence
);

router.get(
  "/attendance/history/:id",
  getAttendanceHistoryDetail
);

router.get(
  "/attendance/performance",
  getAttendancePerformance
);

router.get(
  "/attendance/employee/:employeeId/history",
  getEmployeeAttendanceHistory
);

router.post(
  "/attendance",
  finalizeAttendanceEvidenceDirectUpload,
  saveAttendance
);

module.exports =
  router;