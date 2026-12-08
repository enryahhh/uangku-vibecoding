# SPEC-003: Cashflow Multi-Platform (Income, Expense, Transfer) & Guardrail

| Field | Nilai |
|---|---|
| **Spec ID** | `SPEC-003` |
| **Status** | `Draft` |
| **PRD Reference** | `PRD.md` — Bagian `F3` (Pencatatan Cashflow) & Bagian `F2` (Safe-to-Spend Guardrail) |
| **Owner Module** | `src/modules/transactions` |
| **Dependencies** | `SPEC-001`, `SPEC-002` |
| **Last Updated** | `2026-12-08` |

---

## 1. Tujuan & Ruang Lingkup (Goal & Scope)

### 1.1 Tujuan (Goal)
Menyediakan pencatatan arus kas (*cashflow*) lintas platform yang sangat cepat (**< 15 detik** lewat modal *Quick-Add*), akurat terhadap saldo setiap akun (termasuk transfer antar akun dengan biaya admin opsional), dilengkapi **Safe-to-Spend Guardrail** saat pengeluaran menyentuh dana disisihkan, serta mengekspor metrik cashflow bersih bagi modul Budgeting (`SPEC-004`), Goals (`SPEC-005`), dan Dashboard (`SPEC-006`).

### 1.2 In-Scope
- **Quick-Add Transaction Dialog/Drawer** yang bisa dibuka dari mana saja (FAB di Mobile / tombol `+ Catat` di Header Desktop):
  - Tab 1: **Pengeluaran (`expense`)** — pilih akun, nominal, kategori pengeluaran, tanggal, catatan.
  - Tab 2: **Pemasukan (`income`)** — pilih akun, nominal, kategori pemasukan, tanggal, catatan.
  - Tab 3: **Transfer (`transfer`)** — pilih akun asal, akun tujuan, nominal, biaya admin (opsional, default `0`), tanggal, catatan.
- **Safe-to-Spend Guardrail Alert:**
  - Sebelum menyimpan `expense` (atau `transfer` dari akun asal), sistem mengevaluasi `evaluateSpendGuardrail` dari `@/modules/accounts`.
  - Jika melampaui `Safe-to-Spend`, tampilkan `AlertDialog` konfirmasi yang menampilkan selisih nominal yang memakan Dana Disisihkan beserta daftar nama earmark terdampak.
  - Jika user menyetujui, transaksi tetap tersimpan dengan flag `breachedEarmark: true`.
- **Edit & Hapus Transaksi** dengan koreksi saldo akun secara atomik (*rollback* dampak saldo lama, terapkan dampak saldo baru dalam satu `runTransaction`).
- **Halaman Riwayat Transaksi (`/transactions`):**
  - Dikelompokkan per tanggal dengan ringkasan subtotal harian (Total Masuk & Keluar hari itu).
  - Filter: Bulan (`YYYY-MM`), Akun/Platform, Tipe (`all | income | expense | transfer`), Kategori, dan Pencarian teks catatan.
- **Manajemen Kategori Sederhana:** Membaca kategori default/kustom dan mengizinkan user menambah kategori baru (nama + tipe + warna/ikon).
- **Pure Cashflow Metrics (`cashflowMetrics.ts`):**
  - Menghitung `MonthlyCashflowSummary` (totalIncome, totalExpense, netCashflow, expenseByCategoryMap) — memastikan `transfer` **tidak** masuk hitungan pemasukan/pengeluaran, namun `adminFee` transfer **dihitung** sebagai pengeluaran!
  - Menghitung `CashflowBaseline` (`avgDailyIncome`, `avgDailyExpense`, `avgDailyNet`, `sampleDays`) dari jendela 30 hari terakhir untuk modul Goals (`SPEC-005`).

### 1.3 Non-Goals (Out-of-Scope)
- Transaksi berulang otomatis (*recurring transactions*).
- Lampiran foto/struk (*receipt upload*).
- Split transaksi ke banyak kategori dalam 1 record.

---

## 2. Batas Arsitektur (High Cohesion & Loose Coupling)

