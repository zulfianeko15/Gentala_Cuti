import express from 'express';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { createServer as createViteServer } from 'vite';
import type {
  AuthSession,
  Pegawai,
  PengajuanCuti,
  PengaturanSistem,
  UserAccount,
  UserRole,
  WhatsAppSendResult,
} from './src/types/cuti.ts';
import {
  formatTanggalIndonesia,
  hitungHariKerja,
  toIsoDateLocal,
} from './src/utils/dateUtils.ts';
import {
  extractYouTubeVideoId,
  isDirectVideoFileUrl,
} from './src/utils/mediaUtils.ts';

interface DatabaseSchema {
  users: UserAccount[];
  pegawai: Pegawai[];
  pengajuan: PengajuanCuti[];
  pengaturan: PengaturanSistem;
}

const PERMANENT_GAS_URL =
  process.env.GAS_URL ||
  'https://script.google.com/macros/s/AKfycbwayG-XkkHIOcOLp_SZ-MVst0aTNVqe4mZzlBtvlgUzHnwqqkFg7NdFatHdsHK9HCTqWQ/exec';

const DEFAULT_FOLDER_DRIVE_ID =
  process.env.GOOGLE_DRIVE_FOLDER_ID || '1RpyFLIbSLF_WtFh3q3zlENoLql1WGE73';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'database.json');

const DEFAULT_FONNTE_TEMPLATE = [
  'Yth. {nama_pegawai}',
  '(NIP: {nip})',
  '',
  'Pengajuan cuti Anda pada sistem GENTALA CUTI {nama_instansi} telah *DISETUJUI* oleh Kepala Sekolah.',
  '',
  'Detail Pengajuan:',
  '- ID Pengajuan: {id_pengajuan}',
  '- No. Surat: {nomor_surat}',
  '- Jenis Cuti: {jenis_cuti}',
  '- Tanggal Cuti: {tanggal_mulai} s/d {tanggal_selesai} ({lama_hari} hari kerja)',
  '- Catatan Kepala Sekolah: {catatan_kepsek}',
  '',
  'Silakan cetak Surat Izin Cuti melalui portal GENTALA CUTI pada menu Cek Status, kemudian laporkan ke Kepala Tata Usaha untuk ditindaklanjuti.',
].join('\n');

let warnedHtmlFallback = false;

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getDefaultSettings(): PengaturanSistem {
  return {
    nama_instansi: 'SMP Negeri 004 Jambi',
    pemerintah_daerah: 'PEMERINTAH KOTA JAMBI',
    dinas_induk: 'DINAS PENDIDIKAN',
    alamat_sekolah: 'Jl. Hos Cokroaminoto No. 45, Kel. Simpang III Sipin, Kec. Kota Baru, Kota Jambi 36126',
    telepon_email: '',
    nama_kepsek: 'H. Ahmad Zulkarnain, S.Pd., M.Pd',
    nip_kepsek: '196905141994121003',
    nama_ktu: 'Dra. Hj. Nurhayati, M.Pd',
    nip_ktu: '197208171998032005',
    tahun_anggaran_aktif: String(new Date().getFullYear()),
    kop_surat_url: '/src/assets/images/logo_smpn4_jambi_1794892406851.jpg',
    logo_kiri_url: '/src/assets/images/logo_smpn4_jambi_1794892406851.jpg',
    logo_kanan_url: '',
    gambar_landing_url: '/src/assets/images/campus_smpn4_jambi_1794892421776.jpg',
    landing_media_tipe: 'gambar',
    folder_drive_id: DEFAULT_FOLDER_DRIVE_ID,
    prefix_nomor_surat: '800/SMPN04',
    aturan_akhir_pekan: 'sabtu_minggu',
    daftar_hari_libur: ['2026-12-25', '2027-01-01'],
    komponen_cuti: [
      {
        id: 'tahunan',
        nama: 'Cuti Tahunan',
        aktif: true,
        maks_hari: 12,
        potong_kuota_tahunan: true,
        wajib_lampiran: true,
        keterangan: 'Wajib melampirkan dokumen/surat permohonan pendukung.',
      },
      {
        id: 'sakit',
        nama: 'Cuti Sakit',
        aktif: true,
        maks_hari: 14,
        potong_kuota_tahunan: false,
        wajib_lampiran: true,
        keterangan: 'Wajib melampirkan surat keterangan dokter.',
      },
      {
        id: 'melahirkan',
        nama: 'Cuti Melahirkan',
        aktif: true,
        maks_hari: 90,
        potong_kuota_tahunan: false,
        wajib_lampiran: true,
        keterangan: 'Wajib melampirkan surat keterangan dokter/bidan.',
      },
      {
        id: 'alasan_penting',
        nama: 'Cuti Alasan Penting',
        aktif: true,
        maks_hari: 30,
        potong_kuota_tahunan: false,
        wajib_lampiran: true,
        keterangan: 'Wajib melampirkan dokumen bukti keperluan penting atau surat keluarga.',
      },
      {
        id: 'besar',
        nama: 'Cuti Besar',
        aktif: true,
        maks_hari: 90,
        potong_kuota_tahunan: false,
        wajib_lampiran: true,
        keterangan: 'Masa kerja minimal 5 tahun terus-menerus, wajib melampirkan berkas pendukung.',
      },
    ],
    hak_akses_role: {
      Admin: {
        verifikasi_tahap_1: true,
        persetujuan_tahap_2: true,
        kelola_pegawai: true,
        edit_kuota_cuti: true,
        hapus_data: true,
        override_persetujuan: true,
        cetak_surat: true,
        cetak_laporan: true,
        pengaturan_sistem: true,
      },
      'Kepala TU': {
        verifikasi_tahap_1: true,
        persetujuan_tahap_2: false,
        kelola_pegawai: false,
        edit_kuota_cuti: false,
        hapus_data: false,
        override_persetujuan: false,
        cetak_surat: true,
        cetak_laporan: true,
        pengaturan_sistem: false,
      },
      'Kepala Sekolah': {
        verifikasi_tahap_1: false,
        persetujuan_tahap_2: true,
        kelola_pegawai: false,
        edit_kuota_cuti: false,
        hapus_data: false,
        override_persetujuan: false,
        cetak_surat: true,
        cetak_laporan: true,
        pengaturan_sistem: false,
      },
    },
    fonnte_token: '',
    fonnte_aktif: true,
    fonnte_template_pesan: DEFAULT_FONNTE_TEMPLATE,
  };
}

function extractDriveFileId(url: string): string | null {
  const s = String(url || '').trim();
  if (!s) return null;
  const apiMatch = s.match(/^\/api\/drive-image\/([-\w]{10,})/);
  if (apiMatch) return apiMatch[1];
  const lh3Match = s.match(/lh3\.googleusercontent\.com\/d\/([-\w]{10,})/);
  if (lh3Match) return lh3Match[1];
  const fileMatch = s.match(/drive\.google\.com\/file\/d\/([-\w]{10,})/);
  if (fileMatch) return fileMatch[1];
  const idParamMatch = s.match(/drive\.google\.com\/.*[?&]id=([-\w]{10,})/);
  if (idParamMatch) return idParamMatch[1];
  return null;
}

function toAppImageUrl(url: string | undefined): string {
  const s = String(url || '').trim();
  if (!s) return '';
  const id = extractDriveFileId(s);
  if (id) return `/api/drive-image/${id}`;
  return s;
}

function toCanonicalDriveUrl(url: string | undefined): string {
  const s = String(url || '').trim();
  if (!s) return '';
  const id = extractDriveFileId(s);
  if (id) return `https://lh3.googleusercontent.com/d/${id}`;
  return s;
}

function toCanonicalDriveVideoUrl(url: string | undefined): string {
  const s = String(url || '').trim();
  if (!s) return '';
  const id = extractDriveFileId(s);
  if (id) return `https://drive.google.com/file/d/${id}/view`;
  return s;
}

function getCurrentYearWib(): number {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
    }).format(new Date())
  );
}

