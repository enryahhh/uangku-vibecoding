# Product Requirements Document (PRD) — UangKu (MVP)

**Versi:** 1.0 (MVP)  
**Tanggal:** 8 Desember 2026  
**Tech Stack:** Vue 3 (TypeScript) · shadcn-vue (Tailwind CSS) · Firebase (Auth, Cloud Firestore, Hosting)  
**Status:** Draft untuk Review  

---

## 1. Ringkasan Produk (Product Overview)

**UangKu** adalah aplikasi web pencatatan dan perencanaan keuangan pribadi berbasis *mobile-first* yang dirancang untuk memberikan kejelasan penuh atas arus kas lintas platform, batas aman pengeluaran, alokasi anggaran bulanan, dan rencana aksi nyata untuk mencapai target keuangan.

Berbeda dari pencatat pengeluaran biasa yang hanya merekam histori, UangKu menjawab tiga pertanyaan krusial pengguna setiap hari:
1. *"Uang saya sekarang ada di mana saja, dan berapa yang benar-benar **aman dipakai**?"*
2. *"Apakah pengeluaran saya bulan ini masih sesuai **budget** tiap pos?"*
3. *"Untuk mencapai **goal RpX di bulan Y**, saya harus cari tambahan berapa atau menekan pengeluaran sampai berapa **per hari**?"*

---

## 2. Pemetaan Masalah & Solusi MVP

| # | Masalah Pengguna | Solusi di MVP UangKu |
|---|---|---|
| **1** | Sulit mencatat cashflow pemasukan & pengeluaran dari berbagai platform (rekening bank, e-wallet, tunai). | **Multi-Account Cashflow Tracker:** Kelola banyak dompet/akun (Bank, E-Wallet, Tunai) dalam satu tempat, lengkap dengan fitur **Quick-Add** pemasukan, pengeluaran, dan **transfer antar akun** (tanpa merusak perhitungan cashflow). |
| **2** | Tidak bisa mengatur goals keuangan dan bingung strategi harian/bulanannya berdasarkan cashflow aktual (mis. perlu Rp10 jt di bulan A). | **Smart Financial Goals & Action Simulator:** Hitung otomatis kebutuhan tabungan harian/mingguan/bulanan, bandingkan dengan rata-rata cashflow aktual, dan tampilkan **simulasi aksi nyata** (berapa target tambahan pemasukan/hari atau batas maksimal pengeluaran/hari). |
| **3** | Tidak punya sistem budgeting per pos (mis. untuk keluarga, tabungan, kebutuhan harian). | **Monthly Category Budgeting:** Alokasi anggaran bulanan per kategori dengan *progress bar*, peringatan visual saat mendekati limit, dan indikator **sisa budget per hari**. |
| **4** | Bingung batas pemakaian saldo saat sebagian uang di rekening harus disisihkan untuk keperluan mendatang (mis. saldo Rp5 jt, Rp2 jt untuk mahar). | **Dana Disisihkan (Earmarking / Virtual Pockets) & Safe-to-Spend:** Pisahkan saldo akun menjadi **Dana Disisihkan (Terkunci)** dan **Saldo Bebas Pakai (Safe-to-Spend)**. Dilengkapi peringatan (*guardrail*) otomatis jika transaksi akan menyentuh dana yang sudah disisihkan. |

---

## 3. Ruang Lingkup MVP (Scope)

### 3.1 In-Scope (Wajib Ada di MVP / Phase 1)
1. **Autentikasi & Profil Pengguna** (Google Sign-In & Email/Password via Firebase Auth).
2. **Dashboard Ringkasan Keuangan** (Total Saldo, Total Disisihkan, Total Safe-to-Spend, Cashflow Bulan Ini, Ringkasan Budget & Goal).
3. **Manajemen Akun/Dompet & Dana Disisihkan (Earmarks/Pockets)** dengan kalkulasi otomatis `Safe-to-Spend` dan *guardrail warning*.
4. **Pencatatan Cashflow Multi-Platform** (Pemasukan, Pengeluaran, Transfer antar akun, Kategori kustom/default, Filter & Riwayat).
5. **Budgeting Bulanan** (Alokasi per kategori, tracking real-time terhadap transaksi pengeluaran, copy budget bulan lalu).
6. **Financial Goals & Cashflow Action Simulator** (Target nominal & deadline, link ke Dana Disisihkan, rekomendasi otomatis strategi tambah income vs tekan pengeluaran + slider simulasi *what-if*).

