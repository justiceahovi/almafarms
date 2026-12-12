# Almafarms investment app spec

Dec 12, 2026

## Overview

Almafarms lets individuals in Ghana invest in fixed plans each annual cycle to fund the expansion of an AlmaCarmen crop farm (maize, sorghum, soybeans, yam). The fundraising target is GHS 6,300,000 per cycle. Source: the board business case and investment proposal (draft).

**Users**

| Role | Uses | What they do |
| --- | --- | --- |
| Investor | Android and iOS app | Sign up, verify identity, pay by bank transfer, allocate their credited balance to one or more plans, sign agreements, follow reports and earnings |
| Operations staff | Web admin | Review KYC, record and confirm offline payments, manage cycles and plans, publish reports |
| Finance | Web admin | Reconcile payments, run earnings and payouts, export statements |
| Super admin | Web admin | Manage staff accounts, roles, settings and the audit log |

**Agreed stack**

- Investor apps: React Native with Expo (one TypeScript codebase for Android and iOS)
- Staff admin: Next.js (React) web app
- API: NestJS (TypeScript) with Postgres, with shared types and validation in a monorepo
- Hosting: one VPS running Docker (API, admin, Postgres, job worker, reverse proxy with TLS)
- Payments: made outside the app by bank transfer, recorded by staff and credited to the investor's balance in the app. Suggested KYC service: Smile ID for Ghana Card checks (to confirm)

## Investment plan rules

Each verified investor can hold several investments in one annual cycle, each in one of five fixed plans. The API enforces every rule below, not only the app.

| Plan | Contribution (GHS) |
| --- | --- |
| Starter | 10,000 |
| Growth | 25,000 |
| Premium | 50,000 |
| Executive | 75,000 |
| Strategic | 100,000 |

1. An investor may make more than one investment in a cycle, in the same plan or different plans. Each one is its own record with its own agreement.
2. An investor's total across all investments in one cycle cannot exceed GHS 100,000. This is an admin setting.
3. A plan's amount is fixed: the investor cannot enter a custom amount.
4. Investing requires approved KYC and a signed agreement for that investment.
5. Cycles have open and close dates. Investments are accepted only while a cycle is open and below its target (GHS 6,300,000 by default).
6. Retail investors must declare their annual income. The total of all their investments in the last 12 months must not exceed 10% of it, counting other crowdfunding they declare (SEC 2024 guidelines). Qualified investors are exempt once staff verify them.
7. Investments are paid from the investor's available balance, which comes only from deposits that staff have confirmed. An investor can choose plans only up to that balance, and each investment becomes active as soon as it is made.
8. Plans, amounts and cycle targets are editable by admins. Each change is logged and never affects an investment already made.

## Investor app screens

The Expo app has five tabs after sign-in: Home, Invest, Portfolio, Reports and Profile.

| Screen | Purpose |
| --- | --- |
| Welcome and sign-up | Phone number with SMS one-time code, email, password, accept terms |
| Sign-in | Password or biometrics (Face ID or fingerprint) after first sign-in |
| Verify identity | Ghana Card number, ID photo, selfie liveness check, then status: pending, approved or rejected |
| Investor profile | Name, date of birth, address, occupation, annual income, source of funds, next of kin, payout account (MoMo or bank) |
| Investor type | Retail or qualified, with income declaration and proof upload for qualified |
| Home | Current cycle status, available balance, my investments, latest report, notices |
| Plans | The five plans with amount, terms and risk notice. Shows which plans the investor is eligible for and can cover from their balance |
| Plan detail and agreement | Pick one or more plans (several of the same plan allowed) up to the available balance, review full terms and risk statement, e-sign each agreement by typed name plus one-time code |
| Fund my account | No payment in the app. Shows the company's bank details and the investor's personal deposit reference to quote. Optional receipt upload. Lists deposits as pending or credited, and the available balance |
| Portfolio | Investments by cycle, status, receipts and agreement PDFs |
| Earnings and payouts | Earnings statements and payout history (a statement for each cycle) |
| Reports | Farm performance reports and updates, as PDF and in-app posts |
| Notifications | Push and in-app: KYC result, deposit credited, balance not yet invested, new report, payout sent |
| Support | Submit a complaint or question and track replies |
| Profile and security | Edit details, change payout account (re-verified), change password, sign out of devices, delete account request |

## Admin screens

The Next.js admin is for staff only. Access depends on role, and every write is recorded in the audit log.

