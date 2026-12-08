# Architecture & Engineering Rules — UangKu

**Versi:** 1.0  
**Tanggal:** 8 Desember 2026  
**Tech Stack:** Vue 3 (TypeScript) · Vite · Pinia · shadcn-vue (Tailwind CSS) · Firebase (Auth, Firestore, Hosting) · Vitest  
**Dokumen Terkait:** [PRD.md](./PRD.md) · [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)

---

## 1. Filosofi Arsitektur: High Cohesion & Loose Coupling

Arsitektur **UangKu** dibangun di atas pola **Feature-Modular Clean Architecture** (penggabungan *Vertical Slice / Feature Modules* dengan *Layered Dependency Inversion*). Seluruh keputusan desain dan aturan penulisan kode wajib tunduk pada dua prinsip utama:

### 1.1 High Cohesion (Kohesi Tinggi)
> *Hal-hal yang berubah karena alasan bisnis yang sama harus berada di satu tempat yang sama; setiap file, fungsi, dan modul hanya punya satu tanggung jawab yang jelas.*

- **Organisasi Berbasis Domain/Fitur:** Kode dikelompokkan berdasarkan fitur bisnis (`accounts`, `transactions`, `budgets`, `goals`, `auth`, `dashboard`), **bukan** menumpuk seluruh file aplikasi dalam folder generik besar (`components/`, `services/`, `utils/`).
- **Single Responsibility:**
  - Fungsi kalkulasi bisnis (*Safe-to-Spend*, *Goal Action Simulator*, *Budget Progress*) terisolasi dalam fungsi murni (*pure functions*).
  - Komponen UI hanya mengurus tampilan dan interaksi user.
  - Repository hanya mengurus pembacaan/penulisan data ke penyimpanan.

### 1.2 Loose Coupling (Keterikatan Longgar)
> *Perubahan pada satu modul atau teknologi eksternal (Firebase, library UI) tidak boleh merusak modul lain.*

- **Isolasi Vendor (Firebase Abstraction):** Komponen Vue, Pinia store, dan logika bisnis **dilarang** bergantung langsung pada SDK `firebase/*`. Akses data dilakukan lewat **Interface (Port)** di layer Domain dan diimplementasikan oleh **Adapter** di layer Infrastructure.
- **Public Module Boundary (`index.ts`):** Antar modul fitur hanya boleh berkomunikasi melalui kontrak publik yang diekspor di `index.ts` masing-masing modul—tidak boleh mengimpor file internal modul lain.
- **Domain Murni (*Framework-Agnostic*):** Layer `domain/` tidak boleh mengenal `vue`, `pinia`, `shadcn`, maupun `firebase`. Jika suatu hari backend berpindah dari Firestore ke REST API/Supabase, seluruh logika bisnis dan UI tetap utuh.

---

## 2. Diagram Arsitektur Berlapis

Setiap modul fitur mengikuti 4 lapisan dengan **arah ketergantungan satu arah menuju Domain (Dependency Inversion)**:

```mermaid
flowchart TD
    UI["Presentation Layer\n(Vue Views, Feature Components, shadcn-vue)"]
    APP["Application Layer\n(Pinia Stores, Composables, Use-Cases)"]
    DOM["Domain Layer (PURE TypeScript)\n(Entities, Rules, Calculators, Repository Interfaces)"]
    INFRA["Infrastructure Layer\n(Firestore Repositories, Firebase Auth, Mappers)"]

    UI --> APP
    UI --> DOM
    APP --> DOM
    INFRA -. implements .-> DOM
    APP -. uses via DI/Registry .-> INFRA
```

### Penjelasan Tanggung Jawab Tiap Layer

