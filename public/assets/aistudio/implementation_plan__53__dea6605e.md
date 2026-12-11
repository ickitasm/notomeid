# Sistem Achievement 10 Lencana & Kuota Unggah 24 Jam Notomedia

Menambahkan sistem pencapaian (*Achievement*) real-time berisi 10 lencana lengkap dengan daftar baris rapat, halaman detail lencana tunggal, manajemen hingga 3 emblem terpasang di profil, serta sistem pembatasan kuota unggah 10 postingan per 24 jam dengan indikator header dan pencegahan otomatis tanpa migrasi tabel SQL baru di Supabase.

---

## User Review & Critical Decisions

> [!IMPORTANT] Keputusan yang Dikonfirmasi Pengguna (Phase 1)
> Seluruh preferensi interaksi berikut telah dikonfirmasi dan akan diterapkan langsung pada implementasi:

- **Aturan Lencana Bawaan `Notomee`**: Lencana `Notomee` aktif secara default pada akun baru/belum dikustomisasi, dan **boleh dilepas atau diganti** bebas dalam batas maksimal **3/3** emblem pencapaian (akun Primary Admin tetap mempertahankan emblem perisai Admin-nya secara terpisah).
- **Interaksi Emblem di Profil Utama**: Mengetuk emblem pencapaian yang terpasang di sebelah kanan nama tampilan pada halaman Profil utama akan **membuka popover** berisi nama dan deskripsi lencana tersebut.
- **Format Perkiraan Reset Kuota 24 Jam**: Saat kuota `10/10` habis, pesan toast mengambang di pojok kanan atas menampilkan **sisa waktu hitung mundur** (contoh: *"Batas 10 postingan per 24 jam tercapai. Kuota berikutnya tersedia dalam 3 jam 15 menit lagi."*).

---

## 1. Overview & Core Concept

- **What It Does**:
  1. **Sistem Achievement (10 Lencana)**: Menghitung progres 10 lencana komunitas secara otomatis dan real-time dari data profil, unggahan, apresiasi (like), dan komentar nyata milik pengguna yang sedang dilihat (baik Profil Saya maupun profil anggota lain). Pengguna dapat membuka daftar seluruh lencana, melihat detail tiap lencana, dan memasang maksimal 3 lencana yang telah terbuka di sebelah kanan nama tampilan profilnya.
  2. **Sistem Kuota Unggah 10/24 Jam**: Membatasi unggahan Media maupun Note maksimal 10 kali dalam jendela 24 jam bergulir (*rolling 24 hours*) untuk seluruh anggota tanpa terkecuali (termasuk Primary Admin), disertai indikator teks polos di pojok kanan atas header dan pemblokiran tombol `+` serta `Terbitkan` dengan notifikasi toast informatif saat kuota penuh.
- **Target Audience / Persona**: Seluruh anggota aktif dan Primary Admin di portal komunitas Notomedia.
- **Key Value**: Memberikan dorongan partisipasi yang adil dan terukur melalui progres lencana transparan, personalisasi identitas profil lewat emblem pilihan, sekaligus menjaga kualitas linimasa komunitas agar bebas spam.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Alur Daftar 10 Lencana (`Achievement List`)**:
   - Dari halaman Profil (sendiri atau anggota lain), mengetuk tombol **Achievement** membuka daftar ke-10 lencana mulai dari baris paling atas (tanpa banner ringkasan berlebihan).
   - Urutan lencana:
     1. **Notomee** *(ikon centang terverifikasi)* — Otomatis terbuka (`1/1`) setelah akun aktif di Notomedia.
     2. **First Note** *(ikon balok kayu tunggal / log)* — Mengunggah minimal `1` postingan (Media/Note).
     3. **Socinote** *(ikon rumput / sprout)* — Memberikan total `5x` like atau komentar pada postingan anggota lain (tidak menghitung postingan sendiri maupun vote polling).
     4. **Apprenote** *(ikon jamur)* — Menerima total `5x` apresiasi (like) pada postingan miliknya.
     5. **Fednote** *(ikon padi / wheat)* — Menerima total `5x` komentar pada postingan miliknya (tidak menghitung vote polling).
     6. **Highnote** *(ikon semut)* — Menerima total `25x` apresiasi (like) pada postingan miliknya.
     7. **Highnotees** *(ikon burung)* — Menerima total `25x` komentar pada postingan miliknya (tidak menghitung vote polling).
     8. **Note Bucket** *(ikon lampu / lightbulb)* — Mengunggah total `50x` postingan jenis apa pun.
     9. **Note Factory** *(ikon kertas berserakan / files)* — Mengunggah total `250x` postingan jenis apa pun.
     10. **The Editor** *(ikon komputer / monitor)* — Mengunggah total `500x` postingan jenis apa pun.
   - Seluruh 10 baris disusun menempel rapat vertikal (`divide-y`, tanpa celah/kartu terpisah). Tiap baris menampilkan ikon emblem berukuran cukup besar di kiri, judul lencana, dan *progress bar* visual yang langsung menunjukkan progres capaian.