| Screen | Roles | Purpose |
| --- | --- | --- |
| Dashboard | All | Amount raised vs target, investors by plan, KYC queue size, deposits awaiting confirmation, uninvested balances |
| Investors | Ops, Finance | Search, view profile, documents, investments, notes, suspend account |
| KYC review | Ops | Queue of submissions with provider result. Approve, reject with reason, or request more info |
| Cycles | Super admin | Create cycle, set dates and target, open and close |
| Plans | Super admin | Edit names, amounts, terms text, risk notice, active or inactive |
| Investments | Ops, Finance | List, filter by status, view agreement and payment, cancel or refund with approval |
| Deposits | Finance | Record a bank deposit against an investor (amount, date, payer, bank reference, receipt). A second staff member confirms it, which credits the investor's balance. Unmatched deposits queue. Monthly reconciliation against bank statements |
| Earnings and payouts | Finance | Compute earnings for a cycle (a fixed percentage for each plan), approve by two people, record payouts made, export |
| Reports | Ops | Publish performance reports and updates to investors |
| Support | Ops | Complaints and questions inbox with status and replies |
| Staff and roles | Super admin | Invite staff, assign roles, enforce two-factor sign-in |
| Audit log | Super admin | Read-only list of who changed what and when |

## KYC flow

No one can invest until a provider check passes and a staff member approves it. The suggested provider is Smile ID, which supports Ghana Card checks ([Smile ID Ghana](https://usesmileid.com/countries/ghana)).

1. The investor enters their Ghana Card number and profile details in the app.
2. The app captures the ID card photo and a selfie with the provider's SDK.
3. The API sends the job to the provider and stores the job id. KYC status becomes **pending**.
4. The provider calls the API webhook with the result: ID match, face match, liveness. The API verifies the webhook signature.
5. The case appears in the admin KYC queue with the provider result.
6. A staff member approves, rejects with a reason, or asks for more information.
   1. Approved: the investor can pick a plan.
   2. Rejected or more info: the investor is notified and can resubmit.
7. Every step is written to the audit log. Documents are stored encrypted, with links that expire.

Open: sanctions and PEP screening may also be needed. Confirm with the legal adviser.

## Funding and investing flow

Investors pay by bank transfer outside the app. Staff record the deposit, a second staff member confirms it, and the amount becomes the investor's available balance. The investor then allocates that balance to one or more plans in the app.

1. Each investor gets a personal deposit reference, for example ALM-000123. The app shows it with the company's bank details.
2. The investor transfers money at their bank, quoting the reference, and can upload the receipt in the app.
3. Finance matches the transfer on the bank statement and records a deposit in the admin: investor, amount, date, payer name, bank reference and receipt.
4. A second staff member confirms it. The API writes a credit to the investor's ledger in one transaction, and the investor is notified of their new available balance.
5. In the app, the investor picks one or more plans whose total fits the balance. For example, a GHS 50,000 balance could fund one Growth plan (25,000) and two Starter plans (20,000), leaving GHS 5,000.
6. The investor signs an agreement for each plan. The API debits the ledger and creates the active investments in one transaction. It rejects the request if the balance is too low or a limit would be exceeded.
7. Uninvested balance stays on the account for later use in the same cycle. What happens to it when the cycle closes (refund or carry over) is open.
8. A deposit that can't be matched to an investor stays in an unmatched queue until Finance resolves it. Each month, Finance reconciles confirmed deposits against bank statements.

Payouts follow the same pattern: Finance pays outside the app, records the payout, and a second person approves it. Automating payouts through a payment provider can come later if the board wants it.

Open: if the SEC requires a licensed crowdfunding intermediary, the receiving account may have to be the intermediary's. That changes only the instructions shown, not the flow.

## Data model

There are 17 core Postgres tables. Money is stored as integer pesewas, never as floats. An investor's balance is the sum of their ledger entries, never a field anyone can edit. Financial rows are never hard-deleted.

| Table | Key fields | Notes |
| --- | --- | --- |
| users | id, phone, email, password\_hash, role, status, 2fa\_secret | Investors and staff. Role: investor, ops, finance, super\_admin |
| investor\_profiles | user\_id, full\_name, dob, address, occupation, annual\_income, source\_of\_funds, investor\_type, next\_of\_kin, deposit\_reference | Income drives the 10% check. Unique deposit\_reference |
| kyc\_checks | id, user\_id, provider, provider\_job\_id, ghana\_card\_no (encrypted), result, status, reviewed\_by, reason | Status: pending, approved, rejected, more\_info |
| documents | id, owner\_id, kind, storage\_key, sha256 | ID images, proofs, agreements, receipts |
| cycles | id, name, opens\_at, closes\_at, target\_pesewas, status | Status: draft, open, closed, settled |
| plans | id, name, amount\_pesewas, terms\_version, risk\_notice, active | The five plans, versioned terms |
| deposits | id, investor\_id (null if unmatched), amount\_pesewas, paid\_at, payer\_name, bank\_reference, receipt\_doc\_id, recorded\_by, confirmed\_by, status | Status: recorded, confirmed, unmatched, rejected |
| ledger\_entries | id, investor\_id, type, amount\_pesewas, deposit\_id, investment\_id, created\_by, at | Append-only. Type: deposit (credit), investment (debit), refund, adjustment |
| investments | id, investor\_id, cycle\_id, plan\_id, amount\_pesewas, status, agreement\_doc\_id, signed\_at | Many per investor per cycle. Status: active, matured, cancelled, refunded |
| payout\_accounts | id, user\_id, type, network, number, verified\_at | MoMo or bank |
| earnings | id, investment\_id, period, amount\_pesewas, method, calculated\_by, approved\_by | A fixed percentage for each plan, for the whole cycle |
| payouts | id, earnings\_id, payout\_account\_id, amount\_pesewas, txn\_reference, paid\_at, status, approved\_by\_1, approved\_by\_2 | Two-person approval |
| reports | id, cycle\_id, title, body, pdf\_doc\_id, published\_at | Performance reports |
| notifications | id, user\_id, kind, payload, read\_at | Push and in-app |
| support\_tickets | id, user\_id, subject, status, messages | Complaints and disputes |
| audit\_log | id, actor\_id, action, entity, entity\_id, before, after, ip, at | Append-only |
| settings | key, value | Holds values such as the retail limit of 10%, which can change if regulations do |

## API and architecture

Everything runs as Docker containers on one VPS behind a TLS proxy. The NestJS API is the only service that touches the database or the KYC provider.

```
            Investor app (Expo)              Staff (browser, 2FA)
                    |                                 |
   +----------------v---------------------------------v---------------+
   |  VPS, Docker Compose                                             |
   |                Reverse proxy with TLS (Caddy)                    |
   |                  |                       |                       |
   |           Next.js admin  ---->   NestJS API        Job worker    |
   |                                  |        |            |         |
   |                              Postgres   Redis <--------+         |
   +------------------------------------------------------------------+
        |               |                  |                 |
    Monitoring       Smile ID         Notifications     Object storage
  (errors, uptime)  (Ghana Card KYC)  (push, SMS, email) (documents, backups)
```

Smile ID sends KYC results back to the API by webhook. The worker sends reminders and notifications and copies documents and backups to offsite storage. No payment provider is connected, because payments happen outside the app.

**Repository:** one TypeScript monorepo with apps/mobile (Expo), apps/admin (Next.js), apps/api (NestJS) and packages/shared (types, zod schemas, plan rules).

**Main API groups (REST, versioned under /v1)**

- auth: sign-up, one-time code, sign-in, refresh, sign-out, staff two-factor
- me: profile, investor type, payout accounts
- kyc: start check, provider webhook, status
- cycles and plans: current cycle, eligible plans
- investments: allocate balance to one or more plans, sign agreements, list
- funding: deposit reference, receipt upload, balance and ledger (staff record and confirm deposits under admin)
- earnings, payouts, reports, notifications, support
- admin/\*: the staff endpoints behind role checks

## Security and compliance

The app holds investor money flows and national ID data, so these controls are part of the first release, not added later.

- **Accounts:** passwords hashed with argon2. Investors confirm their phone with a one-time code. Staff must use two-factor sign-in. Short-lived access tokens with refresh token rotation.
- **Data:** Ghana Card numbers and ID images encrypted at rest. TLS everywhere. Document links signed and expiring.
- **Money:** amounts are integers. Status changes happen in database transactions. Every deposit and payout needs a second staff member to confirm it. Balances come only from the append-only ledger. Allocations lock the investor's ledger, so two requests at once can't spend the same balance. The financial tables are append-only.
- **Audit:** every staff action and status change goes to the audit log with before and after values.
- **Server:** firewall with only ports 80, 443 and SSH (key only) open. Automatic security updates. Nightly encrypted backups offsite, with a restore tested every month.
- **Monitoring:** error tracking (for example Sentry) and uptime alerts.
- **Law and regulation:** Ghana Data Protection Act 2012 (register with the Data Protection Commission), SEC 2024 crowdfunding guidelines, and AML/KYC rules. The app must not advertise a return until the board and legal advisers approve it.
- **App stores:** investment apps get extra review. Expect to provide company documents and regulatory status to Apple and Google.

## Open items and release phases

The board and legal advisers must settle these items before real money comes in.

| Open item | Who decides | What it blocks |
| --- | --- | --- |
| Approval of the return model: a fixed percentage for each plan, for the whole cycle | Board | Earnings calculation, statements, payout schedule |
| Return rates, maturity periods and risk class per plan | Board, financial adviser | Plan terms text, earnings |
| Whether a licensed crowdfunding intermediary is required | Legal adviser, SEC | Receiving account, sign-up wording |
| Company receiving bank account, and what happens to uninvested balance when a cycle closes (refund or carry over) | Management, board | Funding screen, cycle close |
| Investment agreement text | Legal adviser | E-signature step |
| Sanctions and PEP screening | Legal adviser | KYC provider choice and setup |
| KYC provider contract (Smile ID or other) | Management | Live KYC |
| Refund and cancellation policy | Board | Refund flow |

**Release phases**

1. **Foundation:** monorepo, VPS, CI, auth, staff roles, audit log.
2. **Onboarding:** sign-up, profile, KYC with admin review.
3. **Invest:** cycles, plans, agreement, deposit recording and confirmation, balances, allocating to plans, admin dashboard. This is the first release that can go live once the legal items are cleared.
4. **Reporting:** reports, notifications, support inbox.
5. **Earnings and payouts:** built once the return model is approved.
6. **App store launch:** store listings, review, pilot with a small group of investors.
