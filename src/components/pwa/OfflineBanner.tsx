'use client';

import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const sync = () => setIsOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className="sticky top-0 z-50 w-full bg-[#a9661d] text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2"
    >
      <WifiOff size={14} />
      <span>
        You are offline. Customer records are not saved locally — reconnect to
        submit registrations.
      </span>
    </div>
  );
}
