# SPEC-005: Smart Financial Goals & Cashflow Action Simulator

| Field | Nilai |
|---|---|
| **Spec ID** | `SPEC-005` |
| **Status** | `Draft` |
| **PRD Reference** | `PRD.md` — Bagian `F5` (Smart Financial Goals & Cashflow Action Simulator) |
| **Owner Module** | `src/modules/goals` |
| **Dependencies** | `SPEC-001`, `SPEC-002`, `SPEC-003` |
| **Last Updated** | `2026-12-08` |

---

## 1. Tujuan & Ruang Lingkup (Goal & Scope)

### 1.1 Tujuan (Goal)
Menyelesaikan **Masalah #2** — mengubah target keuangan abstrak (mis. *"perlu Rp10.000.000 di bulan A"*) menjadi **rencana aksi harian yang konkret dan terukur** berdasarkan arus kas aktual pengguna: berapa target tambahan pemasukan per hari, berapa batas maksimal pengeluaran per hari, serta simulator interaktif *What-If* untuk mencari kombinasi strategi paling realistis.

### 1.2 In-Scope
- CRUD Financial Goals:
  - Nama Goal (mis. *Target 10 Juta Bulan Agustus*), Target Nominal (`targetAmount`), Target Tanggal (`targetDate`), Status (`active | completed | paused`).
  - Sumber dana terkumpul (`currentSavedAmount`): dapat berasal dari **tautan langsung ke 1 atau lebih Dana Disisihkan (`linkedEarmarkIds`)** dari modul `accounts` + opsional `manualSavedAmount` (jika dana tersimpan di luar akun yang dicatat).
- **Smart Cashflow Baseline:**
  - Secara default membaca `CashflowBaseline` (`avgDailyIncome`, `avgDailyExpense`) dari modul `transactions` (rata-rata 30 hari terakhir).
  - Jika pengguna masih baru (`hasSufficientHistory === false`, histori < 14 hari), UI menyediakan **input cepat estimasi pemasukan & pengeluaran bulanan** (diubah otomatis ke rata-rata harian) agar simulasi langsung akurat sejak hari pertama.
- **Smart Action Plan Engine (`goalSimulator.ts` — Pure Domain):**
  - Menghitung: `remainingTarget`, `remainingDays`, `requiredDailySaving`, `requiredWeeklySaving`, `requiredMonthlySaving`, `currentDailyNet`, `dailyGap`.
  - Menentukan status kelayakan: `achieved` (sudah tercapai), `on_track`, `needs_adjustment`, `critical` (kebutuhan harian > pemasukan rata-rata harian), atau `overdue` (melewati deadline dan belum tercapai).
  - Menghasilkan **3 Strategi Aksi Konkret:**
    1. **Strategi 1 — Tambah Pemasukan:** Tambahan pemasukan/hari (`extraDailyIncomeNeeded = dailyGap`) & total target pemasukan/hari baru.
    2. **Strategi 2 — Tekan Pengeluaran:** Penghematan/hari (`dailyCutNeeded = dailyGap`) & batas maksimal pengeluaran/hari baru (`maxDailyExpenseAllowed = avgDailyExpense - dailyGap`). Menandai `feasible: false` bila `maxDailyExpenseAllowed <= 0` (artinya tidak mungkin hanya menekan pengeluaran tanpa tambah pemasukan).
    3. **Strategi 3 — Simulator Kombinasi (*What-If Slider*):** User menggeser slider `extraDailyIncome` (Rp/hari) dan `customDailyExpenseCap` (Rp/hari), lalu sistem menghitung real-time `projectedDailyNet`, `estimatedCompletionDate`, dan selisih hari terhadap target (`daysDeltaFromTarget`: lebih cepat X hari atau terlambat Y hari).
- **Terapkan Strategi ke Goal:** Pengguna bisa klik **"Terapkan sebagai Target Harian"** untuk menyimpan `customDailyExpenseCap` dan `customDailyIncomeTarget` ke dokumen Goal agar tampil sebagai pengingat harian di Dashboard (`SPEC-006`).

