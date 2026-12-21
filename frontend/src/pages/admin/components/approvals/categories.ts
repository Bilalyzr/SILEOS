import type { ApprovalItem } from "@/types/campus-admin";

export type CategoryKey = "all" | "finance" | "expense" | "leave" | "certificate" | "facility";

export const CATEGORIES: readonly { key: CategoryKey; label: string; match: (i: ApprovalItem) => boolean }[] = [
  { key: "all", label: "All Pending", match: () => true },
  { key: "finance", label: "Finance Waivers & Refunds", match: (i) => i.category === "finance" },
  { key: "expense", label: "High-Value Expenses", match: (i) => i.category === "expense" && i.high_value },
  { key: "leave", label: "Faculty Leaves", match: (i) => i.category === "leave" },
  { key: "certificate", label: "Student Certificates", match: (i) => i.category === "certificate" },
  { key: "facility", label: "Facility Bookings", match: (i) => i.category === "facility" },
];

export const countFor = (items: readonly ApprovalItem[], key: CategoryKey) => items.filter(CATEGORIES.find((c) => c.key === key)!.match).length;

const SOURCE: Record<string, string> = { finance: "Finance", expense: "Finance", leave: "Teacher", certificate: "Student", facility: "Resources" };
export const sourceOf = (i: ApprovalItem) => SOURCE[i.category] ?? i.module;
