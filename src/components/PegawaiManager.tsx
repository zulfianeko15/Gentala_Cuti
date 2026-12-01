import React, { useMemo, useState } from 'react';
import { UserPlus, Upload, Edit2, Trash2, Search } from 'lucide-react';
import Swal from 'sweetalert2';
import type { Pegawai, RolePermissionMap } from '../types/cuti.ts';

interface PegawaiManagerProps {
  pegawai: Pegawai[];
  permissions: RolePermissionMap;
  onRefresh: () => Promise<void>;
}

export const PegawaiManager: React.FC<PegawaiManagerProps> = ({
  pegawai,
  permissions,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pegawai;
    return pegawai.filter(
      (p) =>
        p.Nama_Lengkap.toLowerCase().includes(q) ||
        p.NIP.toLowerCase().includes(q) ||
        p.Jabatan.toLowerCase().includes(q)
    );
  }, [pegawai, search]);

  const openPegawaiForm = async (existing?: Pegawai) => {
    const isEdit = Boolean(existing);
    const result = await Swal.fire({
      title: isEdit ? 'Edit Data Pegawai' : 'Tambah Guru / Pegawai Baru',
      html: `
        <div style="text-align:left; font-size:12px; display:flex; flex-direction:column; gap:8px;">
          <input id="f-nip" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="NIP" value="${existing?.NIP || ''}" ${isEdit ? 'readonly' : ''} />
          <input id="f-nama" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Nama Lengkap & Gelar" value="${existing?.Nama_Lengkap || ''}" />
          <input id="f-pangkat" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Pangkat / Golongan" value="${existing?.Pangkat_Golongan || ''}" />
          <input id="f-jabatan" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Jabatan" value="${existing?.Jabatan || ''}" />
          <input id="f-masa" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Masa Kerja (mis. 12 Tahun atau 5 Tahun 3 Bulan)" value="${existing?.Masa_Kerja || ''}" />
          <div style="font-size:11px; color:#64748b; margin-top:-4px;">Masa kerja yang sudah diisi otomatis bertambah +1 tahun setiap pergantian tahun.</div>
          <input id="f-sisa" type="number" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="Sisa Cuti Tahunan" value="${existing?.Sisa_Cuti_Tahunan ?? 12}" ${isEdit && !permissions.edit_kuota_cuti ? 'readonly' : ''} />
          <input id="f-hp" class="swal2-input" style="margin:0; width:100%; font-size:13px;" placeholder="No. HP / WhatsApp" value="${existing?.No_HP || ''}" />
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan Data',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#0f766e',
      preConfirm: () => ({
        NIP: (document.getElementById('f-nip') as HTMLInputElement).value.trim(),
        Nama_Lengkap: (document.getElementById('f-nama') as HTMLInputElement).value.trim(),
        Pangkat_Golongan: (document.getElementById('f-pangkat') as HTMLInputElement).value.trim(),
        Jabatan: (document.getElementById('f-jabatan') as HTMLInputElement).value.trim(),
        Unit_Kerja: existing?.Unit_Kerja || 'SMP Negeri 004 Jambi',
        Masa_Kerja: (document.getElementById('f-masa') as HTMLInputElement).value.trim(),
        Sisa_Cuti_Tahunan: Number((document.getElementById('f-sisa') as HTMLInputElement).value) || 0,
        No_HP: (document.getElementById('f-hp') as HTMLInputElement).value.trim(),
      }),
    });

    if (!result.isConfirmed || !result.value) return;
    const url = isEdit
      ? `/api/pegawai/${encodeURIComponent(existing!.NIP)}`
      : '/api/pegawai';
    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result.value),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      await Swal.fire('Gagal', json.error || 'Terjadi kesalahan saat menyimpan data.', 'error');
      return;
    }
    await onRefresh();
    await Swal.fire('Berhasil', 'Data pegawai berhasil disimpan.', 'success');
  };

  const handleImportCSV = async () => {
    const result = await Swal.fire({
      title: 'Import Data Pegawai (CSV)',
      input: 'textarea',
      inputLabel: 'Tempel baris CSV: NIP,Nama_Lengkap,Pangkat_Golongan,Jabatan,Masa_Kerja,Sisa_Cuti,No_HP',
      inputPlaceholder:
        '198801012015011001,Ahmad Fauzi S.Pd,Penata / III.c,Guru PPKn,10 Tahun,12,081234567890',
      showCancelButton: true,
      confirmButtonText: 'Import Sekarang',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#0f766e',
    });
    if (!result.isConfirmed || !result.value) return;

    const rows = String(result.value)
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [NIP, Nama_Lengkap, Pangkat_Golongan, Jabatan, Masa_Kerja, Sisa_Cuti_Tahunan, No_HP] =
          line.split(',').map((s) => (s || '').trim());
        return {
          NIP,
          Nama_Lengkap,
          Pangkat_Golongan,
          Jabatan,
          Masa_Kerja,
          Sisa_Cuti_Tahunan: Number(Sisa_Cuti_Tahunan) || 12,
          No_HP,
        };
      });

    const res = await fetch('/api/pegawai/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows }),
    });
    const json = (await res.json()) as { added: number };
    await onRefresh();
    await Swal.fire('Import Selesai', `${json.added} data pegawai baru berhasil ditambahkan.`, 'success');
  };

  const handleDelete = async (p: Pegawai) => {
    const c = await Swal.fire({
      title: 'Hapus Pegawai?',
      text: `${p.Nama_Lengkap} (${p.NIP})`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Hapus',
      cancelButtonText: 'Batal',
    });
    if (!c.isConfirmed) return;
    await fetch(`/api/pegawai/${encodeURIComponent(p.NIP)}`, { method: 'DELETE' });
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari NIP, nama, atau jabatan..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleImportCSV}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => openPegawaiForm(undefined)}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Tambah Pegawai</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">NIP</th>
              <th className="px-4 py-3 font-semibold">Nama Lengkap</th>
              <th className="px-4 py-3 font-semibold">Pangkat / Golongan</th>
              <th className="px-4 py-3 font-semibold">Jabatan</th>
              <th className="px-4 py-3 font-semibold">Masa Kerja</th>
              <th className="px-4 py-3 font-semibold text-right">Sisa Cuti</th>
              <th className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <tr key={p.NIP} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono-tabular text-slate-700">{p.NIP}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {p.Nama_Lengkap}
                </td>
                <td className="px-4 py-3">{p.Pangkat_Golongan}</td>
                <td className="px-4 py-3">{p.Jabatan}</td>
                <td className="px-4 py-3">{p.Masa_Kerja}</td>
                <td className="px-4 py-3 text-right font-mono-tabular font-bold text-teal-700">
                  {p.Sisa_Cuti_Tahunan} hari
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                  <button
                    type="button"
                    onClick={() => openPegawaiForm(p)}
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {permissions.hapus_data && (
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="inline-flex items-center gap-1 text-red-600 hover:underline font-medium cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
