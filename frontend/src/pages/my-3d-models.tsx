import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Box } from "lucide-react";
import { PageLayout } from "@/components/design-system/PageLayout";
import { PageBanner } from "@/components/design-system/PageBanner";
import { threeDAPI, type ModelPurchase } from "@/api/threeD";
import { formatInr } from "@/utils/model-pricing";

const ThreeDViewer = lazy(() => import("@/components/three-d/ThreeDViewer"));

/**
 * My 3D models: the paid 3D models this signed-in user can open because they
 * bought them (or an admin gave them access). Opening one uses the same viewer
 * as lessons, which checks access on the server.
 */
export default function My3DModelsPage() {
  const [items, setItems] = useState<ModelPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    threeDAPI
      .purchases()
      .then((d) => { if (!cancelled) setItems(Array.isArray(d?.purchases) ? d.purchases : []); })
      .catch((e) => { if (!cancelled) setError(e?.response?.data?.detail ?? "Failed to load your 3D models"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <PageLayout
      header={
        <PageBanner
          eyebrow="Your models"
          title="My 3D models"
          description="The paid 3D models you have bought, or can open through your campus licence."
          actions={<Link className="brand-text-link" to="/my-library">My Library →</Link>}
        />
      }
      className="rd-screen rd-screen-my-3d-models"
    >
      {loading ? (
        <div className="space-y-3" role="status" aria-label="Loading your 3D models">
          {[1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-gray-100 animate-pulse" />)}
        </div>
      ) : error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-600" data-testid="no-models">
          You have not bought any 3D models yet. When a lesson uses a paid model, you can buy it from the lesson.
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.model_id} className="rounded-xl border border-gray-200 bg-white p-4" data-testid={`purchase-${item.model_id}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Box className="h-5 w-5 text-orange-600" aria-hidden />
                  <div>
                    <p className="font-medium text-gray-900">{item.title}</p>
                    <p className="text-xs text-gray-500" data-testid={`purchase-note-${item.model_id}`}>
                      {item.source === "campus_license"
                        ? `Included with ${item.campus ? `the ${item.campus}` : "your campus"} licence${item.valid_until ? `, until ${new Date(item.valid_until).toLocaleDateString("en-IN")}` : ""}`
                        : item.source === "admin"
                          ? "Given by an administrator"
                          : item.amount_inr !== null ? `Paid ${formatInr(item.amount_inr)}` : "Purchased"}
                      {item.source !== "campus_license" && item.granted_at ? ` · ${new Date(item.granted_at).toLocaleDateString("en-IN")}` : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded-lg border border-orange-300 px-3 py-1.5 text-sm font-medium text-orange-700 hover:bg-orange-50"
                  onClick={() => setOpenId(openId === item.model_id ? null : item.model_id)}
                  aria-expanded={openId === item.model_id}
                >
                  {openId === item.model_id ? "Close" : "Open"}
                </button>
              </div>
              {openId === item.model_id && (
                <div className="mt-4">
                  <Suspense fallback={<p role="status" className="text-sm text-gray-500">Loading the viewer…</p>}>
                    <ThreeDViewer modelId={item.model_id} height={380} />
                  </Suspense>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </PageLayout>
  );
}
