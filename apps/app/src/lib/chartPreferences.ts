import type { ChartViewTimeframe, ChartVisualMode } from './poolChart';

export type ChartDisplayMetric = 'both' | 'price' | 'mcap';

const STORAGE_KEY = 'predock_chart_metric';
const TIMEFRAME_STORAGE_KEY = 'predock_chart_timeframe';
const VISUAL_MODE_STORAGE_KEY = 'predock_chart_visual_mode';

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

export function resolveChartTimeframe(
  stored: string | null | undefined,
): ChartViewTimeframe {
  if (stored === 'live' || stored === '15m' || stored === '1h') {
    return stored;
  }
  return 'live';
}

export function getInitialChartTimeframe(): ChartViewTimeframe {
  if (typeof window === 'undefined') return 'live';
  try {
    return resolveChartTimeframe(window.localStorage.getItem(TIMEFRAME_STORAGE_KEY));
  } catch {
    return 'live';
  }
}

export function saveChartTimeframe(timeframe: ChartViewTimeframe): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TIMEFRAME_STORAGE_KEY, timeframe);
  } catch {
    // Ignore storage errors
  }
}

export function resolveChartVisualMode(
  stored: string | null | undefined,
): ChartVisualMode {
  if (stored === 'line' || stored === 'candles') {
    return stored;
  }
  return 'line';
}

export function getInitialChartVisualMode(): ChartVisualMode {
  if (typeof window === 'undefined') return 'line';
  try {
    return resolveChartVisualMode(window.localStorage.getItem(VISUAL_MODE_STORAGE_KEY));
  } catch {
    return 'line';
  }
}

export function saveChartVisualMode(mode: ChartVisualMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VISUAL_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}
