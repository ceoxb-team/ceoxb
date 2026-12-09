# CEO XB test results

- **Run:** mxfnrexa, 2026-12-09 04:58 UTC
- **Site tested:** http://localhost:3000 (performance measured on https://ceoxb.pages.dev)
- **Backend:** live Supabase project; every test account and record is temporary and deleted afterwards
- **Captcha submission test (ST-04):** run with Google's test keys

## Summary

| Suite | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Unit tests | 37 | 37 | 0 | 0 |
| Database tests | 47 | 47 | 0 | 0 |
| Security tests | 12 | 12 | 0 | 0 |
| System tests | 28 | 28 | 0 | 0 |
| Non-functional tests | 5 | 5 | 0 | 0 |
| AI feature tests | 36 | 36 | 0 | 0 |
| **Total** | **165** | **165** | **0** | **0** |

## Requirement coverage

| Requirement | Status | Tests | Result |
| --- | --- | --- | --- |
| FR-1 Application | Built | UT-13, UT-14, UT-15, UT-16, UT-17, DB-01, DB-02, DB-03, DB-06, SEC-01, SEC-03, SEC-04, ST-01, ST-02, ST-03, ST-04 | All pass |
| FR-2 Admin approval | Built | UT-23, UT-24, UT-25, UT-26, UT-27, UT-28, UT-29, UT-30, SEC-05, ST-05, ST-06, ST-07 | All pass |
| FR-3 Secure login | Built | DB-09, SEC-06, ST-06, ST-08, ST-10 | All pass |
| FR-4 Profiles | Built | UT-01, UT-02, UT-03, UT-04, UT-05, DB-37, DB-40, DB-41, DB-42, SEC-10, ST-12, ST-13 | All pass |
| FR-5 Direct messages | Built | UT-10, UT-11, DB-19, DB-20, DB-21, DB-22, DB-23, DB-24, DB-25, DB-26, DB-27, DB-28, DB-30, SEC-08, SEC-09, ST-18, ST-19, ST-20, ST-21, ST-22 | All pass |
| FR-6 Group chat (cohort chat, discussions) | Built | DB-37, DB-44, ST-13, ST-16, ST-17 | All pass |
| FR-7 Group assignment | Built | DB-17, DB-43, ST-17, ST-28 | All pass |
| FR-8 Monthly KPI check-in | Built | DB-45, ST-11, AI-02, AI-30, AI-31, AI-32, AI-33 | All pass |
| FR-9 Coffee chats | Built | DB-46, ST-14, AI-16, AI-17, AI-18, AI-19, AI-20, AI-21, AI-34, AI-35, AI-36 | All pass |
| FR-10 Notifications | Partly built (in-app unread badges; no emails yet) | DB-25, ST-19 | All pass |
| FR-11 Admin dashboard | Built | UT-31, UT-32, UT-33, UT-34, UT-35, UT-36, UT-37, UT-07, UT-09, UT-12, DB-07, DB-08, DB-12, DB-13, DB-14, DB-15, DB-16, DB-16b, DB-17, DB-18, DB-31, DB-32, ST-05, ST-10, ST-23, ST-26, ST-27 | All pass |
| FR-12 Free trial, subscription, discount codes | Not built | - | Test specification only |
| FR-13 Events | Partly built (personal events, cohort meetings) | ST-15 | All pass |
| FR-14 Educational content | Built | UT-08, DB-34, DB-35, DB-36, ST-24, ST-25 | All pass |
| FR-15 AI check-in summary for facilitators | Not built (the member AI assistant below is a different feature) | - | Test specification only |
| FR-16 AI coffee-chat matching | Not built | - | Test specification only |
| AI Assistant: monthly-update draft and coffee-chat agenda (added feature) | Built | AI-01, AI-02, AI-03, AI-04, AI-05, AI-06, AI-07, AI-08, AI-09, AI-10, AI-11, AI-12, AI-13, AI-14, AI-15, AI-16, AI-17, AI-18, AI-19, AI-20, AI-21, AI-22, AI-23, AI-24, AI-25, AI-26, AI-27, AI-28, AI-29, AI-30, AI-31, AI-32, AI-33, AI-34, AI-35, AI-36 | All pass |
| NFR-Security Role-based access, invite-only, abuse limits | Built | UT-31, UT-35, UT-24, UT-06, UT-18, UT-19, UT-20, UT-22, DB-01, DB-02, DB-03, DB-04, DB-05, DB-09, DB-10, DB-11, DB-15, DB-16b, DB-20, DB-23, DB-26, DB-30, DB-35, DB-41, DB-42, SEC-01, SEC-03, SEC-04, SEC-05, SEC-07, SEC-10, SEC-12, ST-03, ST-08, ST-09, ST-25, ST-27, AI-03, AI-04, AI-05, AI-06, AI-07, AI-08, AI-09, AI-10, AI-11, AI-12, AI-13, AI-14, AI-15, AI-16, AI-17, AI-18, AI-19, AI-20, AI-29 | All pass |
| NFR-Privacy Pending applicants and private data never shown to the wrong people | Built | DB-07, DB-22, DB-29, DB-33, DB-38, DB-39, DB-44, SEC-02, SEC-06, SEC-08, SEC-09, SEC-11, ST-13, AI-01, AI-02, AI-07, AI-21, AI-34 | All pass |
| NFR-Performance Main pages load in under 3 seconds | Built | NF-01, NF-02 | All pass |
| NFR-Accessibility WCAG AA contrast (4.5:1) | Built | NF-03 | All pass |
| NFR-Mobile Works on phone-sized screens | Built | NF-04 | All pass |
| NFR-Errors Clear errors when something fails | Built | UT-29, UT-21, NF-05, AI-22, AI-23, AI-24, AI-25, AI-26, AI-27, AI-28, AI-30, AI-32, AI-36 | All pass |

