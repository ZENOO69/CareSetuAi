import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DEMO_ACTORS, resetDemoDb, simulateExternalVersionBump } from '@/mocks/state';
import { useUIStore } from '@/stores/uiStore';
import type { DemoActorId } from '@/types/domain';
import { cn } from '@/utils/cn';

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
      title: `Viewing as ${DEMO_ACTORS[actorId].name}`,
      description: `Role: ${DEMO_ACTORS[actorId].role.replace('_', ' ')}`,
      variant: 'info',
    });
  };

  const handleReset = async () => {
    resetDemoDb();
    setDemoActorId('mem-1');
    await queryClient.invalidateQueries();
    addToast({
      title: 'Demo schedule reset',
      description: 'Restored initial fixtures (Prajwalit, Roshan, Family Elder · 10 Jan 2027).',
      variant: 'info',
    });
  };

  const handleSimulateConflict = () => {
    const bumped = simulateExternalVersionBump('task-2');
    if (bumped) {
      addToast({
        title: 'Simulated external update on "Pick up groceries"',
        description: `Moved to v${bumped.version} in background. Try a task update to inspect HTTP 409 conflict handling.`,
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
      aria-label="Household viewer switcher"
      className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[var(--text-muted)]">
            {isLiveApi ? 'Live viewer:' : 'Preview viewer:'}
          </span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Demo actor switcher">
            {ACTOR_IDS.map((id) => {
              const actor = DEMO_ACTORS[id];
              const isSelected = demoActorId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void handleSwitchActor(id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'min-h-[30px] cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                    isSelected
                      ? 'bg-[var(--brand-primary)] text-[var(--text-inverse)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {actor.name}
                </button>
              );
            })}
          </div>
        </div>

        {!isLiveApi && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleSimulateConflict}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <Zap className="h-3 w-3" aria-hidden="true" />
              <span>Simulate stale version (409)</span>
            </button>
            <button
              type="button"
              onClick={() => void handleReset()}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset demo</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
