import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, beforeEach } from 'vitest';
import { AppRoutes } from '@/App';
import { ApiError, fetchToday } from '@/api/client';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { HealthAssistantWidget } from '@/features/ai/HealthAssistantWidget';
import { resetDemoDb, simulateExternalVersionBump } from '@/mocks/state';
import { useUIStore } from '@/stores/uiStore';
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
    resetDemoDb();
    useUIStore.setState({
      demoActorId: 'mem-1',
      language: 'en',
      elderLargeText: false,
      toasts: [],
      sessionToken: null,
      sessionAccount: null,
    });
  });

  it('completes the Prajwalit -> Roshan accept handover and completion flow', async () => {
    const user = userEvent.setup();
    const view1 = renderAtRoute('/today');

    await screen.findAllByText('Pick up groceries');
    expect(screen.getAllByText(/Prajwalit/).length).toBeGreaterThan(0);

    // Open "Pick up groceries" task modal (Next up "Manage task" or list button)
    const manageButtons = screen.getAllByRole('button', { name: /Manage task|Open & handover/i });
    await user.click(manageButtons[0]!);

    // Offer handover to Roshan
    const offerButton = await screen.findByRole('button', { name: /Offer handover/i });
    await user.click(offerButton);

    // Prajwalit remains responsible while handover is pending
    await screen.findByText(/Handover offered to Roshan/i);
    expect(screen.getByText(/Prajwalit remains responsible until Roshan accepts/i)).toBeInTheDocument();

    // Close modal and switch to Roshan on /handovers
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

    // Roshan completes the task on /today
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

    // Simulate background update while Prajwalit modal still shows v1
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

  it('registers via initial Auth tabs and saves records in Database Console', async () => {
    const user = userEvent.setup();
    const homeView = renderAtRoute('/');

    const createTab = await screen.findByRole('tab', { name: /Create Account/i });
    await user.click(createTab);

    await user.type(screen.getByLabelText(/Full name/i), 'Prajwalit');
    await user.type(screen.getByLabelText(/Email address/i), 'prajwalit@caresetu.org');
    await user.type(screen.getByLabelText(/^Password$/i), 'StrongPass123');
    await user.type(screen.getByLabelText(/Confirm password/i), 'StrongPass123');
    await user.click(screen.getByRole('button', { name: /Create Account & Store Credentials/i }));

    await screen.findAllByText('Pick up groceries', {}, { timeout: 4000 });
    homeView.unmount();

    renderAtRoute('/database');
    await screen.findByText(/Database Intake & Firebase Console/i, {}, { timeout: 4000 });
    await user.type(screen.getByLabelText(/Full name/i), 'Roshan');
    await user.type(screen.getByLabelText(/^Email$/i), 'roshan@clinic.org');
    await user.click(screen.getByRole('button', { name: /Save Information to Database/i }));

    await screen.findByText(/Roshan/i);
  });

  it('supports login paging into Care Dashboard and top-right Health AI chat + voice fallback', async () => {
    const user = userEvent.setup();
    const authView = renderAtRoute('/login');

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

    // Open top-right Health Assistant chatbot
    await user.click(screen.getByRole('button', { name: /Elder Care AI Health/i }));
    await screen.findByRole('dialog', { name: /Elder Care AI Health/i });

    // Trigger Speech-to-Text voice button (in JSDOM falls back gracefully without crashing)
    await user.click(screen.getByRole('button', { name: /Voice input/i }));
    await screen.findByText(/Speech-to-Text is not supported/i);

    // Send urgent symptom query and verify SOS escalation
    const input = screen.getByLabelText(/Ask about medicines/i);
    await user.type(input, 'Chest pain right now');
    await user.click(screen.getByRole('button', { name: /Send/i }));

    await screen.findByText(/Urgent Care Escalation/i);
    expect(screen.getByRole('button', { name: /Trigger One-Tap SOS Now/i })).toBeInTheDocument();
  });

  it('personalizes household and greets Hello, Dadaji dynamically across views after user input', async () => {
    const user = userEvent.setup();
    const dashView = renderAtRoute('/dashboard');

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
});
