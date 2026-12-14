/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppLogPortal, ToCenterPageId } from '../../types';

export interface ToCenterPageMeta {
  id: ToCenterPageId;
  label: string;
  accent: string;
  border: string;
  subtitle: string;
  stepNumber: number;
}

export const TO_CENTER_PAGES: ToCenterPageMeta[] = [
  {
    id: 'qna',
    label: 'QnA',
    accent: '#6366F1',
    border: '#4F46E5',
    subtitle: 'Jawaban singkat dan jelas untuk pertanyaan yang paling sering muncul',
    stepNumber: 1,
  },
  {
    id: 'guide',
    label: 'User Guide',
    accent: '#5B7A58',
    border: '#476244',
    subtitle: 'Panduan langkah demi langkah memakai setiap fitur dengan mudah',
    stepNumber: 2,
  },
  {
    id: 'privacy',
    label: 'Privacy Policy',
    accent: '#D97706',
    border: '#B45309',
    subtitle: 'Bagaimana akun, catatan pribadi, dan privasi Anda dijaga dengan aman',
    stepNumber: 3,
  },
  {
    id: 'log',
    label: 'Log',
    accent: '#C85A32',
    border: '#A84824',
    subtitle: 'Riwayat pembaruan fitur, perbaikan, tampilan, dan keamanan sistem',
    stepNumber: 4,
  },
  {
    id: 'feedback',
    label: 'Feedback',
    accent: '#9333EA',
    border: '#7E22CE',
    subtitle: 'Kirim laporan kendala, saran fitur, atau pertanyaan langsung ke Admin',
    stepNumber: 5,
  },
];

export interface QnaEntry {
  id: string;
  question: string;
  answer: string[];
}

