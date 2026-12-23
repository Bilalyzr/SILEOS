/** The connector kinds the desk offers and what each needs. */
import type { ProviderType } from "@/types/governance";

export interface Connector { type: ProviderType; label: string; providers: string[]; fields: [string, string][]; secret: string }

export const CONNECTORS: Connector[] = [
  { type: "PAYMENT_GATEWAY", label: "Payment Gateway", providers: ["Razorpay", "Cashfree", "Stripe"], fields: [["keyId", "Key ID / App ID"]], secret: "secret key" },
  { type: "SMTP_EMAIL", label: "SMTP Email", providers: ["SMTP"], fields: [["host", "Host"], ["port", "Port"], ["username", "Username"]], secret: "password" },
  { type: "SMS_WHATSAPP", label: "SMS / WhatsApp Gateway", providers: ["SMS gateway", "WhatsApp gateway"], fields: [["senderId", "Sender ID"]], secret: "API key" },
  { type: "GPS_TRACKER", label: "GPS Bus Tracker", providers: ["GPS tracker"], fields: [["endpoint", "Endpoint"]], secret: "API key" },
  { type: "BIOMETRIC", label: "Biometric Attendance", providers: ["Biometric device"], fields: [["deviceId", "Device ID"]], secret: "device key" },
];
