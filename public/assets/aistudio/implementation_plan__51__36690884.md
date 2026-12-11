# Pembaruan Profil, Tipografi DM Sans, Identitas @username, dan Tema Independen Notomedia

Pembaruan ini melengkapi interaksi tap-to-refresh pada tab **Profil Saya**, menyeragamkan tampilan identitas sosial menjadi `@username` di luar halaman profil, mengganti seluruh tipografi portal Notomedia ke **DM Sans**, serta menghadirkan bar aksi menempel di bawah kartu profil dengan sub-halaman **Edit Profil**, **Achievement**, dan sakelar **Dark / Light Mode** ala Instagram yang tersimpan independen dari Notomee.

## User Review & Critical Decisions

> [!IMPORTANT]
> Seluruh preferensi tata letak dan interaksi di bawah ini telah dikonfirmasi dan siap diterapkan tanpa migrasi tabel baru di Supabase:

- **Bar Kartu Profil Anggota Lain**: Saat membuka profil anggota lain, bar menempel di bagian bawah kartu profil tetap menampilkan tombol **Achievement** (sedangkan pada **Profil Saya** tampil lengkap 3 kolom sejajar: **Edit Profil | Achievement | Mode Gelap/Terang**).
- **Empty State Sub-View Achievement**: Menampilkan pesan kosong rapi bahwa fitur pencapaian segera hadir disertai tombol kembali `← Profil Saya`.
- **Label Sakelar Tema**: Menggunakan ikon bulan/matahari disertai teks **Mode Gelap** (saat terang) atau **Mode Terang** (saat gelap).

---

## 1. Overview & Core Concept

- **What It Does**: Menyatukan ergonomi penyegaran 3 tab navigasi (**Feed | Inbox | Profil Saya**), menyederhanakan identitas publik pada arus sosial menjadi `@username` saja dengan tipografi **DM Sans** yang seragam, serta memindahkan fitur kelola profil, pencapaian, dan pergantian mode gelap/terang ke bar aksi terpadu di bawah kartu profil.
- **Target Audience**: Anggota komunitas privat dan Primary Admin di portal Notomedia pada mobile, tablet, maupun desktop.
- **Key Value**: Tampilan baca di Feed, komentar, dan Inbox terasa jauh lebih bersih tanpa campuran dua jenis huruf, sementara pengguna dapat beralih ke Dark Mode pekat ala Instagram secara instan tanpa memengaruhi pengaturan tema pribadi mereka di ruang kerja Notomee.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Tap-to-Refresh Tab Profil Saya**
   - Mengetuk tab **Profil Saya** saat sedang berada di tab lain atau sedang membuka profil anggota lain (maupun sub-halaman Edit Profil / Achievement) akan membawa pengguna kembali ke profil miliknya sendiri dan menggulir ke atas.
   - Mengetuk tab **Profil Saya** saat sudah berada aktif di profil sendiri memicu sinkronisasi profil & arsip postingan langsung disertai indikator muat halus dan gulir mulus ke puncak halaman.
2. **Tampilan `@username` di Feed, Komentar & Inbox**
   - Header kartu postingan di Feed & arsip profil, daftar komentar & balasan di dalam bottom sheet komentar, serta daftar aktivitas di Inbox hanya menampilkan `@username` (tanpa nama tampilan lengkap/nickname).
   - Nama tampilan (`displayName`) tetap ditampilkan bersama `@username`, bio, dan emblem status khusus di dalam halaman **Profil**.
3. **Penyeragaman Tipografi DM Sans (`font-sans`)**
   - Seluruh elemen teks Notomedia—termasuk `@username`, chip kategori, angka apresiasi dan komentar, stempel waktu, statistik profil, filter, dan dialog komposer—menggunakan huruf utama **DM Sans** dengan perataan angka `tabular-nums` agar nyaman dibaca tanpa gaya monospace.