2. **Alur Halaman Detail Lencana Tunggal (`Badge Detail View`)**:
   - Mengetuk salah satu baris membuka tampilan detail vertikal khusus lencana tersebut:
     - **Bagian Atas**: *Progress bar* visual lengkap untuk lencana tersebut.
     - **Bagian Tengah**: Ilustrasi/ikon emblem berukuran besar, judul lencana, dan deskripsi lengkap cara memperoleh lencana.
     - **Tepat di Bawah Deskripsi**: Teks status angka capaian saat ini (mis. *"Sudah menerima 3 dari 5 apresiasi"* atau *"Tercapai — 12 apresiasi diterima"*).
     - **Tombol Gunakan / Terpasang** *(khusus pemilik profil)*: Disembunyikan saat melihat profil anggota lain. Menampilkan indikator kuota seperti `Terpasang (2/3)`. Jika lencana belum terbuka, tombol tampil nonaktif/terkunci; jika sudah terbuka, pemilik dapat menekan **Gunakan** atau **Lepas** untuk memasang/melepas emblem di sebelah kanan nama profil (maksimal 3 emblem sekaligus).
     - **Tombol Kembali Mengambang**: Khusus saat halaman detail lencana tunggal ini terbuka, tombol bulat mengambang **Kembali** (`ArrowLeft`) tampil di sisi kanan tepat di atas tombol `+` mengambang (mengikuti tema aktif).

3. **Alur Emblem Profil & Popover**:
   - Pada halaman Profil utama (baik milik sendiri maupun saat dikunjungi anggota lain), maksimal 3 emblem terpasang tampil tepat di sebelah kanan `displayName` (plus emblem perisai Admin bagi Primary Admin).
   - Mengetuk emblem tersebut memunculkan popover interaktif berisi ikon, judul, dan deskripsi lencana.

4. **Alur Kuota Unggah 24 Jam (`0/10` – `10/10`)**:
   - Pojok kanan atas bilah header portal menampilkan angka kuota teks polos (contoh: `4/10`) dengan tipografi `DM Sans tabular-nums` tanpa kotak, border, atau latar kapsul.
   - Warna normal sekunder pada `0/10` hingga `9/10`, dan otomatis berubah menjadi kuning (`text-amber-500` di mode terang, `text-amber-400` di mode gelap) saat menyentuh `10/10`.
   - Mengetuk tombol `+` (atau CTA Buat Media) maupun tombol `Terbitkan` saat `10/10` akan dicegat dengan toast notifikasi di pojok kanan atas yang menyatakan batas 10 postingan dalam 24 jam telah tercapai beserta perkiraan sisa waktu hitung mundur hingga slot kuota berikutnya terbuka.

### Visual Identity & Theme

