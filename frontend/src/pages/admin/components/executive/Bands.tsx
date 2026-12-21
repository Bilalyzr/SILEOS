import { AnalyticsGrid, ChartTile, ColSpan } from "@/components/analytics/DashboardCanvas";
import type { AdminDashboard } from "@/types/campus-admin";
import { AttendanceTrend, hasAttendance } from "./AttendanceTrend";
import { CapacityRings, hasCapacity } from "./CapacityRings";
import { FeesAdmissionsChart, hasMonthly } from "./FeesAdmissionsChart";

const H = 240; // every chart canvas is exactly 240px tall inside its 340px card

/** Band 2: fees against applications (8 columns), capacity split (4), and the attendance trend across the full row. */
export function AnalyticsBand({ data, loading }: { data: AdminDashboard | undefined; loading: boolean }) {
  const o = data?.overview;
  return (
    <AnalyticsGrid>
      <ColSpan span={8}>
        <ChartTile title="Monthly Fee Collection vs Admissions" fixedHeight={H} loading={loading} empty={!hasMonthly(o?.monthly)} emptyMessage="No fees or applications in the last six months yet.">
          <FeesAdmissionsChart data={o?.monthly ?? []} />
        </ChartTile>
      </ColSpan>
      <ColSpan span={4}>
        <ChartTile title="Campus Capacity & Utilization" fixedHeight={H} loading={loading} empty={!hasCapacity(o?.capacity)} emptyMessage="No seats, beds or routes set up yet.">
          <CapacityRings slices={o?.capacity ?? []} />
        </ChartTile>
      </ColSpan>
      <ColSpan span={12}>
        <ChartTile title="Campus Attendance Trend" fixedHeight={H} loading={loading} empty={!hasAttendance(data?.charts.attendance_trend)} emptyMessage="No attendance has been marked in this period.">
          <AttendanceTrend data={data?.charts.attendance_trend ?? []} floor={o?.attendance_floor ?? 75} />
        </ChartTile>
      </ColSpan>
    </AnalyticsGrid>
  );
}