Built or partly built requirements covered by at least one test: **14 of 14**.

## Screen (GUI) coverage

| Screen | Tests |
| --- | --- |
| S1 Home | ST-01 |
| S2 Application steps | ST-02 |
| S3 Sign in | ST-08, ST-10, NF-05 |
| S4 Dashboard | ST-09, ST-10, ST-11, ST-23 |
| S5 Profile | ST-12 |
| S6 Connect (directory) | ST-13 |
| S7 Coffee chats | ST-14 |
| S8 Calendar | ST-15 |
| S9 Learn | ST-24 |
| S10 Discuss | ST-16 |
| S11 Email code / password | ST-08 |
| S12 Application review + thank-you | ST-02, ST-03, ST-04 |
| S13 Admin | ST-05, ST-07, ST-23, ST-24, ST-25, ST-26, ST-27 |
| S14 Set password | ST-06 |
| S15 Cohorts | ST-17, ST-28 |
| S16 Messages | ST-18, ST-19, ST-20, ST-21, ST-22 |

Screens opened and used by system tests: **16 of 16**.

## Database access-rule coverage

| Table | Row Level Security | Tests |
| --- | --- | --- |
| applications | On | DB-01–08, SEC-03, SEC-04 |
| ceoxb_ai_usage | On | RLS on; not separately tested |
| ceoxb_announcements | On | DB-31–33 |
| ceoxb_coffee_requests | On | DB-46 |
| ceoxb_cohort_attendance | On | RLS on; not separately tested |
| ceoxb_cohort_meetings | On | RLS on; not separately tested |
| ceoxb_cohort_members | On | DB-17, DB-43 |
| ceoxb_cohort_messages | On | DB-44 |
| ceoxb_cohorts | On | DB-43 |
| ceoxb_conversations | On | DB-19, DB-22, DB-29 |
| ceoxb_direct_messages | On | DB-20–30, SEC-08, SEC-09 |
| ceoxb_discussion_likes | On | RLS on; not separately tested |
| ceoxb_discussion_replies | On | RLS on; not separately tested |
| ceoxb_discussions | On | ST-16 (functional) |
| ceoxb_monthly_updates | On | DB-45, SEC-11 |
| ceoxb_personal_events | On | ST-15 (functional) |
| ceoxb_resources | On | DB-33–36 |
| ceoxb_saved_topics | On | RLS on; not separately tested |
| profiles | On | DB-37–40, SEC-02, SEC-06, SEC-11 |
| user_roles | On | DB-09–18, SEC-07 |
| storage: avatars bucket | Private | DB-41, DB-42, SEC-10 |

Tables with RLS on: **20 of 20**. Tables whose access rules are tested directly: **12 of 20**.

## Code coverage (front-end JavaScript, from the system tests)

