# Almafarms progress

Tracks the build against [BUILD_ORDER.md](BUILD_ORDER.md). Tick items as they are done and add the date. Spec: [SPEC.md](SPEC.md)

**Last updated:** 2026-12-12
**Current phase:** Phase 6, Earnings and payouts (built and tested locally; needs the return of each plan, and the approval of the board and the legal adviser before investors see one). Phase 5 needs Expo and Firebase accounts for messages on real phones, and an email provider. Phase 4 needs the final agreement text and the cancellation policy. Phase 3 needs the company bank account. Phase 2 still needs a KYC provider and Phase 1 an SMS provider. Phase 0 hosting items are on hold while development stays local

## Summary

| Phase | Status | Started | Done |
| --- | --- | --- | --- |
| 0. Foundation | In progress | 2026-12-12 | |
| 1. Accounts, roles and audit | In progress | 2026-12-12 | |
| 2. Investor profile and KYC | In progress | 2026-12-12 | |
| 3. Cycles, plans and deposits | In progress | 2026-12-12 | |
| 4. Allocating to plans | In progress | 2026-12-12 | |
| 5. Reports, notifications and support | In progress | 2026-12-12 | |
| 6. Earnings and payouts | In progress | 2026-12-12 | |
| 7. Hardening and app store launch | Not started | | |

## Done so far

- [x] 2026-12-12: Read the business case and branding in `docs/`
- [x] 2026-12-12: Stack agreed: Expo + Next.js admin + NestJS + Postgres on a VPS
- [x] 2026-12-12: Payment model agreed: bank transfer, staff record deposits, investors allocate their balance
- [x] 2026-12-12: Multiple investments per cycle allowed, capped at GHS 100,000 per investor per cycle
- [x] 2026-12-12: Spec drafted

## Phase 0: Foundation

- [x] 2026-12-12: Monorepo with api, admin, mobile, shared
- [x] 2026-12-12: Shared tooling: TypeScript strict, ESLint, Prettier, zod
- [x] 2026-12-12: NestJS skeleton with Postgres, migrations, Redis worker
- [x] 2026-12-12: Next.js admin skeleton
- [x] 2026-12-12: Expo app skeleton with tabs (bundles for Android and iOS and checked in a browser, opened on an Android phone the same day)
- [x] 2026-12-12: Docker Compose with TLS proxy (run locally with a test certificate)
- [ ] VPS provisioned and hardened, domain set. Script written, never run: `infra/vps/setup.sh`. On hold: development stays local for now
- [ ] CI: lint, type check, test, build, deploy to staging. Checks run on GitHub. Image publishing and deploy start only when the `STAGING_HOST` variable is set
- [ ] Nightly offsite backup, one restore tested. Encrypted backup, schedule and restore tested locally on 2026-12-12. Offsite copy on hold while development stays local
- [ ] Sentry and uptime monitoring. Code is in all three apps and off until a DSN is set. On hold while development stays local

## Phase 1: Accounts, roles and audit

- [x] 2026-12-12: users, audit_log, settings tables (plus sessions, refresh tokens, codes and staff invites)
- [ ] Investor sign-up with SMS one-time code. Built and tested on 2026-12-12 with the code shown on screen. Real SMS needs a provider
- [x] 2026-12-12: Sign-in, refresh rotation, sign-out everywhere, password reset
- [x] 2026-12-12: Biometric unlock in the app, with a password fallback (fingerprint tried on a Galaxy A07; the password fallback tried in a browser only; no iPhone yet)
- [x] 2026-12-12: Staff invite and mandatory 2FA
- [x] 2026-12-12: Role guards on admin endpoints
- [x] 2026-12-12: Audit log interceptor, and a database trigger that refuses edits and deletes
- [x] 2026-12-12: Admin: staff and roles, audit log viewer

## Phase 2: Investor profile and KYC