### 3.2 Out-of-Scope (Ditunda ke Phase 2 / Post-MVP)
- Sinkronisasi mutasi bank / e-wallet otomatis (Open Banking / scraping).
- Scan struk otomatis (OCR / AI receipt scanner).
- Multi-mata uang (*multi-currency*) — MVP fokus pada **IDR (Rupiah)**.
- Mode kolaborasi / berbagi dompet dengan pasangan/keluarga (*shared workspace*).
- Pencatatan cicilan/utang-piutang kompleks, investasi saham/kripto live price.
- Ekspor laporan PDF/Excel tingkat lanjut dan notifikasi push/WhatsApp terjadwal.

---

## 4. Spesifikasi Fitur Detail (MVP)

### F1. Autentikasi & Onboarding Cepat
- **Login/Register:** Menggunakan Firebase Authentication (Email/Password dan Google Sign-In).
- **Onboarding Ringkas (First-Time User):**
  - Saat pertama masuk, sistem membuatkan daftar kategori default (Pemasukan: *Gaji, Freelance, Bonus, Lainnya*; Pengeluaran: *Keluarga, Makan & Minum, Transportasi, Tagihan, Belanja, Hiburan, Tabungan/Sisihkan, Lainnya*).
  - Pengguna diarahkan untuk menambahkan minimal 1 akun/dompet awal beserta saldo saat ini agar dashboard langsung bermanfaat.

### F2. Manajemen Akun Multi-Platform & Dana Disisihkan (Earmarking)
Menjawab **Masalah #1** dan **Masalah #4**.

- **Manajemen Akun (Wallets/Accounts):**
  - Pengguna dapat menambah, mengubah, dan mengarsipkan akun dengan tipe: `Bank` (BCA, Mandiri, BRI, dll.), `E-Wallet` (GoPay, OVO, Dana, ShopeePay), `Tunai` (Cash), dan `Tabungan/Lainnya`.
  - Input awal: Nama Akun, Tipe, Saldo Awal, Ikon/Warna pembeda.
- **Konsep Dana Disisihkan (Earmarks / Virtual Pockets) di dalam Akun:**
  - Di dalam setiap akun, pengguna dapat membuat pos penyisihan tanpa harus memindahkan uang secara fisik ke rekening lain.
  - **Contoh Kasus Nyata:**
    - Akun: **Tabungan BCA** — Saldo Total: **Rp5.000.000**
    - Dana Disisihkan (Earmark): **Mahar** = **Rp2.000.000**
    - **Saldo Aman Dipakai (Safe-to-Spend):** `Rp5.000.000 - Rp2.000.000` = **Rp3.000.000**
  - Pengguna bisa menambah nominal sisihan, mengurangi/mencairkan sisihan (mis. saat mahar benar-benar dibayar), atau memindahkan alokasi sisihan.
  - Opsional: Earmark dapat ditautkan ke sebuah **Financial Goal** sehingga progres Goal terupdate otomatis.
- **Safe-to-Spend Guardrail (Peringatan Batas Pakai):**
  - Saat pengguna mencatat pengeluaran dari suatu akun, sistem mengecek apakah `Nominal Pengeluaran > Safe-to-Spend Akun`.
  - Jika melebihi, muncul **Alert Peringatan** sebelum transaksi disimpan:
    > *"Pengeluaran Rp3.500.000 melebihi Saldo Aman Dipakai (Rp3.000.000) di Tabungan BCA. Transaksi ini akan menggunakan Rp500.000 dari Dana Disisihkan (Mahar). Tetap lanjutkan?"*
  - Jika pengguna menyetujui, sistem tetap mencatat pengeluaran dan memberi penanda bahwa dana sisihan sedang terpakai (*deficit warning* pada pocket terkait) agar pengguna sadar harus mengembalikannya.

### F3. Pencatatan Cashflow Multi-Platform
Menjawab **Masalah #1**.

