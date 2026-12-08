# SPEC-001: Foundation, Auth, Onboarding & App Shell

| Field | Nilai |
|---|---|
| **Spec ID** | `SPEC-001` |
| **Status** | `Done` |
| **PRD Reference** | `PRD.md` — Bagian `F1` (Autentikasi & Onboarding Cepat) & Bagian `5`–`6` (Arsitektur & Layout) |
| **Owner Module** | `src/modules/auth` (+ pondasi `src/core` & `src/shared`) |
| **Dependencies** | `None` |
| **Last Updated** | `2026-12-08` |

---

## 1. Tujuan & Ruang Lingkup (Goal & Scope)

### 1.1 Tujuan (Goal)
Membangun pondasi teknis proyek **UangKu** (Vue 3 + TypeScript + Vite + Tailwind + `shadcn-vue` + Pinia + Vitest + Firebase) beserta sistem autentikasi aman, *onboarding* cepat bagi pengguna baru (seeding kategori default + setup akun pertama), dan kerangka navigasi responsif (*App Shell*) sesuai aturan *High Cohesion & Loose Coupling*.

### 1.2 In-Scope
- Inisialisasi proyek Vue 3 + TypeScript + Vite + Tailwind CSS + `shadcn-vue` + `lucide-vue-next` + Pinia + Vue Router + `vee-validate`/`zod` + Vitest.
- Pondasi `src/core/`: Firebase Client (`auth`, `db`), Composition Root (`di/repositories.ts`), standar `AppError` + `firebaseErrorMapper`, dan Typed `eventBus`.
- Pondasi `src/shared/`: Helper `currency.ts` (format & parse integer IDR), `date.ts` (`toMonthKey`, `getDaysInMonth`, `getRemainingDaysInMonth`, `diffDays`), komponen primitif `shadcn-vue` dasar (`Button`, `Input`, `Card`, `Label`, `Sonner/Toast`, `Skeleton`, `Avatar`, `DropdownMenu`), dan `AppShell` (Desktop Sidebar + Mobile Bottom Navigation + tombol `+ Catat`).
- Fitur Auth (`src/modules/auth`): Register Email/Password, Login Email/Password, Login Google, Logout, dan persistensi sesi otomatis.
- Auth Route Guard: Redirect pengguna belum login ke `/login`, pengguna sudah login yang mengakses `/login` ke `/`, dan pengguna yang belum selesai onboarding ke `/onboarding`.
- Onboarding 2 langkah:
  1. Otomatis membuat profil `users/{uid}` dan *seeding* kategori default pemasukan & pengeluaran secara *idempotent* (tidak dobel bila refresh).
  2. Form opsional/cepat membuat 1 akun awal (mis. "Dompet Tunai" atau "BCA") atau lewati untuk langsung ke Dashboard.
- Base `firebase/firestore.rules` (isolasi ketat per `request.auth.uid`).

### 1.3 Non-Goals (Out-of-Scope)
- Lupa password / reset password via email kustom (dapat ditambah di Phase 2).
- Manajemen profil lanjutan (ganti foto, ganti mata uang selain IDR, hapus akun).
- Fitur penuh CRUD akun, earmark, transaksi, budget, dan goals (dibahas di `SPEC-002` s/d `SPEC-006`).

---

## 2. Batas Arsitektur (High Cohesion & Loose Coupling)

### 2.1 Kepemilikan Modul & Struktur File
- **Core (`src/core/`):**
  - `firebase/client.ts` (membaca env `VITE_FIREBASE_*`, mengekspor instance `firebaseAuth` & `firestoreDb`)
  - `di/repositories.ts` (registrasi `authRepository` dan placeholder port lain)
  - `errors/AppError.ts`, `errors/firebaseErrorMapper.ts`
  - `events/eventBus.ts` (kontrak event termasuk `'auth:signed-out'` dan `'auth:signed-in'`)
- **Shared (`src/shared/`):**
  - `utils/currency.ts`, `utils/date.ts`
  - `components/ui/*` (primitif `shadcn-vue`, steril dari business logic)
  - `components/layout/AppShell.vue`, `DesktopSidebar.vue`, `MobileBottomNav.vue`
- **Module Auth (`src/modules/auth/`):**
  - `domain/`: `auth.types.ts`, `defaultCategories.ts` (pure data daftar kategori default), `auth.repository.ts` (`IAuthRepository`, `IOnboardingSeeder`)
  - `infrastructure/`: `FirebaseAuthRepository.ts`, `FirestoreOnboardingSeeder.ts`
  - `application/`: `useAuthStore.ts`
  - `presentation/`: `LoginView.vue`, `RegisterView.vue`, `OnboardingView.vue`, `AuthCardLayout.vue`
  - `index.ts`: Mengekspor `useAuthStore`, `UserProfile`, `DEFAULT_CATEGORIES` (read-only).

