import React, { useEffect, useState } from 'react';
import { X, Copy, Download, Check } from 'lucide-react';

interface GasSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GasBundle {
  codeGs: string;
  indexHtml: string;
  javascriptHtml: string;
  panduanDeploy: string;
}

type ActiveFileKey = 'codeGs' | 'indexHtml' | 'javascriptHtml' | 'panduanDeploy';

const FILE_META: Record<ActiveFileKey, { label: string; filename: string }> = {
  codeGs: { label: 'Code.gs', filename: 'Code.gs' },
  indexHtml: { label: 'Index.html', filename: 'Index.html' },
  javascriptHtml: { label: 'JavaScript.html', filename: 'JavaScript.html' },
  panduanDeploy: { label: 'Panduan Deploy', filename: 'PANDUAN_DEPLOY.md' },
};

export const GasSourceModal: React.FC<GasSourceModalProps> = ({ isOpen, onClose }) => {
  const [bundle, setBundle] = useState<GasBundle | null>(null);
  const [activeKey, setActiveKey] = useState<ActiveFileKey>('codeGs');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || bundle) return;
    fetch('/api/gas-bundle')
      .then((r) => r.json())
      .then((d: GasBundle) => setBundle(d))
      .catch(() => {});
  }, [isOpen, bundle]);

  if (!isOpen) return null;

  const currentContent = bundle ? bundle[activeKey] : 'Memuat kode sumber Google Apps Script...';

  const handleCopy = async () => {
    if (!bundle) return;
    await navigator.clipboard.writeText(currentContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!bundle) return;
    const blob = new Blob([currentContent], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = FILE_META[activeKey].filename;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              Paket Kode Google Apps Script & Panduan Deployment
            </h3>
            <p className="text-xs text-slate-500">
              Salin atau unduh seluruh berkas lengkap tanpa potongan untuk dipasang di Google Spreadsheet Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-lg">
            {(Object.keys(FILE_META) as ActiveFileKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveKey(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeKey === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {FILE_META[key].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh {FILE_META[activeKey].filename}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-950 text-slate-100 p-5">
          <pre className="text-xs font-mono-tabular leading-relaxed whitespace-pre-wrap break-words">
            {currentContent}
          </pre>
        </div>
      </div>
    </div>
  );
};
