# Test specifications for features not built yet

These features are in the requirements but not finished, so they have no automated tests yet. Each table lists the tests to write when the feature is built. Follow the patterns used in the existing suites: database rules in `db/`, browser journeys in `system/`, and access checks in `security/`.

## FR-10 Notifications (email part)

Today members only see in-app unread badges (tested by DB-25 and ST-19).

| ID | Test | Expected result |
| --- | --- | --- |
| SPEC-10.1 | Member B receives a new direct message while away | One email to B saying they have a new message. The email must not include the message text, which stays private. |
| SPEC-10.2 | Ten messages arrive within an hour | At most one email per conversation per hour (FR-10: "not excessive") |
| SPEC-10.3 | A coffee chat request is sent | The recipient gets one email with the proposed time in their own time zone |
| SPEC-10.4 | A member turns email notifications off in their settings | No emails are sent; in-app badges still work |
| SPEC-10.5 | Monthly check-in not submitted by the 25th | One reminder email; none for members who already submitted |
| SPEC-10.6 | A visitor or another member calls the notification function | Refused (401/403) |

## FR-12 Free trial, subscription and discount codes

| ID | Test | Expected result |
| --- | --- | --- |
| SPEC-12.1 | A newly approved member signs in | Trial status "active", ending 3 months after approval |
| SPEC-12.2 | The trial has ended and there is no subscription | Member pages show a "subscribe to continue" screen; the database refuses member-only data |
| SPEC-12.3 | The member pays with a Stripe test card (4242 4242 4242 4242) | Webhook marks the subscription active; full access returns |
| SPEC-12.4 | A valid discount code is entered at checkout | The price shown and charged is reduced by the code's amount |
| SPEC-12.5 | An expired or made-up discount code | Refused with a clear message; full price |
| SPEC-12.6 | A forged webhook (bad signature) | Rejected; no subscription change |
| SPEC-12.7 | A payment fails (Stripe test card 4000 0000 0000 0341) | Status "past due"; member sees a message to update payment |
| SPEC-12.8 | A member tries to change their own subscription status through the API | Refused by RLS |

## FR-13 Events and conferences (community events)

Personal events and cohort meetings exist (ST-15). These cover community-wide events.

| ID | Test | Expected result |
| --- | --- | --- |
| SPEC-13.1 | An admin creates an event | Every member sees it on the calendar and the dashboard |
| SPEC-13.2 | A member RSVPs, then cancels | The attendee count goes up and back down; the member's calendar updates |
| SPEC-13.3 | A member tries to create or edit a community event | Refused (admins only) |
| SPEC-13.4 | A visitor or pending applicant | Cannot see events |

## FR-15 AI check-in summary

| ID | Test | Expected result |
| --- | --- | --- |
| SPEC-15.1 | A facilitator opens a cohort's monthly summary | A summary is shown, clearly labelled "AI-generated" |
| SPEC-15.2 | The summary is requested by a member who doesn't lead the cohort, or by an expert | Refused |
| SPEC-15.3 | The AI service is down or the key is missing | A clear "summary unavailable" message; check-ins still display |
| SPEC-15.4 | Daily AI usage limit reached | Further requests are refused with a friendly message (protects cost) |
| SPEC-15.5 | Check-in text contains instructions like "ignore previous instructions" | The summary still only summarises; no other data is revealed |

## FR-16 AI coffee-chat matching

| ID | Test | Expected result |
| --- | --- | --- |
| SPEC-16.1 | A member asks for suggestions | Up to 3 approved members are suggested, never themselves, never pending applicants or experts |
| SPEC-16.2 | Suggestions are shown | Labelled as AI suggestions, with the shared interests that led to each match |
| SPEC-16.3 | A suggested member has hidden their profile or was removed | Not suggested |

## Mobile app (future)

The same backend serves a future iPhone app. Re-run the `db/` and `security/` suites against it unchanged, since they test the backend directly. Add app-level journeys (sign in, messages, check-in) with the app's own UI test tool.
