import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { ChipPage } from "@/lib/emoney";
import { todayJakarta } from "@/lib/format";
import { readImage } from "@/lib/read-image";

// Membaca tangkapan layar saldo dan riwayat kartu e-money atau Flazz dari aplikasi pembaca NFC.
export const runtime = "nodejs";
export const maxDuration = 60;

const Schema = z.object({
  is_card: z.boolean().describe("false jika gambar bukan saldo atau riwayat kartu uang elektronik"),
  balance: z.number().int().nullable().describe("Saldo kartu saat ini dalam rupiah penuh. null jika tidak terlihat. Jangan memakai nominal top up atau saldo rekening"),
  rows: z.array(z.object({
    date: z.string().nullable().describe("YYYY-MM-DD. null jika tanggalnya tidak terlihat"),
    time: z.string().nullable().describe("HH:MM 24 jam. null jika tidak terlihat"),
    kind: z.enum(["payment", "topup"]).describe("topup = saldo bertambah, payment = saldo berkurang"),
    amount: z.number().int().describe("Nominal transaksi dalam rupiah penuh, selalu positif"),
    description: z.string().describe("Lokasi atau nama merchant persis seperti tertulis, maks. 60 karakter. Jika tidak ada: 'Pembayaran' atau 'Top up'"),
    balance_after: z.number().int().nullable().describe("Saldo setelah transaksi, hanya jika tertulis di baris itu"),
  })).describe("Satu entri per baris riwayat yang terlihat, termasuk baris kembar"),
});

const MAX = 100_000_000;
const ok = (n: number | null) => n !== null && Number.isSafeInteger(n) && n >= 0 && n < MAX;

export async function POST(req: NextRequest) {
  return readImage(req, Schema, {
    unreadable: "Gambarnya tidak terbaca. Coba tangkapan layar yang lebih jelas, atau ketik saldonya.",
    instruction:
      "Anda membaca tangkapan layar aplikasi yang menampilkan saldo dan riwayat kartu uang elektronik Indonesia (Mandiri e-money, BCA Flazz). " +
      "Ambil hanya yang benar-benar terlihat; jangan mengarang dan jangan menebak tanggal. Mata uang rupiah: '25.000' berarti 25000. " +
      "Baris yang terpotong di tepi gambar dan nominalnya tidak utuh jangan diambil. Jangan pernah menuliskan nomor kartu.",
    prompt: () => `Hari ini ${todayJakarta()} (WIB). Baca saldo dan semua baris riwayatnya. Bila tahun tidak tertulis, pakai tahun terdekat yang tidak melewati hari ini.`,
    reply: (out) => {
      const rows = out.rows.filter((r) => r.amount > 0 && ok(r.amount)).slice(0, 60);
      if (!out.is_card || (out.balance === null && !rows.length)) return NextResponse.json({ error: "Saldo atau riwayat kartu tidak terlihat di gambar ini." }, { status: 422 });
      const page: ChipPage = {
        balance: ok(out.balance) ? out.balance : null,
        rows: rows.map((r) => ({
          date: r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && !Number.isNaN(Date.parse(r.date)) ? r.date : null, time: r.time && /^\d{2}:\d{2}$/.test(r.time) ? r.time : null,
          // Nomor kartu tidak pernah ikut, walaupun pembaca gambarnya keliru menuliskannya.
          description: r.description.replace(/\d(?:[\s*•x-]?\d){11,}/gi, "").trim().slice(0, 80) || (r.kind === "topup" ? "Top up" : "Pembayaran"),
          amount: r.amount, credit: r.kind === "topup", after: ok(r.balance_after) ? r.balance_after : null,
        })),
      };
      return NextResponse.json(page);
    },
  });
}
