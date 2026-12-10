# Notomedia — Portal Sosial Editorial di Dalam Notomee

Menambahkan dimensi portal sosial kedua bernama **Notomedia** yang terintegrasi langsung dengan autentikasi undangan, database Supabase, dan modul Catatan pribadi Notomee, dengan perpindahan antar-dimensi sekali klik melalui logo merek di pojok kiri atas.

## User Review & Critical Decisions

> [!IMPORTANT]
> Pilihan interaksi dari tahap klarifikasi telah dikunci sebagai bagian inti rancangan di bawah ini.

- **Simpan ke Catatan (Terkonfirmasi)**: Menekan tombol **Simpan ke Catatan** pada kartu postingan langsung menyimpan kutipan atau isi catatan ke modul Catatan pribadi pengguna (lengkap dengan atribusi penulis dan tag asal) serta menampilkan notifikasi toast konfirmasi tanpa mengganggu alur baca feed.
- **Bingkai Foto Feed (Terkonfirmasi)**: Foto pada postingan ditampilkan mengikuti rasio asli gambar dengan batas tinggi maksimal yang rapi agar potret vertikal tidak mendominasi layar dan foto lanskap tetap proporsional di desktop maupun ponsel.
- **Navigasi & Filter Feed (Terkonfirmasi)**: Bagian atas feed menyediakan filter jenis postingan (**Semua**, **Foto**, **Catatan**), kolom pencarian ringkas, serta tag kategori yang dapat diklik untuk menyaring kiriman.
- **Akses Sosial Eksklusif Anggota Aktif (Rekomendasi Bawaan)**: Seluruh tabel dan bucket penyimpanan Notomedia menerapkan kebijakan Row Level Security berbasis keanggotaan aktif (`is_active_member()`), sehingga hanya anggota whitelist aktif yang dapat membaca, mengunggah foto, memberi apresiasi, atau menulis komentar.

## 1. Overview & Core Concept

- **What It Does**: Notomedia menghadirkan ruang berbagi foto, catatan singkat, kutipan, momen harian, dan ulasan antaranggota whitelist Notomee dalam nuansa editorial kertas hangat yang tenang—tanpa algoritma adiktif atau metrik yang bising.
- **Target Audience / Persona**: Anggota terdaftar Notomee yang ingin berbagi momen visual atau catatan reflektif di lingkungan privat dan tepercaya, serta menyimpan catatan menarik dari sesama anggota langsung ke arsip Catatan pribadi mereka.
- **Key Value**: Penyatuan dua dimensi dalam satu aplikasi yang ringan di perangkat berspesifikasi rendah berkat kompresi gambar WebP sisi klien dan pemuatan bertahap (pagination 10 postingan).

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Perpindahan Dimensi (`Notomee ⇄ Notomedia`)**: Dari ruang kerja Notomee, pengguna mengeklik logo merek di pojok kiri atas (baik pada bilah atas mobile maupun sidebar desktop). Konten utama memudar halus (`opacity` transisi ~200ms) lalu beralih ke dimensi Notomedia tanpa memuat ulang halaman.
  2. **Identitas Merek & Petunjuk Kembali**: Di dalam Notomedia, wordmark kiri atas berubah menjadi **Notomedia** disertai keterangan ringkas di bawah/sampingnya sebagai petunjuk bahwa klik kembali akan mengembalikan pengguna ke **Notomee**.
  3. **Tema Seragam Warm Paper**: Begitu masuk ke Notomedia, tema tampilan otomatis diseragamkan ke palet **Warm Paper** (menyembunyikan sementara tombol pengubah tema di header dan efek salju jika aktif) tanpa mengubah preferensi tema pengguna. Saat kembali ke Notomee, tema pribadi sebelumnya (Warm Paper, Roast Dark, atau Christmas Eve) dipulihkan seketika.
  4. **Eksplorasi Feed & Filter**: Pengguna dapat berpindah antara tab **Beranda Feed** dan **Profil Saya** (serta membuka profil anggota lain saat mengeklik nama/avatar penulis). Di atas feed terdapat bar kontrol **Semua / Foto / Catatan**, input pencarian teks/penulis, dan pilihan tag kategori (`Catatan`, `Kutipan`, `Momen`, `Ulasan`) yang dapat diklik.
  5. **Membuat Postingan (Komposer Ganda)**: Tombol buat kiriman membuka komposer ringan dengan dua mode:
     - **Foto + Catatan**: Memilih foto dari galeri/kamera perangkat, mempratinjau hasil kompresi otomatis di browser, dan menulis caption.
     - **Kartu Catatan Teks**: Menulis pemikiran/kutipan murni dengan satu pilihan tag kategori editorial.
  6. **Interaksi Kartu Postingan**: Setiap kartu menampilkan header penulis (`Nama · @username · waktu`), isi catatan atau foto (`loading="lazy"`, `decoding="async"`), tombol **Apresiasi** dengan jumlah suka, panel **Catatan Balasan** (komentar ringkas inline yang dapat ditambah/dihapus pemiliknya), tombol **Simpan ke Catatan**, dan tombol **Hapus** khusus pemilik postingan.
  7. **Profil Saya & Kustomisasi**: Saat tab Profil dibuka pertama kali, sistem otomatis membuat profil awal di tabel `social_profiles` dari nama dan email akun Google pengguna jika belum tersedia. Pengguna dapat mengubah foto profil (kompresi persegi 256×256 WebP), nama tampilan, `@username` unik (validasi huruf kecil, angka, dan garis bawah), bio maksimal 140 karakter, serta meninjau daftar postingan miliknya sendiri.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Editorial Broadsheet / Monograph Kertas Hangat — menonjolkan ruang kosong yang lega, batas garis halus 1px, dan fokus pada teks serta fotografi tanpa hiasan kapsul atau lencana bertumpuk.
  - *Color Palette & Mood*: Kanvas utama Warm Paper (`#FAF7F2`), permukaan kartu kertas bersih (`#FFFDF9`), batas struktural halus (`#E0D7CB` / `#D9CEBF`), teks utama tinta arang hangat (`#2B241E`), teks sekunder (`#594E44` / `#7B6F63`), dan aksen terakota (`#C85A32`) untuk aksi utama serta penanda aktif.
  - *Typography & Hierarchy*: Menggunakan font global `DM Sans` untuk tajuk editorial, nama pengguna, dan isi catatan (15px–16px nyaman dibaca), serta `JetBrains Mono` dengan `tabular-nums` untuk `@username`, penghitung karakter, angka apresiasi, dan penanda waktu. Metadata kartu memakai teks polos berpemisah titik tengah (`·`) tanpa kotak pil.
  - *Component Styling & Layout*: Sudut tajam terukur `rounded-[2px]` konsisten dengan Notomee, kontrol filter bersegmen bersih, kartu foto menjaga rasio alami dengan batas tinggi aman (`max-h-[72vh] object-contain` di atas latar lembut), dan sasaran sentuh minimal 44×44px di layar mobile.

