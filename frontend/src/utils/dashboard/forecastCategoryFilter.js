export const ALL_FORECAST_CATEGORIES = "all";

export function filterForecastCategories(predictions, categoryId) {
  return categoryId === ALL_FORECAST_CATEGORIES
    ? predictions
    : predictions.filter((prediction) => prediction.id === categoryId);
}