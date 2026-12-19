import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Users, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { DEMO_ACTORS, resetDemoDb, simulateExternalVersionBump } from '@/mocks/state';
import { useUIStore } from '@/stores/uiStore';
import type { DemoActorId } from '@/types/domain';

const ACTOR_IDS: DemoActorId[] = ['mem-1', 'mem-2', 'mem-3'];

export function DemoActorBar() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const demoActorId = useUIStore((s) => s.demoActorId);
  const setDemoActorId = useUIStore((s) => s.setDemoActorId);
  const addToast = useUIStore((s) => s.addToast);

  if (!import.meta.env.DEV) {
    return null;
  }

  const handleSwitchActor = async (actorId: DemoActorId) => {
    setDemoActorId(actorId);
    await queryClient.invalidateQueries();
    if (actorId === 'mem-3') {
      navigate('/my-day');
    }
    addToast({
      title: `Switched demo actor to ${DEMO_ACTORS[actorId].name}`,
      description: `Viewing household home-1 as ${DEMO_ACTORS[actorId].role.replace('_', ' ')}.`,
      variant: 'info',
    });
  };

  const handleReset = async () => {
    resetDemoDb();
    setDemoActorId('mem-1');
    await queryClient.invalidateQueries();
    addToast({
      title: 'Demo schedule reset',
      description: 'Restored initial fixtures (Asha, Ravi, Meera · 10 Jan 2027).',
      variant: 'info',
    });
  };

  const handleSimulateConflict = () => {
    const bumped = simulateExternalVersionBump('task-2');
    if (bumped) {
      addToast({
        title: 'Simulated external update on "Pick up groceries"',
        description: `Server moved to v${bumped.version} without refreshing your screen. Try an action to test HTTP 409 conflict handling.`,
        variant: 'warning',
      });
    } else {
      addToast({
        title: 'Cannot simulate conflict',
        description: 'Reset demo first so "Pick up groceries" is open.',
        variant: 'info',
      });
    }
  };

  const isLiveApi = import.meta.env.VITE_USE_LIVE_API === 'true';

  return (
    <aside
      aria-label="Development demo controls"
      className="border-b border-[var(--border-subtle)] bg-[var(--accent-warm-soft)] text-[var(--text-primary)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <Users className="h-4 w-4 text-[var(--accent-warm)]" aria-hidden="true" />
          <span>{isLiveApi ? 'Dev Actor (Live FastAPI):' : 'Demo Sandbox (MSW):'} Act as</span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Demo actor switcher">
            {ACTOR_IDS.map((id) => {
              const actor = DEMO_ACTORS[id];
              const isSelected = demoActorId === id;
              return (
                <Button
                  key={id}
                  size="sm"
                  variant={isSelected ? 'default' : 'outline'}
                  onClick={() => void handleSwitchActor(id)}
                  aria-pressed={isSelected}
                >
                  {actor.label}
                </Button>
              );
            })}
          </div>
        </div>

        {!isLiveApi && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={handleSimulateConflict}>
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simulate stale version (409)</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void handleReset()}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset demo</span>
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