| Layer | Isi & Tanggung Jawab | Boleh Mengimpor | Dilarang Mengimpor |
|---|---|---|---|
| **Domain (`domain/`)** | Entities/Types, Pure Calculators (`safeToSpend`, `goalSimulator`, `budgetStatus`), Validator bisnis, Repository Interfaces (Ports). | Hanya TypeScript murni & `shared/domain` (tipe dasar). | `vue`, `pinia`, `firebase/*`, `presentation/`, `infrastructure/`. |
| **Application (`application/`)** | Use-Cases (orkestrasi alur kerja), Pinia Stores (state reaktif & caching), Feature Composables. | `domain/`, `core/di` (untuk dapatkan repository port), `core/events`, Public API modul lain (`@/modules/X`). | `firebase/*` langsung, komponen `.vue` di `presentation/`. |
| **Infrastructure (`infrastructure/`)** | Implementasi konkret Repository menggunakan Firestore/Auth, Data Mappers (Firestore Doc <-> Domain Entity), Atomic Transaction Runner. | `domain/` (untuk implement interface), `core/firebase`, `firebase/*`. | `vue`, `pinia`, `presentation/`, `application/`. |
| **Presentation (`presentation/`)** | Halaman (`views/`), komponen spesifik fitur (`components/`), validasi bentuk form (Zod). Wajib mengikuti pendekatan **Mobile-First** (base style untuk `360px–390px`, progressive enhancement ke `sm:`/`md:`/`lg:`). | `application/` (store/composables), `domain/types`, `shared/components/ui` (shadcn-vue), `shared/utils`. | `firebase/*`, `infrastructure/` langsung. |

---

## 3. Struktur Direktori Proyek

Seluruh dokumen perencanaan diletakkan terpisah di dalam `docs/` agar root proyek tetap bersih untuk konfigurasi dan kode sumber.

