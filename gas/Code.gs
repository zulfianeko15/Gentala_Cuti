/**
 * ============================================================================
 * SISTEM PENGAJUAN CUTI GURU DAN PEGAWAI - SMP NEGERI 004 JAMBI
 * Backend Google Apps Script (Code.gs)
 * Terintegrasi penuh dengan Google Spreadsheet, Google Drive & JSON API (GAS_URL)
 * ============================================================================
 */

const FOLDER_LAMPIRAN_NAMA = 'Lampiran_Cuti_SMPN004_Jambi';
const DEFAULT_FOLDER_DRIVE_ID = '1RpyFLIbSLF_WtFh3q3zlENoLql1WGE73';
const PERMANENT_GAS_URL = 'https://script.google.com/macros/s/AKfycbwayG-XkkHIOcOLp_SZ-MVst0aTNVqe4mZzlBtvlgUzHnwqqkFg7NdFatHdsHK9HCTqWQ/exec';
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
  'Silakan cetak Surat Izin Cuti melalui portal GENTALA CUTI pada menu Cek Status, kemudian laporkan ke Kepala Tata Usaha untuk ditindaklanjuti.'
].join('\n');

const SHEET_NAMES = {
  USERS: 'Users',
  PEGAWAI: 'Pegawai',
  PENGAJUAN: 'Pengajuan_Cuti',
  PENGATURAN: 'Pengaturan_Sistem'
};

const HEADERS = {
  USERS: ['ID_User', 'Username', 'Password', 'Nama_Lengkap', 'NIP', 'Jabatan', 'Role', 'Status_Aktif'],
  PEGAWAI: ['NIP', 'Nama_Lengkap', 'Pangkat_Golongan', 'Jabatan', 'Unit_Kerja', 'Masa_Kerja', 'Sisa_Cuti_Tahunan', 'No_HP'],
  PENGAJUAN: [
    'ID_Pengajuan', 'Tanggal_Pengajuan', 'NIP', 'Nama_Pegawai', 'Jenis_Cuti',
    'Alasan_Cuti', 'Tanggal_Mulai', 'Tanggal_Selesai', 'Lama_Hari',
    'Alamat_Selama_Cuti', 'Link_Lampiran_Drive', 'Status_KTU', 'Catatan_KTU',
    'Status_Kepsek', 'Catatan_Kepsek', 'Status_Akhir'
  ],
  PENGATURAN: ['Key', 'Value']
};

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Entry point Web App (mendukung tampilan HTML SPA maupun JSON API ?action=...)
 */
function doGet(e) {
  setupDatabase();

  if (e && e.parameter && e.parameter.action) {
    try {
      const action = String(e.parameter.action).trim();
      if (action === 'getPublicBootstrap') {
        return jsonResponse_(getPublicBootstrap());
      }
      if (action === 'cekStatusPengajuan') {
        return jsonResponse_(cekStatusPengajuan(e.parameter.query || ''));
      }
      if (action === 'getDashboardData') {
        return jsonResponse_(getDashboardData());
      }
      if (action === 'ping') {
        return jsonResponse_({
          ok: true,
          gas_url: PERMANENT_GAS_URL,
          folder_drive_id: DEFAULT_FOLDER_DRIVE_ID
        });
      }
      return jsonResponse_({ success: false, error: 'Action GET tidak dikenal: ' + action });
    } catch (err) {
      return jsonResponse_({ success: false, error: err && err.message ? err.message : String(err) });
    }
  }

  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Pengajuan Cuti Guru & Pegawai — SMP Negeri 004 Jambi')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Entry point JSON API POST untuk sinkronisasi permanen dengan frontend eksternal
 */
function doPost(e) {
  setupDatabase();
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').trim();

    if (action === 'submitPengajuanCuti') {
      return jsonResponse_(submitPengajuanCuti(body.payload || body));
    }
    if (action === 'loginUser') {
      return jsonResponse_(loginUser(body.username, body.password));
    }
    if (action === 'verifikasiKepalaTU') {
      return jsonResponse_(verifikasiKepalaTU(body.idPengajuan, body.keputusan, body.catatan));
    }
    if (action === 'persetujuanKepalaSekolah') {
      return jsonResponse_(persetujuanKepalaSekolah(body.idPengajuan, body.keputusan, body.catatan));
    }
    if (action === 'overridePengajuanAdmin') {
      return jsonResponse_(overridePengajuanAdmin(body.payload || body));
    }
    if (action === 'hapusPengajuan') {
      return jsonResponse_(hapusPengajuan(body.idPengajuan));
    }
    if (action === 'simpanPegawai') {
      return jsonResponse_(simpanPegawai(body.payload, Boolean(body.isEdit)));
    }
    if (action === 'hapusPegawai') {
      return jsonResponse_(hapusPegawai(body.nip));
    }
    if (action === 'importPegawaiBatch') {
      return jsonResponse_(importPegawaiBatch(body.rows));
    }
    if (action === 'simpanUser') {
      return jsonResponse_(simpanUser(body.payload, Boolean(body.isEdit)));
    }
    if (action === 'hapusUser') {
      return jsonResponse_(hapusUser(body.idUser));
    }
    if (action === 'simpanPengaturanSistem') {
      return jsonResponse_(simpanPengaturanSistem(body.settings || body.payload));
    }
    if (action === 'uploadAssetToDrive') {
      return jsonResponse_(uploadAssetToDrive(body.fileBase64, body.fileName, body.mimeType));
    }
    if (action === 'testFonnteWhatsApp') {
      return jsonResponse_(testFonnteWhatsApp(body.targetPhone, body.token, body.message));
    }

    return jsonResponse_({ success: false, error: 'Action POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ success: false, error: err && err.message ? err.message : String(err) });
  }
}

/**
 * Helper include file HTML/JS ke dalam template Index.html
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Inisialisasi Otomatis Seluruh Sheet & Data Awal
 */
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Script harus terikat pada Google Spreadsheet (Container-bound script).');
  }

  // 1. Sheet Users
  let sheetUsers = ss.getSheetByName(SHEET_NAMES.USERS);
  if (!sheetUsers) {
    sheetUsers = ss.insertSheet(SHEET_NAMES.USERS);
    sheetUsers.getRange(1, 1, 1, HEADERS.USERS.length).setValues([HEADERS.USERS]);
    styleHeaderRow_(sheetUsers, HEADERS.USERS.length);
    sheetUsers.appendRow(['USR-001', 'admin', 'admin123', 'Operator Kepegawaian', '198804122014021002', 'Admin Kepegawaian', 'Admin', 'Aktif']);
    sheetUsers.appendRow(['USR-002', 'ktu', 'ktu123', 'Dra. Hj. Nurhayati, M.Pd', '197208171998032005', 'Kepala Tata Usaha', 'Kepala TU', 'Aktif']);
    sheetUsers.appendRow(['USR-003', 'kepsek', 'kepsek123', 'H. Ahmad Zulkarnain, S.Pd., M.Pd', '196905141994121003', 'Kepala Sekolah', 'Kepala Sekolah', 'Aktif']);
  }

  // 2. Sheet Pegawai
  let sheetPegawai = ss.getSheetByName(SHEET_NAMES.PEGAWAI);
  if (!sheetPegawai) {
    sheetPegawai = ss.insertSheet(SHEET_NAMES.PEGAWAI);
    sheetPegawai.getRange(1, 1, 1, HEADERS.PEGAWAI.length).setValues([HEADERS.PEGAWAI]);
    styleHeaderRow_(sheetPegawai, HEADERS.PEGAWAI.length);
    const seedPegawai = [
      ['198103152006041008', 'Budi Santoso, S.Pd', 'Penata Tk. I / III.d', 'Guru Matematika', 'SMP Negeri 004 Jambi', '18 Tahun', 12, '081274011101'],
      ['198507222010012014', 'Siti Aminah, S.Pd., M.Pd', 'Penata / III.c', 'Guru Bahasa Indonesia', 'SMP Negeri 004 Jambi', '14 Tahun', 12, '081274011102'],
      ['197911042005011007', 'Dedi Kurniawan, S.Si', 'Pembina / IV.a', 'Guru IPA Terpadu', 'SMP Negeri 004 Jambi', '19 Tahun', 10, '081274011103'],
      ['199002182019032009', 'Rina Marlina, S.Pd', 'Penata Muda Tk. I / III.b', 'Guru Bahasa Inggris', 'SMP Negeri 004 Jambi', '6 Tahun', 12, '081274011104'],
      ['199309102022211004', 'Fajar Pratama, S.Kom', 'Ahli Pertama / IX (PPPK)', 'Guru Informatika', 'SMP Negeri 004 Jambi', '3 Tahun', 12, '081274011105'],
      ['198706252014032003', 'Yuliana Putri, A.Md', 'Pengatur Tk. I / II.d', 'Staf Tata Usaha', 'SMP Negeri 004 Jambi', '11 Tahun', 12, '081274011106']
    ];
    seedPegawai.forEach(function(row) {
      sheetPegawai.appendRow(row);
    });
  }

  // 3. Sheet Pengajuan_Cuti
  let sheetPengajuan = ss.getSheetByName(SHEET_NAMES.PENGAJUAN);
  if (!sheetPengajuan) {
    sheetPengajuan = ss.insertSheet(SHEET_NAMES.PENGAJUAN);
    sheetPengajuan.getRange(1, 1, 1, HEADERS.PENGAJUAN.length).setValues([HEADERS.PENGAJUAN]);
    styleHeaderRow_(sheetPengajuan, HEADERS.PENGAJUAN.length);
  }

  // 4. Sheet Pengaturan_Sistem
  let sheetPengaturan = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheetPengaturan) {
    sheetPengaturan = ss.insertSheet(SHEET_NAMES.PENGATURAN);
    sheetPengaturan.getRange(1, 1, 1, HEADERS.PENGATURAN.length).setValues([HEADERS.PENGATURAN]);
    styleHeaderRow_(sheetPengaturan, HEADERS.PENGATURAN.length);

    const defaults = getDefaultSettingsObject_();
    Object.keys(defaults).forEach(function(key) {
      const val = typeof defaults[key] === 'object' ? JSON.stringify(defaults[key]) : String(defaults[key]);
      sheetPengaturan.appendRow([key, val]);
    });
  }

  return { success: true, message: 'Database siap digunakan.' };
}