Measured by the browser (V8) while the system tests ran. A line counts as covered if any code on it ran.

| File | Code lines | Covered | Coverage |
| --- | ---: | ---: | ---: |
| achievements.js | 528 | 326 | 61.7% |
| admin-tools.js | 338 | 257 | 76% |
| admin.js | 162 | 162 | 100% |
| ai-assistant.js | 87 | 1 | 1.1% |
| announcements.js | 32 | 32 | 100% |
| calendar.js | 300 | 201 | 67% |
| coffee-ui.js | 350 | 257 | 73.4% |
| cohort.js | 423 | 239 | 56.5% |
| discuss.js | 234 | 171 | 73.1% |
| learn-ui.js | 96 | 58 | 60.4% |
| messages.js | 363 | 361 | 99.4% |
| monthly-update.js | 162 | 107 | 66% |
| onboarding_files/application-review.js | 78 | 60 | 76.9% |
| onboarding_files/auth.js | 161 | 72 | 44.7% |
| onboarding_files/set-password.js | 55 | 19 | 34.5% |
| profile-crop.js | 150 | 98 | 65.3% |
| profile-linkedin.js | 46 | 17 | 37% |
| resources.js | 71 | 64 | 90.1% |
| script.js | 420 | 419 | 99.8% |
| supabase.js | 28 | 25 | 89.3% |
| theme.js | 39 | 31 | 79.5% |
| tutorial.js | 200 | 82 | 41% |
| **Total** | **4323** | **3059** | **70.8%** |

Notes: the three Edge Functions (server code) are covered by unit tests UT-13 to UT-37 instead, and the AI assistant (`ai-assistant.js` and its Edge Function) by AI-01 to AI-36, which use a stand-in for Gemini so no real AI calls are made. For `set-password.js`, the browser cannot measure the save step because the page changes right after it; ST-06 verifies that step works. Lower numbers mostly come from paths the tests don't use, such as the email-code sign-in, LinkedIn import, the guided tour and achievement badges.

## Performance (live site)

| Page | Signed in | Page load (ms) | Ready with data (ms) | Under 3 s |
| --- | --- | ---: | ---: | --- |
| /index.html | No | 172 | 174 | Yes |
| /onboarding_files/signin.html | No | 234 | 261 | Yes |
| /onboarding_files/create-account.html | No | 234 | 253 | Yes |
| /dashboard.html | Yes | 147 | 405 | Yes |
| /profile.html | Yes | 260 | 584 | Yes |
| /connect.html | Yes | 190 | 1084 | Yes |
| /coffee.html | Yes | 202 | 710 | Yes |
| /calendar.html | Yes | 216 | 647 | Yes |
| /discuss.html | Yes | 237 | 540 | Yes |
| /learn.html | Yes | 183 | 453 | Yes |
| /messages.html | Yes | 271 | 777 | Yes |
| /cohorts.html | Yes | 204 | 528 | Yes |

## Accessibility: colour contrast (WCAG AA)

Pages checked: 26 (light and dark mode). Pages with contrast problems: **0**.

## Phone screens (390 × 844)

| Page | Page width (px) | Fits |
| --- | ---: | --- |
| /index.html | 390 | Yes |
| /onboarding_files/signin.html | 390 | Yes |
| /onboarding_files/create-account.html | 390 | Yes |
| /dashboard.html | 390 | Yes |
| /profile.html | 390 | Yes |
| /connect.html | 390 | Yes |
| /coffee.html | 390 | Yes |
| /calendar.html | 390 | Yes |
| /discuss.html | 390 | Yes |
| /learn.html | 390 | Yes |
| /messages.html | 390 | Yes |
| /cohorts.html | 390 | Yes |

## All tests

### Unit tests

