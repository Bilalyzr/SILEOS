/** What must be right before each step can be left. The server checks all of it again. */
import { fieldsFor, QUOTA_FIELDS, type Errors, type ProvisioningConfig, type WizardForm } from "./types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export type SlugState = "idle" | "checking" | "free" | "taken";

export function validateStep(step: number, form: WizardForm, config: ProvisioningConfig, slug: SlugState = "free"): Errors {
  const errors: Errors = {};
  if (step === 0) {
    if (form.name.trim().length < 2) errors.name = "Enter the institution's name.";
    if (form.slug.length < 3 || !SLUG.test(form.slug)) errors.slug = "Use at least 3 lowercase letters, numbers or hyphens.";
    else if (slug === "taken") errors.slug = "This web address is already taken.";
    else if (slug === "checking") errors.slug = "Still checking this web address.";
    if (form.contactEmail && !EMAIL.test(form.contactEmail.trim())) errors.contactEmail = "Enter a valid email address.";
    if (form.website && !/^https?:\/\//.test(form.website.trim())) errors.website = "Start with http:// or https://.";
    if (form.accentColor && !/^#[0-9A-Fa-f]{6}$/.test(form.accentColor)) errors.accentColor = "Use a colour like #EA580C.";
  }
  if (step === 1) {
    if (form.academicYear.trim().length < 4) errors.academicYear = "Enter the academic year, for example 2026-27.";
    if (form.academicYearStart && form.academicYearEnd && form.academicYearEnd <= form.academicYearStart) errors.academicYearEnd = "End after the start date.";
    if (!form.workingDays.length) errors.workingDays = "Choose at least one working day.";
    const attendance = Number(form.minAttendancePct);
    if (form.minAttendancePct === "" || attendance < 0 || attendance > 100) errors.minAttendancePct = "Enter 0 to 100.";
    for (const field of fieldsFor(config, form.type)) {
      if (field.required && !(form.attributes[field.key] ?? field.defaultValue)) errors[`custom.${field.key}`] = `${field.label} is required.`;
    }
  }
  if (step === 2) {
    for (const [key, label] of QUOTA_FIELDS) {
      if (!/^\d+$/.test(form.quotas[key]) || Number(form.quotas[key]) < 1) errors[key] = `${label} must be a whole number of at least 1.`;
    }
    const members = Number(form.quotas.maxMembers);
    for (const key of ["maxStudents", "maxStaff"] as const) {
      if (!errors[key] && Number(form.quotas[key]) > members) errors[key] = "Cannot exceed total members.";
    }
    if (form.billingCycle !== "LIFETIME" && form.renewalDate && form.startDate && form.renewalDate < form.startDate) errors.renewalDate = "Renew after the start date.";
    if (form.priceAmount !== "" && Number(form.priceAmount) < 0) errors.priceAmount = "The price cannot be negative.";
    if (form.modules.ONLINE_PAYMENTS && !form.modules.FINANCE) errors.modules = "Online Payments needs the Finance module.";
  }
  if (step === 3) {
    const { owner } = form;
    if (form.ownerMode === "INVITE_NEW") {
      if (owner.name.trim().length < 2) errors.ownerName = "Enter the admin's name.";
      if (!EMAIL.test(owner.email.trim())) errors.ownerEmail = "Enter a valid email address.";
      if (!owner.sendInviteEmail && owner.tempPassword && owner.tempPassword.length < 8) errors.tempPassword = "At least 8 characters.";
    }
    if (form.ownerMode === "LINK_EXISTING" && !owner.existing) errors.existing = "Choose the account to link.";
  }
  return errors;
}
