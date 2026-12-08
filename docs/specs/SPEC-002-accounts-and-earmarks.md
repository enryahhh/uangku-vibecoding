# SPEC-002: Multi-Account & Dana Disisihkan (Earmarks & Safe-to-Spend)

| Field | Nilai |
|---|---|
| **Spec ID** | `SPEC-002` |
| **Status** | `Draft` |
| **PRD Reference** | `PRD.md` — Bagian `F2` (Manajemen Akun Multi-Platform & Dana Disisihkan) |
| **Owner Module** | `src/modules/accounts` |
| **Dependencies** | `SPEC-001` |
| **Last Updated** | `2026-12-08` |

---

## 1. Tujuan & Ruang Lingkup (Goal & Scope)

### 1.1 Tujuan (Goal)
Menyelesaikan **Masalah #1** (tersebarnya uang di banyak bank/e-wallet/tunai) dan **Masalah #4** (bingung batas pemakaian saldo ketika sebagian uang di rekening harus disisihkan untuk keperluan mendatang seperti *Mahar*). Pengguna dapat mengelola banyak akun, membuat pos **Dana Disisihkan (*Earmarks / Virtual Pockets*)** di dalam masing-masing akun, dan selalu melihat angka **Saldo Aman Dipakai (*Safe-to-Spend*)** secara akurat.

### 1.2 In-Scope
- CRUD Akun/Dompet: Tambah, Edit (nama, tipe, warna/ikon, penyesuaian saldo awal jika belum ada transaksi atau adjustment), Arsipkan/Aktifkan kembali akun.
- Tipe akun: `bank` (BCA, Mandiri, BRI, dll.), `ewallet` (GoPay, OVO, Dana, ShopeePay), `cash` (Tunai), `savings` (Rekening Tabungan).
- CRUD Dana Disisihkan (*Earmarks / Virtual Pockets*) yang terikat pada suatu `accountId`:
  - Contoh: Akun `Tabungan BCA` (Saldo Rp5.000.000) → Earmark `Mahar` (Rp2.000.000) → `Safe-to-Spend` = Rp3.000.000.
  - Aksi cepat pada Earmark: **Tambah Sisihan**, **Cairkan / Kurangi Sisihan**, **Hapus Sisihan** (mengembalikan nominal ke `Safe-to-Spend` akun tanpa mengubah saldo bank aktual).
- Pure Domain Calculator:
  - `calculateSafeToSpend(balance, earmarkedTotal)`
  - `evaluateSpendGuardrail(account, earmarks, expenseAmount)` — diekspor melalui Public API untuk digunakan oleh `SPEC-003` (Transactions).
  - `calculateTotalPortfolioSummary(accounts)` — total Net Worth, total Earmarked, total Safe-to-Spend.
- Real-time sync akun & earmarks via Firestore listener dengan cleanup otomatis saat `auth:signed-out`.

### 1.3 Non-Goals (Out-of-Scope)
- Mencatat pemasukan/pengeluaran/transfer yang mengubah saldo akun (dikerjakan di `SPEC-003`).
- Membuat atau mengedit Financial Goals (dikerjakan di `SPEC-005`, namun `earmark` menyediakan data read-only untuk di-link).

---

## 2. Batas Arsitektur (High Cohesion & Loose Coupling)

### 2.1 Kepemilikan Modul & Struktur File (`src/modules/accounts/`)
- **Domain (`domain/`):**
  - `account.types.ts` (`Account`, `AccountType`, `CreateAccountInput`, `UpdateAccountInput`, `PortfolioSummary`)
  - `earmark.types.ts` (`Earmark`, `CreateEarmarkInput`, `AdjustEarmarkInput`)
  - `safeToSpend.ts` (Pure rules: `calculateSafeToSpend`, `evaluateSpendGuardrail`, `calculateAccountDeficit`, `calculateTotalPortfolioSummary`)
  - `account.repository.ts` (`IAccountRepository`, `IEarmarkRepository`)
- **Infrastructure (`infrastructure/`):**
  - `FirestoreAccountRepository.ts`
  - `FirestoreEarmarkRepository.ts` (menggunakan `runTransaction` untuk selalu menyinkronkan `accounts.earmarkedTotal`)
  - `accountMapper.ts`