4. **Bar 3 Kolom Menempel di Kartu Profil & Sub-View Terdedikasi**
   - Tombol *Edit Profil* di dalam kartu identitas dihapus dan diganti dengan bar menempel langsung di sisi bawah kartu (menyatu via garis `border-t` dan `divide-x`):
     - **Edit Profil**: Membuka sub-halaman khusus di dalam portal untuk mengubah foto profil, nama tampilan, `@username`, dan bio, dilengkapi tombol kembali `← Profil Saya`.
     - **Achievement**: Membuka sub-halaman pencapaian dengan tombol kembali `← Profil Saya` dan tampilan kosong rapi bahwa daftar pencapaian segera hadir.
     - **Mode Gelap / Mode Terang**: Sakelar instan yang mengubah tema Notomedia antara *Light Mode* (Warm Paper `#FAF7F2` / `#FFFDF9`) dan *Dark Mode* standar Instagram (`#000000` latar utama, `#121212` kartu/navigasi/panel, `#262626` garis batas, `#F5F5F5` teks utama, `#A8A8A8` teks sekunder, `#C85A32` aksen terakota) dan tersimpan independen di `localStorage`.

### Visual Identity & Theme

- **Light Mode (Default)**: Tetap mempertahankan nuansa *Warm Paper* editorial (`#FAF7F2` kanvas, `#FFFDF9` kartu, `#D9CEBF` garis batas, `#2B241E` teks utama, `#C85A32` terakota).
- **Dark Mode (Instagram Standard)**: Latar kanvas utama `#000000`, permukaan kartu, header, bilah navigasi bawah, modal komposer, serta bottom sheet komentar `#121212`, garis batas vertikal & pemisah `#262626`, teks utama `#F5F5F5`, teks sekunder `#A8A8A8`, dan tombol utama `#C85A32`.

---

## 3. Key Product Decisions & Trade-Offs

- **Isolasi Tema Notomedia via State & Context Khusus Portal**:
  - *Chosen Approach*: Menyimpan preferensi tema Notomedia pada kunci `localStorage` tersendiri dan meneruskannya ke seluruh tampilan portal, bottom sheet komentar, komposer, modal hapus, serta *popover* emblem status tanpa menyentuh kelas `.dark` root Notomee.
  - *Why*: Menjamin pengguna bisa memakai *Dark Mode* `#000000` di Notomedia sambil tetap memakai tema *Warm Paper* atau *Christmas Eve* di Notomee secara terpisah tanpa saling menimpa.
- **Override Lokal `.tabular-nums` di Dalam Portal**:
  - *Chosen Approach*: Memastikan kelas penunjang `tabular-nums` di dalam kontainer portal tetap mewarisi `DM Sans` alih-alih font monospace global yang dipakai tabel angka Notomee.
  - *Why*: Menjaga angka penghitung apresiasi, komentar, dan statistik profil tetap sejajar rapi sambil sepenuhnya menghilangkan kemunculan huruf monospace di Notomedia.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌───────────────────────────────────────────────────────────────────────────┐
│                 NotomediaPortalView (Theme: Warm Light / IG Dark)         │
│  - Menyimpan `notomediaTheme` independen di localStorage                  │
│  - `portalTab`: feed | inbox | profile (+ tap-to-refresh pd tab aktif)    │
│  - Mengalirkan `isDark` ke Header, Feed, Inbox, Sheet Komentar, & Profil  │
└───────────┬──────────────────────────┬───────────────────────────┬────────┘
            │                          │                           │
            ▼                          ▼                           ▼
┌─────────────────────┐    ┌─────────────────────┐     ┌────────────────────┐
│  PostCard & Sheet   │    │ NotomediaInboxView  │     │ SocialProfileView  │
│ - @username saja    │    │ - @username saja    │     │ - Sub-view state:  │
│ - DM Sans seragam   │    │ - DM Sans seragam   │     │   overview | edit  │
└─────────────────────┘    └─────────────────────┘     │   | achievement    │
                                                       │ - Bar menempel:    │
                                                       │   Edit|Achv|Tema   │
                                                       └────────────────────┘
```

### Interactive Component & State Mapping

- **Sub-View Profil & Reset Navigasi**: Menekan **Edit Profil** atau **Achievement** mengubah mode tampilan di dalam halaman profil (`overview` → `edit` / `achievement`). Mengetuk `← Profil Saya` atau mengetuk tab **Profil Saya** di bilah bawah mengembalikan tampilan ke `overview`.
- **Sinkronisasi Tema ke Modal & Popover**: Komponen overlay portal (bottom sheet komentar, komposer postingan, konfirmasi hapus, dan gelembung *infohint* emblem status) menerima status tema Notomedia agar tampilan gelap `#121212` tetap seragam hingga ke dialog dan tooltip mengambang.
