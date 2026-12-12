import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { savedViewsApi, type SavedView } from "@/api/campus-saved-views";

/** The filters worth keeping: whatever differs from the page's defaults, minus keys the view must not carry. */
export function viewQuery(values: Record<string, string>, defaults: Record<string, string>, skip: string[] = []) {
  const params = new URLSearchParams();
  for (const key of Object.keys(defaults)) {
    if (!skip.includes(key) && values[key] !== defaults[key] && values[key]) params.set(key, values[key]);
  }
  return params.toString();
}

/**
 * Save the current filters under a name and bring them back later. Views are personal; owners and
 * admins can share one with the campus. Applying a view resets every filter the page has, so it
 * never mixes with what was on screen.
 */
export function CampusSavedViews({
  institutionId,
  page,
  values,
  defaults,
  onApply,
  canShare = false,
  skip = [],
}: {
  institutionId: number;
  page: string;
  values: Record<string, string>;
  defaults: Record<string, string>;
  onApply: (patch: Record<string, string>) => void;
  canShare?: boolean;
  /** Filter keys a view must not store, such as which dashboard a manager is previewing. */
  skip?: string[];
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const key = ["campus-saved-views", institutionId, page];
  const views = useQuery({ queryKey: key, queryFn: () => savedViewsApi.list(institutionId, page), enabled: open });
  const query = viewQuery(values, defaults, skip);
  const save = useMutation({
    mutationFn: () => savedViewsApi.create(institutionId, { page, name, query, shared: canShare && shared }),
    onSuccess: () => {
      setName("");
      setShared(false);
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => savedViewsApi.remove(institutionId, id),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
  const apply = (view: SavedView) => {
    const stored = new URLSearchParams(view.query);
    const patch: Record<string, string> = {};
    for (const k of Object.keys(defaults)) if (!skip.includes(k)) patch[k] = stored.get(k) ?? defaults[k];
    onApply(patch);
    setOpen(false);
  };
  const error = (save.error as { response?: { data?: { detail?: string } } } | null)?.response?.data?.detail;
  return (
    <div className="campus-saved-views">
      <Button type="button" size="sm" variant="outline" leftIcon={<Bookmark size={14} />} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Saved views
      </Button>
      {open && (
        <div className="campus-saved-panel" role="group" aria-label="Saved views">
          {views.isLoading && <p className="campus-muted">Loading…</p>}
          {views.data?.length === 0 && <p className="campus-muted">Nothing saved for this page yet.</p>}
          <ul>
            {views.data?.map((view) => (
              <li key={view.id}>
                <button type="button" onClick={() => apply(view)}>
                  {view.name}
                  {view.shared && <em> · shared</em>}
                </button>
                {(view.mine || canShare) && (
                  <button type="button" className="campus-saved-delete" aria-label={`Delete view ${view.name}`} onClick={() => remove.mutate(view.id)}>
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) save.mutate();
            }}
          >
            <input className="campus-os-control" aria-label="View name" placeholder={query ? "Name this view" : "Set a filter first"} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
            {canShare && (
              <label className="campus-saved-share">
                <input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} /> Share with the campus
              </label>
            )}
            <Button type="submit" size="sm" disabled={!name.trim() || !query || save.isPending}>
              Save view
            </Button>
            {error && <p role="alert" className="campus-error">{error}</p>}
          </form>
        </div>
      )}
    </div>
  );
}
