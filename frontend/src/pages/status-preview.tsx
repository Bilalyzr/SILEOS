import { NotFoundPage, SiteDownPage } from "@/pages/status";

/** /status/503-preview: the 503 page with its animations, polling off so it never reloads away. */
export const Status503Preview = () => <SiteDownPage mode="outage" autoReconnect={false} onRetry={() => undefined} />;

/** /status/404-preview: the 404 page, for checking the animation without hitting a real missing URL. */
export const Status404Preview = () => <NotFoundPage homeRoute="/" isAuthenticated={false} />;
