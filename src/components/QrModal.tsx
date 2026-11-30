import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import { AlertTriangle, Download, ExternalLink, Globe, Printer, RotateCcw, X } from 'lucide-react';
import type { RestaurantTable } from '../types';
import { useApp } from '../context/AppContext';
import {
  buildTableQrUrl,
  DEFAULT_PUBLIC_APP_ORIGIN,
  isNonPublicAppOrigin,
  isVercelProtectedPreviewOrigin,
  normalizeQrBaseUrl,
  resolveDefaultQrBaseUrl,
} from '../utils/qrUrl';

const QR_PUBLIC_ORIGIN_KEY = 'sun_qr_public_origin';

function readSavedOrigin(): string | null {
  try {
    return localStorage.getItem(QR_PUBLIC_ORIGIN_KEY);
  } catch {
    return null;
  }
}

export function QrModal({
  table,
  onClose,
  onTestScan,
}: {
  table: RestaurantTable | null;
  onClose: () => void;
  onTestScan: (tableNumber: string) => void;
}) {
  const { restaurant, publicOrigin: serverPublicOrigin } = useApp();
  const [dataUrl, setDataUrl] = useState<string>('');
  const [qrOriginInput, setQrOriginInput] = useState<string>(() =>
    resolveDefaultQrBaseUrl({
      currentOrigin: window.location.origin,
      serverPublicOrigin,
      savedOrigin: readSavedOrigin(),
    })
  );

  // When serverPublicOrigin loads or modal opens on a preview/local URL, auto-upgrade to canonical public URL
  useEffect(() => {
    if (!serverPublicOrigin) return;
    setQrOriginInput((prev) => {
      if (!prev || isNonPublicAppOrigin(prev)) {
        return resolveDefaultQrBaseUrl({
          currentOrigin: window.location.origin,
          serverPublicOrigin,
          savedOrigin: readSavedOrigin(),
        });
      }
      return prev;
    });
  }, [serverPublicOrigin]);

  const defaultResolvedOrigin = resolveDefaultQrBaseUrl({
    currentOrigin: window.location.origin,
    serverPublicOrigin,
    savedOrigin: null,
  });
  const normalizedOrigin = normalizeQrBaseUrl(qrOriginInput, defaultResolvedOrigin);
  const isPreviewProtected = isVercelProtectedPreviewOrigin(normalizedOrigin);
  const isLocalOrPreview = isNonPublicAppOrigin(normalizedOrigin);
  const targetUrl = table
    ? buildTableQrUrl(qrOriginInput, table.tableNumber, defaultResolvedOrigin)
    : '';

  useEffect(() => {
    try {
      const trimmed = qrOriginInput.trim();
      if (trimmed && trimmed !== defaultResolvedOrigin && !isNonPublicAppOrigin(trimmed)) {
        localStorage.setItem(QR_PUBLIC_ORIGIN_KEY, trimmed);
      } else if (trimmed === defaultResolvedOrigin || isNonPublicAppOrigin(trimmed)) {
        localStorage.removeItem(QR_PUBLIC_ORIGIN_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [qrOriginInput, defaultResolvedOrigin]);

  useEffect(() => {
    if (!table || !targetUrl) return;
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#143326', light: '#FFFFFF' },
    })
      .then(setDataUrl)
      .catch(console.error);
  }, [table, targetUrl]);

  if (!table) return null;

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `The-Sun-Developer-QR-${table.tableNumber}.png`;
    link.click();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1B16]/75 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="bg-[#13251E] text-[#EEF2EF] border border-[#223C31] rounded-2xl max-w-md w-full p-6 shadow-2xl my-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="qr-modal-title" className="text-lg font-bold font-display">
              Table QR Code · {table.tableNumber}
            </h2>
            <p className="text-xs text-[#9AB0A6]">
              {table.label} · {table.zone} ({table.capacity} seats)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="w-9 h-9 rounded-lg border border-[#223C31] flex items-center justify-center hover:bg-[#1B332A] text-[#CDE0D6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#F8F7F3] text-[#143326] rounded-2xl p-6 text-center space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#9E2A2B]">
            {restaurant?.name || 'The Sun Developer'}
          </p>
          <p className="text-xl font-bold font-display">{table.label}</p>
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR Code for ${table.tableNumber}`}
              className="w-56 h-56 mx-auto rounded-lg border border-[#E0E3D9]"
            />
          ) : (
            <div className="w-56 h-56 mx-auto bg-[#EFF1EB] rounded-lg animate-pulse" />
          )}
          <p className="text-xs text-[#4A5C53]">
            Scan with phone camera to open the live digital menu locked to{' '}
            <span className="font-mono font-bold text-[#143326]">{table.tableNumber}</span>.
          </p>
          <p className="text-[11px] font-mono text-[#7E8E85] break-all">{targetUrl}</p>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="qr-public-origin-input"
              className="text-[11px] font-medium text-[#9AB0A6] inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-[#D4A34F]" />
              Public Domain for QR Scan
            </label>
            <div className="flex items-center gap-2">
              {normalizedOrigin !== DEFAULT_PUBLIC_APP_ORIGIN && (
                <button
                  type="button"
                  onClick={() => setQrOriginInput(DEFAULT_PUBLIC_APP_ORIGIN)}
                  className="text-[11px] text-[#D4A34F] hover:underline font-medium"
                >
                  Use live site
                </button>
              )}
              {qrOriginInput.trim() !== defaultResolvedOrigin && (
                <button
                  type="button"
                  onClick={() => setQrOriginInput(defaultResolvedOrigin)}
                  className="text-[11px] text-[#D4A34F] hover:underline inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          </div>
          <input
            id="qr-public-origin-input"
            type="url"
            value={qrOriginInput}
            onChange={(e) => setQrOriginInput(e.target.value)}
            placeholder={DEFAULT_PUBLIC_APP_ORIGIN}
            className="w-full rounded-xl bg-[#0D1B16] border border-[#223C31] px-3 py-2 text-xs font-mono text-[#EEF2EF] placeholder:text-[#5F776C] focus:outline-none focus:border-[#D4A34F]"
          />
          {(isPreviewProtected || isLocalOrPreview) && (
            <div
              role="alert"
              className="rounded-xl bg-[#D4A34F]/15 border border-[#D4A34F]/40 px-3 py-2 text-[11px] text-[#F5D692] flex items-start gap-2 leading-relaxed"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#D4A34F] mt-0.5" />
              <span>
                {isPreviewProtected
                  ? 'This looks like a private Vercel Preview URL, which redirects guests to Vercel Login.'
                  : 'Local or dev preview URLs will not open from customer phones.'}{' '}
                Switch to{' '}
                <button
                  type="button"
                  onClick={() => setQrOriginInput(DEFAULT_PUBLIC_APP_ORIGIN)}
                  className="font-mono font-semibold underline text-[#F8E2AD]"
                >
                  {DEFAULT_PUBLIC_APP_ORIGIN}
                </button>
                .
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 mt-4">
          <button
            type="button"
            onClick={handleDownload}
            className="py-2.5 px-3 rounded-xl bg-[#1B332A] hover:bg-[#234236] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" /> PNG
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="py-2.5 px-3 rounded-xl bg-[#1B332A] hover:bg-[#234236] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onTestScan(table.tableNumber);
            }}
            className="py-2.5 px-3 rounded-xl bg-[#D4A34F] hover:bg-[#C3923E] text-[#0D1B16] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-4 h-4" /> Open Menu
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