### 1.3 Non-Goals (Out-of-Scope)
- Perhitungan bunga majemuk investasi / inflasi (MVP menggunakan tabungan linear transparan agar mudah dipahami).
- Auto-debit / pemindahan dana otomatis ke rekening lain.
- Optimasi multi-goal serentak (di MVP setiap goal dianalisis mandiri; pengguna bisa melihat total kebutuhan harian semua goal aktif sebagai ringkasan).

---

## 2. Batas Arsitektur (High Cohesion & Loose Coupling)

### 2.1 Kepemilikan Modul & Struktur File (`src/modules/goals/`)
- **Domain (`domain/`):**
  - `goal.types.ts` (`FinancialGoal`, `GoalStatus`, `CreateGoalInput`, `UpdateGoalInput`, `GoalFeasibilityStatus`, `GoalSimulationInput`, `GoalSimulationResult`)
  - `goalCalculator.ts` (Pure logic: `calculateGoalSavedAmount(goal, earmarkAmountMap)`, `calculateGoalProgressPercent`)
  - `goalSimulator.ts` (Pure logic: `simulateGoalActionPlan(input)` — 100% framework-agnostic & deterministik)
  - `goal.repository.ts` (`IGoalRepository`)
- **Infrastructure (`infrastructure/`):**
  - `FirestoreGoalRepository.ts`
  - `goalMapper.ts`
- **Application (`application/`):**
  - `useGoalStore.ts` (CRUD goals, real-time sync, cleanup saat `auth:signed-out`, getter `activeGoalsWithProgress`, `primaryGoal`)
  - `useGoalSimulator.ts` (composable state slider *What-If* yang memanggil `simulateGoalActionPlan` secara reaktif)
- **Presentation (`presentation/`):**
  - `GoalsView.vue` (daftar semua goal + tombol `+ Buat Goal`)
  - `GoalDetailView.vue` (halaman detail + `ActionSimulatorPanel.vue`)
  - `GoalCard.vue` (dumb component kartu goal + progress bar + status kelayakan)
  - `ActionSimulatorPanel.vue` (3 kartu strategi + 2 slider interaktif + hasil estimasi tanggal + tombol Terapkan)
  - `GoalFormDialog.vue` (form create/edit goal + multi-select tautan Earmarks)
- **Public API (`index.ts`):**
  - Mengekspor: `useGoalStore`, `FinancialGoal`, `GoalSimulationResult`, `calculateGoalSavedAmount`, `simulateGoalActionPlan`.

### 2.2 Kontrak Lintas Modul (Cross-Module Contracts)
- **Mengonsumsi dari modul lain (HANYA via Public API):**
  - `@/modules/auth`: `useAuthStore` (`uid`).
  - `@/modules/accounts`: `useAccountStore` (membaca `earmarks` dan `earmarkAmountMap` secara read-only).
  - `@/modules/transactions`: `useTransactionStore` (membaca `cashflowBaseline` 30 hari terakhir secara read-only).
- **Diekspos untuk modul lain:**
  - Untuk `dashboard` (`SPEC-006`): `goalStore.primaryGoal` beserta hasil simulasinya (`requiredDailySaving`, `customDailyExpenseCap`, progress %).
- **Domain Events:**
  - Listen `'auth:signed-out'` → `unsubscribe()` & reset state.

---

## 3. Domain Model & Kontrak Data

