export type ChartDisplayMetric = 'both' | 'price' | 'mcap';

const STORAGE_KEY = 'predock_chart_metric';

export function resolveChartDisplayMetric(
  stored: string | null | undefined,
): ChartDisplayMetric {
  if (stored === 'price' || stored === 'mcap' || stored === 'both') {
    return stored;
  }
  return 'both';
}

export function getInitialChartDisplayMetric(): ChartDisplayMetric {
  if (typeof window === 'undefined') return 'both';
  try {
    return resolveChartDisplayMetric(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'both';
  }
}

export function saveChartDisplayMetric(metric: ChartDisplayMetric): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, metric);
  } catch {
    // Ignore storage errors
  }
}
