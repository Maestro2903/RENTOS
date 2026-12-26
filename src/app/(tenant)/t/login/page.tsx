import { redirect } from "next/navigation";
import { getTenantSession } from "@/server/tenant-auth";
import { TenantLoginForm } from "./login-form";

export const metadata = { title: "Tenant login — RentOS" };

export default async function TenantLoginPage() {
  const session = await getTenantSession();
  if (session) redirect("/t");
  return <TenantLoginForm />;
}
