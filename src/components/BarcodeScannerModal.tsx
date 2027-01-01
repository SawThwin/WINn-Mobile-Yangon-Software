import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertCircle, Camera, X } from 'lucide-react';
import { t } from '../lib/i18n';
import type { Language } from '../types/shop';

interface BarcodeScannerModalProps {
  open: boolean;
  lang: Language;
  onDetected: (code: string) => void;
  onClose: () => void;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export function BarcodeScannerModal({
  open,
  lang,
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const reactId = useId();
  const containerId = `winn-barcode-reader-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [status, setStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setStatus('starting');
    setErrorText('');

    let cancelled = false;
    const html5QrCode = new Html5Qrcode(containerId, {
      formatsToSupport: SUPPORTED_FORMATS,
      verbose: false,
    });
    scannerRef.current = html5QrCode;

    const startScanner = async () => {
      try {
        await html5QrCode.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: { width: 260, height: 140 },
            aspectRatio: 1.5,
          },
          (decodedText) => {
            if (cancelled || handledRef.current) return;
            const cleaned = decodedText.trim();
            if (!cleaned) return;
            handledRef.current = true;
            onDetectedRef.current(cleaned);
          },
          () => {
            // Ignore per-frame decode misses
          },
        );
        if (!cancelled) setStatus('active');
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
          setErrorText(
            t(
              lang,
              'ကင်မရာ အသုံးပြုခွင့် ပိတ်ထားပါသည်။ Browser ဆက်တင်တွင် Camera ခွင့်ပြုပြီး ပြန်စမ်းပါ။',
              'Camera access was denied. Please allow camera permission in your browser and try again.',
            ),
          );
        } else {
          setErrorText(
            t(
              lang,
              'ကင်မရာ မတွေ့ရှိပါ သို့မဟုတ် ဖွင့်မရပါ။ USB/Bluetooth Barcode Scanner ဖြင့် တိုက်ရိုက် Scan ဖတ်နိုင်ပါသည်။',
              'Could not start camera. You can still scan directly with a USB/Bluetooth barcode scanner.',
            ),
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        if (instance.isScanning) {
          void instance
            .stop()
            .then(() => {
              instance.clear();
            })
            .catch(() => {
              // Ignore cleanup stop errors
            });
        } else {
          try {
            instance.clear();
          } catch {
            // Ignore clear errors
          }
        }
      }
    };
  }, [open, containerId, lang]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'Barcode Scan ဖတ်ရန်', 'Scan Barcode')}
    >
      <div className="glass-modal w-full max-w-md overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-white/70 bg-white/40 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-orange-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-zinc-900">
              {t(lang, 'Barcode / QR Scan ဖတ်မည်', 'Scan Barcode / QR')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'ပိတ်မည်', 'Close')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/80 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <div className="relative overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-950">
            <div id={containerId} className="min-h-[240px] w-full" />
            {status === 'starting' && (
              <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/75 text-xs font-medium text-zinc-200">
                {t(lang, 'ကင်မရာ ဖွင့်နေပါသည်...', 'Starting camera...')}
              </div>
            )}
          </div>

          {status === 'error' ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">{errorText}</p>
            </div>
          ) : (
            <p className="text-center text-xs text-zinc-600">
              {t(
                lang,
                'SKU Barcode (Code 128) သို့မဟုတ် IMEI Barcode ကို ဘောင်အတွင်း ချိန်လိုက်ပါ။ ဖတ်ပြီးတာနဲ့ ဘောင်ချာထဲ အလိုလျှောက် ထည့်ပေးပါမည်။',
                'Align a SKU (Code 128) or IMEI barcode inside the frame. Matched items are added automatically.',
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