function incrementMasaKerja(raw: string, deltaYears: number): string {
  const val = String(raw || '').trim();
  if (!val || val === '-' || deltaYears <= 0) return val;

  const yearRegex = /(\d+)\s*(?:tahun|thn|th)\b/i;
  if (yearRegex.test(val)) {
    return val.replace(yearRegex, (_match, numStr) => {
      const nextYears = (parseInt(numStr, 10) || 0) + deltaYears;
      return `${nextYears} Tahun`;
    });
  }

  if (/^\d+$/.test(val)) {
    const nextYears = (parseInt(val, 10) || 0) + deltaYears;
    return `${nextYears} Tahun`;
  }

  const monthRegex = /^(\d+)\s*(?:bulan|bln)\b$/i;
  const monthMatch = val.match(monthRegex);
  if (monthMatch) {
    return `${deltaYears} Tahun ${monthMatch[1]} Bulan`;
  }

  const firstNum = val.match(/\d+/);
  if (firstNum) {
    const nextVal = (parseInt(firstNum[0], 10) || 0) + deltaYears;
    return val.replace(firstNum[0], String(nextVal));
  }

  return val;
}

let gasMasaKerjaSyncPromise: Promise<{ pegawai: Pegawai[]; pengaturan: PengaturanSistem }> | null = null;

function normalizePengaturan(raw?: Partial<PengaturanSistem>): PengaturanSistem {
  const def = getDefaultSettings();
  const logoKiriRaw = raw?.logo_kiri_url || raw?.kop_surat_url || def.logo_kiri_url;
  const kopRaw = raw?.kop_surat_url || raw?.logo_kiri_url || def.kop_surat_url;
  const logoKananRaw = raw?.logo_kanan_url || '';
  const gambarLandingRaw =
    raw?.gambar_landing_url !== undefined ? String(raw.gambar_landing_url).trim() : def.gambar_landing_url;
  const landingMediaType: 'gambar' | 'video' =
    raw?.landing_media_tipe === 'video' || raw?.landing_media_tipe === 'gambar'
      ? raw.landing_media_tipe
      : extractYouTubeVideoId(gambarLandingRaw) || isDirectVideoFileUrl(gambarLandingRaw)
        ? 'video'
        : 'gambar';
  const normalizedLandingUrl =
    landingMediaType === 'video'
      ? toCanonicalDriveVideoUrl(gambarLandingRaw)
      : toAppImageUrl(gambarLandingRaw);

  const merged: PengaturanSistem = {
    ...def,
    ...(raw || {}),
    folder_drive_id: String(raw?.folder_drive_id || '').trim() || DEFAULT_FOLDER_DRIVE_ID,
    logo_kiri_url: toAppImageUrl(logoKiriRaw),
    kop_surat_url: toAppImageUrl(kopRaw),
    logo_kanan_url: toAppImageUrl(logoKananRaw),
    gambar_landing_url: normalizedLandingUrl,
    landing_media_tipe: landingMediaType,
    komponen_cuti: (raw?.komponen_cuti && raw.komponen_cuti.length > 0
      ? raw.komponen_cuti
      : def.komponen_cuti
    ).map((c) => ({ ...c, wajib_lampiran: true })),
    hak_akses_role: raw?.hak_akses_role || def.hak_akses_role,
    fonnte_token: String(raw?.fonnte_token || '').trim(),
    fonnte_aktif:
      raw?.fonnte_aktif === undefined
        ? true
        : String(raw.fonnte_aktif).trim().toLowerCase() !== 'false',
    fonnte_template_pesan:
      String(raw?.fonnte_template_pesan || '').trim() || DEFAULT_FONNTE_TEMPLATE,
  };
  return merged;
}

function sanitizePublicPengaturan(pengaturan: PengaturanSistem): PengaturanSistem {
  const { fonnte_token: _hiddenToken, ...safe } = pengaturan;
  return safe;
}

function sanitizePublicPegawai(pegawai: Pegawai[]): Pegawai[] {
  return pegawai.map((p) => ({
    ...p,
    No_HP: '',
  }));
}

function normalizePhoneForFonnte(rawPhone: string | number | undefined): string {
  const digits = String(rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  if (digits.startsWith('62')) return digits;
  return digits;
}

function buildFonnteApprovalMessage(
  pengajuan: PengajuanCuti,
  pegawai: Pegawai | undefined,
  pengaturan: PengaturanSistem,
  catatanOverride?: string
): string {
  const tahunSurat = String(pengaturan.tahun_anggaran_aktif || new Date().getFullYear()).trim();
  const nomorSurat = `${pengaturan.prefix_nomor_surat || '800/SMPN04'}/${pengajuan.ID_Pengajuan}/${tahunSurat}`;
  const template =
    String(pengaturan.fonnte_template_pesan || '').trim() || DEFAULT_FONNTE_TEMPLATE;
  const catatanFinal =
    String(catatanOverride ?? pengajuan.Catatan_Kepsek ?? '').trim() || 'Disetujui';

  const tokens: Record<string, string> = {
    '{nama_pegawai}': pengajuan.Nama_Pegawai || pegawai?.Nama_Lengkap || '-',
    '{nip}': String(pengajuan.NIP || pegawai?.NIP || '-'),
    '{id_pengajuan}': pengajuan.ID_Pengajuan || '-',
    '{nomor_surat}': nomorSurat,
    '{jenis_cuti}': pengajuan.Jenis_Cuti || '-',
    '{tanggal_mulai}': formatTanggalIndonesia(pengajuan.Tanggal_Mulai),
    '{tanggal_selesai}': formatTanggalIndonesia(pengajuan.Tanggal_Selesai),
    '{lama_hari}': String(pengajuan.Lama_Hari ?? 0),
    '{alasan_cuti}': pengajuan.Alasan_Cuti || '-',
    '{alamat_cuti}': pengajuan.Alamat_Selama_Cuti || '-',
    '{catatan_kepsek}': catatanFinal,
    '{nama_instansi}': pengaturan.nama_instansi || 'SMP Negeri 004 Jambi',
    '{nama_kepsek}': pengaturan.nama_kepsek || 'Kepala Sekolah',
  };

  let msg = template;
  for (const [key, val] of Object.entries(tokens)) {
    msg = msg.split(key).join(val);
  }
  return msg;
}

async function sendFonnteWhatsApp(
  token: string,
  rawTargetPhone: string | number | undefined,
  message: string
): Promise<WhatsAppSendResult> {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return {
      attempted: false,
      sent: false,
      message: 'Token API Fonnte belum diatur pada Pengaturan Admin.',
    };
  }
  const target = normalizePhoneForFonnte(rawTargetPhone);
  if (!target || target.length < 9) {
    return {
      attempted: false,
      sent: false,
      message: 'Nomor WhatsApp pegawai tidak valid atau belum diisi.',
    };
  }

  try {
    const body = new URLSearchParams({
      target,
      message,
      countryCode: '62',
    });
    const resp = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: cleanToken,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(15000),
    });

    const text = await resp.text();
    let parsed: { status?: boolean; detail?: string; reason?: string } = {};
    try {
      parsed = JSON.parse(text) as { status?: boolean; detail?: string; reason?: string };
    } catch {
      parsed = { status: resp.ok, reason: text.slice(0, 160) };
    }

    const ok = Boolean(resp.ok && parsed.status);
    return {
      attempted: true,
      sent: ok,
      target,
      message:
        parsed.detail ||
        parsed.reason ||
        (ok ? `Notifikasi WhatsApp terkirim ke ${target}.` : 'Fonnte menolak pengiriman pesan.'),
    };
  } catch (err) {
    return {
      attempted: true,
      sent: false,
      target,
      message:
        err instanceof Error ? err.message : 'Gagal menghubungi server Fonnte.',
    };
  }
}

