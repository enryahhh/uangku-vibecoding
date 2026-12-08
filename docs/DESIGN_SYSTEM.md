# Design System & UI Rules — UangKu

**Versi:** 1.0  
**Tanggal:** 8 Desember 2026  
**Arah Visual:** *Calm Ledger Minimalist* — Light-first, bersih, berbasis kertas & aksen hijau finansial yang teduh (**tanpa neon gelap, tanpa gradient**).  
**Implementasi:** Tailwind CSS + `shadcn-vue` CSS Variables + `lucide-vue-next`

---

## 1. Filosofi Visual

UangKu dirancang terasa seperti **buku catatan keuangan modern yang tenang, jujur, dan sangat mudah dipindai**, bukan aplikasi *cyber/dark-AI*.

1. **Minimalis & Bernapas (*Generous Whitespace*):** Fokus pada kejelasan angka dan keputusan finansial. Hindari dekorasi yang tidak membawa informasi.
2. **Hijau yang Dewasa & Terpercaya:** Menggunakan spektrum *Botanical / Forest Green* (`#157A54`) dan *Sage Tint* (`#EBF5F0`) — segar dan identik dengan pertumbuhan/keamanan finansial, bukan hijau neon menyilaukan.
3. **Flat & Tactile (Tanpa Gradient):** Seluruh permukaan menggunakan **warna solid murni**. Hirarki dibangun lewat perbedaan tone latar belakang, border tipis `1px`, dan tipografi yang tegas.
4. **Number-First Clarity:** Angka Rupiah adalah bintang utama; wajib menggunakan `tabular-nums`, kontras tinggi, dan pemisahan visual yang jelas antara *Safe-to-Spend*, *Dana Disisihkan*, dan *Pengeluaran*.

---

## 2. Hard Rules (Aturan Visual yang Dilarang & Diwajibkan)

| ❌ DILARANG KERAS (Anti-Patterns) | ✅ WAJIB DITERAPKAN (Standards) |
|---|---|
| **Segala bentuk gradient** (`bg-gradient-*`, `linear-gradient`, `radial-gradient`) pada card, tombol, hero, maupun grafik. | Warna permukaan **100% solid flat** dengan hirarki tone (`Canvas → Card → Soft Tint`). |
| **Tema gelap neon ala AI** (latar `#09090B` dengan glow hijau/ungu/cyan, `box-shadow` menyala, efek *glassmorphism* mencolok). | Tema **Light-First** berlatar putih hangat (*Alabaster* `#F8F9F7`) dan kartu putih bersih (`#FFFFFF`). |
| **Hardcode warna hex acak** di dalam file `.vue` fitur. | Wajib memakai **semantic Tailwind tokens / CSS variables** (`bg-primary`, `text-destructive`, `bg-earmark-soft`, dll.). |
| **Drop shadow tebal** pada kartu konten biasa. | Gunakan border tipis `1px solid var(--border)` untuk kartu; shadow lembut hanya untuk elemen mengambang (`Dialog`, `Popover`, `Dropdown`). |
| **Desktop-first CSS** (mendesain grid kompleks desktop dulu lalu memaksa mengecilkan di HP, tabel lebar yang bikin horizontal scroll). | **Mobile-First Approach:** Desain & tulis kelas Tailwind mulai dari layar HP (`360px–390px`), baru tingkatkan secara progresif dengan `sm:`, `md:`, `lg:`. |
| **Angka uang tanpa `tabular-nums`** sehingga digit bergeser-geser saat dibandingkan. | Setiap nominal uang, persentase, dan angka metrik wajib memiliki class `tabular-nums`. |
| **Emoji sembarangan** sebagai ikon utama UI/kategori. | Gunakan ikon vektor seragam dari `lucide-vue-next` (`stroke-width: 1.75`). |

---

## 3. Sistem Warna (Color Tokens)

Seluruh warna didefinisikan sebagai CSS variables agar terintegrasi mulus dengan `shadcn-vue`.

### 3.1 Permukaan & Netral (Sage-Tinted Neutrals)
Menggunakan netral dengan sentuhan mikro hijau/stone agar selaras dengan aksen hijau tanpa terasa dingin atau kusam.

