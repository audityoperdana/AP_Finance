import { AppShell } from "@/components/app/app-shell";
import { getSession } from "@/lib/session";
import { getAccounts, getCategories, getFrequentCategoryIds, getMembers } from "@/lib/queries";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const [accounts, categories, members, frequentCategoryIds] = await Promise.all([getAccounts(), getCategories(), getMembers(), getFrequentCategoryIds()]);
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
      frequentCategoryIds={frequentCategoryIds}
      scanEnabled={Boolean(process.env.ANTHROPIC_API_KEY)}
    >
      {children}
    </AppShell>
  );
}