- **Aesthetic Direction**: Minimalis editorial hangat (Warm Paper Light) & kontras tinggi bersih (Instagram Dark Mode) yang konsisten dengan komponen Notomedia lainnya.
- **Color Palette & Mood**:
  - *Mode Terang*: Kanvas `#FAF7F2`, permukaan `#FFFDF9`, garis pemisah `#D9CEBF`, teks utama `#2B241E`, teks sekunder `#6F645A`, aksen utama `#C85A32`, indikator kuota penuh `text-amber-500`.
  - *Mode Gelap*: Kanvas `#000000`, permukaan `#121212`, garis pemisah `#262626`, teks utama `#F5F5F5`, teks sekunder `#A8A8A8`, aksen utama `#C85A32`, indikator kuota penuh `text-amber-400`.
- **Typography & Hierarchy**: Seluruh elemen menggunakan `DM Sans` (`font-sans`) dengan `tabular-nums` untuk rasio progres lencana, kuota `Terpasang (x/3)`, dan indikator header `0/10`.
- **Component Styling & Layout**: Garis pemisah tipis rata pinggir (`divide-y`) tanpa kartu berjarak pada daftar Achievement, tombol sentuh minimal `44px`, dan tombol bulat mengambang `ArrowLeft` tepat di atas tombol `+` pada kolom `max-w-[680px]`.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Sinkronisasi Pilihan Emblem via Metadata Tersembunyi di Kolom `bio`**
  - *Chosen Approach*: Menyimpan hingga 3 kode lencana terpasang sebagai akhiran ringkas `[[badges:...]]` pada kolom `bio` di tabel `social_profiles`, lalu menyaring penanda ini setiap kali bio ditampilkan atau diedit.
  - *Why*: Memenuhi syarat tanpa migrasi SQL agar pilihan emblem langsung tersinkronisasi dan terlihat di profil ketika anggota lain mengunjungi akun tersebut. Karena kolom `bio` pada skema memiliki batas panjang `<= 140` karakter, penggunaan kode lencana ringkas menjaga panjang gabungan teks bio dan metadata tetap aman di bawah batas database.
  - *Alternatives Considered*: Menggunakan `localStorage` saja ditolak karena tidak akan terlihat oleh pengguna lain saat membuka profil anggota tersebut.

- **Decision 2: Perhitungan Progres Achievement Akurat dari Agregat Tabel Sosial**
  - *Chosen Approach*: Mengambil metrik agregat langsung untuk `targetUserId` (jumlah total postingan di `social_posts`, apresiasi diterima di `social_likes`, komentar diterima non-polling di `social_comments`, serta interaksi like/komentar ke postingan anggota lain) saat profil atau halaman Achievement dibuka.
  - *Why*: Linimasa Feed memakai paginasi bertahap (`10` item per muat), sehingga menghitung dari state Feed yang baru termuat akan tidak akurat untuk pengguna dengan puluhan/ratusan postingan atau untuk lencana `Socinote` (interaksi pada postingan orang lain).
  - *Alternatives Considered*: Menghitung hanya dari 10–30 postingan yang termuat di state UI akan membuat lencana seperti `Note Bucket` (`50`), `Note Factory` (`250`), `The Editor` (`500`), dan `Socinote` gagal tercapai.

- **Decision 3: Penegakan Kuota 24 Jam dengan Gabungan Sumber Cloud + Log Stempel Waktu Lokal**
  - *Chosen Approach*: Menghitung unggahan 24 jam terakhir dari dua sumber sekaligus—kueri `social_posts` milik pengguna dalam 24 jam terakhir dan daftar stempel waktu unggahan lokal pengguna di `localStorage`—lalu mengambil jumlah maksimumnya serta stempel waktu tertua dalam jendela 24 jam untuk menghitung mundur waktu reset.
  - *Why*: Mencegah celah penghapusan postingan untuk mengulang kuota (karena stempel waktu lokal tetap mencatat unggahan yang sudah dihapus) sekaligus tetap akurat lintas perangkat berkat sinkronisasi `social_posts`.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Portal Notomedia                             │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ Header Penuh: [Brand Notomedia]          [Kuota Teks: 0/10]    │  │
