import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { SOCKET_URL } from '../socketClient';
import { usePlatformStore } from '../usePlatformStore';

export const ConnectionBanner: React.FC = () => {
  const status = usePlatformStore((s) => s.connectionStatus);
  const startedAt = usePlatformStore((s) => s.connectStartedAt);
  const retryConnect = usePlatformStore((s) => s.retryConnect);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (status === 'connected' || !startedAt) {
      setElapsedSec(0);
      return;
    }
    const tick = () => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [status, startedAt]);

  if (status === 'connected') return null;

  const isColdStart = elapsedSec >= 4;

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,480px)] pointer-events-auto">
      <div className="rounded-2xl border border-[#D4AF37]/60 bg-[#2C241B]/95 backdrop-blur-md shadow-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-[#FFFDF8]">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">
            {status === 'disconnected' ? (
              <WifiOff className="w-5 h-5 text-rose-400" />
            ) : (
              <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-amber-300">
                {status === 'reconnecting'
                  ? 'Menghubungkan ulang ke server...'
                  : 'Menghubungkan ke server...'}
              </p>
              <span className="text-xs font-mono text-emerald-200/80">{elapsedSec}d</span>
            </div>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              {isColdStart
                ? 'Server Render Free Tier mungkin sedang bangun dari mode tidur (~30–60 detik). Koneksi akan pulih otomatis.'
                : `Menghubungi ${SOCKET_URL}...`}
            </p>
          </div>
          <button
            onClick={retryConnect}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-2.5 py-1.5 text-xs font-medium text-emerald-200 transition"
            title="Coba Hubungkan Lagi"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Coba
          </button>
        </div>
      </div>
    </div>
  );
};