| ID | What it checks | Covers | Result | Time (s) |
| --- | --- | --- | --- | ---: |
| UT-31 | only admins can resend invites | FR-11 NFR-Security | PASS | 0.05 |
| UT-32 | the request must name a real action and a valid user id | FR-11 | PASS | 0.00 |
| UT-33 | people without a role can't be re-invited | FR-11 | PASS | 0.00 |
| UT-34 | members who already set up their account aren't emailed | FR-11 | PASS | 0.00 |
| UT-35 | only one resend per member every 10 minutes | FR-11 NFR-Security | PASS | 0.00 |
| UT-36 | an unaccepted invite is sent again as an invite | FR-11 | PASS | 0.00 |
| UT-37 | an accepted invite without a password gets a set-password email instead | FR-11 | PASS | 0.00 |
| UT-23 | signed-out callers are refused | FR-2 | PASS | 0.05 |
| UT-24 | members who aren't admins are refused | FR-2 NFR-Security | PASS | 0.00 |
| UT-25 | bad input is rejected | FR-2 | PASS | 0.00 |
| UT-26 | an application that was already reviewed can't be reviewed again | FR-2 | PASS | 0.00 |
| UT-27 | approving invites the applicant to the set-password page and grants member | FR-2 | PASS | 0.00 |
| UT-28 | declining sends no email | FR-2 | PASS | 0.00 |
| UT-29 | if the invite email fails, the application goes back to pending | FR-2 NFR-Errors | PASS | 0.00 |
| UT-30 | approvals are refused until SITE_URL is configured | FR-2 | PASS | 0.00 |
| UT-01 | getAvatarPath keeps a stored file path as is | FR-4 | PASS | 0.00 |
| UT-02 | getAvatarPath converts an old public URL to a private path | FR-4 | PASS | 0.00 |
| UT-03 | getAvatarPath decodes spaces and rejects broken values | FR-4 | PASS | 0.00 |
| UT-04 | getAvatarUrls returns signed URLs in the same order, blank for missing pictures | FR-4 | PASS | 0.00 |
| UT-05 | getAvatarUrls makes no request when nobody has a picture, and fails safe on errors | FR-4 | PASS | 0.00 |
| UT-06 | page guard recognises member pages with and without .html | NFR-Security | PASS | 0.00 |
| UT-07 | admin page only links applicants' http(s) addresses | FR-11 | PASS | 0.00 |
| UT-08 | resources only accept secure https links (admin form and Learn page) | FR-14 | PASS | 0.00 |
| UT-09 | admin errors show database messages written for people, hide the rest | FR-11 | PASS | 0.00 |
| UT-10 | messages show the spam-limit message and hide other errors | FR-5 | PASS | 0.00 |
| UT-11 | message times show only the time today and the date on other days | FR-5 | PASS | 0.01 |
| UT-12 | member list shows 'Never' for members who never signed in | FR-11 | PASS | 0.00 |
| UT-13 | a complete application with a valid captcha is saved | FR-1 | PASS | 0.05 |
| UT-14 | extra fields such as status are ignored | FR-1 | PASS | 0.00 |
| UT-15 | a missing required field is rejected before the captcha check | FR-1 | PASS | 0.00 |
| UT-16 | fields over the length limit are rejected | FR-1 | PASS | 0.00 |
| UT-17 | an invalid email address is rejected | FR-1 | PASS | 0.00 |
| UT-18 | a failed or missing captcha is rejected and nothing is saved | NFR-Security | PASS | 0.01 |
| UT-19 | the hidden honeypot field fakes success without saving | NFR-Security | PASS | 0.00 |
| UT-20 | database rate limits become a friendly 429 error | NFR-Security | PASS | 0.00 |
| UT-21 | other failures return a generic message, not internal details | NFR-Errors | PASS | 0.00 |
| UT-22 | only POST with valid JSON is accepted | NFR-Security | PASS | 0.00 |

### Database tests

