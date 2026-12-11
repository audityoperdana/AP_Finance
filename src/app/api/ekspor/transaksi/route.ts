import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, PAYMENT_METHOD_LABEL, TXN_TYPE_LABEL, type AccountKind, type TxnType } from "@/lib/types";

function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  // Cegah injeksi formula saat dibuka di Excel
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dari = req.nextUrl.searchParams.get("dari") ?? "";
  const sampai = req.nextUrl.searchParams.get("sampai") ?? "";
  const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (!isDate(dari) || !isDate(sampai)) return NextResponse.json({ error: "Tanggal tidak valid" }, { status: 400 });

  const [{ data: txns, error }, { data: accounts }, { data: categories }, { data: members }] = await Promise.all([
    supabase.from("transactions").select("*").gte("occurred_on", dari).lte("occurred_on", sampai).order("occurred_on").order("created_at").limit(50000),
    supabase.from("accounts").select("id, name, kind"),
    supabase.from("categories").select("id, name, group_name"),
    supabase.from("family_members").select("user_id, display_name"),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const acc = new Map((accounts ?? []).map((a) => [a.id, a]));
  const cat = new Map((categories ?? []).map((c) => [c.id, c]));
  const mem = new Map((members ?? []).map((m) => [m.user_id, m.display_name]));

  const header = ["Tanggal", "Jenis", "Status", "Nominal (IDR)", "Akun", "Jenis Akun", "Akun Tujuan", "Kelompok", "Kategori", "Metode Bayar", "Catatan", "Dilakukan Oleh", "Dicatat Oleh", "Dicatat Pada", "ID"];
  const lines = [header.join(",")];
  for (const t of txns ?? []) {
    const a = acc.get(t.account_id);
    const c = t.category_id ? cat.get(t.category_id) : undefined;
    lines.push([
      formatDate(t.occurred_on), TXN_TYPE_LABEL[t.type as TxnType], t.status === "cancelled" ? "Dibatalkan" : "Terkonfirmasi", t.amount,
      a?.name, a ? ACCOUNT_KIND_LABEL[a.kind as AccountKind] : "", t.to_account_id ? acc.get(t.to_account_id)?.name : "",
      c?.group_name, c?.name, t.payment_method ? PAYMENT_METHOD_LABEL[t.payment_method] : "", t.description,
      mem.get(t.paid_by ?? t.created_by), mem.get(t.created_by), formatDateTime(t.created_at), t.id,
    ].map(csvCell).join(","));
  }
  const body = "﻿" + lines.join("\r\n");
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transaksi_${dari}_${sampai}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
