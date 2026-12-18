import { SiteDownPage } from "@/pages/status";

type ServerStatus = "down" | "maintenance" | "live";

/** Campus OS 503 page (route /server-down): the shared SILEOS page, polling /health. */
export const ServerDownPage: React.FC<{ status?: ServerStatus }> = ({ status = "down" }) => (
  <SiteDownPage mode={status === "maintenance" ? "maintenance" : "outage"} healthUrl="/health" onRetry={() => window.location.assign("/")} />
);

export default ServerDownPage;