```text
uangku/
├── docs/
│   ├── PRD.md                        # Product Requirements Document (MVP)
│   ├── ARCHITECTURE.md               # Dokumen Arsitektur, Aturan Engineering & SDD
│   ├── DESIGN_SYSTEM.md              # Style, Palet Warna, Tipografi & Aturan UI (Flat Minimalist Green)
│   └── specs/                        # Spec-Driven Development (pecahan fitur dari PRD)
│       ├── README.md                 # Spec Registry & pemetaan PRD -> Specs
│       ├── SPEC_TEMPLATE.md          # Template baku untuk setiap Feature Spec
│       └── SPEC-XXX-<fitur>.md       # Spesifikasi detail per fitur sebelum coding
├── firebase/
│   ├── firestore.rules               # Security Rules ketat berbasis request.auth.uid
│   └── firestore.indexes.json        # Composite indexes untuk query bulanan
├── src/
│   ├── main.ts                       # Bootstrap Vue, Pinia, Router, & DI container
│   ├── App.vue                       # Root shell
│   ├── router/
│   │   ├── index.ts                  # Route definitions & lazy loading per modul
│   │   └── guards.ts                 # Auth guard & onboarding guard
│   │
│   ├── core/                         # Pondasi lintas aplikasi (tanpa logika bisnis)
│   │   ├── firebase/
│   │   │   └── client.ts             # Inisialisasi Firebase App, Auth, Firestore
│   │   ├── di/
│   │   │   └── repositories.ts       # Composition Root: binding Interface -> Firestore Adapter
│   │   ├── errors/
│   │   │   ├── AppError.ts           # Standar error aplikasi + error codes
│   │   │   └── firebaseErrorMapper.ts# Konversi FirebaseError -> AppError berbahasa Indonesia
│   │   └── events/
│   │       └── eventBus.ts           # Typed Domain Event Bus ringan (untuk loose coupling)
│   │
│   ├── shared/                       # Aset bersama yang benar-benar generik (reusable)
│   │   ├── components/
│   │   │   ├── ui/                   # Komponen primitif dari shadcn-vue (JANGAN isi logic bisnis)
│   │   │   └── layout/               # AppShell, DesktopSidebar, MobileBottomNav, QuickAddFab
│   │   ├── composables/              # useToast, useMediaQuery, useMonthSelector
│   │   └── utils/
│   │       ├── currency.ts           # Formatter & parser IDR (Rp1.500.000)
│   │       └── date.ts               # Helper monthKey ("YYYY-MM"), sisa hari di bulan, diffDays
│   │
│   └── modules/                      # Vertical Slice Feature Modules (High Cohesion)
│       ├── auth/
│       │   ├── domain/               # UserProfile, IAuthRepository
│       │   ├── infrastructure/       # FirebaseAuthRepository, DefaultSeeder
│       │   ├── application/          # useAuthStore
│       │   ├── presentation/         # LoginView.vue, RegisterView.vue, OnboardingView.vue
│       │   └── index.ts              # Public API modul auth
│       │
│       ├── accounts/                 # Menangani Akun (Bank/E-Wallet/Cash) & Dana Disisihkan (Earmarks)
│       │   ├── domain/
│       │   │   ├── account.types.ts
│       │   │   ├── earmark.types.ts
│       │   │   ├── safeToSpend.ts    # Pure logic: Safe-to-Spend & Guardrail check
│       │   │   └── account.repository.ts
│       │   ├── infrastructure/       # FirestoreAccountRepository, FirestoreEarmarkRepository
│       │   ├── application/          # useAccountStore, useEarmarkActions
│       │   ├── presentation/         # AccountsView.vue, AccountCard.vue, EarmarkDialog.vue
│       │   └── index.ts
│       │
│       ├── transactions/             # Cashflow (Income, Expense, Transfer) & Kategori
│       │   ├── domain/
│       │   │   ├── transaction.types.ts
│       │   │   ├── category.types.ts
│       │   │   ├── cashflowMetrics.ts# Pure logic: avgDailyIncome, avgDailyExpense, netCashflow
│       │   │   └── transaction.repository.ts
│       │   ├── infrastructure/       # FirestoreTransactionRepository (dengan runTransaction)
│       │   ├── application/          # useTransactionStore, recordTransactionUseCase
│       │   ├── presentation/         # TransactionsView.vue, QuickAddTransactionDialog.vue, GuardrailAlert.vue
│       │   └── index.ts
│       │
│       ├── budgets/                  # Budgeting Bulanan per Kategori
│       │   ├── domain/
│       │   │   ├── budget.types.ts
│       │   │   ├── budgetCalculator.ts # Pure logic: progress %, status warna, sisa harian
│       │   │   └── budget.repository.ts
│       │   ├── infrastructure/       # FirestoreBudgetRepository
│       │   ├── application/          # useBudgetStore
│       │   ├── presentation/         # BudgetsView.vue, BudgetProgressCard.vue, BudgetFormDialog.vue
│       │   └── index.ts
│       │
│       ├── goals/                    # Smart Financial Goals & Action Simulator
│       │   ├── domain/
│       │   │   ├── goal.types.ts
│       │   │   ├── goalSimulator.ts  # Pure logic: 3 strategi (tambah income, tekan expense, slider what-if)
│       │   │   └── goal.repository.ts
│       │   ├── infrastructure/       # FirestoreGoalRepository
│       │   ├── application/          # useGoalStore, useGoalSimulator
│       │   ├── presentation/         # GoalsView.vue, GoalDetailView.vue, ActionSimulatorPanel.vue
│       │   └── index.ts
│       │
│       └── dashboard/                # Agregasi tampilan eksekutif (hanya membaca Public API modul lain)
│           ├── application/          # useDashboardSummary (menggabungkan read-only state)
│           ├── presentation/         # DashboardView.vue, HeroBalanceCard.vue, CashflowChart.vue
│           └── index.ts
│
└── tests/
    ├── unit/                         # Unit test seluruh pure functions di modules/*/domain/
    └── integration/                  # Test use-cases dengan In-Memory Repository Mock
```

---

## 4. Aturan Ketat (Architectural Rules)

Aturan berikut bersifat **wajib** dan menjadi standar saat pengembangan maupun *code review*:

