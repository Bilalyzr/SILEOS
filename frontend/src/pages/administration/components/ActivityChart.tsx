/** Daily signed-in accounts and API requests for the last 30 days. */
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ActivityHistory } from "@/types/governance";

export function ActivityChart({ history }: { history: ActivityHistory }) {
  return (
    <section className="min-w-0 rounded-xl border border-ink-900/10 bg-white p-4">
      <h3 className="text-sm font-semibold text-ink-900">Active logins and API traffic, last 30 days</h3>
      <p className="mb-2 text-xs text-ink-500">
        {history.since ? `Recorded since ${history.since}; earlier days are empty.` : "Recording has just started. Nothing is recorded yet."}
      </p>
      <div className="min-w-0">
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={history.days}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} fontSize={11} />
            <YAxis yAxisId="users" allowDecimals={false} fontSize={11} width={36} />
            <YAxis yAxisId="requests" orientation="right" allowDecimals={false} fontSize={11} width={48} />
            <Tooltip />
            <Area yAxisId="users" dataKey="activeUsers" name="Active logins" stroke="#f97316" fill="#f97316" fillOpacity={0.2} />
            <Area yAxisId="requests" dataKey="apiRequests" name="API requests" stroke="#20345b" fill="#20345b" fillOpacity={0.08} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