- **Quick-Add Transaction (Target < 15 detik input):**
  - Tombol aksi cepat (`+ Catat`) yang selalu mudah diakses (FAB di mobile / tombol header di desktop) membuka `Dialog` atau `Drawer`.
  - Tiga tipe transaksi:
    1. **Pemasukan (`income`):** Menambah saldo akun terpilih.
    2. **Pengeluaran (`expense`):** Mengurangi saldo akun terpilih & otomatis mengurangi sisa budget kategori terkait.
    3. **Transfer (`transfer`):** Memindahkan saldo dari `Akun Asal` ke `Akun Tujuan` (opsional: `Biaya Admin` yang otomatis dicatat sebagai pengeluaran kategori biaya admin). Transfer **tidak** dihitung sebagai pemasukan atau pengeluaran agar laporan cashflow tetap akurat.
- **Riwayat & Filter Transaksi:**
  - Daftar transaksi dikelompokkan per tanggal dengan ringkasan harian.
  - Filter berdasarkan: Bulan/Rentang Tanggal, Akun/Platform, Tipe Transaksi, Kategori, dan pencarian catatan.
  - Edit & Hapus transaksi (otomatis mengoreksi saldo akun secara atomik).

### F4. Budgeting Bulanan
Menjawab **Masalah #3**.

- **Alokasi Budget per Bulan:**
  - Pengguna memilih periode bulan (default: bulan berjalan) dan menetapkan batas anggaran untuk kategori yang diinginkan (mis. *Keluarga: Rp2.000.000*, *Makan: Rp1.500.000*, *Tabungan: Rp1.500.000*, *Transportasi: Rp500.000*).
  - Fitur **"Salin Budget Bulan Lalu"** (1 klik) agar pengguna tidak perlu mengisi ulang setiap awal bulan.
- **Monitoring Real-Time:**
  - Setiap pos budget menampilkan: `Terpakai / Limit`, persentase, sisa nominal, dan **Batas Harian Tersisa** (`Sisa Budget / Sisa Hari di Bulan Ini`).
  - Indikator status warna:
    - Hijau (`< 80%`): Aman
    - Kuning (`80% – 99%`): Mendekati Batas
    - Merah (`≥ 100%`): Melebihi Budget (*Overbudget*)
  - Ringkasan total: `Total Pemasukan/Rencana Alokasi` vs `Total Budget Dialokasikan` vs `Total Realisasi Terpakai`.
- **Budget Pos Tabungan / Sisihkan:**
  - Alokasi kategori tabungan dapat dipantau dari transaksi masuk ke rekening tabungan atau penambahan nominal pada Dana Disisihkan (Earmark) di bulan berjalan.

### F5. Smart Financial Goals & Cashflow Action Simulator
Menjawab **Masalah #2**.

- **Pembuatan Goal:**
  - Input: Nama Goal (mis. *Target 10 Juta Bulan Agustus*), Target Nominal (`Rp10.000.000`), Target Tanggal (`31 Agustus 2027`), Dana Terkumpul Awal (atau tautkan langsung ke 1 atau lebih **Dana Disisihkan / Earmarks**).
- **Analisis Berbasis Cashflow Aktual (Smart Recommendation Engine):**
  - Sistem menghitung baseline cashflow pengguna (default dari rata-rata 30 hari terakhir atau bulan berjalan; pengguna juga bisa mengisi/override estimasi pemasukan & pengeluaran bulanan jika data histori masih baru < 14 hari):
    - `Sisa Target` = `Target Nominal - Dana Terkumpul`
    - `Sisa Hari` = `Target Tanggal - Hari Ini`
    - `Kebutuhan Tabungan/Hari` = `Sisa Target / Sisa Hari` (juga ditampilkan per Minggu & per Bulan)
    - `Rata-rata Pemasukan/Hari (AvgIncome)`
    - `Rata-rata Pengeluaran/Hari (AvgExpense)`
    - `Kemampuan Nabung Saat Ini/Hari (CurrentDailyNet)` = `AvgIncome - AvgExpense`
    - `Gap Harian` = `Kebutuhan Tabungan/Hari - CurrentDailyNet`
