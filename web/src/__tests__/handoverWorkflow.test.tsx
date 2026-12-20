import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, beforeEach } from 'vitest';
import { AppRoutes } from '@/App';
import { ApiError, fetchToday } from '@/api/client';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { HealthAssistantWidget } from '@/features/ai/HealthAssistantWidget';
import { EmergencyOverlay } from '@/features/safety/EmergencyOverlay';
import { resetDemoDb, simulateExternalVersionBump } from '@/mocks/state';
import { DEMO_DEFAULT_CLOCK, useUIStore } from '@/stores/uiStore';
import { server } from '@/test/setup';

function renderAtRoute(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('Elder Care AI Handover Workflow & Accessibility Views', () => {
  beforeEach(() => {
    window.sessionStorage?.clear();
    resetDemoDb();
    useUIStore.setState({
      demoActorId: 'mem-1',
      demoClockIso: DEMO_DEFAULT_CLOCK,
      language: 'en',
      elderLargeText: false,
      toasts: [],
      sessionToken: null,
      sessionAccount: null,
      consumerMode: false,
      caretakerToken: null,
      emergencies: [],
      localSilencedIds: [],
      soundEnabled: false,
      soundBlockedReason: null,
    });
  });

  it('completes the Prajwalit -> Roshan accept handover and completion flow', async () => {
    const user = userEvent.setup();
    const view1 = renderAtRoute('/today');

    await screen.findAllByText('Pick up groceries');
    expect(screen.getAllByText(/Prajwalit/).length).toBeGreaterThan(0);

    const manageButtons = screen.getAllByRole('button', { name: /Manage task|Open & handover/i });
    await user.click(manageButtons[0]!);

    const offerButton = await screen.findByRole('button', { name: /Offer handover/i });
    await user.click(offerButton);

    await screen.findByText(/Handover offered to Roshan/i);
    expect(screen.getByText(/Prajwalit remains responsible until Roshan accepts/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Close dialog/i }));
    view1.unmount();

    useUIStore.getState().setDemoActorId('mem-2');
    const view2 = renderAtRoute('/handovers');

    const acceptBtn = await screen.findByRole('button', { name: /^Accept$/i });
    await user.click(acceptBtn);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^Accept$/i })).not.toBeInTheDocument();
    });
    view2.unmount();

    renderAtRoute('/today');
    await screen.findAllByText('Pick up groceries');
    const openButtons = screen.getAllByRole('button', { name: /Manage task|Open & handover/i });
    await user.click(openButtons[0]!);

    const doneButton = await screen.findByRole('button', { name: /Mark done/i });
    await user.click(doneButton);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('keeps Prajwalit as owner when Roshan declines a pending handover', async () => {
    const user = userEvent.setup();
    const view1 = renderAtRoute('/today');

    await screen.findAllByText('Pick up groceries');
    const manageButtons = screen.getAllByRole('button', { name: /Manage task|Open & handover/i });
    await user.click(manageButtons[0]!);
    await user.click(await screen.findByRole('button', { name: /Offer handover/i }));
    await screen.findByText(/Handover offered to Roshan/i);
    view1.unmount();

    useUIStore.getState().setDemoActorId('mem-2');
    renderAtRoute('/handovers');

    const declineBtn = await screen.findByRole('button', { name: /^Decline$/i });
    await user.click(declineBtn);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^Decline$/i })).not.toBeInTheDocument();
    });

    const plan = await fetchToday('home-1');
    const groceries = plan.items.find((t) => t.id === 'task-2');
    expect(groceries?.owner.name).toBe('Prajwalit');
    expect(groceries?.version).toBe(3);
    expect(groceries?.pending_handover).toBeNull();
  });

  it('handles HTTP 409 stale version conflict, reloads, and explains what changed', async () => {
    const user = userEvent.setup();
    renderAtRoute('/today');

    await screen.findAllByText('Pick up groceries');
    const manageButtons = screen.getAllByRole('button', { name: /Manage task|Open & handover/i });
    await user.click(manageButtons[0]!);

    simulateExternalVersionBump('task-2');

    await user.click(await screen.findByRole('button', { name: /Offer handover/i }));

    await screen.findByText(/Could not save update/i);
    expect(screen.getByText(/changed to version 2/i)).toBeInTheDocument();
  });

  it('renders older-adult My Day view with Now, Next, and zero caregiver controls', async () => {
    useUIStore.getState().setDemoActorId('mem-3');
    renderAtRoute('/my-day');

    await screen.findByRole('heading', { name: /Now/i });
    expect(screen.getByRole('heading', { name: /Next/i })).toBeInTheDocument();
    expect(screen.getByText(/Helping you: Prajwalit/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Offer handover/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark done/i })).not.toBeInTheDocument();
  });

  it('displays accessible error state with retry when schedule fetch fails', async () => {
    server.use(
      http.get('http://*/api/v1/households/:householdId/today', () =>
        HttpResponse.json({ detail: 'Service offline' }, { status: 503 }),
      ),
    );

    renderAtRoute('/today');

    await screen.findByText(/Unable to load today's schedule/i, {}, { timeout: 3000 });
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('denies cross-household reads with 404 without leaking details', async () => {
    await expect(fetchToday('other-household-99')).rejects.toMatchObject<Partial<ApiError>>({
      status: 404,
      detail: 'Resource unavailable in this household.',
    });
  });

  it('logs wellness diary entries and verifies SHA-256 record book view', async () => {
    const user = userEvent.setup();
    const wellnessView = renderAtRoute('/wellness');
    const noteInput = await screen.findByLabelText(/Observation/i);
    await user.type(noteInput, 'Slept well and walked 15 minutes');
    await user.click(screen.getByRole('button', { name: /Save diary entry/i }));
    await screen.findByText(/Slept well and walked 15 minutes/i);
    wellnessView.unmount();

    renderAtRoute('/history');
    await screen.findByText(/SHA-256 Chain Verified/i);
  });

  it('triggers one-tap SOS and invites a family caregiver', async () => {
    const user = userEvent.setup();
    renderAtRoute('/family');
    await screen.findByText(/Household Members/i, {}, { timeout: 4000 });

    await user.type(screen.getByLabelText(/^Name$/i), 'Prajwalit Care');
    await user.click(screen.getByRole('button', { name: /Invite caregiver/i }));
    await screen.findByText('Prajwalit Care');

    await user.click(screen.getByRole('button', { name: /Send One-Tap SOS/i }));
    await screen.findByText(/One-tap SOS alert from Elder Care AI web/i);
  });

  it('switches My Day seamlessly between English, Hindi, and Marathi', async () => {
    const user = userEvent.setup();
    useUIStore.getState().setDemoActorId('mem-3');
    renderAtRoute('/my-day');

    await screen.findByRole('heading', { name: /Hello, Family Elder/i });

    await user.click(screen.getByRole('button', { name: 'हिन्दी' }));
    await screen.findByRole('heading', { name: /नमस्ते, वरिष्ठ सदस्य/i });
    expect(screen.getByRole('heading', { name: /^अभी$/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'मराठी' }));
    await screen.findByRole('heading', { name: /नमस्कार, ज्येष्ठ सदस्य/i });
    expect(screen.getByRole('heading', { name: /^आता$/ })).toBeInTheDocument();
  });

  it('registers via separated Caregiver portal and saves records in Database Console', async () => {
    const user = userEvent.setup();
    const homeView = renderAtRoute('/');

    await screen.findByRole('link', { name: /Login as Elderly Member/i });
    await user.click(screen.getByRole('link', { name: /Register Caregiver Account/i }));

    await user.type(await screen.findByLabelText(/Full name/i), 'Prajwalit');
    await user.type(screen.getByLabelText(/Email address/i), 'prajwalit@caresetu.org');
    await user.type(screen.getByLabelText(/^Password$/i), 'StrongPass123');
    await user.type(screen.getByLabelText(/Confirm password/i), 'StrongPass123');
    await user.click(screen.getByRole('button', { name: /Create Caregiver Account & Open Dashboard/i }));

    await screen.findAllByText('Pick up groceries', {}, { timeout: 4000 });
    homeView.unmount();

    renderAtRoute('/database');
    await screen.findByText(/Database Intake & Firebase Console/i, {}, { timeout: 4000 });
    await user.type(screen.getByLabelText(/Full name/i), 'Roshan');
    await user.type(screen.getByLabelText(/^Email$/i), 'roshan@clinic.org');
    await user.click(screen.getByRole('button', { name: /Save Information to Database/i }));

    await screen.findByText(/Roshan/i);
  });

  it('supports caregiver login paging into Care Dashboard and top-right Health AI chat + voice fallback', async () => {
    const user = userEvent.setup();
    const authView = renderAtRoute('/login/caregiver');

    await screen.findByText(/Page 1 of 2/i);
    await user.click(screen.getByRole('button', { name: /Next: Create Account/i }));
    await screen.findByText(/Page 2 of 2/i);
    await user.click(screen.getByRole('button', { name: /Back: Sign In/i }));
    await screen.findByText(/Page 1 of 2/i);
    authView.unmount();

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/dashboard']}>
            <HealthAssistantWidget />
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await screen.findByRole('heading', { name: /Dashboard/i });
    await screen.findAllByText('Pick up groceries');

    await user.click(screen.getByRole('button', { name: /Elder Care AI Health/i }));
    await screen.findByRole('dialog', { name: /Elder Care AI Health/i });

    await user.click(screen.getByRole('button', { name: /Voice input/i }));
    await screen.findByText(/Speech-to-Text is not supported/i);

    const input = screen.getByLabelText(/Ask about medicines/i);
    await user.type(input, 'Chest pain right now');
    await user.click(screen.getByRole('button', { name: /Send/i }));

    await screen.findByText(/Urgent Care Escalation/i);
    expect(screen.getByRole('button', { name: /Trigger One-Tap SOS Now/i })).toBeInTheDocument();
  });

  it('personalizes household and greets Hello, Dadaji dynamically across views after user input', async () => {
    const user = userEvent.setup();
    const dashView = renderAtRoute('/dashboard');

    await user.click(await screen.findByRole('tab', { name: /Setup & Security/i }));
    const elderInput = await screen.findByLabelText(/Elder name \/ greeting/i);
    const homeInput = screen.getByLabelText(/Household name/i);

    await user.clear(elderInput);
    await user.type(elderInput, 'Dadaji');
    await user.clear(homeInput);
    await user.type(homeInput, 'Dadaji Care Home');
    await user.click(screen.getByRole('button', { name: /Apply Setup Across App/i }));

    await screen.findByText(/Caring for Dadaji/i);
    expect(screen.getByText(/Dadaji Care Home/i)).toBeInTheDocument();
    dashView.unmount();

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/my-day']}>
            <HealthAssistantWidget />
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await screen.findByRole('heading', { name: /Hello, Dadaji/i });

    await user.click(screen.getByRole('button', { name: 'हिन्दी' }));
    await screen.findByRole('heading', { name: /नमस्ते, Dadaji/i });

    await user.click(screen.getByRole('button', { name: 'मराठी' }));
    await screen.findByRole('heading', { name: /नमस्कार, Dadaji/i });

    await user.click(screen.getByRole('button', { name: 'English' }));
    await user.click(screen.getByRole('button', { name: /Elder Care AI Health/i }));
    await screen.findByRole('button', { name: /What tasks or medicines are open for Dadaji/i });
  });

  it('enforces dual separated login portals, rejects cross-portal sign-in, and blocks Elderly access to Caregiver Dashboard', async () => {
    const user = userEvent.setup();

    const elderRegView = renderAtRoute('/register/elder');
    await screen.findByRole('heading', { name: /Elderly Family Member Login/i });
    await user.type(screen.getByLabelText(/Full name/i), 'Dadaji');
    await user.type(screen.getByLabelText(/Email address/i), 'dadaji@family.org');
    await user.type(screen.getByLabelText(/^Password$/i), 'ElderStrong123');
    await user.type(screen.getByLabelText(/Confirm password/i), 'ElderStrong123');
    await user.click(screen.getByRole('button', { name: /Create Elderly Account & Open My Day/i }));

    await screen.findByRole('heading', { name: /Hello, Dadaji/i });
    expect(screen.getByText(/Read-only · Synced Live/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Personal Reminder/i })).not.toBeInTheDocument();
    elderRegView.unmount();

    const blockedCareRoute = renderAtRoute('/dashboard');
    await screen.findByRole('heading', { name: /Caregiver Access Required \(403\)/i });
    blockedCareRoute.unmount();

    useUIStore.getState().clearSession();
    const wrongCarePortal = renderAtRoute('/login/caregiver');
    await screen.findByRole('heading', { name: /Family Caregiver Login/i });
    await user.type(screen.getByLabelText(/Email address/i), 'dadaji@family.org');
    await user.type(screen.getByLabelText(/^Password$/i), 'ElderStrong123');
    await user.click(screen.getByRole('button', { name: /Sign In & Open Caregiver Dashboard/i }));
    await screen.findByText(/registered as an Elderly Family Member/i);
    wrongCarePortal.unmount();

    const elderLoginView = renderAtRoute('/login/elder');
    await user.type(screen.getByLabelText(/Email address/i), 'dadaji@family.org');
    await user.type(screen.getByLabelText(/^Password$/i), 'ElderStrong123');
    await user.click(screen.getByRole('button', { name: /Sign In & Open My Day/i }));
    await screen.findByRole('heading', { name: /Hello, Dadaji/i });
    elderLoginView.unmount();
  });

  it('simulates fall emergency, silences without resolving, acknowledges, and marks as safe', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/emergencies']}>
            <EmergencyOverlay />
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    const simBtn = await screen.findByRole('button', { name: /Simulate Fall Detected/i });
    await user.click(simBtn);

    await screen.findByRole('heading', { name: /^EMERGENCY ALERT$/i });

    await user.click(screen.getByRole('button', { name: /SILENCE ALARM/i }));
    await screen.findByRole('button', { name: /ALARM SILENCED/i });
    expect(screen.getByRole('heading', { name: /^EMERGENCY ALERT$/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /ACKNOWLEDGE ALERT/i }));
    await screen.findByText(/ACKNOWLEDGED \(Prajwalit\)/i);

    await user.click(screen.getByRole('button', { name: /MARK AS SAFE/i }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /^EMERGENCY ALERT$/i })).not.toBeInTheDocument();
    });
    expect((await screen.findAllByText('RESOLVED')).length).toBeGreaterThan(0);
  });

  it('schedules custom upcoming tasks with real dates separated by Caregiver vs Adult', async () => {
    const user = userEvent.setup();
    renderAtRoute('/schedule');

    await screen.findByRole('heading', { name: /^Schedule$/i });
    await user.type(screen.getByLabelText(/Task or event title/i), 'Physiotherapy session');
    await user.clear(screen.getByLabelText(/Event date/i));
    await user.type(screen.getByLabelText(/Event date/i), '2027-01-15');
    await user.click(screen.getByRole('button', { name: /Add to schedule/i }));

    await screen.findByText('Physiotherapy session');
    expect(screen.getByText(/Upcoming · 2027-01-15/i)).toBeInTheDocument();
  });

  it('handles /api/chat cold-start errors with Retry and streams live GPS + Control Center states', async () => {
    let chatCalls = 0;
    server.use(
      http.post('http://*/api/chat', async () => {
        chatCalls += 1;
        if (chatCalls === 1) {
          return HttpResponse.json({ detail: 'NVIDIA NIM transient cold start' }, { status: 502 });
        }
        return HttpResponse.json(
          {
            success: true,
            reply: 'NVIDIA NIM confirmed daily morning hydration and walk.',
            triage_level: 'routine',
            suggest_sos: false,
            referenced_tasks: ['Pick up groceries'],
            suggested_prompts: ['Share hydration tips'],
            disclaimer: 'General wellness guidance only.',
            provider: 'nvidia',
            model_used: 'qwen/qwen4-35b-a3b',
          },
          { status: 200 },
        );
      }),
    );

    const clearWatchCalls: number[] = [];
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({
            coords: {
              latitude: 19.07609,
              longitude: 72.87742,
              accuracy: 12,
              altitude: null,
              altitudeAccuracy: null,
              heading: 90,
              speed: 0.4,
              toJSON: () => ({}),
            },
            timestamp: Date.now(),
            toJSON: () => ({}),
          }),
        watchPosition: (ok: PositionCallback) => {
          ok({
            coords: {
              latitude: 19.0765,
              longitude: 72.8779,
              accuracy: 10,
              altitude: null,
              altitudeAccuracy: null,
              heading: 95,
              speed: 0.8,
              toJSON: () => ({}),
            },
            timestamp: Date.now() + 2000,
            toJSON: () => ({}),
          });
          return 77;
        },
        clearWatch: (id: number) => {
          clearWatchCalls.push(id);
        },
      },
    });

    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/emergencies']}>
            <HealthAssistantWidget />
            <EmergencyOverlay />
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await screen.findByRole('heading', { name: /EMERGENCY CONTROL CENTER/i });
    await user.click(screen.getByRole('button', { name: /Elder Care AI Health/i }));
    await user.type(screen.getByLabelText(/Ask about medicines/i), 'Routine tips?');
    await user.click(screen.getByRole('button', { name: /^Send$/i }));

    await screen.findByText(/NVIDIA NIM transient cold start/i);
    await user.click(screen.getByRole('button', { name: /^Retry$/i }));
    await screen.findByText(/NVIDIA NIM confirmed daily morning hydration/i);
    await user.click(screen.getByRole('button', { name: /Close/i }));

    await user.click(screen.getByRole('button', { name: /Simulate Manual SOS/i }));
    const alertDialog = await screen.findByRole('alertdialog');
    await user.click(within(alertDialog).getByRole('button', { name: /I AM RESPONDING/i }));
    await screen.findByText(/ON THE WAY \(Prajwalit\)/i);

    await user.click(within(alertDialog).getByRole('button', { name: /STOP SHARING GPS/i }));
    expect(clearWatchCalls).toContain(77);

    await user.click(within(alertDialog).getByRole('button', { name: /CANCEL ACCIDENTAL ALERT/i }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /^EMERGENCY ALERT$/i })).not.toBeInTheDocument();
    });
    expect((await screen.findAllByText('CANCELLED')).length).toBeGreaterThan(0);
  });

  it('syncs Caregiver CRUD, tomorrow rescheduling, and assigned Consumer task completion bidirectionally', async () => {
    const user = userEvent.setup();
    useUIStore.getState().setDemoActorId('mem-1');
    const scheduleView = renderAtRoute('/schedule');

    await user.type(await screen.findByLabelText(/Task or event title/i), 'Morning Walk');
    await user.type(screen.getByLabelText(/Description \/ Care Notes/i), 'Complete morning walk');
    await user.selectOptions(screen.getByLabelText(/Assign to/i), 'mem-3');
    await user.click(screen.getByRole('button', { name: /Add to schedule/i }));

    await screen.findByText('Morning Walk');
    await user.click(screen.getByRole('button', { name: /Edit or manage Morning Walk/i }));
    await user.click(await screen.findByRole('button', { name: /Edit \/ Reschedule/i }));
    const editTitle = await screen.findByLabelText(/^Title$/i);
    await user.clear(editTitle);
    await user.type(editTitle, 'Evening Walk');
    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    await screen.findAllByText('Evening Walk');
    await user.click(screen.getByRole('button', { name: /Close/i }));
    scheduleView.unmount();

    useUIStore.getState().setDemoActorId('mem-3');
    const consumerView = renderAtRoute('/my-day');
    await screen.findAllByText('Evening Walk');

    const completeBtns = await screen.findAllByRole('button', { name: /Mark Completed/i });
    await user.click(completeBtns[0]!);

    await waitFor(async () => {
      const updatedPlan = await fetchToday('home-1');
      const task = updatedPlan.items.find((t) => t.title === 'Evening Walk');
      expect(task?.status).toBe('done');
    });
    consumerView.unmount();

    useUIStore.getState().setDemoActorId('mem-1');
    renderAtRoute('/schedule');
    await screen.findByText('Evening Walk');
    await user.click(screen.getByRole('button', { name: /Delete Evening Walk/i }));
    await waitFor(async () => {
      const afterDelete = await fetchToday('home-1');
      expect(afterDelete.items.some((t) => t.title === 'Evening Walk')).toBe(false);
    });
  });
});
