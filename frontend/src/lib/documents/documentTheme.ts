/** Brand tokens shared by the SILEOS print, Word and preview documents. */
export const BRAND_NAME = "SILEOS";

export const NEUTRAL = {
  navy: "#0F172A", ink: "#334155", muted: "#64748B",
  surface: "#F8FAFC", border: "#E2E8F0", white: "#FFFFFF",
} as const;

export const PRODUCT_THEME = {
  CAMPUS_OS: { accent: "#EA580C", accentDeep: "#C2410C", tint: "#FFF7ED", badge: "CAMPUS OS" },
  SASHALMS: { accent: "#0284C7", accentDeep: "#0369A1", tint: "#F0F9FF", badge: "SASHALMS" },
} as const;

export const BADGE = {
  emerald: { ink: "#059669", bg: "#ECFDF5" },
  amber: { ink: "#D97706", bg: "#FFFBEB" },
  rose: { ink: "#E11D48", bg: "#FFF1F2" },
} as const;

export type ProductCode = keyof typeof PRODUCT_THEME;
