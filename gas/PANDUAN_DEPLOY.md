# Panduan Deployment & Aktivasi Database Permanen (GAS_URL)

Sistem **Pengajuan Cuti Guru & Pegawai SMP Negeri 004 Jambi** sudah dikonfigurasi secara permanen ke:
- **GAS_URL**: `https://script.google.com/macros/s/AKfycbwayG-XkkHIOcOLp_SZ-MVst0aTNVqe4mZzlBtvlgUzHnwqqkFg7NdFatHdsHK9HCTqWQ/exec`
- **Folder Google Drive Lampiran**: `1RpyFLIbSLF_WtFh3q3zlENoLql1WGE73` (`https://drive.google.com/drive/folders/1RpyFLIbSLF_WtFh3q3zlENoLql1WGE73`)

---

## Langkah Memperbarui Proyek Google Apps Script Anda
Agar `GAS_URL` di atas melayani API JSON (`doGet` & `doPost`) sekaligus menyimpan seluruh berkas lampiran guru/pegawai ke folder Drive yang sudah disiapkan:

1. Buka proyek Apps Script milik deployment `GAS_URL` tersebut (melalui Google Spreadsheet terkait > **Ekstensi > Apps Script**).
2. Perbarui 3 berkas berikut dari menu **Kode GAS** di aplikasi ini:
   - **`Code.gs`**: Ganti seluruh isinya dengan `Code.gs` terbaru.
   - **`Index.html`**: Ganti seluruh isinya dengan `Index.html` terbaru.
   - **`JavaScript.html`**: Ganti seluruh isinya dengan `JavaScript.html` terbaru.
3. Simpan semua berkas (`Ctrl+S`).
4. Pastikan akun Google pemilik/eksekutor script memiliki izin **Editor** pada folder Google Drive `1RpyFLIbSLF_WtFh3q3zlENoLql1WGE73`.
5. Jalankan fungsi **`setupDatabase`** di editor Apps Script satu kali (untuk memberi izin akses Spreadsheet & Google Drive jika diminta).
6. **Terapkan Versi Baru pada URL Permanen yang Sama**:
   - Klik **Terapkan (Deploy)** > **Kelola deployment (Manage deployments)**.
   - Pilih deployment Web App Anda yang berakhiran `.../AKfycbwayG-XkkHIOcOLp_SZ-MVst0aTNVqe4mZzlBtvlgUzHnwqqkFg7NdFatHdsHK9HCTqWQ/exec`.
   - Klik ikon **Edit (pensil)** > pada **Versi**, pilih **Versi baru (New version)**.
   - Pastikan **Execute as**: `Me (Saya)` dan **Who has access**: `Anyone (Siapa saja)`.
   - Klik **Terapkan (Deploy)**.

Setelah versi baru diterapkan, seluruh pengajuan cuti, persetujuan KTU/Kepsek, data pegawai, pengaturan, dan berkas unggahan akan langsung tersimpan permanen di Google Spreadsheet dan folder Google Drive Anda.

## Kredensial Login Default
- **Admin**: `admin` / `admin123`
- **Kepala TU**: `ktu` / `ktu123`
- **Kepala Sekolah**: `kepsek` / `kepsek123`

*Segera ubah password default melalui menu **Pengaturan Sistem > Manajemen User** setelah login pertama.*
