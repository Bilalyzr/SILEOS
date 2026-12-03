import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { threeDAPI } from "@/api/threeD";
import { plannerError } from "@/api/planner";
import { ModelPurchaseCard } from "./ModelPurchaseCard";

/** How long the teaser plays before the purchase panel takes over. */
export const PREVIEW_SECONDS = 20;

type Phase = "requesting" | "loading" | "preview" | "expired" | "error";

/**
 * The paywall experience for one locked gallery model: a signed preview token
 * unlocks the file stream, the mesh loads (spinner while it downloads), and
 * only when it is on screen does the PREVIEW_SECONDS countdown start — a slow
 * download never eats into the viewing time. When it runs out the purchase
 * panel (or the sign-in prompt for visitors) takes over. "Preview again"
 * restarts the teaser within the server's per-IP budget.
 */
export function LockedModelPreview({
  modelId,
  price,
  isAuthenticated,
  onUnlocked,
  previewSeconds = PREVIEW_SECONDS,
}: {
  modelId: number
  price: number
  isAuthenticated: boolean
  /** Called when a purchase completes, so the parent can refetch access. */
  onUnlocked: () => void
  /** Teaser length in seconds. Tests shorten it so expiry runs in realtime. */
  previewSeconds?: number
}) {
  const [phase, setPhase] = useState<Phase>("requesting");
  const [secondsLeft, setSecondsLeft] = useState(previewSeconds);
  const [previewToken, setPreviewToken] = useState("");
  const [modelLoaded, setModelLoaded] = useState(false);
  const [error, setError] = useState("");
  const viewerRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const startPreview = useCallback(async () => {
    setError("");
    setPhase("requesting");
    setModelLoaded(false);
    try {
      const res = await threeDAPI.requestPreview(modelId);
      setPreviewToken(res.preview_token);
      setSecondsLeft(previewSeconds);
      // The countdown does not start here — it starts when the mesh is
      // actually on screen (the viewer's load event), so a slow download
      // never eats into the 20 seconds of viewing.
      setPhase("loading");
    } catch (err) {
      setError(plannerError(err));
      setPhase("expired");
    }
  }, [modelId]);

  useEffect(() => {
    void startPreview();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [startPreview]);

  // The mesh finished loading (viewer fires "load"): hand over to the
  // countdown. A load error hands over to the purchase panel immediately.
  useEffect(() => {
    if (phase !== "loading") return;
    const viewer = viewerRef.current;
    if (!viewer) return;
    const onLoaded = () => {
      setModelLoaded(true);
      setPhase("preview");
    };
    const onError = () => setPhase("expired");
    viewer.addEventListener("load", onLoaded);
    viewer.addEventListener("error", onError);
    return () => {
      viewer.removeEventListener("load", onLoaded);
      viewer.removeEventListener("error", onError);
    };
  }, [phase]);

  // Countdown runs only once the mesh is on screen; 0 hands over to the
  // purchase panel.
  useEffect(() => {
    if (phase !== "preview") return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          window.clearInterval(id);
          setPhase("expired");
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    timerRef.current = id;
    return () => window.clearInterval(id);
  }, [phase]);

  const stopPreview = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setPhase("expired");
  };

  if (phase === "requesting") {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
        <div className="size-8 animate-spin rounded-pill border-2 border-copper-400 border-t-transparent" />
        <p className="font-mono text-xs uppercase tracking-wider text-limestone-300">
          Starting your free preview…
        </p>
      </div>
    );
  }

  if (phase === "preview" || phase === "loading") {
    const loading = phase === "loading";
    return (
      <div data-testid="preview-viewer" className="relative">
        <model-viewer
          ref={viewerRef}
          src={`/api/v1/three-d/models/${modelId}/file?preview_token=${encodeURIComponent(previewToken)}`}
          auto-rotate={!loading}
          camera-controls
          ar
          ar-modes="webxr scene-viewer quick-look"
          environment-image="neutral" shadow-intensity="1" shadow-softness="0.8" exposure="1.15"
          style={{ width: "100%", height: 440, background: "radial-gradient(circle at 50% 35%, #8a93a0, #454c58)" }}
        />
        {!modelLoaded && (
          <div
            data-testid="preview-loading"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#454c58]"
          >
            <Loader2 className="size-8 animate-spin text-copper-400" />
            <p className="font-mono text-xs uppercase tracking-wider text-limestone-200">
              {loading ? "Loading the model — your 20 seconds start after this…" : "Loading the model…"}
            </p>
          </div>
        )}
        <div
          role="timer"
          data-testid="preview-countdown"
          className="absolute top-3 left-3 flex items-center gap-2 rounded-pill bg-ink-950/80 px-3 py-1.5 font-mono text-xs text-limestone-100 backdrop-blur-sm"
        >
          <Lock className="size-3.5 text-copper-300" />
          {loading ? "Loading model…" : `Free preview: ${secondsLeft}s`}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-limestone-300">
            {loading
              ? "Your 20 seconds start once the model has loaded."
              : "Like it? Buy it to keep full 3D/AR access."}
          </p>
          <button
            type="button"
            onClick={stopPreview}
            className="rounded-pill bg-copper-500 px-5 py-2.5 font-mono text-xs uppercase text-limestone-50"
          >
            Buy now — ₹{price}
          </button>
        </div>
      </div>
    );
  }

  // expired / error: the purchase panel takes over.
  return (
    <div data-testid="purchase-panel" className="py-2">
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-300">
          {error}
        </p>
      )}
      <div className="mb-4 flex items-center justify-center gap-2 text-sm text-limestone-300">
        <Lock className="size-4" />
        The preview ended. Buy the model to keep full 3D/AR access.
      </div>
      {isAuthenticated ? (
        <ModelPurchaseCard modelId={modelId} onUnlocked={onUnlocked} />
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 py-6 text-center">
          <p className="max-w-md text-sm text-limestone-300">
            Sign in with the account that bought it — or create one — to unlock
            this model in 3D and AR.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <a
              href="/login"
              className="rounded-pill bg-copper-500 px-5 py-2.5 font-mono text-xs uppercase text-limestone-50"
            >
              Sign in to buy
            </a>
            <button
              type="button"
              onClick={() => void startPreview()}
              className="rounded-pill border border-limestone-100/25 px-5 py-2.5 font-mono text-xs uppercase text-limestone-200"
            >
              Preview again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default LockedModelPreview;