### Rule #1 — Boundary Modul (Anti Deep-Import)
- **BOLEH:** `import { calculateSafeToSpend, useAccountStore } from '@/modules/accounts'`
- **DILARANG:** `import { FirestoreAccountRepository } from '@/modules/accounts/infrastructure/FirestoreAccountRepository'`
- Setiap modul wajib mendefinisikan `index.ts` yang hanya mengekspor apa yang memang dimaksudkan untuk dipakai modul lain.

### Rule #2 — Isolasi Firebase di Layer Infrastructure
- Pernyataan `import ... from 'firebase/firestore'` atau `'firebase/auth'` **hanya diizinkan** di dalam:
  - `src/core/firebase/*`
  - `src/core/errors/firebaseErrorMapper.ts`
  - `src/modules/*/infrastructure/*`
- Komponen `.vue` dan Pinia store **dilarang keras** mengakses `db`, `collection()`, `doc()`, atau `Timestamp` Firestore secara langsung. Di dalam Domain & UI, semua tanggal menggunakan objek standar JS `Date` atau ISO string (`string`), dan dikonversi di `infrastructure/` melalui Mapper.

### Rule #3 — Composition Root & Dependency Injection
- Instansiasi repository konkret (Firestore) **hanya** dilakukan di satu tempat: `src/core/di/repositories.ts`.
- Use-Case dan Store mengambil repository melalui kontrak interface (`IAccountRepository`, `ITransactionRepository`, dll.), bukan membuat `new Firestore...Repository()` di dalam store.
- Manfaat: Saat unit testing use-case, kita cukup menyuntikkan `InMemoryRepository` tanpa menyentuh jaringan atau Firebase.

### Rule #4 — Pure Domain Logic (Tanpa Side-Effect)
Seluruh aturan perhitungan finansial harus berupa *pure function* (input deterministik → output deterministik, tanpa membaca store/tanggal sistem secara tersembunyi):
- **Salah:** `function getRemainingDays(targetDate: Date)` yang memanggil `new Date()` di dalamnya.
- **Benar:** `function getRemainingDays(targetDate: Date, today: Date): number` — parameter `today` di-inject sehingga mudah dites untuk tanggal apa pun!

### Rule #5 — Smart vs Dumb Components (UI Hygiene)
- **Komponen Primitif (`src/shared/components/ui/*`):** Murni komponen `shadcn-vue`. Dilarang menambahkan import store atau domain logic di sini.
- **Presentational / Dumb Components (mis. `AccountCard.vue`, `BudgetProgressCard.vue`):** Hanya menerima data lewat `defineProps` dan mengirim aksi lewat `defineEmits`. Tidak memanggil store atau repository.
- **Container / Smart Views (mis. `AccountsView.vue`, `DashboardView.vue`):** Menghubungkan store/composables dengan komponen presentational dan menangani loading/error state.

### Rule #6 — Konsistensi Data Atomik untuk Operasi Finansial
Setiap operasi yang mengubah lebih dari 1 dokumen (contoh: tambah/edit/hapus transaksi yang mempengaruhi saldo akun, transfer antar 2 akun, atau tambah/kurangi earmark yang mempengaruhi `account.earmarkedTotal`) **wajib** dieksekusi di dalam Firestore `runTransaction()` pada layer Infrastructure. Dilarang melakukan 2 operasi `updateDoc` terpisah dari store.

### Rule #7 — Manajemen Listener & Kebocoran State
- Setiap real-time subscription (`onSnapshot`) yang dibungkus di repository wajib mengembalikan fungsi `unsubscribe: () => void`.
- Saat user **Logout**, `auth` memancarkan event `auth:signed-out` melalui `eventBus` sehingga semua module store secara independen memanggil `unsubscribe()` dan me-reset state mereka (`$reset()`). Dengan cara ini, modul `auth` tidak perlu tahu daftar semua store yang ada di aplikasi (*loose coupling*).

---

## 5. Orkestrasi Lintas Domain (Cross-Module Patterns)

Tiga fitur inti UangKu melibatkan interaksi lintas modul. Berikut cara menjaga tetap *loosely coupled*:

