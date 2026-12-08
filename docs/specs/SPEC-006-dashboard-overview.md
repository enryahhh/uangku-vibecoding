# SPEC-006: Executive Dashboard & Visualisasi Ringkasan

| Field | Nilai |
|---|---|
| **Spec ID** | `SPEC-006` |
| **Status** | `Draft` |
| **PRD Reference** | `PRD.md` — Bagian `F6` (Dashboard Ringkasan Eksekutif) |
| **Owner Module** | `src/modules/dashboard` |
| **Dependencies** | `SPEC-002`, `SPEC-003`, `SPEC-004`, `SPEC-005` |
| **Last Updated** | `2026-12-08` |

---

## 1. Tujuan & Ruang Lingkup (Goal & Scope)

### 1.1 Tujuan (Goal)
Menghadirkan halaman utama (`/`) yang menjawab kondisi keuangan pengguna dalam **5 detik pertama** saat membuka aplikasi: berapa uang yang benar-benar **aman dipakai** (*Safe-to-Spend*), bagaimana arus kas bulan ini, pos budget mana yang perlu diwaspadai, dan apa target harian hari ini agar Financial Goal tercapai tepat waktu.

### 1.2 In-Scope
- **Hero Balance Card:**
  - Angka utama paling besar: **Total Saldo Aman Dipakai (*Safe-to-Spend*)**.
  - Sub-metrik jelas: **Total Saldo Semua Akun** dan **Total Dana Disisihkan (Terkunci)** + badge peringatan jika ada akun yang sedang defisit terhadap dana sisihannya.
- **Ringkasan Cashflow Bulan Ini + Grafik Ringkas:**
  - 3 angka utama: Total Pemasukan, Total Pengeluaran, Net Cashflow (Surplus hijau / Defisit merah).
  - Visualisasi **Komposisi Pengeluaran per Kategori** (Donut/Bar chart ringan dengan `chart.js` / `vue-chartjs`) untuk bulan berjalan.
- **Daftar Cepat Akun (Multi-Platform Strip):**
  - Menampilkan akun aktif (Bank, E-Wallet, Tunai) secara horizontal/grid ringkas berisi Saldo Total & Safe-to-Spend tiap akun + link cepat ke `/accounts`.
- **Snapshot Budget Bulan Ini:**
  - Progress bar total budget + Top 3 pos kategori dengan persentase pemakaian tertinggi + link ke `/budgets`.
- **Highlight Goal Prioritas & Target Hari Ini:**
  - Menampilkan Goal aktif terdekat deadline-nya (atau yang memiliki `customDailyExpenseCap`).
  - Menampilkan **Daily Guidance Pill** yang konkret:
    - Mis. *"Batas pengeluaran hari ini: Rp85.000 — Terpakai hari ini: Rp40.000 (Sisa Rp45.000)"* atau *"Target nabung hari ini: Rp200.000"*.
- **5 Transaksi Terbaru:** Daftar ringkas transaksi terakhir dengan link *"Lihat Semua"* ke `/transactions`.

### 1.3 Non-Goals (Out-of-Scope)
- Laporan komparasi multi-tahun atau ekspor PDF/CSV.
- Kustomisasi drag-and-drop widget dashboard.
- Tidak memiliki koleksi Firestore sendiri (`dashboard` adalah **pure read-only aggregation module**!).

---

## 2. Batas Arsitektur (High Cohesion & Loose Coupling)

### 2.1 Kepemilikan Modul & Struktur File (`src/modules/dashboard/`)
Karena `dashboard` murni mengagregasi tampilan dari 4 modul domain lain, modul ini **tidak memiliki `infrastructure/` sendiri** (kepatuhan ketat *High Cohesion & Loose Coupling*):
- **Domain (`domain/`):**
  - `dashboard.types.ts` (`TodaySpendingGuard`, `CategoryChartSlice`)
  - `dashboardAggregator.ts` (Pure logic: `calculateTodaySpendingStatus(todayTransactions, dailyExpenseCap)`, `buildTopExpenseSlices(expenseByCategory, categories, topN = 5)`)
- **Application (`application/`):**
  - `useDashboardSummary.ts` (composable yang membaca read-only getters dari Public API `accounts`, `transactions`, `budgets`, dan `goals` lalu menyusun view-model bersih untuk UI)
