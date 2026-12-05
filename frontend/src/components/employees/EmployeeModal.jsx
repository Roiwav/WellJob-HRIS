import { useEffect, useMemo, useRef, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { highlightNotificationElement } from "../../utils/notifications/notificationFocus";
import {
  FiAlertTriangle,
  FiBriefcase,
  FiCalendar,
  FiCheckCircle,
  FiChevronDown,
  FiClock,
  FiDownload,
  FiEye,
  FiFileText,
  FiPrinter,
  FiShield,
  FiX,
} from "react-icons/fi";
import welljobLogoUrl from "../../assets/Logo.png";
import {
  addReportContinuationHeader,
  addReportFooters,
  addReportHeader,
  addReportSectionTitle,
  formatReportDateTime,
  getReportTableStyles,
  getReportUserName,
  getReportUserRole,
} from "../../utils/pdf/reportPdf";
import {
  getDaysUntilExpiration,
} from "../../utils/employees/employeeHelpers";
import {
  calculateSeveritySnapshot,
} from "../../utils/kpi/severityDecayHelpers";
import {
  buildCoordinatorAwarenessDecisionSupport,
  buildEmployeeDetailsDecisionSupport,
} from "../../utils/employees/employeeDetailsDecisionSupport";
import {
  normalizeEmployeeDocumentNumber,
  parseEmployeeDocuments,
} from "../../utils/employees/employeeFormHelpers";
import {
  groupEmployeeDeployments,
} from "../../utils/employees/employeeDeploymentHistory";
import {
  getDeploymentEndReasonDisplay,
} from "../../utils/deployments/deploymentHelpers";
import authenticatedFetch from "../../utils/authenticatedFetch";
import { fetchEmployeeDocumentPreview } from "../../utils/employees/employeeDocumentPreview";
import { API_BASE } from "../../config/api";
import { useAuth } from "../../context/useAuth";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import IconButton from "../ui/IconButton";
import {
  DOCUMENT_OPTIONS,
  getDocumentStatus as getExpirationStatus,
} from "./employeeConstants";
const INCIDENT_API_URL = `${API_BASE}/incidents`;
const EMPLOYEE_DEPLOYMENT_API_URL = `${API_BASE}/employees`;
const DEPLOYMENT_ATTEMPT_API_URL = `${API_BASE}/deployment-attempts`;
const EMPLOYEE_TIME_ZONE = "Asia/Manila";

const DOCUMENT_OPTIONS_BY_NAME = new Map(
  DOCUMENT_OPTIONS.map((option) => [
    option.name,
    option,
  ])
);

const EXPIRABLE_DOCUMENT_NAMES = new Set(
  DOCUMENT_OPTIONS
    .filter(({ expirable }) => expirable)
    .map(({ name }) => name)
);
const OPEN_INCIDENT_STATUSES = new Set([
  "Open",
  "Investigating",
  "For Review",
]);
const EMPTY_INCIDENT_SUMMARY = Object.freeze({
  total: 0,
  activeTotal: 0,
  open: 0,
  closed: 0,
  critical: 0,
  activeCritical: 0,
  severityScore: 0,
  historicalSeverityScore: 0,
  activeSeverityScore: 0,
  behaviorTrend: "Good Standing",
  monthsWithoutNewIncident: null,
});
const STATUS_CLASSES = {
  Valid:
    "border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300",
  "Expiring Soon":
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  Expired:
    "border border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300",
  "No Data":
    "border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
  Incomplete:
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  Inactive:
    "border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
  Active:
    "border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300",
  Resigned:
    "border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
  Terminated:
    "border border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300",
  Deployed:
    "border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300",
  "For Deployment":
    "border border-sky-200/80 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300",
  "Floating / Standby":
    "border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
  Open:
    "border border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300",
  Investigating:
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  "For Review":
    "border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300",
  Closed:
    "border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300",
};
const RISK_CLASSES = {
  "High Risk":
    "border border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300",
  Repeat:
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  Monitor:
    "border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300",
  "Low Risk":
    "border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300",
  Unavailable:
    "border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
};
const KPI_CLASSES = {
  "Critical Concern":
    "border border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300",
  "Needs Improvement":
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  "Minor Concern":
    "border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300",
  "Good Standing":
    "border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300",
  Unavailable:
    "border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
};
const RECOMMENDATION_CLASSES = {
  Retain:
    "border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300",
  "Monitor Employee":
    "border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300",
  "Final Warning":
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  "Suspension Review":
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  "Termination Review":
    "border border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300",
  "Priority HR Escalation":
    "border border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300",
  "Schedule HR Investigation":
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  "HR Validation Required":
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  "Performance Improvement Review":
    "border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300",
  "Human Review Required":
    "border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300",
  "Continue Monitoring":
    "border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300",
  "HR Review Required":
    "border border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300",
  Unavailable:
    "border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
};
function getClassName(classes, value, fallback) {
  return classes[value] || classes[fallback];
}
function formatIncidentId(id) {
  if (!id) return "-";
  const value = String(id);
  if (value.startsWith("INC-")) {
    return value;
  }
  const numericValue = Number(value);
  return Number.isNaN(numericValue)
    ? value
    : `INC-${String(numericValue).padStart(4, "0")}`;
}
function normalizeEmployeeBusinessDate(
  value
) {
  if (!value) {
    return "";
  }

  if (
    typeof value ===
    "string"
  ) {
    const normalized =
      value.trim();

    if (
      /^\d{4}-\d{2}-\d{2}$/.test(
        normalized
      )
    ) {
      return normalized;
    }

    if (
      /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(
        normalized
      )
    ) {
      return normalized.slice(
        0,
        10
      );
    }
  }

  const date =
    value instanceof Date
      ? value
      : new Date(
          value
        );

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "";
  }

  const parts =
    new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone:
          EMPLOYEE_TIME_ZONE,
        year:
          "numeric",
        month:
          "2-digit",
        day:
          "2-digit",
      }
    ).formatToParts(
      date
    );

  const values =
    Object.fromEntries(
      parts
        .filter(
          (part) =>
            [
              "year",
              "month",
              "day",
            ].includes(
              part.type
            )
        )
        .map(
          (part) => [
            part.type,
            part.value,
          ]
        )
    );

  if (
    !values.year ||
    !values.month ||
    !values.day
  ) {
    return "";
  }

  return (
    `${values.year}-` +
    `${values.month}-` +
    `${values.day}`
  );
}

function formatDate(value) {
  if (!value) {
    return "Not Set";
  }

  const dateOnly =
    normalizeEmployeeBusinessDate(
      value
    );

  if (!dateOnly) {
    return "Invalid date";
  }

  const parsed =
    new Date(
      `${dateOnly}T00:00:00+08:00`
    );

  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat(
    "en-PH",
    {
      timeZone:
        EMPLOYEE_TIME_ZONE,
      year:
        "numeric",
      month:
        "long",
      day:
        "2-digit",
      hour12:
        true,
    }
  ).format(
    parsed
  );
}

function getEmployeeReportFilenameDate() {
  return normalizeEmployeeBusinessDate(
    new Date()
  );
}
function normalizeIncidentStatus(status) {
  const value = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, " ");
  if (value === "resolved" || value === "closed") {
    return "Closed";
  }
  if (value === "for review") {
    return "For Review";
  }
  if (value === "investigating") {
    return "Investigating";
  }
  return "Open";
}
function getDaysLabel(expirationDate) {
  const daysRemaining = getDaysUntilExpiration(expirationDate);
  if (daysRemaining === null) {
    return expirationDate
      ? "Invalid expiration date"
      : "No expiration date recorded";
  }
  if (daysRemaining < 0) {
    const elapsedDays = Math.abs(daysRemaining);
    return `Expired ${elapsedDays} day${
      elapsedDays === 1 ? "" : "s"
    } ago`;
  }
  if (daysRemaining === 0) {
    return "Expires today";
  }
  return `Expires in ${daysRemaining} day${
    daysRemaining === 1 ? "" : "s"
  }`;
}
function getIncidentTimestamp(incident) {
  const dateValue =
    incident?.reportedAt ||
    incident?.reported_at ||
    incident?.date ||
    incident?.incidentDate ||
    incident?.incident_date ||
    incident?.createdAt ||
    incident?.created_at ||
    "";
  const timestamp = new Date(dateValue).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}
function getEmployeeId(employee) {
  return String(
    employee?.id ??
      employee?.employeeId ??
      employee?.employee_id ??
      ""
  ).trim();
}
function getEmployeeName(employee) {
  return (
    employee?.name ||
    employee?.fullName ||
    employee?.full_name ||
    "Employee"
  );
}

function cleanReportValue(
  value,
  fallback = "-"
) {
  const normalized =
    String(
      value ?? ""
    ).trim();

  return normalized ||
    fallback;
}

function normalizeUserRole(value) {
  return String(
    value || ""
  )
    .trim()
    .toUpperCase()
    .replace(
      /[\s-]+/g,
      "_"
    );
}

