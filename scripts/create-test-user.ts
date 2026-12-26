import { config } from "dotenv";
config({ path: ".env.local" });
import postgres from "postgres";
import bcrypt from "bcryptjs";

const sql = postgres(process.env.DATABASE_URL!);

async function main() {
  const hash = await bcrypt.hash("testpass123", 10);
  await sql`delete from users where email = 'demo@rentos.test'`;
  const [user] = await sql`insert into users (name, email, password_hash) values ('Demo Owner', 'demo@rentos.test', ${hash}) returning id`;
  const [org] = await sql`insert into orgs (name, slug) values ('Sunrise PG', 'sunrise-pg-test1') on conflict (slug) do update set name = excluded.name returning id`;
  await sql`insert into org_memberships (org_id, user_id, role) values (${org.id}, ${user.id}, 'owner') on conflict do nothing`;
  console.log("test user created:", user.id);
  await sql.end();
}
main();