- **Interactive Feedback & Motion**:
  - Transisi dimensi ~200ms hanya memakai properti kompositor (`opacity`) dengan penghormatan pada `prefers-reduced-motion`.
  - Status proses kompresi gambar dan unggah tampil langsung pada tombol komposer; umpan balik optimistis untuk Apresiasi, Komentar, serta toast konfirmasi saat berhasil menyimpan postingan ke modul Catatan atau memperbarui profil.

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Penyelarasan Tema Non-Destruktif di Dimensi Portal**
  - *Chosen Approach*: Menerapkan mode Warm Paper langsung pada atribut DOM root ketika dimensi aktif adalah `notomedia`, sambil menyimpan utuh preferensi tema pengguna di penyimpanan lokal agar pulih otomatis saat kembali ke `notomee`.
  - *Why*: Menjamin konsistensi visual ruang sosial bagi seluruh pengguna tanpa merusak atau menimpa preferensi Roast Dark maupun Christmas Eve milik pengguna.
  - *Alternatives Considered*: Mengubah state preferensi tema secara permanen saat masuk portal (berisiko merusak tema pilihan pengguna jika tab ditutup sebelum kembali).

- **Decision 2: Kompresi Gambar Klien Sebelum Unggah ke Supabase Storage**
  - *Chosen Approach*: Memproses berkas gambar di browser lewat `<canvas>` HTML5 menjadi `image/webp` kualitas `0.75` (maksimum sisi terpanjang `1080px` untuk foto postingan dan `256×256px` crop tengah untuk avatar) sebelum dikirim ke bucket `social-uploads` pada path `${user.id}/${timestamp}.webp`.
  - *Why*: Menekan ukuran berkas menjadi puluhan hingga ratusan kilobita sehingga sangat cepat diunggah pada koneksi seluler, ringan di RAM ponsel kelas entri, dan menghemat kuota penyimpanan cloud.
  - *Alternatives Considered*: Mengunggah berkas mentah kamera beresolusi tinggi (boros kuota, lambat saat memuat feed, dan berisiko membuat browser mobile kehabisan memori).