### 2.2 Kontrak Lintas Modul (Cross-Module Contracts)
- **Mengonsumsi dari modul lain:** Tidak ada (fondasi paling dasar).
- **Domain Events (`core/events/eventBus.ts`):**
  - Emit `'auth:signed-in'` dengan payload `{ uid: string }` saat login berhasil.
  - Emit `'auth:signed-out'` dengan payload `void` saat logout, sehingga semua store modul lain (`SPEC-002`..`SPEC-006`) otomatis memanggil `unsubscribe()` dan `$reset()` tanpa `auth` perlu mengimpor store mereka.

---

## 3. Domain Model & Kontrak Data

### 3.1 TypeScript Entities & Ports
```ts
// src/modules/auth/domain/auth.types.ts
export interface UserProfile {
  uid: string
  email: string
  displayName: string
  currency: 'IDR'
  onboardingCompleted: boolean
  createdAt: Date
}

export interface RegisterCredentials {
  displayName: string
  email: string
  password: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface DefaultCategorySeed {
  id: string            // deterministic ID agar idempotent, mis. "cat_exp_keluarga"
  name: string
  type: 'income' | 'expense'
  icon: string
  color: string
  isDefault: true
}

// src/modules/auth/domain/auth.repository.ts
export interface IAuthRepository {
  onAuthStateChanged(callback: (user: UserProfile | null) => void): () => void
  loginWithEmail(creds: LoginCredentials): Promise<UserProfile>
  registerWithEmail(creds: RegisterCredentials): Promise<UserProfile>
  loginWithGoogle(): Promise<UserProfile>
  logout(): Promise<void>
  markOnboardingCompleted(uid: string): Promise<void>
}

export type OnboardingAccountType = 'bank' | 'ewallet' | 'cash' | 'savings'

export interface InitialAccountInput {
  name: string
  type: OnboardingAccountType
  balance: number
  color?: string
  icon?: string
}

export interface IOnboardingSeeder {
  seedDefaultsIfNeeded(uid: string): Promise<void>
  createInitialAccount(uid: string, input: InitialAccountInput): Promise<void>
}
```

### 3.2 Skema Firestore & Security Rules
- **Dokumen Profil:** `users/{uid}`
  - Fields: `email`, `displayName`, `currency: "IDR"`, `onboardingCompleted: boolean`, `createdAt`, `updatedAt`.
- **Dokumen Kategori Default:** `users/{uid}/categories/{deterministicId}`
  - Pemasukan: `Gaji`, `Freelance`, `Bonus`, `Lainnya`.
  - Pengeluaran: `Keluarga`, `Makan & Minum`, `Transportasi`, `Tagihan`, `Belanja`, `Hiburan`, `Tabungan`, `Biaya Admin`, `Lainnya`.
- **Operasi Atomik:** `FirestoreOnboardingSeeder.seedDefaultsIfNeeded(uid)` menggunakan `writeBatch` dengan deterministic ID (`set(..., { merge: true })`) sehingga aman dipanggil ulang (*idempotent*).
- **Security Rules (`firebase/firestore.rules`):**
  ```text
  match /users/{userId}/{document=**} {
    allow read, write: if request.auth != null && request.auth.uid == userId;
  }
  ```

---

## 4. Aturan Bisnis & Edge Cases (Pure Domain Logic)

### 4.1 Pure Utilities Wajib (`src/shared/utils/`)
- `formatIDR(amount: number): string`: Memformat integer menjadi `"Rp1.500.000"` atau `"-Rp500.000"` (tanpa `,00`).
- `parseIDRInput(raw: string): number`: Membersihkan karakter non-digit dan mengembalikan integer `>= 0`.
- `toMonthKey(date: Date): string`: Mengembalikan `"YYYY-MM"` dalam zona waktu lokal pengguna.
- `getRemainingDaysInMonth(today: Date): number`: Mengembalikan sisa hari inklusif hari ini (minimal `1` di tanggal terakhir bulan).
- `diffCalendarDays(fromDate: Date, toDate: Date): number`: Selisih hari kalender (mengabaikan jam/menit/detik agar konsisten).

### 4.2 Daftar Edge Cases Wajib Ditangani
| # | Skenario Edge Case | Perilaku yang Diharapkan |
|---|---|---|
| E1 | User membuka URL privat (`/budgets`) sebelum Firebase selesai memulihkan sesi auth | Router guard menunggu `authStore.isInitialized === true` sebelum redirect agar tidak terjadi flicker ke `/login`. |
| E2 | User menutup popup Google Sign-In (`auth/popup-closed-by-user`) | `firebaseErrorMapper` mengembalikan `AppError('AUTH_CANCELLED')` yang tidak memunculkan error merah menakutkan (cukup toast info/diam). |
| E3 | User me-refresh halaman `/onboarding` di tengah jalan | Seeding kategori menggunakan deterministic ID (`merge: true`), sehingga kategori tidak terduplikasi. |
| E4 | User login di 2 tab berbeda lalu logout di tab 1 | Listener `onAuthStateChanged` memicu event `auth:signed-out` dan mengarahkan tab 2 ke `/login`. |
| E5 | Variabel env Firebase belum diisi saat dev | `core/firebase/client.ts` melempar error konfigurasi yang jelas dan mudah didiagnosis. |