async function sendFonnteApprovalIfEnabled(
  pengajuan: PengajuanCuti | undefined,
  pegawai: Pegawai | undefined,
  pengaturan: PengaturanSistem,
  catatanOverride?: string
): Promise<WhatsAppSendResult> {
  if (!pengajuan) {
    return { attempted: false, sent: false, message: 'Data pengajuan tidak ditemukan.' };
  }
  if (pengaturan.fonnte_aktif === false) {
    return {
      attempted: false,
      sent: false,
      message: 'Notifikasi WhatsApp Fonnte sedang dinonaktifkan di Pengaturan Admin.',
    };
  }
  const token = String(pengaturan.fonnte_token || '').trim();
  if (!token) {
    return {
      attempted: false,
      sent: false,
      message: 'Kode token Fonnte belum diisi di Pengaturan Admin.',
    };
  }
  const msg = buildFonnteApprovalMessage(pengajuan, pegawai, pengaturan, catatanOverride);
  return sendFonnteWhatsApp(token, pegawai?.No_HP, msg);
}

type GasCallResult<T> = { active: true; data: T } | { active: false };

async function callGasApi<T>(
  method: 'GET' | 'POST',
  action: string,
  payload?: Record<string, unknown>,
  queryParams?: Record<string, string>
): Promise<GasCallResult<T>> {
  try {
    let url = PERMANENT_GAS_URL;
    const init: RequestInit = {
      method,
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    };

    if (method === 'GET') {
      const qs = new URLSearchParams({ action, ...(queryParams || {}) });
      url = `${PERMANENT_GAS_URL}?${qs.toString()}`;
    } else {
      init.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
      init.body = JSON.stringify({ action, ...(payload || {}) });
    }

    const response = await fetch(url, init);
    const text = await response.text();
    const trimmed = text.trim();

    if (!trimmed || trimmed.startsWith('<')) {
      if (!warnedHtmlFallback) {
        warnedHtmlFallback = true;
        console.warn(
          '[GAS_URL] Deployment GAS saat ini mengembalikan HTML (belum berisi handler JSON doGet/doPost terbaru). Menggunakan penyimpanan lokal sementara hingga Code.gs diperbarui dan di-deploy Versi Baru.'
        );
      }
      return { active: false };
    }

    const parsed = JSON.parse(trimmed) as T & { success?: boolean; error?: string };
    if (
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      parsed.error &&
      parsed.success === false
    ) {
      throw new Error(String(parsed.error));
    }

    return { active: true, data: parsed };
  } catch (err) {
    if (err instanceof SyntaxError || (err instanceof Error && err.name === 'AbortError')) {
      return { active: false };
    }
    if (err instanceof TypeError) {
      // Network error
      return { active: false };
    }
    throw err;
  }
}

function seedDatabase(): DatabaseSchema {
  const users: UserAccount[] = [
    {
      ID_User: 'USR-001',
      Username: 'admin',
      Password: 'admin123',
      Nama_Lengkap: 'Operator Kepegawaian',
      NIP: '198804122014021002',
      Jabatan: 'Admin Kepegawaian',
      Role: 'Admin',
      Status_Aktif: 'Aktif',
    },
    {
      ID_User: 'USR-002',
      Username: 'ktu',
      Password: 'ktu123',
      Nama_Lengkap: 'Dra. Hj. Nurhayati, M.Pd',
      NIP: '197208171998032005',
      Jabatan: 'Kepala Tata Usaha',
      Role: 'Kepala TU',
      Status_Aktif: 'Aktif',
    },
    {
      ID_User: 'USR-003',
      Username: 'kepsek',
      Password: 'kepsek123',
      Nama_Lengkap: 'H. Ahmad Zulkarnain, S.Pd., M.Pd',
      NIP: '196905141994121003',
      Jabatan: 'Kepala Sekolah',
      Role: 'Kepala Sekolah',
      Status_Aktif: 'Aktif',
    },
  ];

  const pegawai: Pegawai[] = [
    {
      NIP: '198103152006041008',
      Nama_Lengkap: 'Budi Santoso, S.Pd',
      Pangkat_Golongan: 'Penata Tk. I / III.d',
      Jabatan: 'Guru Matematika',
      Unit_Kerja: 'SMP Negeri 004 Jambi',
      Masa_Kerja: '18 Tahun',
      Sisa_Cuti_Tahunan: 12,
      No_HP: '081274011101',
    },
    {
      NIP: '198507222010012014',
      Nama_Lengkap: 'Siti Aminah, S.Pd., M.Pd',
      Pangkat_Golongan: 'Penata / III.c',
      Jabatan: 'Guru Bahasa Indonesia',
      Unit_Kerja: 'SMP Negeri 004 Jambi',
      Masa_Kerja: '14 Tahun',
      Sisa_Cuti_Tahunan: 10,
      No_HP: '081274011102',
    },
    {
      NIP: '197911042005011007',
      Nama_Lengkap: 'Dedi Kurniawan, S.Si',
      Pangkat_Golongan: 'Pembina / IV.a',
      Jabatan: 'Guru IPA Terpadu',
      Unit_Kerja: 'SMP Negeri 004 Jambi',
      Masa_Kerja: '19 Tahun',
      Sisa_Cuti_Tahunan: 9,
      No_HP: '081274011103',
    },
    {
      NIP: '199002182019032009',
      Nama_Lengkap: 'Rina Marlina, S.Pd',
      Pangkat_Golongan: 'Penata Muda Tk. I / III.b',
      Jabatan: 'Guru Bahasa Inggris',
      Unit_Kerja: 'SMP Negeri 004 Jambi',
      Masa_Kerja: '6 Tahun',
      Sisa_Cuti_Tahunan: 12,
      No_HP: '081274011104',
    },
    {
      NIP: '199309102022211004',
      Nama_Lengkap: 'Fajar Pratama, S.Kom',
      Pangkat_Golongan: 'Ahli Pertama / IX (PPPK)',
      Jabatan: 'Guru Informatika',
      Unit_Kerja: 'SMP Negeri 004 Jambi',
      Masa_Kerja: '3 Tahun',
      Sisa_Cuti_Tahunan: 12,
      No_HP: '081274011105',
    },
    {
      NIP: '198706252014032003',
      Nama_Lengkap: 'Yuliana Putri, A.Md',
      Pangkat_Golongan: 'Pengatur Tk. I / II.d',
      Jabatan: 'Staf Tata Usaha',
      Unit_Kerja: 'SMP Negeri 004 Jambi',
      Masa_Kerja: '11 Tahun',
      Sisa_Cuti_Tahunan: 11,
      No_HP: '081274011106',
    },
  ];

  const pengajuan: PengajuanCuti[] = [
    {
      ID_Pengajuan: 'CT-20261110-001',
      Tanggal_Pengajuan: '2026-11-10',
      NIP: '198507222010012014',
      Nama_Pegawai: 'Siti Aminah, S.Pd., M.Pd',
      Jenis_Cuti: 'Cuti Tahunan',
      Alasan_Cuti: 'Keperluan acara keluarga di luar kota',
      Tanggal_Mulai: '2026-11-18',
      Tanggal_Selesai: '2026-11-19',
      Lama_Hari: 2,
      Alamat_Selama_Cuti: 'Jl. Jenderal Sudirman No. 18, Muara Bungo',
      Link_Lampiran_Drive: '',
      Status_KTU: 'Disetujui',
      Catatan_KTU: 'Kuota cuti mencukupi dan jadwal mengajar sudah dikoordinasikan dengan guru piket.',
      Status_Kepsek: 'Disetujui',
      Catatan_Kepsek: 'Disetujui. Harap menyerahkan tugas pengganti kelas.',
      Status_Akhir: 'Disetujui',
    },
    {
      ID_Pengajuan: 'CT-20261114-002',
      Tanggal_Pengajuan: '2026-11-14',
      NIP: '199002182019032009',
      Nama_Pegawai: 'Rina Marlina, S.Pd',
      Jenis_Cuti: 'Cuti Alasan Penting',
      Alasan_Cuti: 'Mendampingi orang tua menjalani kontrol rawat jalan di RSUD Raden Mattaher',
      Tanggal_Mulai: '2026-11-23',
      Tanggal_Selesai: '2026-11-24',
      Lama_Hari: 2,
      Alamat_Selama_Cuti: 'Perumahan Villa Kenali Permai Blok C-12, Kota Jambi',
      Link_Lampiran_Drive: '',
      Status_KTU: 'Disetujui',
      Catatan_KTU: 'Berkas keterangan keluarga telah diperiksa.',
      Status_Kepsek: 'Menunggu',
      Catatan_Kepsek: '',
      Status_Akhir: 'Menunggu Persetujuan Kepsek',
    },
    {
      ID_Pengajuan: 'CT-20261116-003',
      Tanggal_Pengajuan: '2026-11-16',
      NIP: '198103152006041008',
      Nama_Pegawai: 'Budi Santoso, S.Pd',
      Jenis_Cuti: 'Cuti Tahunan',
      Alasan_Cuti: 'Urusan keluarga mendesak',
      Tanggal_Mulai: '2026-11-25',
      Tanggal_Selesai: '2026-11-27',
      Lama_Hari: 3,
      Alamat_Selama_Cuti: 'Jl. Pattimura No. 9, Kel. Nusa Indah, Kota Jambi',
      Link_Lampiran_Drive: '',
      Status_KTU: 'Menunggu',
      Catatan_KTU: '',
      Status_Kepsek: 'Menunggu',
      Catatan_Kepsek: '',
      Status_Akhir: 'Menunggu Verifikasi TU',
    },
  ];

  return {
    users,
    pegawai,
    pengajuan,
    pengaturan: getDefaultSettings(),
  };
}