function getReportGeneratedBy(
  user
) {
  const firstName =
    cleanReportValue(
      user?.first_name ||
        user?.firstName,
      ""
    );

  const lastName =
    cleanReportValue(
      user?.last_name ||
        user?.lastName,
      ""
    );

  const composedName =
    [
      firstName,
      lastName,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

  return cleanReportValue(
    user?.full_name ||
      user?.fullName ||
      composedName ||
      user?.name,
    "Authorized User"
  );
}

function sanitizeReportFilePart(
  value
) {
  return String(
    value || ""
  )
    .trim()
    .replace(
      /[^a-z0-9_-]+/gi,
      "_"
    )
    .replace(
      /^_+|_+$/g,
      ""
    )
    .slice(
      0,
      80
    ) ||
    "Employee";
}

function fileToDataUrl(
  blob
) {
  return new Promise(
    (
      resolve,
      reject
    ) => {
      const reader =
        new FileReader();

      reader.onload =
        () =>
          resolve(
            String(
              reader.result ||
                ""
            )
          );

      reader.onerror =
        () =>
          reject(
            new Error(
              "Unable to read Welljob logo."
            )
          );

      reader.readAsDataURL(
        blob
      );
    }
  );
}

async function loadEmployeeReportLogoDataUrl() {
  try {
    const response =
      await fetch(
        welljobLogoUrl
      );

    if (!response.ok) {
      return "";
    }

    const blob =
      await response.blob();

    return await fileToDataUrl(
      blob
    );
  } catch {
    /*
     * The employee report remains available even if
     * the bundled logo cannot be decoded by the browser.
     */
    return "";
  }
}

function getEmployeeReportIncidentDate(
  incident
) {
  const value =
    incident?.date ||
    incident?.incidentDate ||
    incident?.incident_date ||
    incident?.reportedAt ||
    incident?.reported_at ||
    incident?.createdAt ||
    incident?.created_at;

  if (!value) {
    return "-";
  }

  const dateOnly =
    normalizeEmployeeBusinessDate(
      value
    );

  if (!dateOnly) {
    return cleanReportValue(
      value
    );
  }

  const parsed =
    new Date(
      `${dateOnly}T00:00:00+08:00`
    );

  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return cleanReportValue(
      value
    );
  }

  return new Intl.DateTimeFormat(
    "en-PH",
    {
      timeZone:
        EMPLOYEE_TIME_ZONE,
      year:
        "numeric",
      month:
        "short",
      day:
        "2-digit",
    }
  ).format(
    parsed
  );
}

