# SPEC-004: Monthly Category Budgeting & Copy Budget

| Field | Nilai |
|---|---|
| **Spec ID** | `SPEC-004` |
| **Status** | `Draft` |
| **PRD Reference** | `PRD.md` — Bagian `F4` (Budgeting Bulanan) |
| **Owner Module** | `src/modules/budgets` |
| **Dependencies** | `SPEC-001`, `SPEC-003` |
| **Last Updated** | `2026-12-08` |

---

## 1. Tujuan & Ruang Lingkup (Goal & Scope)

### 1.1 Tujuan (Goal)
Menyelesaikan **Masalah #3** (tidak memiliki pos anggaran bulanan seperti *Keluarga*, *Tabungan*, *Makan*, dll.). Pengguna dapat mengalokasikan batas pengeluaran/tabungan bulanan per kategori, menyalin rencana budget bulan lalu dalam 1 klik, serta memantau realisasi secara real-time lengkap dengan indikator warna dan **sisa budget per hari**.

### 1.2 In-Scope
- Pemilih periode bulan (`YYYY-MM`, default bulan berjalan, bisa melihat bulan lalu atau menyiapkan bulan depan).
- CRUD alokasi budget per kategori pengeluaran untuk bulan terpilih (`limitAmount` integer IDR > 0).
- Fitur **1-Klik "Salin Budget Bulan Lalu"**: menyalin semua alokasi kategori dari `prevMonthKey` ke `currentMonthKey` (hanya menyalin kategori yang belum ada di bulan target, atau opsi timpa jika bulan target masih kosong).
- Kalkulasi real-time progres setiap pos budget terhadap realisasi transaksi pengeluaran bulan tersebut (`expenseByCategory` dari `@/modules/transactions`):
  - `spentAmount`, `remainingAmount`, `usagePercent`
  - **Status Visual:**
    - `safe` (`< 80%` — Hijau)
    - `warning` (`80% – 99.9%` — Kuning/Amber)
    - `overbudget` (`>= 100%` — Merah)
  - **Batas Harian Tersisa (`dailyRemainingAllowance`):** `Math.max(0, Math.floor(remainingAmount / remainingDaysInMonth))` (khusus bulan berjalan; untuk bulan lalu = `0`, untuk bulan depan = `Math.floor(limitAmount / totalDaysInMonth)`).
- Ringkasan total budget bulan ini: Total Dialokasikan vs Total Realisasi (untuk kategori yang di-budget) vs Total Sisa Budget, serta peringatan terpisah jika ada pengeluaran bulan ini pada kategori yang **belum diberi budget** (*Unbudgeted Spending*).

### 1.3 Non-Goals (Out-of-Scope)
- Rollover otomatis sisa budget ke bulan berikutnya.
- Budget mingguan atau tahunan (MVP fokus bulanan).
- Notifikasi push otomatis saat mendekati 80%.

---

## 2. Batas Arsitektur (High Cohesion & Loose Coupling)

### 2.1 Kepemilikan Modul & Struktur File (`src/modules/budgets/`)
- **Domain (`domain/`):**
  - `budget.types.ts` (`BudgetItem`, `UpsertBudgetInput`, `BudgetProgressItem`, `MonthlyBudgetOverview`, `BudgetStatus`)
  - `budgetCalculator.ts` (Pure logic: `calculateBudgetProgress`, `calculateMonthlyBudgetOverview`, `getPreviousMonthKey`)
  - `budget.repository.ts` (`IBudgetRepository`)
- **Infrastructure (`infrastructure/`):**
  - `FirestoreBudgetRepository.ts` (ID deterministik `${monthKey}_${categoryId}` agar tidak pernah duplikat 1 kategori di bulan yang sama, serta `copyMonthBudgets` memakai `writeBatch`)
  - `budgetMapper.ts`
- **Application (`application/`):**
  - `useBudgetStore.ts` (state budget untuk `activeMonthKey`, actions upsert/delete/copyFromPreviousMonth, computed `budgetOverview` yang menggabungkan budget + read-only `expenseByCategory` dari modul `transactions`, cleanup saat `auth:signed-out`)
- **Presentation (`presentation/`):**
  - `BudgetsView.vue`
  - `BudgetSummaryCard.vue` (dumb component ringkasan total bulan terpilih)
  - `BudgetProgressCard.vue` (dumb component kartu per pos kategori: progress bar warna, terpakai/limit, sisa harian)
  - `BudgetFormDialog.vue` (tambah/edit limit kategori)
- **Public API (`index.ts`):**
  - Mengekspor: `useBudgetStore`, `BudgetItem`, `BudgetProgressItem`, `MonthlyBudgetOverview`, `calculateMonthlyBudgetOverview`.

### 2.2 Kontrak Lintas Modul (Cross-Module Contracts)
- **Mengonsumsi dari modul lain (HANYA via Public API):**
  - `@/modules/auth`: `useAuthStore` (`uid`).
  - `@/modules/transactions`: `useTransactionStore` (membaca daftar kategori pengeluaran & `expenseByCategory` bulan aktif secara read-only).
