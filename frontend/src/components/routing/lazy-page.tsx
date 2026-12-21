import { lazy, Suspense, type ComponentType } from "react";
import { PageGuide } from "./PageGuide";
import { LearningPreferences } from "@/components/labs/LearningPreferences";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { isStaleChunkError, reloadForNewBuild } from "@/utils/stale-chunk";

const RETRY_DELAYS_MS = [400, 1200, 2500];

/**
 * A route chunk can fail for a moment (a deploy restarting the stack, a busy edge answering 429/503, a
 * dropped connection). Try again a few times with a growing pause before treating it as a stale build, so a
 * blip never becomes an error page or a page reload.
 */
export async function loadWithRetry<T>(load: () => Promise<T>, delays: readonly number[] = RETRY_DELAYS_MS): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      if (attempt >= delays.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
}

/** Keep the surrounding navigation mounted while a route's code loads. */
export function lazyPage(load: () => Promise<{ default: ComponentType<any> }>) {
  // A tab opened before a deploy asks for chunk files that no longer exist: reload once into the new
  // build instead of crashing the page (the pending promise keeps the spinner up during the reload).
  const Page = lazy(() => loadWithRetry(load).catch((error: unknown) => {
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
