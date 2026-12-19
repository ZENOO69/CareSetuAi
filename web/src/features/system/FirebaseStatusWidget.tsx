import { CheckCircle2, CloudUpload, Database, ExternalLink, RefreshCw, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  DEFAULT_HOUSEHOLD_ID,
  useFirebaseStatus,
  useTaskMutations,
} from '@/features/tasks/useTodayPlan';
import type { ServiceCheck } from '@/types/domain';

function StatusRow({ label, check }: { label: string; check: ServiceCheck }) {
  return (
    <li className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
        <p className="text-xs text-[var(--text-secondary)]">{check.detail}</p>
        {check.action_url && (
          <a
            href={check.action_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] underline"
          >
            <span>Enable in Firebase / Google Cloud Console</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
      <Badge variant={check.connected ? 'success' : 'warning'} className="self-start sm:self-center">
        {check.connected ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Connected</span>
          </>
        ) : (
          <>
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Action Needed</span>
          </>
        )}
      </Badge>
    </li>
  );
}

export function FirebaseStatusWidget() {
  const { data, isLoading, isError, refetch, isFetching } = useFirebaseStatus();
  const { syncFirestore } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Database, Firebase &amp; FCM Live Status</span>
          </CardTitle>
          <CardDescription>
            {data?.project_id ? `Firebase project: ${data.project_id}` : 'Backend connection diagnostics'}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          {data?.firestore_db.connected && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void syncFirestore.mutate()}
              isLoading={syncFirestore.isPending}
              loadingLabel="Syncing..."
            >
              <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sync to Firestore</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refetch()}
            isLoading={isFetching}
            loadingLabel="Checking..."
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Check</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {isLoading && <Skeleton className="h-32 w-full" />}
        {isError && (
          <p className="text-sm text-[var(--status-danger)]">
            Backend API is unreachable. Start FastAPI (`python main.py`) to inspect live database
            and Firebase connectivity.
          </p>
        )}
        {data && (
          <ul className="divide-y divide-[var(--border-subtle)]">
            <StatusRow label="Credentials & Care SQL Database" check={data.sql_database} />
            <StatusRow label="Firebase Admin SDK" check={data.admin_sdk} />
            <StatusRow label="Firebase Cloud Messaging (FCM)" check={data.fcm_messaging} />
            <StatusRow label="Cloud Firestore Database" check={data.firestore_db} />
            <StatusRow label="Firebase Authentication API" check={data.firebase_auth} />
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
