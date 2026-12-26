import { Page } from "@/components/shell/page";
import { notFound } from "next/navigation";
import { getSessionContext } from "@/server/context";
import { listTeam } from "@/server/services/team";
import { AddMemberButton, TeamClient } from "./team-client";

export const metadata = { title: "Team — RentOS" };

export default async function TeamPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.team.canView) notFound();

  const members = await listTeam(ctx.orgId);

  return (
    <Page title="Team" about="A role decides what someone can see and change." actions={ctx.permissions.team.canAdd && <AddMemberButton />}>
      <TeamClient
        members={members}
        canManage={ctx.permissions.team.canAdd}
        selfMembershipId={ctx.membershipId}
      />
    </Page>
  );
}
