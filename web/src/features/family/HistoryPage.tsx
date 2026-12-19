import { CheckCircle2, Lock, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Skeleton } from '@/components/ui/Skeleton';
import { DEFAULT_HOUSEHOLD_ID, useRecordBook } from '@/features/tasks/useTodayPlan';
import { formatTimeInZone } from '@/utils/date';

export function HistoryPage() {
  const { data, isLoading, isError, error } = useRecordBook(DEFAULT_HOUSEHOLD_ID);

  return (
    <Container size="default" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-primary)]">
            Tamper-Evident Audit Backup
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Encrypted Record Book
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Every handover, completion, wellness note, and SOS event is encrypted and linked in a
            SHA-256 hash chain.
          </p>
        </div>

        {data && (
          <Badge variant={data.chain_valid ? 'success' : 'danger'} className="px-3.5 py-1.5 text-sm">
            {data.chain_valid ? (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>SHA-256 Chain Verified</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <span>Chain Integrity Mismatch</span>
              </>
            )}
          </Badge>
        )}
      </div>

      {isLoading && <Skeleton className="h-48 w-full" />}

      {isError && (
        <Card role="alert" className="border-[var(--status-danger)]">
          <CardContent className="py-6 text-sm text-[var(--status-danger)]">
            {error instanceof Error ? error.message : 'Unable to load record book.'}
          </CardContent>
        </Card>
      )}

      {data && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Household Ledger ({data.entries.length} records)</span>
            </CardTitle>
            <CardDescription>Only authorized caregivers can inspect the record book.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {data.entries.map((entry) => (
              <div key={entry.id} className="space-y-1 px-5 py-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">#{entry.seq}</Badge>
                    <span className="font-semibold text-[var(--text-primary)]">{entry.summary}</span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">
                    {entry.actor_name} · {formatTimeInZone(entry.created_at)}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  hash: {entry.entry_hash.slice(0, 20)}… ← prev: {entry.prev_hash.slice(0, 14)}…
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </Container>
  );
}
