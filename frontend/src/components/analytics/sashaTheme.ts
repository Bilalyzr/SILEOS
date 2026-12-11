/**
 * sashaTheme — the extracted `sashalms` admin-dashboard design language.
 *
 * STEP 1 source of truth (Phase: analytics restyling). Every value below was
 * read out of the existing code — nothing invented:
 *
 * - Palette:      tailwind.config.js  → `primary` (orange), `secondary`
 *                 (navy/slate), `success`, `warning`, `danger`, `neutral`
 * - Surfaces:     src/styles/astra-glass.css  → `--glass-2 #fff`,
 *                 `--ink #111827`, `--ink-2 #17233a`, `--ink-3 #3d4c68`,
 *                 hairline `--sf-line`
 * - Panels:       src/styles/page-redesign.css → `.rd-panel` (14px radius,
 *                 1px hairline border, `--sf-shadow: 0 1px 2px #10182808`),
 *                 `.rd-workspace-content` (1440px max, 28/30/64 padding),
 *                 `.rd-stat-value` (28px / weight 650 / tabular-nums),
 *                 `.rd-stat-label` (10px uppercase, 0.08em tracking, muted)
 * - Chart series: src/components/dashboard/charts.tsx → `CHART_COLORS` /
 *                 `CHART_PALETTE` (recharts wrappers on the same page)
 *
 * STRICT RULE honored: only extracted values appear here.
 */

// ---------------------------------------------------------------------------
// Surface hierarchy (light mode — the only mode the admin dashboard ships)
// ---------------------------------------------------------------------------

export const surfaces = {
  /** Page background behind the panels. */
  page: '#fff',
  /** Card / panel surface (`--sf-surface` → `--glass-2`). */
  card: '#fff',
  /** Elevated surface / popover (Tailwind `popover` + soft shadow layer). */
  elevated: '#fff',
  /** Hairline border color — 1px solid (Tailwind `secondary-200` family). */
  border: '#e4e7ec',
  /** Stronger line for emphasized dividers (`secondary-300`). */
  borderStrong: '#cbd5e1',
  /** Page-level ink (`--ink`). */
  ink: '#111827',
  /** Heading / emphasis ink (`--ink-2`, `secondary-900`). */
  inkStrong: '#17233a',
  /** Muted label / secondary text (`--sf-muted` → `--ink-3`). */
  muted: '#3d4c68',
  /** Faint text (Tailwind `secondary-400`). */
  faint: '#94a3b8',
} as const;

// ---------------------------------------------------------------------------
// Brand & accent
// ---------------------------------------------------------------------------

export const accents = {
  /** Primary brand orange (`primary-500`) — active nav, primary buttons. */
  primary: '#ff751f',
  /** Primary deep (`primary-550`) — hover/pressed + `--sf-accent` chain. */
  primaryDeep: '#c85a1a',
  /** Chart primary series (`CHART_COLORS.orange` — the dashboards' recharts). */
  chartPrimary: '#f97316',
  /** Navy chart secondary (`CHART_COLORS.navy`). */
  chartNavy: '#20345b',
} as const;

/** Secondary neutral tones (Tailwind `secondary` navy/slate scale). */
export const neutrals = {
  50: '#f4f6fa',
  100: '#eaeef4',
  200: '#e4e7ec',
  300: '#cbd5e1',
  400: '#94a3b8',
  500: '#64748b',
  600: '#475569',
  700: '#334155',
  800: '#1e2d48',
  900: '#17233a',
  950: '#0f1a2e',
} as const;

/** Semantic badge colors (Tailwind `success/warning/danger` 600 stops +
 *  `sky-500` for informational, matching `ui/badge.tsx` tone variants). */
export const semantic = {
  success: '#16a34a',
  warning: '#ca8a04',
  danger: '#dc2626',
  info: '#0ea5e9',
} as const;

/** Chart series palette — the exact `CHART_PALETTE` order the admin
 *  dashboards already use (charts.tsx). */
export const chartPalette: readonly string[] = [
  '#f97316', // orange  — primary series
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#a855f7', // purple
  '#f43f5e', // rose
  '#f59e0b', // amber
  '#20345b', // navy
  '#64748b', // slate
];

/** Donut-friendly subset (muted, semantic-first ordering). */
export const donutPalette: readonly string[] = [
  '#f97316', // primary
  '#20345b', // navy
  '#10b981', // emerald (success)
  '#f59e0b', // amber (warning)
  '#f43f5e', // rose (danger)
  '#64748b', // slate (neutral)
];