- [x] 2026-12-12: investor_profiles, kyc_checks, documents, notifications tables
- [x] 2026-12-12: Profile screens, in the v3 design
- [x] 2026-12-12: Investor type and qualified proof upload
- [x] 2026-12-12: Encrypted document storage, links that work for 5 minutes for one staff member
- [ ] KYC provider SDK in the app. Photos are taken with the phone's camera for now, and the result is made up. The real provider goes in `apps/api/src/kyc/kyc-provider.ts` and needs an account
- [x] 2026-12-12: KYC webhook with signature check (tried with the made-up provider)
- [x] 2026-12-12: Admin KYC queue: approve, reject, request info
- [ ] KYC notifications. Shown in the app since 2026-12-12. Push needs Expo and Firebase accounts
- [x] 2026-12-12: Deposit reference issued on approval

## Phase 3: Cycles, plans and deposits

- [x] 2026-12-12: cycles, plans, deposits, ledger_entries tables. The database itself refuses edits to the ledger and a credit without a confirmed deposit
- [x] 2026-12-12: Admin: cycles
- [ ] Admin: plans and versioned terms. Built on 2026-12-12 with draft texts. The final terms and risk notice come from the legal adviser
- [ ] App: Fund my account screen (called Deposit). Built on 2026-12-12 and tried in a browser, not yet on a phone. Shows bank details once a super admin enters the company's account
- [x] 2026-12-12: Admin: record deposit, with a receipt from the investor or from staff
- [x] 2026-12-12: Two-person confirm writes ledger credit
- [x] 2026-12-12: Unmatched deposits queue
- [x] 2026-12-12: Balance shown in the app
- [ ] Deposit credited notification. Shown in the app since 2026-12-12. Push needs Expo and Firebase accounts

## Phase 4: Allocating to plans

- [x] 2026-12-12: investments and investment_cancellations tables. The database itself refuses a spend above the balance, an edit to an investment and a cancellation without a second person
- [ ] App: Plans screen (the Discover tab). Built on 2026-12-12 and tried in a browser, not yet on a phone
- [ ] App: allocate balance to one or more plans. Built on 2026-12-12 and tried in a browser, not yet on a phone
- [ ] Agreement e-signature and PDF per investment. Built on 2026-12-12 with draft texts. The final agreement text comes from the legal adviser
- [x] 2026-12-12: Allocation endpoint with all checks and ledger lock
- [ ] App: Portfolio screen. Built on 2026-12-12 and tried in a browser, not yet on a phone
- [ ] Admin: investments, cancel and refund. Built on 2026-12-12. Who may cancel, and until when, needs the board's policy
- [x] 2026-12-12: Admin: dashboard

## Phase 5: Reports, notifications and support

- [x] 2026-12-12: reports, support_tickets, support_messages and push_devices tables. The database itself refuses edits to a published report and to anything said in a support question
- [x] 2026-12-12: Admin: publish reports, with text and an optional PDF, and withdraw them
- [ ] App: Reports screen and push. Built on 2026-12-12 and the screen tried in a browser. Push was tested against a stand-in for Expo's service only. Real phones need Expo and Firebase accounts and a new build of the app
- [ ] Notification centre, push and email. The list in the app works since 2026-12-12 and a tap opens what it is about. Email was tested against a stand-in mail server and needs a provider
- [x] 2026-12-12: Reminder jobs: a balance that waits, and a cycle that closes soon (tested, seen in the app only)
- [x] 2026-12-12: Support tickets end to end (tried in a browser)

## Phase 6: Earnings and payouts

- [ ] Return model, rates and maturity. The model was decided on 2026-12-12: a fixed percentage, different for each plan. The percentages themselves are still needed, with the approval of the board and the legal adviser
- [x] 2026-12-12: earnings, payouts and payout_accounts tables. The database itself refuses a second approval by the same person, a payment above the balance and any change to what was approved
- [x] 2026-12-12: App: payout account, confirmed with a code and checked by staff (tried in a browser)
- [x] 2026-12-12: Admin: compute and approve earnings (tried in a browser)
- [x] 2026-12-12: Admin: record and approve payouts (tried in a browser)
- [x] 2026-12-12: App: earnings statements and payout history (tried in a browser)
- [x] 2026-12-13: App: daily earnings on Home, Portfolio and a page for each investment, with a chart, today's amount and days left. Cycles have an expected end date for it (tried in a browser)
- [ ] Cycle close handling for uninvested balance. Both ways work since 2026-12-12: Finance can pay it out, or it stays for the next cycle. Which one is the rule needs the board

