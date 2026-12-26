import { Card, CardContent } from "@/components/ui/card";
import { getJoinContext } from "@/server/services/join";
import { JoinWizard } from "./join-wizard";

export const metadata = { title: "Complete your check-in — RentOS" };

export default async function JoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const ctx = await getJoinContext(token);

  if (!ctx) {
    return (
      <Card className="mt-8">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          This joining link is invalid or has expired. Please ask your property
          owner to share a new one.
        </CardContent>
      </Card>
    );
  }

  return <JoinWizard ctx={ctx} />;
}