### 3.1 TypeScript Entities & Simulation Contracts
```ts
// src/modules/goals/domain/goal.types.ts
export type GoalStatus = 'active' | 'completed' | 'paused'
export type GoalFeasibilityStatus = 'achieved' | 'on_track' | 'needs_adjustment' | 'critical' | 'overdue'

export interface FinancialGoal {
  id: string
  name: string
  targetAmount: number           // integer IDR > 0
  manualSavedAmount: number      // integer IDR >= 0
  linkedEarmarkIds: string[]     // IDs dari modul accounts (read-only reference)
  targetDate: Date
  customDailyExpenseCap?: number // hasil dari "Terapkan Strategi"
  customDailyIncomeTarget?: number
  status: GoalStatus
  createdAt: Date
  updatedAt: Date
}

export interface GoalSimulationInput {
  targetAmount: number
  currentSavedAmount: number
  targetDate: Date
  today: Date
  avgDailyIncome: number         // integer IDR >= 0
  avgDailyExpense: number        // integer IDR >= 0
  extraDailyIncome?: number      // slider What-If (>= 0)
  customDailyExpenseCap?: number // slider What-If (>= 0)
}

export interface GoalSimulationResult {
  remainingTarget: number
  remainingDays: number
  progressPercent: number
  requiredDailySaving: number
  requiredWeeklySaving: number
  requiredMonthlySaving: number
  currentDailyNet: number
  dailyGap: number               // Math.max(0, requiredDailySaving - currentDailyNet)
  feasibility: GoalFeasibilityStatus
  strategies: {
    increaseIncomeOnly: {
      extraDailyIncomeNeeded: number
      newDailyIncomeTarget: number
    }
    cutExpenseOnly: {
      feasible: boolean
      dailyCutNeeded: number
      maxDailyExpenseAllowed: number // bisa <= 0 jika tidak feasible
    }
    simulatedCombination: {
      projectedDailyIncome: number
      projectedDailyExpense: number
      projectedDailyNet: number
      isTargetMetOnTime: boolean
      estimatedDaysNeeded: number | null      // null jika projectedDailyNet <= 0
      estimatedCompletionDate: Date | null    // null jika projectedDailyNet <= 0
      daysDeltaFromTarget: number | null      // negatif = lebih cepat, positif = terlambat
    }
  }
}
```

### 3.2 Skema Firestore
- **Collection Path:** `users/{uid}/goals/{goalId}`
- Tidak memerlukan transaksi lintas koleksi karena `linkedEarmarkIds` adalah referensi *soft-link* read-only. Jika suatu earmark dihapus di modul `accounts`, `calculateGoalSavedAmount` mengabaikan ID yang tidak ditemukan secara aman (`earmarkAmountMap[id] ?? 0`).

---

## 4. Aturan Bisnis & Edge Cases (Pure Domain Logic)

### 4.1 Rumus Inti (`goalSimulator.ts`)
1. `remainingTarget = Math.max(0, targetAmount - currentSavedAmount)`
2. `remainingDays = diffCalendarDays(today, targetDate)`
3. Jika `remainingTarget === 0` → `feasibility = 'achieved'`, semua kebutuhan harian = `0`.
4. Jika `remainingDays <= 0` dan `remainingTarget > 0` → `feasibility = 'overdue'`, `requiredDailySaving = remainingTarget`.
5. Untuk kasus normal (`remainingDays > 0` & `remainingTarget > 0`):
   - `requiredDailySaving = Math.ceil(remainingTarget / remainingDays)` (pembulatan ke atas agar target pasti tercapai!)
   - `requiredWeeklySaving = Math.ceil(requiredDailySaving * 7)`
   - `requiredMonthlySaving = Math.ceil(requiredDailySaving * 30)`
   - `currentDailyNet = avgDailyIncome - avgDailyExpense`
   - `dailyGap = Math.max(0, requiredDailySaving - currentDailyNet)`
   - **Status Kelayakan:**
     - `dailyGap === 0` → `'on_track'`
     - `requiredDailySaving > avgDailyIncome` → `'critical'` (meski pengeluaran ditekan jadi Rp0, pemasukan sekarang belum cukup; **wajib** ada tambahan pemasukan atau perpanjang deadline)
     - Selain itu → `'needs_adjustment'`
   - **Strategi 1 (Tambah Pemasukan):**
     - `extraDailyIncomeNeeded = dailyGap`
     - `newDailyIncomeTarget = avgDailyIncome + dailyGap`
   - **Strategi 2 (Tekan Pengeluaran):**
     - `dailyCutNeeded = dailyGap`
     - `maxDailyExpenseAllowed = avgDailyExpense - dailyGap`
     - `feasible = maxDailyExpenseAllowed > 0` (harus menyisakan pengeluaran minimal > Rp0 agar manusiawi/realistis)
   - **Strategi 3 (Simulasi Kombinasi):**
     - `projectedDailyIncome = avgDailyIncome + (extraDailyIncome ?? 0)`
     - `projectedDailyExpense = customDailyExpenseCap ?? avgDailyExpense`
     - `projectedDailyNet = projectedDailyIncome - projectedDailyExpense`
     - Jika `projectedDailyNet <= 0`: `estimatedDaysNeeded = null`, `estimatedCompletionDate = null`, `isTargetMetOnTime = false`.
     - Jika `projectedDailyNet > 0`:
       - `estimatedDaysNeeded = Math.ceil(remainingTarget / projectedDailyNet)`
       - `estimatedCompletionDate = addDays(today, estimatedDaysNeeded)`
       - `daysDeltaFromTarget = estimatedDaysNeeded - remainingDays`
       - `isTargetMetOnTime = estimatedDaysNeeded <= remainingDays`

