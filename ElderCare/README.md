# Task 1 · Elder care technology map

Start with a 5 PM grocery pickup. Asha asks Ravi to take over. Meera, the older adult, should see one responsible person at every step.

This folder contains planning files, mock data and a proposed API. It has no running app, credentials or external services. Open this folder as a new project in Google Antigravity. For an existing project, merge the workspace rules with your own before use.

![Technology map](ElderCare-Tech-Map.svg)

## First prompt for Antigravity

Paste the following in the agent chat from the folder containing AGENTS.md.

```text
/plan Read AGENTS.md, contract/openapi.draft.json and both JSON files in examples/.
Plan only the React + Vite frontend for the home elder care platform.
Show the caregiver and older-adult journeys, the route and component map,
the file tree, data flow from the API, and acceptance tests for each screen.
Trace Asha's grocery handover to Ravi, including decline and a stale response.
List what the current API covers and which routes need future endpoints.
Use simulated data for the first demo. Do not install packages or edit files.
```

## First build prompt for a later step

```text
Implement only the first browser demo in web/ following AGENTS.md.
Use Today, Handovers and the older adult's My Day view. Put the request
form on the task detail panel. In development only, use MSW with the
provided examples, a reset button and a demo user switch on one device.
Generate types from the draft, then call all four operations through one
typed client. Test both response branches, offline failure and HTTP 409.
Check keyboard access, 200% zoom, and 360 px and 1440 px layouts.
Run type checks, tests and a production build. Report the results.
Leave backend and Android for later. Do not deploy.
```

## Website build order

| Stage | View | What to show |
| --- | --- | --- |
| 1 | Today · /today | The next task, owner, due time and status. Show overdue tasks first. Open a task to request a handover or mark it done. |
| 1 | Handovers · /handovers | Show incoming and outgoing requests for today. Only the recipient sees Accept and Decline. |
| 1 | My Day · /my-day | Show a simple schedule for the older adult. Put Now and Next first. Keep caregiver controls out of this view. |
| 2 | Schedule · /schedule | Add recurring routines, appointments and household tasks. Assign one owner to each occurrence. |
| 2 | Family · /family | Invite a caregiver, show who has access and let an authorized member revoke it. |
| 3 | History · /history | Show who requested, accepted, declined or completed an item and when. |

Use the Today response to derive the first three screens for the demo. The draft has no full calendar, member directory, invitation, history or cross-day inbox endpoints. In the demo, use the two example caregivers as the only handover choices. Add authenticated server endpoints for these features before using real household data.

## How the first handover works

The [sample schedule](examples/today.json) uses a fixed date and the Asia/Kolkata time zone. Use the [scenario](examples/handover.json) for the demo clock, identities, request bodies and expected results. The last entry is an alternative to accepting, not a step after completion.

| Action | Expected result |
| --- | --- |
| Asha opens Today | Pick up groceries at 5 PM, assigned to Asha, version 1. |
| Asha requests a handover | Asha remains responsible. Ravi sees a pending request, version 2. |
| Ravi accepts | Ravi becomes responsible, version 3. Meera sees Ravi after refresh. |
| Ravi finishes the pickup | Done, version 4. The owner and completion time remain visible. |
| Alternative · Ravi declines at version 2 | Asha remains responsible, version 3. No pending request remains. |
| An old screen sends version 2 again | The API returns HTTP 409. Reload the current task and explain who owns it now. |
| Another household accesses the task | The API denies access without revealing private details. |

## Connecting the clients

1. **Browser demo.** From web/ after installing the project dependencies, generate the types with the command below. The file path assumes web/src/api/ exists.
   
   ```sh
   npx openapi-typescript ../contract/openapi.draft.json -o src/api/schema.d.ts
   ```

2. **Backend.** Replace the draft with the exported FastAPI schema when the service exists. Check that the four operation IDs, request bodies, error codes and time zones agree. Add Firebase Auth and per-household access checks before connecting live records. Keep PostgreSQL as the only source of care data.
3. **Android.** Implement the same requests with Retrofit and use Compose for the UI. Test with two signed-in caregivers. Request on the web, accept on Android, refresh the website and verify exactly one owner.
4. **Reminders.** Add a scheduled backend worker for due reminders and use Firebase Cloud Messaging for generic alerts. The apps must still refresh from the API when notifications are denied or delayed.

## Reference guides

- [Antigravity workspace rules](https://antigravity.google/docs/rules/) and [planning](https://antigravity.google/docs/plan/)
- [React with Vite](https://react.dev/learn/build-a-react-app-from-scratch) and [shadcn/ui setup](https://ui.shadcn.com/docs/installation/vite)
- [FastAPI client generation](https://fastapi.tiangolo.com/advanced/generate-clients/), [openapi-fetch](https://openapi-ts.dev/openapi-fetch/) and [TanStack Query refresh behavior](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)
- [Android Compose](https://developer.android.com/compose) and [Retrofit](https://github.com/square/retrofit)
- [Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [object access checks](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/) and [push message privacy](https://firebase.google.com/docs/cloud-messaging/customize-messages/set-message-type)
- [W3C accessibility for older users](https://www.w3.org/WAI/older-users/) and [Playwright accessibility tests](https://playwright.dev/docs/accessibility-testing)