| Token | Hex | Kegunaan |
|---|---|---|
| `--background` | `#F8F9F7` | Latar belakang utama halaman (*warm alabaster*) |
| `--card` / `--popover` | `#FFFFFF` | Permukaan kartu, sidebar, modal, dropdown |
| `--muted` | `#F1F3EF` | Permukaan sekunder, header tabel, tab bar container, secondary button |
| `--border` / `--input` | `#E3E7E1` | Garis pemisah tipis `1px`, border kartu & input |
| `--foreground` | `#161B18` | Teks utama & angka nominal (charcoal halus, bukan hitam pekat `#000`) |
| `--muted-foreground` | `#5F6B63` | Label, tanggal, keterangan, teks bantu (kontras ≥ 4.5:1 WCAG AA) |

### 3.2 Brand Primary (Calm Botanical Green)

| Token | Hex | Kegunaan |
|---|---|---|
| `--primary` | `#157A54` | Tombol CTA utama (`+ Catat`, `Simpan`), ikon/teks menu aktif, fokus ring |
| `--primary-hover` | `#0F5D3F` | State hover tombol utama (solid lebih dalam) |
| `--primary-foreground` | `#FFFFFF` | Teks di atas tombol `--primary` |
| `--primary-soft` | `#EBF5F0` | Background flat pill aktif sidebar, kotak highlight *Safe-to-Spend*, badge *On Track* |
| `--primary-soft-border` | `#C7E3D5` | Border halus untuk elemen berlatar `--primary-soft` |
| `--primary-soft-foreground` | `#115E42` | Teks & angka di atas `--primary-soft` |

### 3.3 Warna Semantik Finansial (Flat & Jelas Dibedakan)
Setiap konsep keuangan di UangKu punya identitas warna yang konsisten di seluruh halaman:

| Konsep Finansial | Solid / Text | Soft Background | Soft Border | Contoh Pemakaian |
|---|---|---|---|---|
| **Safe-to-Spend / Pemasukan / Aman** | `#157A54` | `#EBF5F0` | `#C7E3D5` | Angka *Safe-to-Spend*, pemasukan (`+Rp`), budget `<80%`, goal `On Track` |
| **Dana Disisihkan (*Earmark*)** | `#2D5B75` | `#EFF5F8` | `#C9DCE7` | Badge & bar porsi *Dana Disisihkan* (mis. Mahar) agar kontras jelas dengan *Safe-to-Spend* |
| **Waspada / Guardrail** | `#B4690E` | `#FEF7EB` | `#F3D9A4` | Budget `80–99%`, *Safe-to-Spend Guardrail Alert*, Goal `Perlu Penyesuaian` |
| **Pengeluaran / Overbudget / Defisit** | `#C23B3B` | `#FDF0F0` | `#F1C7C7` | Pengeluaran (`-Rp`), budget `≥100%`, akun defisit earmark, tombol hapus |
| **Transfer (Netral)** | `#526058` | `#F1F3EF` | `#DCE1DA` | Transaksi transfer antar akun agar tidak dikira pemasukan/pengeluaran |

### 3.4 Palet Grafik (Flat Solid, Maks. 5 Warna)
Untuk grafik pengeluaran per kategori di Dashboard (`SPEC-006`):
1. `#157A54` — Forest Green
2. `#2D5B75` — Muted Slate Blue
3. `#C68B2C` — Warm Ochre
4. `#C2594B` — Muted Terracotta
5. `#86948C` — Sage Gray (khusus slice *"Lainnya"*)

---

## 4. Tipografi & Penulisan Angka

- **Font Utama:** `Inter` (fallback: `system-ui, -apple-system, sans-serif`) — sangat bersih, proporsional, dan dirancang khusus untuk antarmuka data & angka di layar.
- **Aturan `tabular-nums`:** Wajib dipasang via utility class `tabular-nums` pada seluruh nominal uang, persentase, durasi hari, dan tanggal di daftar.

