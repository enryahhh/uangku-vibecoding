# Spec Registry — UangKu (MVP)

Dokumen ini adalah peta pemecahan fitur dari [PRD.md](../PRD.md) menjadi dokumen **Feature Spec** atomik sesuai aturan **Spec-Driven Development (SDD)** di [ARCHITECTURE.md](../ARCHITECTURE.md#8-spec-driven-development-sdd-workflow--rules).

> **Aturan Utama:** *No Spec, No Code.* Setiap Spec harus dibuat dari [SPEC_TEMPLATE.md](./SPEC_TEMPLATE.md), direview, dan disetujui (`Approved`) sebelum implementasi dimulai.

---

## Daftar Spec MVP (Urutan Implementasi)

| Spec ID | Nama Fitur | PRD Ref | Owner Module | Dependencies | Status |
|---|---|---|---|---|---|
| [`SPEC-001`](./SPEC-001-foundation-auth-onboarding.md) | Foundation, Auth, Onboarding & App Shell | F1 | `auth` + `core` + `shared` | — | `Done` |
| [`SPEC-002`](./SPEC-002-accounts-and-earmarks.md) | Multi-Account & Dana Disisihkan (*Earmarks* & *Safe-to-Spend*) | F2 | `accounts` | `SPEC-001` | `Draft` |
| [`SPEC-003`](./SPEC-003-transactions-cashflow.md) | Cashflow Multi-Platform (Income, Expense, Transfer) & Guardrail | F3, F2 | `transactions` | `SPEC-002` | `Draft` |
| [`SPEC-004`](./SPEC-004-monthly-budgeting.md) | Monthly Category Budgeting & Copy Budget | F4 | `budgets` | `SPEC-003` | `Draft` |
| [`SPEC-005`](./SPEC-005-smart-financial-goals.md) | Smart Financial Goals & Cashflow Action Simulator | F5 | `goals` | `SPEC-002`, `SPEC-003` | `Draft` |
| [`SPEC-006`](./SPEC-006-dashboard-overview.md) | Executive Dashboard & Visualisasi Ringkasan | F6 | `dashboard` | `SPEC-002`, `SPEC-003`, `SPEC-004`, `SPEC-005` | `Draft` |

---

## Ringkasan Cakupan Tiap Spec

1. **`SPEC-001` — Foundation, Auth, Onboarding & App Shell**
   - Inisialisasi proyek Vue 3 + TypeScript + Vite + Tailwind + `shadcn-vue` + Pinia + Vitest + Firebase SDK.
   - Pondasi `core/` (Firebase client, DI container, `AppError`, `eventBus`) dan `shared/` (layout responsif Desktop Sidebar & Mobile Bottom Nav, IDR & date formatters).
   - Login/Register (Google & Email/Password), Auth Route Guard, dan seeding kategori default saat pertama kali masuk.
2. **`SPEC-002` — Multi-Account & Dana Disisihkan (*Earmarks* & *Safe-to-Spend*)**
   - CRUD Akun (Bank, E-Wallet, Tunai, Tabungan) dan CRUD Dana Disisihkan (*Earmarks* / Virtual Pockets) per akun.
   - Pure domain calculator `Safe-to-Spend = Total Balance - Earmarked Total` dan evaluator `Guardrail Breach`.
   - Pembaruan atomik `earmarkedTotal` melalui Firestore `runTransaction`.
3. **`SPEC-003` — Cashflow Multi-Platform & Guardrail**
   - Quick-Add Transaksi (`income`, `expense`, `transfer` + biaya admin opsional) dengan koreksi saldo atomik (tambah/edit/hapus).
   - Integrasi **Safe-to-Spend Guardrail Alert** sebelum pengeluaran yang menyentuh dana disisihkan disimpan.
   - Riwayat transaksi dengan grouping harian, filter (bulan, akun, tipe, kategori, pencarian), serta pure selector `CashflowBaseline` (`avgDailyIncome`, `avgDailyExpense`).
4. **`SPEC-004` — Monthly Category Budgeting**
   - Alokasi anggaran bulanan per kategori, fitur 1-klik **Salin Budget Bulan Lalu**, dan perhitungan real-time progress %, warna indikator (Aman/Waspada/Overbudget), serta **Sisa Budget per Hari**.
5. **`SPEC-005` — Smart Financial Goals & Cashflow Action Simulator**
   - CRUD Financial Goals dengan opsi tautan ke satu atau beberapa **Earmarks**.
   - Pure engine `simulateGoalActionPlan` yang menghasilkan status kelayakan dan **3 strategi konkret** (Tambah Pemasukan/hari, Tekan Pengeluaran/hari, dan Slider Kombinasi *What-If*) + simpan target harian pilihan ke Goal.
6. **`SPEC-006` — Executive Dashboard & Visualisasi**
   - Halaman utama agregasi (hanya membaca Public API modul lain): Hero Card (*Total Saldo*, *Safe-to-Spend*, *Total Disisihkan*), ringkasan & grafik Cashflow bulan ini, daftar cepat akun, top budget progress, dan highlight target harian Goal utama.

---

## Grafik Ketergantungan (Dependency Graph)

```mermaid
flowchart LR
    S1["SPEC-001\nFoundation & Auth"] --> S2["SPEC-002\nAccounts & Earmarks"]
    S2 --> S3["SPEC-003\nTransactions & Guardrail"]
    S3 --> S4["SPEC-004\nMonthly Budgeting"]
    S2 --> S5["SPEC-005\nSmart Financial Goals"]
    S3 --> S5
    S2 --> S6["SPEC-006\nDashboard Overview"]
    S3 --> S6
    S4 --> S6
    S5 --> S6
```