| ID | What it checks | Covers | Result | Time (s) |
| --- | --- | --- | --- | ---: |
| DB-01 | visitors cannot insert applications directly (only the Edge Function can) | FR-1 NFR-Security | PASS | 0.00 |
| DB-02 | signed-in members cannot insert applications directly either | FR-1 NFR-Security | PASS | 0.00 |
| DB-03 | new applications are always saved as pending, whatever is sent | FR-1 NFR-Security | PASS | 0.00 |
| DB-04 | one application per email per day, any capitalisation (rate limit RL001) | NFR-Security | PASS | 0.00 |
| DB-05 | at most 30 applications per hour overall (rate limit RL002) | NFR-Security | PASS | 0.00 |
| DB-06 | invalid emails, overlong fields and unknown statuses are refused by constraints | FR-1 | PASS | 0.00 |
| DB-07 | members and visitors cannot see any applications | FR-11 NFR-Privacy | PASS | 0.00 |
| DB-08 | admins can see applications to review them | FR-11 | PASS | 0.00 |
| DB-09 | is_member() is true only for member, facilitator and admin | FR-3 NFR-Security | PASS | 0.00 |
| DB-10 | members cannot make themselves admin | NFR-Security | PASS | 0.00 |
| DB-11 | accounts without a role cannot grant themselves one | NFR-Security | PASS | 0.00 |
| DB-12 | only admins can list members | FR-11 | PASS | 0.00 |
| DB-13 | admins can change another member's role | FR-11 | PASS | 0.00 |
| DB-14 | only the four real roles can be given | FR-11 | PASS | 0.00 |
| DB-15 | admins cannot change or remove their own role | FR-11 NFR-Security | PASS | 0.00 |
| DB-16 | an admin can remove another admin while at least one admin remains | FR-11 | PASS | 0.00 |
| DB-16b | the last admin can never be removed (role guard trigger) | FR-11 NFR-Security | PASS | 0.00 |
| DB-17 | removing a member also removes their role and cohort memberships | FR-11 FR-7 | PASS | 0.00 |
| DB-18 | the set-up check used by Resend invite is not callable from the website | FR-11 | PASS | 0.00 |
| DB-19 | a member can start a conversation, and starting it again returns the same one | FR-5 | PASS | 0.00 |
| DB-20 | members cannot message accounts that are not approved | FR-5 NFR-Security | PASS | 0.00 |
| DB-21 | both people in the conversation can read the message (trimmed) | FR-5 | PASS | 0.00 |
| DB-22 | other members, admins, experts and visitors cannot read it | FR-5 NFR-Privacy | PASS | 0.00 |
| DB-23 | nobody can send as someone else or into a conversation they are not in | FR-5 NFR-Security | PASS | 0.00 |
| DB-24 | empty and over-2000-character messages are refused | FR-5 | PASS | 0.00 |
| DB-25 | the unread count goes up for the recipient and back to zero once read | FR-5 FR-10 | PASS | 0.00 |
| DB-26 | messages cannot be edited or deleted directly | FR-5 NFR-Security | PASS | 0.00 |
| DB-27 | only the sender can delete a message for everyone, and its text is erased | FR-5 | PASS | 0.00 |
| DB-28 | clearing a conversation hides it only for the person who cleared it | FR-5 | PASS | 0.00 |
| DB-29 | the other person cannot see when the conversation was cleared | NFR-Privacy | PASS | 0.00 |
| DB-30 | a member can send at most 30 messages a minute (RL003) | FR-5 NFR-Security | PASS | 0.00 |
| DB-31 | admins can post announcements, and the author is always stamped as the admin | FR-11 | PASS | 0.00 |
| DB-32 | members can read announcements but not post, edit or delete them | FR-11 | PASS | 0.00 |
| DB-33 | accounts that are not approved cannot read announcements or resources | NFR-Privacy | PASS | 0.00 |
| DB-34 | admins can add a resource with an https link and a valid category | FR-14 | PASS | 0.00 |
| DB-35 | resource links must be https (no http, javascript: or data: links) | FR-14 NFR-Security | PASS | 0.00 |
| DB-36 | only the four categories are allowed and titles have limits | FR-14 | PASS | 0.00 |
| DB-37 | approved members can see other approved members' profiles | FR-4 FR-6 | PASS | 0.00 |
| DB-38 | pending applicants, experts and visitors cannot see member profiles | NFR-Privacy | PASS | 0.00 |
| DB-39 | members never see profiles of people who are not approved | NFR-Privacy | PASS | 0.00 |
| DB-40 | members can edit only their own profile | FR-4 | PASS | 0.00 |
| DB-41 | the profile picture bucket is private, max 2 MB, images only | FR-4 NFR-Security | PASS | 0.00 |
| DB-42 | members can upload a picture only into their own folder | FR-4 NFR-Security | PASS | 0.00 |
| DB-43 | admins create cohorts and assign members; members see only their own cohort | FR-7 | PASS | 0.00 |
| DB-44 | only cohort members can read and post in the cohort chat | FR-6 NFR-Privacy | PASS | 0.00 |
| DB-45 | members submit their own monthly check-in, in the right format, and cannot write anyone else's | FR-8 | PASS | 0.00 |
| DB-46 | coffee chats: members can request other members, never themselves, and only the two people see it | FR-9 | PASS | 0.00 |