export const QNA_DATA: Record<AppLogPortal, QnaEntry[]> = {
  notomee: [
    {
      id: 'qna-notomee-1',
      question: 'Apa saja modul bawaan di Notomee dan bagaimana cara menambah modul lainnya?',
      answer: [
        'Notomee dirancang tenang dengan 5 modul utama bawaan yang langsung tampil di navigasi awal: Catatan (beserta catatan kaki/footnotes), Kalender terpadu, Film & Serial TV, Nutrisi harian, dan Kesehatan Hewan peliharaan.',
        'Jika Anda membutuhkan ruang ekstra, Anda dapat mengaktifkan 3 modul tambahan—yaitu Jurnal Mimpi, Music Vault, dan Olahraga (pencatatan manual maupun pelacakan rute GPS)—kapan saja melalui menu Profil > Pengaturan > Modul Aktif.',
      ],
    },
    {
      id: 'qna-notomee-2',
      question: 'Bagaimana cara mengaktifkan notifikasi layar bawaan (Web Push) untuk pengingat?',
      answer: [
        'Anda dapat mengaktifkan notifikasi layar bawaan browser (Web Push) melalui ikon Kotak Masuk di menu profil (atau bagian pengaturan notifikasi di dalamnya) dengan menyetujui izin notifikasi browser.',
        'Setelah aktif, pengingat jadwal Kalender dan notifikasi interaksi Notomedia akan muncul langsung di layar HP atau desktop Anda tanpa memerlukan aplikasi bot eksternal. Untuk pengguna iPhone/iPad, tambahkan Notomee ke Layar Utama (Add to Home Screen) terlebih dahulu agar Web Push iOS berfungsi penuh.',
      ],
    },
    {
      id: 'qna-notomee-3',
      question: 'Bagaimana navigasi kembali dari halaman formulir penuh dan mode baca?',
      answer: [
        'Saat Anda membuka mode baca catatan, formulir tambah/edit di modul mana pun, atau halaman Pengaturan, tersedia tombol kembali bundar seragam di pojok kanan bawah layar agar mudah dijangkau satu tangan.',
      ],
    },
    {
      id: 'qna-notomee-4',
      question: 'Bagaimana data saya tersimpan saat login menggunakan Google?',
      answer: [
        'Setiap kali Anda masuk dengan akun Google (Gmail) yang terdaftar, Notomee otomatis menyambungkan perangkat Anda ke server cloud Supabase milik aplikasi.',
        'Saat Anda menambah, mengubah, atau menghapus catatan, jadwal, atau progres film, perubahan langsung disimpan ke cloud secara real-time sehingga tetap tersedia jika Anda membuka akun yang sama dari HP maupun laptop lain.',
      ],
    },
    {
      id: 'qna-notomee-5',
      question: 'Apa perbedaan penyimpanan lokal di perangkat dan penyimpanan cloud?',
      answer: [
        'Penyimpanan lokal menyimpan salinan data langsung di memori browser perangkat Anda supaya aplikasi tetap terasa cepat saat dibuka.',
        'Penyimpanan cloud menyimpan data Anda di server online yang aman dan terikat dengan akun Google Anda. Jadi, jika Anda berganti HP atau membersihkan cache browser, data cloud Anda tetap utuh dan otomatis dimuat ulang saat login kembali.',
      ],
    },
    {
      id: 'qna-notomee-6',
      question: 'Bagaimana cara kerja modul Catatan dan Catatan Kaki (Footnotes)?',
      answer: [
        'Di modul Catatan, Anda bisa menulis teks dengan format rapi (tebal, miring, daftar poin, kutipan) dan mengelompokkannya ke kategori seperti Ide, Proyek, Pribadi, Riset, atau Arsip dengan tipografi sans-serif yang bersih.',
        'Jika Anda ingin menambahkan keterangan sumber, referensi, atau catatan tambahan tanpa memenuhi paragraf utama, Anda cukup menambahkan Footnote di bagian bawah editor. Nantinya angka rujukan bisa diklik langsung saat membaca catatan.',
      ],
    },
    {
      id: 'qna-notomee-7',
      question: 'Bagaimana cara mencadangkan dan memulihkan data lewat file JSON?',
      answer: [
        'Buka menu profil di pojok kanan atas lalu pilih "Pengaturan & Sinkronisasi". Di sana tersedia tombol "Unduh Cadangan (JSON)" untuk menyimpan seluruh data modul Anda beserta preferensi ke dalam satu file cadangan di perangkat.',
        'Jika suatu saat Anda ingin memulihkan isi cadangan tersebut, cukup klik "Pulihkan Data (JSON)" dan pilih file cadangan Anda. Sistem akan otomatis menyinkronkan data kembali ke akun cloud Anda.',
      ],
    },
    {
      id: 'qna-notomee-8',
      question: 'Mengapa akun Google baru harus didaftarkan terlebih dahulu oleh Admin?',
      answer: [
        'Notomee menerapkan sistem undangan privat (whitelist) demi menjaga ruang pribadi dan komunitas tetap aman, bersih, serta bebas dari akun asing atau spam.',
        'Primary Admin perlu mendaftarkan alamat Gmail Anda terlebih dahulu sebelum tombol Login Google mengizinkan Anda masuk ke dalam sistem.',
      ],
    },
  ],
  notomedia: [
    {
      id: 'qna-notomedia-1',
      question: 'Apa perbedaan Notomedia dan Notomee?',
      answer: [
        'Notomee adalah buku catatan pribadi Anda—hanya Anda yang bisa membuka dan melihat isinya.',
        'Sebaliknya, Notomedia adalah portal sosial khusus anggota terdaftar untuk saling berbagi Carousel foto, video YouTube, catatan singkat berwarna, kutipan, ulasan, lagu eksternal, dan polling dalam suasana yang hangat.',
      ],
    },
    {
      id: 'qna-notomedia-2',
      question: 'Bagaimana cara mengunggah Carousel 1–3 foto atau menyematkan video YouTube?',
      answer: [
        'Di komposer Buat Media, pilih tab Media. Anda dapat memilih hingga 3 foto sekaligus untuk diunggah sebagai Carousel (foto otomatis diperiksa keamanannya di perangkat dan dikompresi agar ringan).',
        'Atau, pilih tab Tautan YouTube untuk membuka kolom "YOUTUBE LINK" dan tempel tautan video YouTube. Pastikan video YouTube tersebut berstatus Publik (bukan Pribadi atau Tidak Terdaftar) agar video dapat diverifikasi dan diputar langsung oleh anggota lain.',
      ],
    },
    {
      id: 'qna-notomedia-3',
      question: 'Bisakah saya melampirkan lagu dan menyebut (@username) anggota lain saat posting?',
      answer: [
        'Ya! Baik di postingan Media maupun Note, Anda bisa membuka opsi Tambah Lagu untuk mencari dan melampirkan cuplikan lagu eksternal agar terdengar saat postingan dilihat.',
        'Anda juga dapat mengetik "@" diikuti username pada deskripsi foto, isi catatan, maupun komentar untuk memunculkan saran akun dan mengirim notifikasi mention langsung ke anggota yang disebut.',
      ],
    },
    {
      id: 'qna-notomedia-4',
      question: 'Apakah catatan pribadi saya di Notomee bisa bocor ke Notomedia?',
      answer: [
        'Tidak sama sekali. Data catatan pribadi, kesehatan hewan, jurnal mimpi, olahraga, nutrisi, maupun jadwal kalender Anda di Notomee terpisah sepenuhnya di tabel database tersendiri.',
        'Hanya postingan yang sengaja Anda buat dan kirim di dalam Notomedia yang dapat dilihat oleh anggota komunitas lain. Anda bahkan bisa menyimpan postingan menarik dari Notomedia ke Catatan Notomee Anda secara pribadi.',
      ],
    },
    {
      id: 'qna-notomedia-5',
      question: 'Bagaimana cara kerja batas kuota postingan harian dan 10 badge pencapaian?',
      answer: [
        'Untuk menjaga linimasa tetap nyaman dibaca dan tidak dipenuhi spam, setiap anggota memiliki batas jumlah unggahan dalam rentang 24 jam (indikatornya terlihat di pojok kanan atas layar Notomedia, misalnya 1/3). Kuota pulih otomatis setelah 24 jam berjalan.',
        'Sementara itu, terdapat 10 badge pencapaian yang terbuka otomatis seiring aktivitas Anda. Anda dapat memantau progres dan memasang badge favorit melalui halaman Profil Saya di Notomedia.',
      ],
    },
    {
      id: 'qna-notomedia-6',
      question: 'Bagaimana cara melaporkan postingan yang tidak pantas & menjaga keamanan komunitas?',
      answer: [
        'Notomedia menerapkan pemeriksaan otomatis berlapis untuk mencegah kata kasar, tautan phishing, dan gambar sensitif. Selain itu, setiap anggota dapat mengetuk menu titik tiga (⋮) pada kartu postingan lalu memilih "Laporkan" bila menemukan konten yang melanggar kenyamanan bersama.',
        'Laporan anggota akan diteruskan ke panel moderasi Admin untuk ditinjau, dikarantina, atau dihapus disertai pemberitahuan resmi ke Kotak Masuk pemilik postingan.',
      ],
    },
    {
      id: 'qna-notomedia-7',
      question: 'Apa itu Notoplay, Play Coins (PC), tingkat kesulitan, dan kuota harian 5×?',
      answer: [
        'Notoplay adalah arena mini-game komunitas di tab ke-4 Notomedia yang menggunakan mata uang virtual internal bernama Play Coins (PC) dan tidak bernilai uang tunai.',
        'Setiap mini-game memiliki kuota hadiah 5× per game setiap hari WIB dengan pilihan tingkat kesulitan Quartz (hingga +18 PC), Ruby (hingga +25 PC), dan Kyawthuite (hingga +35 PC) yang menggabungkan hadiah selesai, bonus menang, serta bonus cepat/cerdas berdasarkan sisa waktu, efisiensi langkah, dan akurasi. Jadwal rotasi WIB mencakup Wordie (Sen–Kam), Memory Cards (Rab–Sab), dan Quick Math (Kam, Sab, Min), serta dapat diatur melalui override jadwal oleh Admin.',
      ],
    },
    {
      id: 'qna-notomedia-8',
      question: 'Bagaimana cara kerja Gachapon, item kosmetik, dan Play Trade?',
      answer: [
        'Anda dapat memutar mesin Gachapon 1× (25 PC) atau 5× (100 PC) untuk berpeluang mendapatkan item kosmetik dalam 4 kategori: Ava Frame, Note Pallete, Stickon-Name, dan Virtual Pet. Jika memperoleh item yang sudah dimiliki, item duplikat otomatis ditukar menjadi +10 PC.',
        'Item yang terbuka bisa langsung dipasang melalui PLAY ACCOUNT atau dibarter bersama sejumlah Play Coins ke anggota lain lewat Play Trade (maksimal 3 item per sisi dalam satu penawaran).',
      ],
    },
    {
      id: 'qna-notomedia-9',
      question: 'Bagaimana aturan klaim Daily Streak PC dan Advent Calendar Natal?',
      answer: [
        'Di halaman PLAY ACCOUNT, tersedia kartu DAILY PC dengan bonus klaim harian beruntun selama 7 hari (mulai +10 PC pada hari ke-1 hingga +40 PC pada hari ke-7 per hari WIB).',
        'Selain itu, Advent Calendar Natal (14–25 Desember 2026 WIB) menyediakan 1 kotak hadiah gratis setiap hari berisi total 200 PC dan 4 item eksklusif (Holly Wreath, Winter Frost, Snowflake Crystal, dan Snowman). Tanggal yang terlewat tetap dapat dibuka susulan seharga 10 PC.',
      ],
    },
  ],
};