- **Output Rencana Aksi Nyata (Action Plan):**
  - **Status Goal:**
    - `On Track`: Jika `CurrentDailyNet >= Kebutuhan Tabungan/Hari`.
    - `Perlu Penyesuaian`: Jika `Gap Harian > 0` namun masih realistis dicapai dengan penyesuaian pengeluaran/pemasukan.
    - `Kritis / Tidak Realistis`: Jika `Kebutuhan Tabungan/Hari > AvgIncome` (pengeluaran harus negatif jika tidak ada tambahan pemasukan).
  - **3 Rekomendasi Strategi Konkret:**
    1. **Opsi 1 — Fokus Tambah Pemasukan:**
       *"Jika pengeluaranmu tetap RpX/hari, kamu perlu tambahan pemasukan **Rp[Gap]/hari** (total target pemasukan **Rp[AvgIncome + Gap]/hari**)."*
    2. **Opsi 2 — Fokus Tekan Pengeluaran:**
       *"Dengan pemasukan saat ini (RpY/hari), tekan pengeluaranmu dari RpX/hari menjadi maksimal **Rp[AvgExpense - Gap]/hari** (hemat **Rp[Gap]/hari**)."* (Jika hasilnya ≤ 0, sistem memberi tahu bahwa menekan pengeluaran saja tidak cukup dan menyarankan kombinasi).
    3. **Opsi 3 — Simulator Kombinasi Interaktif (*What-If Slider*):**
       - Pengguna dapat menggeser 2 slider: **"+ Tambahan Pemasukan/Hari"** dan **"Batas Pengeluaran Maksimal/Hari"**.
       - Secara real-time, aplikasi menampilkan:
         - Kemampuan nabung baru per hari & per bulan.
         - Estimasi tanggal tercapainya goal (lebih cepat / tepat waktu / masih kurang).
         - Tombol **"Terapkan sebagai Target Harian"** untuk menyematkan batas pengeluaran harian tersebut di Dashboard.

### F6. Dashboard Ringkasan Eksekutif
Halaman utama yang merangkum kondisi keuangan dalam 1 layar:
1. **Hero Balance Card:**
   - **Total Saldo Keseluruhan** (semua akun)
   - Breakdown jelas: **Saldo Aman Dipakai (Safe-to-Spend)** vs **Total Dana Disisihkan (Terkunci)**
2. **Ringkasan Cashflow Bulan Ini:**
   - Total Pemasukan, Total Pengeluaran, Net Cashflow (Surplus/Defisit) + grafik tren ringkas (mis. pemasukan vs pengeluaran 7 hari / 6 bulan terakhir atau komposisi pengeluaran per kategori).
3. **Daftar Akun Cepat:** Horizontal scroll / grid kartu akun (Bank, E-Wallet, Cash) menampilkan Saldo Total & Safe-to-Spend tiap akun.
4. **Snapshot Budget Bulan Ini:** Status total budget + 3–4 kategori dengan penggunaan tertinggi.
5. **Snapshot Goal Utama:** Progress bar goal prioritas + pengingat target harian hari ini (mis. *"Batas belanja hari ini: maks Rp85.000 agar Goal 10 Juta tepat waktu"*).

---

## 5. Arsitektur Teknis & Desain Data

### 5.1 Tech Stack Detail
- **Framework Frontend:** Vue 3 (`<script setup lang="ts">`) + Vite
- **UI Component Library:** `shadcn-vue` + Tailwind CSS + `lucide-vue-next` (ikon)
- **State Management & Routing:** Pinia + Vue Router
- **Form Validation:** `vee-validate` + `zod` (terintegrasi rapi dengan shadcn-vue Form)
- **Visualisasi Data:** Chart.js (`vue-chartjs`) atau Unovis untuk grafik cashflow & donut chart pengeluaran
- **Backend & Database:** Firebase
  - **Firebase Authentication:** Email/Password & Google Provider
  - **Cloud Firestore:** NoSQL real-time database dengan offline persistence lokal bawaan SDK
  - **Firebase Hosting:** Deployment SPA cepat dengan HTTPS

### 5.2 Struktur Koleksi Firestore
Semua data pengguna diisolasi di bawah dokumen `users/{uid}` untuk keamanan maksimal dengan Firestore Security Rules (`request.auth != null && request.auth.uid == userId`).