function setupDatabase(): DatabaseSchema {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const initial = seedDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  const parsed = JSON.parse(raw) as DatabaseSchema;
  let dirty = false;
  const def = getDefaultSettings();

  if (parsed.pengaturan.telepon_email === 'Telp. (0741) 62404 | Email: tatausaha@smpn4jambi.sch.id') {
    parsed.pengaturan.telepon_email = '';
    dirty = true;
  }
  if (parsed.pengaturan.logo_kiri_url === undefined) {
    parsed.pengaturan.logo_kiri_url = parsed.pengaturan.kop_surat_url || def.logo_kiri_url;
    dirty = true;
  }
  if (parsed.pengaturan.logo_kanan_url === undefined) {
    parsed.pengaturan.logo_kanan_url = '';
    dirty = true;
  }
  if (parsed.pengaturan.gambar_landing_url === undefined) {
    parsed.pengaturan.gambar_landing_url = def.gambar_landing_url;
    dirty = true;
  }
  if (!String(parsed.pengaturan.folder_drive_id || '').trim()) {
    parsed.pengaturan.folder_drive_id = DEFAULT_FOLDER_DRIVE_ID;
    dirty = true;
  }
  if (Array.isArray(parsed.pengaturan.komponen_cuti)) {
    const hasOptional = parsed.pengaturan.komponen_cuti.some((c) => !c.wajib_lampiran);
    if (hasOptional) {
      parsed.pengaturan.komponen_cuti = parsed.pengaturan.komponen_cuti.map((c) => ({
        ...c,
        wajib_lampiran: true,
      }));
      dirty = true;
    }
  }

  if (dirty) {
    saveDatabase(parsed);
  }
  return parsed;
}

