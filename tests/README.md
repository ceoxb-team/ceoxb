# CEO XB tests

Automated tests for the CEO XB website and its Supabase backend. The latest results are in [results/REPORT.md](results/REPORT.md) and the screenshots in [results/screenshots/](results/screenshots/).

The first full run ([results/REPORT-before-contrast-fix.md](results/REPORT-before-contrast-fix.md)) found WCAG AA contrast defects. Test NF-03 flagged the sign-in labels, the profile photo picker and the dark-mode calendar weekdays. They were fixed in `onboarding_files/onboarding.css` and `design.css`, and all tests now pass.

| Suite | Folder | What it tests | How |
| --- | --- | --- | --- |
| Unit | `unit/` | Small pieces of logic: photo links, page guard, link checks, error messages, and the three Edge Functions (application, approval, resend invite) | Node's built-in test runner. The code is loaded straight from the site's own files, with fake Supabase and Google services. No network. |
| Database | `db/` | Access rules (RLS), triggers, limits and constraints for every main table | SQL files run inside a transaction that is **rolled back**, acting as different users (visitor, pending, member, facilitator, expert, admin). Nothing is saved. |
| Security | `security/` | Privacy and access through the real public API: sign-up closed, private tables, roles, messages, live updates, profile photos, security headers | supabase-js with temporary accounts |
| System | `system/` | Full use cases in a real browser: apply, approve, set password, sign in, profile, directory, coffee chats, calendar, discussions, cohorts, messages, admin tools | Playwright with Microsoft Edge or Chrome (headless) |
| AI features | `ai-assistant.test.mjs` | Rachit's AI assistant: the Edge Function refuses visitors, non-members, missing consent and bad input before contacting Gemini; it never sends names, contact details or chat messages; errors are safe; drafts are only applied after the member approves | Node's test runner with a stand-in for Gemini (no real AI calls, no cost) |
| Non-functional | `nonfunctional/` | Speed (under 3 seconds on the live site), WCAG AA colour contrast (light and dark mode), phone screens, clear error messages | Playwright + axe-core |

Test IDs (`UT-`, `DB-`, `SEC-`, `ST-`, `NF-`, and `AI-` numbered by the report) carry tags for the requirement (`FR-1`…`FR-16`, `NFR-…`) and screen (`S1`…`S16`) they cover. The report uses these tags to build the coverage tables.

## Setup (once)

1. Install [Node.js](https://nodejs.org) 22.13 or newer, and have Microsoft Edge or Google Chrome installed.
2. Install the test tools:

   ```
   cd tests
   npm install
   ```

3. Copy `.env.example` to `.env` and fill it in (`.env` is git-ignored; never commit it):
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Project Settings → API keys. Used only to create and delete temporary test accounts.
   - `SUPABASE_ACCESS_TOKEN`: a personal access token from supabase.com/dashboard/account/tokens. Needed for the database tests and the captcha switch.
   - `BASE_URL`: the site to test. The default `http://localhost:3000` is started automatically.

## Running

```
npm test                       # everything (about 10 minutes)
npm run test:unit              # one suite: unit, db, security, system, nonfunctional, ai
node run-all.mjs --captcha     # everything, including ST-04 (see below)
```

Each run rewrites `results/REPORT.md`, `results/results.json` and `results/screenshots/`.

## Things to know

- **The tests use the live Supabase project.** Every test account is named `e2e-<run>-<label>@ceoxb.test` (the `.test` domain never receives email) and is deleted at the end, along with its records. Database tests roll back, so they leave nothing behind. If a run is interrupted, the next run's cleanup removes the leftovers.
- **ST-05 approves a test application,** which sends one real invite email to the project inbox (`ceoxb.invites+e2e-…@gmail.com`).
- **ST-04 (`--captcha`)** switches the live application function to Google's public reCAPTCHA *test* secret for a few minutes, so a browser can tick the checkbox automatically. It then restores the real secret and checks that fake tokens are refused again. It needs the real secret in the `RECAPTCHA_SECRET_KEY` environment variable. Without `--captcha`, ST-04 is skipped and the approval tests add the application directly.
- **Performance is measured on https://ceoxb.pages.dev,** the deployed site, not the local server. Set `PRODUCTION_URL` to measure another address.
- **Code coverage** is collected by the browser during the system tests and covers the front-end JavaScript. The Edge Functions are covered by the unit tests.
