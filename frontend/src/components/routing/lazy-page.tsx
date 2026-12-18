import { lazy, Suspense, type ComponentType } from "react";
import { PageGuide } from "./PageGuide";
import { LearningPreferences } from "@/components/labs/LearningPreferences";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { isStaleChunkError, reloadForNewBuild } from "@/utils/stale-chunk";

/** Keep the surrounding navigation mounted while a route's code loads. */
export function lazyPage(load: () => Promise<{ default: ComponentType<any> }>) {
  // A tab opened before a deploy asks for chunk files that no longer exist: reload once into the new
  // build instead of crashing the page (the pending promise keeps the spinner up during the reload).
  const Page = lazy(() => load().catch((error: unknown) => {
    if (isStaleChunkError(error) && reloadForNewBuild()) return new Promise<never>(() => undefined);
    throw error;
  }));
  return function DeferredPage(props: any) {
    return (
      <div className="astra-route-page">
        {/* Accessibility / அணுகல்தன்மை lives beside the "How this page
            works" guide at the top of every route (moved 2026-09-14 from a
            fixed bottom-left corner that overlapped page content). PageGuide
            renders null on pages without a back button — the row keeps the
            accessibility trigger present and top-aligned on those too. */}
        <div className="astra-guide-row">
          <PageGuide />
          <LearningPreferences />
        </div>
        <Suspense fallback={<InfinityTrace label="Preparing this workspace" />}>
          <Page {...props} />
        </Suspense>
      </div>
    );
  };
}