```text
users/{uid}
├── profile (doc fields: displayName, email, currency: "IDR", onboardingCompleted, createdAt)
├── accounts/{accountId}
│   ├── name: string              // "Tabungan BCA", "GoPay", "Dompet Tunai"
│   ├── type: "bank" | "ewallet" | "cash" | "savings"
│   ├── balance: number           // Saldo total aktual (mis. 5000000)
│   ├── earmarkedTotal: number    // Denormalisasi total dana disisihkan di akun ini (mis. 2000000)
│   ├── color: string
│   ├── icon: string
│   ├── isArchived: boolean
│   └── createdAt, updatedAt
│
├── earmarks/{earmarkId}          // Dana Disisihkan / Virtual Pockets
│   ├── accountId: string         // Referensi ke akun tempat uang berada
│   ├── name: string              // "Mahar", "Dana Darurat", "Pajak Motor"
│   ├── amount: number            // Nominal disisihkan saat ini (mis. 2000000)
│   ├── targetAmount: number?     // Opsional target nominal pocket
│   ├── linkedGoalId: string?     // Opsional terhubung ke goal tertentu
│   ├── notes: string?
│   └── createdAt, updatedAt
│
├── categories/{categoryId}
│   ├── name: string              // "Keluarga", "Makan", "Gaji"
│   ├── type: "income" | "expense"
│   ├── icon: string
│   ├── color: string
│   └── isDefault: boolean
│
├── transactions/{transactionId}
│   ├── type: "income" | "expense" | "transfer"
│   ├── amount: number
│   ├── accountId: string         // Akun utama (atau akun asal jika transfer)
│   ├── toAccountId: string?      // Khusus transfer
│   ├── adminFee: number?         // Opsional biaya admin transfer
│   ├── categoryId: string?       // Wajib untuk income/expense
│   ├── date: Timestamp           // Tanggal transaksi
│   ├── monthKey: string          // Format "YYYY-MM" untuk query bulanan cepat & murah
│   ├── note: string
│   ├── breachedEarmark: boolean  // True jika pengguna override warning Safe-to-Spend
│   └── createdAt, updatedAt
│
├── budgets/{monthKey_categoryId} // Contoh ID: "2026-12_cat_keluarga"
│   ├── monthKey: string          // "2026-12"
│   ├── categoryId: string
│   ├── limitAmount: number       // Mis. 2000000
│   └── createdAt, updatedAt
│
└── goals/{goalId}
    ├── name: string              // "Target 10 Juta Bulan A"
    ├── targetAmount: number      // 10000000
    ├── manualSavedAmount: number // Jika tidak link ke earmark, atau tambahan manual
    ├── linkedEarmarkIds: string[]// Sinkronisasi otomatis dengan dana disisihkan
    ├── targetDate: Timestamp     // Deadline goal
    ├── customDailyExpenseCap: number? // Hasil terapkan dari simulator
    ├── customDailyIncomeTarget: number?
    ├── status: "active" | "completed" | "paused"
    └── createdAt, updatedAt
```

### 5.3 Konsistensi Data & Keamanan
- **Atomic Balance Updates:** Setiap pembuatan, pengubahan, atau penghapusan transaksi dan earmark wajib menggunakan Firestore `runTransaction()` agar `accounts.balance` dan `accounts.earmarkedTotal` selalu konsisten dan tidak mengalami *race condition*.
- **Firestore Security Rules:** Hanya pengguna terautentikasi yang bisa membaca/menulis dokumen di bawah `users/{uid}` miliknya sendiri, disertai validasi tipe angka non-negatif untuk nominal transaksi.

---

## 6. User Flow & Panduan UI/UX (shadcn-vue)

### 6.1 Navigasi Utama (Responsive Layout)
- **Desktop:** Left Sidebar tetap (Dashboard, Transaksi, Akun & Sisihan, Budget, Goals) + Top Bar dengan tombol utama `+ Catat Transaksi`.
- **Mobile:** Bottom Navigation Bar (5 menu utama) + Floating Action Button (`+`) untuk pencatatan instan.

