# CEO XB

CEO XB is a private, invite-only community and accountability platform for CEOs. CEOs apply, an admin approves them, and approved members get:

- profiles and a member directory
- private one-on-one messaging
- coffee chats with other members
- accountability cohorts with a group chat
- monthly updates (win, focus, ask)
- discussions, announcements and learning resources
- an optional AI assistant

**Live demo:** [ceoxb.pages.dev](https://ceoxb.pages.dev)

It was built as a UCI capstone project

> **Logins and account access are not in this repository**, because the repository is public. The project owner shares them privately in the _CEO XB Handoff Guide_, which also covers the demo walkthrough, project status and recommendations.

## Contents

- [How it works](#how-it-works)
- [Run it locally](#run-it-locally)
- [Project structure](#project-structure)
- [Making changes](#making-changes)
- [Rules to follow](#rules-to-follow)
- [Automated tests](#automated-tests)
- [Project status](#project-status)
- [More documentation](#more-documentation)

## How it works

CEO XB is a plain website (HTML, CSS and vanilla JavaScript) with no framework and no build step. It runs on two services:

| Service                                          | What it does                                                                                             |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| [Cloudflare Pages](https://pages.cloudflare.com) | Hosts the site at ceoxb.pages.dev and redeploys automatically on every push to `main`                    |
| [Supabase](https://supabase.com)                 | Database (Postgres), logins, file storage, server functions (Edge Functions) and live updates (Realtime) |

How a request flows:

1. A page loads the Supabase library and connects with the public key in `supabase.js`. That key is meant to be public.
2. Reads and writes go straight to the database. **Row Level Security (RLS)** rules in the database decide what each signed-in person may see or change. That is where the security lives, not in the page.
3. Actions that need more power go through an Edge Function that checks who is asking: submitting an application, approving it, resending an invite, and AI requests.
4. Invite and set-password emails are sent by Supabase Auth through the project Gmail.
5. Messages arrive live through Supabase Realtime, with a 15-second refresh as a backup.

Other key choices:

- **Invite-only.** Public sign-ups are off; accounts are created only when an admin approves an application.
- **Spam protection.** The application form uses a Google reCAPTCHA v2 checkbox, a hidden honeypot field and rate limits.
- **Private photos.** Profile photos are stored privately and shown through links that expire.

## Run it locally

1. Install [Node.js](https://nodejs.org). It is only used to run a small local web server.
2. Clone the repository and start the server:

   ```sh
   git clone https://github.com/ceoxb-team/ceoxb.git
   cd ceoxb
   npx -y serve -l 3000 .
   ```

3. Open http://localhost:3000.

Things to know:

- **Always use http://localhost.** Opening the files directly (`file://`) breaks sign-in.
- **The local site uses the live Supabase project,** so anything you do in the app is real. Use the test admin login from the Handoff Guide, and don't experiment on real members' data.
- **`serve` uses clean URLs**, so `/page.html` redirects to `/page`. That is expected.
- **If a page looks out of date,** hard refresh with Ctrl+Shift+R (Cmd+Shift+R on Mac).
- **To test as a regular member,** apply with an email address you can receive, then approve the application from an admin account.

## Project structure

| Area                    | Files                                                                                                                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home page               | `index.html`, `index.css`, `style.css`                                                                                                                                                               |
| Application and sign-in | `onboarding_files/`: the multi-step form (`create-account.html` → … → `application-review.html`), `signin.html`, `auth.js`, `set-password.html` / `.js`                                              |
| Member pages            | `dashboard.html`, `profile.html`, `connect.html`, `coffee.html`, `calendar.html`, `learn.html`, `discuss.html`, `messages.html`, `cohorts.html`                                                      |
| Admin                   | `admin.html`, `admin.js` (applications), `admin-tools.js` (members, announcements, resources)                                                                                                        |
| Shared code             | `supabase.js` (database client, photo links), `script.js` (login guard, navigation, unread badge), `theme.js` (light and dark mode)                                                                  |
| Feature scripts         | `messages.js`, `announcements.js`, `resources.js`, `cohort.js`, `coffee-ui.js`, `calendar.js`, `discuss.js`, `learn-ui.js`, `achievements.js`, `tutorial.js`, `ai-assistant.js`, `monthly-update.js` |
| Styles                  | `design.css` (main design system and colour variables), `onboarding_files/onboarding.css`                                                                                                            |
| Database                | `supabase/migrations/`: numbered SQL files, applied in order                                                                                                                                         |
| Server functions        | `supabase/functions/`: `submit-application`, `approve-application`, `admin-members`, `ai-assistant`; settings in `supabase/config.toml`                                                              |
| Hosting headers         | `_headers` (Cloudflare Pages security headers)                                                                                                                                                       |
| Tests                   | `tests/` (see [Automated tests](#automated-tests))                                                                                                                                                   |
| Docs                    | `docs/`                                                                                                                                                                                              |

## Making changes

### Website

Edit the files and push to `main`. Cloudflare Pages redeploys within a minute or two.

### Database

1. Add a new file in `supabase/migrations/` with a date stamp later than the last one, for example `20270115000000_notifications.sql`.
2. Write it so it can be re-run safely, for example with `if not exists` and `drop policy if exists`.
3. Apply it in the Supabase dashboard (SQL Editor) or with the Supabase CLI.

**Apply the migration before pushing website code that depends on it,** or the live site will break.

### Server functions

Deploy with the Supabase CLI:

```sh
npx supabase login
npx supabase functions deploy <function-name> --project-ref tbvscjpaqbyshqoieqvu
npx supabase secrets set NAME=value --project-ref tbvscjpaqbyshqoieqvu
```

`submit-application` must stay public (`verify_jwt = false` in `config.toml`). All the others require a signed-in user.

The functions use these secrets, which are set in Supabase → Edge Functions → Secrets and never in the code:

| Secret                           | Used for                                                    |
| -------------------------------- | ----------------------------------------------------------- |
| `RECAPTCHA_SECRET_KEY`           | Checking the "I'm not a robot" box on applications          |
| `SITE_URL`                       | The site address used in invite links (no slash at the end) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | The AI assistant                                            |

### If the site address changes

Update all of these, or invite links and the captcha will fail:

- Supabase → Authentication → URL Configuration: **Site URL** and **Redirect URLs**
- The `SITE_URL` secret
- The reCAPTCHA site's **Domains** list

## Rules to follow

- **Every new table needs RLS turned on** with policies that use the helper functions `is_member()`, `is_admin()`, `in_cohort()` or `leads_cohort()`. Never use `using (true)`.
- **Database functions that bypass RLS** (`security definer`) must set `search_path = ''` and check the caller's role themselves.
- **Never put a secret key in the website code.** If something needs one, make it an Edge Function.
- **Show user text with `textContent`, never `innerHTML`,** to prevent script injection.
- **Show empty states, never sample or fake data.** Member information must come from real profiles.
- **Experts (guest speakers) must never see messages or check-ins.** Don't add `expert` to member-only rules.
- **Pending or declined applicants must never be visible to members.**
- **Admins can't read members' private messages.** Keep it that way.
- **Match the existing style:** vanilla JavaScript, the colour variables and class names in `design.css`, and WCAG AA contrast (4.5:1 for normal text).

## Automated tests

The `tests/` folder holds **165 automated tests** in six suites, and all of them pass.

| Suite          | Tests | What it checks                                                                       |
| -------------- | ----- | ------------------------------------------------------------------------------------ |
| Unit           | 37    | Small pieces of logic and the application, approval and invite server functions      |
| Database       | 47    | Access rules, limits and triggers, run inside transactions that are rolled back      |
| Security       | 12    | Real API calls as a visitor, non-member, member and admin, including message privacy |
| System         | 28    | Full user journeys in a real browser, from applying to messaging                     |
| Non-functional | 5     | Page load under 3 seconds, WCAG AA contrast, phone screens, clear error messages     |
| AI assistant   | 36    | Consent, access, daily limits and error handling, with Gemini mocked                 |

To run them:

```sh
cd tests
npm install
npm test
```

You need Node.js 22.13 or newer, Microsoft Edge or Google Chrome, and a `tests/.env` file with the Supabase service key (never commit it). The tests create their own temporary accounts and delete them afterwards. [tests/README.md](tests/README.md) has the full setup, and the latest results are in [tests/results/REPORT.md](tests/results/REPORT.md).

For every new feature, add tests for what is allowed and for what must be refused, and run the full suite before pushing.

## Project status

10 of the 12 must-have requirements are built and tested, plus learning resources and an AI assistant.

**Not built yet:**

- Email or push notifications for new messages, coffee chat requests and missing monthly updates
- Subscriptions, a 3-month free trial and discount codes (needs the client's Stripe account)
- A live-updating cohort chat (today it refreshes on page load)
- Monthly update reminders and a completion view for facilitators
- A "Change password" option for signed-in members
- Finishing email-code sign-in (the email has no code yet, so use the password option)
- Block and report in messaging
- Community events, AI check-in summaries and AI coffee-chat matching
- A mobile app (the same Supabase backend can serve it)

**Known issues:**

- Invite emails from the project Gmail often land in spam. A custom domain with a service like Resend fixes this.
- Sign Out can't be clicked while the dashboard's guided tour is running.
- The thank-you page's "Next" button goes to a placeholder page.

The Handoff Guide has the full list, with suggested fixes and the recommended order for the next team.

## More documentation

- [docs/ai-assistant.md](docs/ai-assistant.md): setting up and testing the AI assistant
- [tests/README.md](tests/README.md): running and extending the automated tests
- [tests/SPECIFICATIONS.md](tests/SPECIFICATIONS.md): test cases written for features that aren't built yet
