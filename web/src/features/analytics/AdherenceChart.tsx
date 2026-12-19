import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  DEFAULT_HOUSEHOLD_ID,
  useSosAlerts,
  useTodayPlan,
  useWellnessEntries,
} from '@/features/tasks/useTodayPlan';

export function AdherenceChart() {
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: wellness } = useWellnessEntries(DEFAULT_HOUSEHOLD_ID);
  const { data: sos } = useSosAlerts(DEFAULT_HOUSEHOLD_ID);

  const chartData = React.useMemo(() => {
    const items = plan?.items ?? [];
    const byKind = (kind: 'routine' | 'household' | 'appointment') => {
      const subset = items.filter((item) => item.kind === kind);
      return {
        completed: subset.filter((item) => item.status === 'done').length,
        open: subset.filter((item) => item.status === 'open').length,
      };
    };

    return [
      { category: 'Routine', ...byKind('routine') },
      { category: 'Household', ...byKind('household') },
      { category: 'Clinic', ...byKind('appointment') },
      { category: 'Wellness', completed: wellness?.length ?? 0, open: 0 },
      { category: 'SOS', completed: 0, open: sos?.length ?? 0 },
    ];
  }, [plan, wellness, sos]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Live Care Coordination Breakdown</CardTitle>
        <CardDescription>
          Live counts from {plan?.household_name ?? 'your household'} for {plan?.elder_name ?? 'your elder'}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div role="img" className="h-60 w-full min-w-[240px]" aria-label="Live care coordination breakdown chart">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis dataKey="category" stroke="var(--text-secondary)" fontSize={12} />
              <YAxis stroke="var(--text-secondary)" fontSize={12} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  borderRadius: '0.75rem',
                  color: 'var(--text-primary)',
                }}
              />
              <Bar
                dataKey="completed"
                name="Completed / Logged"
                fill="var(--brand-primary)"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="open"
                name="Open / Pending"
                fill="var(--accent-warm)"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