---

## 5. Spesifikasi UI / UX (`shadcn-vue`)

- **Rute:**
  - `/login` (public)
  - `/register` (public)
  - `/onboarding` (auth required, belum selesai onboarding)
  - `/` (Dashboard placeholder di SPEC-001, di-wrap `AppShell`)
  - Rute menu di `AppShell`: `/` (Dashboard), `/transactions` (Transaksi), `/accounts` (Akun & Sisihan), `/budgets` (Budget), `/goals` (Goals).
- **Komponen `shadcn-vue`:** `Card`, `Button`, `Input`, `Label`, `Separator`, `Sonner`, `Avatar`, `DropdownMenu`, `Skeleton`.
- **State UI Wajib:**
  - *Initial Auth Loading:* Full-screen splash/skeleton singkat saat `isInitialized === false`.
  - *Form Submit Loading:* Button disabled + spinner saat proses login/register.
  - *Error State:* Pesan error ramah berbahasa Indonesia (mis. *"Email atau password salah."*).
  - *Responsive:* Desktop menggunakan Left Sidebar (`w-64`), Mobile (`< md`) menggunakan Fixed Bottom Navigation 5 tab + Header ringkas.

---

## 6. Acceptance Criteria (Given / When / Then)

- **AC-1 (Registrasi & Seeding Idempotent):**
  - **Given** pengunjung baru membuka `/register` dan mengisi nama, email valid, serta password >= 6 karakter.
  - **When** pengguna menekan tombol Daftar.
  - **Then** akun Firebase Auth terbentuk, dokumen `users/{uid}` dan 13 kategori default tersimpan di Firestore, dan pengguna diarahkan ke `/onboarding`.
- **AC-2 (Auth Guard):**
  - **Given** pengguna belum login.
  - **When** pengguna mengakses `/accounts` atau `/`.
  - **Then** router mengarahkan pengguna ke `/login`.
- **AC-3 (Logout Clean Cleanup):**
  - **Given** pengguna sedang login di aplikasi.
  - **When** pengguna menekan tombol Keluar (Logout).
  - **Then** sesi Firebase berakhir, event `auth:signed-out` dipancarkan melalui `eventBus`, `authStore` di-reset, dan pengguna diarahkan ke `/login`.
- **AC-4 (Utilitas IDR & Tanggal):**
  - **Given** fungsi `formatIDR`, `parseIDRInput`, `toMonthKey`, dan `getRemainingDaysInMonth`.
  - **When** diuji pada nilai normal, nol, negatif, dan akhir bulan kabisat/non-kabisat.
  - **Then** seluruh hasil akurat 100% tanpa floating-point drift.

---

## 7. Rencana Pengujian (Test Plan)

- **Unit Tests (`tests/unit/shared/` & `tests/unit/auth/`):**
  - `currency.spec.ts`: `formatIDR(0)`, `formatIDR(5000000)`, `formatIDR(-250000)`, `parseIDRInput("Rp 2.500.000")`.
  - `date.spec.ts`: `toMonthKey`, `getRemainingDaysInMonth` pada tanggal 1, tengah bulan, 28/29 Feb, dan 31 Des.
  - `eventBus.spec.ts`: subscribe, emit payload, unsubscribe.
  - `defaultCategories.spec.ts`: memastikan semua ID unik dan mencakup tipe `income` serta `expense`.
- **Integration Tests (`tests/integration/auth/`):**
  - `authStore.spec.ts` menggunakan `InMemoryAuthRepository`: uji login, register + seeding, logout memicu `auth:signed-out`.

---

## 8. Implementation Checklist (Inside-Out)

- [x] **Phase A — Project Setup, Shared Utils & Domain + Unit Tests:** Scaffold Vite+Vue+TS+Tailwind+shadcn-vue+Vitest, implement `core/`, `shared/utils`, `modules/auth/domain`, & semua unit test lulus.
- [x] **Phase B — Infrastructure:** Implement `FirebaseAuthRepository`, `FirestoreOnboardingSeeder`, `firebaseErrorMapper`, `core/di/repositories.ts`, & `firebase/firestore.rules`.
- [x] **Phase C — Application:** Implement `useAuthStore`, router guards, & integration tests.
- [x] **Phase D — Presentation:** Implement `LoginView`, `RegisterView`, `OnboardingView`, & `AppShell` responsif.
- [x] **Phase E — Verification:** Seluruh AC lulus, zero `firebase/*` import di luar `core`/`infrastructure`, status Spec -> `Done`.
