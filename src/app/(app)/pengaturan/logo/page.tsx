import { getSession } from "@/lib/session";
import { getBrands } from "@/lib/queries";
import { PageHeader } from "@/components/ui";
import { LogoLibrary } from "./logo-library";

export const metadata = { title: "Pustaka logo" };

export default async function Page() {
  const [session, brands] = await Promise.all([getSession(), getBrands()]);
  return (
    <>
      <PageHeader title="Pustaka logo" description="Satu tempat untuk semua logo. Logo yang diganti di sini langsung berubah di kartu, langganan, dan kalender." />
      <LogoLibrary brands={brands} isAdmin={session.role === "admin"} />
    </>
  );
}
