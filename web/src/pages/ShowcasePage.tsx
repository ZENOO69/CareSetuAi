import * as React from 'react';
import { Bell, CheckCircle2, Layers, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { AdherenceChart } from '@/features/analytics/AdherenceChart';
import { useUIStore } from '@/stores/uiStore';

function BrokenWidgetDemo({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Simulated widget error caught by ErrorBoundary.');
  }
  return (
    <p className="text-sm text-[var(--text-secondary)]">
      Widget healthy. Click the button to verify ErrorBoundary recovery.
    </p>
  );
}

export function ShowcasePage() {
  const addToast = useUIStore((s) => s.addToast);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [triggerError, setTriggerError] = React.useState(false);

  return (
    <Container size="wide" className="space-y-8">
      <div className="space-y-2">
        <Badge variant="primary">
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Phase 1 Temporary Component Showcase</span>
        </Badge>
        <h1 className="text-3xl font-bold tracking-tight">Elder Care AI Design System &amp; UI Kit</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Reusable accessible primitives, design tokens, animations, charts, skeletons, modals,
          toasts, and error boundaries.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Buttons &amp; Status Badges</CardTitle>
            <CardDescription>48 px elder controls alongside standard caregiver actions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="warm">Warm Action</Button>
              <Button variant="destructive">Urgent</Button>
              <Button variant="ghost">Ghost</Button>
              <Button isLoading loadingLabel="Saving...">
                Loading
              </Button>
            </div>
            <div>
              <Button size="elder" variant="default">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span>48 px Elder Target Button</span>
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Badge variant="neutral">Routine</Badge>
              <Badge variant="primary">Open</Badge>
              <Badge variant="success">Done</Badge>
              <Badge variant="warning">Pending handover</Badge>
              <Badge variant="danger">Overdue</Badge>
              <Badge variant="info">Synced</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Inputs, Modals &amp; Toast Notifications</CardTitle>
            <CardDescription>Accessible labels, validation states, and live toast announcements.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="demo-input">Caregiver note</Label>
                <Input id="demo-input" placeholder="e.g. Evening tea at 5 PM" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="demo-error-input">Validation error state</Label>
                <Input id="demo-error-input" defaultValue="Invalid" hasError />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setModalOpen(true)}>
                Open Modal Dialog
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  addToast({
                    title: 'Your care plan has an update.',
                    description: 'Generic privacy-conscious notification triggered.',
                    variant: 'success',
                  })
                }
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>Trigger Toast</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Skeleton Loaders &amp; Motion</CardTitle>
            <CardDescription>Smooth progressive placeholders with reduced-motion support.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2.5">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-5/6" />
            </div>
            <motion.div
              whileHover={{ scale: 1.01 }}
              className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--brand-primary-soft)] p-3 text-sm font-medium text-[var(--brand-primary)]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Motion-enabled surface respecting prefers-reduced-motion.</span>
            </motion.div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Error Boundary Demo</CardTitle>
            <CardDescription>Isolates unexpected component failures with safe recovery.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ErrorBoundary fallbackTitle="Demo widget crashed">
              <BrokenWidgetDemo shouldThrow={triggerError} />
            </ErrorBoundary>
            <Button variant="outline" size="sm" onClick={() => setTriggerError((v) => !v)}>
              {triggerError ? 'Reset demo flag' : 'Simulate component error'}
            </Button>
          </CardContent>
        </Card>
      </div>

      <AdherenceChart />

      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title="Accessible Elder Care AI Modal"
        description="Built on Radix Dialog with focus trapping, Escape support, and high-contrast surfaces."
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Use this dialog pattern for task handover offers, confirmations, and SOS checks.
        </p>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => setModalOpen(false)}>Close</Button>
        </div>
      </Modal>
    </Container>
  );
}
