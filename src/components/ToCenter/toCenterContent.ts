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
      question: 'Apa itu Notomee dan apa saja yang bisa dicatat di dalamnya?',
      answer: [
        'Notomee adalah ruang catatan pribadi serba ada yang dirancang tenang dan bebas gangguan untuk menyimpan kehidupan sehari-hari Anda di satu tempat.',
        'Ada 7 modul utama yang saling terhubung: Catatan (beserta catatan kaki/footnotes), Kalender terpadu, Film & Serial TV, Nutrisi harian, Kesehatan Hewan peliharaan, Jurnal Mimpi, serta Music Vault untuk arsip lagu favorit Anda.',
      ],
    },
    {
      id: 'qna-notomee-2',
      question: 'Bagaimana data saya tersimpan saat login menggunakan Google?',
      answer: [
        'Setiap kali Anda masuk dengan akun Google (Gmail) yang terdaftar, Notomee otomatis menyambungkan perangkat Anda ke server cloud Supabase milik aplikasi.',
        'Saat Anda menambah, mengubah, atau menghapus catatan, jadwal, atau progres film, perubahan langsung disimpan ke cloud secara real-time sehingga tetap tersedia jika Anda membuka akun yang sama dari HP maupun laptop lain.',
      ],
    },
    {
      id: 'qna-notomee-3',
      question: 'Apa perbedaan penyimpanan lokal di perangkat dan penyimpanan cloud?',
      answer: [
        'Penyimpanan lokal menyimpan salinan data langsung di memori browser perangkat Anda supaya aplikasi tetap terasa cepat saat dibuka.',
        'Penyimpanan cloud menyimpan data Anda di server online yang aman dan terikat dengan akun Google Anda. Jadi, jika Anda berganti HP atau membersihkan cache browser, data cloud Anda tetap utuh dan otomatis dimuat ulang saat login kembali.',
      ],
    },
    {
      id: 'qna-notomee-4',
      question: 'Bagaimana cara kerja modul Catatan dan Catatan Kaki (Footnotes)?',
      answer: [
        'Di modul Catatan, Anda bisa menulis teks dengan format rapi (tebal, miring, daftar poin, kutipan) dan mengelompokkannya ke kategori seperti Ide, Proyek, Pribadi, Riset, atau Arsip.',
        'Jika Anda ingin menambahkan keterangan sumber, referensi, atau catatan tambahan tanpa memenuhi paragraf utama, Anda cukup menambahkan Footnote di bagian bawah editor. Nantinya angka rujukan bisa diklik langsung saat membaca catatan.',
      ],
    },
    {
      id: 'qna-notomee-5',
      question: 'Bagaimana cara mencadangkan dan memulihkan data lewat file JSON?',
      answer: [
        'Buka menu profil di pojok kanan atas lalu pilih "Pengaturan & Sinkronisasi". Di sana tersedia tombol "Unduh Cadangan (JSON)" untuk menyimpan seluruh data Anda ke dalam satu file cadangan di perangkat.',
        'Jika suatu saat Anda ingin memulihkan isi cadangan tersebut, cukup klik "Pulihkan Data (JSON)" dan pilih file cadangan Anda. Sistem akan otomatis menyinkronkan data kembali ke akun cloud Anda.',
      ],
    },
    {
      id: 'qna-notomee-6',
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
        'Sebaliknya, Notomedia adalah portal sosial khusus anggota terdaftar untuk saling berbagi foto, catatan singkat, kutipan, ulasan, dan polling dalam suasana yang hangat.',
      ],
    },
    {
      id: 'qna-notomedia-2',
      question: 'Apakah catatan pribadi saya di Notomee bisa bocor ke Notomedia?',
      answer: [
        'Tidak sama sekali. Data catatan pribadi, kesehatan hewan, jurnal mimpi, nutrisi, maupun jadwal kalender Anda di Notomee terpisah sepenuhnya di tabel database tersendiri.',
        'Hanya postingan yang sengaja Anda buat dan kirim di dalam Notomedia yang dapat dilihat oleh anggota komunitas lain. Anda bahkan bisa menyimpan postingan menarik dari Notomedia ke Catatan Notomee Anda secara pribadi.',
      ],
    },
    {
      id: 'qna-notomedia-3',
      question: 'Bagaimana cara kerja batas kuota postingan harian di Notomedia?',
      answer: [
        'Untuk menjaga linimasa tetap nyaman dibaca dan tidak dipenuhi spam, setiap anggota memiliki batas jumlah unggahan dalam rentang 24 jam (indikatornya terlihat di pojok kanan atas layar Notomedia, misalnya 1/3).',
        'Kuota akan otomatis pulih kembali setelah 24 jam dari siklus posting berjalan, atau dapat disesuaikan oleh Primary Admin bila diperlukan.',
      ],
    },
    {
      id: 'qna-notomedia-4',
      question: 'Bagaimana cara mendapatkan 10 badge pencapaian (Achievement)?',
      answer: [
        'Di Notomedia terdapat 10 badge pencapaian yang terbuka otomatis seiring aktivitas Anda—mulai dari badge selamat datang, mengunggah postingan pertama, rutin berbagi tulisan, hingga aktif memberi suka, berkomentar, serta menerima interaksi dari anggota lain.',
        'Anda dapat melihat syarat dan progres tiap badge lewat halaman Profil Saya di Notomedia, lalu memasang badge yang sudah terbuka agar tampil di profil Anda.',
      ],
    },
    {
      id: 'qna-notomedia-5',
      question: 'Apa saja aturan moderasi komunitas di Notomedia?',
      answer: [
        'Setiap anggota diharapkan menjaga postingan tetap sopan, menghargai sesama, dan tidak mengunggah konten berbahaya, pelecehan, atau spam berulang.',
        'Apabila ada unggahan yang melanggar kenyamanan bersama, Primary Admin berhak memberikan peringatan ke Kotak Masuk anggota atau menghapus unggahan tersebut beserta alasan moderasinya.',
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
      badge: 'Modul 1 · Catatan',
      title: 'Menulis Catatan, Footnote & Mode Baca',
      summary: 'Cocok untuk mencatat ide cepat, rangkuman bacaan, hingga catatan riset dengan rujukan rapi.',
      steps: [
        'Buka menu Catatan lalu tekan tombol "+ Tulis Catatan Baru" untuk membuka halaman editor penuh.',
        'Ketik judul dan isi catatan. Gunakan bilah alat di atas editor untuk menebalkan huruf, memiringkan teks, membuat daftar poin, atau menambahkan kutipan.',
        'Pilih kategori yang sesuai (Ide, Proyek, Pribadi, Riset, atau Arsip) supaya mudah dicari lewat filter dropdown di halaman utama.',
        'Jika perlu rujukan tambahan, gulir ke bagian Catatan Kaki (Footnotes), tekan "+ Tambah Footnote", lalu isi label sumber dan penjelasannya.',
        'Gunakan "Mode Baca" saat ingin membaca ulang tanpa terganggu tombol editor, dan aktifkan ikon Pin agar catatan penting selalu muncul paling atas.',
      ],
    },
    {
      id: 'guide-calendar',
      badge: 'Modul 2 · Kalender',
      title: 'Mengatur Jadwal Bulan, Agenda & Pengingat',
      summary: 'Semua jadwal pribadi, jadwal nonton film, dan kontrol dokter hewan berkumpul di sini.',
      steps: [
        'Buka menu Kalender lalu gunakan switch di bagian atas untuk berpindah antara "Tampilan Bulan" (kotak tanggal) dan "Tampilan Agenda" (daftar urutan hari).',
        'Pakai dropdown kategori tepat di bawah switch untuk menyaring acara (Semua Kategori, Film & Serial, Nutrisi, Hewan, atau Personal).',
        'Tekan tombol tambah acara untuk mencatat jadwal baru, pilih tanggal dan jam, lalu atur waktu pengingat (misalnya 15 menit atau 1 jam sebelum acara) agar notifikasi muncul tepat waktu.',
      ],
    },
    {
      id: 'guide-media',
      badge: 'Modul 3 · Film',
      title: 'Mencatat Film, Serial, Rating Desimal & Progres Episode',
      summary: 'Pantau daftar tontonan tanpa lupa sudah sampai episode berapa.',
      steps: [
        'Tekan tombol tambah Film/Serial untuk membuka formulir penuh, pilih tipe "Film" atau "Serial TV", lalu isi judul dan status tontonannya.',
        'Saat mengisi kolom Rating, Anda cukup mengetik angka bulat tanpa tanda titik—sistem otomatis membaginya dengan 10 secara langsung (misalnya ketik 85 menjadi 8.5, atau 100 menjadi 10.0).',
        'Untuk Serial TV, isi jumlah musim dan total episode. Di daftar utama, Anda bisa menekan tombol + / - episode untuk memperbarui progres dengan satu ketukan.',
        'Isi tanggal "Jadwal Nonton" jika ingin tayangan tersebut otomatis tampil di modul Kalender.',
      ],
    },
    {
      id: 'guide-nutrition',
      badge: 'Modul 4 · Nutrisi',
      title: 'Mencatat Makanan, Gula Harian & Grafik Tren',
      summary: 'Pantau keseimbangan kalori, batas gula aman, berat badan, dan konsumsi air minum.',
      steps: [
        'Di tab utama Nutrisi, tekan tombol catat makanan untuk memasukkan sarapan, makan siang, makan malam, atau camilan lengkap dengan perkiraan kalori dan gram gulanya.',
        'Catat asupan air minum (+250 ml) dan timbangan berat badan harian pada kolom yang tersedia.',
        'Gunakan Kalender Nutrisi untuk mengecek riwayat hari-hari sebelumnya serta melihat indikator warna apakah kalori harian masih sesuai target atau melebihi batas.',
        'Buka tab "Ringkasan & Tren" di bagian atas halaman Nutrisi untuk melihat grafik perkembangan berat badan, kalori, dan gula dari waktu ke waktu.',
      ],
    },
    {
      id: 'guide-pet',
      badge: 'Modul 5 · Hewan',
      title: 'Profil Hewan, Riwayat Medis & Jadwal Obat',
      summary: 'Simpan buku kesehatan hewan kesayangan agar jadwal vaksin dan vitamin tidak pernah terlewat.',
      steps: [
        'Daftarkan hewan peliharaan baru dengan mengisi nama, jenis, ras, tanggal lahir, dan berat badan (Anda dapat memilih satuan kg atau gram sesuai ukuran hewan).',
        'Catat riwayat pemeriksaan klinis, vaksinasi, obat cacing, atau perawatan di bagian Rekam Medis lengkap dengan tanggal booster berikutnya.',
        'Tambahkan resep obat atau suplemen rutin pada bagian Obat & Suplemen beserta dosis dan frekuensinya agar tetap terpantau setiap hari.',
      ],
    },
    {
      id: 'guide-dream',
      badge: 'Modul 6 · Mimpi',
      title: 'Merekam Jurnal Mimpi & Tingkat Kesadaran',
      summary: 'Tangkap detail mimpi sesaat setelah bangun tidur sebelum memudar dari ingatan.',
      steps: [
        'Segera buka modul Mimpi dan buat catatan baru dengan judul dan alur cerita mimpi yang masih Anda ingat.',
        'Berikan bintang "Tingkat Kejelasan" (1–5 bintang) sesuai seberapa jelas visual mimpi tersebut terasa.',
        'Pilih tingkat kesadaran mimpi: Biasa (mengikuti alur), Semi (sedikit sadar), atau Lucid (sadar penuh bahwa sedang bermimpi).',
        'Centang penanda "Recurring Dream" jika mimpi serupa pernah berulang, atau "Nightmare" jika termasuk mimpi buruk, agar tercatat rapi di statistik tidur Anda.',
      ],
    },
    {
      id: 'guide-music-backup',
      badge: 'Modul 7 · Musik & Cadangan',
      title: 'Music Vault & Cadangan Data JSON',
      summary: 'Simpan lagu bermakna dan amankan seluruh arsip data Notomee Anda kapan saja.',
      steps: [
        'Di modul Musik, tambahkan lagu secara manual, tempel tautan Spotify untuk mengambil info cover otomatis, atau impor banyak file playlist CSV dari Exportify sekaligus tanpa duplikat.',
        'Tulis kutipan lirik favorit dan catatan memori pribadi tentang momen di balik lagu tersebut.',
        'Untuk mencadangkan seluruh isi 7 modul sekaligus, buka menu Profil > Pengaturan & Sinkronisasi, lalu klik "Unduh Cadangan (JSON)" untuk menyimpan file arsip ke perangkat Anda.',
        'Jika suatu saat perlu memulihkan cadangan, klik "Pulihkan Data (JSON)" di menu yang sama dan pilih file JSON cadangan Anda.',
      ],
    },
  ],
  notomedia: [
    {
      id: 'guide-nm-profile',
      badge: 'Langkah 1 · Profil',
      title: 'Mengatur Profil & Tata Letak Grid 2 Kolom',
      summary: 'Rapikan identitas sosial Anda agar anggota lain mudah mengenali karya Anda.',
      steps: [
        'Masuk ke Notomedia dengan mengeklik logo Notomee di pojok kiri atas navigasi utama.',
        'Ketuk tab "Profil Saya" di bilah bawah, lalu pilih tombol Edit Profil untuk mengubah nama tampilan, username unik, bio singkat, dan foto profil.',
        'Seluruh foto dan catatan yang Anda terbitkan otomatis tersusun rapi dalam tata letak grid 2 kolom ala galeri Instagram; ketuk kartu mana saja untuk membacanya secara penuh.',
      ],
    },
    {
      id: 'guide-nm-post',
      badge: 'Langkah 2 · Berbagi',
      title: 'Membuat Postingan Teks Kaya & Kartu Berwarna',
      summary: 'Bagikan pemikiran, kutipan, ulasan film, atau foto momen harian.',
      steps: [
        'Tekan tombol "+" berwarna terracotta di kanan bawah layar Notomedia untuk membuka halaman buat postingan.',
        'Pilih jenis unggahan: Catatan (teks kaya) atau Foto (gambar otomatis dikompresi agar ringan dan cepat dimuat).',
        'Pada postingan catatan, Anda bisa memilih tag topik (Catatan, Kutipan, Momen, Ulasan) serta memilih palet warna atau gradien latar belakang kartu agar tampil menonjol di Feed.',
      ],
    },
    {
      id: 'guide-nm-poll',
      badge: 'Langkah 3 · Polling',
      title: 'Membuat Polling Interaktif',
      summary: 'Ajak anggota lain memilih jawaban atau berpendapat cepat.',
      steps: [
        'Saat membuat postingan Catatan, aktifkan opsi tambah Polling di dalam formulir.',
        'Tuliskan pertanyaan singkat beserta 2 hingga beberapa pilihan jawaban yang jelas.',
        'Setelah diterbitkan, anggota lain cukup mengetuk pilihan mereka dan persentase suara akan langsung diperbarui secara otomatis.',
      ],
    },
    {
      id: 'guide-nm-interact',
      badge: 'Langkah 4 · Interaksi',
      title: 'Suka, Komentar & Simpan ke Catatan Pribadi',
      summary: 'Berinteraksi hangat di komunitas sekaligus mengarsipkan hal penting.',
      steps: [
        'Ketuk ikon hati untuk menyukai postingan, atau ikon komentar untuk membuka panel diskusi dan membalas pendapat anggota lain.',
        'Pantau tab "Inbox" di bilah bawah untuk melihat notifikasi suka, komentar baru, maupun pesan dari sistem.',
        'Jika menemukan ulasan atau kutipan bermanfaat, gunakan menu simpan pada postingan untuk menyalinnya langsung menjadi Catatan pribadi di Notomee Anda.',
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
    lastUpdated: '12 Desember 2026',
    intro:
      'Notomee dibangun sebagai ruang catatan pribadi yang menghormati privasi Anda sepenuhnya. Halaman ini menjelaskan dengan bahasa sederhana data apa saja yang disimpan dan bagaimana data tersebut dilindungi.',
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
          'Seluruh isi Catatan, jadwal Kalender, daftar Film, log Nutrisi, rekam medis Hewan, Jurnal Mimpi, dan arsip Musik disimpan aman di database cloud Supabase dengan koneksi terenkripsi (HTTPS).',
          'Setiap tabel data pribadi dilindungi aturan Row Level Security (RLS) yang ketat: setiap baris data dikunci oleh identitas unik pemiliknya (user_id). Artinya, hanya akun Anda sendiri yang dapat membaca, mengubah, atau menghapus catatan pribadi Anda.',
        ],
      },
      {
        id: 'pp-notomee-3',
        title: '3. Tidak Ada Penjualan Data ke Pihak Ketiga',
        points: [
          'Notomee tidak menjual, menyewakan, menayangkan iklan bertarget, atau membagikan data pribadi Anda kepada pengiklan maupun pihak ketiga mana pun.',
          'Catatan pribadi, riwayat kesehatan hewan, dan jurnal mimpi Anda tidak dipakai untuk melatih model kecerdasan buatan (AI) pihak luar.',
        ],
      },
      {
        id: 'pp-notomee-4',
        title: '4. Hak Anda atas Salinan & Penghapusan Data',
        points: [
          'Anda memegang kendali penuh atas data Anda sendiri. Kapan saja Anda dapat mengunduh seluruh salinan data Anda dalam format file JSON melalui menu Pengaturan & Sinkronisasi.',
          'Anda juga dapat menghapus item tertentu satu per satu atau membersihkan seluruh data pribadi Anda kapan saja langsung dari menu Pengaturan.',
        ],
      },
    ],
  },
  notomedia: {
    lastUpdated: '12 Desember 2026',
    intro:
      'Notomedia adalah ruang sosial komunitas yang terhubung dengan akun Notomee Anda, namun memiliki batas privasi yang jelas antara mana yang bersifat pribadi dan mana yang dibagikan ke sesama anggota.',
    sections: [
      {
        id: 'pp-nm-1',
        title: '1. Pemisahan Tegas Ruang Pribadi dan Ruang Sosial',
        points: [
          'Data di dalam 7 modul pribadi Notomee tidak pernah dibagikan atau ditampilkan otomatis ke Notomedia.',
          'Hanya konten yang secara sadar Anda ketik, unggah, dan kirim di halaman Notomedia yang masuk ke ruang sosial komunitas.',
        ],
      },
      {
        id: 'pp-nm-2',
        title: '2. Informasi yang Terlihat oleh Anggota Lain di Notomedia',
        points: [
          'Saat Anda aktif di Notomedia, anggota terdaftar lainnya dapat melihat profil sosial Anda (nama tampilan, username, bio, foto avatar, serta badge pencapaian yang Anda pasang).',
          'Postingan catatan atau foto, jumlah dan isi komentar, serta suara yang Anda pilih pada polling interaktif juga terlihat di lingkup komunitas tertutup anggota Notomedia.',
        ],
      },
      {
        id: 'pp-nm-3',
        title: '3. Tanggung Jawab Pengguna atas Konten Komunitas',
        points: [
          'Anda bertanggung jawab penuh atas foto, tulisan, kutipan, dan komentar yang Anda bagikan di Notomedia. Hindari mengunggah informasi sensitif pribadi (seperti nomor identitas, alamat rumah lengkap, atau data perbankan) ke postingan komunitas.',
          'Anda selalu memiliki hak untuk menghapus postingan maupun komentar yang Anda buat sendiri kapan saja.',
        ],
      },
      {
        id: 'pp-nm-4',
        title: '4. Wewenang Moderasi & Keamanan oleh Primary Admin',
        points: [
          'Untuk menjaga komunitas tetap aman dan nyaman, Primary Admin berwenang meninjau laporan atau konten publik di Notomedia yang melanggar aturan komunitas.',
          'Apabila terjadi pelanggaran, Primary Admin dapat mengirim peringatan resmi, menghapus postingan terkait beserta alasannya, menyesuaikan kuota unggahan, atau menonaktifkan akses akun anggota tersebut.',
        ],
      },
    ],
  },
};
