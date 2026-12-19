import { RefreshCw, WifiOff, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { DEFAULT_HOUSEHOLD_TZ, formatTimeInZone } from '@/utils/date';

interface LastUpdatedBarProps {
  dataUpdatedAt: number;
  isFetching: boolean;
  onRefresh: () => void;
  timeZone?: string;
}

export function LastUpdatedBar({
  dataUpdatedAt,
  isFetching,
  onRefresh,
  timeZone = DEFAULT_HOUSEHOLD_TZ,
}: LastUpdatedBarProps) {
  const isOnline = useOnlineStatus();
  const formattedTime =
    dataUpdatedAt > 0
      ? formatTimeInZone(new Date(dataUpdatedAt).toISOString(), timeZone)
      : 'Not synced yet';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
          {isOnline ? (
            <>
              <Wifi className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
              <span>Connected</span>
            </>
          ) : (
            <>
              <WifiOff className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
              <span className="text-[var(--status-danger)]">Offline — showing last loaded view</span>
            </>
          )}
        </span>
        <span aria-hidden="true" className="text-[var(--border-strong)]">
          •
        </span>
        <span className="text-[var(--text-secondary)]">
          Last updated: <strong className="font-semibold text-[var(--text-primary)]">{formattedTime}</strong>
        </span>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={onRefresh}
        isLoading={isFetching}
        loadingLabel="Refreshing"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        <span>Refresh</span>
      </Button>
    </div>
  );
}
