import React, { useEffect, useMemo, useState } from 'react';
import { X, Send, Upload, ShieldCheck } from 'lucide-react';
import Swal from 'sweetalert2';
import type { Pegawai, PengaturanSistem } from '../types/cuti.ts';
import { hitungHariKerja } from '../utils/dateUtils.ts';

interface LeaveRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  pegawaiList: Pegawai[];
  verifiedPegawai: Pegawai | null;
  pengaturan: PengaturanSistem;
  onSubmitted: () => void;
}

export const LeaveRequestModal: React.FC<LeaveRequestModalProps> = ({
  isOpen,
  onClose,
  pegawaiList,
  verifiedPegawai,
  pengaturan,
  onSubmitted,
}) => {
  const activeKomponen = useMemo(
    () => pengaturan.komponen_cuti.filter((k) => k.aktif),
    [pengaturan.komponen_cuti]
  );

  const [nipInput, setNipInput] = useState('');
  const [selectedNip, setSelectedNip] = useState('');
  const [jenisCuti, setJenisCuti] = useState(activeKomponen[0]?.nama || 'Cuti Tahunan');
  const [tanggalMulai, setTanggalMulai] = useState('');
  const [tanggalSelesai, setTanggalSelesai] = useState('');
  const [alasan, setAlasan] = useState('');
  const [alamat, setAlamat] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && verifiedPegawai) {
      setNipInput(verifiedPegawai.NIP);
      setSelectedNip(verifiedPegawai.NIP);
      setJenisCuti(activeKomponen[0]?.nama || 'Cuti Tahunan');
      setTanggalMulai('');
      setTanggalSelesai('');
      setAlasan('');
      setAlamat('');
      setFile(null);
    }
  }, [isOpen, verifiedPegawai, activeKomponen]);

  const selectedPegawai = useMemo(
    () =>
      verifiedPegawai ||
      pegawaiList.find((p) => p.NIP === selectedNip) ||
      null,
    [verifiedPegawai, pegawaiList, selectedNip]
  );

  const selectedKomponen = useMemo(
    () => pengaturan.komponen_cuti.find((c) => c.nama === jenisCuti),
    [pengaturan.komponen_cuti, jenisCuti]
  );

  const lamaHari = useMemo(
    () =>
      hitungHariKerja(
        tanggalMulai,
        tanggalSelesai,
        pengaturan.aturan_akhir_pekan,
        pengaturan.daftar_hari_libur
      ),
    [tanggalMulai, tanggalSelesai, pengaturan.aturan_akhir_pekan, pengaturan.daftar_hari_libur]
  );

  if (!isOpen || !verifiedPegawai) return null;

  const readFileAsDataUrl = (f: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca berkas lampiran.'));
      reader.readAsDataURL(f);
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPegawai || !nipInput.trim()) {
      await Swal.fire('Data Belum Lengkap', 'Pilih nama guru atau masukkan NIP yang valid.', 'warning');
      return;
    }
    if (!jenisCuti || !tanggalMulai || !tanggalSelesai || !alasan.trim() || !alamat.trim()) {
      await Swal.fire('Data Belum Lengkap', 'Seluruh kolom formulir pengajuan cuti wajib diisi.', 'warning');
      return;
    }
    if (lamaHari <= 0) {
      await Swal.fire(
        'Tanggal Tidak Valid',
        'Pastikan tanggal selesai lebih besar atau sama dengan tanggal mulai serta mencakup hari kerja.',
        'warning'
      );
      return;
    }
    if (selectedKomponen && lamaHari > selectedKomponen.maks_hari) {
      await Swal.fire(
        'Melebihi Batas Maksimal',
        `Maksimal durasi untuk ${selectedKomponen.nama} adalah ${selectedKomponen.maks_hari} hari kerja.`,
        'warning'
      );
      return;
    }
    if (
      (selectedKomponen?.potong_kuota_tahunan || jenisCuti === 'Cuti Tahunan') &&
      lamaHari > selectedPegawai.Sisa_Cuti_Tahunan
    ) {
      await Swal.fire(
        'Sisa Cuti Tidak Mencukupi',
        `Sisa cuti tahunan ${selectedPegawai.Nama_Lengkap} hanya ${selectedPegawai.Sisa_Cuti_Tahunan} hari kerja.`,
        'error'
      );
      return;
    }
    if (!file) {
      await Swal.fire(
        'Lampiran Wajib Diunggah',
        'Seluruh pengajuan cuti wajib melampirkan berkas pendukung (PDF/JPG/PNG).',
        'warning'
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      await Swal.fire('Ukuran File Terlalu Besar', 'Maksimal ukuran berkas lampiran adalah 5 MB.', 'warning');
      return;
    }

    const fileBase64 = await readFileAsDataUrl(file);
    const fileName = file.name;
    const fileMime = file.type;

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/pengajuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          NIP: selectedPegawai.NIP,
          Jenis_Cuti: jenisCuti,
          Alasan_Cuti: alasan.trim(),
          Tanggal_Mulai: tanggalMulai,
          Tanggal_Selesai: tanggalSelesai,
          Alamat_Selama_Cuti: alamat.trim(),
          File_Base64: fileBase64,
          File_Name: fileName,
          File_Mime: fileMime,
        }),
      });
      const json = (await res.json()) as { ID_Pengajuan?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Gagal mengirim pengajuan cuti.');
      }

      onSubmitted();
      onClose();
      await Swal.fire({
        icon: 'success',
        title: 'Pengajuan Cuti Berhasil Dikirim',
        html: `<p class="text-sm text-slate-600 mb-2">Berkas lampiran telah tersimpan. Simpan ID Pengajuan Anda untuk melacak status persetujuan:</p><div style="font-family: monospace; font-weight: 700; font-size: 18px; color: #0f766e; background: #f0fdfa; padding: 10px 16px; border-radius: 8px; border: 1px solid #99f6e4;">${json.ID_Pengajuan}</div>`,
        confirmButtonColor: '#0f766e',
      });
    } catch (err) {
      await Swal.fire(
        'Gagal Mengirim',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan pengajuan.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">Formulir Pengajuan Cuti</h3>
            <p className="text-xs text-slate-500">
              {pengaturan.nama_instansi} · Seluruh kolom bertanda <span className="text-red-600 font-semibold">*</span> wajib diisi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="flex items-center gap-2 text-xs text-teal-700 font-medium bg-teal-50/70 border border-teal-200 rounded-xl px-3.5 py-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Kode akses NIP terverifikasi untuk {verifiedPegawai.Nama_Lengkap}.</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                NIP Pegawai <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={nipInput}
                readOnly
                required
                className="w-full px-3 py-2 border border-slate-200 bg-slate-100 text-slate-800 rounded-lg text-sm font-mono-tabular cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Guru / Pegawai <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={verifiedPegawai.Nama_Lengkap}
                readOnly
                required
                className="w-full px-3 py-2 border border-slate-200 bg-slate-100 text-slate-800 rounded-lg text-sm font-medium cursor-not-allowed"
              />
            </div>
          </div>

          {selectedPegawai && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Jabatan / Pangkat</span>
                <span className="font-semibold text-slate-900">
                  {selectedPegawai.Jabatan} · {selectedPegawai.Pangkat_Golongan}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Masa Kerja</span>
                <span className="font-semibold text-slate-900">{selectedPegawai.Masa_Kerja}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Sisa Cuti Tahunan</span>
                <span className="font-mono-tabular font-bold text-teal-700 text-sm">
                  {selectedPegawai.Sisa_Cuti_Tahunan} Hari Kerja
                </span>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jenis Cuti <span className="text-red-600">*</span>
              </label>
              <select
                value={jenisCuti}
                onChange={(e) => setJenisCuti(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {activeKomponen.map((c) => (
                  <option key={c.id} value={c.nama}>
                    {c.nama} (Maks. {c.maks_hari} hari)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Perhitungan Hari Kerja Efektif
              </label>
              <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-sm font-mono-tabular font-semibold text-slate-900">
                {lamaHari} Hari Kerja
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Mulai <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                value={tanggalMulai}
                onChange={(e) => setTanggalMulai(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Selesai <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                value={tanggalSelesai}
                onChange={(e) => setTanggalSelesai(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Alasan Cuti <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={2}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              required
              placeholder="Tuliskan alasan permohonan cuti secara jelas..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Alamat Lengkap Selama Menjalankan Cuti <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              required
              placeholder="Alamat tujuan & nomor telepon yang dapat dihubungi..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Upload Berkas Pendukung (PDF / JPG / PNG, maks. 5 MB){' '}
              <span className="text-red-600">*Wajib</span>
            </label>
            <label className="flex items-center gap-3 px-4 py-3 border border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors">
              <Upload className="w-4 h-4 text-teal-700 shrink-0" />
              <span className="text-xs text-slate-700 truncate">
                {file ? file.name : 'Pilih berkas surat permohonan, surat dokter, atau bukti pendukung (Wajib)...'}
              </span>
              <input
                type="file"
                required
                accept=".pdf,.jpg,.jpeg,.png"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
            <p className="text-xs text-slate-500 mt-1.5">
              {selectedKomponen?.keterangan || 'Seluruh berkas pendukung wajib diunggah dan akan disimpan ke folder Google Drive sekolah.'}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Mengirim...' : 'Kirim Pengajuan Cuti'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