| Role | Class Tailwind | Ukuran / Bobot | Penggunaan |
|---|---|---|---|
| **Hero Amount** | `text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums` | 30–36px / 600 | Angka utama *Safe-to-Spend* di Dashboard |
| **Page Title** | `text-2xl font-semibold tracking-tight` | 24px / 600 | Judul halaman (`Dashboard`, `Akun & Sisihan`, `Budget`, `Goals`) |
| **Metric Amount** | `text-xl font-semibold tabular-nums` | 20px / 600 | Total saldo per akun, ringkasan cashflow, target harian |
| **Card / Section Title** | `text-base font-semibold` | 16px / 600 | Judul kartu & dialog |
| **Body / List Primary** | `text-sm font-medium` | 14px / 500 | Nama transaksi, nama kategori, nama akun |
| **Body Secondary** | `text-sm text-muted-foreground` | 14px / 400 | Deskripsi singkat, pesan konfirmasi |
| **Label / Meta / Badge** | `text-xs font-medium text-muted-foreground` | 12px / 500 | Tanggal, helper saldo aman, label status |

### Konvensi Penulisan Nominal
- Gunakan format Rupiah ringkas tanpa desimal `,00`: **`Rp3.000.000`**
- Pemasukan diberi prefiks `+` warna hijau (`+Rp500.000`).
- Pengeluaran diberi prefiks `-` warna merah bata atau charcoal (`-Rp50.000`).
- Transfer tanpa tanda `+`/`-`, diikuti panah sumber → tujuan (`BCA → GoPay`).

---

## 5. Layout, Spacing, Radius & Elevation

- **Spacing Scale:** Kelipatan `4px` (`gap-4` = 16px di mobile, `gap-5` = 20px di desktop; padding card `p-5` atau `p-6`).
- **Max Content Width:** `max-w-6xl mx-auto px-4 sm:px-6 py-6` agar tata letak tetap nyaman dibaca di layar lebar.
- **Border Radius (`--radius: 0.625rem` / `10px`):**
  - `Card` & `Dialog`: `rounded-xl` (`12px`)
  - `Button`, `Input`, `Select`: `rounded-lg` (`8px`)
  - `Badge` & Status Pill: `rounded-full`
  - `Progress Bar`: `rounded-full` dengan tinggi `h-2` (`8px`)
- **Elevation (Flat-First):**
  - Default `Card`: `bg-card border border-border shadow-none` (tanpa bayangan berat).
  - Interactive Card (mis. Goal Card yang bisa diklik): `hover:border-primary/40 transition-colors` (mengubah warna border secara halus, bukan meloncat/scale berlebihan).
  - Overlay (`Dialog`, `AlertDialog`, `Popover`, `DropdownMenu`): `border border-border shadow-lg`.

---

## 6. Spesifikasi Pola Komponen Kunci (`shadcn-vue`)

### 6.1 Navigation Shell (`AppShell`)
- **Desktop (`>= md`):**
  - Left Sidebar lebar tetap `w-60` (`240px`), background solid `#FFFFFF`, border kanan `1px solid #E3E7E1`.
  - Logo **UangKu** di atas dengan ikon dompet/daun dalam kotak solid `#157A54`.
  - Tombol CTA solid hijau **`+ Catat Transaksi`** menonjol di bagian atas sidebar atau kanan top-bar.
  - Item navigasi aktif: background flat `#EBF5F0`, teks & ikon `#157A54`, `font-medium`. Item non-aktif: teks `#5F6B63`, hover `#F1F3EF`.
- **Mobile (`< md`):**
  - Top bar minimal (`h-14`, `#FFFFFF`, border bawah `1px solid #E3E7E1`) berisi judul halaman & tombol privasi/profil.
  - Bottom Navigation Bar fixed (`#FFFFFF`, border atas `1px solid #E3E7E1`) dengan 5 tab ringkas + tombol aksi `+` solid `#157A54` di sudut kanan bawah (atau tengah) tanpa glow.

### 6.2 Hero Balance Card (Dashboard)
- Kartu putih (`#FFFFFF`, border `1px solid #E3E7E1`) — **bukan** kartu gradient gelap/hijau penuh!
- Di bagian atas: Label *"Saldo Aman Dipakai (Safe-to-Spend)"* + tombol ikon mata (`Eye`/`EyeOff`) untuk menyembunyikan saldo.
- Angka utama `Safe-to-Spend` ukuran `text-3xl sm:text-4xl font-semibold text-primary tabular-nums`.
- Di bawahnya: 2 kotak metrik flat bersebelahan dengan border tipis:
  - **Total Saldo Semua Akun** (`bg-muted/60`, angka `#161B18`)
  - **Total Dana Disisihkan** (`bg-earmark-soft`, angka `#2D5B75`)
