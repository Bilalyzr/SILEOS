/** Wizard state, API shapes and preset helpers. Mirrors backend schemas/provisioning.py. */
import type { Subscription } from "@/types/subscription";
import type { Institution } from "@/api/institutions";

export type InstitutionType = "SCHOOL" | "COLLEGE" | "UNIVERSITY" | "COACHING" | "MULTI_CAMPUS";
export type PlanPreset = "TRIAL" | "STARTER" | "GROWTH" | "ENTERPRISE" | "CUSTOM";
export type OwnerMode = "INVITE_NEW" | "LINK_EXISTING" | "ASSIGN_SELF";
export const TYPES: InstitutionType[] = ["SCHOOL", "COLLEGE", "UNIVERSITY", "COACHING", "MULTI_CAMPUS"];
export const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const QUOTA_FIELDS = [
  ["maxStudents", "Students"], ["maxStaff", "Staff"], ["maxMembers", "Total members"], ["maxBatches", "Batches"],
  ["maxCourses", "Connected courses"], ["maxStorageGb", "Storage (GB)"], ["maxMonthlySms", "SMS credits / month"], ["maxCampuses", "Campuses"],
] as const;
export type QuotaKey = (typeof QUOTA_FIELDS)[number][0];
export const STEPS = ["Identity", "Academics", "Plan & modules", "Owner", "Review"];

export interface CustomFieldDef {
  id: number; key: string; label: string; type: "TEXT" | "NUMBER" | "SELECT" | "DATE" | "BOOLEAN"; options: string[];
  required: boolean; defaultValue: string | null; appliesToTypes: InstitutionType[]; position: number; archived: boolean;
}
export type CustomFieldInput = Pick<CustomFieldDef, "key" | "label" | "type" | "options" | "required" | "defaultValue" | "appliesToTypes">;
export interface Preset { preset: PlanPreset; quotas: Record<QuotaKey, number>; modules: Record<string, boolean> }
export interface ProvisioningConfig {
  presets: Preset[]; modules: string[]; customFields: CustomFieldDef[]; timezones: string[]; currencies: string[];
  defaultAcademicYear: { label: string; startDate: string; endDate: string }; emailConfigured: boolean;
}
export interface ExistingAdmin { userId: number; name: string; email: string }
export interface ProvisionResponse {
  institution: Institution & { code: string | null };
  subscription: Subscription;
  ownerAccount: { name: string; email: string; status: "INVITED" | "TEMP_PASSWORD" | "LINKED" | "SELF"; inviteUrl: string | null;
    temporaryPassword: string | null; emailStatus: "queued" | "not_configured" | "not_requested" };
  seededItems: string[];
}

export interface WizardForm {
  name: string; code: string; slug: string; slugTouched: boolean; type: InstitutionType; about: string; logoUrl: string; accentColor: string;
  contactEmail: string; contactPhone: string; website: string;
  address: { line1: string; city: string; state: string; country: string; postalCode: string };
  academicYear: string; academicYearStart: string; academicYearEnd: string; timezone: string; currency: string; dateFormat: string;
  workingDays: string[]; termStructure: "ANNUAL" | "SEMESTER" | "TRIMESTER"; minAttendancePct: string;
  gradingScalePreset: "PERCENTAGE" | "CGPA_10" | "LETTER"; affiliationCode: string;
  attributes: Record<string, string>; extras: { key: string; value: string }[];
  planPreset: PlanPreset; quotas: Record<QuotaKey, string>; modules: Record<string, boolean>;
  billingCycle: "MONTHLY" | "ANNUAL" | "LIFETIME"; status: "ACTIVE" | "TRIAL"; startDate: string; renewalDate: string; priceAmount: string; notes: string;
  ownerMode: OwnerMode;
  owner: { name: string; email: string; phone: string; existing: ExistingAdmin | null; sendInviteEmail: boolean; tempPassword: string };
  seed: { feeHeads: boolean; sampleTerm: boolean; welcomeEmail: boolean };
}
export type Errors = Record<string, string>;
export type Patch = (patch: Partial<WizardForm>) => void;
export interface StepProps { form: WizardForm; set: Patch; errors: Errors; config: ProvisioningConfig }

export const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);

export const presetOf = (config: ProvisioningConfig, preset: PlanPreset) => config.presets.find((p) => p.preset === preset)!;

/** Choosing a preset fills its quotas and modules; Custom keeps whatever is on screen. */
export function applyPreset(config: ProvisioningConfig, preset: PlanPreset): Partial<WizardForm> {
  if (preset === "CUSTOM") return { planPreset: preset, status: "ACTIVE" };
  const found = presetOf(config, preset);
  const quotas = Object.fromEntries(QUOTA_FIELDS.map(([key]) => [key, String(found.quotas[key])])) as Record<QuotaKey, string>;
  return { planPreset: preset, quotas, modules: { ...found.modules }, status: preset === "TRIAL" ? "TRIAL" : "ACTIVE" };
}