- **Decision 3: Paginasi Manual 10 Item Dibandingkan Infinite Scroll**
  - *Chosen Approach*: Memuat 10 postingan terbaru per halaman melalui tombol **Muat lebih banyak**, disertai `loading="lazy"` dan `decoding="async"` pada setiap elemen gambar.
  - *Why*: Menjaga konsumsi memori dan jumlah kueri tetap terkendali di perangkat seluler sekaligus memberi kontrol jelas kepada pengguna.
  - *Alternatives Considered*: Infinite scroll berbasis IntersectionObserver (cenderung menumpuk node DOM dan gambar di memori saat pengguna menggulir jauh).

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    App Shell & Dimension Controller                     │
│  activeDimension: 'notomee' | 'notomedia' (~200ms opacity transition)   │
│  DOM Theme Lock: Warm Paper in Notomedia -> restores user theme on exit │
└───────────────────────────────┬─────────────────────────┬───────────────┘
                                │                         │
            ┌───────────────────▼──────┐       ┌──────────▼────────────────────┐
            │   Notomee Workspace      │       │   Notomedia Social Portal     │
            │  (7 Modules + Notes DB)  │       │  Brand Header: Notomedia ⇄    │
            └───────────────────▲──────┘       │  Views: Feed | Profil Saya    │
                                │              └──────────┬────────────────────┘
                                │                         │
                    Simpan ke Catatan        ┌────────────┴────────────┐
                      (addNote + toast)      ▼                         ▼
                                    ┌─────────────────┐       ┌────────────────┐
                                    │ Post Composer   │       │ Profile Editor │
                                    │ Photo / Note    │       │ 256x256 WebP   │
                                    │ Canvas -> 1080p │       │ @username, Bio │
                                    └────────┬────────┘       └────────┬───────┘
                                             │                         │
                                             ▼                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                 Supabase Client, Storage & RLS Layer                    │
│  Bucket: social-uploads (${user.id}/${timestamp}.webp / avatar.webp)    │
│  Tables: social_profiles ─▶ social_posts ─▶ social_likes / comments     │
│  RLS Guard: auth.uid() ownership + public.is_active_member()            │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - **`social_profiles`**: Menyimpan profil publik internal anggota (`id` merujuk `auth.users(id)`, `username` unik lowercase alfanumerik + underscore, `display_name`, `avatar_url`, `bio` maks 140 karakter, `created_at`, `updated_at`).
  - **`social_posts`**: Menyimpan postingan (`id`, `user_id`, `post_type` bernilai `'photo' | 'note'`, `content`, `image_url`, `image_path`, `note_tag` bernilai `'Catatan' | 'Kutipan' | 'Momen' | 'Ulasan'`, `created_at`, `updated_at`).
  - **`social_likes`**: Menyimpan relasi apresiasi unik per pengguna dan postingan (`post_id`, `user_id`, `created_at`, primary key gabungan `(post_id, user_id)`).
  - **`social_comments`**: Menyimpan balasan singkat (`id`, `post_id`, `user_id`, `content`, `created_at`).
  - **Storage Bucket (`social-uploads`)**: Menyimpan aset gambar terkompresi milik masing-masing pengguna di bawah folder ID pengguna (`${user.id}/...`).

- **Interactive Component & State Mapping**:
  - **Perpindahan Logo Kiri Atas**: Klik tombol logo memicu animasi fade-out singkat, mengganti `activeDimension`, lalu fade-in ke portal target; di desktop dan mobile, tombol tema header disembunyikan saat `activeDimension === 'notomedia'`.
  - **Inisialisasi Profil Otomatis**: Hook data sosial memeriksa `social_profiles` untuk `user.id` aktif; jika belum ada, otomatis menyisipkan baris awal menggunakan nama tampilan dan prefix email Google yang dibersihkan menjadi kandidat `@username` unik.
  - **Komposer Foto & Catatan**: Validasi tipe berkas gambar -> kompresi `<canvas>` ke `Blob` WebP -> unggah ke Supabase Storage -> dapatkan URL publik/terotorisasi -> simpan baris ke `social_posts` dan sisipkan ke puncak daftar feed.
  - **Feed & Paginasi**: Kueri rentang `.range(offset, offset + 9)` yang menggabungkan `social_profiles`, `social_likes`, dan `social_comments`, dilengkapi filter sisi klien maupun kueri tab (`Semua`, `Foto`, `Catatan`), pencarian, serta klik tag untuk memfilter atau reset filter.
  - **Hapus Postingan**: Pemilik postingan dapat menghapus kiriman dari `social_posts` sekaligus membersihkan objek fotonya dari bucket `social-uploads`.
  - **Simpan ke Catatan**: Memanggil aksi penambahan catatan Notomee (`addNote`) dengan judul turunan dari kategori/penulis, isi postingan (plus tautan atau keterangan foto bila ada), tag asal, serta menampilkan toast konfirmasi di layar.

- **Security & Data Protection Highlights**:
  - Seluruh tabel sosial (`social_profiles`, `social_posts`, `social_likes`, `social_comments`) dan bucket `social-uploads` dikunci dengan Row Level Security sehingga hanya anggota whitelist aktif (`is_active_member()`) yang dapat membaca, sementara penulisan/penghapusan hanya diizinkan untuk baris dan folder milik `auth.uid()` pengguna sendiri.
  - Berkas yang dipilih pengguna divalidasi jenis gambarnya sebelum diproses ulang lewat `<canvas>`, dan tautan gambar yang dirender dibatasi hanya dari sumber terpercaya/skema aman (`https:` atau pratinjau blob lokal).
  - Seluruh isi catatan, bio, dan komentar dirender melalui pengikatan teks aman React tanpa injeksi HTML mentah, serta skrip migrasi SQL di berkas skema dan Panel Admin tetap menjaga prinsip *idempotent* (`IF NOT EXISTS` / `DROP POLICY IF EXISTS`).
