import {
  Banknote,
  Bell,
  Building2,
  FileBarChart,
  Gauge,
  Home,
  Megaphone,
  ReceiptText,
  Settings,
  UserRound,
  UsersRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { PermModule } from "@/server/authz/permissions";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Module this item requires view access to; undefined = always visible. */
  module?: PermModule;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const navGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [{ title: "Home", href: "/app", icon: Home }],
  },
  {
    label: "Money",
    items: [
      { title: "Dues", href: "/app/dues", icon: Wallet, module: "dues" },
      { title: "Collections", href: "/app/collections", icon: Banknote, module: "collections" },
      { title: "Reminders", href: "/app/reminders", icon: Bell, module: "dues" },
      { title: "Expenses", href: "/app/expenses", icon: ReceiptText, module: "expenses" },
      { title: "Reports", href: "/app/reports", icon: FileBarChart, module: "reports" },
    ],
  },
  {
    label: "People",
    items: [
      { title: "Tenants", href: "/app/tenants", icon: UsersRound, module: "tenants" },
      { title: "Leads", href: "/app/leads", icon: UserRound, module: "leads" },
    ],
  },
  {
    label: "Property",
    items: [
      { title: "Rooms & Beds", href: "/app/rooms", icon: Building2, module: "rooms_inventory" },
      { title: "Utilities", href: "/app/utilities", icon: Gauge, module: "utilities" },
      { title: "Complaints", href: "/app/complaints", icon: Wrench, module: "complaints" },
      { title: "Announcements", href: "/app/announcements", icon: Megaphone, module: "announcements" },
    ],
  },
  {
    label: "Account",
    items: [
      { title: "Team", href: "/app/team", icon: UsersRound, module: "team" },
      { title: "Settings", href: "/app/settings", icon: Settings, module: "settings" },
    ],
  },
];

/** The bar at the bottom of a phone. Everything else is under More. */
export const mobileTabs: NavItem[] = [
  { title: "Home", href: "/app", icon: Home },
  { title: "Money", href: "/app/dues", icon: Wallet, module: "dues" },
  { title: "People", href: "/app/tenants", icon: UsersRound, module: "tenants" },
  { title: "Property", href: "/app/rooms", icon: Building2, module: "rooms_inventory" },
];