### Security tests

| ID | What it checks | Covers | Result | Time (s) |
| --- | --- | --- | --- | ---: |
| SEC-01 | public sign-up is turned off (invite-only) | FR-1 NFR-Security | PASS | 4.84 |
| SEC-02 | visitors cannot read any private table | NFR-Privacy | PASS | 0.99 |
| SEC-03 | applications cannot be inserted directly, only through the captcha function | FR-1 NFR-Security | PASS | 0.11 |
| SEC-04 | the live application function rejects bad captchas and missing fields; the honeypot saves nothing | FR-1 NFR-Security | PASS | 0.59 |
| SEC-05 | only admins can approve applications or resend invites | FR-2 NFR-Security | PASS | 2.35 |
| SEC-06 | signed-in accounts that are not approved see nothing | FR-3 NFR-Privacy | PASS | 0.35 |
| SEC-07 | members cannot give themselves a different role | NFR-Security | PASS | 0.48 |
| SEC-08 | direct messages are visible only to the two people in the conversation | FR-5 NFR-Privacy | PASS | 0.58 |
| SEC-09 | live message updates reach only the participants | FR-5 NFR-Privacy | PASS | 5.97 |
| SEC-10 | profile pictures are private: public links fail, members get expiring signed links | FR-4 NFR-Security | PASS | 2.69 |
| SEC-11 | experts (guest speakers) cannot see members, check-ins or messages | NFR-Privacy | PASS | 0.76 |
| SEC-12 | the live site sends security headers (no framing, no sniffing, HTTPS only) | NFR-Security | PASS | 0.37 |

### System tests

| ID | What it checks | Covers | Result | Time (s) |
| --- | --- | --- | --- | ---: |
| ST-01 | the home page loads and links to the application | FR-1 S1 | PASS | 1.95 |
| ST-02 | an applicant completes every step and sees their answers before submitting | FR-1 S2 S12 | PASS | 2.07 |
| ST-03 | submitting without ticking &quot;I'm not a robot&quot; shows an error and saves nothing | FR-1 NFR-Security S12 | PASS | 1.81 |
| ST-04 | a real submission with the captcha reaches the thank-you page and is saved as pending | FR-1 S12 | PASS | 4.89 |
| ST-05 | an admin approves the application, which creates the account and emails an invite | FR-2 FR-11 S13 | PASS | 8.11 |
| ST-06 | the invite link opens Set password, and the new member signs in | FR-2 FR-3 S14 | PASS | 5.87 |
| ST-07 | an admin declines an application: no account is created | FR-2 S13 | PASS | 5.68 |
| ST-08 | a signed-in account that is not approved is turned away | FR-3 NFR-Security S3 S11 | PASS | 3.42 |
| ST-09 | visitors who open a member page are sent to sign in (with and without .html) | NFR-Security S4 | PASS | 4.28 |
| ST-10 | members sign in to the dashboard; the Admin link and page are only for admins | FR-3 FR-11 S3 S4 | PASS | 6.57 |
| ST-11 | a member saves their monthly update (win, focus, ask) | FR-8 S4 | PASS | 3.49 |
| ST-12 | a member uploads and crops a profile photo and edits their profile | FR-4 S5 | PASS | 4.46 |
| ST-13 | the Connect directory lists approved members with complete profiles, never applicants, and search filters it | FR-4 FR-6 NFR-Privacy S6 | PASS | 4.58 |
| ST-14 | a member requests a coffee chat and the other member sees it | FR-9 S7 | PASS | 8.73 |
| ST-15 | a member adds a personal event to the calendar | FR-13 S8 | PASS | 3.55 |
| ST-16 | a member posts a discussion that other members can see | FR-6 S10 | PASS | 6.83 |
| ST-17 | cohort members see their cohort and chat with it | FR-6 FR-7 S15 | PASS | 4.34 |
| ST-18 | a member opens a conversation from a link and sends a message | FR-5 S16 | PASS | 11.09 |
| ST-19 | the other member sees the conversation with an unread badge, then replies | FR-5 FR-10 S16 | PASS | 1.93 |
| ST-20 | new messages appear live for the other person without reloading | FR-5 S16 | PASS | 1.78 |
| ST-21 | the sender deletes a message and it disappears for both people | FR-5 S16 | PASS | 0.38 |
| ST-22 | clearing a conversation empties it for that person only | FR-5 S16 | PASS | 1.37 |
| ST-23 | an admin posts an announcement and members see it on their dashboard | FR-11 S13 S4 | PASS | 9.28 |
| ST-24 | an admin adds a learning resource and members see it on Learn | FR-14 S13 S9 | PASS | 7.48 |
| ST-25 | resources with insecure (http) links are refused | FR-14 NFR-Security S13 | PASS | 5.42 |
| ST-26 | an admin changes a member's role in the Members list | FR-11 S13 | PASS | 5.30 |
| ST-27 | an admin removes a member's access and they can no longer get in | FR-11 NFR-Security S13 | PASS | 6.24 |
| ST-28 | an admin creates a cohort and assigns a member to it | FR-7 S15 | PASS | 5.73 |

