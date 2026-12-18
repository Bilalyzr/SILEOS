import { useEffect, useRef } from "react";

/** Live "star chart" coordinates under the pointer. Writes to the DOM directly, so it never re-renders. */
export function CoordReadout() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current; if (!el) return;
        const lon = (e.clientX / window.innerWidth) * 360 - 180, lat = 90 - (e.clientY / window.innerHeight) * 180;
        el.textContent = `${lat >= 0 ? "N" : "S"} ${Math.abs(lat).toFixed(1).padStart(4, "0")}° · ${lon >= 0 ? "E" : "W"} ${Math.abs(lon).toFixed(1).padStart(5, "0")}°`;
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); };
  }, []);
  return <span ref={ref} className="cx-coord" aria-hidden="true">N 40.4° · E 04.0°</span>;
}
