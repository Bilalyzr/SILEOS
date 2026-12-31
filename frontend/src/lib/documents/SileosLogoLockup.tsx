/** Inline vector lockups: platform, institution co-brand and one-colour print. */
import { BRAND_NAME, NEUTRAL, PRODUCT_THEME, type ProductCode } from "./documentTheme";

function Emblem({ colour }: { colour: string }) {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill={NEUTRAL.navy} />
      <path d="M9 20c-4-4 0-10 5-6l4 4c5 4 9-2 5-6M23 12c4 4 0 10-5 6l-4-4c-5-4-9 2-5 6"
        fill="none" stroke={colour} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function PlatformLockup({ product, mono = false }: { product: ProductCode; mono?: boolean }) {
  const theme = PRODUCT_THEME[product];
  const accent = mono ? NEUTRAL.white : theme.accent;
  return (
    <span className="sileos-lockup" data-testid="platform-lockup">
      <Emblem colour={accent} />
      <strong style={{ color: NEUTRAL.navy, letterSpacing: "0.04em" }}>{BRAND_NAME}</strong>
      <i style={{ borderLeft: `1px solid ${NEUTRAL.border}`, height: 18 }} />
      <span className="sileos-pill" style={mono
        ? { border: `1px solid ${NEUTRAL.navy}`, color: NEUTRAL.navy }
        : { background: theme.accent, color: NEUTRAL.white }}>{theme.badge}</span>
    </span>
  );
}

export interface InstitutionBrand {
  name: string;
  logoUrl?: string;
  affiliation?: string;
  address?: string;
}

export function InstitutionLockup({ institution }: { institution: InstitutionBrand }) {
  return (
    <span className="sileos-lockup">
      {institution.logoUrl && <img src={institution.logoUrl} alt="" width={40} height={40} />}
      <span>
        <strong style={{ display: "block", color: NEUTRAL.navy }}>{institution.name}</strong>
        <small style={{ color: NEUTRAL.muted }}>
          {[institution.affiliation, institution.address].filter(Boolean).join(" · ")}
        </small>
      </span>
    </span>
  );
}