### Non-functional tests

| ID | What it checks | Covers | Result | Time (s) |
| --- | --- | --- | --- | ---: |
| NF-01 | public pages on the live site load in under 3 seconds | NFR-Performance | PASS | 4.61 |
| NF-02 | member pages on the live site load with their data in under 3 seconds | NFR-Performance | PASS | 13.79 |
| NF-03 | text meets WCAG AA colour contrast (4.5:1) on every main page, light and dark mode | NFR-Accessibility | PASS | 45.84 |
| NF-04 | every main page fits a phone screen (no sideways scrolling) | NFR-Mobile | PASS | 14.07 |
| NF-05 | a wrong password shows a clear error message | NFR-Errors S3 | PASS | 1.95 |

### AI feature tests

| ID | What it checks | Covers | Result | Time (s) |
| --- | --- | --- | --- | ---: |
| AI-01 | provider diagnostics exclude secrets, messages and unrecognized codes | AI NFR-Privacy | PASS | 0.03 |
| AI-02 | monthly draft uses only submitted notes and never writes an update | AI FR-8 NFR-Privacy | PASS | 0.00 |
| AI-03 | missing authorization is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-04 | invalid session is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-05 | unapproved account is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-06 | failed membership check is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-07 | missing consent is rejected before contacting Gemini | AI NFR-Security NFR-Privacy | PASS | 0.00 |
| AI-08 | unsupported task is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-09 | invalid JSON is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-10 | oversized request is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-11 | blank notes is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-12 | long field is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-13 | missing provider key is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-14 | rate limited is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-15 | missing migration is rejected before contacting Gemini | AI NFR-Security | PASS | 0.00 |
| AI-16 | invalid chat ID is rejected before contacting Gemini | AI FR-9 NFR-Security | PASS | 0.00 |
| AI-17 | other person's chat is rejected before contacting Gemini | AI FR-9 NFR-Security | PASS | 0.00 |
| AI-18 | inaccessible chat is rejected before contacting Gemini | AI FR-9 NFR-Security | PASS | 0.00 |
| AI-19 | unaccepted chat is rejected before contacting Gemini | AI FR-9 NFR-Security | PASS | 0.00 |
| AI-20 | cancelled chat is rejected before contacting Gemini | AI FR-9 NFR-Security | PASS | 0.00 |
| AI-21 | coffee agenda excludes names, contact details, and chat messages | AI FR-9 NFR-Privacy | PASS | 0.00 |
| AI-22 | provider quota produces a safe error | AI NFR-Errors | PASS | 0.00 |
| AI-23 | provider failure produces a safe error | AI NFR-Errors | PASS | 0.00 |
| AI-24 | provider timeout produces a safe error | AI NFR-Errors | PASS | 0.00 |
| AI-25 | malformed draft produces a safe error | AI NFR-Errors | PASS | 0.00 |
| AI-26 | overlong output produces a safe error | AI NFR-Errors | PASS | 0.00 |
| AI-27 | blocked output produces a safe error | AI NFR-Errors | PASS | 0.00 |
| AI-28 | truncated output produces a safe error | AI NFR-Errors | PASS | 0.00 |
| AI-29 | CORS preflight and unsupported HTTP methods do not call AI | AI NFR-Security | PASS | 0.00 |
| AI-30 | monthly UI previews a draft without changing or saving notes; cancel preserves them | AI FR-8 NFR-Errors | PASS | 0.04 |
| AI-31 | monthly UI applies a draft only after approval, then saves through existing flow | AI FR-8 | PASS | 0.02 |
| AI-32 | monthly UI handles failure without losing notes or leaving save disabled | AI FR-8 NFR-Errors | PASS | 0.02 |
| AI-33 | monthly UI refuses a stale draft when notes change during generation | AI FR-8 | PASS | 0.02 |
| AI-34 | coffee UI requires consent before generating and never calls AI when unchecked | AI FR-9 NFR-Privacy | PASS | 0.00 |
| AI-35 | coffee UI renders suggestions as text and lets the member dismiss them | AI FR-9 | PASS | 0.00 |
| AI-36 | coffee UI recovers from quota failures | AI FR-9 NFR-Errors | PASS | 0.00 |

