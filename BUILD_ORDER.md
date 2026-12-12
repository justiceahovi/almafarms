# Almafarms build order

The order to build the Almafarms investment app, based on [SPEC.md](SPEC.md)

**Stack:** React Native (Expo) investor apps, Next.js staff admin, NestJS API, Postgres, Redis job queue. Everything is TypeScript in one monorepo, deployed with Docker on one VPS.

**Core flow:** the investor passes KYC, pays by bank transfer quoting their reference, staff record and confirm the deposit (two people), the balance is credited, and the investor allocates it to one or more plans. The cap is GHS 100,000 per investor per cycle.

Each phase ends with something that works end to end and can be demonstrated. Do not start a phase until the one before it meets its exit criteria, unless the phase notes say otherwise.

---

## Phase 0: Foundation

**Goal:** an empty but deployable system: a repo, CI and a running VPS.

1. Create the monorepo (pnpm workspaces + Turborepo): `apps/api`, `apps/admin`, `apps/mobile`, `packages/shared`.
2. Set up shared tooling: TypeScript strict mode, ESLint, Prettier, zod in `packages/shared`.
3. NestJS skeleton: config module, health endpoint, Postgres via Prisma (or TypeORM), migrations, Redis + BullMQ worker process.
4. Next.js admin skeleton with a login page placeholder.
5. Expo app skeleton with navigation and tabs (Home, Invest, Portfolio, Reports, Profile).
6. Docker Compose: api, worker, admin, postgres, redis, reverse proxy (Caddy) with TLS.
7. Provision the VPS: firewall (80, 443, key-only SSH), automatic security updates, domain and DNS.
8. CI (GitHub Actions): lint, type check, tests, build images, deploy to staging.
9. Nightly encrypted Postgres backup to offsite object storage, with one test restore.
10. Error tracking (Sentry) and uptime monitoring.

**Exit:** `staging` URL serves the admin and API health check over HTTPS, CI deploys on merge, and a backup has been restored once.

---

## Phase 1: Accounts, roles and audit

**Goal:** investors and staff can sign in securely, and every change is logged.

1. Data: `users`, `audit_log`, `settings`.
2. Investor sign-up: phone + SMS one-time code, email, password (argon2), accept terms.
3. Sign-in, refresh token rotation, sign-out of all devices, password reset.
4. Biometric unlock in the app after first sign-in.
5. Staff accounts by invite only, mandatory two-factor sign-in (TOTP).
6. Roles: investor, ops, finance, super_admin. Role guards on every admin endpoint.
7. Audit log interceptor: actor, action, entity, before/after, IP, time. Append-only.
8. Admin: staff and roles screen, audit log viewer.

**Exit:** an investor can register on a phone, staff can sign in with 2FA, and both actions appear in the audit log.

---

## Phase 2: Investor profile and KYC

**Goal:** no one can invest until their identity is verified and approved.

1. Data: `investor_profiles` (incl. unique `deposit_reference`), `kyc_checks`, `documents`.
2. Profile screens: personal details, address, occupation, annual income, source of funds, next of kin.
3. Investor type: retail or qualified, with proof upload for qualified.
4. Encrypted document storage with signed, expiring links.
5. KYC provider integration (Smile ID suggested): Ghana Card number, ID photo, selfie liveness via SDK.
6. Provider webhook with signature check, result stored on `kyc_checks`.
7. Admin KYC queue: view result and documents, approve, reject with reason, request more info.
8. Notifications to the investor on each KYC outcome (push + in-app).
9. Generate a personal deposit reference on approval (e.g. ALM-000123).

**Exit:** an investor completes KYC on a phone, staff approve it in the admin, and the investor sees "approved" plus their deposit reference.

**Depends on:** KYC provider account (sandbox is enough to build; contract needed before live).

---

## Phase 3: Cycles, plans and deposits

**Goal:** money that arrives in the bank becomes a confirmed balance in the app.