### 5.1 Pengeluaran + Safe-to-Spend Guardrail (`transactions` ↔ `accounts`)
1. Pengguna mengisi nominal & memilih akun di `QuickAddTransactionDialog.vue`.
2. Sebelum menyimpan, `recordTransactionUseCase` membaca snapshot akun saat ini melalui kontrak publik modul `accounts` dan memanggil pure function `evaluateSpendGuardrail(account, amount)` dari `@/modules/accounts`:
   - Mengembalikan `{ allowed: boolean, safeToSpend: number, breachAmount: number, affectedEarmarks: EarmarkSummary[] }`.
3. Jika `breachAmount > 0` dan pengguna belum mengonfirmasi:
   - UI menampilkan `GuardrailAlert` (`shadcn-vue AlertDialog`) berisi nominal yang melampaui batas dan nama dana sisihan (mis. *Mahar*).
4. Jika pengguna menekan **"Tetap Lanjutkan"**, use-case memanggil `transactionRepository.createAtomic(...)` dengan flag `breachedEarmark: true`, yang secara atomik menyimpan transaksi dan memperbarui `account.balance` dalam satu `runTransaction`.

### 5.2 Dana Disisihkan Terhubung ke Goal (`goals` ↔ `accounts`)
- `Goal` hanya menyimpan array `linkedEarmarkIds: string[]`.
- Modul `goals` **tidak** mengubah data earmark secara langsung. Untuk menghitung total dana terkumpul (`currentSaved`), modul `goals` membaca map `{ earmarkId -> amount }` yang diekspos secara *read-only* oleh Public API modul `accounts`, lalu menghitungnya lewat pure function `calculateGoalSavedAmount(goal, earmarkAmountMap)`.

### 5.3 Smart Financial Goals Simulator (`goals` ↔ `transactions`)
- Modul `transactions` mengekspor pure selector/DTO `CashflowBaseline` (`avgDailyIncome`, `avgDailyExpense`, `sampleDays`).
- Modul `goals` memiliki pure engine `simulateGoalActionPlan(input: GoalSimulationInput): GoalSimulationResult` yang **tidak peduli** dari mana `avgDailyIncome` dan `avgDailyExpense` berasal:
  - Bisa berasal dari histori transaksi 30 hari terakhir (dari `transactions`).
  - Bisa berasal dari input manual user (untuk pengguna baru yang belum punya histori 14 hari).
  - Bisa berasal dari slider *What-If* (`extraDailyIncome`, `targetDailyExpenseCap`) secara real-time tanpa menyentuh database.

```ts
// Contoh kontrak pure function di src/modules/goals/domain/goalSimulator.ts
export interface GoalSimulationInput {
  targetAmount: number
  currentSavedAmount: number
  targetDate: Date
  today: Date
  avgDailyIncome: number
  avgDailyExpense: number
  // Opsional: override dari slider What-If
  extraDailyIncome?: number
  customDailyExpenseCap?: number
}

export interface GoalSimulationResult {
  remainingTarget: number
  remainingDays: number
  requiredDailySaving: number
  requiredWeeklySaving: number
  requiredMonthlySaving: number
  currentDailyNet: number
  dailyGap: number
  status: 'on_track' | 'needs_adjustment' | 'critical'
  strategies: {
    increaseIncomeOnly: { extraDailyIncomeNeeded: number; newDailyIncomeTarget: number }
    cutExpenseOnly: { feasible: boolean; dailyCutNeeded: number; maxDailyExpenseAllowed: number }
    simulatedCombination: {
      projectedDailyNet: number
      estimatedCompletionDate: Date | null
      daysDeltaFromTarget: number | null // negatif = lebih cepat, positif = terlambat
    }
  }
}
```

---

## 6. Strategi Keamanan, Error Handling & Validasi