- **Application (`application/`):**
  - `useAccountStore.ts` (Pinia setup store: state `accounts`, `earmarks`, getters `activeAccounts`, `portfolioSummary`, `earmarkAmountMap`, actions CRUD, auto-reset saat `auth:signed-out`)
- **Presentation (`presentation/`):**
  - `AccountsView.vue` (ringkasan total + tab/filter tipe akun + grid kartu akun)
  - `AccountCard.vue` (dumb component menampilkan Saldo Total, Dana Disisihkan, Safe-to-Spend, warning deficit jika ada, & daftar earmark di dalamnya)
  - `AccountFormDialog.vue` (tambah/edit akun)
  - `EarmarkFormDialog.vue` (tambah/edit/cairkan dana disisihkan)
- **Public API (`index.ts`):**
  - Mengekspor: `useAccountStore`, `Account`, `AccountType`, `Earmark`, `PortfolioSummary`, `SpendGuardrailResult`, `calculateSafeToSpend`, `evaluateSpendGuardrail`.

### 2.2 Kontrak Lintas Modul (Cross-Module Contracts)
- **Mengonsumsi dari modul lain:**
  - `@/modules/auth`: `useAuthStore` (hanya membaca `uid` aktif).
- **Diekspos untuk modul lain (Read-Only Contracts):**
  - Untuk `transactions` (`SPEC-003`): `evaluateSpendGuardrail` dan `accountStore.getAccountById(id)`.
  - Untuk `goals` (`SPEC-005`): `accountStore.earmarks` & `accountStore.earmarkAmountMap` (read-only).
  - Untuk `dashboard` (`SPEC-006`): `accountStore.portfolioSummary` & `accountStore.activeAccounts`.
- **Domain Events:**
  - Listen `'auth:signed-out'` → panggil `unsubscribeAll()` & reset state.

---

## 3. Domain Model & Kontrak Data

### 3.1 TypeScript Entities & Guardrail Contract
```ts
// src/modules/accounts/domain/account.types.ts
export type AccountType = 'bank' | 'ewallet' | 'cash' | 'savings'

export interface Account {
  id: string
  name: string
  type: AccountType
  balance: number          // integer IDR (saldo aktual)
  earmarkedTotal: number   // integer IDR (denormalisasi total earmark aktif di akun ini)
  color: string
  icon: string
  isArchived: boolean
  createdAt: Date
  updatedAt: Date
}

export interface PortfolioSummary {
  totalBalance: number
  totalEarmarked: number
  totalSafeToSpend: number // bisa negatif jika ada akun yang sedang defisit terhadap earmark
  hasDeficitAccount: boolean
}

// src/modules/accounts/domain/earmark.types.ts
export interface Earmark {
  id: string
  accountId: string
  name: string             // mis. "Mahar", "Dana Darurat"
  amount: number           // integer IDR >= 0
  targetAmount?: number    // opsional, integer IDR > 0
  notes?: string
  createdAt: Date
  updatedAt: Date
}

// src/modules/accounts/domain/safeToSpend.ts
export interface SpendGuardrailResult {
  safeToSpendBefore: number
  safeToSpendAfter: number
  isBreachingEarmark: boolean
  breachAmount: number     // 0 jika aman; > 0 jika memakan dana disisihkan
  isInsufficientBalance: boolean // true jika expenseAmount > account.balance
  affectedEarmarks: Array<{ id: string; name: string; amount: number }>
}
```

### 3.2 Skema Firestore & Operasi Atomik
- **Collection Paths:**
  - `users/{uid}/accounts/{accountId}`
  - `users/{uid}/earmarks/{earmarkId}`
- **Operasi Atomik (`runTransaction`) di `FirestoreEarmarkRepository`:**
  1. **Create Earmark:** Baca `accounts/{accountId}`, validasi `amount > 0`, validasi `account.earmarkedTotal + amount <= account.balance` (tidak bisa menyisihkan melebihi saldo yang ada), lalu tulis dokumen earmark baru + increment `account.earmarkedTotal`.
  2. **Update / Adjust Earmark (`newAmount`):** Hitung `delta = newAmount - oldAmount`. Jika `delta > 0`, pastikan `account.earmarkedTotal + delta <= account.balance`. Update `earmark.amount` dan `account.earmarkedTotal` secara atomik.
  3. **Delete Earmark:** Hapus dokumen earmark dan kurangi `account.earmarkedTotal` sebesar `oldAmount` (clamp minimal `0`) secara atomik.