export function isCustomized(form: WizardForm, config: ProvisioningConfig): boolean {
  if (form.planPreset === "CUSTOM") return true;
  const base = presetOf(config, form.planPreset).quotas;
  return QUOTA_FIELDS.some(([key]) => form.quotas[key] !== String(base[key]));
}

export function initialForm(config: ProvisioningConfig): WizardForm {
  const year = config.defaultAcademicYear;
  const today = new Date().toLocaleDateString("en-CA");
  return {
    name: "", code: "", slug: "", slugTouched: false, type: "SCHOOL", about: "", logoUrl: "", accentColor: "#EA580C",
    contactEmail: "", contactPhone: "", website: "", address: { line1: "", city: "", state: "", country: "India", postalCode: "" },
    academicYear: year.label, academicYearStart: year.startDate, academicYearEnd: year.endDate, timezone: config.timezones[0],
    currency: "INR", dateFormat: "DD/MM/YYYY", workingDays: WEEKDAYS.slice(0, 6), termStructure: "ANNUAL", minAttendancePct: "75",
    gradingScalePreset: "PERCENTAGE", affiliationCode: "", attributes: {}, extras: [],
    planPreset: "STARTER", quotas: {} as Record<QuotaKey, string>, modules: {}, billingCycle: "ANNUAL", status: "ACTIVE",
    startDate: today, renewalDate: "", priceAmount: "", notes: "",
    ownerMode: "INVITE_NEW", owner: { name: "", email: "", phone: "", existing: null, sendInviteEmail: true, tempPassword: "" },
    seed: { feeHeads: true, sampleTerm: true, welcomeEmail: false },
    ...applyPreset(config, "STARTER"),
  };
}

/** Custom fields that apply to the chosen institution type. */
export const fieldsFor = (config: ProvisioningConfig, type: InstitutionType) =>
  config.customFields.filter((f) => !f.archived && (!f.appliesToTypes.length || f.appliesToTypes.includes(type)));

export function toPayload(form: WizardForm, config: ProvisioningConfig) {
  const custom: Record<string, string> = {};
  for (const field of fieldsFor(config, form.type)) {
    const value = form.attributes[field.key] ?? field.defaultValue ?? "";
    if (value !== "") custom[field.key] = value;
  }
  for (const { key, value } of form.extras) if (key.trim()) custom[key.trim()] = value;
  const { owner } = form;
  return {
    name: form.name.trim(), code: form.code.trim(), slug: form.slug, type: form.type, about: form.about, logoUrl: form.logoUrl,
    accentColor: form.accentColor, contactEmail: form.contactEmail.trim() || null, contactPhone: form.contactPhone, website: form.website.trim(),
    address: form.address, academicYear: form.academicYear, academicYearStart: form.academicYearStart || null,
    academicYearEnd: form.academicYearEnd || null, timezone: form.timezone, currency: form.currency, dateFormat: form.dateFormat,
    workingDays: form.workingDays, termStructure: form.termStructure, minAttendancePct: Number(form.minAttendancePct),
    gradingScalePreset: form.gradingScalePreset, affiliationCode: form.affiliationCode, customAttributes: custom, planPreset: form.planPreset,
    quotas: Object.fromEntries(QUOTA_FIELDS.map(([key]) => [key, Number(form.quotas[key])])),
    subscription: {
      status: form.status, billingCycle: form.billingCycle, startDate: form.startDate || null,
      renewalDate: form.billingCycle === "LIFETIME" ? null : form.renewalDate || null,
      priceAmount: form.priceAmount === "" ? null : Number(form.priceAmount), currency: "INR", notes: form.notes,
    },
    enabledModules: form.modules, ownerMode: form.ownerMode,
    owner: form.ownerMode === "INVITE_NEW"
      ? { name: owner.name.trim(), email: owner.email.trim(), phone: owner.phone, sendInviteEmail: owner.sendInviteEmail,
          tempPassword: owner.sendInviteEmail ? null : owner.tempPassword || null }
      : form.ownerMode === "LINK_EXISTING" ? { existingUserId: owner.existing?.userId ?? null } : {},
    seedOptions: { seedDefaultRoles: true, seedFeeHeads: form.seed.feeHeads, seedSampleTerm: form.seed.sampleTerm, sendWelcomeEmail: form.seed.welcomeEmail },
  };
}
export type ProvisionPayload = ReturnType<typeof toPayload>;