### 6.1 Validasi 3 Lapis (*Defense in Depth*)
1. **UI Form Layer:** `vee-validate` + `zod` schema untuk feedback instan ke pengguna (nominal > 0, field wajib terisi, akun tujuan transfer ≠ akun asal).
2. **Domain / Use-Case Layer:** Validasi invariants bisnis sebelum dikirim ke repository (mis. mencegah `amount <= 0` atau `earmarkAmount < 0`).
3. **Database Layer (`firebase/firestore.rules`):**
   - Wajib terautentikasi & hanya boleh mengakses path `/users/{userId}/**` jika `request.auth.uid == userId`.
   - Validasi tipe data & batas nominal dasar di rules agar tidak bisa dimanipulasi dari client.

### 6.2 Standar Error Handling
- Semua error yang dilempar dari `infrastructure/` wajib dibungkus ke dalam `AppError(code, userMessage, cause)` menggunakan `firebaseErrorMapper.ts`.
- UI menampilkan `error.userMessage` via `shadcn-vue` Toast (`vue-sonner`) atau inline alert—tidak pernah menampilkan raw Firebase error string ke pengguna.

---

## 7. Strategi Pengujian (Testing Strategy)

Karena arsitektur menerapkan *Pure Domain* dan *Repository Ports*, pengujian menjadi sangat cepat dan tidak bergantung penuh pada internet/emulator:

| Jenis Tes | Tool | Cakupan Wajib (MVP) |
|---|---|---|
| **Unit Test (Domain)** | Vitest | **Wajib 100% coverage** pada: `safeToSpend.ts`, `cashflowMetrics.ts`, `budgetCalculator.ts`, `goalSimulator.ts`, dan `currency.ts` / `date.ts`. |
| **Use-Case Test** | Vitest + In-Memory Repo | Alur tambah/edit/hapus transaksi + koreksi saldo, guardrail breach, transfer dengan biaya admin, copy budget bulan lalu. |
| **Manual / E2E Smoke Check** | Browser / Dev Server | Auth flow, responsivitas mobile & desktop, keamanan isolasi 2 akun berbeda di Firestore. |

---

## 8. Spec-Driven Development (SDD) Workflow & Rules

Pengembangan **UangKu** wajib mengikuti disiplin **Spec-Driven Development (SDD)**. Setiap fitur besar di [PRD.md](./PRD.md) harus dipecah menjadi dokumen **Feature Spec** atomik di folder `docs/specs/` sebelum baris kode produksi pertama ditulis.

### 8.1 Siklus Hidup Pengembangan (SDD Lifecycle)

```mermaid
flowchart LR
    PRD["1. PRD\n(Apa & Mengapa)"] --> SPEC["2. Feature Spec\n(Kontrak, Edge Cases, AC)"]
    SPEC --> REVIEW{"3. Review &\nApprove Spec"}
    REVIEW -- Revisi --> SPEC
    REVIEW -- Approved --> CODE["4. Implementasi Inside-Out\n(Domain -> Infra -> App -> UI)"]
    CODE --> VERIFY["5. Verifikasi AC &\nAutomated Tests"]
    VERIFY --> DONE["6. Spec Status: Done"]
```

### 8.2 Aturan Wajib SDD
1. **No Spec, No Code (Spec-First):** Dilarang menulis kode fitur baru sebelum `docs/specs/SPEC-XXX-<nama>.md` tersedia dan berstatus `Approved`.
2. **Satu Spec = Satu Vertical Slice Terukur:** Setiap Spec harus fokus pada satu kapabilitas bisnis yang jelas, mencantumkan **Owner Module**, dan mematuhi batasan *High Cohesion & Loose Coupling* (tidak membocorkan detail internal antar modul).
3. **Traceability Penuh:** Setiap Spec wajib mencantumkan referensi fitur di `PRD.md` (mis. `PRD: F2`), kontrak data TypeScript/Firestore, daftar *edge cases* eksplisit, dan **Acceptance Criteria** dalam format `Given / When / Then`.
4. **Implementasi Inside-Out (Domain & Test First):** Saat mengeksekusi Spec yang sudah `Approved`, urutan pengerjaan wajib:
   1. `domain/` (types, pure rules, repository interface) + **Unit Test Vitest** dari *Acceptance Criteria* & *Edge Cases* di Spec.
   2. `infrastructure/` (Firestore repository adapter, mapper, & update `firestore.rules` jika diperlukan).
   3. `application/` (use-cases, Pinia store, & test use-case dengan In-Memory Repo).
   4. `presentation/` (Vue views, komponen `shadcn-vue`, & validasi form Zod).
   5. Ekspor kontrak publik melalui `modules/<nama>/index.ts`.