### 2.1 Kepemilikan Modul & Struktur File (`src/modules/transactions/`)
- **Domain (`domain/`):**
  - `transaction.types.ts` (`Transaction`, `TransactionType`, `CreateTransactionInput`, `UpdateTransactionInput`, `TransactionFilter`)
  - `category.types.ts` (`Category`, `CreateCategoryInput`)
  - `balanceDelta.ts` (Pure logic: menghitung perubahan saldo per `accountId` saat Create, Update, atau Delete transaksi — sangat krusial agar edit/hapus bebas bug!)
  - `cashflowMetrics.ts` (Pure logic: `calculateMonthlyCashflow`, `calculateExpenseByCategory`, `calculateCashflowBaseline`, `groupTransactionsByDate`)
  - `transaction.repository.ts` (`ITransactionRepository`, `ICategoryRepository`)
- **Infrastructure (`infrastructure/`):**
  - `FirestoreTransactionRepository.ts` (memakai `runTransaction` + `computeBalanceDeltas` untuk update atomik `transactions` & `accounts`)
  - `FirestoreCategoryRepository.ts`
  - `transactionMapper.ts`
- **Application (`application/`):**
  - `useTransactionStore.ts` (state transaksi per bulan aktif + 30 hari terakhir untuk baseline, state kategori, actions CRUD, cleanup saat `auth:signed-out`)
  - `useRecordTransaction.ts` (composable orkestrasi form + pengecekan guardrail sebelum commit)
- **Presentation (`presentation/`):**
  - `TransactionsView.vue`
  - `QuickAddTransactionDialog.vue` (di-mount global lewat `AppShell` agar bisa dipanggil dari halaman mana pun)
  - `GuardrailConfirmDialog.vue` (dumb component `AlertDialog`)
  - `TransactionList.vue`, `TransactionItemRow.vue`, `TransactionFilterBar.vue`
  - `CategoryQuickCreateDialog.vue`
- **Public API (`index.ts`):**
  - Mengekspor: `useTransactionStore`, `QuickAddTransactionDialog`, `Transaction`, `Category`, `MonthlyCashflowSummary`, `CashflowBaseline`, `calculateMonthlyCashflow`, `calculateExpenseByCategory`, `calculateCashflowBaseline`.

### 2.2 Kontrak Lintas Modul (Cross-Module Contracts)
- **Mengonsumsi dari modul lain (via Public API saja):**
  - `@/modules/auth`: `useAuthStore` (`uid`).
  - `@/modules/accounts`: `useAccountStore` (membaca daftar akun aktif & earmarks per akun), `evaluateSpendGuardrail`.
- **Diekspos untuk modul lain:**
  - Untuk `budgets` (`SPEC-004`): `calculateExpenseByCategory` & daftar transaksi bulan aktif (read-only).
  - Untuk `goals` (`SPEC-005`): `CashflowBaseline` (read-only selector).
  - Untuk `dashboard` (`SPEC-006`): `MonthlyCashflowSummary` & daftar transaksi terbaru (read-only).
- **Domain Events:**
  - Listen `'auth:signed-out'` → `unsubscribeAll()` & reset state.

---

## 3. Domain Model & Kontrak Data

### 3.1 TypeScript Entities & Metrics DTOs
```ts
// src/modules/transactions/domain/transaction.types.ts
export type TransactionType = 'income' | 'expense' | 'transfer'

export interface Transaction {
  id: string
  type: TransactionType
  amount: number             // integer IDR > 0
  accountId: string          // akun utama (atau akun asal jika transfer)
  toAccountId?: string       // wajib jika type === 'transfer'
  adminFee: number           // integer IDR >= 0 (hanya relevan untuk transfer, default 0)
  categoryId?: string        // wajib untuk income & expense; opsional untuk transfer
  date: Date
  monthKey: string           // "YYYY-MM" hasil dari toMonthKey(date)
  note: string
  breachedEarmark: boolean
  createdAt: Date
  updatedAt: Date
}

export interface MonthlyCashflowSummary {
  monthKey: string
  totalIncome: number
  totalExpense: number       // termasuk adminFee dari transfer!
  netCashflow: number        // totalIncome - totalExpense
  expenseByCategory: Record<string, number>
}

export interface CashflowBaseline {
  sampleDays: number         // jumlah hari observasi (mis. 30 atau hari sejak transaksi pertama)
  totalIncome: number
  totalExpense: number
  avgDailyIncome: number     // integer dibulatkan (Math.round)
  avgDailyExpense: number    // integer dibulatkan (Math.round)
  avgDailyNet: number        // avgDailyIncome - avgDailyExpense
  hasSufficientHistory: boolean // true jika sampleDays >= 14
}
```