## Phase 7: Hardening and app store launch

- [ ] Security review and dependency audit
- [ ] Concurrency load test on allocation
- [ ] Data Protection Commission registration, privacy policy
- [ ] Store listings and finance-app documents
- [ ] EAS production builds, TestFlight, Play internal testing
- [ ] Pilot group
- [ ] Public release

## Open decisions

- [ ] Return of each plan in %, and how long a cycle lasts (board). Model decided: a fixed percentage for each plan
- [ ] Licensed crowdfunding intermediary required? (legal, SEC)
- [ ] Company receiving bank account (management)
- [ ] Uninvested balance at cycle close: refund or carry over (board)
- [ ] Investment agreement text (legal)
- [ ] Sanctions and PEP screening (legal)
- [ ] KYC provider contract (management)
- [ ] Refund and cancellation policy (board)
- [ ] SMS provider and sender name for Ghana (management)
- [ ] Expo and Firebase accounts for messages on phones (management)
- [ ] Email provider and sender address (management)
- [ ] Terms of use and privacy notice text (legal). Accounts record which version was accepted, now `draft-1`

## Notes and changes

| Date | Note |
| --- | --- |
| 2026-12-12 | Business case said one investment per cycle and in-app payment. Replaced by multiple investments per cycle (GHS 100,000 cap) and bank transfer recorded by staff. |
| 2026-12-12 | Versions: Expo SDK 58, Next.js 16, NestJS 12, Prisma 7 (8 is still a release candidate), TypeScript 6 (the lint tools do not support 7 yet), pnpm 10. |
| 2026-12-12 | The `settings` table was created in Phase 0 so migrations and backups had something real to carry. `users` and `audit_log` are still Phase 1. |
| 2026-12-12 | `pnpm audit` lists 5 advisories (1 high, 4 moderate) in build tools of Prisma and Sentry, none handling user input. Recheck when those packages update. |
| 2026-12-12 | App icons and splash image are still the Expo defaults. App id is `com.almacarmen.almafarms`, which can change until the first store release. |
| 2026-12-12 | `docs/` is kept out of git because it holds the business case and large brand files. |
| 2026-12-12 | Development stays local for now. The server, offsite backup, Sentry and uptime items in Phase 0 are on hold. The code is in a private GitHub repository. |
| 2026-12-12 | The app locks when it is opened and after 5 minutes away. It opens with a fingerprint or face, or the account password. The phone's PIN is not accepted, because it is often shared. |
| 2026-12-12 | Staff invite links are copied from the admin site and sent by hand until there is an email provider. They work once, for 72 hours. Staff sign in again after 12 hours, investors after 60 days. |
| 2026-12-12 | Lost authenticator or password for staff: another super admin uses "Reset access". If the only super admin is locked out, someone with server access must help, so have at least two. |
| 2026-12-12 | Only the Operations role sees identity checks and documents, not super admins. One Ghana Card can be approved for one investor only. |
| 2026-12-12 | Staff cannot approve when the provider's result is not a pass, also not in the database. An approved investor can be asked for more, which stops new investments until they are approved again. The deposit reference stays the same. |
| 2026-12-12 | The app follows the v3 design: Inter only, navy and emerald, and 4 tabs (Home, Discover, Activity, Profile) in place of the 5 in the spec. |
| 2026-12-12 | Staff two-factor sign-in is off in development, at Jay's request (`STAFF_TWO_FACTOR=off` in `apps/api/.env`). It is on by default and production refuses to start without it. Accounts set up while it was off need a new invite link before they can sign in where it is on. |
| 2026-12-12 | Finance records and matches deposits. Another Finance person or a super admin confirms. Whoever recorded or matched a deposit cannot confirm it, also not in the database. Anyone of them can reject it, with a reason. |
| 2026-12-12 | A bank reference can be recorded once, unless the first entry was rejected. Capitals and spaces in it do not matter. |
| 2026-12-12 | A confirmed deposit cannot be changed or removed. A wrong one needs a correcting ledger entry, and there is no screen for that yet. |
| 2026-12-12 | One super admin can change the company bank account alone, and it shows in the audit log. Worth asking for a second person before real money comes in. |
| 2026-12-12 | Investors see a deposit as Pending once it is recorded, and as Credited once it is confirmed. They never see rejected entries or the name of the payer. |
| 2026-12-12 | One signature and one code cover everything chosen at once. Each investment still gets its own number and its own agreement PDF, which is also the receipt. |
| 2026-12-12 | The limit of 10% of yearly income counts active investments signed in the last 12 months plus the crowdfunding elsewhere that the investor declared. Qualified investors are exempt from it. A retail investor needs a declared income of GHS 450,000 to invest GHS 45,000. |
| 2026-12-12 | Operations or Finance asks for a cancellation, and another Finance person or a super admin approves it. The money goes back to the investor's balance, not to their bank. A cancelled investment no longer counts towards the cap, the income limit or the cycle target. |
| 2026-12-12 | The spec's statuses `matured` and `refunded` are left for Phase 6. A refund is the ledger entry of a cancelled investment. |
| 2026-12-12 | A plan that changes while someone is signing stops the signature, so nobody signs terms they did not see. A cycle's target cannot be set below what is already raised. |
| 2026-12-12 | Investment numbers can have gaps, because a number is taken before the agreement is written. |
| 2026-12-12 | Operations writes and publishes reports, alone. Every active investor gets one, also before their identity is approved. A published report cannot be edited. Withdrawing takes it and its messages out of the app, but not a message that is already on a phone. |
| 2026-12-12 | Messages on phones and by email never show amounts or reasons, because others can see a locked phone and email addresses are not checked. The details are in the app. Reports and reminders are not emailed. |
| 2026-12-12 | Reminders go out once a day from 9:00 Ghana time, to approved investors who can still invest the smallest plan. Closing soon: at 7 days and at 1 day. Waiting balance: after 3 days, once for each change of the balance. |
| 2026-12-12 | A message that cannot be sent is tried again for 24 hours. It stays in the app either way. |
| 2026-12-12 | Return model, from Jay: a fixed percentage, different for each plan. It is read as a percentage for the whole cycle, not for a year. At the end, everyone gets the investment back with the percentage on top. |
| 2026-12-12 | A super admin sets the percentage in a new version of the plan, so an investment keeps the one it was signed with. For investments signed before there was one, Finance enters it at the end of the cycle and the second person sees that it was entered by hand. |
| 2026-12-12 | Investors see no percentage, also not in the agreement, until a super admin turns that on under Plans and confirms that the board and the legal adviser approved it. |
| 2026-12-12 | Earnings can be calculated once a cycle is closed and no cancellation waits. Approval credits every balance, ends the investments and settles the cycle for good. A wrong calculation can only be rejected before that. |
| 2026-12-12 | Finance records a payment after sending the money. It comes off the balance at once, so it cannot be spent twice, and goes back if the second person rejects it. An approved payment cannot be changed. |
| 2026-12-12 | A payout account needs a code from the investor's phone and a check by Finance or a super admin. Until a new one is approved, payments go to the old one. |
| 2026-12-12 | Not built: an export for Finance, investors asking for a payment themselves, and payments during a cycle. Finance sees everyone with a balance under Payouts. |
| 2026-12-12 | Only Operations sees and answers support questions. Investors see answers as from Almafarms, staff see who wrote them. Someone who writes back reopens the question. |
| 2026-12-13 | Daily earnings in the app are an estimate: the return of the plan, spread evenly from signing to the cycle's expected end and rounded down. Shown only while returns are shown and the cycle has an end date. The payment itself is what Finance calculates and approves. |