function styleHeaderRow_(sheet, colCount) {
  const range = sheet.getRange(1, 1, 1, colCount);
  range.setBackground('#0f766e');
  range.setFontColor('#ffffff');
  range.setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function getDefaultSettingsObject_() {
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
    kop_surat_url: '',
    logo_kiri_url: '',
    logo_kanan_url: '',
    gambar_landing_url: '',
    landing_media_tipe: 'gambar',
    folder_drive_id: DEFAULT_FOLDER_DRIVE_ID,
    prefix_nomor_surat: '800/SMPN04',
    aturan_akhir_pekan: 'sabtu_minggu',
    daftar_hari_libur: [],
    komponen_cuti: [
      { id: 'tahunan', nama: 'Cuti Tahunan', aktif: true, maks_hari: 12, potong_kuota_tahunan: true, wajib_lampiran: true, keterangan: 'Wajib melampirkan dokumen/surat permohonan pendukung.' },
      { id: 'sakit', nama: 'Cuti Sakit', aktif: true, maks_hari: 14, potong_kuota_tahunan: false, wajib_lampiran: true, keterangan: 'Wajib melampirkan surat keterangan dokter.' },
      { id: 'melahirkan', nama: 'Cuti Melahirkan', aktif: true, maks_hari: 90, potong_kuota_tahunan: false, wajib_lampiran: true, keterangan: 'Wajib melampirkan surat keterangan dokter/bidan.' },
      { id: 'alasan_penting', nama: 'Cuti Alasan Penting', aktif: true, maks_hari: 30, potong_kuota_tahunan: false, wajib_lampiran: true, keterangan: 'Wajib melampirkan dokumen bukti keperluan penting.' },
      { id: 'besar', nama: 'Cuti Besar', aktif: true, maks_hari: 90, potong_kuota_tahunan: false, wajib_lampiran: true, keterangan: 'Masa kerja minimal 5 tahun terus-menerus, wajib melampirkan berkas pendukung.' }
    ],
    hak_akses_role: {
      'Admin': {
        verifikasi_tahap_1: true,
        persetujuan_tahap_2: true,
        kelola_pegawai: true,
        edit_kuota_cuti: true,
        hapus_data: true,
        override_persetujuan: true,
        cetak_surat: true,
        cetak_laporan: true,
        pengaturan_sistem: true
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
        pengaturan_sistem: false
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
        pengaturan_sistem: false
      }
    },
    fonnte_token: '',
    fonnte_aktif: true,
    fonnte_template_pesan: DEFAULT_FONNTE_TEMPLATE
  };
}

/**
 * Helper membaca seluruh baris sheet menjadi array of objects
 */
function readSheetAsObjects_(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.join('').trim() === '') continue;
    const obj = {};
    headers.forEach(function(h, idx) {
      let val = row[idx];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[h] = val;
    });
    rows.push(obj);
  }
  return rows;
}

function normalizeDriveImageUrl_(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  const match = s.match(/drive\.google\.com\/(?:file\/d\/|.*[?&]id=)([-\w]{10,})/);
  if (match) {
    return 'https://lh3.googleusercontent.com/d/' + match[1];
  }
  return s;
}