---

## 4. Aturan Bisnis & Edge Cases (Pure Domain Logic)

### 4.1 Rumus Inti (`safeToSpend.ts`)
- `safeToSpend = account.balance - account.earmarkedTotal`
- `evaluateSpendGuardrail(account, accountEarmarks, expenseAmount)`:
  - `safeToSpendBefore = account.balance - account.earmarkedTotal`
  - `safeToSpendAfter = safeToSpendBefore - expenseAmount`
  - `isInsufficientBalance = expenseAmount > account.balance`
  - `isBreachingEarmark = account.earmarkedTotal > 0 && safeToSpendAfter < 0`
  - `breachAmount = isBreachingEarmark ? Math.abs(Math.min(0, safeToSpendAfter)) - Math.max(0, -safeToSpendBefore) : 0`
    *(Catatan: jika sebelumnya akun sudah dalam kondisi defisit, `breachAmount` tambahan dihitung sebesar `expenseAmount` agar peringatan tetap jujur menampilkan tambahan dana sisihan yang terpakai).*

### 4.2 Daftar Edge Cases Wajib Ditangani
| # | Skenario Edge Case | Perilaku yang Diharapkan |
|---|---|---|
| E1 | User mencoba menyisihkan Rp6.000.000 pada akun bersaldo Rp5.000.000 | Ditolak dengan pesan ramah: *"Nominal sisihan melebihi Saldo Aman Dipakai (Rp5.000.000)."* |
| E2 | Akun bersaldo Rp5.000.000 dengan earmark Mahar Rp2.000.000, lalu suatu saat saldo turun jadi Rp1.500.000 (karena user override guardrail di transaksi) | `safeToSpend` menjadi `-Rp500.000`. Kartu akun menampilkan **Badge Merah: "Dana Sisihan Terpakai Rp500.000"** agar user sadar harus mengembalikannya. |
| E3 | User mencoba mengarsipkan akun yang masih memiliki Earmark aktif (`earmarkedTotal > 0`) | Ditolak dengan instruksi untuk mencairkan/menghapus dana disisihkan di akun tersebut terlebih dahulu. |
| E4 | Akun yang diarsipkan (`isArchived: true`) | Tidak ikut dihitung dalam `activeAccounts`, namun saldo historisnya tetap aman bila suatu saat diaktifkan kembali. |
| E5 | Input nominal earmark `0` atau negatif saat membuat baru | Ditolak oleh Zod & Domain validator. Untuk menghabiskan earmark, gunakan aksi "Cairkan Semua / Hapus". |

---

## 5. Spesifikasi UI / UX (`shadcn-vue`)

- **Rute:** `/accounts`
- **Layout Utama:**
  - **Summary Banner (3 metrik):** Total Saldo Semua Akun · Total Dana Disisihkan · **Total Saldo Aman Dipakai (Safe-to-Spend)** (di-highlight paling menonjol).
  - **Filter Tabs:** `Semua`, `Bank`, `E-Wallet`, `Tunai`, `Tabungan`.
  - **Grid Kartu Akun (`AccountCard.vue`):**
    - Nama akun, ikon tipe, Saldo Aktual.
    - Bar visual pembagian saldo: porsi *Disisihkan* vs porsi *Safe-to-Spend*.
    - Sub-list **Dana Disisihkan** di dalam kartu (mis. `Mahar — Rp2.000.000`) dengan tombol cepat `+ Sisihkan` dan aksi edit/cairkan.
    - Jika `safeToSpend < 0`, tampilkan Alert kuning/merah kecil di kartu: *"RpX dari dana disisihkan sedang terpakai"*.
- **Komponen `shadcn-vue`:** `Card`, `Badge`, `Button`, `Dialog`, `Tabs`, `Progress`, `Input`, `Select`, `Alert`, `DropdownMenu`.
- **State UI Wajib:** Loading skeletons (3 kartu), Empty State (*"Belum ada akun tercatat — tambahkan rekening bank atau e-wallet pertamamu"* + tombol `+ Tambah Akun`), Error Toast.

