export const PERM_MODULES = [
  "rooms_inventory",
  "tenants",
  "dues",
  "collections",
  "expenses",
  "reports",
  "complaints",
  "leads",
  "utilities",
  "announcements",
  "team",
  "settings",
] as const;

export type PermModule = (typeof PERM_MODULES)[number];
export type PermAction = "view" | "add" | "edit" | "remove";

export type ModulePerm = {
  canView: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canRemove: boolean;
};

export type PermissionSet = Record<PermModule, ModulePerm>;

export const MODULE_LABEL: Record<PermModule, string> = {
  rooms_inventory: "Rooms & beds",
  tenants: "Tenants",
  dues: "Dues",
  collections: "Collections",
  expenses: "Expenses",
  reports: "Reports",
  complaints: "Complaints",
  leads: "Leads",
  utilities: "Utilities",
  announcements: "Announcements",
  team: "Team",
  settings: "Settings",
};

const ALL: ModulePerm = { canView: true, canAdd: true, canEdit: true, canRemove: true };
const VIEW: ModulePerm = { canView: true, canAdd: false, canEdit: false, canRemove: false };
const NONE: ModulePerm = { canView: false, canAdd: false, canEdit: false, canRemove: false };
const ADD_EDIT: ModulePerm = { canView: true, canAdd: true, canEdit: true, canRemove: false };

function fill(overrides: Partial<Record<PermModule, ModulePerm>>, base: ModulePerm): PermissionSet {
  const set = {} as PermissionSet;
  for (const m of PERM_MODULES) set[m] = overrides[m] ?? base;
  return set;
}

/** Role presets. owner/admin get everything; others are seeded from these. */
export function presetFor(role: string): PermissionSet {
  switch (role) {
    case "owner":
    case "admin":
      return fill({}, ALL);
    case "manager":
      // everything except team + settings + deleting money
      return fill(
        {
          team: NONE,
          settings: VIEW,
          collections: ADD_EDIT, // no void/remove
        },
        ALL,
      );
    case "staff":
      // day-to-day: tenants, complaints, dues collection; no reports/settings
      return fill(
        {
          rooms_inventory: VIEW,
          tenants: ADD_EDIT,
          dues: ADD_EDIT,
          collections: ADD_EDIT,
          complaints: ALL,
          utilities: ADD_EDIT,
          expenses: ADD_EDIT,
          reports: NONE,
          leads: ADD_EDIT,
          announcements: ADD_EDIT,
          team: NONE,
          settings: NONE,
        },
        VIEW,
      );
    case "broker":
      // inventory visibility + own leads only; tenant PII masked (UI), no money
      return fill(
        {
          rooms_inventory: VIEW,
          leads: ADD_EDIT,
          tenants: NONE,
          dues: NONE,
          collections: NONE,
          expenses: NONE,
          reports: NONE,
          complaints: NONE,
          utilities: NONE,
          announcements: NONE,
          team: NONE,
          settings: NONE,
        },
        NONE,
      );
    default:
      return fill({}, NONE);
  }
}

export function can(
  perms: PermissionSet,
  module: PermModule,
  action: PermAction,
): boolean {
  const p = perms[module];
  if (!p) return false;
  return action === "view"
    ? p.canView
    : action === "add"
      ? p.canAdd
      : action === "edit"
        ? p.canEdit
        : p.canRemove;
}