// ---------------------------------------------------------------------------
// Card & container geometry
// ---------------------------------------------------------------------------

export const geometry = {
  /** Panel corner radius (`--sf-radius: 14px` on `.rd-panel`). */
  panelRadius: '14px',
  /** Small element radius (Tailwind `lg = var(--radius)` chain). */
  smallRadius: '12px',
  /** Pill radius for tabs/badges/segmented controls. */
  pillRadius: '999px',
  /** Panel border width — hairline everywhere. */
  borderWidth: '1px',
  /** Panel shadow (`--sf-shadow`). */
  shadowPanel: '0 1px 2px #10182808',
  /** Deep plate shadow for elevated cards (Tailwind `shadow-plate`). */
  shadowPlate: '0 1px 0 rgba(22, 24, 26, 0.04), 0 22px 44px -28px rgba(22, 24, 26, 0.45)',
  /** Card internal padding (`.campus-panel` / `.rd-panel` padding scale). */
  cardPadding: '16px',
  /** Section grid gap (`--sf-radius`-era 16px grid gap). */
  gridGap: '16px',
  /** Workspace content max width (`.rd-workspace-content`). */
  contentMaxWidth: '1440px',
  /** Workspace content padding (top / sides / bottom). */
  contentPadding: '28px 30px 64px',
  /** Header bar minimum height (`.rd-workspace-header`). */
  headerMinHeight: '65px',
} as const;

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------

export const typography = {
  /** UI + display family (`fontFamily.display/sans/heading`). */
  fontFamily:
    '"Plus Jakarta Sans", "Space Grotesk", "Noto Sans Tamil", system-ui, sans-serif',
  /** Mono family for codes/IDs (`fontFamily.mono`). */
  monoFamily: '"JetBrains Mono", "IBM Plex Mono", Fira Code, Consolas, monospace',
  /** Page title — Tailwind `display-xl` clamp. */
  pageTitleSize: 'clamp(1.65rem, 1.25rem + 1.8vw, 2.5rem)',
  pageTitleWeight: 700,
  pageTitleLineHeight: 1.12,
  /** Section title — Tailwind `display-md` clamp. */
  sectionTitleSize: 'clamp(1.25rem, 1.05rem + 0.9vw, 1.65rem)',
  sectionTitleWeight: 700,
  /** KPI / stat value — `.rd-stat-value` (tabular numerals). */
  kpiValueSize: '28px',
  kpiValueWeight: 650,
  kpiTabularNums: true,
  /** Muted label — `.rd-stat-label` (uppercase micro-label). */
  labelSize: '10px',
  labelTextTransform: 'uppercase',
  labelLetterSpacing: '0.08em',
  /** Muted label color. */
  labelColor: '#3d4c68',
} as const;

// ---------------------------------------------------------------------------
// Header & controls
// ---------------------------------------------------------------------------

export const controls = {
  /** Primary button height (Tailwind `py-2.5 + text-sm` admin default). */
  buttonHeight: '38px',
  /** Small/compact button height (table + drawer actions). */
  buttonHeightSm: '32px',
  /** Primary button background (brand orange `primary-500`). */
  buttonPrimaryBg: '#ff751f',
  /** Primary button hover (`primary-600`). */
  buttonPrimaryHover: '#ea580c',
  /** Pill/tab radius. */
  tabRadius: '999px',
  /** Segmented control (date-range) active segment: ink fill, light text —
   *  the existing `.rd` segmented pattern on admin filter bars. */
  segmentedActiveBg: '#17233a',
  segmentedActiveText: '#f4f6fa',
  /** Segmented control idle segment. */
  segmentedIdleBg: 'transparent',
  segmentedIdleText: '#475569',
  /** Dropdown / popover surface: white card + hairline + panel shadow. */
  dropdownBg: '#fff',
  dropdownBorder: '#e4e7ec',
  dropdownShadow: '0 1px 2px #10182808',
  dropdownRadius: '14px',
} as const;

// ---------------------------------------------------------------------------
// Recharts shared styling (driven by the extracted tokens)
// ---------------------------------------------------------------------------

export const chartChrome = {
  gridStroke: 'rgba(69, 76, 88, 0.13)', // slate @ 13% — matches hairline weight
  axisTickFill: '#64748b', // secondary-500
  axisTickFontSize: 11,
  tooltipStyle: {
    borderRadius: '12px',
    border: '1px solid #e4e7ec',
    fontSize: '12px',
    background: '#fff',
    boxShadow: '0 1px 2px #10182808',
  },
} as const;
