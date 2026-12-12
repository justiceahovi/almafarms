# Almafarms progress

Tracks the build against [BUILD_ORDER.md](BUILD_ORDER.md). Tick items as they are done and add the date. Spec: [SPEC.md](SPEC.md)

**Last updated:** 2026-12-12
**Current phase:** Phase 1, Accounts, roles and audit (built and tested locally; and tried on an Android phone; needs an SMS provider). Phase 0 hosting items are on hold while development stays local

## Summary

| Phase | Status | Started | Done |
| --- | --- | --- | --- |
| 0. Foundation | In progress | 2026-12-12 | |
| 1. Accounts, roles and audit | In progress | 2026-12-12 | |
| 2. Investor profile and KYC | Not started | | |
| 3. Cycles, plans and deposits | Not started | | |
| 4. Allocating to plans | Not started | | |
| 5. Reports, notifications and support | Not started | | |
| 6. Earnings and payouts | Blocked: return model | | |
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

- [ ] investor_profiles, kyc_checks, documents tables
- [ ] Profile screens
- [ ] Investor type and qualified proof upload
- [ ] Encrypted document storage, expiring links
- [ ] KYC provider SDK in the app
- [ ] KYC webhook with signature check
- [ ] Admin KYC queue: approve, reject, request info
- [ ] KYC notifications
- [ ] Deposit reference issued on approval

## Phase 3: Cycles, plans and deposits

- [ ] cycles, plans, deposits, ledger_entries tables
- [ ] Admin: cycles
- [ ] Admin: plans and versioned terms
- [ ] App: Fund my account screen
- [ ] Admin: record deposit
- [ ] Two-person confirm writes ledger credit
- [ ] Unmatched deposits queue
- [ ] Balance shown in the app
- [ ] Deposit credited notification

## Phase 4: Allocating to plans

- [ ] investments table
- [ ] App: Plans screen
- [ ] App: allocate balance to one or more plans
- [ ] Agreement e-signature and PDF per investment
- [ ] Allocation endpoint with all checks and ledger lock
- [ ] App: Portfolio screen
- [ ] Admin: investments, cancel and refund
- [ ] Admin: dashboard

## Phase 5: Reports, notifications and support

- [ ] reports, notifications, support_tickets tables
- [ ] Admin: publish reports
- [ ] App: Reports screen and push
- [ ] Notification centre, push and email
- [ ] Reminder jobs
- [ ] Support tickets end to end

## Phase 6: Earnings and payouts (blocked)

- [ ] Board decision on return model, rates and maturity
- [ ] earnings, payouts, payout_accounts tables
- [ ] App: payout account
- [ ] Admin: compute and approve earnings
- [ ] Admin: record and approve payouts
- [ ] App: earnings and payout history
- [ ] Cycle close handling for uninvested balance

## Phase 7: Hardening and app store launch

- [ ] Security review and dependency audit
- [ ] Concurrency load test on allocation
- [ ] Data Protection Commission registration, privacy policy
- [ ] Store listings and finance-app documents
- [ ] EAS production builds, TestFlight, Play internal testing
- [ ] Pilot group
- [ ] Public release

## Open decisions

- [ ] Return model, rates and maturity (board)
- [ ] Licensed crowdfunding intermediary required? (legal, SEC)
- [ ] Company receiving bank account (management)
- [ ] Uninvested balance at cycle close: refund or carry over (board)
- [ ] Investment agreement text (legal)
- [ ] Sanctions and PEP screening (legal)
- [ ] KYC provider contract (management)
- [ ] Refund and cancellation policy (board)
- [ ] SMS provider and sender name for Ghana (management)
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
