# SapaDulu — panduan deploy gratis (Vercel + Supabase)

Aplikasi chat acak anonim Indonesia 18+. Tagline: "Sapa dulu aja, kenalan belakangan."
Model awal Rp0: alamat `*.vercel.app`, Supabase Free, pembayaran SapaPlus/Koin Sapa manual QRIS lewat admin.
Domain (mis. sapadulu.id di DomaiNesia) bisa dibeli belakangan dan disambungkan tanpa bongkar aplikasi.

## 1. Buat project Supabase (langkah pengguna)
1. Masuk supabase.com pakai akun yang sudah ada, **New project**, nama `sapadulu`, region terdekat (Singapore), buat password database dan simpan baik-baik.
2. Buka **SQL Editor → New query**, salin seluruh isi `supabase/schema.sql`, jalankan sekali.
3. Di SQL Editor jalankan juga (ganti emailnya):
   `insert into public.admins(email) values ('email-admin-kamu@example.com') on conflict do nothing;`
   Email ini yang bisa membuka Panel Admin (konfirmasi pembelian, lihat report).
4. **Authentication → Sign In / Providers**:
   - Email: aktifkan. Confirm email boleh aktif (pengguna konfirmasi lewat email).
   - **Anonymous sign-ins: aktifkan** (wajib untuk tombol "Coba tanpa akun"). Tanpa ini, tombol tamu akan error.
   - Google: biarkan mati dulu. Tombol Google di aplikasi tampil nonaktif "belum aktif" sampai OAuth dikonfigurasi (Google Cloud project + Client ID/Secret dimasukkan di sini, lalu tombol diaktifkan di kode).
5. **Authentication → URL Configuration**: Site URL isi alamat Vercel nanti, Redirect URLs tambah `https://<alamat-vercel>/**`.
6. **Project Settings → API**: salin **Project URL** dan **anon public key**. Anon key aman di browser; jangan pernah pakai service_role key di frontend.

## 2. Upload kode ke GitHub (langkah pengguna)
Buat repo baru `sapadulu` (boleh private), upload isi folder ini. Jangan upload `.env` asli.

## 3. Deploy Vercel (langkah pengguna)
1. vercel.com → Add New → Project → import repo `sapadulu`. Framework terdeteksi Vite.
2. Environment Variables:
   - `VITE_SUPABASE_URL` = Project URL Supabase
   - `VITE_SUPABASE_ANON_KEY` = anon public key
3. Deploy. Alamatnya jadi semacam `sapadulu.vercel.app`.
4. Balik ke Supabase langkah 1.5, isi Site URL/Redirect dengan alamat itu.

Tanpa env di atas, aplikasi menampilkan layar "belum tersambung", bukan pura-pura berfungsi.

## 4. Tes setelah deploy
- Daftar 2 akun (2 browser/incognito), lengkapi onboarding, Mulai chat di keduanya → harus matching.
- Chat: kirim pesan, coba kirim link (harus ditolak + poin pelanggaran), Pancingan obrolan.
- Simpan ke Lingkar dari satu sisi, terima di sisi lain → nama+umur terbuka, chat pindah ke Lingkar.
- Akhiri chat anonim → request yang belum dijawab batal.
- Sapa Harian klaim, misi klaim.
- Ajukan beli SapaPlus/Koin → muncul nominal unik; login sebagai admin → Panel Admin → Dana Masuk, Aktifkan → manfaat aktif.
- Tamu (Coba tanpa akun): bisa matching/chat, tidak bisa Simpan ke Lingkar/beli.

## 5. Pembayaran manual (operasional)
QRIS tidak dipajang publik. Alur: pengguna mengajukan paket → aplikasi memberi nominal unik (harga + kode 1–999, kedaluwarsa 2 jam) → admin kirim QRIS lewat chat → pengguna transfer persis nominal unik → admin cocokkan mutasi resmi (bukan screenshot) → Panel Admin → Dana Masuk, Aktifkan. Harga ditentukan server, saldo koin hanya berubah lewat fungsi server/admin.

## 6. Nanti kalau ramai
- Supabase Pro (±US$25/bln) dulu: database lebih besar, backup harian, tidak di-pause.
- Vercel Pro (±US$20/bln) untuk pemakaian komersial resmi.
- Beli domain sapadulu.id, tambahkan di Vercel → Domains, masukkan DNS yang diberikan ke registrar, daftarkan domain baru di Supabase Auth URL + Google OAuth. Alamat vercel.app tetap hidup sebagai pengalihan.
- Payment gateway (Midtrans/Xendit) menggantikan QRIS manual; daftar merek DJKI kelas 9/38/45.

## Catatan keamanan
- RLS ketat: pengguna hanya membaca chat/pesan miliknya; profil orang lain hanya lewat fungsi server yang menyaring info anonim/Mode Senyap.
- Matching, kirim pesan, koin, pembelian, check-in semua lewat RPC server; browser tidak bisa mengubah saldo/harga/filter SapaPlus sendiri.
- Counter online tidak dikarang: tidak ditampilkan sampai ada data presence asli yang layak.
- Sebelum rilis publik: lengkapi Syarat & Kebijakan Privasi resmi, pertimbangkan captcha di daftar/tamu, dan moderasi report berkala.
