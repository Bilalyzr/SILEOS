import { useEffect, useRef, useState, type RefObject } from "react";
import { createField, type Field, type Palette } from "./field-engine";

/** Static "404" used when 2D canvas is unavailable: same art direction, same navigation. */
function StaticFallback() {
  return (
    <div className="cx-fallback" aria-hidden="true">
      <span>404</span>
    </div>
  );
}

const prefersReduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * The full-viewport canvas layer. Pointer, touch and click are read from the window so the
 * interface above it never has to forward events; clicks on links and buttons are ignored.
 */
export interface CosmosCanvasProps {
  anchorRef: RefObject<HTMLElement>;
  /** The numerals the particles form. */
  text: string;
  portal: boolean;
  palette?: Palette;
  /** Increment to send a ripple from the centre (e.g. once per connection check). */
  signal?: number;
}

export function CosmosCanvas({ anchorRef, text, portal, palette = "copper", signal = 0 }: CosmosCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<Field | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current, anchor = anchorRef.current;
    if (!canvas || !anchor) return;
    const field = createField(canvas, anchor, prefersReduced(), text);
    if (!field) { setFallback(true); return; }
    fieldRef.current = field;
    const move = (e: PointerEvent) => field.pointer(e.clientX, e.clientY);
    const leave = () => field.pointer(null, null);
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest("a,button")) return;
      field.pointer(e.clientX, e.clientY); field.pulse(e.clientX, e.clientY);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", leave, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
      field.destroy(); fieldRef.current = null;
    };
  }, [anchorRef, text]);

  useEffect(() => { fieldRef.current?.setPortal(portal); }, [portal]);
  useEffect(() => { fieldRef.current?.setPalette(palette); }, [palette]);
  useEffect(() => { if (signal > 0) fieldRef.current?.pulseCenter(); }, [signal]);

  return fallback ? <StaticFallback /> : <canvas ref={canvasRef} className="cx-canvas" aria-hidden="true" data-testid="cx-canvas" />;
}
