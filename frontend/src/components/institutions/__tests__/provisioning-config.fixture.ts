import type { PlanPreset, ProvisioningConfig, QuotaKey } from "../create/types";

const modules = ["ADMISSIONS", "HOSTEL", "TRANSPORT", "FINANCE", "EXAMS", "LIBRARY", "ONLINE_PAYMENTS", "NOTICES"];
const preset = (name: PlanPreset, values: number[], off: string[] = []) => ({
  preset: name,
  quotas: Object.fromEntries(["maxStudents", "maxStaff", "maxMembers", "maxBatches", "maxCourses", "maxStorageGb", "maxMonthlySms", "maxCampuses"]
    .map((key, i) => [key, values[i]])) as Record<QuotaKey, number>,
  modules: Object.fromEntries(modules.map((m) => [m, !off.includes(m)])),
});

export const config: ProvisioningConfig = {
  presets: [
    preset("TRIAL", [50, 10, 100, 10, 20, 5, 500, 1], ["ONLINE_PAYMENTS"]),
    preset("STARTER", [80, 15, 100, 10, 20, 5, 1000, 1], ["HOSTEL", "TRANSPORT", "ONLINE_PAYMENTS"]),
    preset("GROWTH", [800, 100, 1000, 100, 200, 50, 10000, 3]),
    preset("ENTERPRISE", [8000, 1000, 10000, 1000, 2000, 500, 100000, 20]),
    preset("CUSTOM", [80, 15, 100, 10, 20, 5, 1000, 1]),
  ],
  modules, customFields: [], timezones: ["Asia/Kolkata", "UTC"], currencies: ["INR", "USD"],
  defaultAcademicYear: { label: "2026-27", startDate: "2026-06-01", endDate: "2027-05-31" }, emailConfigured: true,
};