- **Diekspos untuk modul lain:**
  - Untuk `dashboard` (`SPEC-006`): `budgetStore.budgetOverview` & top 3–5 pos budget dengan persentase tertinggi.
- **Domain Events:**
  - Listen `'auth:signed-out'` → `unsubscribe()` & reset state.

---

## 3. Domain Model & Kontrak Data

### 3.1 TypeScript Entities & Overview DTOs
```ts
// src/modules/budgets/domain/budget.types.ts
export type BudgetStatus = 'safe' | 'warning' | 'overbudget'

export interface BudgetItem {
  id: string               // deterministic: `${monthKey}_${categoryId}`
  monthKey: string         // "YYYY-MM"
  categoryId: string
  limitAmount: number      // integer IDR > 0
  createdAt: Date
  updatedAt: Date
}

export interface BudgetProgressItem {
  budget: BudgetItem
  categoryName: string
  categoryColor: string
  categoryIcon: string
  spentAmount: number
  remainingAmount: number  // bisa negatif jika overbudget
  usagePercent: number     // mis. 85.5 (bisa > 100)
  status: BudgetStatus
  dailyRemainingAllowance: number // >= 0
}

export interface MonthlyBudgetOverview {
  monthKey: string
  totalAllocated: number
  totalSpentBudgeted: number
  totalRemaining: number
  overallUsagePercent: number
  overallStatus: BudgetStatus
  unbudgetedSpent: number  // pengeluaran bulan ini pada kategori tanpa budget
  items: BudgetProgressItem[] // terurut dari usagePercent tertinggi ke terendah
}
```

### 3.2 Skema Firestore & Operasi Atomik
- **Collection Path:** `users/{uid}/budgets/{monthKey}_{categoryId}`
- **Keuntungan Deterministic ID:** Mencegah duplikasi alokasi untuk kategori yang sama di bulan yang sama pada level database; upsert cukup menggunakan `setDoc(..., { merge: true })`.
- **Copy Budget Bulan Lalu:** Membaca semua dokumen dengan `where('monthKey', '==', prevMonthKey)` dan menulisnya ke `targetMonthKey` menggunakan `writeBatch` (lewati kategori yang sudah memiliki budget di `targetMonthKey` agar tidak menimpa perubahan manual user).

---

## 4. Aturan Bisnis & Edge Cases (Pure Domain Logic)

### 4.1 Rumus Inti (`budgetCalculator.ts`)
- `usagePercent = limitAmount > 0 ? Math.round((spentAmount / limitAmount) * 1000) / 10 : 0` (1 angka desimal, mis. `79.9`, `80.0`, `112.5`).
- `status`:
  - `usagePercent >= 100` → `'overbudget'`
  - `usagePercent >= 80` → `'warning'`
  - `< 80` → `'safe'`
- `dailyRemainingAllowance(remainingAmount, monthKey, today)`:
  - Jika `remainingAmount <= 0` → `0`.
  - Jika `monthKey === toMonthKey(today)` → `Math.floor(remainingAmount / getRemainingDaysInMonth(today))`.
  - Jika `monthKey > toMonthKey(today)` (bulan mendatang) → `Math.floor(remainingAmount / getDaysInMonth(monthKey))`.
  - Jika `monthKey < toMonthKey(today)` (bulan lampau) → `0`.
- `items` diurutkan menurun berdasarkan `usagePercent` sehingga kategori yang paling kritis/hampir habis selalu tampil paling atas.

### 4.2 Daftar Edge Cases Wajib Ditangani
| # | Skenario Edge Case | Perilaku yang Diharapkan |
|---|---|---|
| E1 | Bulan lalu tidak memiliki budget apa pun saat user klik "Salin Budget Bulan Lalu" | Tombol menampilkan toast informasi: *"Tidak ada data budget di bulan sebelumnya untuk disalin."* |
| E2 | Pengeluaran melebihi 100% (mis. Rp2.400.000 dari limit Rp2.000.000) | Bar visual penuh (`100%`), label menampilkan `120%`, warna merah, `remainingAmount = -400000` (ditampilkan *"Melebihi Rp400.000"*), dan `dailyRemainingAllowance = 0`. |
| E3 | Ada transaksi pada kategori "Hiburan" Rp300.000 tapi kategori "Hiburan" belum di-budget | `unbudgetedSpent` mencatat Rp300.000 dan UI menampilkan banner kecil (*"Ada pengeluaran Rp300.000 di luar pos budget"*) dengan tombol cepat untuk menambahkan budget kategori tersebut. |
| E4 | Tanggal hari ini adalah hari terakhir di bulan (mis. 31 Desember) | `getRemainingDaysInMonth(today)` = `1`, sehingga tidak terjadi pembagian dengan nol (`Infinity`/`NaN`). |
| E5 | Pergantian tahun saat menyalin bulan lalu (`2027-01` → `prevMonthKey = 2026-12`) | `getPreviousMonthKey("2027-01")` mengembalikan `"2026-12"` secara akurat. |

