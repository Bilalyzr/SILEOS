/**
 * The one locked 3-band layout every Campus OS /dashboard page renders through:
 *   Band 1  header (title, subtitle, period selector, one CTA) and four equal KPI cards
 *   Band 2  two or three charts on a 12-column grid, all 352px tall
 *   Band 3  at most two or three short action cards, five rows each
 * Forbidden here: search inputs, filter bars, pagination, inline forms, cards inside cards.
 */
export * from "./canvas/layout";
export * from "./canvas/CanvasHeader";
export * from "./canvas/KpiStrip";
export * from "./canvas/ChartTile";
export * from "./canvas/ActionStripCard";
