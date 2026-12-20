import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const LIVE_API_URL = (process.env.LIVE_API_URL ?? '').trim().replace(/\/+$/, '');
const ALLOW_LOCAL_LIVE = process.env.ALLOW_LOCAL_LIVE === 'true';
const ARTIFACTS_DIR = path.resolve(import.meta.dirname, '../../verification_artifacts');

function ensureArtifactsDir() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
}

test.describe('Elder Care AI — Live Render API & Production E2E Verification', () => {
  test.beforeAll(() => {
    ensureArtifactsDir();
    expect(LIVE_API_URL, 'LIVE_API_URL must be provided for live tests').toMatch(
      ALLOW_LOCAL_LIVE ? /^https?:\/\// : /^https:\/\//,
    );
  });

  test('verifies live Render health, CORS headers, and multilingual NVIDIA NIM chat', async ({
    request,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    const startRoot = Date.now();
    const rootRes = await request.get(`${LIVE_API_URL}/`);
    expect(rootRes.status()).toBe(200);
    const rootBody = await rootRes.json();
    expect(rootBody.status).toBe('online');
    console.log(`[API] GET / -> ${rootRes.status()} (${Date.now() - startRoot}ms)`);

    const healthRes = await request.get(`${LIVE_API_URL}/health`);
    expect(healthRes.status()).toBe(200);
    expect((await healthRes.json()).status).toBe('healthy');

    const chatInfoRes = await request.get(`${LIVE_API_URL}/api/chat`);
    expect(chatInfoRes.status()).toBe(200);
    expect((await chatInfoRes.json()).status).toBe('online');

    if (baseURL && /^https?:\/\//.test(baseURL)) {
      const preflight = await request.fetch(`${LIVE_API_URL}/api/chat`, {
        method: 'OPTIONS',
        headers: {
          Origin: baseURL,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type,Authorization',
        },
      });
      expect([200, 204]).toContain(preflight.status());
      const allowedOrigin = preflight.headers()['access-control-allow-origin'];
      expect(allowedOrigin).toBe(baseURL);
    }

    const multilingualCases = [
      { language: 'en', message: 'How can I maintain a healthy daily routine?' },
      { language: 'hi', message: 'स्वस्थ रहने के लिए मुझे क्या करना चाहिए?' },
      { language: 'mr', message: 'निरोगी राहण्यासाठी मी काय करावे?' },
    ] as const;

    for (const tc of multilingualCases) {
      const t0 = Date.now();
      const chatRes = await request.post(`${LIVE_API_URL}/api/chat`, {
        data: { message: tc.message, language: tc.language },
        timeout: 55_000,
      });
      expect(chatRes.status(), `POST /api/chat failed for ${tc.language}`).toBe(200);
      const chatJson = await chatRes.json();
      expect(chatJson.success).toBe(true);
      expect(chatJson.provider).toBe('nvidia');
      expect(typeof chatJson.reply).toBe('string');
      expect(chatJson.reply.trim().length).toBeGreaterThan(15);
      console.log(
        `[API] POST /api/chat (${tc.language}) -> ${chatRes.status()} model=${chatJson.model_used} (${Date.now() - t0}ms)`,
      );
    }

    const invalidChat = await request.post(`${LIVE_API_URL}/api/chat`, { data: { message: '' } });
    expect(invalidChat.status()).toBe(422);

    const unauthSos = await request.post(`${LIVE_API_URL}/api/emergency/create`, {
      data: { reason: 'Unauthorized test' },
    });
    expect(unauthSos.status()).toBe(401);

    if (!ALLOW_LOCAL_LIVE) {
      const demoBlocked = await request.get(`${LIVE_API_URL}/api/v1/households/home-1/today`, {
        headers: { 'X-Demo-Actor': 'mem-1' },
      });
      expect(demoBlocked.status()).toBe(401);
    }
  });

  test('verifies isolated registration, PostgreSQL persistence, RBAC & cross-household blocking', async ({
    request,
  }) => {
    const stamp = Date.now();
    const password = `LiveVerify#${stamp}`;

    const cgRes = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'E2E Caregiver Live',
        email: `e2e.caregiver.${stamp}@example.com`,
        password,
        role: 'caregiver',
        organization_name: `Live Test Villa ${stamp}`,
        ...(ALLOW_LOCAL_LIVE ? { household_id: `home-iso-${stamp}` } : {}),
        elder_name: 'Live Elder Dadaji',
        preferred_language: 'en',
      },
    });
    expect(cgRes.status()).toBe(201);
    const cgData = await cgRes.json();
    const hhId: string = cgData.account.household_id;
    const cgToken: string = cgData.access_token;
    const cgMemberId: string = cgData.account.member_id;
    expect(hhId).toMatch(/^home-/);

    const elRes = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'Live Elder Dadaji',
        email: `e2e.elder.${stamp}@example.com`,
        password,
        role: 'older_adult',
        organization_name: `Live Test Villa ${stamp}`,
        household_id: hhId,
        preferred_language: 'en',
      },
    });
    expect(elRes.status()).toBe(201);
    const elData = await elRes.json();
    const elToken: string = elData.access_token;
    expect(elData.account.household_id).toBe(hhId);

    const dueAt = new Date(Date.now() + 3_600_000).toISOString();
    const taskRes = await request.post(`${LIVE_API_URL}/api/v1/households/${hhId}/tasks`, {
      headers: { Authorization: `Bearer ${cgToken}` },
      data: {
        title: `Live Sync Walk ${stamp}`,
        kind: 'routine',
        due_at: dueAt,
        owner_id: cgMemberId,
      },
    });
    expect(taskRes.status()).toBe(201);

    const elderToday = await request.get(`${LIVE_API_URL}/api/v1/households/${hhId}/today`, {
      headers: { Authorization: `Bearer ${elToken}` },
    });
    expect(elderToday.status()).toBe(200);
    const elderItems = (await elderToday.json()).items as Array<{ title: string }>;
    expect(elderItems.some((item) => item.title === `Live Sync Walk ${stamp}`)).toBe(true);

    const elderBlockedTask = await request.post(`${LIVE_API_URL}/api/v1/households/${hhId}/tasks`, {
      headers: { Authorization: `Bearer ${elToken}` },
      data: {
        title: 'Elder Cannot Mutate Schedule',
        kind: 'routine',
        due_at: dueAt,
        owner_id: cgMemberId,
      },
    });
    expect(elderBlockedTask.status()).toBe(403);

    const strangerRes = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'Unrelated User',
        email: `e2e.stranger.${stamp}@example.com`,
        password,
        role: 'caregiver',
        organization_name: `Other Villa ${stamp}`,
        ...(ALLOW_LOCAL_LIVE ? { household_id: `home-other-${stamp}` } : {}),
        preferred_language: 'en',
      },
    });
    expect(strangerRes.status()).toBe(201);
    const strangerToken: string = (await strangerRes.json()).access_token;

    const crossRead = await request.get(`${LIVE_API_URL}/api/v1/households/${hhId}/today`, {
      headers: { Authorization: `Bearer ${strangerToken}` },
    });
    expect(crossRead.status()).toBe(403);

    const crossEmergencies = await request.get(
      `${LIVE_API_URL}/api/v1/households/${hhId}/emergencies`,
      { headers: { Authorization: `Bearer ${strangerToken}` } },
    );
    expect(crossEmergencies.status()).toBe(403);
  });

  test('live two-account browser inspection, responsive UI, chatbot & simulated GPS SOS workflow', async ({
    browser,
    request,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    const stamp = Date.now();
    const password = `LiveE2E#${stamp}`;
    const cgEmail = `live.cg.${stamp}@example.com`;
    const elEmail = `live.el.${stamp}@example.com`;

    const cgReg = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'Prajwalit Care Live',
        email: cgEmail,
        password,
        role: 'caregiver',
        organization_name: `Prajwalit Live Home ${stamp}`,
        ...(ALLOW_LOCAL_LIVE ? { household_id: `home-live-${stamp}` } : {}),
        elder_name: 'Dadaji Live',
        preferred_language: 'en',
      },
    });
    expect(cgReg.status()).toBe(201);
    const cgAuth = await cgReg.json();
    const hhId: string = cgAuth.account.household_id;

    const elReg = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'Dadaji Live',
        email: elEmail,
        password,
        role: 'older_adult',
        organization_name: `Prajwalit Live Home ${stamp}`,
        household_id: hhId,
        preferred_language: 'en',
      },
    });
    expect(elReg.status()).toBe(201);
    const elAuth = await elReg.json();

    const caregiverContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const elderContext = await browser.newContext({
      viewport: { width: 1280, height: 840 },
      permissions: ['geolocation'],
      geolocation: { latitude: 19.07609, longitude: 72.877426, accuracy: 12 },
    });

    const pageErrors: string[] = [];
    const failedApiCalls: string[] = [];

    const caregiverPage = await caregiverContext.newPage();
    caregiverPage.on('pageerror', (err) => pageErrors.push(`Caregiver pageerror: ${err.message}`));
    caregiverPage.on('response', (res) => {
      if (res.status() >= 500) {
        failedApiCalls.push(`Caregiver HTTP ${res.status()} ${res.url()}`);
      }
    });

    const elderPage = await elderContext.newPage();
    elderPage.on('pageerror', (err) => pageErrors.push(`Elder pageerror: ${err.message}`));
    elderPage.on('response', (res) => {
      if (res.status() >= 500) {
        failedApiCalls.push(`Elder HTTP ${res.status()} ${res.url()}`);
      }
    });

    await caregiverPage.goto('/login/caregiver');
    await caregiverPage.fill('#auth-login-email-caregiver', cgEmail);
    await caregiverPage.fill('#auth-login-password-caregiver', password);
    await caregiverPage.getByRole('button', { name: /Sign In & Open Caregiver Dashboard/i }).click();
    await caregiverPage.waitForURL('**/dashboard', { timeout: 30_000 });
    await caregiverPage.waitForSelector('h1');

    await caregiverPage.screenshot({
      path: path.join(ARTIFACTS_DIR, 'live-dashboard-desktop.png'),
      fullPage: false,
    });

    await caregiverPage.getByRole('button', { name: /Elder Care AI Health|Health AI/i }).click();
    const chatDialog = caregiverPage.locator('section[role="dialog"]');
    await chatDialog.waitFor();

    const uiChatPrompts = [
      { langButton: 'English', text: 'How can an elderly person maintain a healthy daily routine?' },
      { langButton: 'हिन्दी', text: 'मुझे अपनी सेहत का ध्यान कैसे रखना चाहिए?' },
      { langButton: 'मराठी', text: 'मला निरोगी राहण्यासाठी काय करावे?' },
    ] as const;

    for (const item of uiChatPrompts) {
      await caregiverPage.getByRole('button', { name: item.langButton, exact: true }).click();
      await chatDialog.locator('form input, form textarea').first().fill(item.text);
      const chatRespPromise = caregiverPage.waitForResponse(
        (res) => res.url().includes('/api/chat') && res.request().method() === 'POST',
        { timeout: 55_000 },
      );
      await chatDialog.locator('form button[type="submit"]').click();
      const chatResp = await chatRespPromise;
      expect(chatResp.status()).toBe(200);
      const chatPayload = (await chatResp.json()) as {
        success?: boolean;
        provider?: string;
        reply?: string;
      };
      expect(chatPayload.success).toBe(true);
      expect(chatPayload.provider).toBe('nvidia');
      expect((chatPayload.reply ?? '').trim().length).toBeGreaterThan(15);
      await expect(chatDialog.getByText(/NVIDIA AI Live/i).first()).toBeVisible({ timeout: 10_000 });
    }
    await caregiverPage.getByRole('button', { name: 'English', exact: true }).click();
    await expect(chatDialog).not.toContainText(/Network error contacting/i);
    await caregiverPage.screenshot({
      path: path.join(ARTIFACTS_DIR, 'live-chatbot-desktop.png'),
    });
    await caregiverPage.keyboard.press('Escape');

    for (const route of ['/today', '/schedule', '/handovers', '/emergencies', '/wellness', '/family', '/history']) {
      await caregiverPage.goto(route);
      await caregiverPage.waitForSelector('h1');
      const overflow = await caregiverPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `Desktop overflow on ${route}`).toBe(false);
    }

    for (const vp of [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
      { width: 768, height: 1024 },
      { width: 1366, height: 768 },
      { width: 1920, height: 1080 },
      { width: 640, height: 400 },
    ]) {
      await caregiverPage.setViewportSize(vp);
      await caregiverPage.goto('/emergencies');
      await caregiverPage.waitForSelector('h1');
      const vpOverflow = await caregiverPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(vpOverflow, `Overflow at ${vp.width}x${vp.height} on /emergencies`).toBe(false);
      if (vp.width === 390) {
        await caregiverPage.screenshot({
          path: path.join(ARTIFACTS_DIR, 'live-emergencies-mobile.png'),
        });
      }
    }
    await caregiverPage.setViewportSize({ width: 1440, height: 900 });

    const syncTaskTitle = `Sync Evening Walk ${stamp}`;
    await caregiverPage.goto('/schedule');
    await caregiverPage.fill('#sched-title', syncTaskTitle);
    await caregiverPage.getByRole('button', { name: /Add to schedule/i }).click();
    await expect(caregiverPage.getByText(syncTaskTitle).first()).toBeVisible({ timeout: 20_000 });

    await elderPage.goto('/login/elder');
    await elderPage.fill('#auth-login-email-older_adult', elEmail);
    await elderPage.fill('#auth-login-password-older_adult', password);
    await elderPage.getByRole('button', { name: /Sign In & Open My Day/i }).click();
    await elderPage.waitForURL('**/my-day', { timeout: 30_000 });
    await elderPage.waitForSelector('h1');
    await expect(elderPage.getByText(syncTaskTitle).first()).toBeVisible({ timeout: 20_000 });

    const simRes = await elderPage.evaluate(
      async ({ apiUrl, fallbackToken }) => {
        const stored = window.sessionStorage.getItem('eldercare_session_token') || fallbackToken;
        const res = await fetch(`${apiUrl}/api/emergency/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${stored}`,
          },
          body: JSON.stringify({
            emergency_type: 'fall_detected',
            severity: 'critical',
            reason: 'Playwright simulated fall detection test',
            is_simulation: true,
            location_consent: true,
            location_status: 'FETCHING',
          }),
        });
        return { status: res.status, body: await res.json() };
      },
      { apiUrl: LIVE_API_URL, fallbackToken: elAuth.access_token },
    );
    expect([200, 201]).toContain(simRes.status);
    const simId: string = simRes.body.id;

    await elderPage.reload();
    await expect(
      elderPage.getByRole('heading', { name: /EMERGENCY ALERT/i }).first(),
    ).toBeVisible({ timeout: 25_000 });
    await expect
      .poll(
        async () => {
          const curRes = await request.get(`${LIVE_API_URL}/api/emergency/${simId}`, {
            headers: { Authorization: `Bearer ${cgAuth.access_token}` },
          });
          if (!curRes.ok()) return null;
          return ((await curRes.json()) as { latitude?: number | null }).latitude ?? null;
        },
        { timeout: 15_000, intervals: [1000] },
      )
      .toBeCloseTo(19.07609, 3);

    await elderPage.waitForTimeout(5500);
    await elderContext.setGeolocation({ latitude: 19.0825, longitude: 72.8855, accuracy: 10 });
    await expect
      .poll(
        async () => {
          const curRes = await request.get(`${LIVE_API_URL}/api/emergency/${simId}`, {
            headers: { Authorization: `Bearer ${cgAuth.access_token}` },
          });
          if (!curRes.ok()) return null;
          const cur = (await curRes.json()) as { latitude?: number | null };
          return cur.latitude ?? null;
        },
        { timeout: 20_000, intervals: [1000, 1500, 2000] },
      )
      .toBeCloseTo(19.0825, 3);

    await caregiverPage.goto('/emergencies');
    await expect(
      caregiverPage.getByRole('heading', { name: /EMERGENCY ALERT/i }).first(),
    ).toBeVisible({ timeout: 25_000 });
    await caregiverPage.screenshot({
      path: path.join(ARTIFACTS_DIR, 'live-emergency-overlay.png'),
    });

    await caregiverPage.getByRole('button', { name: /ACKNOWLEDGE ALERT/i }).first().click();
    await expect(caregiverPage.getByText(/ACKNOWLEDGED/i).first()).toBeVisible({ timeout: 15_000 });

    await caregiverPage.getByRole('button', { name: /I AM RESPONDING/i }).first().click();
    await expect(caregiverPage.getByText(/ON THE WAY/i).first()).toBeVisible({ timeout: 15_000 });

    await caregiverPage.getByRole('button', { name: /MARK AS SAFE/i }).first().click();
    await expect(caregiverPage.getByRole('heading', { name: /EMERGENCY ALERT/i })).toHaveCount(0, {
      timeout: 20_000,
    });
    await caregiverPage.screenshot({
      path: path.join(ARTIFACTS_DIR, 'live-emergency-control-center.png'),
    });

    await caregiverPage.goto('/login/caregiver');
    await caregiverPage.getByRole('button', { name: /Sign out/i }).first().click();
    await caregiverPage.fill('#auth-login-email-caregiver', cgEmail);
    await caregiverPage.fill('#auth-login-password-caregiver', password);
    await caregiverPage.getByRole('button', { name: /Sign In & Open Caregiver Dashboard/i }).click();
    await caregiverPage.waitForURL('**/dashboard', { timeout: 30_000 });

    const historyRes = await request.get(`${LIVE_API_URL}/api/emergency/history`, {
      headers: { Authorization: `Bearer ${cgAuth.access_token}` },
    });
    expect(historyRes.status()).toBe(200);
    const resolvedItem = (await historyRes.json()).find((item: { id: string }) => item.id === simId);
    expect(resolvedItem?.status).toBe('RESOLVED');
    expect(resolvedItem?.location_sharing_active).toBe(false);
    expect(resolvedItem?.latitude).toBeCloseTo(19.0825, 3);

    const deniedGeoContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: [],
    });
    const deniedPage = await deniedGeoContext.newPage();
    await deniedPage.goto(baseURL ? `${baseURL}/login/elder` : '/login/elder');
    await deniedPage.fill('#auth-login-email-older_adult', elEmail);
    await deniedPage.fill('#auth-login-password-older_adult', password);
    await deniedPage.getByRole('button', { name: /Sign In & Open My Day/i }).click();
    await deniedPage.waitForURL('**/my-day', { timeout: 30_000 });

    const deniedSosRes = await deniedPage.evaluate(
      async ({ apiUrl, fallbackToken }) => {
        const stored = window.sessionStorage.getItem('eldercare_session_token') || fallbackToken;
        const res = await fetch(`${apiUrl}/api/emergency/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${stored}`,
          },
          body: JSON.stringify({
            emergency_type: 'manual_sos',
            severity: 'critical',
            reason: 'Playwright simulated SOS with GPS permission denied',
            is_simulation: true,
            location_consent: false,
            location_status: 'PERMISSION_DENIED',
          }),
        });
        return { status: res.status, body: await res.json() };
      },
      { apiUrl: LIVE_API_URL, fallbackToken: elAuth.access_token },
    );
    expect([200, 201]).toContain(deniedSosRes.status);
    expect(deniedSosRes.body.location_status).toBe('PERMISSION_DENIED');

    await caregiverPage.reload();
    await expect(caregiverPage.getByText(/Playwright simulated SOS with GPS permission denied/i).first()).toBeVisible({
      timeout: 20_000,
    });
    await caregiverPage.getByRole('button', { name: /MARK AS SAFE/i }).first().click();

    await caregiverContext.setOffline(true);
    await caregiverPage.goto('/today').catch(() => undefined);
    await caregiverContext.setOffline(false);
    await caregiverPage.goto('/dashboard');
    await expect(caregiverPage.getByRole('heading').first()).toBeVisible({ timeout: 25_000 });

    await deniedGeoContext.close();
    await elderContext.close();
    await caregiverContext.close();

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(failedApiCalls, `5xx API failures: ${failedApiCalls.join(' | ')}`).toEqual([]);
  });

  test('verifies Caretaker <-> Consumer two-browser real-time task CRUD, tomorrow reschedule, reconnect & isolation', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
    const stamp = Date.now();
    const password = `SyncLive#${stamp}`;
    const cgEmail = `sync.cg.${stamp}@example.com`;
    const elEmail = `sync.el.${stamp}@example.com`;
    const strangerEmail = `sync.stranger.${stamp}@example.com`;

    const cgReg = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'Prajwalit Sync Caregiver',
        email: cgEmail,
        password,
        role: 'caregiver',
        organization_name: `Sync Live Villa ${stamp}`,
        ...(ALLOW_LOCAL_LIVE ? { household_id: `home-sync-${stamp}` } : {}),
        elder_name: 'Dadaji Sync Consumer',
        preferred_language: 'en',
      },
    });
    expect(cgReg.status()).toBe(201);
    const cgAuth = await cgReg.json();
    const hhId: string = cgAuth.account.household_id;

    const elReg = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'Dadaji Sync Consumer',
        email: elEmail,
        password,
        role: 'older_adult',
        organization_name: `Sync Live Villa ${stamp}`,
        household_id: hhId,
        preferred_language: 'en',
      },
    });
    expect(elReg.status()).toBe(201);
    const elAuth = await elReg.json();
    const elMemberId: string = elAuth.account.member_id;

    const strangerReg = await request.post(`${LIVE_API_URL}/api/v1/auth/register`, {
      data: {
        full_name: 'Unrelated Elder',
        email: strangerEmail,
        password,
        role: 'older_adult',
        organization_name: `Isolated Villa ${stamp}`,
        ...(ALLOW_LOCAL_LIVE ? { household_id: `home-iso-other-${stamp}` } : {}),
        preferred_language: 'en',
      },
    });
    expect(strangerReg.status()).toBe(201);
    const strangerAuth = await strangerReg.json();
    const strangerToken: string = strangerAuth.access_token;

    const istDateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const istTimeFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const now = new Date();
    const todayIst = istDateFmt.format(now);
    const tomorrowIst = istDateFmt.format(new Date(Date.parse(`${todayIst}T12:00:00Z`) + 86_400_000));
    const [hhStr, mmStr] = istTimeFmt.format(now).split(':');
    const nowMins = Number(hhStr) * 60 + Number(mmStr);
    const createMins = Math.min(23 * 60 + 48, nowMins + 10);
    const updateMins = Math.min(23 * 60 + 58, createMins + 10);
    const fmtMins = (total: number) =>
      `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    const createTimeIst = fmtMins(createMins);
    const updateTimeIst = fmtMins(updateMins);

    const caregiverContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const elderContext = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const pageErrors: string[] = [];
    const failedApiCalls: string[] = [];

    const caregiverPage = await caregiverContext.newPage();
    caregiverPage.on('pageerror', (err) => pageErrors.push(`Caregiver pageerror: ${err.message}`));
    caregiverPage.on('response', (res) => {
      if (res.status() >= 500) {
        failedApiCalls.push(`Caregiver HTTP ${res.status()} ${res.url()}`);
      }
    });

    const elderPage = await elderContext.newPage();
    elderPage.on('pageerror', (err) => pageErrors.push(`Elder pageerror: ${err.message}`));
    elderPage.on('response', (res) => {
      if (res.status() >= 500) {
        failedApiCalls.push(`Elder HTTP ${res.status()} ${res.url()}`);
      }
    });

    const loginCaregiver = async () => {
      await caregiverPage.goto('/login/caregiver');
      await caregiverPage.fill('#auth-login-email-caregiver', cgEmail);
      await caregiverPage.fill('#auth-login-password-caregiver', password);
      await caregiverPage.locator('form button[type="submit"]').click();
      await caregiverPage.waitForURL('**/dashboard', { timeout: 30_000 });
    };

    const loginElder = async () => {
      await elderPage.goto('/login/elder');
      await elderPage.fill('#auth-login-email-older_adult', elEmail);
      await elderPage.fill('#auth-login-password-older_adult', password);
      await elderPage.locator('form button[type="submit"]').click();
      await elderPage.waitForURL('**/my-day', { timeout: 30_000 });
      await expect(elderPage.getByLabel('Consumer task statistics')).toBeVisible({ timeout: 20_000 });
    };

    await Promise.all([loginCaregiver(), loginElder()]);

    const elderStats = elderPage.getByLabel('Consumer task statistics');
    await expect(elderStats).toContainText(/Pending Today\s*0/, { timeout: 15_000 });

    await caregiverPage.goto('/schedule');
    await expect(caregiverPage.locator('#sched-title')).toBeVisible({ timeout: 20_000 });

    await caregiverPage.fill('#sched-title', 'Morning Walk');
    await caregiverPage.fill('#sched-description', 'Complete morning walk');
    await caregiverPage.fill('#sched-date', todayIst);
    await caregiverPage.fill('#sched-time', createTimeIst);
    await caregiverPage.selectOption('#sched-kind', 'routine');
    await caregiverPage.selectOption('#sched-priority', 'high');
    await caregiverPage.selectOption('#sched-owner', elMemberId);
    await caregiverPage.selectOption('#sched-consumer', elMemberId);

    const createPostPromise = caregiverPage.waitForResponse(
      (res) => res.url().includes(`/api/v1/households/${hhId}/tasks`) && res.request().method() === 'POST',
      { timeout: 30_000 },
    );
    await caregiverPage.getByRole('button', { name: /Add to schedule/i }).click();
    const createPostRes = await createPostPromise;
    expect(createPostRes.status()).toBe(201);
    const tCreateCommitted = Date.now();

    await expect(elderPage.getByText('Morning Walk').first()).toBeVisible({ timeout: 15_000 });
    await expect(elderPage.getByText('Complete morning walk').first()).toBeVisible({ timeout: 15_000 });
    await expect(elderStats).toContainText(/Pending Today\s*1/, { timeout: 10_000 });
    await expect(elderStats).toContainText(/Total Tasks\s*1/, { timeout: 10_000 });
    const syncCreateMs = Date.now() - tCreateCommitted;
    console.log(`[SYNC] TEST 1 CREATE_MS=${syncCreateMs}`);

    await caregiverPage.goto('/dashboard');
    await expect(caregiverPage.getByText('Morning Walk').first()).toBeVisible({ timeout: 15_000 });
    await caregiverPage.screenshot({
      path: path.join(ARTIFACTS_DIR, 'sync-caretaker-dashboard.png'),
      fullPage: false,
    });
    await elderPage.screenshot({
      path: path.join(ARTIFACTS_DIR, 'sync-consumer-dashboard.png'),
      fullPage: false,
    });

    await caregiverPage.goto('/schedule');
    await caregiverPage.locator('button[aria-label="Edit or manage Morning Walk"]').click();
    await caregiverPage.getByRole('button', { name: /Edit \/ Reschedule/i }).click();
    await caregiverPage.fill('#edit-task-title', 'Evening Walk');
    await caregiverPage.fill('#edit-task-time', updateTimeIst);
    await caregiverPage.selectOption('#edit-task-priority', 'urgent');

    const patchPromise = caregiverPage.waitForResponse(
      (res) => res.url().includes(`/api/v1/households/${hhId}/tasks/`) && res.request().method() === 'PATCH',
      { timeout: 30_000 },
    );
    await caregiverPage.getByRole('button', { name: /Save Changes/i }).click();
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBe(200);
    const tUpdateCommitted = Date.now();

    await expect(elderPage.getByText('Evening Walk', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(elderPage.getByText('Morning Walk', { exact: true })).toHaveCount(0, { timeout: 15_000 });
    const syncUpdateMs = Date.now() - tUpdateCommitted;
    console.log(`[SYNC] TEST 2 UPDATE_MS=${syncUpdateMs}`);

    const dialogAfterEdit = caregiverPage.getByRole('dialog');
    if (await dialogAfterEdit.isVisible()) {
      await caregiverPage.keyboard.press('Escape');
    }

    const completePromise = elderPage.waitForResponse(
      (res) => res.url().includes('/complete') && res.request().method() === 'POST',
      { timeout: 30_000 },
    );
    await elderPage.getByRole('button', { name: /Mark Completed/i }).first().click();
    const completeRes = await completePromise;
    expect(completeRes.status()).toBe(200);
    const tCompleteCommitted = Date.now();

    await expect(elderStats).toContainText(/Completed\s*1/, { timeout: 15_000 });
    await expect(elderStats).toContainText(/Pending Today\s*0/, { timeout: 15_000 });
    const cgEveningRow = caregiverPage.locator('li', { hasText: 'Evening Walk' }).first();
    await expect(cgEveningRow).toBeVisible({ timeout: 15_000 });
    await expect(cgEveningRow).toContainText(/Done/i, { timeout: 15_000 });
    const syncCompleteMs = Date.now() - tCompleteCommitted;
    console.log(`[SYNC] TEST 3 COMPLETE_MS=${syncCompleteMs}`);

    await caregiverPage.fill('#sched-title', 'Physio Stretch');
    await caregiverPage.fill('#sched-description', 'Gentle evening knee stretch');
    await caregiverPage.fill('#sched-date', todayIst);
    await caregiverPage.fill('#sched-time', updateTimeIst);
    await caregiverPage.selectOption('#sched-kind', 'routine');
    await caregiverPage.selectOption('#sched-priority', 'medium');
    await caregiverPage.selectOption('#sched-owner', elMemberId);
    await caregiverPage.selectOption('#sched-consumer', elMemberId);
    const physioPostPromise = caregiverPage.waitForResponse(
      (res) => res.url().includes(`/api/v1/households/${hhId}/tasks`) && res.request().method() === 'POST',
      { timeout: 30_000 },
    );
    await caregiverPage.getByRole('button', { name: /Add to schedule/i }).click();
    expect((await physioPostPromise).status()).toBe(201);
    await expect(elderPage.getByText('Physio Stretch').first()).toBeVisible({ timeout: 15_000 });
    await expect(elderStats).toContainText(/Pending Today\s*1/, { timeout: 15_000 });

    await caregiverPage.locator('button[aria-label="Edit or manage Physio Stretch"]').click();
    await caregiverPage.getByRole('button', { name: /Edit \/ Reschedule/i }).click();
    await caregiverPage.fill('#edit-task-date', tomorrowIst);
    const reschedPromise = caregiverPage.waitForResponse(
      (res) => res.url().includes(`/api/v1/households/${hhId}/tasks/`) && res.request().method() === 'PATCH',
      { timeout: 30_000 },
    );
    await caregiverPage.getByRole('button', { name: /Save Changes/i }).click();
    expect((await reschedPromise).status()).toBe(200);
    const tReschedCommitted = Date.now();

    await expect(elderStats).toContainText(/Pending Today\s*0/, { timeout: 15_000 });
    await expect(elderStats).toContainText(/Upcoming \/ Tomorrow\s*1/, { timeout: 15_000 });
    await expect(elderPage.getByText(/Tomorrow & Upcoming Schedule/i)).toBeVisible({ timeout: 15_000 });
    await expect(elderPage.getByText('Physio Stretch').first()).toBeVisible({ timeout: 15_000 });
    const syncReschedMs = Date.now() - tReschedCommitted;
    console.log(`[SYNC] TEST 4 RESCHEDULE_MS=${syncReschedMs}`);

    await elderPage.screenshot({
      path: path.join(ARTIFACTS_DIR, 'sync-tomorrow-reschedule.png'),
      fullPage: false,
    });

    if (await dialogAfterEdit.isVisible()) {
      await caregiverPage.keyboard.press('Escape');
    }

    const delPromise = caregiverPage.waitForResponse(
      (res) => res.url().includes(`/api/v1/households/${hhId}/tasks/`) && res.request().method() === 'DELETE',
      { timeout: 30_000 },
    );
    await caregiverPage.locator('button[aria-label="Delete Physio Stretch"]').click();
    expect((await delPromise).status()).toBe(200);
    const tDeleteCommitted = Date.now();

    await expect(elderPage.getByText('Physio Stretch', { exact: true })).toHaveCount(0, { timeout: 15_000 });
    await expect(elderStats).toContainText(/Upcoming \/ Tomorrow\s*0/, { timeout: 15_000 });
    const syncDeleteMs = Date.now() - tDeleteCommitted;
    console.log(`[SYNC] TEST 5 DELETE_MS=${syncDeleteMs}`);

    await caregiverPage.fill('#sched-title', 'Persistent Evening Tea');
    await caregiverPage.fill('#sched-description', 'Herbal tea after rest');
    await caregiverPage.fill('#sched-date', todayIst);
    await caregiverPage.fill('#sched-time', updateTimeIst);
    await caregiverPage.selectOption('#sched-kind', 'routine');
    await caregiverPage.selectOption('#sched-priority', 'low');
    await caregiverPage.selectOption('#sched-owner', elMemberId);
    await caregiverPage.selectOption('#sched-consumer', elMemberId);
    const persistPost = caregiverPage.waitForResponse(
      (res) => res.url().includes(`/api/v1/households/${hhId}/tasks`) && res.request().method() === 'POST',
      { timeout: 30_000 },
    );
    await caregiverPage.getByRole('button', { name: /Add to schedule/i }).click();
    expect((await persistPost).status()).toBe(201);
    await expect(elderPage.getByText('Persistent Evening Tea').first()).toBeVisible({ timeout: 15_000 });

    await Promise.all([caregiverPage.reload(), elderPage.reload()]);
    await expect(caregiverPage.getByText('Persistent Evening Tea').first()).toBeVisible({ timeout: 20_000 });
    await expect(elderPage.getByText('Persistent Evening Tea').first()).toBeVisible({ timeout: 20_000 });

    await caregiverPage.getByRole('button', { name: /Sign out/i }).first().click();
    await elderPage.getByRole('button', { name: /Sign out/i }).first().click();
    await expect(caregiverPage.getByRole('button', { name: /Sign out/i })).toHaveCount(0, { timeout: 10_000 });
    await expect(elderPage.getByRole('button', { name: /Sign out/i })).toHaveCount(0, { timeout: 10_000 });
    await Promise.all([loginCaregiver(), loginElder()]);
    await caregiverPage.goto('/schedule');
    await expect(caregiverPage.getByText('Persistent Evening Tea').first()).toBeVisible({ timeout: 20_000 });
    await expect(elderPage.getByText('Persistent Evening Tea').first()).toBeVisible({ timeout: 20_000 });

    await elderContext.setOffline(true);
    await elderPage.waitForTimeout(1_000);
    await caregiverPage.fill('#sched-title', 'Reconnect Hydration Check');
    await caregiverPage.fill('#sched-description', 'Drink warm water');
    await caregiverPage.fill('#sched-date', todayIst);
    await caregiverPage.fill('#sched-time', updateTimeIst);
    await caregiverPage.selectOption('#sched-kind', 'routine');
    await caregiverPage.selectOption('#sched-priority', 'medium');
    await caregiverPage.selectOption('#sched-owner', elMemberId);
    await caregiverPage.selectOption('#sched-consumer', elMemberId);
    const offlinePost = caregiverPage.waitForResponse(
      (res) => res.url().includes(`/api/v1/households/${hhId}/tasks`) && res.request().method() === 'POST',
      { timeout: 30_000 },
    );
    await caregiverPage.getByRole('button', { name: /Add to schedule/i }).click();
    expect((await offlinePost).status()).toBe(201);
    const tReconnectStart = Date.now();
    await elderContext.setOffline(false);

    await expect(elderPage.getByText('Reconnect Hydration Check').first()).toBeVisible({ timeout: 20_000 });
    const syncReconnectMs = Date.now() - tReconnectStart;
    console.log(`[SYNC] TEST 7 RECONNECT_MS=${syncReconnectMs}`);

    const strangerContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const strangerPage = await strangerContext.newPage();
    strangerPage.on('pageerror', (err) => pageErrors.push(`Stranger pageerror: ${err.message}`));
    await strangerPage.goto('/login/elder');
    await strangerPage.fill('#auth-login-email-older_adult', strangerEmail);
    await strangerPage.fill('#auth-login-password-older_adult', password);
    await strangerPage.locator('form button[type="submit"]').click();
    await strangerPage.waitForURL('**/my-day', { timeout: 30_000 });
    await expect(strangerPage.getByLabel('Consumer task statistics')).toContainText(/Total Tasks\s*0/, {
      timeout: 15_000,
    });
    await expect(strangerPage.getByText('Persistent Evening Tea', { exact: true })).toHaveCount(0);
    await expect(strangerPage.getByText('Reconnect Hydration Check', { exact: true })).toHaveCount(0);

    const crossHouseholdGet = await request.get(`${LIVE_API_URL}/api/v1/households/${hhId}/today`, {
      headers: { Authorization: `Bearer ${strangerToken}` },
    });
    expect(crossHouseholdGet.status()).toBe(403);

    await strangerContext.close();
    await elderContext.close();
    await caregiverContext.close();

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(failedApiCalls, `5xx API failures: ${failedApiCalls.join(' | ')}`).toEqual([]);
  });
});