### 4.2 Daftar Edge Cases Wajib Ditangani
| # | Skenario Edge Case | Perilaku yang Diharapkan |
|---|---|---|
| E1 | Contoh langsung user: Target Rp10.000.000, sisa 50 hari, `currentSaved = 0`, `avgDailyIncome = Rp150.000`, `avgDailyExpense = Rp100.000` | `requiredDailySaving = Rp200.000/hari`, `currentDailyNet = Rp50.000/hari`, `dailyGap = Rp150.000/hari`. Strategi 1: tambah income Rp150.000/hari (total Rp300.000/hari). Strategi 2: `maxDailyExpenseAllowed = -Rp50.000` → `feasible: false` (UI otomatis menjelaskan bahwa menekan pengeluaran saja tidak cukup dan mengarahkan ke Slider Kombinasi). |
| E2 | Cashflow aktual user saat ini defisit (`avgDailyExpense > avgDailyIncome`, mis. net `-Rp20.000/hari`) | `dailyGap = requiredDailySaving - (-20.000) = requiredDailySaving + 20.000`. Strategi tetap akurat karena menutupi defisit dulu baru menabung. |
| E3 | User baru belum punya histori transaksi (`avgDailyIncome = 0`, `avgDailyExpense = 0`) | UI menampilkan banner *"Data cashflow 30 hari masih minim — masukkan estimasi pemasukan & pengeluaran bulananmu untuk simulasi akurat"* dengan input cepat. |
| E4 | Salah satu Earmark yang di-link telah dihapus user di halaman `/accounts` | `calculateGoalSavedAmount` tidak error/NaN; otomatis menghitung hanya ID yang masih ada + `manualSavedAmount`. |
| E5 | Target sudah tercapai (`currentSavedAmount >= targetAmount`) | `progressPercent = 100`, `feasibility = 'achieved'`, tombol **"Tandai Selesai"** muncul. |

---

## 5. Spesifikasi UI / UX (`shadcn-vue`)

- **Rute:** `/goals` (daftar goals) dan `/goals/:id` (detail + Smart Action Simulator).
- **Tampilan `ActionSimulatorPanel.vue`:**
  - **Ringkasan Kebutuhan:** 3 metrik berdampingan: **Per Hari** · **Per Minggu** · **Per Bulan**, dibandingkan dengan **Kemampuan Nabung Saat Ini/Hari** (berdasarkan cashflow aktual atau estimasi manual).
  - **2 Kartu Rekomendasi Otomatis:**
    - Kartu *"Opsi A: Tambah Pemasukan"* (menampilkan angka konkret +RpX/hari).
    - Kartu *"Opsi B: Tekan Pengeluaran"* (menampilkan batas maks RpY/hari, atau badge *"Perlu Kombinasi"* jika tidak realistis sendiri).
  - **Panel Interaktif *"Opsi C: Rancang Strategi Kombinasi"*:**
    - Slider 1: **Tambahan Pemasukan / Hari** (`Rp0` s/d `requiredDailySaving * 1.5`, step Rp10.000).
    - Slider 2: **Batas Pengeluaran Maksimal / Hari** (`Rp0` s/d `avgDailyExpense * 1.2`, step Rp5.000).
    - Live Result Banner: *"Dengan strategi ini, tabunganmu menjadi **RpZ/hari** — target tercapai pada **[Tanggal]** (lebih cepat/lambat N hari)"*.
    - Tombol utama: **"Terapkan sebagai Target Harian"**.
