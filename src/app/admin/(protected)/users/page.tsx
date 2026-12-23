import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { listUsers } from "@/lib/repositories/users";
import { getCurrentUser } from "@/lib/auth/guard";
import { PageHeader } from "@/components/admin/ui";
import { AccountPanel, UsersManager, type UserRow } from "@/components/admin/users-manager";

export const metadata = { title: "Users" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (user.role !== "admin") redirect("/admin");

  const rows = await listUsers(getDb());
  const users: UserRow[] = rows.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    createdAt: u.createdAt.toISOString(),
    isSelf: u.id === user.id,
  }));

  return (
    <div>
      <PageHeader title="Users" description="People who can sign in to the content studio. You can also change your own password here." />
      <div className="space-y-8">
        <AccountPanel user={{ name: user.name, email: user.email, role: user.role }} />
        <UsersManager users={users} currentUserId={user.id} />
      </div>
    </div>
  );
}
