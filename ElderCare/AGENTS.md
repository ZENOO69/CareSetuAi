# Home elder care workspace

Build for one older adult and their invited family caregivers per household in the first demo. The primary questions on every task are what, when, who is responsible, and what changed.

## Scope and stack

- Inspect the existing workspace first. Follow the current request and work on one stage at a time. If asked for planning only, return the plan without editing or installing anything.
- Use web/ for a React single-page app with Vite, strict TypeScript and React Router. Use npm for a new project or preserve the existing package manager. Use compatible stable releases and commit the lockfile.
- Use Tailwind CSS with the Vite plugin, shadcn/ui components as needed and Lucide icons with text labels. Use React Hook Form and Zod when a form warrants them. Prefer built-in Intl.DateTimeFormat with the household time zone.
- Use openapi-typescript to generate web/src/api/schema.d.ts. Use openapi-fetch for requests and TanStack Query for remote data. Keep temporary UI choices in React. Avoid duplicating the task list in a separate state store.
- Keep backend/ for Python FastAPI, Pydantic, SQLAlchemy, Alembic and PostgreSQL. Keep android/ for Kotlin, Jetpack Compose, ViewModel, StateFlow and Retrofit. Start each only when that stage is requested.
- The two clients share HTTPS endpoints, identities, status meanings and the OpenAPI contract. Each client has its own UI. All care records go through FastAPI.

## Demo and data

- Use contract/openapi.draft.json for the initial demo. It covers Today, requesting a handover, responding and completing a task. Use examples/today.json and examples/handover.json as synthetic fixtures. The decline case branches from the pending request.
- Intercept development requests using Mock Service Worker (MSW) in the browser. Keep the mock state in memory within one tab. A clearly marked demo switch can act as Asha, Ravi or Meera. Keep mock identities, fixtures and bypasses out of real deployments. Tests may use a fixed demo clock.
- When the backend exists, use its exported OpenAPI as the authority. Regenerate TypeScript types and test the Retrofit response models against the same examples. Never hand-edit generated types.
- Only the current owner can offer a task to another eligible caregiver. Keep the original owner until the recipient accepts. Rejection leaves the owner unchanged. A completed task cannot transfer.
- Compare expected_version with the stored task version on every change. Apply the owner, pending request, version and history in one transaction. Only the named recipient can accept or decline. Reject stale changes with 409, refetch and explain what changed.
- Show a saving state until the server confirms. Avoid blind retries on writes. After a timeout, reconcile with the server. On success refresh affected views. For the first real integration, refetch active schedules on focus, reconnect and every 30 seconds while visible. Show the last update time and allow manual refresh.

## Access and usability

- Firebase Authentication handles identity. The backend verifies the ID token and checks active household membership, role and object access on every read and write. Derive the actor from the verified token. Reject cross-household references. Support revoking access.
- Keep secrets server-side. Do not log tokens or care notes. Use generic notifications such as “Your care plan has an update.” Load details only after authorization. Scope queries by user, household and day. Clear cached data on account change or logout. Do not persist sensitive schedules to browser storage for the first release.
- The older adult sees Now, Next, the responsible person and the day’s schedule. Expose only the actions allowed by the server. Use 18–20 px equivalent scalable body text in that view, 48 px primary controls, keyboard support, visible focus and text labels for status. Aim for WCAG 2.2 AA, including normal text contrast of at least 4.5 to 1. Check 200% zoom.
- When implementing, test narrow and wide screens, keyboard operation, slow loading, empty lists, errors, offline status and conflicts. Use Vitest and Testing Library for logic and Playwright with axe for browser checks. Report changed files, commands actually run, results and remaining gaps.