### 3.2 Skema Firestore & Operasi Atomik
- **Collection Paths:**
  - `users/{uid}/transactions/{transactionId}`
  - `users/{uid}/categories/{categoryId}`
- **Composite Index (`firebase/firestore.indexes.json`):**
  - `transactions`: `monthKey ASC, date DESC` (untuk query bulanan cepat dan hemat read).
- **Operasi Atomik (`runTransaction`):**
  - Menggunakan pure function `computeBalanceDeltas(tx)` yang mengembalikan `Map<accountId, deltaAmount>`:
    - `income`: `accountId -> +amount`
    - `expense`: `accountId -> -amount`
    - `transfer`: `accountId -> -(amount + adminFee)`, `toAccountId -> +amount`
  - **Saat Update Transaksi:** `netDeltas = merge(negate(computeBalanceDeltas(oldTx)), computeBalanceDeltas(newTx))`. Semua akun yang terdampak (bisa 1, 2, atau sampai 3 akun jika akun asal/tujuan diubah) dibaca & diupdate dalam 1 `runTransaction`.
  - **Saat Delete Transaksi:** Terapkan `negate(computeBalanceDeltas(oldTx))` lalu hapus dokumen transaksi dalam 1 `runTransaction`.

---

## 4. Aturan Bisnis & Edge Cases (Pure Domain Logic)

### 4.1 Rumus Inti
- **Transfer & Cashflow:**
  - `transfer` dengan `amount = 1.000.000` dan `adminFee = 2.500` **tidak** menambah `totalIncome`, dan hanya menambahkan `2.500` ke `totalExpense` (di bawah kategori `cat_exp_biaya_admin`).
- **Cashflow Baseline (30 hari terakhir):**
  - Mengambil semua transaksi dengan `date` dalam rentang `[today - 29 hari, today]`.
  - `sampleDays`: jika transaksi paling awal dalam rentang itu baru 5 hari yang lalu, `sampleDays = Math.max(1, diffCalendarDays(earliestDate, today) + 1)` (dibatasi maksimal 30). Jika belum ada transaksi sama sekali, `sampleDays = 0` dan semua rata-rata `0`, `hasSufficientHistory = false`.

### 4.2 Daftar Edge Cases Wajib Ditangani
| # | Skenario Edge Case | Perilaku yang Diharapkan |
|---|---|---|
| E1 | Transfer dengan `accountId === toAccountId` | Ditolak oleh Zod & Domain validator: *"Akun asal dan akun tujuan tidak boleh sama."* |
| E2 | Pengeluaran atau Transfer melebihi `Safe-to-Spend` akun asal | Muncul `GuardrailConfirmDialog` yang merinci jumlah yang memakan Dana Disisihkan. Jika user batal, tidak ada data tersimpan. |
| E3 | Pengeluaran melebihi saldo total akun (`amount > account.balance`) | Tampilkan peringatan kuat pada guardrail bahwa saldo akun akan menjadi minus (atau cegah jika saldo tunai/e-wallet tidak wajar — di MVP tampilkan peringatan eksplisit *"Saldo akun akan menjadi negatif"* dengan opsi konfirmasi). |
| E4 | User mengedit tanggal transaksi dari bulan lalu ke bulan ini | `monthKey` otomatis dihitung ulang dari tanggal baru (`toMonthKey(newDate)`). |
| E5 | User mengedit transaksi dari `expense` Rp100.000 di Akun A menjadi `income` Rp200.000 di Akun B | `computeBalanceDeltas` mengembalikan `Akun A: +100.000` dan `Akun B: +200.000` dalam satu transaksi atomik. |

---

## 5. Spesifikasi UI / UX (`shadcn-vue`)

- **Rute:** `/transactions`
- **Quick-Add Modal (`QuickAddTransactionDialog.vue`):**
  - Default tab: `Pengeluaran` (kasus paling sering).
  - Input nominal besar dan jelas dengan auto-format pemisah ribuan (`Rp`).
  - Saat memilih akun asal, langsung tampilkan helper text kecil: *"Saldo aman dipakai: Rp3.000.000"*.
  - Fokus otomatis ke input nominal saat modal dibuka agar input bisa selesai < 15 detik.
- **Komponen `shadcn-vue`:** `Dialog`, `Tabs`, `Select`, `Input`, `Button`, `AlertDialog`, `Badge`, `Popover` + Calendar/Date input, `Card`, `DropdownMenu`.
- **State UI Wajib:** Loading list skeleton, Empty State (*"Belum ada transaksi di bulan ini"* + CTA `+ Catat Sekarang`), Error Toast.

