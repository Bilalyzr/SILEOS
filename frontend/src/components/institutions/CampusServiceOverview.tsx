import { Link } from "react-router-dom";
import { ArrowRight, BedDouble, Bus, WalletCards, BellRing } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { campRoleLabel } from "@/utils/camp-roles";

type ServiceRole = "finance" | "warden" | "transport" | "manager";

const SERVICES: Record<
  ServiceRole,
  { key: string; title: string; text: string; icon: LucideIcon }
> = {
  finance: {
    key: "finance",
    title: "Fees & payments",
    text: "Fee plans, payments, the cash desk, dues and reminders.",
    icon: WalletCards,
  },
  warden: {
    key: "hostel",
    title: "Blocks, rooms & passes",
    text: "Your blocks, bed allocation, out-passes and the visitor register.",
    icon: BedDouble,
  },
  transport: {
    key: "transport",
    title: "Routes & boarding",
    text: "Routes, stops, student assignments and today's boarding.",
    icon: Bus,
  },
  manager: {
    key: "transport",
    title: "Routes & boarding",
    text: "Routes, stops, student assignments and today's boarding.",
    icon: Bus,
  },
};

export function isServiceRole(role?: string): role is ServiceRole {
  return role === "finance" || role === "warden" || role === "transport" || role === "manager";
}

/** Landing page for finance, warden and transport: their own service, not a learner overview. */
export function CampusServiceOverview({
  role,
  base,
  campusName,
}: {
  role: ServiceRole;
  base: string;
  campusName: string;
}) {
  const service = SERVICES[role];
  const cards = [
    { to: `${base}/today`, title: "Today", text: "What needs your attention right now.", icon: BellRing },
    { to: `${base}/${service.key}`, title: service.title, text: service.text, icon: service.icon },
  ];
  return (
    <section className="campus-panel" aria-label={`${campRoleLabel(role)} overview`}>
      <div className="campus-panel-heading">
        <h2>{campusName}</h2>
        <span className="campus-chip">{campRoleLabel(role)}</span>
      </div>
      {cards.map((card) => (
        <Link to={card.to} className="campus-step" key={card.title}>
          <span className="campus-step-number">
            <card.icon size={15} />
          </span>
          <div className="campus-step-copy">
            <strong>{card.title}</strong>
            <p>{card.text}</p>
          </div>
          <ArrowRight size={16} />
        </Link>
      ))}
    </section>
  );
}