### 6.2 Pemetaan Komponen `shadcn-vue`
- **Card & Badge:** Menampilkan ringkasan saldo, status akun, serta badge status Goal (`On Track`, `Perlu Penyesuaian`).
- **Dialog / Sheet (Drawer):** Form Quick-Add Transaksi, Tambah Akun, dan Tambah/Edit Dana Disisihkan.
- **AlertDialog:** Guardrail konfirmasi saat transaksi pengeluaran melampaui `Safe-to-Spend`.
- **Progress:** Bar progres untuk Budgeting Bulanan dan Financial Goals.
- **Slider:** Kontrol interaktif *What-If Simulator* di halaman detail Goal.
- **Tabs:** Berpindah cepat antara `Pengeluaran / Pemasukan / Transfer` pada modal transaksi, serta tab filter di halaman Transaksi & Akun.
- **Sonner / Toast:** Feedback instan setelah simpan transaksi, salin budget, atau update earmark.

---

## 7. Roadmap Implementasi MVP

Estimasi pengerjaan terbagi menjadi **4 Milestone** bertahap agar setiap modul bisa langsung diuji:

| Milestone | Fokus Pekerjaan | Deliverable Utama |
|---|---|---|
| **Milestone 1: Foundation & Auth** | Inisialisasi proyek Vue 3 + Vite + TypeScript + Tailwind + `shadcn-vue`, setup Firebase SDK & Firestore Rules, halaman Login/Register, layout responsif (Sidebar + Bottom Nav), seeding kategori default. | User bisa daftar/login dan masuk ke shell aplikasi. |
| **Milestone 2: Akun, Earmarks & Cashflow** | CRUD Akun (Bank/E-Wallet/Tunai), CRUD Dana Disisihkan (Earmark) dengan kalkulasi `Safe-to-Spend`, Quick-Add Transaksi (Income/Expense/Transfer) dengan `runTransaction` dan *Guardrail Alert*, halaman Riwayat & Filter Transaksi. | Masalah #1 & #4 terselesaikan secara penuh. |
| **Milestone 3: Budgeting & Dashboard** | Halaman Budgeting Bulanan (alokasi pos, tracking real-time, copy bulan lalu, sisa harian), penyempurnaan Dashboard Eksekutif (Hero Safe-to-Spend, Cashflow Summary, grafik pengeluaran). | Masalah #3 terselesaikan & tampilan overview lengkap. |
| **Milestone 4: Smart Financial Goals & Polish** | CRUD Financial Goals, integrasi link ke Earmarks, mesin perhitungan Cashflow & 3 Opsi Strategi (Tambah Income, Tekan Pengeluaran, Slider Simulator), pengujian edge-case, optimasi mobile, deploy Firebase Hosting. | Masalah #2 terselesaikan & MVP siap digunakan. |

---

## 8. Metrik Keberhasilan MVP (Acceptance Criteria)

MVP dinyatakan selesai dan siap pakai jika memenuhi kriteria berikut:
1. **Kecepatan Pencatatan:** Pengguna dapat mencatat transaksi baru (pemasukan/pengeluaran/transfer) dalam **≤ 15 detik** dengan saldo akun langsung terupdate akurat.
2. **Akurasi Safe-to-Spend:** Jika akun memiliki saldo Rp5.000.000 dan dana disisihkan Rp2.000.000, sistem menampilkan `Safe-to-Spend = Rp3.000.000` dan **wajib memunculkan peringatan** jika pengguna mencoba menginput pengeluaran > Rp3.000.000 pada akun tersebut.
3. **Budgeting Real-Time:** Setiap pengeluaran pada kategori yang memiliki budget langsung memperbarui progress bar, persentase, dan sisa harian di halaman Budget.
4. **Rencana Aksi Goal Terukur:** Pengguna dapat membuat goal (mis. Rp10.000.000 untuk tanggal tertentu) dan langsung melihat angka konkret target tabungan harian, gap terhadap cashflow rata-rata, serta hasil simulasi interaktif untuk tambah pemasukan dan/atau tekan pengeluaran.
5. **Isolasi Data Aman:** Data antar akun pengguna terpisah sepenuhnya oleh Firestore Security Rules.