## Screenshots

Saved by the system tests in `results/screenshots/`:

- [NF-03-dark-mode.png](screenshots/NF-03-dark-mode.png)
- [NF-03-light-mode.png](screenshots/NF-03-light-mode.png)
- [NF-04-phone-dashboard.png](screenshots/NF-04-phone-dashboard.png)
- [NF-04-phone-messages.png](screenshots/NF-04-phone-messages.png)
- [NF-05-wrong-password.png](screenshots/NF-05-wrong-password.png)
- [ST-01-home.png](screenshots/ST-01-home.png)
- [ST-02a-create-account.png](screenshots/ST-02a-create-account.png)
- [ST-02b-review.png](screenshots/ST-02b-review.png)
- [ST-03-captcha-required.png](screenshots/ST-03-captcha-required.png)
- [ST-04a-captcha-ticked.png](screenshots/ST-04a-captcha-ticked.png)
- [ST-04b-thank-you.png](screenshots/ST-04b-thank-you.png)
- [ST-05a-admin-pending.png](screenshots/ST-05a-admin-pending.png)
- [ST-05b-admin-approved.png](screenshots/ST-05b-admin-approved.png)
- [ST-06a-set-password.png](screenshots/ST-06a-set-password.png)
- [ST-06b-first-dashboard.png](screenshots/ST-06b-first-dashboard.png)
- [ST-07-admin-reviewed.png](screenshots/ST-07-admin-reviewed.png)
- [ST-08-not-approved.png](screenshots/ST-08-not-approved.png)
- [ST-09-redirected-to-signin.png](screenshots/ST-09-redirected-to-signin.png)
- [ST-10a-member-dashboard.png](screenshots/ST-10a-member-dashboard.png)
- [ST-11-monthly-update-saved.png](screenshots/ST-11-monthly-update-saved.png)
- [ST-12a-photo-cropped.png](screenshots/ST-12a-photo-cropped.png)
- [ST-12b-profile-saved.png](screenshots/ST-12b-profile-saved.png)
- [ST-13-connect-search.png](screenshots/ST-13-connect-search.png)
- [ST-14a-coffee-sent.png](screenshots/ST-14a-coffee-sent.png)
- [ST-14b-coffee-received.png](screenshots/ST-14b-coffee-received.png)
- [ST-15-calendar-event.png](screenshots/ST-15-calendar-event.png)
- [ST-16-discussion-visible.png](screenshots/ST-16-discussion-visible.png)
- [ST-17-cohort-chat.png](screenshots/ST-17-cohort-chat.png)
- [ST-18-message-sent.png](screenshots/ST-18-message-sent.png)
- [ST-19a-unread.png](screenshots/ST-19a-unread.png)
- [ST-20-live-message.png](screenshots/ST-20-live-message.png)
- [ST-21-message-deleted.png](screenshots/ST-21-message-deleted.png)
- [ST-22-cleared.png](screenshots/ST-22-cleared.png)
- [ST-23a-admin-announcement.png](screenshots/ST-23a-admin-announcement.png)
- [ST-23b-member-sees-announcement.png](screenshots/ST-23b-member-sees-announcement.png)
- [ST-24a-admin-resource.png](screenshots/ST-24a-admin-resource.png)
- [ST-24b-member-learn.png](screenshots/ST-24b-member-learn.png)
- [ST-25-insecure-link-refused.png](screenshots/ST-25-insecure-link-refused.png)
- [ST-26-role-changed.png](screenshots/ST-26-role-changed.png)
- [ST-27-access-removed.png](screenshots/ST-27-access-removed.png)
- [ST-28-cohort-assigned.png](screenshots/ST-28-cohort-assigned.png)
