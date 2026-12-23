/** Shell shared by the administration workspaces: campus picker plus tabs kept in ?tab=. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { peopleAccessApi } from "@/api/people-access";
import { usePermission } from "@/auth/rbac/usePermission";
import type { PermissionKey } from "@/config/permissions";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";

export interface FrameTab { key: string; label: string; render: (institutionId: number) => React.ReactNode }

interface Props { title: string; subtitle: string; permission: PermissionKey; tabs: FrameTab[]; campusPicker?: boolean }

export function TabbedFrame({ title, subtitle, permission, tabs, campusPicker = true }: Props) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const campuses = useQuery({ queryKey: ["people-access", "institutions"], queryFn: peopleAccessApi.institutions });
  const tab = tabs.find((t) => t.key === params.get("tab")) ?? tabs[0];
  const campus = Number(params.get("campus")) || ws?.institutionId || 0;
  const go = (patch: Record<string, string>) => setParams({ tab: tab.key, campus: String(campus), ...patch }, { replace: true });

  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission} title={title} subtitle={subtitle}>
      {campusPicker ? (
      <label className="flex items-center gap-2 text-sm text-ink-600">Campus
        <select value={campus} onChange={(e) => go({ campus: e.target.value })} className="rounded-lg border border-ink-900/10 px-3 py-1.5 text-ink-900">
          {(campuses.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      ) : null}
      <nav role="tablist" className="flex flex-wrap gap-1 border-b border-ink-900/10">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={t.key === tab.key} onClick={() => go({ tab: t.key })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${t.key === tab.key ? "border-orange-500 font-semibold text-ink-900" : "border-transparent text-ink-600"}`}>
            {t.label}
          </button>
        ))}
      </nav>
      <div role="tabpanel">{campus ? <React.Fragment key={campus}>{tab.render(campus)}</React.Fragment> : null}</div>
    </WorkspaceFrame>
  );
}
