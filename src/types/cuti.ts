export type UserRole = 'Admin' | 'Kepala TU' | 'Kepala Sekolah';

export type ApprovalStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export interface RolePermissionMap {
  verifikasi_tahap_1: boolean;
  persetujuan_tahap_2: boolean;
  kelola_pegawai: boolean;
  edit_kuota_cuti: boolean;
  hapus_data: boolean;
  override_persetujuan: boolean;
  cetak_surat: boolean;
  cetak_laporan: boolean;
  pengaturan_sistem: boolean;
}

export type RoleAccessConfig = Record<UserRole, RolePermissionMap>;

export interface KomponenCutiItem {
  id: string;
  nama: string;
  aktif: boolean;
  maks_hari: number;
  potong_kuota_tahunan: boolean;
  wajib_lampiran: boolean;
  keterangan: string;
}

export interface PengaturanSistem {
  nama_instansi: string;
  pemerintah_daerah: string;
  dinas_induk: string;
  alamat_sekolah: string;
  telepon_email?: string;
  nama_kepsek: string;
  nip_kepsek: string;
  nama_ktu: string;
  nip_ktu: string;
  tahun_anggaran_aktif: string;
  masa_kerja_tahun_terakhir?: string;
  kop_surat_url: string;
  logo_kiri_url: string;
  logo_kanan_url: string;
  gambar_landing_url: string;
  landing_media_tipe?: 'gambar' | 'video';
  folder_drive_id?: string;
  prefix_nomor_surat: string;
  aturan_akhir_pekan: 'sabtu_minggu' | 'minggu_saja';
  daftar_hari_libur: string[]; // YYYY-MM-DD
  komponen_cuti: KomponenCutiItem[];
  hak_akses_role: RoleAccessConfig;
  fonnte_token?: string;
  fonnte_aktif?: boolean;
  fonnte_template_pesan?: string;
}

export interface WhatsAppSendResult {
  attempted: boolean;
  sent: boolean;
  target?: string;
  message?: string;
}

export interface UserAccount {
  ID_User: string;
  Username: string;
  Password: string;
  Nama_Lengkap: string;
  NIP: string;
  Jabatan: string;
  Role: UserRole;
  Status_Aktif: 'Aktif' | 'Nonaktif';
}

export interface Pegawai {
  NIP: string;
  Nama_Lengkap: string;
  Pangkat_Golongan: string;
  Jabatan: string;
  Unit_Kerja: string;
  Masa_Kerja: string;
  Sisa_Cuti_Tahunan: number;
  No_HP: string;
}

export interface PengajuanCuti {
  ID_Pengajuan: string;
  Tanggal_Pengajuan: string;
  NIP: string;
  Nama_Pegawai: string;
  Pangkat_Golongan?: string;
  Jabatan?: string;
  Unit_Kerja?: string;
  Jenis_Cuti: string;
  Alasan_Cuti: string;
  Tanggal_Mulai: string;
  Tanggal_Selesai: string;
  Lama_Hari: number;
  Alamat_Selama_Cuti: string;
  Link_Lampiran_Drive: string;
  Nama_File_Lampiran?: string;
  Status_KTU: ApprovalStatus;
  Catatan_KTU: string;
  Status_Kepsek: ApprovalStatus;
  Catatan_Kepsek: string;
  Status_Akhir: 'Menunggu Verifikasi TU' | 'Menunggu Persetujuan Kepsek' | 'Disetujui' | 'Ditolak';
  Nomor_Surat?: string;
}

export interface PublicBootstrapData {
  pegawai: Pegawai[];
  pengaturan: PengaturanSistem;
}

export interface AuthSession {
  user: Omit<UserAccount, 'Password'>;
  permissions: RolePermissionMap;
}
