/**
 * Student Profile & Digital ID — /student/profile
 * Modular cards matching Profile architecture for Hostel/Transport/Finance
 */
import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { usePermission } from "@/auth/rbac/usePermission";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, FileText, AlertCircle, CheckCircle, Clock, CalendarDays, BookOpen, DoorOpen, User, Download, File, CreditCard, QrCode, ShieldCheck, ShieldAlert, Key, IdCard, UserPlus, Stethoscope, Lock, Bell, Mail, Phone, MapPin, Edit2, Camera, Printer, Eye, EyeOff, ChevronDown, ChevronUp, LogOut } from "lucide-react";
import { api } from "@/api/axios";
import { format, parseISO } from "date-fns";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface StudentProfile {
  id: number;
  user_id: number;
  full_name: string;
  roll_no: string;
  registration_no: string;
  email: string;
  phone?: string;
  address?: string;
  photo_url?: string;
  program: string;
  department: string;
  batch: string;
  section: string;
  academic_mentor: string;
  account_status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  blood_group?: string;
  emergency_contact?: string;
  emergency_phone?: string;
  medical_notes?: string;
  documents: Array<{
    id: number;
    document_type: string;
    file_url: string;
    verified: boolean;
    uploaded_at: string;
  }>;
}

interface GuardianContact {
  id: number;
  name: string;
  relation: string;
  phone: string;
  email?: string;
  is_primary: boolean;
}

function StatusBadgeWrapper({ status }: { status: string }) {
  const colors: Record<string, "emerald" | "amber" | "rose" | "slate" | "blue" | "purple"> = {
    ACTIVE: "emerald",
    INACTIVE: "amber",
    SUSPENDED: "rose",
    VERIFIED: "emerald",
    UNVERIFIED: "amber",
  };
  return <StatusBadge status={status} customColor={colors[status] || "slate"} />;
}

function OptionalText({ value, fallback = "Not set" }: { value?: string; fallback?: string }) {
  if (value) return <span>{value}</span>;
  return <span className="text-ink-400">{fallback}</span>;
}

function OptionalDisplay({ value, fallback = "Not specified" }: { value?: string; fallback?: string }) {
  if (value) return <span>{value}</span>;
  return <span className="text-ink-400">{fallback}</span>;
}

function OptionalMonospace({ value, fallback = "Not set" }: { value?: string; fallback?: string }) {
  if (value) return <span className="font-mono">{value}</span>;
  return <span className="text-ink-400">{fallback}</span>;
}

function EmptyGuardians() {
  return (
    <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-6 text-center">
      <UserPlus size={32} className="mx-auto mb-2 text-ink-300" />
      <p className="text-ink-500">No guardian contacts added</p>
      <Button variant="outline" size="sm" className="mt-2">
        <UserPlus size={14} className="mr-1" /> Add Guardian
      </Button>
    </div>
  );
}

function GuardianItem({ g }: { g: GuardianContact }) {
  return (
    <div key={g.id} className="rounded-lg border border-ink-900/10 bg-white p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-blue-100 p-2">
            <User size={20} className="text-blue-600" />
          </div>
          <div>
            <p className="font-medium text-ink-900">{g.name}</p>
            <p className="text-sm text-ink-500 capitalize">{g.relation}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <PrimaryBadge isPrimary={g.is_primary} />
          <div className="flex items-center gap-1 text-sm text-ink-600">
            <Phone size={14} /> {g.phone}
          </div>
          <GuardianEmail email={g.email} />
        </div>
      </div>
    </div>
  );
}

function PrimaryBadge({ isPrimary }: { isPrimary: boolean }) {
  if (!isPrimary) return <React.Fragment />;
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-medium">
      <ShieldCheck size={10} className="mr-1" /> Primary
    </span>
  );
}

function GuardianEmail({ email }: { email?: string }) {
  if (!email) return <React.Fragment />;
  return (
    <div className="flex items-center gap-1 text-sm text-ink-600">
      <Mail size={14} /> {email}
    </div>
  );
}

function GuardianList({ guardians }: { guardians: GuardianContact[] }) {
  if (!guardians.length) return <EmptyGuardians />;
  return (
    <div className="space-y-3">
      {guardians.map((g) => (
        <GuardianItem key={g.id} g={g} />
      ))}
    </div>
  );
}

function EmptyGuardians() {
  return (
    <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-6 text-center">
      <UserPlus size={32} className="mx-auto mb-2 text-ink-300" />
      <p className="text-ink-500">No guardian contacts added</p>
      <Button variant="outline" size="sm" className="mt-2">
        <UserPlus size={14} className="mr-1" /> Add Guardian
      </Button>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function OptionalText({ value, fallback = "Not set" }: { value?: string; fallback?: string }) {
  if (value) return <span>{value}</span>;
  return <span className="text-ink-400">{fallback}</span>;
}

function OptionalDisplay({ value, fallback = "Not specified" }: { value?: string; fallback?: string }) {
  if (value) return <span>{value}</span>;
  return <span className="text-ink-400">{fallback}</span>;
}

function OptionalMonospace({ value, fallback = "Not set" }: { value?: string; fallback?: string }) {
  if (value) return <span className="font-mono">{value}</span>;
  return <span className="text-ink-400">{fallback}</span>;
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}

function BloodGroupDisplay({ bloodGroup }: { bloodGroup?: string }) {
  if (bloodGroup) {
    return <span>{bloodGroup}</span>;
  }
  return <span className="text-ink-400">Not specified</span>;
}

function ProfilePhoto({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover border-2 border-white" />;
  }
  return (
    <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center">
      <User size={32} />
    </div>
  );
}

function IdCardPhoto({ photoUrl, fullName, program }: { photoUrl?: string; fullName: string; program: string }) {
  if (photoUrl) {
    return <img src={photoUrl} alt={fullName} className="w-16 h-16 rounded-full object-cover border-2 border-ink-200" />;
  }
  return (
    <div className="w-16 h-16 rounded-full bg-ink-100 flex items-center justify-center">
      <User size={24} className="text-ink-500" />
    </div>
  );
}

function IdCardField({ label, value, fallback = "Not specified", monospace = false }: { label: string; value?: string; fallback?: string; monospace?: boolean }) {
  if (!value) {
    return (
      <div className="flex justify-between border-b border-ink-100 pb-1">
        <span className="text-ink-500">{label}</span>
        <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>
          {fallback}
        </span>
      </div>
    );
  }
  return (
    <div className="flex justify-between border-b border-ink-100 pb-1">
      <span className="text-ink-500">{label}</span>
      <span className={monospace ? "font-mono font-bold text-ink-900" : "font-bold text-ink-900"}>{value}</span>
    </div>
  );
}