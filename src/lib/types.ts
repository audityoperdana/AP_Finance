import type { CardNetwork } from "@/lib/brands";

export type AccountKind = "cash" | "bank" | "e_wallet" | "savings" | "credit_card" | "loan";
export type TxnType = "income" | "expense" | "transfer";
export type TxnStatus = "confirmed" | "cancelled";
export type Role = "admin" | "member";

export interface Account {
  id: string;
  family_id: string;
  name: string;
  kind: AccountKind;
  is_liability: boolean;
  credit_limit: number | null;
  owner_user_id: string | null;
  archived_at: string | null;
  opening_balance: number;
  balance: number;
  // Tampilan kartu (migrasi 20261231000000)
  brand: string | null;
  last4: string | null;
  card_network: CardNetwork | null;
  card_theme: string | null;
  /** Alamat foto kartu milik sendiri, hanya bila temanya "foto" */
  photo: string | null;
}

export interface Category {
  id: string;
  kind: "income" | "expense";
  group_name: string;
  name: string;
  is_system: boolean;
  sort_order: number;
  archived_at: string | null;
}

export interface Member {
  user_id: string;
  role: Role;
  display_name: string;
  joined_at: string;
}

export interface Transaction {
  id: string;
  type: TxnType;
  status: TxnStatus;
  occurred_on: string;
  amount: number;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  payment_method: string | null;
  description: string | null;
  paid_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  cancel_reason: string | null;
}

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  cash: "Uang Tunai",
  bank: "Rekening Bank",
  e_wallet: "Dompet Digital",
  savings: "Tabungan",
  credit_card: "Kartu Kredit",
  loan: "Pinjaman",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "Tunai",
  debit: "Kartu Debit",
  credit_card: "Kartu Kredit",
  transfer: "Transfer Bank",
  e_wallet: "Dompet Digital",
  qris: "QRIS",
  other: "Lainnya",
};

export const TXN_TYPE_LABEL: Record<TxnType, string> = {
  income: "Pemasukan",
  expense: "Pengeluaran",
  transfer: "Transfer",
};

/** Saldo tersedia = kas + bank + e-wallet. Tabungan dipisah. Utang = kewajiban. */
export function isSpendable(kind: AccountKind) {
  return kind === "cash" || kind === "bank" || kind === "e_wallet";
}

/** Akun yang ditampilkan sebagai kartu. Uang tunai dan pinjaman bukan kartu. */
export function isCardKind(kind: AccountKind) {
  return kind === "bank" || kind === "savings" || kind === "credit_card" || kind === "e_wallet";
}