- **Presentation (`presentation/`):**
  - `DashboardView.vue`
  - `HeroBalanceCard.vue` (dumb component)
  - `CashflowOverviewCard.vue` (dumb component + `ExpenseCategoryChart.vue`)
  - `AccountsStripCard.vue` (dumb component)
  - `BudgetSnapshotCard.vue` (dumb component)
  - `GoalDailyGuidanceCard.vue` (dumb component)
  - `RecentTransactionsCard.vue` (dumb component)
- **Public API (`index.ts`):**
  - Mengekspor: `DashboardView` (untuk lazy route di `router/index.ts`).

### 2.2 Kontrak Lintas Modul (Cross-Module Contracts)
- **HANYA membaca Public API (`index.ts`) dari:**
  - `@/modules/accounts`: `useAccountStore` (`portfolioSummary`, `activeAccounts`).
  - `@/modules/transactions`: `useTransactionStore` (`monthlySummary`, `recentTransactions`, `categories`, `todayExpenseTotal`).
  - `@/modules/budgets`: `useBudgetStore` (`budgetOverview`).
  - `@/modules/goals`: `useGoalStore` (`primaryGoalWithSimulation`).
- **Dilarang keras:** `dashboard` tidak boleh menulis langsung ke Firestore atau memanggil repository modul lain. Semua aksi tambah transaksi tetap memicu `QuickAddTransactionDialog` global dari `@/modules/transactions`.

---

## 3. Domain Model & Kontrak Data

### 3.1 Pure View-Model Contracts
```ts
// src/modules/dashboard/domain/dashboard.types.ts
export interface TodaySpendingGuard {
  dailyExpenseCap: number       // dari goal.customDailyExpenseCap atau hasil simulator
  spentToday: number            // total pengeluaran (expense + adminFee) pada tanggal hari ini
  remainingToday: number        // bisa negatif jika sudah lewat batas hari ini
  isExceeded: boolean
  usagePercent: number
}

export interface CategoryChartSlice {
  categoryId: string
  name: string
  color: string
  amount: number
  percent: number
}
```

### 3.2 Skema Firestore
- **Tidak ada koleksi baru.** Dashboard otomatis reaktif mengikuti perubahan real-time store `accounts`, `transactions`, `budgets`, dan `goals` yang sudah disubscribe saat sesi aktif.

---

## 4. Aturan Bisnis & Edge Cases (Pure Domain Logic)

### 4.1 Rumus Inti (`dashboardAggregator.ts`)
- **`buildTopExpenseSlices(expenseByCategory, categories, maxSlices = 5)`:**
  - Ambil kategori dengan pengeluaran > 0, urutkan dari nominal terbesar ke terkecil.
  - Jika jumlah kategori > `maxSlices`, ambil 4 teratas dan gabungkan sisanya ke dalam satu slice `"Lainnya"` agar chart selalu rapi dan terbaca di layar mobile.
- **`calculateTodaySpendingStatus(spentToday, dailyExpenseCap)`:**
  - `remainingToday = dailyExpenseCap - spentToday`
  - `isExceeded = remainingToday < 0`
  - `usagePercent = dailyExpenseCap > 0 ? Math.min(100, Math.round((spentToday / dailyExpenseCap) * 100)) : 100`

### 4.2 Daftar Edge Cases Wajib Ditangani
| # | Skenario Edge Case | Perilaku yang Diharapkan |
|---|---|---|
| E1 | Pengguna baru selesai onboarding tanpa akun, transaksi, budget, maupun goal | Setiap kartu menampilkan **Empty State** yang ramah dengan tombol CTA langsung (*"+ Tambah Akun"*, *"+ Catat Transaksi"*, *"+ Atur Budget"*, *"+ Buat Goal"*) tanpa grafik rusak/blank error. |
| E2 | Total pengeluaran bulan ini Rp0 | `ExpenseCategoryChart` tidak merender canvas kosong `NaN`; menampilkan pesan *"Belum ada pengeluaran bulan ini"*. |
| E3 | Terdapat > 10 kategori pengeluaran di bulan ini | Chart otomatis mengelompokkan kategori peringkat 5+ menjadi `"Lainnya"` agar legenda tetap rapi di mobile. |
| E4 | Goal aktif belum menerapkan `customDailyExpenseCap` | `GoalDailyGuidanceCard` tetap bermanfaat dengan menampilkan `requiredDailySaving` (mis. *"Target nabung hari ini: Rp200.000"*) + tombol *"Simulasikan Strategi"* ke `/goals/:id`. |

---

## 5. Spesifikasi UI / UX (`shadcn-vue`)

