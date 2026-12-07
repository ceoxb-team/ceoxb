# AI feature handoff

The AI integration adds monthly update drafting and coffee chat preparation. See [AI assistant setup and testing](ai-assistant.md) for deployment, data handling, limits, and tests.

Both features have been exercised with sample data. The monthly prompt was updated in the Supabase dashboard, and the coffee chat prompt was restored after a manual edit. Confirm the deployed function matches the repository before future deployments. Additional access, error, and layout checks are described in the setup guide.

The work is on `backend-ai-incorporation-rachit`. Check the GitHub branch and open a pull request for teammate review before merging into `main`. A Git branch does not isolate the Supabase backend; coordinate which project is used for testing.