function normalizeDriveVideoUrl_(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  const match = s.match(/drive\.google\.com\/(?:file\/d\/|.*[?&]id=)([-\w]{10,})/) ||
                s.match(/lh3\.googleusercontent\.com\/d\/([-\w]{10,})/);
  if (match) {
    return 'https://drive.google.com/file/d/' + match[1] + '/view';
  }
  return s;
}

/**
 * Membaca pengaturan sistem ke object terstruktur
 */
function getPengaturanObject_() {
  const rows = readSheetAsObjects_(SHEET_NAMES.PENGATURAN);
  const result = getDefaultSettingsObject_();
  rows.forEach(function(r) {
    const k = r.Key;
    const v = r.Value;
    if (!k) return;
    if (k === 'daftar_hari_libur' || k === 'komponen_cuti' || k === 'hak_akses_role') {
      try {
        result[k] = JSON.parse(v);
      } catch (err) {
        // pertahankan default jika JSON korup
      }
    } else {
      result[k] = v;
    }
  });
  if (!String(result.folder_drive_id || '').trim()) {
    result.folder_drive_id = DEFAULT_FOLDER_DRIVE_ID;
  }
  result.kop_surat_url = normalizeDriveImageUrl_(result.kop_surat_url);
  result.logo_kiri_url = normalizeDriveImageUrl_(result.logo_kiri_url);
  result.logo_kanan_url = normalizeDriveImageUrl_(result.logo_kanan_url);
  const rawLanding = String(result.gambar_landing_url || '').trim();
  const isYtOrVideoExt = /youtube\.com|youtu\.be|\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(rawLanding);
  result.landing_media_tipe = String(result.landing_media_tipe) === 'video' || (!result.landing_media_tipe && isYtOrVideoExt)
    ? 'video'
    : 'gambar';
  result.gambar_landing_url = result.landing_media_tipe === 'video'
    ? normalizeDriveVideoUrl_(rawLanding)
    : normalizeDriveImageUrl_(rawLanding);
  result.fonnte_token = String(result.fonnte_token || '').trim();
  result.fonnte_aktif = result.fonnte_aktif === undefined ? true : String(result.fonnte_aktif).trim().toLowerCase() !== 'false';
  result.fonnte_template_pesan = String(result.fonnte_template_pesan || '').trim() || DEFAULT_FONNTE_TEMPLATE;
  if (Array.isArray(result.komponen_cuti)) {
    result.komponen_cuti = result.komponen_cuti.map(function(c) {
      c.wajib_lampiran = true;
      return c;
    });
  }
  return result;
}

function formatTanggalIndonesiaServer_(isoDate) {
  const s = String(isoDate || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s || '-';
  const bulan = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const idx = (parseInt(m[2], 10) || 1) - 1;
  return String(parseInt(m[3], 10)) + ' ' + (bulan[idx] || m[2]) + ' ' + m[1];
}

function normalizePhoneForFonnte_(rawPhone) {
  const digits = String(rawPhone === undefined || rawPhone === null ? '' : rawPhone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
  if (digits.indexOf('8') === 0) return '62' + digits;
  if (digits.indexOf('62') === 0) return digits;
  return digits;
}

function buildFonnteApprovalMessage_(pengajuanRow, pegawaiRow, pengaturan, catatanOverride) {
  const tahunSurat = String(pengaturan.tahun_anggaran_aktif || getCurrentYearWib_()).trim();
  const nomorSurat = (pengaturan.prefix_nomor_surat || '800/SMPN04') + '/' + pengajuanRow.ID_Pengajuan + '/' + tahunSurat;
  const template = String(pengaturan.fonnte_template_pesan || '').trim() || DEFAULT_FONNTE_TEMPLATE;
  const catatanFinal = String(catatanOverride !== undefined ? catatanOverride : (pengajuanRow.Catatan_Kepsek || '')).trim() || 'Disetujui';

  const tokens = {
    '{nama_pegawai}': String(pengajuanRow.Nama_Pegawai || (pegawaiRow && pegawaiRow.Nama_Lengkap) || '-'),
    '{nip}': String(pengajuanRow.NIP || (pegawaiRow && pegawaiRow.NIP) || '-').replace(/^'/, ''),
    '{id_pengajuan}': String(pengajuanRow.ID_Pengajuan || '-'),
    '{nomor_surat}': nomorSurat,
    '{jenis_cuti}': String(pengajuanRow.Jenis_Cuti || '-'),
    '{tanggal_mulai}': formatTanggalIndonesiaServer_(pengajuanRow.Tanggal_Mulai),
    '{tanggal_selesai}': formatTanggalIndonesiaServer_(pengajuanRow.Tanggal_Selesai),
    '{lama_hari}': String(pengajuanRow.Lama_Hari !== undefined ? pengajuanRow.Lama_Hari : 0),
    '{alasan_cuti}': String(pengajuanRow.Alasan_Cuti || '-'),
    '{alamat_cuti}': String(pengajuanRow.Alamat_Selama_Cuti || '-'),
    '{catatan_kepsek}': catatanFinal,
    '{nama_instansi}': String(pengaturan.nama_instansi || 'SMP Negeri 004 Jambi'),
    '{nama_kepsek}': String(pengaturan.nama_kepsek || 'Kepala Sekolah')
  };

  let msg = template;
  Object.keys(tokens).forEach(function(k) {
    msg = msg.split(k).join(tokens[k]);
  });
  return msg;
}

function sendFonnteWhatsApp_(token, rawTargetPhone, message) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return {
      attempted: false,
      sent: false,
      message: 'Token API Fonnte belum diatur pada Pengaturan Admin.'
    };
  }
  const target = normalizePhoneForFonnte_(rawTargetPhone);
  if (!target || target.length < 9) {
    return {
      attempted: false,
      sent: false,
      message: 'Nomor WhatsApp pegawai tidak valid atau belum diisi.'
    };
  }

  try {
    const resp = UrlFetchApp.fetch('https://api.fonnte.com/send', {
      method: 'post',
      headers: { Authorization: cleanToken },
      payload: {
        target: target,
        message: String(message || ''),
        countryCode: '62'
      },
      muteHttpExceptions: true
    });
    const code = resp.getResponseCode();
    const text = resp.getContentText() || '';
    let parsed = {};
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      parsed = { status: code >= 200 && code < 300, reason: text.slice(0, 160) };
    }
    const ok = Boolean(code >= 200 && code < 300 && parsed.status);
    return {
      attempted: true,
      sent: ok,
      target: target,
      message: parsed.detail || parsed.reason || (ok ? 'Notifikasi WhatsApp terkirim ke ' + target + '.' : 'Fonnte menolak pengiriman pesan.')
    };
  } catch (err) {
    const rawErr = err && err.message ? String(err.message) : 'Gagal menghubungi server Fonnte.';
    const friendlyMsg = rawErr.indexOf('UrlFetchApp') !== -1 || rawErr.indexOf('external_request') !== -1
      ? 'Izin akses internet Google Apps Script (UrlFetchApp) belum diotorisasi. Buka Editor Apps Script, jalankan fungsi otorisasiAksesFonnte sekali, lalu Deploy Versi Baru.'
      : rawErr;
    return {
      attempted: true,
      sent: false,
      target: target,
      message: friendlyMsg
    };
  }
}

