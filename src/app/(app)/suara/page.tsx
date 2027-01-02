import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import { getAccounts, getCategories } from "@/lib/queries";
import { PageHeader } from "@/components/ui";
import { VoiceEntry } from "@/components/app/voice-entry";
import { ShortcutGuide } from "./shortcut-guide";

export const metadata = { title: "Catat dengan suara" };

export default async function Page() {
  await getSession();
  const [accounts, categories, h] = await Promise.all([getAccounts(), getCategories(), headers()]);
  const origin = `${h.get("x-forwarded-proto")?.split(",")[0] ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? ""}`;
  return (
    <>
      <PageHeader title="Catat dengan suara" description="Ucapkan, cek, lalu simpan." />
      <div className="mx-auto max-w-lg space-y-7">
        <div className="sheet-glass rounded-[26px] p-3">
          <VoiceEntry accounts={accounts} categories={categories} voiceEnabled={Boolean(process.env.GEMINI_API_KEY)} fromLink />
        </div>
        <ShortcutGuide address={`${origin}/suara#teks=`} />
      </div>
    </>
  );
}
