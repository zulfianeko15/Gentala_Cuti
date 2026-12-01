import React, { useEffect, useMemo, useState } from 'react';
import {
  Save,
  UserPlus,
  Edit2,
  Trash2,
  Upload,
  Image as ImageIcon,
  Video,
  Link2,
  MessageSquare,
  Eye,
  EyeOff,
  Send,
  RotateCcw,
} from 'lucide-react';
import Swal from 'sweetalert2';
import type {
  PengaturanSistem,
  RolePermissionMap,
  UserAccount,
  UserRole,
} from '../types/cuti.ts';
import { resolveLandingMedia } from '../utils/mediaUtils.ts';

interface SystemSettingsModuleProps {
  pengaturan: PengaturanSistem;
  users: UserAccount[];
  onRefresh: () => Promise<void>;
}

const PERMISSION_LABELS: Array<{ key: keyof RolePermissionMap; label: string }> = [
  { key: 'verifikasi_tahap_1', label: 'Verifikasi Tahap 1 (Kepala TU)' },
  { key: 'persetujuan_tahap_2', label: 'Persetujuan Tahap 2 (Kepala Sekolah)' },
  { key: 'kelola_pegawai', label: 'Kelola Data Master Pegawai' },
  { key: 'edit_kuota_cuti', label: 'Edit Kuota Sisa Cuti Tahunan' },
  { key: 'hapus_data', label: 'Hapus Data Pengajuan & Pegawai' },
  { key: 'override_persetujuan', label: 'Override Status Persetujuan' },
  { key: 'cetak_surat', label: 'Cetak Surat Izin Cuti Resmi' },
  { key: 'cetak_laporan', label: 'Cetak & Export Laporan Rekapitulasi' },
  { key: 'pengaturan_sistem', label: 'Akses Pengaturan Sistem & RBAC' },
];

const ROLES: UserRole[] = ['Admin', 'Kepala TU', 'Kepala Sekolah'];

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

const TEMPLATE_PLACEHOLDERS = [
  '{nama_pegawai}',
  '{nip}',
  '{id_pengajuan}',
  '{nomor_surat}',
  '{jenis_cuti}',
  '{tanggal_mulai}',
  '{tanggal_selesai}',
  '{lama_hari}',
  '{catatan_kepsek}',
  '{nama_instansi}',
];