- Pembagian visual ini membuat pengguna langsung memahami perbedaan 3 angka tersebut tanpa terasa ramai.

### 6.3 Account Card (Halaman Akun & Sisihan)
- Header: Ikon tipe akun (dalam kotak lembut `bg-muted`), nama akun, tipe badge, dan saldo aktual.
- **Segmented Balance Bar (Flat 2-Segment):** 1 bar horizontal `h-2 rounded-full` yang menampilkan proporsi warna **Slate Blue (`#2D5B75`)** untuk *Dana Disisihkan* dan **Forest Green (`#157A54`)** untuk *Safe-to-Spend*.
- Sub-section datar menampilkan daftar *Earmarks* (mis. `Mahar · Rp2.000.000`) dan tombol ringan `+ Sisihkan`.

### 6.4 Safe-to-Spend Guardrail (`AlertDialog`)
- Ikon `ShieldAlert` dalam lingkaran flat `#FEF7EB` (teks `#B4690E`).
- Ringkasan angka dalam kotak flat `#FEF7EB` dengan border `#F3D9A4`:
  - Saldo Aman Saat Ini · Nominal Pengeluaran · **Dana Sisihan Terpakai (`Rp500.000`)**.
- Hirarki tombol dirancang protektif: tombol **`Batal`** memakai varian `default` / `outline` yang jelas dan nyaman diklik, sedangkan **`Tetap Lanjutkan`** memakai varian `destructive` / `amber` sebagai konfirmasi sadar.

### 6.5 Goal Action Simulator (`ActionSimulatorPanel`)
- 2 kartu opsi otomatis (*Tambah Pemasukan* vs *Tekan Pengeluaran*) dengan border `1px`, bersih, tanpa hiasan berlebih.
- Panel *What-If Simulator* memakai komponen `Slider` `shadcn-vue` dengan track `#E3E7E1` dan range fill solid `#157A54`.
- Kotak hasil proyeksi berubah secara instan menggunakan soft background:
  - Tercapai tepat waktu / lebih cepat → `bg-primary-soft` (`#EBF5F0`)
  - Masih terlambat / belum cukup → `bg-warning-soft` (`#FEF7EB`)

---

## 7. Aturan Mobile-First Approach (Wajib)

Karena pencatatan keuangan pribadi paling sering dilakukan dari ponsel sesaat setelah bertransaksi, **layar mobile (`360px–390px`) adalah warga kelas satu (*primary viewport*)**, bukan versi turunan dari desktop.

### 7.1 Prinsip Penulisan Layout & CSS (Progressive Enhancement)
- **Base Style = Mobile:** Semua kelas Tailwind tanpa prefix (`flex-col`, `grid-cols-1`, `px-4`, `text-sm`) **wajib** ditujukan untuk layar ponsel.
- **Scale Up secara Progresif:** Penambahan kolom, sidebar, dan whitespace lebih luas hanya ditambahkan memakai breakpoint naik (`sm:640px`, `md:768px`, `lg:1024px`, `xl:1280px`). Dilarang menulis pola desktop-first yang menimpa balik dengan kelas bertumpuk.
- **Zero Horizontal Overflow:** Halaman tidak boleh pernah memunculkan *horizontal scroll* pada viewport `360px` (`overflow-x-hidden` tidak boleh dipakai untuk menyembunyikan bug layout; komponen itu sendiri harus benar-benar pas). Daftar strip horizontal (mis. daftar akun cepat di Dashboard) harus menggunakan container scroll lokal (`overflow-x-auto snap-x`).