1. Data: `cycles`, `plans`, `deposits`, `ledger_entries`.
2. Admin: create and open/close cycles with dates and target (default GHS 6,300,000).
3. Admin: manage the five plans (Starter 10k, Growth 25k, Premium 50k, Executive 75k, Strategic 100k), versioned terms text and risk notice.
4. App "Fund my account" screen: company bank details, personal reference, optional receipt upload, list of deposits.
5. Admin deposits: record a deposit (investor, amount, date, payer, bank reference, receipt).
6. Second staff member confirms. On confirm, write a ledger credit in one transaction. Same person cannot record and confirm.
7. Unmatched deposits queue and resolve-to-investor action.
8. Balance = sum of ledger entries. Shown on Home and Fund screens.
9. Notification: "Deposit credited, balance GHS X".

**Exit:** a test transfer is recorded by one staff member, confirmed by another, and the investor's balance updates in the app.

---

## Phase 4: Allocating to plans

**Goal:** investors turn their balance into one or more active investments.

1. Data: `investments`.
2. App Plans screen: eligible plans, what the balance covers, cycle status.
3. Allocation screen: pick one or more plans (same plan more than once allowed), see total vs balance.
4. Agreement per investment: show terms version and risk statement, e-sign with typed name + one-time code, generate agreement PDF.
5. API allocation endpoint, in one transaction with a row lock on the investor's ledger:
    - KYC approved, cycle open, cycle target not exceeded
    - total for this investor in this cycle stays at or below GHS 100,000 (setting)
    - retail investors: total in the last 12 months stays at or below 10% of declared income (setting)
    - balance covers the total
    - then debit the ledger and create active investments
6. Portfolio screen: investments by cycle, agreements and receipts.
7. Admin investments list with filters, view agreement, cancel or refund with approval (writes a ledger refund).
8. Admin dashboard: raised vs target, investors by plan, KYC queue, deposits awaiting confirmation, uninvested balances.

**Exit:** an investor with a GHS 50,000 balance buys a Growth plan and two Starter plans, an attempt above the cap is refused, and the admin dashboard totals match.

This is the first release that can go live, once the legal items in the spec's open items are cleared.

---

## Phase 5: Reports, notifications and support

**Goal:** investors stay informed and can raise issues.

1. Data: `reports`, `notifications`, `support_tickets`.
2. Admin: publish performance reports (text + PDF) per cycle.
3. App Reports screen and push notification on new report.
4. Notification centre in the app, push via Expo push service, email for key events.
5. Reminder job: balance not yet invested, cycle closing soon.
6. Support: investor submits a question or complaint, staff reply in the admin, status tracked.

**Exit:** a report published in the admin reaches every investor's phone, and a complaint can be raised and answered end to end.

---

## Phase 6: Earnings and payouts

**Return model:** a fixed percentage for the whole cycle, different for each plan. The board still has to set the percentages.

1. Data: `earnings`, `payouts`, `payout_accounts`.
2. App: add and verify payout account (MoMo or bank). Changes require re-verification.
3. Admin: compute earnings per cycle using the approved method, with the calculation stored.
4. Two-person approval of earnings.
5. Finance pays outside the app, records each payout, second person approves.
6. App: earnings statements and payout history.
7. Cycle close: handle uninvested balances (refund or carry over, per board decision).

**Exit:** a test cycle is closed, earnings are calculated and approved, and payouts are recorded and visible to investors.

---

## Phase 7: Hardening and app store launch

1. Security review: dependency audit, OWASP checks on the API, pen test if budget allows.
2. Load test the allocation endpoint for concurrent requests on the same balance.
3. Data Protection Commission registration and privacy policy in the app.
4. Store listings, screenshots, privacy labels. Prepare company and regulatory documents for Apple and Google finance-app review.
5. Production builds via EAS, TestFlight and Play internal testing.
6. Pilot with a small group of investors, then public release.

**Exit:** the apps are live in both stores and the pilot group has completed a full deposit-to-investment cycle.

---

## Decisions still open

| Item | Blocks |
| --- | --- |
| Return of each plan in %, and how long a cycle lasts | Phase 6 go-live |
| Licensed crowdfunding intermediary required? | Go-live of Phase 4 |
| Company receiving bank account | Phase 3 go-live |
| Uninvested balance at cycle close: refund or carry over | Phase 6 cycle close |
| Investment agreement text | Phase 4 go-live |
| Sanctions and PEP screening | Phase 2 go-live |
| KYC provider contract | Phase 2 go-live |
| Refund and cancellation policy | Phase 4 refunds |