export interface UserGuideSection {
  id: string;
  badge: string;
  title: string;
  summary: string;
  steps: string[];
}

export const USER_GUIDE_DATA: Record<AppLogPortal, UserGuideSection[]> = {
  notomee: [
    {
      id: 'guide-notes',
      badge: 'Modul Bawaan 1 · Catatan',
      title: 'Menulis Catatan, Footnote & Mode Baca',
      summary: 'Catat ide cepat, rangkuman bacaan, hingga riset dalam tipografi sans-serif yang nyaman dibaca.',
      steps: [
        'Buka menu Catatan lalu tekan tombol "+" di kanan bawah untuk membuka halaman editor penuh.',
        'Ketik judul dan isi catatan. Gunakan bilah alat di atas editor untuk menebalkan huruf, memiringkan teks, membuat daftar poin, atau menambahkan kutipan.',
        'Pilih kategori yang sesuai (Ide, Proyek, Pribadi, Riset, atau Arsip) supaya mudah disaring lewat bilah pencarian dan dropdown di halaman utama.',
        'Jika perlu rujukan tambahan, gulir ke bagian Catatan Kaki (Footnotes), tekan "+ Tambah Footnote", lalu isi label sumber dan penjelasannya.',
        'Gunakan "Mode Baca" untuk membaca tanpa gangguan editor, aktifkan ikon Pin pada kartu agar catatan penting tampil di atas, lalu ketuk tombol kembali bundar di pojok kanan bawah untuk kembali ke daftar.',
      ],
    },
    {
      id: 'guide-calendar',
      badge: 'Modul Bawaan 2 · Kalender & Web Push',
      title: 'Jadwal Bulan, Agenda & Notifikasi Layar Web Push',
      summary: 'Semua jadwal pribadi, jadwal nonton film, kontrol hewan, dan pengingat layar berkumpul di sini.',
      steps: [
        'Buka menu Kalender lalu gunakan switch di bagian atas untuk berpindah antara "Tampilan Bulan" dan "Tampilan Agenda".',
        'Pakai dropdown kategori tepat di bawah switch untuk menyaring acara (Semua Kategori, Film & Serial, Nutrisi, Hewan, atau Personal).',
        'Tekan tombol "+" untuk mencatat jadwal baru beserta waktu pengingat (misalnya 15 menit, 30 menit, atau 1 jam sebelum acara).',
        'Untuk menerima notifikasi pengingat langsung di layar perangkat, buka menu Profil > Kotak Masuk lalu aktifkan tombol Notifikasi Layar (Web Push) dan izinkan notifikasi browser.',
      ],
    },
    {
      id: 'guide-media',
      badge: 'Modul Bawaan 3 · Film',
      title: 'Mencatat Film, Serial, Rating Desimal & Progres Episode',
      summary: 'Pantau daftar tontonan tanpa lupa sudah sampai episode berapa.',
      steps: [
        'Tekan tombol "+" untuk membuka formulir penuh, pilih tipe "Film" atau "Serial TV", lalu isi judul dan status tontonannya.',
        'Saat mengisi kolom Rating, Anda cukup mengetik angka bulat tanpa tanda titik—sistem otomatis membaginya dengan 10 secara langsung (misalnya ketik 85 menjadi 8.5, atau 100 menjadi 10.0).',
        'Untuk Serial TV, isi jumlah musim dan total episode. Di daftar utama, Anda bisa menekan tombol + / - episode untuk memperbarui progres dengan satu ketukan.',
        'Isi tanggal "Jadwal Nonton" jika ingin tayangan tersebut otomatis tampil di modul Kalender.',
      ],
    },
    {
      id: 'guide-nutrition',
      badge: 'Modul Bawaan 4 · Nutrisi',
      title: 'Mencatat Makanan, Gula Harian & Grafik Tren',
      summary: 'Pantau keseimbangan kalori, batas gula aman, berat badan, dan konsumsi air minum.',
      steps: [
        'Di tab utama Nutrisi, tekan tombol "+" untuk memasukkan sarapan, makan siang, makan malam, atau camilan lengkap dengan perkiraan kalori dan gram gulanya.',
        'Catat asupan air minum (+250 ml) dan timbangan berat badan harian pada kolom yang tersedia.',
        'Gunakan Kalender Nutrisi untuk mengecek riwayat hari-hari sebelumnya serta melihat indikator warna terhadap target harian.',
        'Buka tab "Ringkasan & Tren" di bagian atas halaman Nutrisi untuk melihat grafik perkembangan berat badan, kalori, dan gula dari waktu ke waktu.',
      ],
    },
    {
      id: 'guide-pet',
      badge: 'Modul Bawaan 5 · Hewan',
      title: 'Profil Hewan, Riwayat Medis & Jadwal Obat',
      summary: 'Simpan buku kesehatan hewan kesayangan agar jadwal vaksin dan vitamin tidak pernah terlewat.',
      steps: [
        'Daftarkan hewan peliharaan baru dengan mengisi nama, jenis, ras, tanggal lahir, dan berat badan (mendukung satuan kg atau gram).',
        'Catat riwayat pemeriksaan klinis, vaksinasi, obat cacing, atau perawatan di bagian Rekam Medis lengkap dengan tanggal booster berikutnya.',
        'Tambahkan resep obat atau suplemen rutin pada bagian Obat & Suplemen beserta dosis dan frekuensinya agar tetap terpantau setiap hari.',
      ],
    },
    {
      id: 'guide-sport',
      badge: 'Modul Tambahan · Olahraga',
      title: 'Catat Olahraga Manual & Pelacakan Rute GPS',
      summary: 'Aktifkan modul Olahraga di Pengaturan untuk merekam sesi lari, bersepeda, jalan, atau latihan harian.',
      steps: [
        'Buka Profil > Pengaturan > Modul Aktif, lalu aktifkan modul "Olahraga" agar muncul di bilah navigasi.',
        'Ketuk tombol "+" di modul Olahraga untuk memilih Catat Manual (isi jenis olahraga, durasi, jarak, dan catatan latihan) atau Mulai Pelacakan GPS.',
        'Saat menggunakan Pelacakan GPS, izinkan akses lokasi browser hanya selama sesi berlangsung untuk memantau jarak tempuh, pace, durasi, serta rute peta secara langsung.',
        'Tekan Simpan saat selesai dan gunakan tombol kembali bundar di kanan bawah jika ingin keluar dari halaman detail sesi.',
      ],
    },
    {
      id: 'guide-dream-music',
      badge: 'Modul Tambahan · Mimpi & Musik',
      title: 'Jurnal Mimpi & Music Vault',
      summary: 'Dua modul tambahan opsional untuk menyimpan detail mimpi saat bangun tidur serta arsip lagu bermakna.',
      steps: [
        'Aktifkan "Mimpi" atau "Musik" di menu Profil > Pengaturan > Modul Aktif kapan pun Anda membutuhkannya.',
        'Di modul Mimpi, catat judul dan alur mimpi, beri bintang Tingkat Kejelasan (1–5), pilih kesadaran (Biasa, Semi, Lucid), serta tandai Recurring Dream atau Nightmare.',
        'Di modul Musik, tambahkan lagu secara manual, tempel tautan Spotify untuk mengambil info cover otomatis, atau impor file playlist CSV dari Exportify sekaligus tanpa duplikat.',
      ],
    },
    {
      id: 'guide-settings-backup',
      badge: 'Pengaturan · Navigasi & Cadangan JSON',
      title: 'Mengatur Modul, Tema, Tutorial & Cadangan JSON',
      summary: 'Sesuaikan modul aktif, ulangi panduan interaktif, dan amankan seluruh arsip data Notomee Anda.',
      steps: [
        'Di menu Profil > Pengaturan & Sinkronisasi, Anda dapat mengaktifkan atau menyembunyikan modul sesuai kebutuhan serta memilih tema Warm Paper, Dark Coffee, atau Christmas Eve.',
        'Gunakan tombol "Unduh Cadangan (JSON)" untuk mengunduh salinan lengkap seluruh modul aktif dan arsip Anda, atau "Pulihkan Data (JSON)" untuk mengembalikan cadangan ke cloud.',
        'Ketuk tombol kembali bundar berwarna terracotta di pojok kanan bawah untuk kembali ke modul sebelumnya.',
      ],
    },
  ],
  notomedia: [
    {
      id: 'guide-nm-profile',
      badge: 'Langkah 1 · Profil',
      title: 'Mengatur Profil & Tata Letak Grid 2 Kolom',
      summary: 'Rapikan identitas sosial Anda agar anggota lain mudah mengenali karya dan username Anda.',
      steps: [
        'Masuk ke Notomedia dengan mengeklik logo Notomee di pojok kiri atas navigasi utama.',
        'Ketuk tab "Profil Saya" di bilah bawah, lalu pilih tombol Edit Profil untuk mengubah nama tampilan, username unik (@username), bio singkat, dan foto profil.',
        'Seluruh foto, video YouTube, dan catatan yang Anda terbitkan otomatis tersusun rapi dalam tata letak grid 2 kolom; gunakan tombol kembali di kanan bawah saat membuka detail postingan atau daftar badge.',
      ],
    },
    {
      id: 'guide-nm-post',
      badge: 'Langkah 2 · Berbagi Media, YouTube & Lagu',
      title: 'Carousel 1–3 Foto, YOUTUBE LINK, Catatan & Lagu Eksternal',
      summary: 'Bagikan momen foto berangkai, video YouTube publik, tulisan berwarna, dan lagu pengiring.',
      steps: [
        'Tekan tombol "+" di kanan bawah layar Notomedia untuk membuka halaman Buat Media.',
        'Pada mode Media: pilih hingga 3 foto sekaligus untuk membuat Carousel (otomatis disaring dan dikompresi), ATAU pilih tab Tautan YouTube lalu tempel tautan video YouTube Publik pada kolom "YOUTUBE LINK".',
        'Pada mode Note: tulis catatan berformat kaya, pilih tag topik (Catatan, Kutipan, Momen, Ulasan), dan pilih warna/gradien latar kartu.',
        'Opsional: ketuk Tambah Lagu untuk mencari lagu eksternal dan menyertakan pratinjau audionya di postingan Anda.',
      ],
    },
    {
      id: 'guide-nm-poll',
      badge: 'Langkah 3 · Polling',
      title: 'Membuat Polling Interaktif',
      summary: 'Ajak anggota lain memilih jawaban atau berpendapat cepat.',
      steps: [
        'Saat membuat postingan Media maupun Note, aktifkan sakelar "Tambah Polling" di bagian bawah komposer.',
        'Tuliskan pertanyaan singkat beserta 2 hingga 4 pilihan jawaban yang jelas.',
        'Setelah diterbitkan, anggota lain cukup mengetuk pilihan mereka dan persentase suara akan langsung diperbarui secara otomatis.',
      ],
    },
    {
      id: 'guide-nm-interact',
      badge: 'Langkah 4 · Interaksi, Filter & Pelaporan',
      title: 'Mention @username, Filter YOUTUBE, Notifikasi & Laporkan Konten',
      summary: 'Berinteraksi hangat lewat komentar, filter feed dengan cepat, serta jaga keamanan komunitas.',
      steps: [
        'Di linimasa Feed, gunakan bar pencarian atau geser deretan tombol filter satu baris (CATATAN, KUTIPAN, MOMEN, ULASAN, YOUTUBE) untuk menyaring postingan yang relevan.',
        'Ketik "@username" di postingan maupun komentar untuk menyebut anggota lain; mereka akan menerima notifikasi di ikon Lonceng, Inbox, dan Web Push bila diaktifkan.',
        'Gunakan menu titik tiga (⋮) pada kartu postingan untuk menyalin teks ke Catatan Notomee pribadi Anda, atau memilih "Laporkan" jika menemukan konten yang melanggar aturan.',
      ],
    },
    {
      id: 'guide-nm-quota-badge',
      badge: 'Langkah 5 · Kuota & Badge',
      title: 'Memantau Kuota Harian & Mengumpulkan 10 Badge',
      summary: 'Jaga ritme unggahan harian dan buka semua lencana pencapaian.',
      steps: [
        'Perhatikan angka kuota di pojok kanan atas header Notomedia (contoh: 1/3). Ketuk angka tersebut kapan saja untuk melihat sisa kuota dan waktu pemulihan 24 jam Anda.',
        'Buka halaman Achievement lewat tab Profil Saya untuk melihat daftar lengkap 10 badge pencapaian beserta progres masing-masing.',
        'Setelah badge terbuka, pilih dan pasang badge favorit Anda agar tampil sebagai lencana resmi di kartu profil Anda.',
      ],
    },
    {
      id: 'guide-nm-notoplay-games',
      badge: 'Langkah 6 · Notoplay & Mini-Game',
      title: 'Navigasi Notoplay & Bermain 3 Mini-Game Harian',
      summary: 'Kumpulkan Play Coins (PC) lewat Wordie, Memory Cards, dan Quick Math sesuai jadwal WIB.',
      steps: [
        'Ketuk tab "Notoplay" di bilah navigasi bawah Notomedia untuk masuk ke arena permainan.',
        'Geser (swipe) layar secara horizontal atau ketuk tombol panah < / > di bagian atas untuk berpindah antarhalaman: PLAY ACCOUNT, GACHAPON, WORDIE, MEMORY CARDS, QUICK MATH, dan ADVENT CALENDAR.',
        'Pada game yang berstatus buka (titik hijau), ketuk tombol PLAY, pilih tingkat kesulitan (Quartz, Ruby, atau Kyawthuite), lalu konfirmasi aturan untuk memulai sesi Wordie, Memory Cards, atau Quick Math dan kumpulkan hingga +35 PC per sesi (kuota 5× per game per hari WIB).',
      ],
    },
    {
      id: 'guide-nm-gacha-cosmetics',
      badge: 'Langkah 7 · Gachapon & Kosmetik Profil',
      title: 'Memutar Gachapon & Memasang Kosmetik Koleksi',
      summary: 'Buka Ava Frame, Note Pallete, Stickon-Name, dan Virtual Pet untuk mempercantik profil Anda.',
      steps: [
        'Buka halaman GACHAPON, periksa saldo PLAY COINS Anda, lalu tekan tombol putar 1× (25 PC) atau 5× (100 PC).',
        'Ketuk tombol Play Collection untuk meninjau daftar hadiah berdasarkan kategori: Ava Frame, Note Pallete, Stickon-Name, dan Virtual Pet.',
        'Buka PLAY ACCOUNT atau katalog koleksi untuk memasang maupun melepas kosmetik yang sudah terbuka; item yang dipasang otomatis tampil di profil, postingan linimasa, dan Note Pallete pembuat Catatan.',
      ],
    },
    {
      id: 'guide-nm-trade-advent',
      badge: 'Langkah 8 · Play Trade & Advent Calendar',
      title: 'Barter Item di Play Trade & Klaim Advent Calendar Natal',
      summary: 'Bertukar koleksi dengan anggota lain dan buka hadiah spesial Natal setiap hari.',
      steps: [
        'Dari kartu PLAY COINS di halaman PLAY ACCOUNT, ketuk tombol Trade untuk membuka halaman PLAY TRADE.',
        'Cari @username anggota tujuan, pilih hingga 3 item yang diminta serta maksimal 3 item atau nominal PC yang ditawarkan di tab Buat Penawaran, lalu kelola penawaran masuk/keluar di tab Penawaran; gunakan tombol kembali bundar di pojok kanan bawah untuk kembali ke PLAY ACCOUNT.',
        'Buka halaman ADVENT CALENDAR pada 14–25 Desember 2026 WIB untuk mengklaim 1 kotak gratis harian, melihat hitung mundur kotak mendatang, atau membuka kotak yang terlewat dengan biaya susulan 10 PC.',
      ],
    },
  ],
};

