import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import { Download, Printer, ExternalLink, X } from 'lucide-react';
import type { RestaurantTable } from '../types';
import { useApp } from '../context/AppContext';

export function QrModal({
  table,
  onClose,
  onTestScan,
}: {
  table: RestaurantTable | null;
  onClose: () => void;
  onTestScan: (tableNumber: string) => void;
}) {
  const { restaurant } = useApp();
  const [dataUrl, setDataUrl] = useState<string>('');

  const targetUrl = table ? `${window.location.origin}/?table=${table.tableNumber}` : '';

  useEffect(() => {
    if (!table) return;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1B16]/75 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="bg-[#13251E] text-[#EEF2EF] border border-[#223C31] rounded-2xl max-w-md w-full p-6 shadow-2xl"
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

        <div className="grid grid-cols-3 gap-2.5 mt-5">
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