function saveDatabase(db: DatabaseSchema): void {
  ensureDirectories();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

function enrichPengajuan(db: DatabaseSchema): PengajuanCuti[] {
  const pegMap = new Map(db.pegawai.map((p) => [p.NIP, p]));
  return [...db.pengajuan]
    .map((item) => {
      const p = pegMap.get(item.NIP);
      return {
        ...item,
        Pangkat_Golongan: p?.Pangkat_Golongan || '-',
        Jabatan: p?.Jabatan || '-',
        Unit_Kerja: p?.Unit_Kerja || db.pengaturan.nama_instansi,
      };
    })
    .reverse();
}

async function startServer(): Promise<void> {
  setupDatabase();

  const app = express();
  app.use(express.json({ limit: '35mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  async function syncGasMasaKerjaIfYearChanged(
    pegawaiRaw: Pegawai[],
    pengaturanRaw?: Partial<PengaturanSistem>
  ): Promise<{ pegawai: Pegawai[]; pengaturan: PengaturanSistem }> {
    const currentYear = getCurrentYearWib();
    const recordedYear = Number(pengaturanRaw?.masa_kerja_tahun_terakhir || 0);
    const normalized = normalizePengaturan(pengaturanRaw);

    if (recordedYear === currentYear) {
      return { pegawai: pegawaiRaw, pengaturan: normalized };
    }

    if (gasMasaKerjaSyncPromise) {
      return gasMasaKerjaSyncPromise;
    }

    gasMasaKerjaSyncPromise = (async () => {
      try {
        let updatedPegawai = pegawaiRaw;
        if (recordedYear > 0 && currentYear > recordedYear) {
          const delta = currentYear - recordedYear;
          updatedPegawai = [];
          for (const p of pegawaiRaw) {
            const nextMasa = incrementMasaKerja(p.Masa_Kerja, delta);
            if (nextMasa !== String(p.Masa_Kerja || '').trim()) {
              const nextPeg = { ...p, Masa_Kerja: nextMasa };
              await callGasApi<{ success: boolean }>('POST', 'simpanPegawai', {
                payload: nextPeg,
                isEdit: true,
              });
              updatedPegawai.push(nextPeg);
            } else {
              updatedPegawai.push(p);
            }
          }
        }

        let fullRawPengaturan = pengaturanRaw;
        if (fullRawPengaturan?.fonnte_token === undefined) {
          const dashRes = await callGasApi<{ pengaturan?: Partial<PengaturanSistem> }>(
            'GET',
            'getDashboardData'
          );
          if (dashRes.active && dashRes.data?.pengaturan) {
            fullRawPengaturan = {
              ...dashRes.data.pengaturan,
              ...pengaturanRaw,
              fonnte_token: dashRes.data.pengaturan.fonnte_token ?? '',
            };
          }
        }
        const fullNormalized = normalizePengaturan(fullRawPengaturan);

        const canonicalToSave: PengaturanSistem = {
          ...fullNormalized,
          masa_kerja_tahun_terakhir: String(currentYear),
          logo_kiri_url: toCanonicalDriveUrl(pengaturanRaw?.logo_kiri_url || normalized.logo_kiri_url),
          kop_surat_url: toCanonicalDriveUrl(
            pengaturanRaw?.kop_surat_url || pengaturanRaw?.logo_kiri_url || normalized.kop_surat_url
          ),
          logo_kanan_url: toCanonicalDriveUrl(pengaturanRaw?.logo_kanan_url || normalized.logo_kanan_url),
          gambar_landing_url:
            fullNormalized.landing_media_tipe === 'video'
              ? toCanonicalDriveVideoUrl(pengaturanRaw?.gambar_landing_url || normalized.gambar_landing_url)
              : toCanonicalDriveUrl(pengaturanRaw?.gambar_landing_url || normalized.gambar_landing_url),
        };

        await callGasApi<{ success: boolean }>('POST', 'simpanPengaturanSistem', {
          settings: canonicalToSave,
        });

        return {
          pegawai: updatedPegawai,
          pengaturan: {
            ...normalized,
            masa_kerja_tahun_terakhir: String(currentYear),
          },
        };
      } catch {
        return { pegawai: pegawaiRaw, pengaturan: normalized };
      } finally {
        gasMasaKerjaSyncPromise = null;
      }
    })();

    return gasMasaKerjaSyncPromise;
  }

  function syncLocalMasaKerjaIfYearChanged(db: DatabaseSchema): void {
    const currentYear = getCurrentYearWib();
    const recordedYear = Number(db.pengaturan.masa_kerja_tahun_terakhir || 0);
    if (!recordedYear) {
      db.pengaturan.masa_kerja_tahun_terakhir = String(currentYear);
      saveDatabase(db);
      return;
    }
    if (currentYear > recordedYear) {
      const delta = currentYear - recordedYear;
      db.pegawai = db.pegawai.map((p) => ({
        ...p,
        Masa_Kerja: incrementMasaKerja(p.Masa_Kerja, delta),
      }));
      db.pengaturan.masa_kerja_tahun_terakhir = String(currentYear);
      saveDatabase(db);
    }
  }

  // Public Bootstrap (prioritizes permanent GAS_URL Spreadsheet)
  app.get('/api/public/bootstrap', async (_req, res) => {
    try {
      const gasRes = await callGasApi<{ pegawai: Pegawai[]; pengaturan: PengaturanSistem }>(
        'GET',
        'getPublicBootstrap'
      );
      if (gasRes.active) {
        const synced = await syncGasMasaKerjaIfYearChanged(
          gasRes.data.pegawai || [],
          gasRes.data.pengaturan
        );
        res.json({
          pegawai: sanitizePublicPegawai(synced.pegawai),
          pengaturan: sanitizePublicPengaturan(synced.pengaturan),
        });
        return;
      }
      const db = setupDatabase();
      syncLocalMasaKerjaIfYearChanged(db);
      res.json({
        pegawai: sanitizePublicPegawai(db.pegawai),
        pengaturan: sanitizePublicPengaturan(db.pengaturan),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat bootstrap.' });
    }
  });

  // Public Status Check
  app.get('/api/public/status', async (req, res) => {
    const q = String(req.query.query || '').trim();
    if (!q) {
      res.json([]);
      return;
    }
    try {
      const gasRes = await callGasApi<PengajuanCuti[]>(
        'GET',
        'cekStatusPengajuan',
        undefined,
        { query: q }
      );
      if (gasRes.active) {
        res.json(gasRes.data || []);
        return;
      }
      const db = setupDatabase();
      const lower = q.toLowerCase();
      const matched = enrichPengajuan(db).filter(
        (item) =>
          item.ID_Pengajuan.toLowerCase().includes(lower) ||
          item.NIP.toLowerCase().includes(lower) ||
          item.Nama_Pegawai.toLowerCase().includes(lower)
      );
      res.json(matched);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal melacak pengajuan.' });
    }
  });

  // Public Submit Leave Request (ALL fields including attachment mandatory)
  app.post('/api/public/pengajuan', async (req, res) => {
    const {
      NIP,
      Jenis_Cuti,
      Alasan_Cuti,
      Tanggal_Mulai,
      Tanggal_Selesai,
      Alamat_Selama_Cuti,
      File_Base64,
      File_Name,
      File_Mime,
    } = req.body as {
      NIP?: string;
      Jenis_Cuti?: string;
      Alasan_Cuti?: string;
      Tanggal_Mulai?: string;
      Tanggal_Selesai?: string;
      Alamat_Selama_Cuti?: string;
      File_Base64?: string;
      File_Name?: string;
      File_Mime?: string;
    };

    const nipClean = String(NIP || '').trim();
    const jenisClean = String(Jenis_Cuti || '').trim();
    const alasanClean = String(Alasan_Cuti || '').trim();
    const tglMulaiClean = String(Tanggal_Mulai || '').trim();
    const tglSelesaiClean = String(Tanggal_Selesai || '').trim();
    const alamatClean = String(Alamat_Selama_Cuti || '').trim();

    if (!nipClean || !jenisClean || !alasanClean || !tglMulaiClean || !tglSelesaiClean || !alamatClean) {
      res.status(400).json({ error: 'Seluruh komponen pengisian formulir pengajuan cuti wajib diisi.' });
      return;
    }

    if (!File_Base64 || !File_Name) {
      res.status(400).json({
        error: 'Berkas pendukung (PDF/JPG/PNG) wajib diunggah untuk seluruh jenis pengajuan cuti.',
      });
      return;
    }

    try {
      const gasRes = await callGasApi<{
        success: boolean;
        ID_Pengajuan: string;
        Lama_Hari: number;
        Link_Lampiran_Drive: string;
      }>('POST', 'submitPengajuanCuti', {
        payload: {
          NIP: nipClean,
          Jenis_Cuti: jenisClean,
          Alasan_Cuti: alasanClean,
          Tanggal_Mulai: tglMulaiClean,
          Tanggal_Selesai: tglSelesaiClean,
          Alamat_Selama_Cuti: alamatClean,
          File_Base64,
          File_Name,
          File_Mime: File_Mime || '',
        },
      });

      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      // Fallback lokal jika deployment GAS_URL belum diperbarui ke handler JSON terbaru
      const db = setupDatabase();
      const pegawai = db.pegawai.find((p) => p.NIP === nipClean);
      if (!pegawai) {
        res.status(400).json({ error: 'Data pegawai dengan NIP tersebut tidak ditemukan.' });
        return;
      }

      const lamaHari = hitungHariKerja(
        tglMulaiClean,
        tglSelesaiClean,
        db.pengaturan.aturan_akhir_pekan,
        db.pengaturan.daftar_hari_libur
      );
      if (lamaHari <= 0) {
        res.status(400).json({ error: 'Rentang tanggal tidak menghasilkan hari kerja efektif.' });
        return;
      }

      const komponen = db.pengaturan.komponen_cuti.find((c) => c.nama === jenisClean);
      if (komponen && !komponen.aktif) {
        res.status(400).json({ error: `Jenis cuti "${jenisClean}" sedang dinonaktifkan.` });
        return;
      }
      if (komponen && lamaHari > komponen.maks_hari) {
        res.status(400).json({
          error: `Durasi melebihi batas maksimal ${jenisClean} (${komponen.maks_hari} hari kerja).`,
        });
        return;
      }
      if ((komponen?.potong_kuota_tahunan || jenisClean === 'Cuti Tahunan') && lamaHari > pegawai.Sisa_Cuti_Tahunan) {
        res.status(400).json({
          error: `Sisa cuti tahunan tidak mencukupi (tersedia ${pegawai.Sisa_Cuti_Tahunan} hari, diajukan ${lamaHari} hari).`,
        });
        return;
      }

      const cleanBase64 = File_Base64.includes('base64,') ? File_Base64.split('base64,')[1] : File_Base64;
      const safeName = `${Date.now()}_${File_Name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, safeName), Buffer.from(cleanBase64, 'base64'));
      const lampiranUrl = `/uploads/${safeName}`;

      const today = toIsoDateLocal(new Date());
      const compact = today.replace(/-/g, '');
      const seq = String(db.pengajuan.length + 1).padStart(3, '0');
      const idPengajuan = `CT-${compact}-${seq}`;

      const newItem: PengajuanCuti = {
        ID_Pengajuan: idPengajuan,
        Tanggal_Pengajuan: today,
        NIP: pegawai.NIP,
        Nama_Pegawai: pegawai.Nama_Lengkap,
        Jenis_Cuti: jenisClean,
        Alasan_Cuti: alasanClean,
        Tanggal_Mulai: tglMulaiClean,
        Tanggal_Selesai: tglSelesaiClean,
        Lama_Hari: lamaHari,
        Alamat_Selama_Cuti: alamatClean,
        Link_Lampiran_Drive: lampiranUrl,
        Nama_File_Lampiran: File_Name,
        Status_KTU: 'Menunggu',
        Catatan_KTU: '',
        Status_Kepsek: 'Menunggu',
        Catatan_Kepsek: '',
        Status_Akhir: 'Menunggu Verifikasi TU',
      };

      db.pengajuan.push(newItem);
      saveDatabase(db);

      res.json({
        success: true,
        ID_Pengajuan: idPengajuan,
        Lama_Hari: lamaHari,
        Link_Lampiran_Drive: lampiranUrl,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengirim pengajuan cuti.',
      });
    }
  });

  // Auth Login
  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body as { username: string; password: string };
    try {
      const gasRes = await callGasApi<
        { success: true; user: AuthSession['user']; permissions: AuthSession['permissions'] } |
        { success: false; message: string }
      >('POST', 'loginUser', { username, password });

      if (gasRes.active) {
        if (!gasRes.data.success) {
          res.status(401).json({ error: gasRes.data.message || 'Username atau password salah.' });
          return;
        }
        res.json({
          user: gasRes.data.user,
          permissions: gasRes.data.permissions,
        });
        return;
      }

      const db = setupDatabase();
      const found = db.users.find(
        (u) => u.Username.trim() === String(username || '').trim() && u.Password === String(password || '')
      );
      if (!found) {
        res.status(401).json({ error: 'Username atau password salah.' });
        return;
      }
      if (found.Status_Aktif !== 'Aktif') {
        res.status(403).json({ error: 'Akun ini sedang dinonaktifkan oleh Administrator.' });
        return;
      }
      const { Password: _p, ...safeUser } = found;
      res.json({
        user: safeUser,
        permissions: db.pengaturan.hak_akses_role[found.Role],
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses login.' });
    }
  });

  // Dashboard Data
  app.get('/api/dashboard/data', async (_req, res) => {
    try {
      const gasRes = await callGasApi<{
        pegawai: Pegawai[];
        pengajuan: PengajuanCuti[];
        users: UserAccount[];
        pengaturan: PengaturanSistem;
      }>('GET', 'getDashboardData');

      if (gasRes.active) {
        const synced = await syncGasMasaKerjaIfYearChanged(
          gasRes.data.pegawai || [],
          gasRes.data.pengaturan
        );
        res.json({
          pegawai: synced.pegawai,
          pengajuan: gasRes.data.pengajuan || [],
          users: gasRes.data.users || [],
          pengaturan: synced.pengaturan,
        });
        return;
      }

      const db = setupDatabase();
      syncLocalMasaKerjaIfYearChanged(db);
      res.json({
        pegawai: db.pegawai,
        pengajuan: enrichPengajuan(db),
        users: db.users,
        pengaturan: db.pengaturan,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat data dashboard.' });
    }
  });

  // Stage 1: Kepala TU Verification
  app.post('/api/pengajuan/verifikasi-ktu', async (req, res) => {
    const { idPengajuan, keputusan, catatan } = req.body as {
      idPengajuan: string;
      keputusan: 'Disetujui' | 'Ditolak';
      catatan: string;
    };
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'verifikasiKepalaTU', {
        idPengajuan,
        keputusan,
        catatan,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const item = db.pengajuan.find((p) => p.ID_Pengajuan === idPengajuan);
      if (!item) {
        res.status(404).json({ error: 'ID Pengajuan tidak ditemukan.' });
        return;
      }
      item.Status_KTU = keputusan;
      item.Catatan_KTU = catatan || '';
      if (keputusan === 'Ditolak') {
        item.Status_Kepsek = 'Ditolak';
        item.Status_Akhir = 'Ditolak';
      } else {
        item.Status_Akhir = 'Menunggu Persetujuan Kepsek';
      }
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memverifikasi pengajuan.' });
    }
  });

  // Stage 2: Kepala Sekolah Final Approval
  app.post('/api/pengajuan/persetujuan-kepsek', async (req, res) => {
    const { idPengajuan, keputusan, catatan } = req.body as {
      idPengajuan: string;
      keputusan: 'Disetujui' | 'Ditolak';
      catatan: string;
    };
    try {
      const gasRes = await callGasApi<{
        success: boolean;
        whatsapp?: WhatsAppSendResult;
      }>('POST', 'persetujuanKepalaSekolah', {
        idPengajuan,
        keputusan,
        catatan,
      });
      if (gasRes.active) {
        if (keputusan === 'Disetujui' && !gasRes.data.whatsapp?.sent) {
          let whatsapp: WhatsAppSendResult = gasRes.data.whatsapp || {
            attempted: false,
            sent: false,
            message: 'Data pegawai/pengaturan belum tersedia untuk notifikasi.',
          };
          try {
            const dashRes = await callGasApi<{
              pegawai: Pegawai[];
              pengajuan: PengajuanCuti[];
              pengaturan: PengaturanSistem;
            }>('GET', 'getDashboardData');
            if (dashRes.active) {
              const peng = normalizePengaturan(dashRes.data.pengaturan);
              const item = (dashRes.data.pengajuan || []).find(
                (p) => p.ID_Pengajuan === idPengajuan
              );
              const peg = item
                ? (dashRes.data.pegawai || []).find(
                    (p) => String(p.NIP || '').trim() === String(item.NIP || '').trim()
                  )
                : undefined;
              whatsapp = await sendFonnteApprovalIfEnabled(item, peg, peng, catatan);
            }
          } catch {
            // Tetap kembalikan sukses persetujuan jika lookup WA gagal
          }
          res.json({ ...gasRes.data, whatsapp });
          return;
        }
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const item = db.pengajuan.find((p) => p.ID_Pengajuan === idPengajuan);
      if (!item) {
        res.status(404).json({ error: 'ID Pengajuan tidak ditemukan.' });
        return;
      }
      const prevStatus = item.Status_Akhir;
      item.Status_Kepsek = keputusan;
      item.Catatan_Kepsek = catatan || '';
      item.Status_Akhir = keputusan;

      const komp = db.pengaturan.komponen_cuti.find((c) => c.nama === item.Jenis_Cuti);
      const shouldDeduct = Boolean(komp?.potong_kuota_tahunan) || item.Jenis_Cuti === 'Cuti Tahunan';
      const peg = db.pegawai.find((p) => p.NIP === item.NIP);

      if (keputusan === 'Disetujui' && prevStatus !== 'Disetujui' && shouldDeduct && peg) {
        peg.Sisa_Cuti_Tahunan = Math.max(0, peg.Sisa_Cuti_Tahunan - item.Lama_Hari);
      }

      saveDatabase(db);
      let whatsapp: WhatsAppSendResult | undefined;
      if (keputusan === 'Disetujui') {
        whatsapp = await sendFonnteApprovalIfEnabled(item, peg, db.pengaturan, catatan);
      }
      res.json({ success: true, whatsapp });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan persetujuan.' });
    }
  });

  // Admin Override
  app.post('/api/pengajuan/override', async (req, res) => {
    const payload = req.body as PengajuanCuti;
    try {
      const gasRes = await callGasApi<{
        success: boolean;
        whatsapp?: WhatsAppSendResult;
      }>('POST', 'overridePengajuanAdmin', {
        payload,
      });
      if (gasRes.active) {
        const gasOldVersion = !('whatsapp' in gasRes.data);
        const gasTriedAndFailed = Boolean(gasRes.data.whatsapp && !gasRes.data.whatsapp.sent);
        if (
          payload.Status_Kepsek === 'Disetujui' &&
          payload.Status_Akhir === 'Disetujui' &&
          (gasOldVersion || gasTriedAndFailed)
        ) {
          let whatsapp: WhatsAppSendResult | undefined = gasRes.data.whatsapp || undefined;
          try {
            const dashRes = await callGasApi<{
              pegawai: Pegawai[];
              pengajuan: PengajuanCuti[];
              pengaturan: PengaturanSistem;
            }>('GET', 'getDashboardData');
            if (dashRes.active) {
              const peng = normalizePengaturan(dashRes.data.pengaturan);
              const item = (dashRes.data.pengajuan || []).find(
                (p) => p.ID_Pengajuan === payload.ID_Pengajuan
              );
              const peg = item
                ? (dashRes.data.pegawai || []).find(
                    (p) => String(p.NIP || '').trim() === String(item.NIP || '').trim()
                  )
                : undefined;
              whatsapp = await sendFonnteApprovalIfEnabled(
                item,
                peg,
                peng,
                payload.Catatan_Kepsek
              );
            }
          } catch {
            // Tetap sukses
          }
          res.json({ ...gasRes.data, whatsapp });
          return;
        }
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const item = db.pengajuan.find((p) => p.ID_Pengajuan === payload.ID_Pengajuan);
      if (!item) {
        res.status(404).json({ error: 'Pengajuan tidak ditemukan.' });
        return;
      }
      const prevStatus = item.Status_Akhir;
      item.Status_KTU = payload.Status_KTU;
      item.Catatan_KTU = payload.Catatan_KTU || '';
      item.Status_Kepsek = payload.Status_Kepsek;
      item.Catatan_Kepsek = payload.Catatan_Kepsek || '';
      item.Status_Akhir = payload.Status_Akhir;

      const komp = db.pengaturan.komponen_cuti.find((c) => c.nama === item.Jenis_Cuti);
      const shouldDeduct = Boolean(komp?.potong_kuota_tahunan) || item.Jenis_Cuti === 'Cuti Tahunan';
      const peg = db.pegawai.find((p) => p.NIP === item.NIP);
      if (payload.Status_Akhir === 'Disetujui' && prevStatus !== 'Disetujui' && shouldDeduct && peg) {
        peg.Sisa_Cuti_Tahunan = Math.max(0, peg.Sisa_Cuti_Tahunan - item.Lama_Hari);
      }

      saveDatabase(db);
      let whatsapp: WhatsAppSendResult | undefined;
      if (
        prevStatus !== 'Disetujui' &&
        payload.Status_Kepsek === 'Disetujui' &&
        payload.Status_Akhir === 'Disetujui'
      ) {
        whatsapp = await sendFonnteApprovalIfEnabled(
          item,
          peg,
          db.pengaturan,
          payload.Catatan_Kepsek
        );
      }
      res.json({ success: true, whatsapp });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal override status.' });
    }
  });

  // Delete Pengajuan
  app.delete('/api/pengajuan/:id', async (req, res) => {
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'hapusPengajuan', {
        idPengajuan: req.params.id,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const idx = db.pengajuan.findIndex((p) => p.ID_Pengajuan === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pengajuan tidak ditemukan.' });
        return;
      }
      db.pengajuan.splice(idx, 1);
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus pengajuan.' });
    }
  });

  // Pegawai CRUD + Import
  app.post('/api/pegawai', async (req, res) => {
    const payload = req.body as Pegawai;
    if (!payload.NIP || !payload.Nama_Lengkap) {
      res.status(400).json({ error: 'NIP dan Nama Lengkap wajib diisi.' });
      return;
    }
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'simpanPegawai', {
        payload,
        isEdit: false,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      if (db.pegawai.some((p) => p.NIP === payload.NIP.trim())) {
        res.status(400).json({ error: 'NIP pegawai sudah terdaftar.' });
        return;
      }
      db.pegawai.push({
        ...payload,
        NIP: payload.NIP.trim(),
        Sisa_Cuti_Tahunan: Number(payload.Sisa_Cuti_Tahunan) || 0,
        Unit_Kerja: payload.Unit_Kerja || db.pengaturan.nama_instansi,
      });
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah pegawai.' });
    }
  });

  app.put('/api/pegawai/:nip', async (req, res) => {
    const payload = req.body as Pegawai;
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'simpanPegawai', {
        payload: { ...payload, NIP: req.params.nip },
        isEdit: true,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const idx = db.pegawai.findIndex((p) => p.NIP === req.params.nip);
      if (idx === -1) {
        res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
        return;
      }
      db.pegawai[idx] = {
        ...db.pegawai[idx],
        ...payload,
        NIP: req.params.nip,
        Sisa_Cuti_Tahunan: Number(payload.Sisa_Cuti_Tahunan) || 0,
      };
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui pegawai.' });
    }
  });

  app.delete('/api/pegawai/:nip', async (req, res) => {
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'hapusPegawai', {
        nip: req.params.nip,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const idx = db.pegawai.findIndex((p) => p.NIP === req.params.nip);
      if (idx === -1) {
        res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
        return;
      }
      db.pegawai.splice(idx, 1);
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus pegawai.' });
    }
  });

  app.post('/api/pegawai/import', async (req, res) => {
    const rows = (req.body.rows || []) as Partial<Pegawai>[];
    try {
      const gasRes = await callGasApi<{ success: boolean; added: number }>('POST', 'importPegawaiBatch', {
        rows,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const existing = new Set(db.pegawai.map((p) => p.NIP));
      let added = 0;
      for (const r of rows) {
        const nip = String(r.NIP || '').trim();
        if (!nip || existing.has(nip) || !r.Nama_Lengkap) continue;
        db.pegawai.push({
          NIP: nip,
          Nama_Lengkap: String(r.Nama_Lengkap).trim(),
          Pangkat_Golongan: String(r.Pangkat_Golongan || '-').trim(),
          Jabatan: String(r.Jabatan || '-').trim(),
          Unit_Kerja: String(r.Unit_Kerja || db.pengaturan.nama_instansi).trim(),
          Masa_Kerja: String(r.Masa_Kerja || '-').trim(),
          Sisa_Cuti_Tahunan: Number(r.Sisa_Cuti_Tahunan ?? 12),
          No_HP: String(r.No_HP || '-').trim(),
        });
        existing.add(nip);
        added++;
      }
      saveDatabase(db);
      res.json({ success: true, added });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal import pegawai.' });
    }
  });

  // User CRUD
  app.post('/api/users', async (req, res) => {
    const payload = req.body as Omit<UserAccount, 'ID_User'>;
    if (!payload.Username || !payload.Password || !payload.Nama_Lengkap) {
      res.status(400).json({ error: 'Username, Password, dan Nama Lengkap wajib diisi.' });
      return;
    }
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'simpanUser', {
        payload,
        isEdit: false,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      if (db.users.some((u) => u.Username === payload.Username.trim())) {
        res.status(400).json({ error: 'Username sudah digunakan.' });
        return;
      }
      const id = `USR-${String(db.users.length + 1).padStart(3, '0')}`;
      db.users.push({
        ID_User: id,
        Username: payload.Username.trim(),
        Password: payload.Password,
        Nama_Lengkap: payload.Nama_Lengkap.trim(),
        NIP: String(payload.NIP || '').trim(),
        Jabatan: String(payload.Jabatan || '').trim(),
        Role: payload.Role as UserRole,
        Status_Aktif: payload.Status_Aktif || 'Aktif',
      });
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan user.' });
    }
  });

  app.put('/api/users/:id', async (req, res) => {
    const payload = req.body as Partial<UserAccount>;
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'simpanUser', {
        payload: { ...payload, ID_User: req.params.id },
        isEdit: true,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const idx = db.users.findIndex((u) => u.ID_User === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'User tidak ditemukan.' });
        return;
      }
      db.users[idx] = {
        ...db.users[idx],
        ...payload,
        ID_User: req.params.id,
        Password: payload.Password ? payload.Password : db.users[idx].Password,
      };
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui user.' });
    }
  });

  app.delete('/api/users/:id', async (req, res) => {
    try {
      const gasRes = await callGasApi<{ success: boolean }>('POST', 'hapusUser', {
        idUser: req.params.id,
      });
      if (gasRes.active) {
        res.json(gasRes.data);
        return;
      }

      const db = setupDatabase();
      const idx = db.users.findIndex((u) => u.ID_User === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'User tidak ditemukan.' });
        return;
      }
      db.users.splice(idx, 1);
      saveDatabase(db);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus user.' });
    }
  });

  // Proxy Google Drive Image Assets safely to same-origin (bypasses browser ORB/CORS blocks)
  app.get('/api/drive-image/:id', async (req, res) => {
    const fileId = String(req.params.id || '').replace(/[^-\w]/g, '');
    if (!fileId) {
      res.status(400).send('Invalid file id');
      return;
    }
    const candidates = [
      `https://lh3.googleusercontent.com/d/${fileId}`,
      `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`,
      `https://drive.google.com/uc?export=download&id=${fileId}`,
    ];
    for (const candidate of candidates) {
      try {
        const upstream = await fetch(candidate, {
          redirect: 'follow',
          signal: AbortSignal.timeout(15000),
        });
        if (!upstream.ok) continue;
        const ct = upstream.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) continue;
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(buf);
        return;
      } catch {
        // Try next candidate
      }
    }
    res.status(404).send('Image not found');
  });

  // Stream Google Drive Video Assets via same-origin proxy with HTTP Range support
  // (Allows immediate HTML5 <video> playback even while Drive /preview is still transcoding)
  app.get('/api/drive-video/:id', async (req, res) => {
    const fileId = String(req.params.id || '').replace(/[^-\w]/g, '');
    if (!fileId || fileId.length < 10) {
      res.status(400).send('Invalid file id');
      return;
    }

    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    const safeRange = /^bytes=\d*-\d*$/.test(rawRange) ? rawRange : '';

    const candidates = [
      `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`,
      `https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`,
    ];

    for (const candidate of candidates) {
      try {
        const headers: Record<string, string> = {};
        if (safeRange) {
          headers.Range = safeRange;
        }
        const upstream = await fetch(candidate, {
          headers,
          redirect: 'follow',
          signal: AbortSignal.timeout(30000),
        });
        if (!upstream.ok) continue;

        const rawCt = (upstream.headers.get('content-type') || '').toLowerCase();
        if (
          rawCt.includes('text/html') ||
          rawCt.includes('application/json') ||
          rawCt.includes('text/plain')
        ) {
          await upstream.body?.cancel().catch(() => {});
          continue;
        }

        let resolvedCt = rawCt.split(';')[0].trim();
        if (!resolvedCt.startsWith('video/')) {
          const disp = (upstream.headers.get('content-disposition') || '').toLowerCase();
          if (disp.includes('.webm')) resolvedCt = 'video/webm';
          else if (disp.includes('.ogg') || disp.includes('.ogv')) resolvedCt = 'video/ogg';
          else if (disp.includes('.mov')) resolvedCt = 'video/quicktime';
          else if (resolvedCt === 'application/octet-stream' || !resolvedCt) resolvedCt = 'video/mp4';
          else {
            await upstream.body?.cancel().catch(() => {});
            continue;
          }
        }

        res.status(upstream.status === 206 ? 206 : 200);
        res.setHeader('Content-Type', resolvedCt);
        res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('Cache-Control', 'public, max-age=3600');

        const contentLength = upstream.headers.get('content-length');
        if (contentLength) res.setHeader('Content-Length', contentLength);

        const contentRange = upstream.headers.get('content-range');
        if (contentRange) res.setHeader('Content-Range', contentRange);

        if (req.method === 'HEAD' || !upstream.body) {
          await upstream.body?.cancel().catch(() => {});
          res.end();
          return;
        }

        const nodeStream = Readable.fromWeb(
          upstream.body as unknown as import('stream/web').ReadableStream
        );
        const cleanup = () => {
          if (!nodeStream.destroyed) nodeStream.destroy();
        };
        req.on('close', cleanup);
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).end();
          } else {
            res.end();
          }
        });
        nodeStream.pipe(res);
        return;
      } catch {
        // Try next candidate
      }
    }

    if (!res.headersSent) {
      res.status(404).send('Video not found or unavailable for direct streaming');
    }
  });

  // Upload Brand/Landing Media Asset (Image or Video)
  app.post('/api/upload-asset', async (req, res) => {
    const { fileBase64, fileName, mimeType } = req.body as {
      fileBase64?: string;
      fileName?: string;
      mimeType?: string;
    };
    if (!fileBase64 || !fileName) {
      res.status(400).json({ error: 'File media tidak valid.' });
      return;
    }
    const isVideo =
      String(mimeType || '').toLowerCase().startsWith('video/') || isDirectVideoFileUrl(fileName);
    try {
      const gasRes = await callGasApi<{ url: string }>('POST', 'uploadAssetToDrive', {
        fileBase64,
        fileName,
        mimeType: mimeType || (isVideo ? 'video/mp4' : 'image/png'),
      });
      if (gasRes.active && gasRes.data.url) {
        res.json({
          url: isVideo
            ? toCanonicalDriveVideoUrl(gasRes.data.url)
            : toAppImageUrl(gasRes.data.url),
          isVideo,
        });
        return;
      }

      ensureDirectories();
      const cleanBase64 = fileBase64.includes('base64,') ? fileBase64.split('base64,')[1] : fileBase64;
      const safeName = `asset_${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, safeName), Buffer.from(cleanBase64, 'base64'));
      res.json({ url: `/uploads/${safeName}`, isVideo });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengunggah aset.' });
    }
  });

  // Update System Settings
  app.put('/api/settings', async (req, res) => {
    const body = req.body as PengaturanSistem;
    const normalizedInput = normalizePengaturan(body);
    const canonicalSettings: PengaturanSistem = {
      ...normalizedInput,
      logo_kiri_url: toCanonicalDriveUrl(body.logo_kiri_url),
      kop_surat_url: toCanonicalDriveUrl(body.kop_surat_url || body.logo_kiri_url),
      logo_kanan_url: toCanonicalDriveUrl(body.logo_kanan_url),
      gambar_landing_url:
        normalizedInput.landing_media_tipe === 'video'
          ? toCanonicalDriveVideoUrl(body.gambar_landing_url)
          : toCanonicalDriveUrl(body.gambar_landing_url),
    };
    const normalizedForClient = normalizePengaturan(canonicalSettings);

    try {
      const gasRes = await callGasApi<{ success: boolean; pengaturan?: PengaturanSistem }>(
        'POST',
        'simpanPengaturanSistem',
        { settings: canonicalSettings }
      );
      if (gasRes.active) {
        res.json({ success: true, pengaturan: normalizedForClient });
        return;
      }

      const db = setupDatabase();
      db.pengaturan = normalizedForClient;
      saveDatabase(db);
      res.json({ success: true, pengaturan: db.pengaturan });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.' });
    }
  });

  // Test WhatsApp Fonnte Notification (Admin)
  app.post('/api/whatsapp/test', async (req, res) => {
    const { targetPhone, token, message } = req.body as {
      targetPhone?: string;
      token?: string;
      message?: string;
    };

    const cleanPhone = String(targetPhone || '').trim();
    if (!cleanPhone) {
      res.status(400).json({ error: 'Nomor WhatsApp tujuan uji coba wajib diisi.' });
      return;
    }

    try {
      let activeToken = String(token || '').trim();
      let instansiName = 'SMP Negeri 004 Jambi';

      if (!activeToken) {
        const gasDash = await callGasApi<{ pengaturan: PengaturanSistem }>('GET', 'getDashboardData');
        if (gasDash.active && gasDash.data.pengaturan) {
          const normalized = normalizePengaturan(gasDash.data.pengaturan);
          activeToken = normalized.fonnte_token || '';
          instansiName = normalized.nama_instansi || instansiName;
        } else {
          const db = setupDatabase();
          activeToken = db.pengaturan.fonnte_token || '';
          instansiName = db.pengaturan.nama_instansi || instansiName;
        }
      }

      const testMsg =
        String(message || '').trim() ||
        `Uji coba notifikasi WhatsApp otomatis GENTALA CUTI (${instansiName}). Koneksi Fonnte aktif dan siap digunakan.`;
      const result = await sendFonnteWhatsApp(activeToken, cleanPhone, testMsg);
      if (!result.sent) {
        res.status(400).json({ error: result.message || 'Gagal mengirim pesan uji coba Fonnte.', ...result });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menguji notifikasi WhatsApp.' });
    }
  });

  // Serve complete GAS source bundle from /gas/
  app.get('/api/gas-bundle', (_req, res) => {
    const gasDir = path.resolve(process.cwd(), 'gas');
    const readOrEmpty = (name: string) => {
      const p = path.join(gasDir, name);
      return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : '';
    };
    res.json({
      codeGs: readOrEmpty('Code.gs'),
      indexHtml: readOrEmpty('Index.html'),
      javascriptHtml: readOrEmpty('JavaScript.html'),
      panduanDeploy: readOrEmpty('PANDUAN_DEPLOY.md'),
    });
  });

  // Vite or Static Frontend
  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite middleware:', err);
    });
    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