/**
 * Jalankan fungsi ini SATU KALI di Editor Google Apps Script untuk memberi izin akses API Fonnte
 */
function otorisasiAksesFonnte() {
  const resp = UrlFetchApp.fetch('https://api.fonnte.com', { muteHttpExceptions: true });
  return { success: true, code: resp.getResponseCode(), message: 'Otorisasi UrlFetchApp untuk Fonnte berhasil aktif.' };
}

function sendFonnteApprovalIfEnabled_(pengajuanObj, pegawaiObj, pengaturan, catatanOverride) {
  if (!pengajuanObj) {
    return { attempted: false, sent: false, message: 'Data pengajuan tidak ditemukan.' };
  }
  if (pengaturan.fonnte_aktif === false) {
    return { attempted: false, sent: false, message: 'Notifikasi WhatsApp Fonnte sedang dinonaktifkan di Pengaturan Admin.' };
  }
  const token = String(pengaturan.fonnte_token || '').trim();
  if (!token) {
    return { attempted: false, sent: false, message: 'Kode token Fonnte belum diisi di Pengaturan Admin.' };
  }
  const msg = buildFonnteApprovalMessage_(pengajuanObj, pegawaiObj, pengaturan, catatanOverride);
  return sendFonnteWhatsApp_(token, pegawaiObj ? pegawaiObj.No_HP : '', msg);
}

function testFonnteWhatsApp(targetPhone, token, message) {
  const cleanPhone = String(targetPhone || '').trim();
  if (!cleanPhone) {
    return { attempted: false, sent: false, message: 'Nomor WhatsApp tujuan uji coba wajib diisi.' };
  }
  const pengaturan = getPengaturanObject_();
  const activeToken = String(token || '').trim() || String(pengaturan.fonnte_token || '').trim();
  const instansi = pengaturan.nama_instansi || 'SMP Negeri 004 Jambi';
  const testMsg = String(message || '').trim() ||
    ('Uji coba notifikasi WhatsApp otomatis GENTALA CUTI (' + instansi + '). Koneksi Fonnte aktif dan siap digunakan.');
  return sendFonnteWhatsApp_(activeToken, cleanPhone, testMsg);
}

/**
 * Mendapatkan atau membuat folder Google Drive khusus lampiran cuti
 */
function getOrCreateLampiranFolder_(folderIdOrUrl) {
  const raw = String(folderIdOrUrl || DEFAULT_FOLDER_DRIVE_ID).trim();
  const target = raw || DEFAULT_FOLDER_DRIVE_ID;
  const match = target.match(/[-\w]{25,}/);
  const extractedId = match ? match[0] : target;

  try {
    return DriveApp.getFolderById(extractedId);
  } catch (e) {
    if (extractedId !== DEFAULT_FOLDER_DRIVE_ID) {
      try {
        return DriveApp.getFolderById(DEFAULT_FOLDER_DRIVE_ID);
      } catch (innerErr) {
        // Lanjut ke fallback folder nama jika akun belum diberi akses folder
      }
    }
  }

  const folders = DriveApp.getFoldersByName(FOLDER_LAMPIRAN_NAMA);
  if (folders.hasNext()) {
    return folders.next();
  }

  try {
    const ssFile = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
    const parents = ssFile.getParents();
    if (parents.hasNext()) {
      return parents.next().createFolder(FOLDER_LAMPIRAN_NAMA);
    }
  } catch (err) {
    // Abaikan jika tidak memiliki parent folder khusus
  }
  return DriveApp.createFolder(FOLDER_LAMPIRAN_NAMA);
}

/**
 * Upload file Base64 ke folder Google Drive dan kembalikan URL
 */
function uploadFileToDrive_(base64Data, fileName, mimeType, folderIdOrUrl) {
  if (!base64Data) return '';
  const folder = getOrCreateLampiranFolder_(folderIdOrUrl || DEFAULT_FOLDER_DRIVE_ID);
  let detectedMime = mimeType || '';
  if (!detectedMime && base64Data.indexOf('data:') === 0 && base64Data.indexOf(';base64,') !== -1) {
    detectedMime = base64Data.slice(5, base64Data.indexOf(';base64,'));
  }
  const cleanBase64 = base64Data.indexOf('base64,') !== -1 ? base64Data.split('base64,')[1] : base64Data;
  const decoded = Utilities.base64Decode(cleanBase64);
  const blob = Utilities.newBlob(decoded, detectedMime || 'application/octet-stream', fileName || ('lampiran_' + Date.now()));
  const file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Tetap kembalikan URL meskipun pembatasan domain Google Workspace menolak sharing publik
  }
  return file.getUrl();
}

/**
 * Upload aset gambar (Logo Kiri, Logo Kanan, Gambar Landing Page) ke Drive dan kembalikan direct view URL
 */
function uploadAssetToDrive(base64Data, fileName, mimeType) {
  if (!base64Data) throw new Error('Data media kosong.');
  const pengaturan = getPengaturanObject_();
  const folder = getOrCreateLampiranFolder_(pengaturan.folder_drive_id || DEFAULT_FOLDER_DRIVE_ID);
  let detectedMime = mimeType || '';
  if (!detectedMime && base64Data.indexOf('data:') === 0 && base64Data.indexOf(';base64,') !== -1) {
    detectedMime = base64Data.slice(5, base64Data.indexOf(';base64,'));
  }
  const cleanBase64 = base64Data.indexOf('base64,') !== -1 ? base64Data.split('base64,')[1] : base64Data;
  const decoded = Utilities.base64Decode(cleanBase64);
  const isVideo = String(detectedMime).toLowerCase().indexOf('video/') === 0 ||
    /\.(mp4|webm|mov|ogg|m4v)$/i.test(String(fileName || ''));
  const blob = Utilities.newBlob(decoded, detectedMime || (isVideo ? 'video/mp4' : 'image/png'), 'asset_' + Date.now() + '_' + (fileName || 'media'));
  const file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Abaikan jika pembatasan sharing domain aktif
  }
  if (isVideo) {
    return { url: 'https://drive.google.com/file/d/' + file.getId() + '/view', isVideo: true };
  }
  return { url: 'https://lh3.googleusercontent.com/d/' + file.getId(), isVideo: false };
}

