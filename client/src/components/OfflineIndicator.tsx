import { useEffect, useState } from 'react';
import { getSyncManager } from '../lib/syncManager';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    const syncManager = getSyncManager();

    const unsubscribe = syncManager.onOnlineStatusChange((online) => {
      setIsOnline(online);
      
      if (online) {
        setShowBanner(true);
        setTimeout(() => setShowBanner(false), 3000);
      } else {
        setShowBanner(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleManualSync = async () => {
    if (!isOnline) return;
    
    setIsSyncing(true);
    try {
      const syncManager = getSyncManager();
      await syncManager.syncAll();
    } finally {
      setIsSyncing(false);
    }
  };

  if (!showBanner && isOnline) {
    return null;
  }

  return (
    <div
      className={`fixed top-0 left-0 right-0 z-50 px-4 py-2 text-sm font-medium text-center transition-all ${
        isOnline
          ? 'bg-green-500 text-white'
          : 'bg-yellow-500 text-gray-900'
      }`}
    >
      <div className="flex items-center justify-center gap-2">
        {isOnline ? (
          <>
            <Wifi className="w-4 h-4" />
            <span>Back online - syncing data...</span>
          </>
        ) : (
          <>
            <WifiOff className="w-4 h-4" />
            <span>You're offline - changes will sync when reconnected</span>
          </>
        )}
        
        {isOnline && (
          <button
            onClick={handleManualSync}
            disabled={isSyncing}
            className="ml-4 px-3 py-1 bg-white/20 hover:bg-white/30 rounded-md flex items-center gap-1 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Syncing...' : 'Sync Now'}
          </button>
        )}
      </div>
    </div>
  );
}