export const SystemSettingsModule: React.FC<SystemSettingsModuleProps> = ({
  pengaturan,
  users,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'identitas' | 'rbac' | 'komponen' | 'whatsapp'>('identitas');
  const [draft, setDraft] = useState<PengaturanSistem>(() => JSON.parse(JSON.stringify(pengaturan)));
  const [holidayInput, setHolidayInput] = useState(pengaturan.daftar_hari_libur.join(', '));
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [showFonnteToken, setShowFonnteToken] = useState(false);
  const [testWaPhone, setTestWaPhone] = useState('');
  const [sendingTestWa, setSendingTestWa] = useState(false);
  const [drivePreviewFallback, setDrivePreviewFallback] = useState(false);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(pengaturan)));
    setHolidayInput((pengaturan.daftar_hari_libur || []).join(', '));
  }, [pengaturan]);

  useEffect(() => {
    setDrivePreviewFallback(false);
  }, [draft.gambar_landing_url, draft.landing_media_tipe]);

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.readAsDataURL(file);
    });

  const handleAssetUpload = async (
    field: 'logo_kiri_url' | 'logo_kanan_url' | 'gambar_landing_url',
    file: File | undefined
  ) => {
    if (!file) return;
    const isVideoFile =
      field === 'gambar_landing_url' &&
      (file.type.startsWith('video/') || /\.(mp4|webm|mov|ogg|m4v)$/i.test(file.name));
    const maxBytes = isVideoFile ? 20 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      await Swal.fire(
        'File Terlalu Besar',
        isVideoFile
          ? 'Maksimal ukuran file video unggahan langsung adalah 20 MB. Untuk video lebih besar, unggah ke YouTube atau Google Drive lalu tempel tautannya.'
          : 'Maksimal ukuran gambar adalah 5 MB.',
        'warning'
      );
      return;
    }
    setUploadingField(field);
    try {
      const fileBase64 = await readFileAsDataUrl(file);
      const res = await fetch('/api/upload-asset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileBase64, fileName: file.name, mimeType: file.type }),
      });
      const json = (await res.json()) as { url?: string; isVideo?: boolean; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || 'Gagal mengunggah media.');
      }

      const nextDraft: PengaturanSistem = {
        ...draft,
        [field]: json.url,
        ...(field === 'logo_kiri_url' ? { kop_surat_url: json.url } : {}),
        ...(field === 'gambar_landing_url'
          ? { landing_media_tipe: isVideoFile || json.isVideo ? 'video' : 'gambar' }
          : {}),
      };
      setDraft(nextDraft);

      // Langsung simpan ke server agar terintegrasi ke seluruh tampilan (Cetak Surat, Laporan, Landing Page)
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...nextDraft,
          daftar_hari_libur: holidayInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      await onRefresh();
      await Swal.fire(
        'Berhasil Diunggah',
        isVideoFile
          ? 'Video berhasil disimpan dan diterapkan ke halaman utama.'
          : 'Gambar berhasil disimpan dan diterapkan ke sistem.',
        'success'
      );
    } catch (err) {
      await Swal.fire(
        'Gagal Mengunggah',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat upload.',
        'error'
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleClearAsset = async (
    field: 'logo_kiri_url' | 'logo_kanan_url' | 'gambar_landing_url'
  ) => {
    const nextDraft: PengaturanSistem = {
      ...draft,
      [field]: '',
      ...(field === 'logo_kiri_url' ? { kop_surat_url: '' } : {}),
    };
    setDraft(nextDraft);
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...nextDraft,
        daftar_hari_libur: holidayInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    await onRefresh();
  };

  const resolvedDraftLandingMedia = useMemo(
    () => resolveLandingMedia(draft.gambar_landing_url, draft.landing_media_tipe || 'gambar'),
    [draft.gambar_landing_url, draft.landing_media_tipe]
  );

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const payload: PengaturanSistem = {
        ...draft,
        kop_surat_url: draft.logo_kiri_url || draft.kop_surat_url,
        daftar_hari_libur: holidayInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Gagal menyimpan pengaturan sistem.');
      await onRefresh();
      await Swal.fire('Tersimpan', 'Konfigurasi sistem dan hak akses role berhasil diperbarui.', 'success');
    } catch (err) {
      await Swal.fire('Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewWaMessage = useMemo(() => {
    const template = String(draft.fonnte_template_pesan || '').trim() || DEFAULT_FONNTE_TEMPLATE;
    const tahun = String(draft.tahun_anggaran_aktif || new Date().getFullYear()).trim();
    const prefix = draft.prefix_nomor_surat || '800/SMPN04';
    const sampleMap: Record<string, string> = {
      '{nama_pegawai}': 'Siti Aminah, S.Pd., M.Pd',
      '{nip}': '198507222010012014',
      '{id_pengajuan}': 'CT-20261121-001',
      '{nomor_surat}': `${prefix}/CT-20261121-001/${tahun}`,
      '{jenis_cuti}': 'Cuti Tahunan',
      '{tanggal_mulai}': '25 November 2026',
      '{tanggal_selesai}': '27 November 2026',
      '{lama_hari}': '3',
      '{alasan_cuti}': 'Keperluan keluarga',
      '{alamat_cuti}': 'Kota Jambi',
      '{catatan_kepsek}': 'Disetujui, harap serahkan tugas kelas ke guru piket.',
      '{nama_instansi}': draft.nama_instansi || 'SMP Negeri 004 Jambi',
      '{nama_kepsek}': draft.nama_kepsek || 'Kepala Sekolah',
    };
    let out = template;
    for (const [k, v] of Object.entries(sampleMap)) {
      out = out.split(k).join(v);
    }
    return out;
  }, [draft]);

  const handleTestWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPhone = testWaPhone.trim();
    if (!targetPhone) {
      await Swal.fire('Nomor Tujuan Kosong', 'Masukkan nomor WhatsApp tujuan untuk uji coba.', 'warning');
      return;
    }
    setSendingTestWa(true);
    try {
      const res = await fetch('/api/whatsapp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetPhone,
          token: draft.fonnte_token || '',
          message: previewWaMessage,
        }),
      });
      const json = (await res.json()) as { sent?: boolean; message?: string; error?: string };
      if (!res.ok || !json.sent) {
        throw new Error(json.error || json.message || 'Gagal mengirim pesan WhatsApp melalui Fonnte.');
      }
      await Swal.fire('Tes WhatsApp Terkirim', json.message || 'Pesan berhasil dikirim melalui Fonnte.', 'success');
    } catch (err) {
      await Swal.fire(
        'Tes WhatsApp Gagal',
        err instanceof Error ? err.message : 'Periksa kembali token Fonnte dan nomor tujuan.',
        'error'
      );
    } finally {
      setSendingTestWa(false);
    }
  };

  const togglePerm = (role: UserRole, permKey: keyof RolePermissionMap) => {
    setDraft((prev) => ({
      ...prev,
      hak_akses_role: {
        ...prev.hak_akses_role,
        [role]: {
          ...prev.hak_akses_role[role],
          [permKey]: !prev.hak_akses_role[role][permKey],
        },
      },
    }));
  };

  const openUserModal = async (existing?: UserAccount) => {
    const isEdit = Boolean(existing);
    const result = await Swal.fire({
      title: isEdit ? 'Edit Akun Pengguna' : 'Tambah Akun Pengguna Baru',
      html: `
        <div style="text-align:left; font-size:12px; display:flex; flex-direction:column; gap:8px;">
          <input id="u-user" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Username" value="${existing?.Username || ''}" />
          <input id="u-pass" type="password" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="${isEdit ? 'Password (kosongkan jika tidak diubah)' : 'Password'}" value="" />
          <input id="u-nama" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Nama Lengkap" value="${existing?.Nama_Lengkap || ''}" />
          <input id="u-nip" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="NIP" value="${existing?.NIP || ''}" />
          <input id="u-jab" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Jabatan" value="${existing?.Jabatan || ''}" />
          <select id="u-role" class="swal2-input" style="margin:0; width:100%; font-size:13px;">
            <option value="Admin" ${existing?.Role === 'Admin' ? 'selected' : ''}>Admin</option>
            <option value="Kepala TU" ${existing?.Role === 'Kepala TU' ? 'selected' : ''}>Kepala TU</option>
            <option value="Kepala Sekolah" ${existing?.Role === 'Kepala Sekolah' ? 'selected' : ''}>Kepala Sekolah</option>
          </select>
          <select id="u-status" class="swal2-input" style="margin:0; width:100%; font-size:13px;">
            <option value="Aktif" ${existing?.Status_Aktif !== 'Nonaktif' ? 'selected' : ''}>Aktif</option>
            <option value="Nonaktif" ${existing?.Status_Aktif === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
          </select>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan Akun',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#0f766e',
      preConfirm: () => ({
        Username: (document.getElementById('u-user') as HTMLInputElement).value.trim(),
        Password: (document.getElementById('u-pass') as HTMLInputElement).value,
        Nama_Lengkap: (document.getElementById('u-nama') as HTMLInputElement).value.trim(),
        NIP: (document.getElementById('u-nip') as HTMLInputElement).value.trim(),
        Jabatan: (document.getElementById('u-jab') as HTMLInputElement).value.trim(),
        Role: (document.getElementById('u-role') as HTMLSelectElement).value as UserRole,
        Status_Aktif: (document.getElementById('u-status') as HTMLSelectElement).value as 'Aktif' | 'Nonaktif',
      }),
    });

    if (!result.isConfirmed || !result.value) return;
    const url = isEdit
      ? `/api/users/${encodeURIComponent(existing!.ID_User)}`
      : '/api/users';
    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result.value),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      await Swal.fire('Gagal', json.error || 'Tidak dapat menyimpan akun user.', 'error');
      return;
    }
    await onRefresh();
    await Swal.fire('Berhasil', 'Data pengguna berhasil disimpan.', 'success');
  };

  const handleDeleteUser = async (u: UserAccount) => {
    const c = await Swal.fire({
      title: 'Hapus Akun Pengguna?',
      text: `${u.Nama_Lengkap} (${u.Username})`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Hapus',
      cancelButtonText: 'Batal',
    });
    if (!c.isConfirmed) return;
    await fetch(`/api/users/${encodeURIComponent(u.ID_User)}`, { method: 'DELETE' });
    await onRefresh();
  };

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('identitas')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'identitas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Identitas, Logo & Gambar
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rbac')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'rbac' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Manajemen User & Role Akses
          </button>
          <button
            type="button"
            onClick={() => setSubTab('komponen')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'komponen' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Komponen Cuti & Hari Libur
          </button>
          <button
            type="button"
            onClick={() => setSubTab('whatsapp')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'whatsapp' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
            <span>Notifikasi WhatsApp (Fonnte)</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleSaveSettings}
          disabled={saving}
          className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
        </button>
      </div>

      {/* Tab 1: Identitas, Pejabat, Upload Logo Kiri/Kanan & Gambar Landing Page */}
      {subTab === 'identitas' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900">
                Upload Logo Kop Surat & Gambar Landing Page
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Logo kiri dan kanan otomatis muncul pada Cetak Surat Izin Cuti serta Laporan Rekapitulasi (PDF & Cetak). Gambar Landing Page otomatis tampil di halaman publik.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {/* Upload Logo Kiri */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-900">Logo Kiri (Kop Surat & Beranda)</div>
                  <div className="h-28 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden p-2">
                    {draft.logo_kiri_url ? (
                      <img
                        src={draft.logo_kiri_url}
                        alt="Logo Kiri"
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-slate-300" />
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex-1 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingField === 'logo_kiri_url' ? 'Mengunggah...' : 'Upload Logo Kiri'}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => handleAssetUpload('logo_kiri_url', e.target.files?.[0])}
                    />
                  </label>
                  {draft.logo_kiri_url && (
                    <button
                      type="button"
                      onClick={() => handleClearAsset('logo_kiri_url')}
                      className="px-2.5 py-2 border border-slate-200 hover:bg-red-50 text-red-600 text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              {/* Upload Logo Kanan */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-900">Logo Kanan (Kop Surat & Laporan)</div>
                  <div className="h-28 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden p-2">
                    {draft.logo_kanan_url ? (
                      <img
                        src={draft.logo_kanan_url}
                        alt="Logo Kanan"
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] text-slate-400 text-center px-2">
                        Belum ada logo kanan (opsional)
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex-1 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingField === 'logo_kanan_url' ? 'Mengunggah...' : 'Upload Logo Kanan'}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => handleAssetUpload('logo_kanan_url', e.target.files?.[0])}
                    />
                  </label>
                  {draft.logo_kanan_url && (
                    <button
                      type="button"
                      onClick={() => handleClearAsset('logo_kanan_url')}
                      className="px-2.5 py-2 border border-slate-200 hover:bg-red-50 text-red-600 text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              {/* Upload / Tautan Media Halaman Utama (Gambar atau Video) */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900">
                      Media Halaman Utama (Landing Page)
                    </div>
                  </div>

                  {/* Format Switcher: Gambar vs Video */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, landing_media_tipe: 'gambar' })}
                      className={`px-2 py-1.5 rounded-md font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        (draft.landing_media_tipe || 'gambar') === 'gambar'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Gambar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, landing_media_tipe: 'video' })}
                      className={`px-2 py-1.5 rounded-md font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        draft.landing_media_tipe === 'video'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Video</span>
                    </button>
                  </div>

                  {/* Live Media Preview */}
                  <div className="h-28 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                    {resolvedDraftLandingMedia.kind === 'image' ? (
                      <img
                        src={resolvedDraftLandingMedia.srcUrl}
                        alt="Media Halaman Utama"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : resolvedDraftLandingMedia.kind === 'youtube' ? (
                      <iframe
                        src={resolvedDraftLandingMedia.embedUrl}
                        title="Pratinjau Video Halaman Utama"
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    ) : resolvedDraftLandingMedia.kind === 'drive_video' ? (
                      !drivePreviewFallback ? (
                        <video
                          key={resolvedDraftLandingMedia.streamUrl}
                          src={resolvedDraftLandingMedia.streamUrl}
                          controls
                          muted
                          playsInline
                          preload="metadata"
                          onError={() => setDrivePreviewFallback(true)}
                          className="w-full h-full object-contain bg-slate-950"
                        />
                      ) : (
                        <iframe
                          src={resolvedDraftLandingMedia.embedUrl}
                          title="Pratinjau Video Halaman Utama"
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      )
                    ) : resolvedDraftLandingMedia.kind === 'video_file' ? (
                      <video
                        key={resolvedDraftLandingMedia.srcUrl}
                        src={resolvedDraftLandingMedia.srcUrl}
                        controls
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain bg-slate-950"
                      />
                    ) : draft.landing_media_tipe === 'video' ? (
                      <Video className="w-8 h-8 text-slate-300" />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-slate-300" />
                    )}
                  </div>

                  {/* Direct Link Input (YouTube / Google Drive / Gambar) */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
                      <Link2 className="w-3 h-3" />
                      <span>
                        {draft.landing_media_tipe === 'video'
                          ? 'Link Video YouTube / Google Drive'
                          : 'atau Link Gambar / Google Drive'}
                      </span>
                    </label>
                    <input
                      type="text"
                      value={draft.gambar_landing_url || ''}
                      onChange={(e) => setDraft({ ...draft, gambar_landing_url: e.target.value })}
                      placeholder={
                        draft.landing_media_tipe === 'video'
                          ? 'https://youtube.com/watch?v=... atau https://drive.google.com/file/d/.../view'
                          : 'https://drive.google.com/file/d/.../view'
                      }
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-tabular focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    {draft.landing_media_tipe === 'video' && (
                      <p className="text-[10px] text-slate-500 leading-snug">
                        Mendukung link YouTube atau file video Google Drive (akses &ldquo;Siapa saja yang memiliki link&rdquo;), lalu klik <strong>Simpan Pengaturan</strong>.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex-1 px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingField === 'gambar_landing_url'
                        ? 'Mengunggah...'
                        : draft.landing_media_tipe === 'video'
                          ? 'Upload Video'
                          : 'Upload Gambar'}
                    </span>
                    <input
                      type="file"
                      accept={
                        draft.landing_media_tipe === 'video'
                          ? '.mp4,.webm,.mov,.ogg,video/*'
                          : '.png,.jpg,.jpeg,.webp'
                      }
                      className="hidden"
                      onChange={(e) => handleAssetUpload('gambar_landing_url', e.target.files?.[0])}
                    />
                  </label>
                  {draft.gambar_landing_url && (
                    <button
                      type="button"
                      onClick={() => handleClearAsset('gambar_landing_url')}
                      className="px-2.5 py-2 border border-slate-200 hover:bg-red-50 text-red-600 text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-slate-900">
              Identitas Instansi & Pejabat Penandatangan
            </h3>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Nama Instansi</label>
                <input
                  type="text"
                  value={draft.nama_instansi}
                  onChange={(e) => setDraft({ ...draft, nama_instansi: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Tahun Anggaran Aktif</label>
                <input
                  type="text"
                  value={draft.tahun_anggaran_aktif}
                  onChange={(e) => setDraft({ ...draft, tahun_anggaran_aktif: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-tabular"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Pemerintah Daerah</label>
                <input
                  type="text"
                  value={draft.pemerintah_daerah}
                  onChange={(e) => setDraft({ ...draft, pemerintah_daerah: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Dinas Induk</label>
                <input
                  type="text"
                  value={draft.dinas_induk}
                  onChange={(e) => setDraft({ ...draft, dinas_induk: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">Alamat Sekolah</label>
                <input
                  type="text"
                  value={draft.alamat_sekolah}
                  onChange={(e) => setDraft({ ...draft, alamat_sekolah: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Nama Kepala Sekolah</label>
                <input
                  type="text"
                  value={draft.nama_kepsek}
                  onChange={(e) => setDraft({ ...draft, nama_kepsek: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">NIP Kepala Sekolah</label>
                <input
                  type="text"
                  value={draft.nip_kepsek}
                  onChange={(e) => setDraft({ ...draft, nip_kepsek: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-tabular"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Nama Kepala Tata Usaha</label>
                <input
                  type="text"
                  value={draft.nama_ktu}
                  onChange={(e) => setDraft({ ...draft, nama_ktu: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">NIP Kepala Tata Usaha</label>
                <input
                  type="text"
                  value={draft.nip_ktu}
                  onChange={(e) => setDraft({ ...draft, nip_ktu: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-tabular"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Prefix Nomor Surat Otomatis</label>
                <input
                  type="text"
                  value={draft.prefix_nomor_surat}
                  onChange={(e) => setDraft({ ...draft, prefix_nomor_surat: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-tabular"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  ID / Link Folder Google Drive Lampiran (Permanen)
                </label>
                <input
                  type="text"
                  value={draft.folder_drive_id || ''}
                  onChange={(e) => setDraft({ ...draft, folder_drive_id: e.target.value })}
                  placeholder="1RpyFLIbSLF_WtFh3q3zlENoLql1WGE73"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-tabular"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Manajemen User & Matriks RBAC */}
      {subTab === 'rbac' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display font-bold text-base text-slate-900">
                Daftar Akun Pengguna Sistem
              </h3>
              <button
                type="button"
                onClick={() => openUserModal(undefined)}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tambah User</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border border-slate-200">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Username</th>
                    <th className="px-3 py-2.5">Nama Lengkap</th>
                    <th className="px-3 py-2.5">NIP</th>
                    <th className="px-3 py-2.5">Role</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.ID_User}>
                      <td className="px-3 py-2.5 font-mono-tabular font-semibold">{u.Username}</td>
                      <td className="px-3 py-2.5">{u.Nama_Lengkap}</td>
                      <td className="px-3 py-2.5 font-mono-tabular">{u.NIP}</td>
                      <td className="px-3 py-2.5 font-semibold text-teal-700">{u.Role}</td>
                      <td className="px-3 py-2.5">{u.Status_Aktif}</td>
                      <td className="px-3 py-2.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openUserModal(u)}
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          className="inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900">
                Matriks Checklist Hak Akses Fitur per Role
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Centang izin akses fitur yang tersedia untuk masing-masing peran, lalu klik Simpan Pengaturan.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border border-slate-200">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Izin Akses Fitur</th>
                    {ROLES.map((r) => (
                      <th key={r} className="px-3 py-2.5 text-center">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PERMISSION_LABELS.map(({ key, label }) => (
                    <tr key={key}>
                      <td className="px-3 py-2.5 font-medium text-slate-800">{label}</td>
                      {ROLES.map((r) => (
                        <td key={r} className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.hak_akses_role[r]?.[key])}
                            onChange={() => togglePerm(r, key)}
                            className="w-4 h-4 accent-teal-700 cursor-pointer"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Komponen Cuti & Hari Libur */}
      {subTab === 'komponen' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-slate-900">
              Aturan Hari Kerja & Hari Libur Nasional
            </h3>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Aturan Akhir Pekan</label>
                <select
                  value={draft.aturan_akhir_pekan}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      aturan_akhir_pekan: e.target.value as 'sabtu_minggu' | 'minggu_saja',
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                >
                  <option value="sabtu_minggu">5 Hari Kerja (Sabtu & Minggu Libur)</option>
                  <option value="minggu_saja">6 Hari Kerja (Hanya Minggu Libur)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Daftar Tanggal Libur Nasional (YYYY-MM-DD, pisahkan koma)
                </label>
                <input
                  type="text"
                  value={holidayInput}
                  onChange={(e) => setHolidayInput(e.target.value)}
                  placeholder="2026-12-25, 2027-01-01"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-tabular"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-slate-900">
              Komponen Jenis Cuti & Batas Hari Maksimal
            </h3>
            <div className="space-y-3 text-xs">
              {draft.komponen_cuti.map((komp, idx) => (
                <div
                  key={komp.id}
                  className="border border-slate-200 rounded-xl p-4 grid sm:grid-cols-5 gap-3 items-center"
                >
                  <div className="sm:col-span-2">
                    <div className="font-semibold text-slate-900">{komp.nama}</div>
                    <div className="text-slate-500 mt-0.5">{komp.keterangan}</div>
                  </div>
                  <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={komp.aktif}
                      onChange={(e) => {
                        const next = [...draft.komponen_cuti];
                        next[idx] = { ...komp, aktif: e.target.checked };
                        setDraft({ ...draft, komponen_cuti: next });
                      }}
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span>Aktif</span>
                  </label>
                  <div>
                    <label className="text-slate-500 block mb-1">Maks. Hari</label>
                    <input
                      type="number"
                      value={komp.maks_hari}
                      onChange={(e) => {
                        const next = [...draft.komponen_cuti];
                        next[idx] = { ...komp, maks_hari: Number(e.target.value) || 1 };
                        setDraft({ ...draft, komponen_cuti: next });
                      }}
                      className="w-24 border border-slate-300 rounded-lg px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={komp.potong_kuota_tahunan}
                        onChange={(e) => {
                          const next = [...draft.komponen_cuti];
                          next[idx] = { ...komp, potong_kuota_tahunan: e.target.checked };
                          setDraft({ ...draft, komponen_cuti: next });
                        }}
                        className="w-3.5 h-3.5 accent-teal-700"
                      />
                      <span>Potong Kuota</span>
                    </label>
                    <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={komp.wajib_lampiran}
                        onChange={(e) => {
                          const next = [...draft.komponen_cuti];
                          next[idx] = { ...komp, wajib_lampiran: e.target.checked };
                          setDraft({ ...draft, komponen_cuti: next });
                        }}
                        className="w-3.5 h-3.5 accent-teal-700"
                      />
                      <span>Wajib Lampiran</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Pengaturan Notifikasi WhatsApp Fonnte */}
      {subTab === 'whatsapp' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  Integrasi WhatsApp Otomatis (Fonnte)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pesan WhatsApp otomatis dikirim ke nomor HP guru atau pegawai segera setelah Kepala Sekolah menyetujui pengajuan cuti.
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draft.fonnte_aktif !== false}
                  onChange={(e) => setDraft({ ...draft, fonnte_aktif: e.target.checked })}
                  className="w-4 h-4 accent-teal-700"
                />
                <span>Aktifkan Notifikasi Otomatis</span>
              </label>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5">
                  Kode / Token API Fonnte
                </label>
                <div className="relative">
                  <input
                    type={showFonnteToken ? 'text' : 'password'}
                    autoComplete="off"
                    value={draft.fonnte_token || ''}
                    onChange={(e) => setDraft({ ...draft, fonnte_token: e.target.value })}
                    placeholder="Masukkan Token API Device dari dashboard fonnte.com..."
                    className="w-full border border-slate-300 rounded-lg pl-3.5 pr-11 py-2.5 font-mono-tabular text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFonnteToken((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    aria-label={showFonnteToken ? 'Sembunyikan token Fonnte' : 'Tampilkan token Fonnte'}
                  >
                    {showFonnteToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-slate-500 mt-1.5">
                  Dapatkan kode token pada dashboard Fonnte (Menu Device &rarr; Token). Setelah mengisi token, klik tombol <strong>Simpan Pengaturan</strong> di kanan atas.
                </p>
              </div>

              <div className="pt-2 border-t border-slate-200 grid lg:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-semibold text-slate-700">
                      Template Pesan WhatsApp Persetujuan
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, fonnte_template_pesan: DEFAULT_FONNTE_TEMPLATE })
                      }
                      className="text-teal-700 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Default</span>
                    </button>
                  </div>
                  <textarea
                    rows={10}
                    value={draft.fonnte_template_pesan || DEFAULT_FONNTE_TEMPLATE}
                    onChange={(e) =>
                      setDraft({ ...draft, fonnte_template_pesan: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg p-3 font-mono-tabular text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Klik variabel untuk menyisipkan ke template:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {TEMPLATE_PLACEHOLDERS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              fonnte_template_pesan: `${
                                draft.fonnte_template_pesan || DEFAULT_FONNTE_TEMPLATE
                              } ${tag}`,
                            })
                          }
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md font-mono-tabular text-[11px] text-slate-700 cursor-pointer"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-slate-700">Pratinjau Pesan WhatsApp</div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed min-h-[220px]">
                    {previewWaMessage}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900">
                Uji Coba Kirim Pesan WhatsApp (Fonnte)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pastikan nomor HP guru &amp; pegawai pada Data Master Pegawai terisi aktif agar notifikasi otomatis terkirim.
              </p>
            </div>
            <form onSubmit={handleTestWhatsApp} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={testWaPhone}
                onChange={(e) => setTestWaPhone(e.target.value)}
                placeholder="Masukkan nomor WhatsApp tujuan uji coba (contoh: 081274011101)..."
                className="flex-1 border border-slate-300 rounded-lg px-3.5 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={sendingTestWa}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingTestWa ? 'Mengirim...' : 'Kirim Tes WhatsApp'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