- **Komponen `shadcn-vue`:** `Card`, `Progress`, `Badge`, `Slider`, `Button`, `Dialog`, `Input`, `Checkbox` (untuk pilih linked earmarks), `Alert`, `Separator`.

---

## 6. Acceptance Criteria (Given / When / Then)

- **AC-1 (Kalkulasi Target & Gap Harian):**
  - **Given** target goal Rp10.000.000, dana terkumpul Rp2.000.000 (terkait Earmark), sisa waktu 40 hari, `avgDailyIncome = Rp250.000`, `avgDailyExpense = Rp150.000`.
  - **When** `simulateGoalActionPlan` dijalankan.
  - **Then** `remainingTarget = Rp8.000.000`, `requiredDailySaving = Rp200.000`, `currentDailyNet = Rp100.000`, `dailyGap = Rp100.000`, `feasibility = 'needs_adjustment'`, Strategi 1 menyarankan tambah income Rp100.000/hari, dan Strategi 2 menyarankan batas pengeluaran maks Rp50.000/hari (`feasible: true`).
- **AC-2 (Deteksi Strategi Tekan Pengeluaran Tidak Cukup):**
  - **Given** `requiredDailySaving = Rp200.000`, `avgDailyIncome = Rp150.000`, `avgDailyExpense = Rp100.000`.
  - **When** `simulateGoalActionPlan` dijalankan.
  - **Then** `feasibility = 'critical'` dan `strategies.cutExpenseOnly.feasible === false`.
- **AC-3 (Simulator Kombinasi Real-Time):**
  - **Given** skenario AC-2 di atas.
  - **When** user menggeser slider `extraDailyIncome = Rp100.000` dan `customDailyExpenseCap = Rp50.000`.
  - **Then** `projectedDailyNet` menjadi `Rp200.000/hari` (`(150k + 100k) - 50k`), `isTargetMetOnTime === true`, dan `daysDeltaFromTarget <= 0`.
- **AC-4 (Sinkronisasi Otomatis dengan Earmark):**
  - **Given** goal "Dana Menikah" menautkan earmark "Mahar" (Rp2.000.000).
  - **When** user menambah nominal earmark "Mahar" menjadi Rp3.000.000 di halaman `/accounts`.
  - **Then** dana terkumpul pada goal "Dana Menikah" otomatis berubah menjadi Rp3.000.000 dan target tabungan harian langsung berkurang tanpa edit manual.

---

## 7. Rencana Pengujian (Test Plan)

- **Unit Tests (`tests/unit/goals/`):**
  - `goalSimulator.spec.ts`: semua status (`achieved`, `on_track`, `needs_adjustment`, `critical`, `overdue`), cashflow surplus vs defisit, batas `cutExpenseOnly.feasible` (`> 0` vs `<= 0`), slider kombinasi (`projectedDailyNet <= 0` mengembalikan `null`, surplus lebih cepat, surplus terlambat).
  - `goalCalculator.spec.ts`: sinkronisasi `linkedEarmarkIds` + `manualSavedAmount` + earmark terhapus yang tidak ada di map.
- **Integration Tests (`tests/integration/goals/goalStore.spec.ts`):**
  - Menggunakan `InMemoryGoalRepository`: create/update/delete goal, apply target harian (`customDailyExpenseCap`), dan reset saat `auth:signed-out`.

---

## 8. Implementation Checklist (Inside-Out)

- [ ] **Phase A — Domain & Unit Tests:** Types, `goalCalculator.ts`, `goalSimulator.ts`, `IGoalRepository`, & unit tests lulus 100%.
- [ ] **Phase B — Infrastructure:** `FirestoreGoalRepository`, mapper, DI binding.
- [ ] **Phase C — Application:** `useGoalStore`, `useGoalSimulator`, & integration tests lulus.
- [ ] **Phase D — Presentation:** `GoalsView`, `GoalDetailView`, `GoalCard`, `ActionSimulatorPanel`, `GoalFormDialog`.
- [ ] **Phase E — Verification:** Semua AC terpenuhi, status Spec -> `Done`.
