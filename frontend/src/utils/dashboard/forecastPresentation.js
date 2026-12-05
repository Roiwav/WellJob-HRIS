export function formatForecastCasesPer100(percentage, totalEmployees) {
  if (totalEmployees === 0) return "Not available";
  return String(percentage || "0%").replace(/%$/, "");
}