import { PageLayout } from "@/components/design-system/PageLayout";
import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Box,
  AlertTriangle,
  Download,
  Lock,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import {
  SymphoButton,
  SymphoCtaBanner,
  SymphoPageHero,
} from "@/components/sympho/SymphoSystem";
import { threeDAPI, type GalleryModel } from "@/api/threeD";
import { LockedModelPreview } from "@/components/three-d/LockedModelPreview";
import { useAuthStore } from "@/store/auth";

type ViewerStatus = "idle" | "loading" | "ready" | "error";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- JSX augmentation for the <model-viewer> web component
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": any;
    }
  }
}

const MODEL_VIEWER_SRC = "/vendor/model-viewer.min.js";
// The heaviest meshes are meshopt-compressed (EXT_meshopt_compression);
// model-viewer only decodes them when told where the decoder lives. Served
// from our own origin rather than a CDN.
const MESHOPT_DECODER_SRC = "/vendor/meshopt_decoder.js";

function LazyModelPreview({ model, ready }: { model: GalleryModel; ready: boolean }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Free gallery models stream publicly; owned paid ones need the bearer
  // token, which <model-viewer> cannot send — they open through the modal,
  // which fetches the bytes over the authenticated API instead.
  const src =
    model.status === "free"
      ? `/api/v1/three-d/models/${model.id}/file`
      : null;

  return (
    <div
      ref={ref}
      className="relative h-56 overflow-hidden border-b border-ink-900/10 bg-[#454c58]"
    >
      {visible && ready && src ? (
        <model-viewer
          src={src}
          alt={`3D preview of ${model.title}`}
          auto-rotate
          rotation-per-second="18deg"
          interaction-prompt="none"
          camera-controls={false as any}
          disable-pan
          environment-image="neutral"
          shadow-intensity="1"
          exposure="1.1"
          style={{
            width: "100%",
            height: "100%",
            background: "radial-gradient(circle at 50% 35%, #8a93a0, #454c58)",
          }}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-copper-300">
          {model.status === "locked" ? (
            <>
              <Lock className="size-10 stroke-[1.2]" />
              <span className="font-mono text-[0.65rem] tracking-widest uppercase text-limestone-400">
                ₹{model.effective_price_inr} · PURCHASE TO VIEW
              </span>
            </>
          ) : model.status === "owned" ? (
            <>
              <Box className="size-12 stroke-[1.2]" />
              <span className="font-mono text-[0.65rem] tracking-widest uppercase text-limestone-400">
                OWNED · OPEN TO VIEW
              </span>
            </>
          ) : (
            <>
              <Box className="size-12 stroke-[1.2]" />
              <span className="font-mono text-[0.65rem] tracking-widest uppercase text-limestone-400">
                GLB SPATIAL MESH
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function MeiporulARPage() {
  const [search, setSearch] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState<string>("All");
  const [selectedIndex, setSelectedIndex] = React.useState<number | null>(null);
  const [viewerStatus, setViewerStatus] = React.useState<ViewerStatus>("idle");
  const [items, setItems] = React.useState<GalleryModel[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [galleryError, setGalleryError] = React.useState("");
  const [ownedSrc, setOwnedSrc] = React.useState<string | null>(null);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const reload = React.useCallback(async () => {
    try {
      const data = await threeDAPI.gallery();
      setItems(data);
      setGalleryError("");
    } catch (err) {
      setGalleryError((err as Error)?.message || "Could not load the gallery.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const ensureViewerLoaded = React.useCallback(() => {
    if (
      typeof window !== "undefined" &&
      (window as any).customElements?.get("model-viewer")
    ) {
      setViewerStatus("ready");
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      "script[data-model-viewer]"
    );
    if (existing) {
      setViewerStatus((s) => (s === "ready" || s === "error" ? s : "loading"));
      return;
    }
    setViewerStatus("loading");
    // model-viewer reads this global config when its element class registers
    (window as any).ModelViewerElement = {
      ...((window as any).ModelViewerElement ?? {}),
      meshoptDecoderLocation: MESHOPT_DECODER_SRC,
    };
    const script = document.createElement("script");
    script.type = "module";
    script.src = MODEL_VIEWER_SRC;
    script.setAttribute("data-model-viewer", "true");
    script.onload = () => setViewerStatus("ready");
    script.onerror = () => setViewerStatus("error");
    document.head.appendChild(script);
  }, []);

  React.useEffect(() => {
    ensureViewerLoaded();
  }, [ensureViewerLoaded]);

  const categories = React.useMemo(
    () => ["All", ...Array.from(new Set(items.map((m) => m.category)))],
    [items]
  );

  const freeCount = React.useMemo(
    () => items.filter((m) => m.status === "free").length,
    [items]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    // Free models first, then owned, then locked (still to be bought) — the
    // visitor sees everything they can open before anything they must pay for.
    const rank = (status: GalleryModel["status"]) =>
      status === "free" ? 0 : status === "owned" ? 1 : 2;
    return items
      .filter((m) => {
        const catMatch =
          activeCategory === "All" || m.category === activeCategory;
        const textMatch =
          !q ||
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q);
        return catMatch && textMatch;
      })
      .sort((a, b) => rank(a.status) - rank(b.status));
  }, [items, search, activeCategory]);

  const selected =
    selectedIndex != null && filtered[selectedIndex]
      ? filtered[selectedIndex]
      : null;

  // A paid model the caller owns streams only through the authenticated API
  // (<model-viewer> cannot send the bearer header), so its bytes are fetched
  // over axios and handed to the viewer as a blob URL.
  React.useEffect(() => {
    let revoked: string | null = null;
    if (selected?.status === "owned") {
      threeDAPI
        .downloadBytes(selected.id)
        .then((bytes) => {
          revoked = URL.createObjectURL(
            new Blob([bytes], { type: "model/gltf-binary" })
          );
          setOwnedSrc(revoked);
        })
        .catch(() => setGalleryError("Could not load this model. Try again."));
    } else {
      setOwnedSrc(null);
    }
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [selected]);

  const openModelAt = (idx: number) => {
    setSelectedIndex(idx);
    ensureViewerLoaded();
  };

  const stepModel = React.useCallback(
    (delta: number) => {
      setSelectedIndex((prev) => {
        if (prev == null || filtered.length === 0) return prev;
        return (prev + delta + filtered.length) % filtered.length;
      });
    },
    [filtered.length]
  );

  React.useEffect(() => {
    if (selectedIndex == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedIndex(null);
      else if (e.key === "ArrowRight") stepModel(1);
      else if (e.key === "ArrowLeft") stepModel(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedIndex, stepModel]);

  return (
    <PageLayout
      header={
        /* The Courses page hero: pointer spotlight + blueprint drawing +
           staggered reveal animations, spec ledger and CTA buttons. */
        <SymphoPageHero
          index="SI—MAR"
          eyebrow="Meiporul Spatial AR Studio"
          title="Meiporul AR Gallery — Spatial Mathematical Truth"
          lede="Inspect minimal surfaces, Platonic solids, fractals, and vector fields in real-time 3D WebGL or project them directly into your room using WebXR and mobile Augmented Reality."
          drawingCode="SHEET SI—MAR · SCALE 1:100"
          badge={`${items.length} Interactive 3D Models — AR Ready`}
          specs={[
            { label: "Free To Explore", value: `${freeCount}`, unit: "Open" },
            {
              label: "Collector Models",
              value: `${items.length - freeCount}`,
              unit: "Premium",
            },
            {
              label: "Collections",
              value: `${Math.max(categories.length - 1, 0)}`,
              unit: "Sets",
            },
            { label: "Viewing Modes", value: "3D + AR", unit: "WebXR" },
          ]}
          primaryAction={
            <SymphoButton
              variant="on-dark"
              arrow
              onClick={() =>
                document
                  .getElementById("gallery-ledger")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              Browse the gallery
            </SymphoButton>
          }
          secondaryAction={
            <SymphoButton to="/meiporul" variant="outline-dark">
              Meiporul courses
            </SymphoButton>
          }
        />
      }
      className="sympho-scope bg-limestone-100 text-ink-900"
    >
      <div id="gallery-ledger" className="container-page py-12">
        {/* Filter & Search Ledger */}
        <div className="sheet-frame mb-10 flex flex-col gap-5 rounded-lg border border-ink-900/15 bg-limestone-50 p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const isActive = activeCategory === cat;
              const count =
                cat === "All"
                  ? items.length
                  : items.filter((m) => m.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat);
                    setSelectedIndex(null);
                  }}
                  className={`rounded-pill border px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
                    isActive
                      ? "border-ink-900 bg-ink-900 text-limestone-50"
                      : "border-ink-900/20 bg-limestone-100 text-ink-700 hover:border-ink-900"
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="group relative w-full lg:w-80">
            {/* field-input's own padding beats plain pl-10 (sympho-editorial
                specificity), which parked the placeholder under the icon —
                the !important utility restores the icon clearance, and the
                focus-within transitions give the control a smooth response. */}
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-500 transition-all duration-300 group-focus-within:scale-110 group-focus-within:text-copper-600" />
            <input
              type="text"
              placeholder="Search models..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedIndex(null);
              }}
              className="field-input !pl-10 transition-shadow duration-300"
            />
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between border-b border-ink-900/10 pb-3 font-mono text-xs text-ink-600">
          <span>
            Showing {filtered.length} of {items.length} spatial models
          </span>
          <span>GLTF / GLB 2.0 · WEBXR READY</span>
        </div>

        {loading ? (
          <div className="sheet-frame rounded-lg border border-ink-900/15 bg-limestone-50 py-14 text-center">
            <div className="mx-auto size-8 animate-spin rounded-pill border-2 border-copper-400 border-t-transparent" />
            <p className="mt-3 font-mono text-xs uppercase tracking-wider text-ink-500">
              Loading the gallery…
            </p>
          </div>
        ) : galleryError ? (
          <div className="sheet-frame rounded-lg border border-red-200 bg-red-50 py-10 text-center" role="alert">
            <AlertTriangle className="mx-auto size-8 text-red-500" />
            <p className="mt-2 font-display text-xl text-ink-900">{galleryError}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void reload();
              }}
              className="mt-4 rounded-pill bg-ink-900 px-5 py-2 font-mono text-xs uppercase text-limestone-50"
            >
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="sheet-frame rounded-lg border border-ink-900/15 bg-limestone-50 py-14 text-center">
            <p className="font-display text-2xl text-ink-900">
              No models match &ldquo;{search}&rdquo;.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((model, i) => (
              <button
                key={model.id}
                type="button"
                onClick={() => openModelAt(i)}
                className="sheet-frame group flex flex-col justify-between overflow-hidden rounded-lg border border-ink-900/15 bg-limestone-50 text-left transition-all duration-300 hover:-translate-y-1 hover:border-ink-900/40 hover:shadow-lift"
              >
                <div className="w-full">
                  <div className="relative">
                    <LazyModelPreview model={model} ready={viewerStatus === "ready"} />
                    <div className="absolute top-3 right-3 flex gap-1.5">
                      {model.status === "locked" ? (
                        <span className="inline-flex items-center gap-1 rounded-pill bg-ink-900 px-2.5 py-0.5 font-mono text-[0.65rem] font-medium uppercase text-limestone-50">
                          <Lock className="size-3" /> ₹{model.effective_price_inr}
                        </span>
                      ) : model.status === "owned" ? (
                        <span className="rounded-pill bg-emerald-600 px-2.5 py-0.5 font-mono text-[0.65rem] font-medium uppercase text-limestone-50">
                          Owned
                        </span>
                      ) : null}
                      <span className="rounded-pill bg-copper-500 px-2.5 py-0.5 font-mono text-[0.65rem] font-medium uppercase text-limestone-50">
                        AR
                      </span>
                      <span className="rounded-pill bg-limestone-50/90 px-2.5 py-0.5 font-mono text-[0.65rem] font-medium uppercase text-ink-900">
                        3D
                      </span>
                    </div>
                  </div>
                  <div className="p-5">
                    <span className="font-mono text-[0.65rem] uppercase tracking-widest text-copper-600">
                      {model.category}
                    </span>
                    <h3 className="mt-1 font-display text-xl font-normal text-ink-900 group-hover:text-copper-600">
                      {model.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-ink-600 line-clamp-3">
                      {model.description}
                    </p>
                  </div>
                </div>
                <div className="w-full border-t border-ink-900/10 px-5 py-3 font-mono text-[0.68rem] uppercase tracking-wider text-ink-500 group-hover:text-copper-600">
                  {model.status === "locked"
                    ? "Tap to unlock this model →"
                    : "Tap to view in 3D / AR →"}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <AnimatePresence>
          <motion.div
            key="model-preview-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={selected.title}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b1608]/75 p-3 backdrop-blur-sm sm:p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {/* Shared preview panel — one component renders every model, so
                this orange-to-white theme is global by construction. */}
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 340, damping: 30 }}
              className="w-full max-w-4xl overflow-hidden rounded-2xl border border-orange-200/80 bg-white shadow-[0_36px_90px_rgba(255,122,0,0.35)]"
            >
              <div className="bg-gradient-to-br from-[#FF7A00] via-[#ff9a3d] to-[#ffe9d4]">
                {/* Column-reverse on mobile: controls sit above the text and
                    the title keeps the full row width instead of wrapping
                    into a sliver beside the buttons. */}
                <div className="flex flex-col-reverse items-start justify-between gap-4 p-6 sm:flex-row">
                  <motion.div
                    key={`head-${selected.id}`}
                    initial={{ opacity: 0, x: 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="min-w-0"
                  >
                    <span className="font-mono text-label uppercase tracking-widest text-[#6b2d00]">
                      {selected.category}
                    </span>
                    <h2 className="mt-1 font-display text-2xl font-normal text-[#2b1608]">
                      {selected.title}
                    </h2>
                    <p className="mt-1 text-sm text-[#5a3211]">
                      {selected.description}
                    </p>
                  </motion.div>
                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                    <button
                      type="button"
                      aria-label="Previous model"
                      onClick={() => stepModel(-1)}
                      className="grid size-9 place-items-center rounded-pill border border-orange-300/80 bg-white/90 text-[#b35a00] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FF7A00] hover:text-white hover:shadow-[0_6px_16px_rgba(255,122,0,0.45)] active:scale-95"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Next model"
                      onClick={() => stepModel(1)}
                      className="grid size-9 place-items-center rounded-pill border border-orange-300/80 bg-white/90 text-[#b35a00] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FF7A00] hover:text-white hover:shadow-[0_6px_16px_rgba(255,122,0,0.45)] active:scale-95"
                    >
                      <ChevronRight size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Close"
                      onClick={() => setSelectedIndex(null)}
                      className="inline-flex items-center gap-1 rounded-pill border border-orange-300/80 bg-white/90 px-3 py-1.5 font-mono text-xs uppercase text-[#b35a00] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FF7A00] hover:text-white hover:shadow-[0_6px_16px_rgba(255,122,0,0.45)] active:scale-95"
                    >
                      <X size={14} /> Close
                    </button>
                  </div>
                </div>
              </div>

              {selected.status !== "locked" && viewerStatus === "ready" && (
                <div className="flex justify-end border-t border-orange-200/70 bg-gradient-to-r from-[#fff4e8] to-white px-6 py-3">
                  <a
                    href={`/api/v1/three-d/models/${selected.id}/file`}
                    className="inline-flex items-center gap-2 rounded-pill bg-[#FF7A00] px-4 py-2 font-mono text-xs uppercase text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#e66a00] hover:shadow-[0_8px_20px_rgba(255,122,0,0.4)] active:scale-95"
                    download
                  >
                    <Download size={14} /> Download model (.glb)
                  </a>
                </div>
              )}
              {selected.status === "locked" ? (
                <motion.div
                  key={`body-${selected.id}`}
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="overflow-y-auto p-6"
                  style={{ maxHeight: 560 }}
                >
                  <LockedModelPreview
                    modelId={selected.id}
                    price={selected.effective_price_inr}
                    isAuthenticated={isAuthenticated}
                    onUnlocked={() => void reload()}
                  />
                </motion.div>
              ) : viewerStatus === "ready" ? (
                <motion.div
                  key={`viewer-${selected.id}`}
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                >
                  <model-viewer
                    src={
                      selected.status === "owned"
                        ? ownedSrc ?? undefined
                        : `/api/v1/three-d/models/${selected.id}/file`
                    }
                    auto-rotate
                    camera-controls
                    ar
                    ar-modes="webxr scene-viewer quick-look"
                    environment-image="neutral"
                    shadow-intensity="1"
                    shadow-softness="0.8"
                    exposure="1.15"
                    // Sizing must be inline: React drops className on this
                    // custom element, and model-viewer defaults to 300x150.
                    // clamp() keeps it responsive (320px phones → 500px desktop).
                    style={{
                      width: "100%",
                      height: "clamp(320px, 42vw, 500px)",
                      background: "radial-gradient(circle at 50% 35%, #ffffff, #e3ddd2)",
                    }}
                  />
                </motion.div>
              ) : viewerStatus === "error" ? (
                <div className="flex h-[320px] flex-col items-center justify-center gap-3 bg-white px-6 text-center sm:h-[420px] lg:h-[500px]">
                  <AlertTriangle className="size-10 text-[#FF7A00]" />
                  <p className="font-display text-2xl text-[#2b1608]">
                    The 3D viewer couldn&apos;t load
                  </p>
                  <p className="max-w-md text-sm text-[#7a5a3a]">
                    You can still download the .glb mesh file and inspect it in
                    any 3D or AR viewer.
                  </p>
                  <a
                    href={`/api/v1/three-d/models/${selected.id}/file`}
                    className="mt-2 inline-flex items-center gap-2 rounded-pill bg-[#FF7A00] px-5 py-2.5 font-mono text-xs uppercase text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#e66a00] hover:shadow-[0_8px_20px_rgba(255,122,0,0.4)] active:scale-95"
                    download
                  >
                    <Download size={14} /> Download model (.glb)
                  </a>
                </div>
              ) : (
                <div className="flex h-[320px] w-full flex-col items-center justify-center gap-4 bg-white sm:h-[420px] lg:h-[500px]">
                  <div className="size-10 animate-spin rounded-pill border-2 border-[#FF7A00] border-t-transparent" />
                  <p className="font-mono text-xs uppercase text-[#8a5a2b]">
                    Loading 3D viewer…
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        </AnimatePresence>
      )}

      <SymphoCtaBanner
        eyebrow="Pair Spatial Models With Theory"
        title="Ready to study the mathematics behind these 3D forms?"
        description="Explore our Meiporul courses and interactive browser labs to master multivariable calculus, topology, and solid geometry."
        primaryText="Explore Meiporul Courses"
        primaryTo="/meiporul"
        secondaryText="Open Learning Labs"
        secondaryTo="/labs"
      />
    </PageLayout>
  );
}