export interface PrivacySection {
  id: string;
  title: string;
  points: string[];
}

export interface PrivacyPolicyDoc {
  lastUpdated: string;
  intro: string;
  sections: PrivacySection[];
}

export const PRIVACY_POLICY_DATA: Record<AppLogPortal, PrivacyPolicyDoc> = {
  notomee: {
    lastUpdated: '14 Desember 2026',
    intro:
      'Notomee dibangun sebagai ruang catatan pribadi yang menghormati privasi Anda sepenuhnya. Halaman ini menjelaskan dengan bahasa sederhana data apa saja yang disimpan, fitur perangkat yang dipakai secara opsional, dan bagaimana data tersebut dilindungi.',
    sections: [
      {
        id: 'pp-notomee-1',
        title: '1. Data Akun yang Dikumpulkan Saat Login Google',
        points: [
          'Ketika Anda masuk menggunakan tombol Login Google (OAuth), Notomee hanya menerima informasi dasar profil Google Anda berupa nama lengkap, alamat email (Gmail), dan tautan foto profil.',
          'Notomee tidak pernah meminta atau menyimpan kata sandi akun Google Anda, isi email Gmail Anda, kontak, maupun file Google Drive Anda.',
          'Alamat email tersebut digunakan semata-mata untuk memastikan akun Anda terdaftar di daftar undangan resmi (whitelist) dan mengenali kepemilikan data Anda.',
        ],
      },
      {
        id: 'pp-notomee-2',
        title: '2. Perlindungan Cloud & Keamanan Row Level Security (RLS)',
        points: [
          'Seluruh isi Catatan, jadwal Kalender, daftar Film, log Nutrisi, rekam medis Hewan, Jurnal Mimpi, arsip Musik, dan aktivitas Olahraga disimpan aman di database cloud Supabase dengan koneksi terenkripsi (HTTPS).',
          'Setiap tabel data pribadi dilindungi aturan Row Level Security (RLS) yang ketat: setiap baris data dikunci oleh identitas unik pemiliknya (user_id). Artinya, hanya akun Anda sendiri yang dapat membaca, mengubah, atau menghapus catatan pribadi Anda.',
        ],
      },
      {
        id: 'pp-notomee-3',
        title: '3. Notifikasi Layar Web Push & Lokasi GPS Opsional (Olahraga)',
        points: [
          'Jika Anda mengaktifkan notifikasi pengingat Kalender dan aktivitas Notomedia, aplikasi menggunakan standar Web Push VAPID bawaan browser untuk mengirim pengingat langsung ke perangkat yang Anda izinkan, tanpa melalui bot atau aplikasi perpesanan eksternal.',
          'Pada modul Olahraga, akses lokasi GPS bersifat opsional dan hanya aktif sementara saat Anda secara sadar menekan mulai sesi pelacakan rute. Pelacakan berhenti seketika saat sesi dihentikan atau disimpan.',
        ],
      },
      {
        id: 'pp-notomee-4',
        title: '4. Tidak Ada Penjualan Data ke Pihak Ketiga',
        points: [
          'Notomee tidak menjual, menyewakan, menayangkan iklan bertarget, atau membagikan data pribadi Anda kepada pengiklan maupun pihak ketiga mana pun.',
          'Catatan pribadi, riwayat kesehatan hewan, data olahraga, dan jurnal mimpi Anda tidak dipakai untuk melatih model kecerdasan buatan (AI) pihak luar.',
        ],
      },
      {
        id: 'pp-notomee-5',
        title: '5. Hak Anda atas Salinan & Penghapusan Data',
        points: [
          'Anda memegang kendali penuh atas data Anda sendiri. Kapan saja Anda dapat mengunduh seluruh salinan data Anda dalam format file JSON melalui menu Pengaturan.',
          'Anda juga dapat menghapus item tertentu satu per satu atau membersihkan seluruh data pribadi Anda kapan saja langsung dari menu Pengaturan.',
        ],
      },
    ],
  },
  notomedia: {
    lastUpdated: '14 Desember 2026',
    intro:
      'Notomedia adalah ruang sosial komunitas yang terhubung dengan akun Notomee Anda, dengan pemisahan privasi yang jelas serta perlindungan keamanan otomatis bagi konten publik komunitas.',
    sections: [
      {
        id: 'pp-nm-1',
        title: '1. Pemisahan Tegas Ruang Pribadi dan Ruang Sosial',
        points: [
          'Data di dalam 8 modul pribadi Notomee tidak pernah dibagikan atau ditampilkan otomatis ke Notomedia.',
          'Hanya konten yang secara sadar Anda ketik, unggah, dan kirim di halaman Notomedia yang masuk ke ruang sosial komunitas.',
        ],
      },
      {
        id: 'pp-nm-2',
        title: '2. Informasi yang Terlihat oleh Anggota Lain',
        points: [
          'Saat Anda aktif di Notomedia, anggota terdaftar lainnya dapat melihat profil sosial Anda (nama tampilan, @username, bio, foto avatar, serta badge pencapaian yang Anda pasang).',
          'Postingan Carousel foto, sematan video YouTube publik, kartu catatan, lagu yang dilampirkan, komentar, mention @username, serta pilihan polling juga terlihat di lingkup komunitas tertutup anggota Notomedia.',
        ],
      },
      {
        id: 'pp-nm-3',
        title: '3. Pemindaian Gambar Lokal & Moderasi Otomatis Konten Publik',
        points: [
          'Sebelum foto diunggah ke server, perangkat Anda menjalankan pemindaian keamanan gambar secara lokal di dalam browser (nsfwjs) sehingga foto sensitif langsung ditolak sebelum meninggalkan perangkat Anda.',
          'Untuk konten publik yang diterbitkan di Notomedia, sistem menerapkan moderasi otomatis terhadap teks, foto, serta metadata tautan YouTube publik menggunakan YouTube Data API v3 dan Gemini API semata-mata untuk mencegah spam, penipuan, dan konten berbahaya.',
        ],
      },
      {
        id: 'pp-nm-4',
        title: '4. Pemutaran Lagu Eksternal, Sematan YouTube & Notifikasi Web Push',
        points: [
          'Pencarian dan pratinjau audio lagu eksternal pada postingan dimuat melalui iTunes Search API, sedangkan pemutaran video YouTube menggunakan mode privasi yang disempurnakan (youtube-nocookie.com) agar meminimalkan pelacakan iklan saat video diputar.',
          'Notifikasi interaksi (@username, komentar, suka, pengikut baru) dikirim secara langsung ke lonceng aplikasi, Inbox, dan notifikasi layar Web Push perangkat yang Anda izinkan.',
        ],
      },
      {
        id: 'pp-nm-5',
        title: '5. Tanggung Jawab Pengguna, Laporan & Wewenang Admin',
        points: [
          'Anda bertanggung jawab penuh atas konten yang Anda bagikan dan berhak menghapus postingan maupun komentar Anda kapan saja. Hindari membagikan data sensitif pribadi (seperti nomor identitas atau alamat rumah) di ruang publik.',
          'Anggota dapat melaporkan konten yang mengganggu melalui menu titik tiga. Primary Admin berwenang meninjau laporan, mengarantina atau menghapus postingan pelanggar beserta alasannya, menyesuaikan kuota, atau menonaktifkan akses akun.',
        ],
      },
      {
        id: 'pp-nm-6',
        title: '6. Ekonomi Virtual Notoplay, Gachapon & Play Trade',
        points: [
          'Play Coins (PC), item kosmetik Gachapon, hadiah Advent Calendar Natal, serta riwayat pertukaran Play Trade merupakan aset virtual internal komunitas yang tidak memiliki nilai uang sungguhan dan tidak dapat diperjualbelikan atau dicairkan di luar aplikasi.',
          'Daftar item koleksi dan kosmetik yang Anda pasang dapat dilihat oleh anggota komunitas untuk keperluan tampilan profil dan pertukaran Play Trade, sedangkan seluruh transaksi dompet dan trade dilindungi oleh aturan Row Level Security (RLS) Supabase.',
        ],
      },
    ],
  },
};
