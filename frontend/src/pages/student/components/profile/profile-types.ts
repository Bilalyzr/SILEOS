export interface ProfileRecord {
  member_id: number; name: string; email: string; role: string; department: string;
  phone: string; address: string; date_of_birth: string | null; blood_group: string; medical_notes: string;
  guardian_name: string; guardian_relation: string; guardian_phone: string; guardian_verified: boolean;
  emergency_contact: string; notify_email: boolean; notify_sms: boolean; notify_push: boolean;
  id_qr_payload: string; id_qr: string;
}
export type ProfileEdit = Pick<ProfileRecord, "phone" | "address" | "emergency_contact" | "notify_email" | "notify_sms" | "notify_push">;