/**
 * Hitung jumlah hari kerja di server untuk validasi
 */
function hitungHariKerjaServer_(tglMulai, tglSelesai, aturanAkhirPekan, daftarHariLibur) {
  const start = new Date(tglMulai + 'T00:00:00');
  const end = new Date(tglSelesai + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;
  const holidaySet = {};
  (daftarHariLibur || []).forEach(function(h) { holidaySet[h] = true; });
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    const iso = Utilities.formatDate(cur, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const isWeekend = aturanAkhirPekan === 'minggu_saja' ? (day === 0) : (day === 0 || day === 6);
    if (!isWeekend && !holidaySet[iso]) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function getCurrentYearWib_() {
  return Number(Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy'));
}

function incrementMasaKerja_(raw, deltaYears) {
  const val = String(raw || '').trim();
  if (!val || val === '-' || deltaYears <= 0) return val;

  const yearRegex = /(\d+)\s*(?:tahun|thn|th)\b/i;
  if (yearRegex.test(val)) {
    return val.replace(yearRegex, function(_match, numStr) {
      const nextYears = (parseInt(numStr, 10) || 0) + deltaYears;
      return nextYears + ' Tahun';
    });
  }

  if (/^\d+$/.test(val)) {
    const nextYears = (parseInt(val, 10) || 0) + deltaYears;
    return nextYears + ' Tahun';
  }

  const monthRegex = /^(\d+)\s*(?:bulan|bln)\b$/i;
  const monthMatch = val.match(monthRegex);
  if (monthMatch) {
    return deltaYears + ' Tahun ' + monthMatch[1] + ' Bulan';
  }

  const firstNum = val.match(/\d+/);
  if (firstNum) {
    const nextVal = (parseInt(firstNum[0], 10) || 0) + deltaYears;
    return val.replace(firstNum[0], String(nextVal));
  }

  return val;
}

function syncMasaKerjaTahunan_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  const sheetSet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  const sheetPeg = ss.getSheetByName(SHEET_NAMES.PEGAWAI);
  if (!sheetSet || !sheetPeg) return;

  const currentYear = getCurrentYearWib_();
  const setData = sheetSet.getDataRange().getValues();
  let lastYearRowIdx = -1;
  let recordedYear = 0;

  for (let i = 1; i < setData.length; i++) {
    if (String(setData[i][0]).trim() === 'masa_kerja_tahun_terakhir') {
      lastYearRowIdx = i + 1;
      recordedYear = Number(setData[i][1]) || 0;
      break;
    }
  }

  if (recordedYear === currentYear) return;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const freshData = sheetSet.getDataRange().getValues();
    lastYearRowIdx = -1;
    recordedYear = 0;
    for (let i = 1; i < freshData.length; i++) {
      if (String(freshData[i][0]).trim() === 'masa_kerja_tahun_terakhir') {
        lastYearRowIdx = i + 1;
        recordedYear = Number(freshData[i][1]) || 0;
        break;
      }
    }

    if (!recordedYear) {
      if (lastYearRowIdx !== -1) {
        sheetSet.getRange(lastYearRowIdx, 2).setValue(String(currentYear));
      } else {
        sheetSet.appendRow(['masa_kerja_tahun_terakhir', String(currentYear)]);
      }
      return;
    }

    if (currentYear > recordedYear) {
      const delta = currentYear - recordedYear;
      const pegData = sheetPeg.getDataRange().getValues();
      if (pegData.length > 1) {
        const headers = pegData[0];
        const colMasa = headers.indexOf('Masa_Kerja');
        if (colMasa !== -1) {
          for (let r = 1; r < pegData.length; r++) {
            const curVal = pegData[r][colMasa];
            const nextVal = incrementMasaKerja_(curVal, delta);
            if (nextVal !== String(curVal || '').trim()) {
              sheetPeg.getRange(r + 1, colMasa + 1).setValue(nextVal);
            }
          }
        }
      }
      if (lastYearRowIdx !== -1) {
        sheetSet.getRange(lastYearRowIdx, 2).setValue(String(currentYear));
      } else {
        sheetSet.appendRow(['masa_kerja_tahun_terakhir', String(currentYear)]);
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/**
 * API Publik: Bootstrap data pegawai & pengaturan
 */
function getPublicBootstrap() {
  setupDatabase();
  syncMasaKerjaTahunan_();
  const pegawai = readSheetAsObjects_(SHEET_NAMES.PEGAWAI).map(function(p) {
    p.NIP = String(p.NIP).replace(/^'/, '');
    p.Sisa_Cuti_Tahunan = Number(p.Sisa_Cuti_Tahunan) || 0;
    p.No_HP = '';
    return p;
  });
  const pengaturan = getPengaturanObject_();
  delete pengaturan.fonnte_token;
  return { pegawai: pegawai, pengaturan: pengaturan };
}

/**
 * API Publik: Cek status pengajuan berdasarkan NIP atau ID Pengajuan
 */
function cekStatusPengajuan(keyword) {
  const q = String(keyword || '').trim().toLowerCase();
  if (!q) return [];
  const pegawaiList = readSheetAsObjects_(SHEET_NAMES.PEGAWAI);
  const pegMap = {};
  pegawaiList.forEach(function(p) {
    pegMap[String(p.NIP).replace(/^'/, '')] = p;
  });
  const list = readSheetAsObjects_(SHEET_NAMES.PENGAJUAN);
  return list.filter(function(item) {
    return String(item.ID_Pengajuan).toLowerCase().indexOf(q) !== -1 ||
           String(item.NIP).toLowerCase().indexOf(q) !== -1 ||
           String(item.Nama_Pegawai).toLowerCase().indexOf(q) !== -1;
  }).map(function(c) {
    c.NIP = String(c.NIP).replace(/^'/, '');
    c.Lama_Hari = Number(c.Lama_Hari) || 0;
    const peg = pegMap[c.NIP];
    if (peg) {
      c.Pangkat_Golongan = peg.Pangkat_Golongan;
      c.Jabatan = peg.Jabatan;
      c.Unit_Kerja = peg.Unit_Kerja;
    }
    return c;
  }).reverse();
}

/**
 * API Publik: Submit Pengajuan Cuti Baru (Seluruh komponen wajib diisi termasuk berkas lampiran)
 */
function submitPengajuanCuti(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetPengajuan = ss.getSheetByName(SHEET_NAMES.PENGAJUAN);
    const pengaturan = getPengaturanObject_();

    const nipInput = String(payload.NIP || '').trim();
    const jenisCuti = String(payload.Jenis_Cuti || '').trim();
    const alasanCuti = String(payload.Alasan_Cuti || '').trim();
    const tglMulai = String(payload.Tanggal_Mulai || '').trim();
    const tglSelesai = String(payload.Tanggal_Selesai || '').trim();
    const alamatCuti = String(payload.Alamat_Selama_Cuti || '').trim();

    if (!nipInput || !jenisCuti || !alasanCuti || !tglMulai || !tglSelesai || !alamatCuti) {
      throw new Error('Seluruh kolom formulir pengajuan cuti wajib diisi.');
    }

    if (!payload.File_Base64 || !payload.File_Name) {
      throw new Error('Lampiran berkas pendukung wajib diunggah sebelum mengirim pengajuan.');
    }

    const pegawaiList = readSheetAsObjects_(SHEET_NAMES.PEGAWAI);
    const pegawai = pegawaiList.find(function(p) {
      return String(p.NIP).replace(/^'/, '') === nipInput;
    });
    if (!pegawai) {
      throw new Error('Data pegawai dengan NIP tersebut tidak ditemukan.');
    }

    const lamaHari = hitungHariKerjaServer_(
      tglMulai,
      tglSelesai,
      pengaturan.aturan_akhir_pekan,
      pengaturan.daftar_hari_libur
    );
    if (lamaHari <= 0) {
      throw new Error('Rentang tanggal tidak menghasilkan hari kerja efektif.');
    }

    const komponen = (pengaturan.komponen_cuti || []).find(function(c) { return c.nama === jenisCuti; });
    if (komponen && !komponen.aktif) {
      throw new Error('Jenis cuti "' + jenisCuti + '" sedang dinonaktifkan.');
    }
    if (komponen && lamaHari > Number(komponen.maks_hari)) {
      throw new Error('Durasi melebihi batas maksimal untuk ' + jenisCuti + ' (' + komponen.maks_hari + ' hari).');
    }
    if ((komponen && komponen.potong_kuota_tahunan) || jenisCuti === 'Cuti Tahunan') {
      const sisa = Number(pegawai.Sisa_Cuti_Tahunan) || 0;
      if (lamaHari > sisa) {
        throw new Error('Sisa cuti tahunan tidak mencukupi (tersedia ' + sisa + ' hari kerja, diajukan ' + lamaHari + ' hari).');
      }
    }

    const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const dateCompact = todayStr.replace(/-/g, '');
    const existingRows = sheetPengajuan.getLastRow();
    const seq = String(existingRows).padStart(3, '0');
    const idPengajuan = 'CT-' + dateCompact + '-' + seq;

    const driveUrl = uploadFileToDrive_(
      payload.File_Base64,
      idPengajuan + '_' + nipInput + '_' + payload.File_Name,
      payload.File_Mime,
      pengaturan.folder_drive_id || DEFAULT_FOLDER_DRIVE_ID
    );

    sheetPengajuan.appendRow([
      idPengajuan,
      todayStr,
      "'" + nipInput,
      pegawai.Nama_Lengkap,
      jenisCuti,
      alasanCuti,
      tglMulai,
      tglSelesai,
      lamaHari,
      alamatCuti,
      driveUrl,
      'Menunggu',
      '',
      'Menunggu',
      '',
      'Menunggu Verifikasi TU'
    ]);

    return {
      success: true,
      ID_Pengajuan: idPengajuan,
      Lama_Hari: lamaHari,
      Link_Lampiran_Drive: driveUrl
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Otentikasi Login User
 */
function loginUser(username, password) {
  setupDatabase();
  const users = readSheetAsObjects_(SHEET_NAMES.USERS);
  const found = users.find(function(u) {
    return String(u.Username).trim() === String(username || '').trim() &&
           String(u.Password) === String(password || '');
  });
  if (!found) {
    return { success: false, message: 'Username atau password salah.' };
  }
  if (found.Status_Aktif !== 'Aktif') {
    return { success: false, message: 'Akun ini sedang dinonaktifkan oleh Administrator.' };
  }
  const pengaturan = getPengaturanObject_();
  const permissions = (pengaturan.hak_akses_role && pengaturan.hak_akses_role[found.Role]) || {};
  return {
    success: true,
    user: {
      ID_User: found.ID_User,
      Username: found.Username,
      Nama_Lengkap: found.Nama_Lengkap,
      NIP: String(found.NIP).replace(/^'/, ''),
      Jabatan: found.Jabatan,
      Role: found.Role,
      Status_Aktif: found.Status_Aktif
    },
    permissions: permissions
  };
}

/**
 * Mengambil seluruh data dashboard
 */
function getDashboardData() {
  syncMasaKerjaTahunan_();
  const pegawai = readSheetAsObjects_(SHEET_NAMES.PEGAWAI).map(function(p) {
    p.NIP = String(p.NIP).replace(/^'/, '');
    p.Sisa_Cuti_Tahunan = Number(p.Sisa_Cuti_Tahunan) || 0;
    return p;
  });
  const pengajuan = readSheetAsObjects_(SHEET_NAMES.PENGAJUAN).map(function(c) {
    c.NIP = String(c.NIP).replace(/^'/, '');
    c.Lama_Hari = Number(c.Lama_Hari) || 0;
    const peg = pegawai.find(function(p) { return p.NIP === c.NIP; });
    if (peg) {
      c.Pangkat_Golongan = peg.Pangkat_Golongan;
      c.Jabatan = peg.Jabatan;
      c.Unit_Kerja = peg.Unit_Kerja;
    }
    return c;
  }).reverse();
  const users = readSheetAsObjects_(SHEET_NAMES.USERS).map(function(u) {
    return {
      ID_User: u.ID_User,
      Username: u.Username,
      Password: u.Password,
      Nama_Lengkap: u.Nama_Lengkap,
      NIP: String(u.NIP).replace(/^'/, ''),
      Jabatan: u.Jabatan,
      Role: u.Role,
      Status_Aktif: u.Status_Aktif
    };
  });
  const pengaturan = getPengaturanObject_();
  return { pegawai: pegawai, pengajuan: pengajuan, users: users, pengaturan: pengaturan };
}

/**
 * Tahap 1: Verifikasi Kepala TU
 */
function verifikasiKepalaTU(idPengajuan, keputusan, catatan) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.PENGAJUAN);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    const colId = headers.indexOf('ID_Pengajuan');
    const colStatusKTU = headers.indexOf('Status_KTU');
    const colCatKTU = headers.indexOf('Catatan_KTU');
    const colStatusKepsek = headers.indexOf('Status_Kepsek');
    const colStatusAkhir = headers.indexOf('Status_Akhir');

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colId]) === String(idPengajuan)) {
        const rowNum = i + 1;
        sheet.getRange(rowNum, colStatusKTU + 1).setValue(keputusan);
        sheet.getRange(rowNum, colCatKTU + 1).setValue(catatan || '');
        if (keputusan === 'Ditolak') {
          sheet.getRange(rowNum, colStatusKepsek + 1).setValue('Ditolak');
          sheet.getRange(rowNum, colStatusAkhir + 1).setValue('Ditolak');
        } else {
          sheet.getRange(rowNum, colStatusAkhir + 1).setValue('Menunggu Persetujuan Kepsek');
        }
        return { success: true };
      }
    }
    throw new Error('ID Pengajuan tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Tahap 2: Persetujuan Akhir Kepala Sekolah (Otomatis potong sisa cuti jika Disetujui & Cuti Tahunan)
 */
function persetujuanKepalaSekolah(idPengajuan, keputusan, catatan) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.PENGAJUAN);
    const sheetPegawai = ss.getSheetByName(SHEET_NAMES.PEGAWAI);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    const colId = headers.indexOf('ID_Pengajuan');
    const colNip = headers.indexOf('NIP');
    const colNama = headers.indexOf('Nama_Pegawai');
    const colJenis = headers.indexOf('Jenis_Cuti');
    const colAlasan = headers.indexOf('Alasan_Cuti');
    const colMulai = headers.indexOf('Tanggal_Mulai');
    const colSelesai = headers.indexOf('Tanggal_Selesai');
    const colLama = headers.indexOf('Lama_Hari');
    const colAlamat = headers.indexOf('Alamat_Selama_Cuti');
    const colStatusKepsek = headers.indexOf('Status_Kepsek');
    const colCatKepsek = headers.indexOf('Catatan_Kepsek');
    const colStatusAkhir = headers.indexOf('Status_Akhir');

    const pengaturan = getPengaturanObject_();

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colId]) === String(idPengajuan)) {
        const rowNum = i + 1;
        const prevStatusAkhir = String(values[i][colStatusAkhir]);
        sheet.getRange(rowNum, colStatusKepsek + 1).setValue(keputusan);
        sheet.getRange(rowNum, colCatKepsek + 1).setValue(catatan || '');
        sheet.getRange(rowNum, colStatusAkhir + 1).setValue(keputusan);

        const nipTarget = String(values[i][colNip]).replace(/^'/, '');
        const jenisCuti = String(values[i][colJenis]);
        const komp = (pengaturan.komponen_cuti || []).find(function(c) { return c.nama === jenisCuti; });
        const harusPotong = (komp && komp.potong_kuota_tahunan) || jenisCuti === 'Cuti Tahunan';

        const pegValues = sheetPegawai.getDataRange().getValues();
        const pegHeaders = pegValues[0];
        const pColNip = pegHeaders.indexOf('NIP');
        const pColSisa = pegHeaders.indexOf('Sisa_Cuti_Tahunan');
        let matchedPegObj = null;
        for (let p = 1; p < pegValues.length; p++) {
          if (String(pegValues[p][pColNip]).replace(/^'/, '') === nipTarget) {
            matchedPegObj = {};
            pegHeaders.forEach(function(h, idx) {
              matchedPegObj[h] = pegValues[p][idx];
            });
            if (keputusan === 'Disetujui' && prevStatusAkhir !== 'Disetujui' && harusPotong) {
              const lamaHari = Number(values[i][colLama]) || 0;
              const sisaNow = Number(pegValues[p][pColSisa]) || 0;
              sheetPegawai.getRange(p + 1, pColSisa + 1).setValue(Math.max(0, sisaNow - lamaHari));
            }
            break;
          }
        }

        let whatsapp = null;
        if (keputusan === 'Disetujui') {
          const pengObj = {
            ID_Pengajuan: values[i][colId],
            NIP: nipTarget,
            Nama_Pegawai: colNama !== -1 ? values[i][colNama] : '',
            Jenis_Cuti: jenisCuti,
            Alasan_Cuti: colAlasan !== -1 ? values[i][colAlasan] : '',
            Tanggal_Mulai: values[i][colMulai] instanceof Date
              ? Utilities.formatDate(values[i][colMulai], Session.getScriptTimeZone(), 'yyyy-MM-dd')
              : String(values[i][colMulai] || ''),
            Tanggal_Selesai: values[i][colSelesai] instanceof Date
              ? Utilities.formatDate(values[i][colSelesai], Session.getScriptTimeZone(), 'yyyy-MM-dd')
              : String(values[i][colSelesai] || ''),
            Lama_Hari: Number(values[i][colLama]) || 0,
            Alamat_Selama_Cuti: colAlamat !== -1 ? values[i][colAlamat] : '',
            Catatan_Kepsek: catatan || ''
          };
          whatsapp = sendFonnteApprovalIfEnabled_(pengObj, matchedPegObj, pengaturan, catatan || '');
        }
        return { success: true, whatsapp: whatsapp };
      }
    }
    throw new Error('ID Pengajuan tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Admin: Override status pengajuan cuti
 */
function overridePengajuanAdmin(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.PENGAJUAN);
    const sheetPegawai = ss.getSheetByName(SHEET_NAMES.PEGAWAI);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    const colId = headers.indexOf('ID_Pengajuan');
    const colNip = headers.indexOf('NIP');
    const colNama = headers.indexOf('Nama_Pegawai');
    const colJenis = headers.indexOf('Jenis_Cuti');
    const colAlasan = headers.indexOf('Alasan_Cuti');
    const colMulai = headers.indexOf('Tanggal_Mulai');
    const colSelesai = headers.indexOf('Tanggal_Selesai');
    const colLama = headers.indexOf('Lama_Hari');
    const colAlamat = headers.indexOf('Alamat_Selama_Cuti');
    const colStatusAkhir = headers.indexOf('Status_Akhir');
    const pengaturan = getPengaturanObject_();

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colId]) === String(payload.ID_Pengajuan)) {
        const r = i + 1;
        const prevStatus = String(values[i][colStatusAkhir]);
        sheet.getRange(r, headers.indexOf('Status_KTU') + 1).setValue(payload.Status_KTU);
        sheet.getRange(r, headers.indexOf('Catatan_KTU') + 1).setValue(payload.Catatan_KTU || '');
        sheet.getRange(r, headers.indexOf('Status_Kepsek') + 1).setValue(payload.Status_Kepsek);
        sheet.getRange(r, headers.indexOf('Catatan_Kepsek') + 1).setValue(payload.Catatan_Kepsek || '');
        sheet.getRange(r, colStatusAkhir + 1).setValue(payload.Status_Akhir);

        const nipTarget = String(values[i][colNip]).replace(/^'/, '');
        const jenisCuti = String(values[i][colJenis]);
        const komp = (pengaturan.komponen_cuti || []).find(function(c) { return c.nama === jenisCuti; });
        const harusPotong = (komp && komp.potong_kuota_tahunan) || jenisCuti === 'Cuti Tahunan';

        const pegValues = sheetPegawai.getDataRange().getValues();
        const pegHeaders = pegValues[0];
        const pColNip = pegHeaders.indexOf('NIP');
        const pColSisa = pegHeaders.indexOf('Sisa_Cuti_Tahunan');
        let matchedPegObj = null;
        for (let p = 1; p < pegValues.length; p++) {
          if (String(pegValues[p][pColNip]).replace(/^'/, '') === nipTarget) {
            matchedPegObj = {};
            pegHeaders.forEach(function(h, idx) {
              matchedPegObj[h] = pegValues[p][idx];
            });
            if (payload.Status_Akhir === 'Disetujui' && prevStatus !== 'Disetujui' && harusPotong) {
              const lamaHari = Number(values[i][colLama]) || 0;
              const sisaNow = Number(pegValues[p][pColSisa]) || 0;
              sheetPegawai.getRange(p + 1, pColSisa + 1).setValue(Math.max(0, sisaNow - lamaHari));
            }
            break;
          }
        }

        let whatsapp = null;
        if (prevStatus !== 'Disetujui' && payload.Status_Kepsek === 'Disetujui' && payload.Status_Akhir === 'Disetujui') {
          const pengObj = {
            ID_Pengajuan: values[i][colId],
            NIP: nipTarget,
            Nama_Pegawai: colNama !== -1 ? values[i][colNama] : '',
            Jenis_Cuti: jenisCuti,
            Alasan_Cuti: colAlasan !== -1 ? values[i][colAlasan] : '',
            Tanggal_Mulai: values[i][colMulai] instanceof Date
              ? Utilities.formatDate(values[i][colMulai], Session.getScriptTimeZone(), 'yyyy-MM-dd')
              : String(values[i][colMulai] || ''),
            Tanggal_Selesai: values[i][colSelesai] instanceof Date
              ? Utilities.formatDate(values[i][colSelesai], Session.getScriptTimeZone(), 'yyyy-MM-dd')
              : String(values[i][colSelesai] || ''),
            Lama_Hari: Number(values[i][colLama]) || 0,
            Alamat_Selama_Cuti: colAlamat !== -1 ? values[i][colAlamat] : '',
            Catatan_Kepsek: payload.Catatan_Kepsek || ''
          };
          whatsapp = sendFonnteApprovalIfEnabled_(pengObj, matchedPegObj, pengaturan, payload.Catatan_Kepsek || '');
        }
        return { success: true, whatsapp: whatsapp };
      }
    }
    throw new Error('Data pengajuan tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}

function hapusPengajuan(idPengajuan) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.PENGAJUAN);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(idPengajuan)) {
      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  throw new Error('Data pengajuan tidak ditemukan.');
}

/**
 * CRUD Data Master Pegawai
 */
function simpanPegawai(payload, isEdit) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.PEGAWAI);
  const values = sheet.getDataRange().getValues();
  const nipClean = String(payload.NIP || '').trim();
  const rowArray = [
    "'" + nipClean,
    payload.Nama_Lengkap,
    payload.Pangkat_Golongan,
    payload.Jabatan,
    payload.Unit_Kerja || 'SMP Negeri 004 Jambi',
    payload.Masa_Kerja,
    Number(payload.Sisa_Cuti_Tahunan) || 0,
    "'" + String(payload.No_HP || '')
  ];

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]).replace(/^'/, '') === nipClean) {
      if (!isEdit) throw new Error('NIP sudah terdaftar.');
      sheet.getRange(i + 1, 1, 1, rowArray.length).setValues([rowArray]);
      return { success: true };
    }
  }
  sheet.appendRow(rowArray);
  return { success: true };
}

function hapusPegawai(nip) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.PEGAWAI);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]).replace(/^'/, '') === String(nip)) {
      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  throw new Error('Pegawai tidak ditemukan.');
}