### 7.2 Ergonomi Ibu Jari (*Thumb-Zone*) & Touch Target
- **Minimum Touch Target `44x44px` (`min-h-11 min-w-11`):** Seluruh tombol aksi, item Bottom Nav, tombol edit/hapus, checkbox, dan trigger filter wajib mudah disentuh ibu jari tanpa salah klik.
- **Aksi Paling Sering di Area Bawah:** Navigasi utama (Bottom Nav) dan tombol `+ Catat Transaksi` berada di zona jangkauan ibu jari bawah layar mobile.
- **Bottom Sheet / Drawer di Mobile vs Dialog di Desktop:** Form cepat seperti *Quick-Add Transaksi*, *Tambah Earmark*, dan *Filter Transaksi* tampil sebagai **Bottom Sheet / Drawer** (muncul dari bawah) di mobile agar dekat dengan ibu jari, dan sebagai centered `Dialog` di `md:` ke atas.

### 7.3 Optimasi Input & Viewport Mobile
- **Keyboard Angka Otomatis (`inputmode="numeric"`):** Semua input nominal Rupiah **wajib** menyertakan `inputmode="numeric"` (dan `pattern="[0-9]*"`) agar keypad angka langsung terbuka di Android/iOS.
- **Cegah Auto-Zoom iOS:** Ukuran font seluruh `<input>`, `<select>`, dan `<textarea>` di mobile minimal `16px` (`text-base sm:text-sm`) agar Safari iOS tidak melakukan zoom otomatis saat input difokuskan.
- **Dynamic Viewport & Safe Area:**
  - Gunakan `min-h-dvh` (bukan `h-screen`) agar tinggi halaman tidak terpotong address bar browser mobile.
  - Konten utama wajib memiliki `pb-24 md:pb-8` agar kartu terbawah tidak tertutup Bottom Navigation & FAB.
  - Bottom Navigation wajib menghormati notch/gesture bar bawah (`pb-[env(safe-area-inset-bottom)]`).

### 7.4 Pola Data Mobile (No Cramped Tables)
- **Dilarang memakai tabel HTML lebar banyak kolom di mobile.**
- Riwayat transaksi, daftar budget, dan daftar akun wajib tampil sebagai **Stacked List / Compact Card** di mobile (maksimal 2 baris informasi per item + nominal rata kanan dengan `tabular-nums`), dan baru melebar menjadi multi-kolom atau tabel bersih pada `md:`/`lg:`.

### 7.5 Tabel Breakpoint Standar UangKu

| Viewport | Prefix Tailwind | Navigasi | Grid Konten | Modal / Form |
|---|---|---|---|---|
| **Mobile (Default)** | *(tanpa prefix)* `360px–639px` | Top Header + Fixed Bottom Nav + FAB `+` | 1 kolom (`grid-cols-1`), padding `px-4` | Bottom Sheet / Drawer |
| **Large Mobile / Phablet** | `sm:` (`>= 640px`) | Tetap Bottom Nav | 1–2 kolom untuk kartu metrik kecil | Bottom Sheet / Compact Dialog |
| **Tablet / Desktop** | `md:` (`>= 768px`) | Left Sidebar (`w-60`) + tombol `+ Catat` | 2 kolom / Bento Grid, padding `px-6` | Centered `Dialog` |
| **Wide Desktop** | `lg:` (`>= 1024px`) | Left Sidebar (`w-60`), `max-w-6xl` | 12-col Bento Grid (Dashboard) / 3-col cards | Centered `Dialog` |

---

## 8. Checklist Kepatuhan Design System & Mobile-First

Setiap PR / penyelesaian Spec (`presentation/`) wajib lolos pemeriksaan berikut:
- [ ] Nol penggunaan `gradient` di seluruh CSS dan template Vue.
- [ ] Nol efek neon/glow atau dark-mode default.
- [ ] Semua warna menggunakan CSS variables / semantic classes yang terdefinisi di `src/assets/index.css`.
- [ ] Semua angka Rupiah, persentase, dan angka tanggal memakai `tabular-nums`.
- [ ] Seluruh ikon menggunakan `lucide-vue-next` dengan stroke konsisten.
- [ ] **Mobile-First Verified:** Dibangun dari viewport `360px`–`375px` tanpa horizontal overflow, touch target ≥ `44px`, `inputmode="numeric"` pada input nominal, `text-base` pada input mobile (anti iOS zoom), `min-h-dvh`, dan tidak tertutup Bottom Nav (`pb-24 md:pb-8`).
