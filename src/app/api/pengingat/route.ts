import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Bill, BillPayment } from "@/lib/bills";
import { todayJakarta } from "@/lib/format";
import { pushKeys, sendPush, type PushTarget } from "@/lib/push";
import { dueReminders, reminderText } from "@/lib/reminders";
import { indexPayments } from "@/lib/subscriptions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Pengingat langganan, dipanggil Vercel Cron setiap pagi (vercel.json).
 * Aman dipanggil berkali-kali: reminder_log memastikan tiap pengingat hanya terkirim sekali,
 * dan jawabannya tidak memuat data keluarga. Bila CRON_SECRET diisi, pemanggil lain ditolak.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }).format(new Date()));
  if (!secret && (hour < 6 || hour > 20)) return NextResponse.json({ ok: true }); // jangan sampai ada yang membunyikan ponsel tengah malam

  const keys = await pushKeys();
  if (!keys) return NextResponse.json({ ok: false, reason: "belum disiapkan" }, { status: 503 });
  try {
    await sendReminders(keys);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("pengingat:", (e as Error).message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

async function sendReminders(keys: NonNullable<Awaited<ReturnType<typeof pushKeys>>>) {
  const db = createAdminClient();
  const must = <T,>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error || !r.data) throw new Error(r.error?.message ?? "tidak ada data");
    return r.data;
  };
  const devices = must(await db.from("push_subscriptions").select("user_id, endpoint, p256dh, auth")) as (PushTarget & { user_id: string })[];
  if (!devices.length) return;
  const members = must(await db.from("family_members").select("family_id, user_id").in("user_id", [...new Set(devices.map((d) => d.user_id))])) as { family_id: string; user_id: string }[];
  const familyIds = [...new Set(members.map((m) => m.family_id))];
  if (!familyIds.length) return;

  const cols = "id, family_id, name, amount, due_day, start_month, frequency, paused_at, active_from, pay_from_account_id";
  const subs = (c: string) => db.from("bills").select(c).in("family_id", familyIds).eq("kind", "subscription").is("archived_at", null).is("paused_at", null);
  const withCycle = await subs(`${cols}, cycle_unit, cycle_count, cycle_anchor`);
  const bills = must(withCycle.error ? await subs(cols) : withCycle) as unknown as (Bill & { family_id: string })[];
  if (!bills.length) return;
  const today = todayJakarta();
  // Pengingat hanya melihat jadwal yang akan datang, jadi pembayaran lama tidak perlu dibaca.
  const payments = must(await db.from("bill_payments").select("bill_id, period, amount").in("bill_id", bills.map((b) => b.id)).gte("period", `${today.slice(0, 7)}-01`)) as BillPayment[];
  const due = dueReminders(bills, indexPayments(payments), today);
  if (!due.length) return;
  const accounts = must(await db.from("accounts").select("id, name").in("family_id", familyIds)) as { id: string; name: string }[];

  for (const o of due) {
    const familyId = (o.bill as Bill & { family_id: string }).family_id;
    const targets = devices.filter((d) => members.some((m) => m.user_id === d.user_id && m.family_id === familyId));
    if (!targets.length) continue;
    const claim = { bill_id: o.bill.id, due_date: o.date, days_before: o.daysLeft };
    const { error } = await db.from("reminder_log").insert(claim);
    if (error?.code === "23505") continue; // sudah terkirim
    if (error) throw new Error(error.message);
    const text = reminderText(o, accounts.find((a) => a.id === o.bill.pay_from_account_id)?.name ?? null);
    const results = await Promise.all(targets.map((d) => sendPush(keys, d, { ...text, url: `/langganan?tanggal=${o.date}`, tag: `${o.bill.id}:${o.date}` })));
    const gone = targets.filter((_, i) => results[i] === "gone").map((d) => d.endpoint);
    if (gone.length) await db.from("push_subscriptions").delete().in("endpoint", gone);
    // Semua gagal karena gangguan: lepas klaimnya supaya bisa dicoba lagi.
    if (!results.includes("sent") && results.includes("failed")) await db.from("reminder_log").delete().match(claim);
  }
}
