import { ActionError } from "@/server/actions/safe-action";
import type { SessionContext } from "@/server/context";
import { can, type PermAction, type PermModule } from "./permissions";

/** Throw unless the context's permissions allow `action` on `module`. */
export function authorize(
  ctx: SessionContext,
  module: PermModule,
  action: PermAction,
): void {
  if (!can(ctx.permissions, module, action)) {
    throw new ActionError(
      `You don't have permission to ${action} ${module.replace("_", " ")}`,
    );
  }
}
