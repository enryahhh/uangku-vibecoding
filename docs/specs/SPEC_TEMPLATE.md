# SPEC-XXX: [Nama Fitur Singkat]

| Field | Nilai |
|---|---|
| **Spec ID** | `SPEC-XXX` |
| **Status** | `Draft` *(Planned / Draft / Approved / In Progress / Done)* |
| **PRD Reference** | `PRD.md` — Bagian `FX` |
| **Owner Module** | `src/modules/<nama-modul>` |
| **Dependencies** | `SPEC-YYY` *(atau `None`)* |
| **Last Updated** | `YYYY-MM-DD` |

---

## 1. Tujuan & Ruang Lingkup (Goal & Scope)

### 1.1 Tujuan (Goal)
Jelaskan secara ringkas masalah pengguna apa yang diselesaikan oleh spec ini dan hasil akhirnya.

### 1.2 In-Scope
- Poin kapabilitas yang wajib dibangun di spec ini.

### 1.3 Non-Goals (Out-of-Scope)
- Hal-hal yang **sengaja tidak dikerjakan** di spec ini agar tidak terjadi *scope creep*.

---

## 2. Batas Arsitektur (High Cohesion & Loose Coupling)

### 2.1 Kepemilikan Modul & Struktur File
Daftar file yang akan dibuat/diubah per layer di dalam `src/modules/<nama-modul>/`:
- **Domain (`domain/`):** `[types, pure rules/calculators, repository interfaces]`
- **Infrastructure (`infrastructure/`):** `[Firestore adapter, mapper, firestore.rules update]`
- **Application (`application/`):** `[use-cases, Pinia store, composables]`
- **Presentation (`presentation/`):** `[views, feature components]`
- **Public API (`index.ts`):** `[daftar symbol yang boleh diimpor modul lain]`

### 2.2 Kontrak Lintas Modul (Cross-Module Contracts)
- **Mengonsumsi dari modul lain (HANYA via Public API `index.ts`):**
  - `@/modules/<lain>`: `[types / selectors / events yang dipakai]`
- **Domain Events (via `core/events/eventBus.ts`):**
  - Emit: `[nama event]`
  - Listen: `[nama event]`

---

## 3. Domain Model & Kontrak Data

### 3.1 TypeScript Entities & DTOs
```ts
// Definisi interface domain murni (tanpa tipe Firebase seperti Timestamp)
```

### 3.2 Skema Firestore & Operasi Atomik
- **Collection Path:** `users/{uid}/...`
- **Index yang dibutuhkan:** *(jika ada composite query)*
- **Transaksi Atomik (`runTransaction`):** Jelaskan dokumen apa saja yang harus diupdate bersamaan.
- **Security Rules:** Aturan validasi spesifik di `firebase/firestore.rules`.

---

## 4. Aturan Bisnis & Edge Cases (Pure Domain Logic)

### 4.1 Rumus / Aturan Inti
Tuliskan logika bisnis secara deterministik (semua input seperti `today: Date` di-inject sebagai parameter).

### 4.2 Daftar Edge Cases Wajib Ditangani
| # | Skenario Edge Case | Perilaku yang Diharapkan |
|---|---|---|
| E1 | Contoh: nominal <= 0 | Ditolak oleh validator domain & form Zod |
| E2 | Contoh: sisa hari = 0 | ... |

---

## 5. Spesifikasi UI / UX (`shadcn-vue`)

- **Rute / Halaman:** `/path`
- **Komponen `shadcn-vue` yang digunakan:** `Card`, `Dialog`, `AlertDialog`, `Progress`, dll.
- **State UI Wajib:**
  - *Loading State:* Skeleton / spinner
  - *Empty State:* Pesan informatif + CTA utama
  - *Error State:* Toast / inline alert berbasis `AppError.userMessage`
  - *Mobile-First & Responsive:* Desain base untuk `360px–390px` (stacked card, touch target ≥ `44px`, Bottom Sheet/Drawer, `inputmode="numeric"` untuk nominal, `min-h-dvh`), lalu scale up ke `md:`/`lg:` (Dialog/Grid).

---

## 6. Acceptance Criteria (Given / When / Then)

Setiap kriteria di bawah ini wajib diverifikasi melalui Unit Test, Integration Test, atau verifikasi UI.

- **AC-1 ([Judul Skenario]):**
  - **Given** ...
  - **When** ...
  - **Then** ...
- **AC-2 ([Judul Skenario]):**
  - **Given** ...
  - **When** ...
  - **Then** ...

---

## 7. Rencana Pengujian (Test Plan)

- **Unit Tests (`tests/unit/<modul>/`):**
  - Daftar skenario pure function yang wajib dites dengan Vitest.
- **Use-Case / Integration Tests (`tests/integration/<modul>/`):**
  - Daftar alur yang dites menggunakan In-Memory Repository Mock.

---

## 8. Implementation Checklist (Inside-Out)

- [ ] **Phase A — Domain & Unit Tests:** Types, pure rules, repository port, & Vitest lulus.
- [ ] **Phase B — Infrastructure:** Firestore repository, mapper, DI binding, & Firestore rules.
- [ ] **Phase C — Application:** Use-cases, Pinia store, cleanup listener saat logout, & integration tests.
- [ ] **Phase D — Presentation:** Views, dumb components, Zod validation, responsive check.
- [ ] **Phase E — Verification:** Semua AC terpenuhi, kepatuhan aturan `ARCHITECTURE.md` dicek, status Spec diubah menjadi `Done`.
