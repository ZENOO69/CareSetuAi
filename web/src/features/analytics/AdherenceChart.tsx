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

const SAMPLE_WEEKLY_DATA = [
  { day: 'Mon', completed: 5, handedOver: 1 },
  { day: 'Tue', completed: 6, handedOver: 0 },
  { day: 'Wed', completed: 4, handedOver: 2 },
  { day: 'Thu', completed: 6, handedOver: 1 },
  { day: 'Fri', completed: 5, handedOver: 1 },
  { day: 'Sat', completed: 7, handedOver: 0 },
  { day: 'Sun', completed: 3, handedOver: 1 },
];

export function AdherenceChart() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Weekly Care Coordination Snapshot</CardTitle>
        <CardDescription>
          Sample Recharts visualization for completed routines and verified handovers.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div role="img" className="h-64 w-full" aria-label="Weekly care coordination chart">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={SAMPLE_WEEKLY_DATA} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis dataKey="day" stroke="var(--text-secondary)" fontSize={12} />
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
                name="Completed tasks"
                fill="var(--brand-primary)"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="handedOver"
                name="Handovers"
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