---

## 6. Acceptance Criteria (Given / When / Then)

- **AC-1 (Catat Pengeluaran & Update Saldo Atomik):**
  - **Given** akun "GoPay" bersaldo Rp500.000 tanpa earmark.
  - **When** pengguna mencatat pengeluaran Rp50.000 kategori "Makan & Minum".
  - **Then** transaksi tersimpan, saldo "GoPay" langsung menjadi Rp450.000, dan total pengeluaran bulan ini bertambah Rp50.000.
- **AC-2 (Guardrail Warning Saat Menyentuh Dana Disisihkan):**
  - **Given** akun "Tabungan BCA" bersaldo Rp5.000.000 dengan earmark "Mahar" Rp2.000.000 (`Safe-to-Spend = Rp3.000.000`).
  - **When** pengguna mencoba mencatat pengeluaran Rp3.500.000 dari "Tabungan BCA".
  - **Then** muncul `AlertDialog` memperingatkan bahwa transaksi akan memakai **Rp500.000** dari Dana Disisihkan ("Mahar"). Jika pengguna klik Batal, transaksi tidak disimpan; jika Lanjutkan, transaksi disimpan dengan `breachedEarmark: true` dan saldo menjadi Rp1.500.000.
- **AC-3 (Transfer Antar Akun + Biaya Admin):**
  - **Given** "BCA" bersaldo Rp5.000.000 dan "GoPay" bersaldo Rp100.000.
  - **When** pengguna mencatat transfer Rp500.000 dari "BCA" ke "GoPay" dengan biaya admin Rp2.500.
  - **Then** saldo "BCA" menjadi Rp4.497.500, saldo "GoPay" menjadi Rp600.000, `totalIncome` bulan ini tidak berubah, dan `totalExpense` bulan ini hanya bertambah Rp2.500.
- **AC-4 (Edit & Hapus Mengoreksi Saldo Akurat):**
  - **Given** transaksi pengeluaran Rp100.000 dari "GoPay" yang sudah tersimpan.
  - **When** pengguna menghapus transaksi tersebut.
  - **Then** dokumen transaksi terhapus dan saldo "GoPay" bertambah kembali Rp100.000 secara atomik.
- **AC-5 (Filter Riwayat):**
  - **Given** terdapat transaksi dari BCA, GoPay, dan Tunai pada bulan berjalan.
  - **When** pengguna memfilter berdasarkan akun "GoPay" dan tipe "Pengeluaran".
  - **Then** daftar hanya menampilkan pengeluaran dari akun "GoPay" dengan subtotal yang sesuai.

---

## 7. Rencana Pengujian (Test Plan)

- **Unit Tests (`tests/unit/transactions/`):**
  - `balanceDelta.spec.ts`: Create/Update/Delete untuk `income`, `expense`, `transfer` (dengan & tanpa `adminFee`), serta perubahan tipe & pindah akun saat edit.
  - `cashflowMetrics.spec.ts`: verifikasi transfer tidak masuk income/expense, `adminFee` masuk expense, pengelompokan kategori, dan perhitungan `CashflowBaseline` pada histori kosong, < 14 hari, dan >= 30 hari.
- **Integration Tests (`tests/integration/transactions/`):**
  - `recordTransaction.spec.ts` (In-Memory Repo): uji full flow create + guardrail trigger + override + edit + delete + verifikasi saldo akhir akun.

---

## 8. Implementation Checklist (Inside-Out)

- [ ] **Phase A — Domain & Unit Tests:** Types, `balanceDelta.ts`, `cashflowMetrics.ts`, repository ports, & unit tests lulus 100%.
- [ ] **Phase B — Infrastructure:** `FirestoreTransactionRepository` (`runTransaction`), `FirestoreCategoryRepository`, index `firestore.indexes.json`, DI registration.
- [ ] **Phase C — Application:** `useTransactionStore`, `useRecordTransaction` (guardrail orchestration), & integration tests lulus.
- [ ] **Phase D — Presentation:** `QuickAddTransactionDialog`, `GuardrailConfirmDialog`, `TransactionsView`, filter bar, & wiring tombol `+ Catat` di `AppShell`.
- [ ] **Phase E — Verification:** Semua AC terpenuhi, status Spec -> `Done`.
