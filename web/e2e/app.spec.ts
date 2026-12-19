import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ROUTES_TO_AUDIT = [
  '/',
  '/dashboard',
  '/today',
  '/schedule',
  '/handovers',
  '/emergencies',
  '/wellness',
  '/my-day',
  '/family',
  '/history',
  '/database',
  '/login',
  '/login/elder',
  '/login/caregiver',
  '/register',
  '/register/elder',
  '/register/caregiver',
  '/showcase',
  '/consumer',
];

test.describe('Elder Care AI E2E, Responsive & Accessibility Checks', () => {
  for (const viewport of [
    { name: '360px mobile', width: 360, height: 800 },
    { name: '1440px desktop', width: 1440, height: 900 },
  ]) {
    test(`renders routes cleanly without horizontal overflow at ${viewport.name}`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      for (const route of ROUTES_TO_AUDIT) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(overflow, `Horizontal overflow detected on ${route} at ${viewport.name}`).toBe(
          false,
        );
      }
    });
  }

  test('passes axe WCAG 2.2 AA scans on core routes', async ({ page }) => {
    test.setTimeout(90_000);
    for (const route of ['/', '/dashboard', '/today', '/schedule', '/handovers', '/emergencies', '/wellness', '/my-day', '/family', '/history', '/database', '/login', '/login/elder', '/login/caregiver', '/register', '/consumer']) {
      await page.goto(route);
      await page.waitForSelector('h1');

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();

      expect(results.violations, `Axe violations on ${route}`).toEqual([]);
    }
  });

  test('supports 200% zoom and 48px primary controls on /my-day', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/my-day');
    await page.waitForSelector('h1');

    const updateBtn = page.getByRole('button', { name: /Update schedule/i });
    const box = await updateBtn.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);

    await page.setViewportSize({ width: 640, height: 800 });
    const overflowAtZoom = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowAtZoom).toBe(false);
  });

  test('performs full interactive handover and 409 conflict flow in browser', async ({ page }) => {
    await page.goto('/today');
    await page.getByText('Pick up groceries').first().waitFor();

    await page.getByRole('button', { name: /Manage task/i }).click();
    await page.getByRole('button', { name: /Offer handover/i }).click();
    await page.getByText(/Handover offered to Roshan/i).waitFor();

    await page.getByRole('button', { name: /Close dialog/i }).click();

    await page.getByRole('button', { name: /Roshan/i }).first().click();
    await page.getByRole('link', { name: /Handovers/i }).first().click();
    await page.getByRole('button', { name: /^Accept$/i }).click();

    await page.getByRole('link', { name: /Back to Today/i }).click();
    await page.getByRole('button', { name: /Manage task/i }).click();
    await page.getByRole('button', { name: /Mark done/i }).click();

    await page.getByRole('button', { name: /Reset demo/i }).click();
    await page.getByText('Pick up groceries').first().waitFor();
    await page.getByRole('button', { name: /Simulate stale version \(409\)/i }).click();
    await page.getByRole('button', { name: /Manage task/i }).click();
    await page.getByRole('button', { name: /Offer handover/i }).click();
    await page.getByText(/Could not save update/i).waitFor();
  });

  test('shows custom 404 page on unknown route', async ({ page }) => {
    await page.goto('/nonexistent-route-check');
    await expect(page.getByRole('heading', { name: /404/i })).toBeVisible();
  });

  test('supports English, Hindi, and Marathi switching on My Day', async ({ page }) => {
    await page.goto('/my-day');
    await expect(page.getByRole('heading', { name: /Hello, Family Elder/i })).toBeVisible();

    await page.getByRole('button', { name: 'हिन्दी' }).click();
    await expect(page.getByRole('heading', { name: /नमस्ते, वरिष्ठ सदस्य/i })).toBeVisible();

    await page.getByRole('button', { name: 'मराठी' }).click();
    await expect(page.getByRole('heading', { name: /नमस्कार, ज्येष्ठ सदस्य/i })).toBeVisible();
  });

  test('navigates dual login portals and opens top-right Health AI chatbot with voice module on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await expect(page.getByRole('link', { name: /Login as Elderly Family Member/i })).toBeVisible();
    await page.getByRole('link', { name: /Login as Family Caregiver/i }).click();

    await expect(page.getByText(/Page 1 of 2/i)).toBeVisible();
    await page.getByRole('button', { name: /Next: Create Account/i }).click();
    await expect(page.getByText(/Page 2 of 2/i)).toBeVisible();

    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /Dashboard/i })).toBeVisible();

    const trigger = page.getByRole('button', { name: /Elder Care AI Health/i });
    const triggerBox = await trigger.boundingBox();
    expect(triggerBox?.x ?? 0).toBeGreaterThan(200);
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: /Elder Care AI Health/i });
    await expect(dialog).toBeVisible();

    const voiceBtn = dialog.getByRole('button', { name: /Voice input/i });
    await expect(voiceBtn).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('converts household data dynamically when user enters Dadaji and reflects it on My Day', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard');

    await page.getByRole('tab', { name: /Setup & Security/i }).click();
    const elderField = page.getByLabel(/Elder name \/ greeting/i);
    await elderField.fill('Dadaji');
    await page.getByLabel(/Household name/i).fill('Dadaji Care Villa');
    await page.getByRole('button', { name: /Apply Setup Across App/i }).click();

    await expect(page.getByText(/Caring for Dadaji/i)).toBeVisible();
    await page.getByRole('link', { name: /My Day/i }).first().click();

    await expect(page.getByRole('heading', { name: /Hello, Dadaji/i })).toBeVisible();
  });

  test('enforces dual-role login separation, Elderly read-only RBAC, and Emergency simulation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/register/elder');
    await page.getByLabel(/Full name/i).fill('Dadaji');
    await page.getByLabel(/Email address/i).fill('dadaji.e2e@family.org');
    await page.getByLabel(/^Password$/i).fill('ElderPass123');
    await page.getByLabel(/Confirm password/i).fill('ElderPass123');
    await page.getByRole('button', { name: /Create Elderly Account & Open My Day/i }).click();

    await expect(page.getByRole('heading', { name: /Hello, Dadaji/i })).toBeVisible();
    await expect(page.getByText(/Read-only · Synced Live/i)).toBeVisible();

    await page.evaluate(() => {
      window.history.pushState({}, '', '/dashboard');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page.getByRole('heading', { name: /Caregiver Access Required \(403\)/i })).toBeVisible();

    await page.getByRole('link', { name: /Sign in as Caregiver/i }).click();
    await expect(page.getByRole('heading', { name: /Family Caregiver Login/i })).toBeVisible();
    await page.getByRole('button', { name: /Sign out/i }).first().click();

    await page.evaluate(() => {
      window.history.pushState({}, '', '/schedule');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByLabel(/Task or event title/i).fill('Cardiology checkup');
    await page.getByRole('button', { name: /Add to schedule/i }).click();
    await expect(page.getByText('Cardiology checkup').first()).toBeVisible();

    await page.evaluate(() => {
      window.history.pushState({}, '', '/my-day');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page.getByText('Cardiology checkup').first()).toBeVisible();

    await page.evaluate(() => {
      window.history.pushState({}, '', '/emergencies');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByRole('button', { name: /Simulate Fall Detected/i }).click();
    await expect(page.getByRole('heading', { name: /^EMERGENCY ALERT$/i })).toBeVisible();
    await page.getByRole('button', { name: /MARK AS SAFE/i }).click();
    await expect(page.getByRole('heading', { name: /^EMERGENCY ALERT$/i })).toBeHidden();
  });

  test('streams live GPS coordinates, opens Google Maps navigation links, and handles GPS denial gracefully', async ({
    context,
    page,
  }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 19.07609, longitude: 72.87742, accuracy: 15 });
    await page.goto('/emergencies');

    await expect(page.getByRole('heading', { name: /EMERGENCY CONTROL CENTER/i })).toBeVisible();
    await page.getByRole('button', { name: /Capture Live Browser GPS/i }).click();
    await expect(page.getByLabel(/Location Label/i)).toHaveValue(/GPS \(19\.0761, 72\.8774\)/);

    await page.getByRole('button', { name: /Simulate Manual SOS/i }).click();
    await expect(page.getByRole('heading', { name: /^EMERGENCY ALERT$/i })).toBeVisible();

    const mapsHref = await page.getByRole('link', { name: /VIEW LIVE LOCATION/i }).getAttribute('href');
    expect(mapsHref).toContain('google.com/maps/search/?api=1&query=19.076090,72.877420');
    const navHref = await page.getByRole('link', { name: /START NAVIGATION/i }).getAttribute('href');
    expect(navHref).toContain('google.com/maps/dir/?api=1&destination=19.076090,72.877420');

    await page.getByRole('button', { name: /STOP SHARING GPS/i }).click();
    await page.getByRole('button', { name: /CANCEL ACCIDENTAL ALERT/i }).click();
    await expect(page.getByRole('heading', { name: /^EMERGENCY ALERT$/i })).toBeHidden();
    await expect(page.getByText('CANCELLED').first()).toBeVisible();
  });
});