function getEmployeeReportIncidentDetails(
  incident
) {
  const description =
    cleanReportValue(
      incident?.description,
      ""
    );

  const sanction =
    cleanReportValue(
      incident?.sanction ||
        incident?.policySanction ||
        incident?.policy_sanction ||
        incident?.actionTaken ||
        incident?.action_taken,
      "For HR Review"
    );

  return [
    description
      ? `Description: ${description}`
      : "",
    `Sanction: ${sanction}`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function buildEmployeeProfilePdf({
  employee,
  employeeIncidents,
  deploymentGroups,
  pendingDeploymentAttempt,
  user,
  isHRCoordinator,
}) {
  const doc =
    new jsPDF({
      orientation:
        "portrait",
      unit:
        "mm",
      format:
        "a4",
    });

  const logoDataUrl = await loadEmployeeReportLogoDataUrl();

  const employeeName =
    getEmployeeName(
      employee
    );

  const employeeId =
    getEmployeeId(
      employee
    );

  const workforceStatus =
    getEmployeeWorkforceStatus(
      employee
    );

  const employmentStatus =
    getEmployeeEmploymentStatus(
      employee,
      workforceStatus
    );

  const workforceLabel =
    getWorkforceStatusLabel(
      workforceStatus
    );

  const workforceDescription =
    getPlacementWorkflowNote(
      workforceStatus,
      pendingDeploymentAttempt
    );

  const birthday =
    getEmployeeBirthday(
      employee
    );

  const age =
    getEmployeeAge(
      birthday
    );

  const dateHired =
    getEmployeeDateHired(
      employee
    );

  const deploymentDate =
    getEmployeeDeploymentDate(
      employee,
      workforceStatus
    );

  const company =
    cleanReportValue(
      employee?.company,
      "Not recorded"
    );

  const position =
    cleanReportValue(
      employee?.position ||
        employee?.jobTitle ||
        employee?.job_title ||
        employee?.jobPosition ||
        employee?.job_position,
      "Not recorded"
    );

  const companyLabel =
    "Client Company";

  const positionLabel =
    "Position";

  const generatedBy =
    getReportGeneratedBy(
      user
    );

  const contentStartY = addReportHeader({
    doc,
    logoDataUrl,
    title: "Employee Profile Report",
    metadata: [
      ["Employee", employeeName],
      ["Employee ID", employeeId || "Not recorded"],
      ["Prepared by", getReportUserName(user) || generatedBy],
      ["Role", getReportUserRole(user)],
      ["Generated on", formatReportDateTime()],
    ],
  });

  doc.setFontSize(
    11
  );

  doc.setFont(
    undefined,
    "bold"
  );

  doc.setTextColor(
    15,
    23,
    42
  );

  doc.text(
    "Employee Information",
    14,
    contentStartY + 2
  );

  autoTable(
    doc,
    {
      startY:
        contentStartY + 6,

      /*
       * Employee identity belongs in the profile table.
       * The report header is reserved for report metadata
       * such as generated-by and generated-on details.
       */
      body: [
        [
          "Employee Name",
          employeeName,
          "Employee ID",
          employeeId ||
            "-",
        ],
        [
          "Employment Status",
          employmentStatus ||
            "Not recorded",
          "Workforce Status",
          workforceLabel,
        ],
        [
          "Workforce Description",
          workforceDescription,
          "",
          "",
        ],
        [
          "Birthday",
          birthday
            ? formatDate(
                birthday
              )
            : "Not yet recorded",
          "Age",
          age !== null
            ? `${age} year${
                age === 1
                  ? ""
                  : "s"
              } old`
            : "Not available",
        ],
        [
          "Date Hired",
          dateHired
            ? formatDate(
                dateHired
              )
            : "Not yet recorded",
          companyLabel,
          company,
        ],
        [
          positionLabel,
          position,
          "Deployment Date",
          workforceStatus ===
            "Deployed"
            ? (
                deploymentDate
                  ? formatDate(
                      deploymentDate
                    )
                  : "Not recorded"
              )
            : "Not yet deployed",
        ],
      ],

      theme:
        "grid",

      styles: {
        fontSize: 8,
        cellPadding: 2.6,
        valign:
          "middle",
        lineColor: [
          203,
          213,
          225,
        ],
        lineWidth: 0.15,
      },

      columnStyles: {
        0: {
          cellWidth: 31,
          fontStyle:
            "bold",
          fillColor: [
            248,
            250,
            252,
          ],
          textColor: [
            51,
            65,
            85,
          ],
        },
        1: {
          cellWidth: 60,
        },
        2: {
          cellWidth: 31,
          fontStyle:
            "bold",
          fillColor: [
            248,
            250,
            252,
          ],
          textColor: [
            51,
            65,
            85,
          ],
        },
        3: {
          cellWidth: 60,
        },
      },
    }
  );

  const safeDeploymentGroups = deploymentGroups || { current: [], previous: [] };
  const currentDeployments = Array.isArray(safeDeploymentGroups.current)
    ? safeDeploymentGroups.current
    : [];
  const previousDeployments = Array.isArray(safeDeploymentGroups.previous)
    ? safeDeploymentGroups.previous
    : [];

  let deploymentSectionY = (doc.lastAutoTable?.finalY || contentStartY + 40) + 9;
  addReportSectionTitle(doc, "Current Deployment", deploymentSectionY);
  if (currentDeployments.length) {
    autoTable(doc, {
      startY: deploymentSectionY + 4,
      head: [["Client Company", "Position", "Deployment Start", "Current Deployment Status"]],
      body: currentDeployments.map((deployment) => [
        cleanReportValue(deployment.company, "Not recorded"),
        cleanReportValue(deployment.position, "Not recorded"),
        deployment.startDate ? formatDate(deployment.startDate) : "Not recorded",
        cleanReportValue(deployment.displayStatus, "Deployed"),
      ]),
      ...getReportTableStyles({ fontSize: 8, cellPadding: 2 }),
      margin: { left: 14, right: 14, top: 18, bottom: 17 },
      rowPageBreak: "avoid",
    });
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text("No active deployment.", 14, deploymentSectionY + 6);
  }

  deploymentSectionY = currentDeployments.length
    ? doc.lastAutoTable.finalY + 9
    : deploymentSectionY + 13;
  if (previousDeployments.length) {
    addReportSectionTitle(doc, "Previous Deployments", deploymentSectionY);
    autoTable(doc, {
      startY: deploymentSectionY + 4,
      head: [["Client Company", "Position", "Start Date", "End Date", "End Reason", "Final Deployment Status"]],
      body: previousDeployments.map((deployment) => [
          cleanReportValue(deployment.company, "Not recorded"),
          cleanReportValue(deployment.position, "Not recorded"),
          deployment.startDate ? formatDate(deployment.startDate) : "Not recorded",
          deployment.endDate ? formatDate(deployment.endDate) : "Not recorded",
          getDeploymentEndReasonDisplay(deployment.endReason, "Not recorded"),
          cleanReportValue(deployment.displayStatus, "Status unavailable"),
      ]),
      ...getReportTableStyles({ fontSize: 7.2, cellPadding: 1.8 }),
      margin: { left: 14, right: 14, top: 18, bottom: 17 },
      rowPageBreak: "avoid",
      didDrawPage: (data) => {
        if (data.pageNumber > 1) addReportContinuationHeader(doc, "Employee Profile Report");
      },
    });
  }

  const incidentSectionY = (doc.lastAutoTable?.finalY || deploymentSectionY + 20) + 10;

  doc.setFontSize(
    11
  );

  doc.setFont(
    undefined,
    "bold"
  );

  doc.setTextColor(
    15,
    23,
    42
  );

  doc.text(
    "Incident History",
    14,
    incidentSectionY
  );

  doc.setFontSize(
    7.5
  );

  doc.setFont(
    undefined,
    "normal"
  );

  doc.setTextColor(
    71,
    85,
    105
  );

  doc.text(
    isHRCoordinator
      ? "Detailed incident records are limited to cases authorized for the coordinator's assigned company."
      : "Incident records shown below are the authorized history available for this employee.",
    14,
    incidentSectionY +
      5
  );

  const sortedIncidents =
    (
      Array.isArray(
        employeeIncidents
      )
        ? [
            ...employeeIncidents,
          ]
        : []
    ).sort(
      (
        first,
        second
      ) =>
        getIncidentTimestamp(
          second
        ) -
        getIncidentTimestamp(
          first
        )
    );

  const incidentRows =
    sortedIncidents.length >
    0
      ? sortedIncidents.map(
          (incident) => [
            formatIncidentId(
              incident?.id
            ),
            getEmployeeReportIncidentDate(
              incident
            ),
            cleanReportValue(
              incident?.violation ||
                incident?.violationType ||
                incident?.violation_type,
              "No violation type"
            ),
            cleanReportValue(
              incident?.severity,
              "Minor"
            ),
            cleanReportValue(
              incident?.status,
              "Open"
            ),
            getEmployeeReportIncidentDetails(
              incident
            ),
          ]
        )
      : [[
          "-",
          "-",
          "No incident records available for this employee.",
          "-",
          "-",
          "-",
        ]];

  autoTable(
    doc,
    {
      startY:
        incidentSectionY +
        9,

      margin: {
        top: 18,
        left: 14,
        right: 14,
        bottom: 17,
      },

      head: [[
        "Case No.",
        "Date Reported",
        "Type of Concern",
        "Severity",
        "Case Status",
        "Details",
      ]],

      body:
        incidentRows,

      theme:
        "grid",

      styles: {
        fontSize: 6.8,
        cellPadding: 1.8,
        overflow:
          "linebreak",
        valign:
          "top",
      },

      headStyles: {
        fillColor: [
          30,
          41,
          59,
        ],
        fontSize: 7.5,
      },

      alternateRowStyles: {
        fillColor: [
          248,
          250,
          252,
        ],
      },

      columnStyles: {
        0: {
          cellWidth: 20,
        },
        1: {
          cellWidth: 22,
        },
        2: {
          cellWidth: 37,
        },
        3: {
          cellWidth: 17,
        },
        4: {
          cellWidth: 18,
        },
        5: {
          cellWidth: 68,
        },
      },

      didDrawPage: (
        data
      ) => {
        if (
          data.pageNumber >
          1
        ) {
          addReportContinuationHeader(
            doc,
            "Employee Profile Report"
          );
        }
      },
    }
  );

  /*
   * SECURITY / PRIVACY:
   *
   * The PDF intentionally excludes:
   * - Compliance Status
   * - compliance document status
   * - government reference/document numbers
   * - compliance files
   *
   * Incident rows use only the already-authorized
   * EmployeeModal incident dataset. No extra Incident
   * request is performed for PDF generation.
   */
  addReportFooters(doc, {
    reportTitle: "Employee Profile Report",
    advisory: "Confidential employee record — authorized HR use only.",
  });

  return doc;
}

function getEmployeeBirthday(employee) {
  return (
    employee?.birthday ||
    employee?.dateOfBirth ||
    employee?.date_of_birth ||
    ""
  );
}

function getEmployeeDateHired(
  employee
) {
  return String(
    employee?.dateHired ||
      employee?.date_hired ||
      ""
  ).trim();
}

function getEmployeeDeploymentDate(
  employee,
  workforceStatus
) {
  if (
    workforceStatus !==
    "Deployed"
  ) {
    return "";
  }

  return String(
    employee?.contractStart ||
      employee?.contract_start ||
      employee?.deploymentStart ||
      employee?.deployment_start ||
      ""
  ).trim();
}

function getEmployeeWorkforceStatus(
  employee
) {
  const value =
    String(
      employee?.workforceStatus ||
      employee?.workforce_status ||
      employee?.status ||
      ""
    ).trim();

  if (
    [
      "Floating / Standby",
      "For Deployment",
      "Deployed",
    ].includes(
      value
    )
  ) {
    return value;
  }

  return "";
}

function getEmployeeEmploymentStatus(
  employee,
  workforceStatus
) {
  const value =
    String(
      employee?.employmentStatus ||
      employee?.employment_status ||
      ""
    ).trim();

  if (
    [
      "Active",
      "Resigned",
      "Terminated",
    ].includes(
      value
    )
  ) {
    return value;
  }

  if (
    [
      "Floating / Standby",
      "For Deployment",
      "Deployed",
    ].includes(
      workforceStatus
    )
  ) {
    return "Active";
  }

  if (
    [
      "Resigned",
      "Terminated",
    ].includes(
      String(
        employee?.status ||
        ""
      ).trim()
    )
  ) {
    return String(
      employee.status
    ).trim();
  }

  return "";
}

function getWorkforceStatusLabel(
  workforceStatus
) {
  return (
    workforceStatus ||
    "Not recorded"
  );
}

function getPlacementWorkflowNote(
  workforceStatus,
  pendingAttempt
) {
  if (
    workforceStatus ===
    "Deployed"
  ) {
    return "Currently deployed to the assigned client company.";
  }

  if (
    workforceStatus ===
    "For Deployment"
  ) {
    return pendingAttempt?.scheduledDate
      ? "Deployment is scheduled and awaiting arrival confirmation by the HR Coordinator."
      : "The employee is awaiting a deployment schedule.";
  }

  if (
    workforceStatus ===
    "Floating / Standby"
  ) {
    return "The employee is Floating / Standby with a designated client company and position before deployment.";
  }

  return "Deployment information is not available.";
}

function getEmployeeAge(birthday) {
  if (!birthday) {
    return null;
  }

  const normalizedBirthday =
    normalizeEmployeeBusinessDate(
      birthday
    );

  const match =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(
      normalizedBirthday
    );

  if (!match) {
    return null;
  }

  const birthYear =
    Number(match[1]);

  const birthMonth =
    Number(match[2]);

  const birthDay =
    Number(match[3]);

  const validationDate =
    new Date(
      Date.UTC(
        birthYear,
        birthMonth - 1,
        birthDay
      )
    );

  if (
    validationDate.getUTCFullYear() !==
      birthYear ||
    validationDate.getUTCMonth() !==
      birthMonth - 1 ||
    validationDate.getUTCDate() !==
      birthDay
  ) {
    return null;
  }

  const today =
    normalizeEmployeeBusinessDate(
      new Date()
    );

  const todayMatch =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(
      today
    );

  if (!todayMatch) {
    return null;
  }

  const currentYear =
    Number(
      todayMatch[1]
    );

  const currentMonth =
    Number(
      todayMatch[2]
    );

  const currentDay =
    Number(
      todayMatch[3]
    );

  let age =
    currentYear -
    birthYear;

  const birthdayHasNotOccurredThisYear =
    currentMonth <
      birthMonth ||
    (
      currentMonth ===
        birthMonth &&
      currentDay <
        birthDay
    );

  if (
    birthdayHasNotOccurredThisYear
  ) {
    age -= 1;
  }

  if (
    age < 0 ||
    age > 150
  ) {
    return null;
  }

  return age;
}
function normalizeIncident(incident = {}) {
  const date =
    incident.reportedAt ||
    incident.reported_at ||
    incident.date ||
    incident.incidentDate ||
    incident.incident_date ||
    incident.createdAt ||
    incident.created_at ||
    "";
  const violation =
    incident.violation ||
    incident.violationType ||
    incident.violation_type ||
    "No violation type";
  return {
    ...incident,
    id: incident.id,
    displayId: formatIncidentId(incident.id),
    employeeId:
      incident.employeeId ||
      incident.employee_id ||
      incident.empId ||
      incident.employeeID ||
      "",
    employee:
      incident.employee ||
      incident.employeeName ||
      incident.employee_name ||
      "Unknown Employee",
    violation,
    violationType: violation,
    severity: incident.severity || "Minor",
    status: normalizeIncidentStatus(incident.status),
    date,
    reportedAt: incident.reportedAt || incident.reported_at || date,
    createdAt: incident.createdAt || incident.created_at || date,
    description: incident.description || "",
    recommendation: incident.recommendation || "",
    sanction:
      incident.sanction ||
      incident.actionTaken ||
      incident.action_taken ||
      "For HR Review",
  };
}
function buildDocumentFile(document = {}) {
  const rawPath =
    document.filePath ||
    document.file_path ||
    document.url ||
    (typeof document.file === "string" ? document.file : "");
  if (!rawPath) {
    return null;
  }
  const normalizedPath = String(rawPath).split("\\").join("/");
  const cleanPath = normalizedPath.toLowerCase().split("?")[0];
  return {
    documentId: document.id,
    name:
      document.fileName ||
      document.file_name ||
      normalizedPath.split("/").pop()?.split("?")[0] ||
      document.name ||
      "Uploaded file",
    type: cleanPath.endsWith(".pdf")
      ? "application/pdf"
      : "image/*",
  };
}
function normalizeDocument(document = {}) {
  const expirationDate =
    document.expirationDate ||
    document.expiration_date ||
    "";

  const file =
    buildDocumentFile(document);

  const documentOption =
    DOCUMENT_OPTIONS_BY_NAME.get(
      document.name
    );

  const expirable =
    EXPIRABLE_DOCUMENT_NAMES.has(
      document.name
    );

  const documentNumber =
    normalizeEmployeeDocumentNumber(
      document.documentNumber ??
        document.document_number
    );

  return {
    ...document,
    expirationDate,
    documentNumber,
    documentNumberLabel:
      documentOption?.documentNumberLabel ||
      "Document Number",
    requiresDocumentNumber:
      Boolean(
        documentOption?.requiresDocumentNumber
      ),
    file,
    expirable,
    status: !file
      ? "No Data"
      : expirable
        ? getExpirationStatus(expirationDate)
        : "Valid",
  };
}
function getEmployeeInitials(name) {
  return (
    String(name || "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "E"
  );
}
function getSeverityKPILevel(severity) {
  if (severity === "Critical") {
    return "Critical Concern";
  }
  if (severity === "Major") {
    return "Needs Improvement";
  }
  return "Minor Concern";
}
function parseHistoricalSummary(data, expectedEmployeeId) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error("Invalid incident summary response.");
  }
  if (
    String(data.employeeId ?? "") !==
    String(expectedEmployeeId)
  ) {
    throw new Error("Incident summary employee ID mismatch.");
  }
  const summary = data.summary;
  if (
    !summary ||
    typeof summary !== "object" ||
    Array.isArray(summary)
  ) {
    throw new Error("Incident summary is unavailable.");
  }
  const requiredFields = [
    "total",
    "open",
    "closed",
    "critical",
  ];
  const validated = {};
  for (const field of requiredFields) {
    const rawValue = summary[field];
    if (
      rawValue === null ||
      rawValue === undefined ||
      rawValue === ""
    ) {
      throw new Error(`Missing incident summary field: ${field}`);
    }
    const value = Number(rawValue);
    if (
      !Number.isSafeInteger(value) ||
      value < 0
    ) {
      throw new Error(`Invalid incident summary field: ${field}`);
    }
    validated[field] = value;
  }

  const decimalFields = [
    "severityScore",
    "historicalSeverityScore",
    "activeSeverityScore",
  ];

  for (const field of decimalFields) {
    const value = Number(summary[field]);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`Invalid incident summary field: ${field}`);
    }
    validated[field] = value;
  }

  validated.activeTotal = Number(summary.activeTotal || 0);
  validated.activeCritical = Number(summary.activeCritical || 0);
  validated.behaviorTrend =
    String(summary.behaviorTrend || "Insufficient Data");
  validated.monthsWithoutNewIncident =
    summary.monthsWithoutNewIncident === null ||
    summary.monthsWithoutNewIncident === undefined
      ? null
      : Number(summary.monthsWithoutNewIncident);
  if (
    validated.open + validated.closed !== validated.total ||
    validated.critical > validated.total
  ) {
    throw new Error("Inconsistent incident summary totals.");
  }
  return validated;
}
export default function EmployeeModal({
  employee,
  onClose,
  initialOpenCompliance = false,
  initialComplianceDocumentId = "",
  initialComplianceDocumentName = "",
}) {
  const { user } = useAuth();

  const userRole =
    normalizeUserRole(
      user?.role
    );

  const isHRCoordinator =
    userRole ===
    "HR_COORDINATOR";

  const canExportEmployeeProfile =
    [
      "SUPER_ADMIN",
      "HR_MANAGER",
      "HR_STAFF",
      "HR_COORDINATOR",
    ].includes(
      userRole
    );

  const employeeName = getEmployeeName(employee);
  const employeeId = getEmployeeId(employee);

  const complianceTargetDocumentId =
    String(
      initialComplianceDocumentId ??
        ""
    ).trim();

  const complianceTargetDocumentName =
    String(
      initialComplianceDocumentName ??
        ""
    )
      .trim()
      .toLowerCase();

  const employeeBirthday = getEmployeeBirthday(employee);
  const employeeAge = getEmployeeAge(employeeBirthday);
  const employeeDateHired =
    getEmployeeDateHired(
      employee
    );
  const employeeWorkforceStatus =
    getEmployeeWorkforceStatus(
      employee
    );
  const employeeDeploymentDate =
    getEmployeeDeploymentDate(
      employee,
      employeeWorkforceStatus
    );
  const employeeEmploymentStatus =
    getEmployeeEmploymentStatus(
      employee,
      employeeWorkforceStatus
    );
  const employeeWorkforceStatusLabel =
    getWorkforceStatusLabel(
      employeeWorkforceStatus
    );
  const hasEmployee = Boolean(employee);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewLoadingId, setPreviewLoadingId] = useState(null);
  const [previewError, setPreviewError] = useState("");
  const [isComplianceOpen, setIsComplianceOpen] =
    useState(
      Boolean(
        initialOpenCompliance
      )
    );
  const [reportAction, setReportAction] = useState("");
  const [reportError, setReportError] = useState("");
  const [historyRequest, setHistoryRequest] = useState({
    employeeId: "",
    incidents: [],
    loading: true,
    error: "",
  });
  const [summaryRequest, setSummaryRequest] = useState({
    employeeId: "",
    summary: null,
    loading: true,
    error: "",
  });
  const [deploymentRequest, setDeploymentRequest] = useState({
    employeeId: "",
    deployments: [],
    pendingAttempt: null,
    loading: true,
    error: "",
    requestVersion: 0,
  });
  const previewControllerRef = useRef(null);
  const previewUrlRef = useRef("");
  const complianceSectionRef = useRef(null);
  useEffect(() => {
    if (!hasEmployee || !employeeId) {
      setDeploymentRequest({
        employeeId: "",
        deployments: [],
        pendingAttempt: null,
        loading: false,
        error: "",
        requestVersion: 0,
      });
      return undefined;
    }

    const controller =
      new AbortController();

    setDeploymentRequest(
      (current) => ({
        employeeId,
        deployments: [],
        pendingAttempt: null,
        loading: true,
        error: "",
        requestVersion:
          current.requestVersion,
      })
    );

    async function loadEmployeeDeployments() {
      try {
        const attemptParams =
          new URLSearchParams({
            employeeId:
              String(employeeId),
            status:
              "For Deployment",
            limit:
              "1",
          });

        const [
          response,
          attemptResponse,
        ] = await Promise.all([
          authenticatedFetch(
            `${EMPLOYEE_DEPLOYMENT_API_URL}/${encodeURIComponent(employeeId)}/deployments`,
            {
              signal:
                controller.signal,
              cache:
                "no-store",
            }
          ),
          authenticatedFetch(
            `${DEPLOYMENT_ATTEMPT_API_URL}?${attemptParams.toString()}`,
            {
              signal:
                controller.signal,
              cache:
                "no-store",
            }
          ),
        ]);
        const data =
          await response
            .json()
            .catch(() => null);
        const attemptData =
          await attemptResponse
            .json()
            .catch(() => null);

        if (!response.ok) {
          throw new Error(
            data?.error ||
              data?.message ||
              `Failed to load deployment history. Status ${response.status}`
          );
        }

        const pendingAttempt =
          attemptResponse.ok &&
          Array.isArray(
            attemptData?.data
          )
            ? attemptData.data[0] ||
              null
            : null;

        if (
          !Array.isArray(
            data?.deployments
          )
        ) {
          throw new Error(
            "Invalid deployment history response."
          );
        }

        if (
          controller.signal.aborted
        ) {
          return;
        }

        setDeploymentRequest(
          (current) => ({
            employeeId,
            deployments:
              data.deployments,
            pendingAttempt,
            loading: false,
            error: "",
            requestVersion:
              current.requestVersion,
          })
        );
      } catch (error) {
        if (
          controller.signal.aborted ||
          error?.name ===
            "AbortError"
        ) {
          return;
        }

        console.error(
          "Employee deployment history fetch failed:",
          error
        );

        setDeploymentRequest(
          (current) => ({
            employeeId,
            deployments: [],
            pendingAttempt: null,
            loading: false,
            error:
              "Unable to load deployment history.",
            requestVersion:
              current.requestVersion,
          })
        );
      }
    }

    void loadEmployeeDeployments();

    return () => {
      controller.abort();
    };
  }, [
    deploymentRequest.requestVersion,
    employeeId,
    hasEmployee,
  ]);
  /*
   * ==================================================
   * COMPANY-SCOPED DETAILED INCIDENT HISTORY
   * ==================================================
   *
   * This endpoint must NOT be replaced by the
   * historical summary endpoint.
   *
   * HR Coordinators must never receive other-company
   * descriptions, sanctions, or evidence through the
   * Employee Modal.
   */
  useEffect(() => {
    if (!hasEmployee || !employeeId) {
      setHistoryRequest({
        employeeId: "",
        incidents: [],
        loading: false,
        error: "",
      });
      return undefined;
    }
    const controller = new AbortController();
    setHistoryRequest({
      employeeId,
      incidents: [],
      loading: true,
      error: "",
    });
    async function loadEmployeeIncidents() {
      try {
        const response = await authenticatedFetch(
          `${INCIDENT_API_URL}/employee/${encodeURIComponent(employeeId)}`,
          {
            signal: controller.signal,
            cache: "no-store",
          }
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            data?.error ||
              data?.message ||
              `Failed to load incidents. Status ${response.status}`
          );
        }
        if (!Array.isArray(data)) {
          throw new Error("Invalid incident history response.");
        }
        if (controller.signal.aborted) {
          return;
        }
        setHistoryRequest({
          employeeId,
          incidents: data.map(normalizeIncident),
          loading: false,
          error: "",
        });
      } catch (error) {
        if (
          controller.signal.aborted ||
          error?.name === "AbortError"
        ) {
          return;
        }
        console.error(
          "Employee incidents backend fetch failed:",
          error
        );
        setHistoryRequest({
          employeeId,
          incidents: [],
          loading: false,
          error:
            "Unable to load the latest incident history.",
        });
      }
    }
    void loadEmployeeIncidents();
    return () => {
      controller.abort();
    };
  }, [employeeId, hasEmployee]);
  /*
   * ==================================================
   * PROTECTED HISTORICAL INCIDENT SUMMARY
   * ==================================================
   *
   * Only HR_COORDINATOR calls this endpoint.
   *
   * The backend independently verifies that the
   * employee is currently assigned to the coordinator's
   * company before returning aggregate values.
   *
   * The response must contain statistics only.
   */
  useEffect(() => {
    if (
      !hasEmployee ||
      !employeeId ||
      !isHRCoordinator
    ) {
      setSummaryRequest({
        employeeId: "",
        summary: null,
        loading: false,
        error: "",
      });
      return undefined;
    }
    const controller = new AbortController();
    setSummaryRequest({
      employeeId,
      summary: null,
      loading: true,
      error: "",
    });
    async function loadHistoricalSummary() {
      try {
        const response = await authenticatedFetch(
          `${INCIDENT_API_URL}/employee/${encodeURIComponent(employeeId)}/summary`,
          {
            signal: controller.signal,
            cache: "no-store",
          }
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            data?.error ||
              data?.message ||
              `Failed to load historical summary. Status ${response.status}`
          );
        }
        const summary = parseHistoricalSummary(
          data,
          employeeId
        );
        if (controller.signal.aborted) {
          return;
        }
        setSummaryRequest({
          employeeId,
          summary,
          loading: false,
          error: "",
        });
      } catch (error) {
        if (
          controller.signal.aborted ||
          error?.name === "AbortError"
        ) {
          return;
        }
        console.error(
          "Employee historical incident summary fetch failed:",
          error
        );
        setSummaryRequest({
          employeeId,
          summary: null,
          loading: false,
          error:
            "Unable to load historical incident statistics. Risk and KPI indicators are unavailable.",
        });
      }
    }
    void loadHistoricalSummary();
    return () => {
      controller.abort();
    };
  }, [employeeId, hasEmployee, isHRCoordinator]);
  useEffect(() => {
    return () => {
      previewControllerRef.current?.abort();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = "";
      }
    };
  }, []);

  useEffect(() => {
    if (!hasEmployee) {
      return;
    }

    setIsComplianceOpen(
      Boolean(
        initialOpenCompliance
      )
    );
  }, [
    employeeId,
    hasEmployee,
    initialOpenCompliance,
  ]);

  useEffect(() => {
    if (!isComplianceOpen) {
      return undefined;
    }

    let stopHighlight = () => {};
    const scrollTimer =
      window.setTimeout(() => {
        const targetedDocument =
          complianceSectionRef.current
            ?.querySelector(
              '[data-compliance-notification-target="true"]'
            );

        if (targetedDocument) stopHighlight = highlightNotificationElement(targetedDocument);
        else if (complianceTargetDocumentId || complianceTargetDocumentName) {
          setPreviewError("This compliance document is no longer available. Refresh the employee record and try again.");
        }

        (
          targetedDocument ||
          complianceSectionRef.current
        )?.scrollIntoView({
          behavior: "smooth",
          block:
            targetedDocument
              ? "center"
              : "start",
        });
      }, 120);

    return () => {
      stopHighlight();
      window.clearTimeout(
        scrollTimer
      );
    };
  }, [
    complianceTargetDocumentId,
    complianceTargetDocumentName,
    isComplianceOpen,
  ]);
  /*
   * ==================================================
   * DOCUMENT SUMMARY
   * ==================================================
   */
  const documentSummary = useMemo(() => {
    const documents = parseEmployeeDocuments(
      employee?.documents
    ).map(normalizeDocument);
    return documents.reduce(
      (summary, document) => {
        summary.documents.push(document);
        if (document.status === "Expired") {
          summary.expired.push(document);
        } else if (document.status === "Expiring Soon") {
          summary.expiringSoon.push(document);
        } else if (document.status === "No Data") {
          summary.noData.push(document);
        }
        return summary;
      },
      {
        documents: [],
        expired: [],
        expiringSoon: [],
        noData: [],
      }
    );
  }, [employee?.documents]);
  /*
   * Guard against showing stale incident data when
   * the modal switches to a different employee.
   */
  const historyIsCurrent =
    historyRequest.employeeId === employeeId &&
    Boolean(employeeId);
  const historyLoading =
    hasEmployee &&
    (!historyIsCurrent || historyRequest.loading);
  const historyError = historyIsCurrent
    ? historyRequest.error
    : "";
  const historyAvailable =
    historyIsCurrent &&
    !historyRequest.loading &&
    !historyRequest.error;
  const employeeIncidents = useMemo(
    () => (historyAvailable ? historyRequest.incidents : []),
    [historyAvailable, historyRequest.incidents]
  );
  const deploymentIsCurrent =
    deploymentRequest.employeeId ===
      employeeId &&
    Boolean(employeeId);
  const deploymentLoading =
    hasEmployee &&
    (
      !deploymentIsCurrent ||
      deploymentRequest.loading
    );
  const deploymentError =
    deploymentIsCurrent
      ? deploymentRequest.error
      : "";
  const deploymentGroups = useMemo(
    () =>
      groupEmployeeDeployments(
        deploymentIsCurrent &&
          !deploymentRequest.loading &&
          !deploymentRequest.error
          ? deploymentRequest.deployments
          : []
      ),
    [
      deploymentIsCurrent,
      deploymentRequest.deployments,
      deploymentRequest.error,
      deploymentRequest.loading,
    ]
  );
  const pendingDeploymentAttempt =
    deploymentIsCurrent &&
    !deploymentRequest.loading
      ? deploymentRequest.pendingAttempt
      : null;
  const employeeKpiDecisionSupport = useMemo(
    () =>
      historyAvailable
        ? buildEmployeeDetailsDecisionSupport(
            employeeIncidents
          )
        : null,
    [employeeIncidents, historyAvailable]
  );
  /*
   * Detailed incident summary for non-coordinator
   * roles. This preserves the original modal behavior.
   */
  const detailedIncidentSummary = useMemo(() => {
    const historicalSummary = employeeIncidents.reduce(
      (summary, incident) => {
        summary.total += 1;
        if (OPEN_INCIDENT_STATUSES.has(incident.status)) {
          summary.open += 1;
        }
        if (incident.status === "Closed") {
          summary.closed += 1;
        }
        if (incident.severity === "Critical") {
          summary.critical += 1;
        }
        return summary;
      },
      {
        ...EMPTY_INCIDENT_SUMMARY,
      }
    );
    const severitySnapshot =
      employeeKpiDecisionSupport?.severitySnapshot ||
      calculateSeveritySnapshot(employeeIncidents);

    return {
      ...historicalSummary,
      activeTotal:
        severitySnapshot.activeViolationCount,
      activeCritical:
        severitySnapshot.activeCriticalIncidentCount,
      severityScore:
        severitySnapshot.activeSeverityScore,
      historicalSeverityScore:
        severitySnapshot.historicalSeverityScore,
      activeSeverityScore:
        severitySnapshot.activeSeverityScore,
      behaviorTrend:
        severitySnapshot.behaviorTrend,
      monthsWithoutNewIncident:
        severitySnapshot.monthsWithoutNewIncident,
    };
  }, [employeeIncidents, employeeKpiDecisionSupport]);
  /*
   * The coordinator's historical summary is usable
   * only when it belongs to the selected employee
   * and the request completed successfully.
   */
  const summaryIsCurrent =
    summaryRequest.employeeId === employeeId &&
    Boolean(employeeId);
  const historicalSummaryLoading =
    hasEmployee &&
    isHRCoordinator &&
    (!summaryIsCurrent || summaryRequest.loading);
  const historicalSummaryError =
    isHRCoordinator && summaryIsCurrent
      ? summaryRequest.error
      : "";
  const historicalSummaryAvailable =
    isHRCoordinator &&
    summaryIsCurrent &&
    !summaryRequest.loading &&
    !summaryRequest.error &&
    summaryRequest.summary !== null;
  /*
   * IMPORTANT:
   * Never fall back to company-scoped incidents when
   * the coordinator's historical summary fails.
   *
   * Such a fallback would incorrectly turn a previous
   * company's incident history into zero incidents.
   */
  const incidentSummary = isHRCoordinator
    ? historicalSummaryAvailable
      ? summaryRequest.summary
      : null
    : historyAvailable
      ? detailedIncidentSummary
      : null;
  const incidentSummaryLoading = isHRCoordinator
    ? historicalSummaryLoading
    : historyLoading;
  const incidentSummaryAvailable =
    incidentSummary !== null;
  const decisionSupport = useMemo(() => {
    if (isHRCoordinator) {
      const awareness =
        buildCoordinatorAwarenessDecisionSupport(
          incidentSummary
        );

      return {
        kpiLevel:
          awareness.kpiLevel,
        riskLevel:
          awareness.riskLevel,
        recommendation:
          awareness.awarenessMessage,
        reason:
          awareness.awarenessReason,
        correctiveIntervention:
          "Restricted",
        correctiveInterventionReason:
          "Corrective intervention details require authorized HR management review.",
      };
    }

    if (!employeeKpiDecisionSupport) {
      return {
        kpiLevel: "Unavailable",
        riskLevel: "Unavailable",
        recommendation: "Unavailable",
        reason:
          "Incident statistics are unavailable. No recommendation can be generated from incomplete data.",
        correctiveIntervention:
          "Unavailable",
        correctiveInterventionReason:
          "Incident statistics are unavailable. No corrective intervention can be generated from incomplete data.",
      };
    }

    return {
      kpiLevel:
        employeeKpiDecisionSupport.kpiLevel,
      riskLevel:
        employeeKpiDecisionSupport.riskLevel,
      recommendation:
        employeeKpiDecisionSupport.suggestedHRAction,
      reason:
        employeeKpiDecisionSupport.suggestedHRActionReason,
      correctiveIntervention:
        employeeKpiDecisionSupport.correctiveIntervention,
      correctiveInterventionReason:
        employeeKpiDecisionSupport.correctiveInterventionReason,
    };
  }, [
    employeeKpiDecisionSupport,
    incidentSummary,
    isHRCoordinator,
  ]);
  const recentIncidents = useMemo(
    () =>
      [...employeeIncidents]
        .sort(
          (first, second) =>
            getIncidentTimestamp(second) -
            getIncidentTimestamp(first)
        )
        .slice(0, 5),
    [employeeIncidents]
  );
  if (!employee) {
    return null;
  }
  const {
    documents,
    expired,
    expiringSoon,
    noData,
  } = documentSummary;
  const {
    kpiLevel,
    riskLevel,
    recommendation,
    reason,
    correctiveIntervention,
    correctiveInterventionReason,
  } = decisionSupport;
  const hasAttentionNeeded =
    expired.length > 0 ||
    expiringSoon.length > 0 ||
    noData.length > 0;
  const companyDisplay =
    String(
      employee?.company ||
      ""
    ).trim() ||
    "Not recorded";

  const positionDisplay =
    String(
      employee?.position ||
      employee?.jobTitle ||
      employee?.job_title ||
      employee?.jobPosition ||
      employee?.job_position ||
      ""
    ).trim() ||
    "Not recorded";

  const placementWorkflowNote =
    getPlacementWorkflowNote(
      employeeWorkforceStatus,
      pendingDeploymentAttempt
    );

  const employeeInitials =
    getEmployeeInitials(employeeName);
  /*
   * Loading and unavailable indicators must not be
   * displayed as genuine KPI or Risk classifications.
   */
  const displayedRiskLevel = incidentSummaryLoading
    ? "Loading..."
    : riskLevel;
  const displayedKPILevel = incidentSummaryLoading
    ? "Loading..."
    : kpiLevel;
  const displayedRecommendation = incidentSummaryLoading
    ? "Loading..."
    : recommendation;
  const displayedRecommendationReason = incidentSummaryLoading
    ? "Loading incident statistics..."
    : reason;
  const displayedCorrectiveIntervention = incidentSummaryLoading
    ? "Loading..."
    : correctiveIntervention;
  const displayedCorrectiveInterventionReason = incidentSummaryLoading
    ? "Loading incident statistics..."
    : correctiveInterventionReason;
  const getDisplayedStatistic = (field) => {
    if (incidentSummaryLoading) {
      return "...";
    }
    if (!incidentSummaryAvailable) {
      return "Unavailable";
    }
    return incidentSummary[field];
  };

  const employeeReportReady =
    canExportEmployeeProfile &&
    historyAvailable &&
    !historyLoading &&
    !historyError &&
    deploymentIsCurrent &&
    !deploymentLoading &&
    !deploymentError;

  const employeeReportDisabled =
    !employeeReportReady ||
    Boolean(
      reportAction
    );

  const handleDownloadEmployeeReport =
    async () => {
      if (
        !employeeReportReady
      ) {
        setReportError(
          historyLoading
            ? "Please wait until the employee incident history finishes loading."
            : deploymentLoading
              ? "Please wait until the employee deployment history finishes loading."
              : "Employee incident or deployment history is unavailable. A complete profile report cannot be generated."
        );

        return;
      }

      setReportError(
        ""
      );

      setReportAction(
        "download"
      );

      try {
        const doc =
          await buildEmployeeProfilePdf({
            employee,
            employeeIncidents,
            deploymentGroups,
            pendingDeploymentAttempt,
            user,
            isHRCoordinator,
          });

        const safeName =
          sanitizeReportFilePart(
            employeeName
          );

        const safeId =
          sanitizeReportFilePart(
            employeeId ||
              "No_ID"
          );

        const dateStamp =
          getEmployeeReportFilenameDate();

        doc.save(
          `Welljob_Employee_Profile_${safeId}_${safeName}_${dateStamp}.pdf`
        );
      } catch (error) {
        console.error(
          "Employee profile PDF download failed:",
          error
        );

        setReportError(
          "Unable to generate the employee profile PDF."
        );
      } finally {
        setReportAction(
          ""
        );
      }
    };

  const handlePrintEmployeeReport =
    async () => {
      if (
        !employeeReportReady
      ) {
        setReportError(
          historyLoading
            ? "Please wait until the employee incident history finishes loading."
            : deploymentLoading
              ? "Please wait until the employee deployment history finishes loading."
              : "Employee incident or deployment history is unavailable. A complete profile report cannot be generated."
        );

        return;
      }

      /*
       * Open the print target immediately from the user
       * click so browser popup blockers do not treat the
       * later PDF navigation as an unsolicited popup.
       */
      const printWindow =
        window.open(
          "",
          "_blank"
        );

      if (!printWindow) {
        setReportError(
          "The browser blocked the print window. Please allow pop-ups for this site and try again."
        );

        return;
      }

      printWindow.opener =
        null;

      printWindow.document.write(
        "<!doctype html><html><head><title>Preparing Employee Profile Report</title></head><body style='font-family:Arial,sans-serif;padding:24px'>Preparing employee profile report...</body></html>"
      );

      setReportError(
        ""
      );

      setReportAction(
        "print"
      );

      try {
        const doc =
          await buildEmployeeProfilePdf({
            employee,
            employeeIncidents,
            deploymentGroups,
            pendingDeploymentAttempt,
            user,
            isHRCoordinator,
          });

        if (
          typeof doc.autoPrint ===
          "function"
        ) {
          doc.autoPrint();
        }

        const blob =
          doc.output(
            "blob"
          );

        const blobUrl =
          URL.createObjectURL(
            blob
          );

        printWindow.location.replace(
          blobUrl
        );

        window.setTimeout(
          () => {
            URL.revokeObjectURL(
              blobUrl
            );
          },
          60_000
        );
      } catch (error) {
        console.error(
          "Employee profile PDF print failed:",
          error
        );

        printWindow.close();

        setReportError(
          "Unable to prepare the employee profile report for printing."
        );
      } finally {
        setReportAction(
          ""
        );
      }
    };

  const handleToggleCompliance = () => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate(12);
    }

    setIsComplianceOpen((current) => !current);
  };

  const handleRetryDeployments = () => {
    setDeploymentRequest(
      (current) => ({
        ...current,
        requestVersion:
          current.requestVersion +
          1,
      })
    );
  };

  const handleCloseEmployee = () => {
    if (!previewFile) {
      onClose?.();
    }
  };
  const handleClosePreview = () => {
    previewControllerRef.current?.abort();
    previewControllerRef.current = null;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }
    setPreviewFile(null);
    setPreviewLoadingId(null);
  };
  const handleViewDocument = async (file) => {
    previewControllerRef.current?.abort();
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }
    const controller = new AbortController();
    previewControllerRef.current = controller;
    setPreviewFile(null);
    setPreviewError("");
    setPreviewLoadingId(file.documentId);
    try {
      const result = await fetchEmployeeDocumentPreview(
        file.documentId,
        {
          signal: controller.signal,
        }
      );
      if (controller.signal.aborted) {
        URL.revokeObjectURL(result.url);
        return;
      }
      previewUrlRef.current = result.url;
      setPreviewFile({
        url: result.url,
        type: result.mimeType,
        name: file.name,
      });
    } catch (error) {
      if (
        error?.name === "AbortError" ||
        controller.signal.aborted
      ) {
        return;
      }

      console.error(
        "Employee document preview failed:",
        error
      );

      setPreviewError(
        "Unable to open this document. Please try again."
      );
    } finally {
      if (!controller.signal.aborted) {
        setPreviewLoadingId(null);
      }
    }
  };
  return (
    <>
      <Dialog
        open={!previewFile}
        onClose={handleCloseEmployee}
        title={`${employeeName} employee record`}
        description="View employee information, incidents, compliance records, and recommended actions."
        size="xl"
        height="xl"
        showHeader={false}
        showCloseButton={false}
        closeOnOverlay
        closeOnEscape
        scrollBody={false}
        bodyClassName="min-h-0 flex-1 p-0"
        className="border-slate-200 dark:border-slate-800"
      >
        <div className="flex h-full min-h-0 flex-col bg-slate-50/60 dark:bg-slate-950">
          <header className="shrink-0 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Employee Overview
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Employee details and work status.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {canExportEmployeeProfile && (
                  <>
                    <IconButton
                      label={`Download ${employeeName} employee profile PDF`}
                      title={
                        historyLoading
                          ? "Incident history is still loading"
                          : historyError
                            ? "Incident history is unavailable"
                            : reportAction === "download"
                              ? "Generating PDF..."
                              : "Download employee profile PDF"
                      }
                      variant="ghost"
                      size="md"
                      disabled={
                        employeeReportDisabled
                      }
                      onClick={() =>
                        void handleDownloadEmployeeReport()
                      }
                    >
                      <FiDownload
                        aria-hidden="true"
                      />
                    </IconButton>

                    <IconButton
                      label={`Print ${employeeName} employee profile`}
                      title={
                        historyLoading
                          ? "Incident history is still loading"
                          : historyError
                            ? "Incident history is unavailable"
                            : reportAction === "print"
                              ? "Preparing print report..."
                              : "Print employee profile"
                      }
                      variant="ghost"
                      size="md"
                      disabled={
                        employeeReportDisabled
                      }
                      onClick={() =>
                        void handlePrintEmployeeReport()
                      }
                    >
                      <FiPrinter
                        aria-hidden="true"
                      />
                    </IconButton>
                  </>
                )}

                <IconButton
                  label="Close employee details"
                  title="Close"
                  variant="ghost"
                  size="md"
                  onClick={handleCloseEmployee}
                >
                  <FiX aria-hidden="true" />
                </IconButton>
              </div>
            </div>
            <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {employeeInitials}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-lg font-bold text-slate-900 dark:text-slate-100">
                        {employeeName}
                      </p>

                      <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {employeeId || "-"}
                      </span>
                    </div>

                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <StatusPill
                    className={getClassName(
                      STATUS_CLASSES,
                      employeeEmploymentStatus,
                      "Inactive"
                    )}
                    icon={
                      <FiShield aria-hidden="true" />
                    }
                  >
                    Employment:{" "}
                    {employeeEmploymentStatus ||
                      "Not recorded"}
                  </StatusPill>

                  <span data-employee-workforce className="inline-flex rounded-full">
                  <StatusPill
                    className={getClassName(
                      STATUS_CLASSES,
                      employeeWorkforceStatus,
                      "Floating / Standby"
                    )}
                    icon={
                      <FiBriefcase aria-hidden="true" />
                    }
                  >
                    Workforce:{" "}
                    {employeeWorkforceStatusLabel}
                  </StatusPill>
                  </span>
                </div>
              </div>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 text-slate-900 dark:text-slate-100 sm:px-6 sm:py-5">
            <div className="mx-auto max-w-[1500px] space-y-4">
              {historicalSummaryError && (
                <AlertBox tone="warning">
                  {historicalSummaryError}
                </AlertBox>
              )}
              {historyError && (
                <AlertBox tone="warning">
                  {historyError}
                </AlertBox>
              )}
              {previewError && (
                <AlertBox tone="danger">
                  {previewError}
                </AlertBox>
              )}

              {reportError && (
                <AlertBox tone="danger">
                  {reportError}
                </AlertBox>
              )}

              <div className="grid items-stretch gap-4 lg:grid-cols-2">
                <section className="h-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <SectionTitle title="Employee Information" />

                <dl className="grid gap-x-5 sm:grid-cols-2">
                  <InfoRow
                    label="Birthday"
                    value={
                      employeeBirthday
                        ? formatDate(
                            employeeBirthday
                          )
                        : "Not yet recorded"
                    }
                  />

                  <InfoRow
                    label="Age"
                    value={
                      employeeAge !== null
                        ? `${employeeAge} year${employeeAge === 1 ? "" : "s"} old`
                        : "Not available"
                    }
                  />

                  <InfoRow
                    label="Date Hired"
                    value={
                      employeeDateHired
                        ? formatDate(
                            employeeDateHired
                          )
                        : "Not yet recorded"
                    }
                  />

                  <InfoRow
                    label="Client Company"
                    value={
                      companyDisplay
                    }
                  />

                  <InfoRow
                    label="Position"
                    value={
                      positionDisplay
                    }
                  />

                  <InfoRow
                    label="Deployment Date"
                    value={
                      employeeWorkforceStatus ===
                        "Deployed"
                        ? (
                            employeeDeploymentDate
                              ? formatDate(
                                  employeeDeploymentDate
                                )
                              : "Not recorded"
                          )
                        : "Not yet deployed"
                    }
                  />
                </dl>

                <p className="mt-3 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {placementWorkflowNote}
                </p>
                </section>

                <section className="h-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <SectionTitle title="Deployment Information" />

                {deploymentLoading ? (
                  <CompactMessage text="Loading deployment history..." />
                ) : deploymentError ? (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 dark:border-rose-500/25 dark:bg-rose-500/10">
                    <p className="text-sm text-rose-700 dark:text-rose-300">
                      {deploymentError}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-3"
                      onClick={handleRetryDeployments}
                    >
                      Retry
                    </Button>
                  </div>
                ) : deploymentGroups.all.length === 0 ? (
                  <p className="border-t border-slate-200 pt-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    No deployment records available
                  </p>
                ) : (
                  <div className="space-y-3">
                    {deploymentGroups.current.length > 0 && (
                      <DeploymentGroup
                        title="Current Deployment"
                        deployments={deploymentGroups.current}
                      />
                    )}
                    {deploymentGroups.previous.length > 0 && (
                      <DeploymentGroup
                        title="Previous Deployments"
                        deployments={deploymentGroups.previous}
                        collapsible
                      />
                    )}
                  </div>
                )}
                </section>

                <section className="h-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <SectionTitle
                    title="Incident & KPI Summary"
                    description={
                      isHRCoordinator
                        ? "Overall statistics may include incidents from previous and current company assignments."
                        : undefined
                    }
                  />
                  <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                  <StatBox
                    label="Total Incidents"
                    value={getDisplayedStatistic("total")}
                  />
                  <StatBox
                    label="Open Cases"
                    value={getDisplayedStatistic("open")}
                    valueClassName="text-rose-600 dark:text-rose-300"
                  />
                  <MetricBadgeBox
                    label="Risk Level"
                    value={displayedRiskLevel}
                    className={getClassName(
                      RISK_CLASSES,
                      displayedRiskLevel,
                      "Unavailable"
                    )}
                  />
                  <MetricBadgeBox
                    label="KPI Level"
                    value={displayedKPILevel}
                    className={getClassName(
                      KPI_CLASSES,
                      displayedKPILevel,
                      "Unavailable"
                    )}
                  />
                  </div>
                  {isHRCoordinator && (
                    <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                      Previous-company incident details remain restricted. Only authorized incident details are shown below.
                    </p>
                  )}
                </section>

                <section className="h-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <SectionTitle
                    title={
                      isHRCoordinator
                        ? "Coordinator Awareness"
                        : "Suggested HR Workflow Action"
                    }
                    description={
                      isHRCoordinator
                        ? "Awareness only. Final assessment remains with authorized HR management."
                        : "Suggested action for HR review. Final decisions remain with authorized HR management."
                    }
                  />
                  <div className="flex min-w-0 flex-col gap-2 border-t border-slate-200 pt-3 dark:border-slate-800 sm:flex-row sm:items-start sm:gap-4">
                  <StatusPill
                    className={getClassName(
                      RECOMMENDATION_CLASSES,
                      displayedRecommendation,
                      "Unavailable"
                    )}
                  >
                    {displayedRecommendation}
                  </StatusPill>
                  <p className="min-w-0 flex-1 text-sm leading-5 text-slate-600 dark:text-slate-300">
                    {displayedRecommendationReason}
                  </p>
                  </div>
                </section>
              </div>

              <div className="grid items-stretch gap-4 lg:grid-cols-2">
                {!isHRCoordinator && (
                  <section className="h-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <SectionTitle title="Corrective Intervention" />
                    <div className="grid min-w-0 gap-2 border-t border-slate-200 pt-3 dark:border-slate-800 sm:grid-cols-[minmax(0,0.36fr)_minmax(0,0.64fr)] sm:gap-4">
                      <p className="break-words text-sm font-bold leading-5 text-slate-900 dark:text-slate-100">
                        {displayedCorrectiveIntervention}
                      </p>
                      <p className="min-w-0 text-sm leading-5 text-slate-600 dark:text-slate-300">
                        {displayedCorrectiveInterventionReason}
                      </p>
                    </div>
                  </section>
                )}

                <section
                  className={[
                    "h-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900",
                    isHRCoordinator ? "lg:col-span-2" : "",
                  ].join(" ")}
                >
                  <SectionTitle
                    title="Recent Incident History"
                    description={
                      isHRCoordinator
                        ? "Detailed records are limited to incidents you are authorized to view for your assigned company."
                        : undefined
                    }
                  />
                  {historyLoading ? (
                    <CompactMessage text="Loading incident history..." />
                  ) : historyError ? (
                    <CompactMessage text="Incident history is unavailable." />
                  ) : recentIncidents.length === 0 ? (
                    <CompactMessage
                      text={
                        isHRCoordinator &&
                        incidentSummaryAvailable &&
                        incidentSummary.total > 0
                          ? "No authorized incident details are available for the assigned company."
                          : "No incidents recorded."
                      }
                    />
                  ) : (
                    <IncidentHistoryList incidents={recentIncidents} />
                  )}
                </section>
              </div>
              <section
                ref={complianceSectionRef}
                className="scroll-mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-inset dark:hover:bg-slate-800/50"
                  aria-expanded={isComplianceOpen}
                  aria-controls="employee-compliance-documents"
                  onClick={handleToggleCompliance}
                >
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Compliance Documents
                  </span>

                  <FiChevronDown
                    aria-hidden="true"
                    className={[
                      "shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400",
                      isComplianceOpen ? "rotate-180" : "",
                    ].join(" ")}
                  />
                </button>

                {isComplianceOpen && (
                  <div
                    id="employee-compliance-documents"
                    className="border-t border-slate-200 px-4 pb-4 pt-4 dark:border-slate-800"
                  >
                    {hasAttentionNeeded && (
                      <div
                        className={[
                          "mb-4 rounded-xl border px-4 py-3",
                          expired.length
                            ? "border-rose-200 bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/10"
                            : "border-amber-200 bg-amber-50 dark:border-amber-500/25 dark:bg-amber-500/10",
                        ].join(" ")}
                      >
                        <div className="flex items-start gap-3">
                          <FiAlertTriangle
                            aria-hidden="true"
                            className={[
                              "mt-0.5 shrink-0",
                              expired.length
                                ? "text-rose-600 dark:text-rose-300"
                                : "text-amber-600 dark:text-amber-300",
                            ].join(" ")}
                          />

                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              Compliance Follow-up Needed
                            </p>

                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                              {expired.length > 0 && (
                                <span>{expired.length} expired</span>
                              )}

                              {expiringSoon.length > 0 && (
                                <span>{expiringSoon.length} expiring soon</span>
                              )}

                              {noData.length > 0 && (
                                <span>Documents missing a file or date: {noData.length}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {documents.length === 0 ? (
                      <EmptyBox text="No compliance documents have been added for this employee." />
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {documents.map((document) => {
                          const isExpired =
                            document.status === "Expired";
                          const isExpiringSoon =
                            document.status === "Expiring Soon";
                          const isNoData =
                            document.status === "No Data";

                          const documentId =
                            String(
                              document?.id ??
                                document?.documentId ??
                                document?.document_id ??
                                ""
                            ).trim();

                          const documentName =
                            String(
                              document?.name ||
                                ""
                            )
                              .trim()
                              .toLowerCase();

                          const isComplianceNotificationTarget =
                            (
                              Boolean(
                                complianceTargetDocumentId
                              ) &&
                              documentId ===
                                complianceTargetDocumentId
                            ) ||
                            (
                              Boolean(
                                complianceTargetDocumentName
                              ) &&
                              documentName ===
                                complianceTargetDocumentName
                            );

                          return (
                            <article
                              key={document.name}
                              data-compliance-notification-target={
                                isComplianceNotificationTarget
                                  ? "true"
                                  : undefined
                              }
                              className={[
                                "px-4 py-3 transition-colors",
                                isComplianceNotificationTarget
                                  ? isExpired
                                    ? "bg-rose-50/80 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/10 dark:ring-rose-500/30"
                                    : isExpiringSoon
                                      ? "bg-amber-50/80 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30"
                                      : "bg-indigo-50/70 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/10 dark:ring-indigo-500/30"
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div className="flex min-w-0 items-start gap-3">
                                  <div
                                    className={[
                                      "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                                      isExpired
                                        ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"
                                        : isExpiringSoon
                                          ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300"
                                          : isNoData
                                            ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                            : "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300",
                                    ].join(" ")}
                                  >
                                    <FiFileText
                                      size={16}
                                      aria-hidden="true"
                                    />
                                  </div>

                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                                      {document.name}
                                    </p>

                                    {document.requiresDocumentNumber && (
                                      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
                                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                                          {document.documentNumberLabel}:
                                        </span>

                                        <span
                                          className={[
                                            "break-all font-bold tabular-nums",
                                            document.documentNumber
                                              ? "text-slate-800 dark:text-slate-200"
                                              : "text-amber-600 dark:text-amber-300",
                                          ].join(" ")}
                                        >
                                          {document.documentNumber ||
                                            "Not yet recorded"}
                                        </span>
                                      </div>
                                    )}

                                    {document.expirable ? (
                                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                        <span className="inline-flex items-center gap-1.5">
                                          <FiCalendar aria-hidden="true" />
                                          {document.expirationDate
                                            ? formatDate(
                                                document.expirationDate
                                              )
                                            : "Expiration not set"}
                                        </span>

                                        <span className="inline-flex items-center gap-1.5">
                                          <FiClock aria-hidden="true" />
                                          {getDaysLabel(
                                            document.expirationDate
                                          )}
                                        </span>
                                      </div>
                                    ) : (
                                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        Permanent compliance document
                                      </p>
                                    )}

                                    {!document.file && (
                                      <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-300">
                                        File not uploaded
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                  <StatusPill
                                    className={getClassName(
                                      STATUS_CLASSES,
                                      document.status,
                                      "No Data"
                                    )}
                                    icon={
                                      isExpired ||
                                      isExpiringSoon ||
                                      isNoData ? (
                                        <FiAlertTriangle aria-hidden="true" />
                                      ) : (
                                        <FiCheckCircle aria-hidden="true" />
                                      )
                                    }
                                  >
                                    {document.status ===
                                    "No Data"
                                      ? "Incomplete"
                                      : document.status}
                                  </StatusPill>

                                  {document.file && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      leftIcon={
                                        <FiEye aria-hidden="true" />
                                      }
                                      loading={
                                        previewLoadingId ===
                                        document.file.documentId
                                      }
                                      disabled={
                                        previewLoadingId !== null
                                      }
                                      onClick={() =>
                                        void handleViewDocument(
                                          document.file
                                        )
                                      }
                                    >
                                      View File
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          </div>
          <footer className="flex shrink-0 justify-end border-t border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
            <Button onClick={handleCloseEmployee}>
              Close
            </Button>
          </footer>
        </div>
      </Dialog>
      <Dialog
        open={Boolean(previewFile)}
        onClose={handleClosePreview}
        title="File Preview"
        description={
          previewFile?.name ||
          "Uploaded compliance document"
        }
        size="xl"
        height="xl"
        tone="neutral"
        closeOnOverlay
        closeOnEscape
        scrollBody={false}
        bodyClassName="min-h-0 flex-1 p-4"
        footer={
          <Button
            variant="secondary"
            onClick={handleClosePreview}
          >
            Close Preview
          </Button>
        }
      >
        <div className="flex h-full min-h-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 dark:bg-slate-950/50">
          {previewFile?.type?.startsWith("image/") ||
          previewFile?.type === "image/*" ? (
            <img
              src={previewFile.url}
              alt={
                previewFile.name ||
                "Uploaded file preview"
              }
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <iframe
              src={previewFile?.url}
              title={
                previewFile?.name ||
                "Uploaded file preview"
              }
              className="h-full min-h-[60vh] w-full rounded-lg border border-slate-200 dark:border-slate-800"
            />
          )}
        </div>
      </Dialog>
    </>
  );
}
function StatusPill({
  children,
  className,
  icon = null,
}) {
  return (
    <span
      className={[
        "inline-flex w-fit items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {icon}
      {children}
    </span>
  );
}
function SectionTitle({
  title,
  description,
}) {
  return (
    <div className="mb-3">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      {description && (
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </div>
  );
}
function InfoRow({
  label,
  value,
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-3 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
        {value}
      </dd>
    </div>
  );
}

function StatBox({
  label,
  value,
  valueClassName = "text-slate-900 dark:text-slate-100",
}) {
  return (
    <div className="min-w-0 border-b border-r border-slate-200 px-3 py-3 dark:border-slate-800">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p
        className={[
          "mt-1 break-words text-base font-bold leading-tight tabular-nums sm:text-lg",
          valueClassName,
        ].join(" ")}
      >
        {value}
      </p>
    </div>
  );
}
function MetricBadgeBox({
  label,
  value,
  className,
}) {
  return (
    <div className="min-w-0 border-b border-r border-slate-200 px-3 py-3 dark:border-slate-800">
      <p className="mb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <StatusPill
        className={[
          "max-w-full whitespace-normal break-words text-center leading-4",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {value}
      </StatusPill>
    </div>
  );
}
function DeploymentGroup({
  title,
  deployments,
  collapsible = false,
}) {
  const content = (
    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
      {deployments.map((deployment, index) => (
        <article
          key={deployment.id || `${title}-${index}`}
          className="px-3 py-3"
        >
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Client Company
              </p>
              <p className="break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                {deployment.company || "Assignment details unavailable"}
              </p>
            </div>
            <StatusPill
              className={getClassName(
                STATUS_CLASSES,
                deployment.status,
                "Inactive"
              )}
            >
              {deployment.displayStatus}
            </StatusPill>
          </div>
          <dl className="mt-3 grid gap-x-4 text-xs sm:grid-cols-2">
            {deployment.location && (
              <InfoRow
                label="Location"
                value={deployment.location}
              />
            )}
            <InfoRow
              label="Deployment Position"
              value={deployment.position || "Not recorded"}
            />
            <InfoRow
              label="Deployment Start Date"
              value={deployment.startDate ? formatDate(deployment.startDate) : "Not recorded"}
            />
            <InfoRow
              label="Deployment End Date"
              value={deployment.endDate ? formatDate(deployment.endDate) : "—"}
            />
            {deployment.endReason && (
              <InfoRow
                label="Deployment End Reason"
                value={getDeploymentEndReasonDisplay(deployment.endReason)}
              />
            )}
          </dl>
        </article>
      ))}
    </div>
  );

  if (collapsible) {
    return (
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/50">
          <span>
            {title} ({deployments.length})
          </span>
          <FiChevronDown
            aria-hidden="true"
            className="shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="mt-2">{content}</div>
      </details>
    );
  }

  return (
    <div>
      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {title}
      </h4>
      {content}
    </div>
  );
}
function IncidentHistoryList({ incidents }) {
  const [latestIncident, ...additionalIncidents] = incidents;

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
        <IncidentHistoryItem incident={latestIncident} />
      </div>

      {additionalIncidents.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/50">
            <span>
              View {additionalIncidents.length} more recent incident{additionalIncidents.length === 1 ? "" : "s"}
            </span>
            <FiChevronDown
              aria-hidden="true"
              className="shrink-0 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {additionalIncidents.map((incident, index) => (
              <IncidentHistoryItem
                key={`${incident.id}-${index}`}
                incident={incident}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
function IncidentHistoryItem({ incident }) {
  return (
    <article className="px-3 py-3">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
            {incident.violation || "No violation type"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {incident.displayId} •{" "}
            {formatDate(
              incident.reportedAt ||
                incident.date
            )}
          </p>
          {incident.description && (
            <p className="mt-2 line-clamp-2 text-sm leading-5 text-slate-600 dark:text-slate-300">
              {incident.description}
            </p>
          )}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Sanction:
            </span>{" "}
            {incident.sanction || "For HR Review"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <StatusPill
            className={getClassName(
              STATUS_CLASSES,
              incident.status,
              "Open"
            )}
          >
            {incident.status || "Open"}
          </StatusPill>
          <StatusPill
            className={getClassName(
              KPI_CLASSES,
              getSeverityKPILevel(
                incident.severity
              ),
              "Minor Concern"
            )}
          >
            {incident.severity || "Minor"}
          </StatusPill>
        </div>
      </div>
    </article>
  );
}
function CompactMessage({ text }) {
  return (
    <p className="border-t border-slate-200 pt-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
      {text}
    </p>
  );
}
function EmptyBox({ text }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 dark:border-slate-700 dark:bg-slate-950/60">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {text}
      </p>
    </div>
  );
}
function AlertBox({
  children,
  tone = "warning",
}) {
  const toneClasses =
    tone === "danger"
      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300"
      : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300";
  return (
    <div
      role="alert"
      className={[
        "rounded-xl border px-4 py-3 text-sm font-medium",
        toneClasses,
      ].join(" ")}
    >
      {children}
    </div>
  );
}
