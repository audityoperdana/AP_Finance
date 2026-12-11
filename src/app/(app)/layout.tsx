import { AppShell } from "@/components/app/app-shell";
import { getSession } from "@/lib/session";
import { getAccounts, getCategories, getMembers } from "@/lib/queries";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const [accounts, categories, members] = await Promise.all([getAccounts(), getCategories(), getMembers()]);
  return (
    <AppShell
      familyId={session.familyId}
      familyName={session.familyName}
      displayName={session.displayName}
      role={session.role}
      userId={session.userId}
      accounts={accounts}
      categories={categories}
      members={members}
    >
      {children}
    </AppShell>
  );
}
