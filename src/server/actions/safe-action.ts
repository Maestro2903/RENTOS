import { createSafeActionClient } from "next-safe-action";
import { auth } from "@/server/auth";
import { getSessionContext } from "@/server/context";

export class ActionError extends Error {}

export const actionClient = createSafeActionClient({
  handleServerError(e) {
    if (e instanceof ActionError) return e.message;
    console.error("Action error:", e);
    return "Something went wrong. Please try again.";
  },
});

/** For actions that require a signed-in user with an org membership. */
export const authActionClient = actionClient.use(async ({ next }) => {
  const session = await auth();
  if (!session?.user?.id) throw new ActionError("Not signed in");
  const ctx = await getSessionContext();
  return next({ ctx });
});