- **Rute:** `/` (Halaman default setelah login)
- **Layout Responsif:**
  - **Mobile (1 kolom vertikal, prioritas informasi):**
    1. `HeroBalanceCard` (Safe-to-Spend paling atas)
    2. `GoalDailyGuidanceCard` (Panduan hari ini)
    3. `AccountsStripCard` (Horizontal scroll)
    4. `CashflowOverviewCard` + Chart
    5. `BudgetSnapshotCard` (Top 3)
    6. `RecentTransactionsCard` (5 terakhir)
  - **Desktop (12-column Bento Grid):**
    - Baris 1: `HeroBalanceCard` (7 col) + `GoalDailyGuidanceCard` (5 col)
    - Baris 2: `CashflowOverviewCard` (7 col) + `BudgetSnapshotCard` (5 col)
    - Baris 3: `AccountsStripCard` (5 col) + `RecentTransactionsCard` (7 col)
- **Komponen `shadcn-vue`:** `Card`, `Badge`, `Progress`, `Button`, `Skeleton`, `Separator`, `Alert`.
- **Toggle Privasi Saldo (Nice-to-have ringan di Hero Card):** Tombol ikon mata (`Eye` / `EyeOff`) lokal UI untuk menyembunyikan angka saldo menjadi `Rp••••••` saat membuka aplikasi di tempat umum.

---

## 6. Acceptance Criteria (Given / When / Then)

- **AC-1 (Hero Safe-to-Spend Akurat):**
  - **Given** pengguna memiliki BCA Rp5.000.000 (Earmark Mahar Rp2.000.000) dan GoPay Rp500.000 (Earmark Rp0).
  - **When** pengguna membuka `/`.
  - **Then** `HeroBalanceCard` menampilkan Total Saldo Rp5.500.000, Total Disisihkan Rp2.000.000, dan **Safe-to-Spend Rp3.500.000**.
- **AC-2 (Reaktivitas Langsung Setelah Catat Transaksi):**
  - **Given** pengguna berada di `/` dan menekan tombol `+ Catat`.
  - **When** pengguna mencatat pengeluaran Rp50.000 dari GoPay untuk kategori "Makan".
  - **Then** tanpa reload halaman, Safe-to-Spend turun menjadi Rp3.450.000, Pengeluaran Bulan Ini bertambah Rp50.000, Budget "Makan" ikut terupdate, dan transaksi muncul paling atas di `RecentTransactionsCard`.
- **AC-3 (Panduan Harian Goal):**
  - **Given** pengguna memiliki goal aktif dengan `customDailyExpenseCap = Rp100.000` dan pengeluaran hari ini Rp40.000.
  - **When** pengguna membuka `/`.
  - **Then** `GoalDailyGuidanceCard` menampilkan *"Terpakai Rp40.000 / Rp100.000 — Sisa batas hari ini Rp60.000"*.
- **AC-4 (Empty State Bersih):**
  - **Given** akun baru dengan 0 akun, 0 transaksi, 0 budget, dan 0 goal.
  - **When** pengguna membuka `/`.
  - **Then** tidak ada error console/NaN dan semua kartu menampilkan panduan aksi awal yang jelas.

---

## 7. Rencana Pengujian (Test Plan)

- **Unit Tests (`tests/unit/dashboard/dashboardAggregator.spec.ts`):**
  - `buildTopExpenseSlices`: 0 kategori, 3 kategori (tanpa grouping), 8 kategori (4 teratas + "Lainnya" dengan total persentase akurat).
  - `calculateTodaySpendingStatus`: belum terpakai, terpakai sebagian, pas batas, dan melampaui batas (`isExceeded: true`, `remainingToday < 0`).
- **Integration / Smoke Verification:**
  - Verifikasi `useDashboardSummary` menggabungkan state dari 4 store tanpa melakukan impor internal (hanya via Public API `@/modules/*`).

---

## 8. Implementation Checklist (Inside-Out)

- [ ] **Phase A — Domain & Unit Tests:** `dashboard.types.ts`, `dashboardAggregator.ts`, & unit tests lulus 100%.
- [ ] **Phase B — Application:** `useDashboardSummary.ts` (pure read-only composition dari Public API 4 modul).
- [ ] **Phase C — Presentation:** `DashboardView.vue` + 6 dumb cards + `ExpenseCategoryChart.vue` + privacy toggle + responsive Bento Grid.
- [ ] **Phase D — Verification:** Semua AC terpenuhi, build produksi & `vitest run` lulus 100%, audit *High Cohesion & Loose Coupling* selesai, status Spec -> `Done`.