---

## 6. Acceptance Criteria (Given / When / Then)

- **AC-1 (Tambah Akun Multi-Platform):**
  - **Given** pengguna berada di `/accounts`.
  - **When** pengguna menambah akun "Tabungan BCA" (tipe `bank`) dengan saldo awal Rp5.000.000.
  - **Then** akun tampil di daftar dengan Saldo Aktual Rp5.000.000, Dana Disisihkan Rp0, dan Safe-to-Spend Rp5.000.000.
- **AC-2 (Sisihkan Dana / Earmark):**
  - **Given** akun "Tabungan BCA" memiliki saldo Rp5.000.000 dan earmark Rp0.
  - **When** pengguna membuat Dana Disisihkan "Mahar" sebesar Rp2.000.000 di akun tersebut.
  - **Then** `accounts.earmarkedTotal` menjadi Rp2.000.000 secara atomik, dan Safe-to-Spend langsung berubah menjadi **Rp3.000.000**.
- **AC-3 (Cegah Over-Earmarking):**
  - **Given** akun "Tabungan BCA" memiliki saldo Rp5.000.000 dan Safe-to-Spend Rp3.000.000.
  - **When** pengguna mencoba menambah earmark baru sebesar Rp3.500.000.
  - **Then** sistem menolak dengan pesan error bahwa nominal melebihi Safe-to-Spend tersisa.
- **AC-4 (Evaluasi Guardrail Akurat):**
  - **Given** akun bersaldo Rp5.000.000 dengan earmark "Mahar" Rp2.000.000 (`safeToSpend = 3.000.000`).
  - **When** `evaluateSpendGuardrail` dipanggil dengan pengeluaran Rp3.500.000.
  - **Then** hasil mengembalikan `isBreachingEarmark: true`, `breachAmount: 500000`, `isInsufficientBalance: false`, dan `affectedEarmarks` memuat "Mahar".
- **AC-5 (Cairkan / Hapus Earmark):**
  - **Given** earmark "Mahar" Rp2.000.000 berada di "Tabungan BCA" (saldo Rp5.000.000).
  - **When** pengguna menghapus/mencairkan penuh earmark "Mahar".
  - **Then** saldo aktual tetap Rp5.000.000, `earmarkedTotal` menjadi Rp0, dan Safe-to-Spend kembali menjadi Rp5.000.000.

---

## 7. Rencana Pengujian (Test Plan)

- **Unit Tests (`tests/unit/accounts/safeToSpend.spec.ts`):**
  - Kalkulasi `Safe-to-Spend` normal, tanpa earmark, earmark = saldo, dan kondisi defisit (`balance < earmarkedTotal`).
  - Semua cabang `evaluateSpendGuardrail`: aman (< Safe-to-Spend), pas batas (= Safe-to-Spend), menembus earmark (> Safe-to-Spend tapi <= balance), melebihi saldo total (> balance), dan tambahan pengeluaran saat sudah defisit.
  - `calculateTotalPortfolioSummary` dengan campuran akun aktif dan arsip.
- **Integration Tests (`tests/integration/accounts/accountStore.spec.ts`):**
  - Menggunakan `InMemoryAccountRepository` & `InMemoryEarmarkRepository`: create account, create/adjust/delete earmark menyinkronkan `earmarkedTotal`, reject over-earmarking, reject archive jika masih ada earmark, dan reset state saat `auth:signed-out`.

---

## 8. Implementation Checklist (Inside-Out)

- [ ] **Phase A — Domain & Unit Tests:** Types, `safeToSpend.ts`, repository ports, & unit tests lulus 100%.
- [ ] **Phase B — Infrastructure:** `FirestoreAccountRepository`, `FirestoreEarmarkRepository` (`runTransaction`), mapper, DI registration, & update `firestore.rules`.
- [ ] **Phase C — Application:** `useAccountStore` + eventBus cleanup + integration tests lulus.
- [ ] **Phase D — Presentation:** `AccountsView`, `AccountCard`, `AccountFormDialog`, `EarmarkFormDialog` + validasi Zod.
- [ ] **Phase E — Verification:** Semua AC terpenuhi, kepatuhan `ARCHITECTURE.md` terverifikasi, status Spec -> `Done`.