---

## 5. Spesifikasi UI / UX (`shadcn-vue`)

- **Rute:** `/budgets`
- **Header & Kontrol:** Selector Bulan (`< Desember 2026 >`), tombol sekunder `Salin Bulan Lalu`, dan tombol utama `+ Atur Budget`.
- **Bagian Utama:**
  - `BudgetSummaryCard`: Total Dialokasikan, Total Terpakai, Total Sisa, Progress Bar keseluruhan, + info `Unbudgeted Spending` bila > 0.
  - Grid/List `BudgetProgressCard`: Ikon & nama kategori, badge status (`Aman` / `Waspada` / `Overbudget`), nominal `RpX / RpY`, progress bar berwarna, dan teks *"Batas harian tersisa: RpZ/hari"*.
- **Komponen `shadcn-vue`:** `Card`, `Progress`, `Badge`, `Button`, `Dialog`, `Select`, `Input`, `Alert`, `Skeleton`.
- **State UI Wajib:** Loading skeletons, Empty State (*"Belum ada budget untuk bulan ini"* dengan 2 tombol: `+ Buat Budget` dan `Salin dari Bulan Lalu`), Error Toast.

---

## 6. Acceptance Criteria (Given / When / Then)

- **AC-1 (Buat Budget & Tracking Real-Time):**
  - **Given** kategori "Keluarga" belum memiliki budget di bulan berjalan dan sudah ada pengeluaran "Keluarga" sebesar Rp1.000.000.
  - **When** pengguna menetapkan budget "Keluarga" sebesar Rp2.000.000.
  - **Then** kartu budget "Keluarga" langsung menampilkan `Rp1.000.000 / Rp2.000.000 (50%)`, status `Aman` (hijau), dan sisa harian yang dihitung dari sisa Rp1.000.000 dibagi sisa hari bulan ini.
- **AC-2 (Transisi Indikator Warna):**
  - **Given** budget "Makan" Rp1.000.000.
  - **When** total pengeluaran "Makan" mencapai Rp800.000 lalu naik menjadi Rp1.050.000.
  - **Then** status berpindah dari `warning` (80%, kuning) menjadi `overbudget` (105%, merah) dengan sisa harian Rp0.
- **AC-3 (Salin Budget Bulan Lalu):**
  - **Given** bulan `2026-11` memiliki 3 pos budget (Keluarga, Makan, Tabungan) dan bulan `2026-12` masih kosong.
  - **When** pengguna membuka bulan `2026-12` dan klik "Salin Budget Bulan Lalu".
  - **Then** ke-3 pos budget tersalin ke `2026-12` dengan nominal limit yang sama tanpa menimpa data bulan `2026-11`.
- **AC-4 (Deteksi Unbudgeted Spending):**
  - **Given** terdapat pengeluaran Rp250.000 pada kategori "Hiburan" yang belum di-budget.
  - **When** pengguna membuka `/budgets`.
  - **Then** `unbudgetedSpent` menampilkan Rp250.000 secara jelas di ringkasan.

---

## 7. Rencana Pengujian (Test Plan)

- **Unit Tests (`tests/unit/budgets/budgetCalculator.spec.ts`):**
  - Status batas persis `79.9%` (`safe`), `80.0%` (`warning`), `99.9%` (`warning`), `100.0%` (`overbudget`).
  - `dailyRemainingAllowance` pada bulan berjalan (tengah bulan & hari terakhir), bulan lampau, bulan mendatang, dan kondisi overbudget.
  - `getPreviousMonthKey` pada bulan biasa dan lintas tahun (`2027-01` → `2026-12`).
  - Pengurutan descending berdasarkan `usagePercent` dan kalkulasi `unbudgetedSpent`.
- **Integration Tests (`tests/integration/budgets/budgetStore.spec.ts`):**
  - Menggunakan `InMemoryBudgetRepository`: upsert budget, cegah duplikat kategori di bulan sama, copy dari bulan lalu (tidak menimpa kategori yang sudah dibuat manual), delete budget, dan reset saat `auth:signed-out`.

---

## 8. Implementation Checklist (Inside-Out)

- [ ] **Phase A — Domain & Unit Tests:** Types, `budgetCalculator.ts`, `IBudgetRepository`, & unit tests lulus 100%.
- [ ] **Phase B — Infrastructure:** `FirestoreBudgetRepository` (deterministic ID + `writeBatch` copy), mapper, DI binding.
- [ ] **Phase C — Application:** `useBudgetStore` + integrasi read-only `useTransactionStore` + integration tests lulus.
- [ ] **Phase D — Presentation:** `BudgetsView`, `BudgetSummaryCard`, `BudgetProgressCard`, `BudgetFormDialog`.
- [ ] **Phase E — Verification:** Semua AC terpenuhi, status Spec -> `Done`.