│  └────────────────────────────────────────────────────────────────┘  │
│                                  │                                   │
│           ┌──────────────────────┴──────────────────────┐            │
│           ▼                                             ▼            │
│  ┌─────────────────────┐                     ┌────────────────────┐  │
│  │ Hook Data & Logika  │◄───────────────────►│  Codec Metadata &  │  │
│  │ - Metrik 10 Lencana │                     │  Katalog Lencana   │  │
│  │ - Kuota 24 Jam      │                     │  - 10 Definisi     │  │
│  │ - Simpan Emblem Bio │                     │  - Parse [[badges]]│  │
│  └────────┬────────────┘                     └────────────────────┘  │
│           │                                                          │
│           ▼                                                          │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ Tampilan Profil Utama (max-w-[680px])                          │  │
│  │  ├─ Identitas + Hingga 3 Emblem Terpasang (Popover) + Admin    │  │
│  │  ├─ Halaman Edit Profil (Bio bersih tanpa tag [[badges:...]])  │  │
│  │  └─ Sub-halaman Achievement:                                   │  │
│  │      ├─ Mode Daftar: 10 Baris Rapat (Ikon, Judul, Progress)    │  │
│  │      └─ Mode Detail: Progress Atas, Ikon+Info+Angka, Gunakan   │  │
│  │                      + Tombol Kembali Mengambang di atas [+]   │  │
│  └────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Katalog 10 Lencana (`AchievementDefinition`)**: Menyimpan `id`, kode ringkas untuk serialisasi, `title`, `description`, `target`, jenis metrik (`account_active`, `posts_uploaded`, `external_interactions`, `likes_received`, `comments_received`), serta teks format status capaian.
- **Metrik Pengguna (`SocialAchievementMetrics`)**: `{ postsUploaded, externalInteractions, likesReceived, commentsReceived }` dihitung real-time berdasarkan `targetUserId` (pemilik atau anggota yang dikunjungi) dengan mengecualikan baris `[[pollvote:...]]` dari hitungan komentar.
- **Metadata Emblem Terpasang**: Diserialisasikan di akhir kolom `bio` pada `social_profiles` dalam format `[[badges:...]]`. Jika penanda belum ada, nilai default adalah `['notomee']`. Penanda selalu disaring dari teks bio yang tampil maupun editor bio, dan panjang teks bio dijaga agar gabungan bio + penanda tidak melebihi batas kolom `140` karakter.
- **Kuota 24 Jam**: Array stempel waktu epoch unggahan dalam 24 jam terakhir hasil gabungan `social_posts` milik pengguna dan penyimpanan lokal per akun, menghasilkan `quotaUsed` (`0..10`), `isQuotaReached`, dan `nextQuotaResetMs` untuk teks hitung mundur pada toast.

### Interactive Component & State Mapping

- **Header Kuota & Pencegahan `+` / `Terbitkan`**:
  - Mengetuk `+` ketika `quotaUsed >= 10` langsung memicu toast peringatan dengan sisa waktu reset tanpa membuka form `Buat Media`.
  - Mengetuk `Terbitkan` memvalidasi ulang kuota 24 jam secara real-time sebelum mengunggah gambar atau menyisipkan baris ke `social_posts`.
- **Navigasi Profil & Achievement**:
  - Membuka Achievement dari Profil Saya maupun Profil Anggota memicu pemuatan metrik aktual akun terkait.
  - Mengetuk salah satu dari 10 baris lencana menetapkan `selectedBadgeId` dan memindahkan tampilan ke halaman detail lencana tunggal serta memunculkan tombol bulat mengambang `ArrowLeft` tepat di atas tombol `+`.
  - Menekan `ArrowLeft` mengambang saat berada di detail lencana mengembalikan tampilan ke daftar 10 lencana; menekan `← Profil Saya` / `← Kembali ke Profil` mengembalikan ke ringkasan profil utama.
  - Mengetuk `Gunakan` / `Lepas` pada lencana terbuka memperbarui state profil lokal dan langsung menyinkronkan metadata `[[badges:...]]` ke `social_profiles`.
