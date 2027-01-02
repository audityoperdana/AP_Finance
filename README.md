# Keuangan Keluarga

A private, mobile-first family finance web app for a husband and wife. Bahasa Indonesia, Rupiah (IDR), Asia/Jakarta time, DD/MM/YYYY dates. Every figure is calculated from confirmed transactions in the database; the app ships with no sample or dummy data.

**Stack:** Next.js 15 (App Router, TypeScript) · Tailwind CSS 4 · Supabase (Postgres, Auth, Row Level Security, Realtime) · Recharts · Zod.

## What's in Phase 1

| Area | Status |
|---|---|
| Individual logins, family workspace, invite spouse by email, Administrator / Anggota roles | ✅ |
| Accounts: cash, bank, e-wallet, savings, credit card, loan (liabilities kept separate) | ✅ |
| Transactions: income, expense, transfer; quick add (press **N** on desktop, **+** on mobile) | ✅ |
| Edit / cancel / restore with full change history (audit log, written by DB trigger) | ✅ |
| Duplicate protection: per-submit request id (hard) + same amount/date/account warning (soft) | ✅ |
| Search and filters (text, category, account, member, date range, status) | ✅ |
| Default category tree + custom categories (archived, never deleted) | ✅ |
| Monthly budgets per category, 80 / 90 / 100 % alerts, month-over-month comparison, copy last month | ✅ |
| Dashboard: available balance, net worth, income, expense, savings, debt, budget remaining, 4 charts | ✅ |
| Real-time sync between both users | ✅ |
| 12-month summary + CSV export | ✅ |
| Bank cards on the home screen: swipe the balance card to see them, official logos, colour or own photo, encrypted number, expiry and optional CVV behind Face ID | ✅ |
| Subscriptions: any billing cycle (weeks, months, years), swipe to pay or undo, monthly calendar, countdown, monthly/yearly spending charts, linked card, pause, reminders 7/3/1 days before | ✅ |
| Light and dark mode (follows the device, or choose in Pengaturan) | ✅ |
| Savings goals, bills & reminders, debt details, recurring transactions | Phase 2 |
| AI receipt scanner, split expense, Excel/PDF reports, health score | Phase 3 |
| Record by WhatsApp chat (text) | ✅ optional, see [WhatsApp](#whatsapp-optional) |
| Automatic recording from bank and e-wallet notifications (iPhone with iOS 27, Android) | ✅ optional, see [Automatic recording](#automatic-recording-optional) |
| Record by voice in Indonesian, with a check screen before saving; iPhone shortcut for the Action button or Siri | ✅ see [Voice](#voice) |
| English, offline use | Phase 4 |

## Calculation rules (enforced in the database)

- Account balance = opening balance + income − expense − transfers out + transfers in (SQL view `account_balances`).
- Transfers never count as income or expense (`monthly_summary` only sums `income` / `expense`).
- Cancelled transactions are excluded everywhere (`status = 'confirmed'` in every view).
- Credit cards and loans are liabilities: their balance is stored negative. A card purchase is an expense on the card (debt goes up); paying the card from a bank is a **transfer** (debt goes down, no double counting).
- Moving money into a savings account is a transfer, so it is never counted as spending.
- Money is stored as whole rupiah in `bigint`.

## Setup (about 15 minutes)

### 1. Supabase
1. Create a project at [supabase.com](https://supabase.com) (region **Southeast Asia (Singapore)**).
2. Open **SQL Editor → New query**. Open the file [`supabase/migrations/20261211000000_init.sql`](supabase/migrations/20261211000000_init.sql), click **Copy raw file** (top right of the code), paste it into the editor and click **Run**. Paste only that file's contents: it starts with `-- ====` and `create extension if not exists pgcrypto;`. Nothing from this README goes into Supabase.
   Then do the same with [`supabase/migrations/20261212000000_edit_delete.sql`](supabase/migrations/20261212000000_edit_delete.sql) (lets Administrators delete unused categories and monthly budgets). It is safe to run more than once.
   Then run [`supabase/migrations/20261213000000_bills_wishlist.sql`](supabase/migrations/20261213000000_bills_wishlist.sql) (bills, instalments, paylater and wishlist). Also safe to run more than once.
   Then run [`supabase/migrations/20261231000000_cards_subscriptions.sql`](supabase/migrations/20261231000000_cards_subscriptions.sql) (bank cards, subscriptions, logo library, reminders). Also safe to run more than once. Until it has run, the app keeps working without these features.
   Then run [`supabase/migrations/20270102000000_siklus_kartu.sql`](supabase/migrations/20270102000000_siklus_kartu.sql) (billing cycles, card numbers, card photos, undo for recorded notifications). Also safe to run more than once, and the app keeps working until then. Card numbers also need `SUPABASE_SECRET_KEY` in Vercel.
3. **Authentication → URL Configuration**: set *Site URL* to your Vercel URL (e.g. `https://keuangan-keluarga.vercel.app`) and add `http://localhost:3000/**` and `https://<your-vercel-url>/**` to *Redirect URLs*.
4. **Project Settings → API**: copy the *Project URL* and the *anon public* key. The secret (`service_role`) key is only needed for the optional WhatsApp, automatic recording and subscription reminder features, and only as a server variable in Vercel.
5. Backups: daily backups are included on Supabase Pro. On the free plan, use **Laporan → Ekspor CSV** regularly.

### 2. Local run (optional, for developers; skip this if you deploy with Vercel)
These are terminal commands for your own computer, not SQL. Do not paste them into Supabase.
```bash
cp .env.example .env.local   # fill in the two Supabase values
npm install
npm run dev                  # http://localhost:3000
```

### 3. Vercel
1. Import the GitHub repo in [vercel.com/new](https://vercel.com/new).
2. Add environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (your Vercel URL).
   Optional, for the receipt scanner: `GEMINI_API_KEY` from Google AI Studio (free tier; server-only, never prefix it with `NEXT_PUBLIC_`). Optional `GEMINI_MODEL` overrides the default `gemini-3.8-flash`. On the free tier Google may use submitted images to improve its products. Without it the app works and the scan button explains that scanning is off.
3. Deploy.

### WhatsApp (optional)

Send `bayar bensin 300rb` to the family's bot number and it appears in the app. Messages are read by fixed rules in `src/lib/whatsapp/parse.ts`, not by an AI service. `npm test` covers the wording it understands.

It uses Meta's official WhatsApp Cloud API. The bot needs its own number: either Meta's test number, or a spare number for permanent use. Meta includes 1,000 bot replies per number per month and charges beyond that ([pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)).

1. **Supabase → SQL Editor**: run [`supabase/migrations/20261230000000_whatsapp.sql`](supabase/migrations/20261230000000_whatsapp.sql). Safe to run more than once.
2. **Meta**: at [developers.facebook.com/apps](https://developers.facebook.com/apps) create an app with the use case *Connect with customers through WhatsApp*. In *API Setup* copy the **Phone number ID**; with the test number, also add your own and your spouse's numbers as recipients. In *App settings → Basic* copy the **App secret**.
3. **Permanent token**: [Business Settings → System users](https://business.facebook.com/settings/system-users) → add a user, assign the app and the WhatsApp account with full control, then generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. (The token shown in *API Setup* is temporary.)
4. **Vercel → Environment Variables**: add the six variables from the WhatsApp part of [`.env.example`](.env.example), then redeploy.
5. **Meta → WhatsApp → Configuration → Webhook**: callback URL `https://<your-vercel-url>/api/whatsapp`, verify token = your `WHATSAPP_VERIFY_TOKEN`. Then subscribe to the **messages** field.
6. **App → Pengaturan → WhatsApp**: choose the default account, tap *Hubungkan WhatsApp* and send the prefilled message. Each spouse does this from their own login.

If messages get no reply, look for lines starting with `whatsapp:` in the Vercel logs, and check that the Meta app is published if Meta asks for it.

### Voice

Tap **Catat dengan suara** on Beranda, or the **Suara** tab after **+**, and say `beli bensin 50 ribu pakai BCA, terus makan siang 30 ribu`. Nothing is saved until you have checked the result.

- The microphone uses the same `GEMINI_API_KEY` as the receipt scanner. Gemini only turns the recording into text; amounts, dates, categories and accounts are read by fixed rules in `src/lib/suara/parse.ts`. The recording is not stored by the app, but on the free tier Google may use it to improve its products. Without the key, use the text box with the keyboard's own dictation.
- Anything unclear (no amount, two amounts, unknown account or category) is marked and must be completed. A transaction that looks already recorded asks for a second confirmation. Moving money between own accounts is sent to the Transfer form.
- **iPhone shortcut**: steps are in the app at `/suara`. Siri does not understand Indonesian, so it only starts the shortcut; iPhone Dictation does the listening. The text travels in the part of the address after `#`, which browsers never send to the server as part of the address.

### Automatic recording (optional)

The phone forwards bank and e-wallet notifications to `/api/notifikasi`, and clear transactions are recorded without a tap. iPhone uses the notification trigger in Shortcuts (iOS 27 or later); Android uses MacroDroid (the free version is enough). Notifications are read by fixed rules in `src/lib/notifikasi/parse.ts`, not by an AI service.

1. **Supabase → SQL Editor**: run [`supabase/migrations/20261231120000_notifikasi.sql`](supabase/migrations/20261231120000_notifikasi.sql). Safe to run more than once. For the *Tanya dulu* option, then run [`supabase/migrations/20270101000000_notifikasi_konfirmasi.sql`](supabase/migrations/20270101000000_notifikasi_konfirmasi.sql).
2. **Vercel → Environment Variables**: add `SUPABASE_SECRET_KEY` if WhatsApp has not already added it, then redeploy.
3. **App → Pengaturan → Pencatatan otomatis**: tap *Buat kunci dan mulai* and follow the steps on that page, on each phone, from each person's own login.

How a notification is handled:

| Notification | Result |
|---|---|
| Amount, direction and account are clear | Recorded at once. Category comes from the same merchant last time, then from known shop names, otherwise *Belum dikategorikan* |
| Unknown account, top-up, cash withdrawal, card payment, transfer to a family member, several amounts | Waits in *Perlu dicek* and is not counted until answered |
| Same type, amount and date already recorded by WhatsApp, by hand or by another app | Waits in *Perlu dicek* as a possible duplicate |
| Promo, OTP, failed or pending payment, bill reminder | Ignored, nothing stored |
| *Tanya dulu sebelum mencatat* is on for that person | Clear transactions wait too: the app sends a notification, one tap on *Catat* records it |

Limits: a transaction with no notification cannot be seen, amounts must be in rupiah, and the date is the day the notification arrives. Cashback amounts are ignored.

### Subscription reminders (optional)

The dashboard always shows subscriptions due within 7 days. For notifications on the phone (free, no third-party account):

1. **Vercel → Environment Variables**: add `SUPABASE_SECRET_KEY` (the same one WhatsApp uses) and redeploy. Optionally add a long random `CRON_SECRET`, so only Vercel's scheduler can call the reminder route.
2. On each phone, open **Langganan** and turn on *Pengingat tagihan*. On iPhone, first add the app to the Home Screen (Share → *Add to Home Screen*) and open it from there; iOS only allows web notifications for installed apps.

`vercel.json` calls `/api/pengingat` once a day, around 07.00 WIB. Each reminder is sent at most once.

### Matching a credit card with the bank
- **Remaining limit:** open the card on Beranda, tap "Cocokkan", type the remaining limit shown in the bank's app. The difference is recorded as interest/fees, a missed purchase, a payment, a refund, or evened out through the opening balance (admin only, not in reports).
- **Statement PDF:** "Cocokkan dengan PDF tagihan" opens the PDF (password protected or not) in the browser with pdf.js. The file and its password never leave the device; only the rows the user approves are saved. Rules are in `src/lib/tagihan/parse.ts`. A reading is trusted only when previous balance + rows = statement total. If a bank's layout is not recognised, "Salin susunan PDF" copies it with digits and names masked, ready to become a test case.

### Logo library

All bank and app logos live in one place: files in `public/logos/`, listed in `src/lib/brands.ts`. Components only know a brand's key, so a logo changes everywhere without touching them.

- **In the app**: *Pengaturan → Pustaka logo* adds a bank or app, or replaces a built-in logo, for the family.
- **In the code**: replace the file in `public/logos/`, or edit `scripts/sync-logos.mjs` and run `npm run logos`.

The files come unmodified from [`idn-finlogos`](https://www.npmjs.com/package/idn-finlogos) (CC BY-NC 4.0, non-commercial use only) and [`@thesvg/icons`](https://www.npmjs.com/package/@thesvg/icons) (MIT). The logos are trademarks of their owners and only identify the service. iQIYI and Traveloka have no official file in these sources, so they show an initial until you upload one.

### 4. First use
1. Sign up (Daftar), confirm the email, create the family space. You become Administrator.
2. **Pengaturan**: add each account with its real balance today (credit cards: the amount currently owed).
3. **Anggota Keluarga**: invite your spouse's email. They sign up with that same email and the invite appears automatically.
4. **Anggaran**: set this month's budget per category.

## Security

- RLS is enabled on every table; every row carries `family_id` and is only visible to members of that family (tested: outsiders see 0 rows).
- No `DELETE` policy on transactions: corrections are edits or cancellations, all written to `audit_log` by a trigger users cannot bypass.
- Three server routes use the Supabase secret key because they have no login session: the WhatsApp webhook, the daily reminder and the notification endpoint. The reminder only reads subscriptions, sends to the devices each member registered, and returns no family data. The webhook checks Meta's signature on every request, links a phone only through a one-time code made by the signed-in member, and writes only through functions that act as that member.
- For the notification endpoint, each member has their own random key, stored only as a SHA-256 hash, which can send notifications but never read data. The notification text is kept only while it waits for an answer.
- Cards show only the last 4 digits. The full number, expiry and CVV are optional (the CVV at the owner's request) and stored encrypted (AES-256-GCM) in `card_secrets`, a table that only the server can read. They open with a passkey (Face ID) or the account password, and hide again after 30 seconds. The PIN is never asked for.
- The encryption key comes from `SUPABASE_SECRET_KEY`, or from `CARD_SECRET_KEY` if you set it. Changing that key makes saved card numbers unreadable, so they must be typed in again.
- Only the public anon key reaches the browser. The AI key (Phase 3) will live only in server env.
- CSV export escapes formula-like cells to prevent spreadsheet injection.

## Design tokens

| Token | Hex | Contrast on white |
|---|---|---|
| Ink | `#0F1B33` | 17.1:1 |
| Ink secondary | `#475569` | 7.6:1 |
| Brand navy | `#1E3A8A` | 10.4:1 |
| Positive | `#0F7B4A` | 5.3:1 |
| Negative | `#B42318` | 6.6:1 |
| Warning | `#B54708` | 5.4:1 |
| Input border | `#7C8799` | 3.6:1 (non-text) |

Fonts: Plus Jakarta Sans (headings), Inter (UI) with tabular numerals. Touch targets ≥ 44 px. Status is always shown with text or an icon, never by colour alone.
