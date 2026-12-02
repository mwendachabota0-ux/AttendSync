import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

interface PendingIndicatorProps {
  isPending?: boolean;
  isError?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showSuccess?: boolean;
}

export function PendingIndicator({ 
  isPending = false, 
  isError = false,
  size = 'sm',
  showSuccess = true
}: PendingIndicatorProps) {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6',
  };

  if (isPending) {
    return (
      <Loader2 
        className={`${sizeClasses[size]} animate-spin text-blue-500`}
        aria-label="Syncing..."
      />
    );
  }

  if (isError) {
    return (
      <AlertCircle 
        className={`${sizeClasses[size]} text-red-500`}
        aria-label="Sync failed"
      />
    );
  }

  if (showSuccess) {
    return (
      <CheckCircle2 
        className={`${sizeClasses[size]} text-green-500`}
        aria-label="Synced"
      />
    );
  }

  return null;
}

interface PendingBadgeProps {
  isPending?: boolean;
  label?: string;
}

export function PendingBadge({ isPending = false, label = 'Syncing...' }: PendingBadgeProps) {
  if (!isPending) return null;

  return (
    <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-blue-100 text-blue-700 rounded-full dark:bg-blue-900 dark:text-blue-300">
      <Loader2 className="w-3 h-3 animate-spin" />
      {label}
    </span>
  );
}

interface SyncStatusProps {
  status: 'synced' | 'syncing' | 'offline' | 'error';
  lastSyncTime?: Date | null;
  compact?: boolean;
}

export function SyncStatus({ status, lastSyncTime, compact = false }: SyncStatusProps) {
  const getStatusConfig = () => {
    switch (status) {
      case 'synced':
        return {
          icon: CheckCircle2,
          color: 'text-green-500',
          bg: 'bg-green-100 dark:bg-green-900',
          text: 'text-green-700 dark:text-green-300',
          label: 'Synced',
        };
      case 'syncing':
        return {
          icon: Loader2,
          color: 'text-blue-500',
          bg: 'bg-blue-100 dark:bg-blue-900',
          text: 'text-blue-700 dark:text-blue-300',
          label: 'Syncing...',
          animate: true,
        };
      case 'offline':
        return {
          icon: AlertCircle,
          color: 'text-yellow-500',
          bg: 'bg-yellow-100 dark:bg-yellow-900',
          text: 'text-yellow-700 dark:text-yellow-300',
          label: 'Offline',
        };
      case 'error':
        return {
          icon: AlertCircle,
          color: 'text-red-500',
          bg: 'bg-red-100 dark:bg-red-900',
          text: 'text-red-700 dark:text-red-300',
          label: 'Sync failed',
        };
    }
  };

  const config = getStatusConfig();
  const Icon = config.icon;

  if (compact) {
    return (
      <Icon 
        className={`w-4 h-4 ${config.color} ${config.animate ? 'animate-spin' : ''}`}
        aria-label={config.label}
      />
    );
  }

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg ${config.bg}`}>
      <Icon className={`w-4 h-4 ${config.color} ${config.animate ? 'animate-spin' : ''}`} />
      <div className="flex flex-col">
        <span className={`text-sm font-medium ${config.text}`}>
          {config.label}
        </span>
        {lastSyncTime && status === 'synced' && (
          <span className="text-xs opacity-70">
            {formatRelativeTime(lastSyncTime)}
          </span>
        )}
      </div>
    </div>
  );
}

function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);

  if (diffSecs < 10) return 'just now';
  if (diffSecs < 60) return `${diffSecs}s ago`;
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString();
}

interface OptimisticOverlayProps {
  isPending: boolean;
  children: React.ReactNode;
}

export function OptimisticOverlay({ isPending, children }: OptimisticOverlayProps) {
  return (
    <div className="relative">
      {children}
      {isPending && (
        <div className="absolute inset-0 bg-white/50 dark:bg-black/50 backdrop-blur-[1px] flex items-center justify-center rounded-lg">
          <div className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 rounded-lg shadow-lg">
            <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
            <span className="text-sm font-medium">Syncing...</span>
          </div>
        </div>
      )}
    </div>
  );
}