5. **Anti Spec Drift (Spec sebagai Single Source of Truth):** Jika di tengah implementasi muncul perubahan kebutuhan, aturan bisnis baru, atau *edge case* tak terduga, **perbarui dokumen Spec terlebih dahulu** sebelum mengubah kode.
6. **Status Lifecycle Terkendali:** Setiap Spec pada `docs/specs/README.md` hanya boleh memiliki salah satu status berikut:
   - `Planned` — Terdaftar di Spec Index, dokumen detail belum ditulis.
   - `Draft` — Dokumen Spec sudah ditulis, menunggu review & persetujuan.
   - `Approved` — Siap diimplementasikan.
   - `In Progress` — Sedang dalam pengerjaan kode & pengujian.
   - `Done` — Seluruh *Acceptance Criteria* terverifikasi dan semua test lulus.

### 8.3 Daftar Dokumen SDD
- **Spec Registry & Pemetaan PRD:** [docs/specs/README.md](./specs/README.md)
- **Template Baku Feature Spec:** [docs/specs/SPEC_TEMPLATE.md](./specs/SPEC_TEMPLATE.md)

---

## 9. Konvensi Penamaan & Checklist Code Review

### 9.1 Konvensi Penamaan
- **Spec Files:** `SPEC-001-kebab-case-name.md` di dalam `docs/specs/`.
- **Vue Components:** `PascalCase.vue` (contoh: `QuickAddTransactionDialog.vue`, `HeroBalanceCard.vue`).
- **Stores (Pinia Setup Style):** `use<Module>Store.ts` (contoh: `useAccountStore.ts`, `useGoalStore.ts`).
- **Composables:** `use<Feature>.ts` (contoh: `useGoalSimulator.ts`, `useMonthSelector.ts`).
- **Domain Pure Files & Types:** `camelCase.ts` / `<entity>.types.ts`.
- **Repository Interfaces & Adapters:** `I<Entity>Repository` (di `domain/`) dan `Firestore<Entity>Repository` (di `infrastructure/`).
- **Nilai Uang:** Selalu disimpan sebagai **integer** Rupiah (`number`, tanpa desimal mengambang) untuk menghindari *floating-point drift*.

### 9.2 Checklist Sebelum Menyelesaikan Setiap Spec/Fitur
- [ ] Dokumen Spec (`docs/specs/SPEC-XXX-*.md`) berstatus `Approved` sebelum coding dan diperbarui jika ada perubahan di tengah jalan.
- [ ] Seluruh *Acceptance Criteria* (`Given/When/Then`) pada Spec sudah terpenuhi dan terverifikasi.
- [ ] Tidak ada import `firebase/*` di luar `core/firebase`, `core/errors`, dan `modules/*/infrastructure`.
- [ ] Tidak ada deep-import ke folder internal modul lain (semua lewat `@/modules/<nama>`).
- [ ] Seluruh rumus finansial berada di `domain/` sebagai *pure function* dan memiliki unit test Vitest.
- [ ] Operasi yang menyentuh lebih dari satu dokumen Firestore sudah memakai `runTransaction()`.
- [ ] Komponen UI di `shared/components/ui/` bebas dari business logic.
- [ ] Kepatuhan penuh terhadap [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) (minimalis, hijau botanical flat, tanpa gradient, tanpa neon gelap, wajib `tabular-nums`, dan **Mobile-First Approach** terverifikasi di `360px–375px` tanpa horizontal overflow).
- [ ] Listener real-time dibersihkan saat user logout.
- [ ] Status Spec di `docs/specs/README.md` telah diperbarui menjadi `Done`.
