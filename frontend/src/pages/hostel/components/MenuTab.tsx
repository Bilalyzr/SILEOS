import { useState } from "react";
import type { MessMenuDay } from "@/api/campus-hostel";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusOsError, CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { useMenu, useRefreshHostel } from "../hostel-queries";
import { DAY_LABEL, MEALS, MEAL_LABEL, fullWeek } from "../mess-helpers";
import { MenuDayDrawer } from "./MenuDayDrawer";

/** Tab 2: Monday to Sunday by meal. Staff who manage the mess open a day to edit it. */
export function MenuTab({ iid }: { iid: number }) {
  const { can } = usePermission();
  const canEdit = can("hostel.mess.manage");
  const menu = useMenu(iid);
  const refresh = useRefreshHostel(iid);
  const [editing, setEditing] = useState<number | null>(null);
  const week = fullWeek(menu.data ?? []);
  const open: MessMenuDay | null = editing === null ? null : week[editing];
  if (menu.isLoading) return <CampusOsLoading label="Loading menu" />;
  if (menu.isError) return <CampusOsError message="The menu could not be loaded." retry={() => void menu.refetch()} />;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-ink-900/10">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead className="bg-ink-900/5 text-xs uppercase tracking-wide text-ink-600">
            <tr><th scope="col" className="px-3 py-2">Day</th>{MEALS.map((m) => <th key={m} scope="col" className="px-3 py-2">{MEAL_LABEL[m]}</th>)}<th className="px-3 py-2"><span className="sr-only">Edit</span></th></tr>
          </thead>
          <tbody>
            {week.map((d) => (
              <tr key={d.day_of_week} className="border-t border-ink-900/10 align-top">
                <th scope="row" className="px-3 py-2 font-medium">{DAY_LABEL[d.day_of_week]}</th>
                {MEALS.map((m) => <td key={m} className="px-3 py-2 text-ink-800">{d[m] || <span className="text-ink-400">—</span>}</td>)}
                <td className="px-3 py-2 text-right">{canEdit && <button type="button" className="text-sm font-medium underline" onClick={() => setEditing(d.day_of_week)} aria-label={`Edit ${DAY_LABEL[d.day_of_week]}`}>Edit</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!canEdit && <p className="text-xs text-ink-500">You can view the menu but not change it.</p>}
      <MenuDayDrawer iid={iid} day={open} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />
    </div>
  );
}
