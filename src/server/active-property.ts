import { cookies } from "next/headers";
import { listProperties } from "@/server/services/inventory";
import type { SessionContext } from "@/server/context";

export const ACTIVE_PROPERTY_COOKIE = "rentos-active-property";

export type ActiveProperty =
  | { mode: "all"; properties: Awaited<ReturnType<typeof listProperties>> }
  | {
      mode: "one";
      propertyId: string;
      property: Awaited<ReturnType<typeof listProperties>>[number];
      properties: Awaited<ReturnType<typeof listProperties>>;
    }
  | { mode: "none"; properties: [] };

/**
 * Resolves the property scope for the current request from the switcher
 * cookie. Falls back to the first property; "all" is an explicit choice.
 */
export async function getActiveProperty(
  ctx: SessionContext,
): Promise<ActiveProperty> {
  const props = await listProperties(ctx.orgId);
  if (props.length === 0) return { mode: "none", properties: [] };

  const store = await cookies();
  const raw = store.get(ACTIVE_PROPERTY_COOKIE)?.value;

  if (raw === "all") return { mode: "all", properties: props };

  const selected = props.find((p) => p.id === raw) ?? props[0];
  return {
    mode: "one",
    propertyId: selected.id,
    property: selected,
    properties: props,
  };
}
