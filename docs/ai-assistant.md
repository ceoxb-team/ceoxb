# Gemini AI assistants

CEO XB has two optional AI tools:

- **Monthly update:** drafts revised Win, Focus, and Ask notes. Members review the draft before applying it; the existing Save button stores the update.
- **Coffee chats:** for accepted chats, creates a 15-minute agenda and three conversation starters using an optional personal goal. Drafts are not saved or shared with the other member.

## Setup and deployment

1. Choose the intended Supabase project. A Git branch does not isolate its backend; deploying to a shared project affects its users.
2. Set `GEMINI_API_KEY` in **Edge Functions → Secrets**. Optionally set `GEMINI_MODEL`; the default is `gemini-2.5-flash-lite`. Check the Google project's current quota and billing settings.
3. Check migration history and apply `supabase/migrations/20261117000000_ai_usage.sql` if it has not already been applied.
4. Deploy `supabase/functions/ai-assistant` with JWT verification enabled. For example, after installing and authenticating the Supabase CLI:

   ```sh
   supabase functions deploy ai-assistant --project-ref YOUR_PROJECT_REF
   ```

   The Supabase dashboard editor can also deploy updates. Keep its code in sync with Git, and preserve both the monthly update and coffee chat prompts.

## Data and limits

Members must consent before sending data to Gemini. Monthly requests send the three notes; coffee requests send both members' profile roles and interests and the requester's optional goal. Names and messages are not intentionally sent, but free text can contain identifying information. Use fictional data for testing and review Google's terms and data practices.

Only approved members can use the function. Coffee requests must be accepted and belong to the caller. Each member has 10 AI attempts per UTC day and a 15-second cooldown across both tools; provider failures after a reservation count toward the limit. Provider quotas and charges are separate.

## Testing

Run automated tests with Node.js 22 or later:

```sh
node --test tests/ai-assistant.test.mjs
```

The tests mock Supabase and Gemini. For a real test, use fictional notes and two approved test accounts: check monthly draft preview, cancel, apply and save; accept a coffee chat and generate an agenda from each account; check access and error handling. Confirm the intended project and deployment before testing.
