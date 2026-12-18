export interface Quality { count: number; stars: number; dprCap: number }

/** Particle budget by screen size and device strength. Weak or small devices get a lighter scene. */
export function pickQuality(width: number): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  const small = width < 640;
  const base = small ? 420 : width < 1024 ? 820 : 1500;
  return { count: Math.round(base * (weak ? 0.6 : 1)), stars: small ? 70 : 140, dprCap: small ? 1.5 : 2 };
}