function importPegawaiBatch(rows) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.PEGAWAI);
  const existing = {};
  readSheetAsObjects_(SHEET_NAMES.PEGAWAI).forEach(function(p) { existing[String(p.NIP).replace(/^'/, '')] = true; });
  let added = 0;
  (rows || []).forEach(function(r) {
    const nip = String(r.NIP || '').trim();
    if (!nip || existing[nip]) return;
    sheet.appendRow([
      "'" + nip,
      r.Nama_Lengkap || '',
      r.Pangkat_Golongan || '-',
      r.Jabatan || '-',
      r.Unit_Kerja || 'SMP Negeri 004 Jambi',
      r.Masa_Kerja || '-',
      Number(r.Sisa_Cuti_Tahunan) || 12,
      "'" + String(r.No_HP || '')
    ]);
    existing[nip] = true;
    added++;
  });
  return { success: true, added: added };
}

/**
 * CRUD Manajemen User
 */
function simpanUser(payload, isEdit) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const values = sheet.getDataRange().getValues();
  const idUser = payload.ID_User || ('USR-' + String(values.length).padStart(3, '0'));

  if (isEdit) {
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(idUser)) {
        const finalPass = payload.Password ? payload.Password : values[i][2];
        const editRow = [
          idUser,
          payload.Username,
          finalPass,
          payload.Nama_Lengkap,
          "'" + String(payload.NIP || ''),
          payload.Jabatan,
          payload.Role,
          payload.Status_Aktif || 'Aktif'
        ];
        sheet.getRange(i + 1, 1, 1, editRow.length).setValues([editRow]);
        return { success: true };
      }
    }
  }

  const rowArray = [
    idUser,
    payload.Username,
    payload.Password,
    payload.Nama_Lengkap,
    "'" + String(payload.NIP || ''),
    payload.Jabatan,
    payload.Role,
    payload.Status_Aktif || 'Aktif'
  ];
  sheet.appendRow(rowArray);
  return { success: true };
}

function hapusUser(idUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(idUser)) {
      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  throw new Error('User tidak ditemukan.');
}

/**
 * Simpan Pengaturan Sistem & Matriks Hak Akses
 */
function simpanPengaturanSistem(settingsObj) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  sheet.clearContents();
  sheet.getRange(1, 1, 1, HEADERS.PENGATURAN.length).setValues([HEADERS.PENGATURAN]);
  styleHeaderRow_(sheet, HEADERS.PENGATURAN.length);

  if (!String(settingsObj.folder_drive_id || '').trim()) {
    settingsObj.folder_drive_id = DEFAULT_FOLDER_DRIVE_ID;
  }

  Object.keys(settingsObj).forEach(function(key) {
    const val = typeof settingsObj[key] === 'object' ? JSON.stringify(settingsObj[key]) : String(settingsObj[key]);
    sheet.appendRow([key, val]);
  });
  return { success: true, pengaturan: settingsObj };
}
