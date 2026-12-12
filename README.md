# Almafarms

Investment app for AlmaCarmen farm cycles. What it does is in [SPEC.md](SPEC.md), the build plan is in [BUILD_ORDER.md](BUILD_ORDER.md) and the current state is in [PROGRESS.md](PROGRESS.md).

| Folder | What it is |
| --- | --- |
| `apps/api` | NestJS API and the background worker, with the Prisma database schema |
| `apps/admin` | Next.js staff admin |
| `apps/mobile` | Expo investor app for Android and iOS |
| `packages/shared` | Types, zod schemas, money and plan rules used by all three |
| `infra` | Caddy, backups, server setup and deploy scripts |

## Run it on your computer

Needs Node 22.12 or newer (the servers use 24), Docker, and about 10 GB of free disk space.

```sh
corepack enable
pnpm install
cp apps/api/.env.example apps/api/.env   # then fill in AUTH_SECRET, ENCRYPTION_KEY and KYC_WEBHOOK_SECRET
pnpm services:up      # Postgres on 5440, Redis on 6390
pnpm db:migrate
pnpm dev              # API on http://localhost:4000/v1/health, admin on http://localhost:3000
```

Create the first super admin. The command prints a link for setting a password. Everyone else is invited from the admin site. Staff sign in with a password alone in development (`STAFF_TWO_FACTOR=off`). Production always asks for a code from an authenticator app as well.

```sh
pnpm --filter @almafarms/api create-admin "Ama Mensah" ama@example.com
```

In other terminals:

```sh
pnpm --filter @almafarms/api dev:worker   # after the API has built once
pnpm dev:mobile                           # scan the code with a phone on the same Wi-Fi
```

No SMS is sent in development (`SMS_PROVIDER=console`). The app shows the code on the screen, and the API prints it in its log. Press `w` in the mobile terminal to open the app in a browser, where it forgets you on reload and has no fingerprint or face unlock.

Identity checks are made up in development (`KYC_PROVIDER=test`) and need the worker running. A Ghana Card number that ends in 9 fails the check, every other one passes. Only staff with the Operations role can review them, so invite one from the admin site.

Messages to phones and email are not sent in development either (`PUSH_PROVIDER=console`, `EMAIL_PROVIDER=console`). The worker prints them in its log, and investors see them in the app. A phone only gets them after these steps:

1. Create the project in an Expo account with `npx eas-cli init` in `apps/mobile`. This writes its id to `app.json`, which switches push on in the app.
2. Add the app to a Firebase project, put its `google-services.json` in `app.json` and upload the Firebase service account key to Expo.
3. Build the app again, because older builds do not contain push. Then set `PUSH_PROVIDER=expo` for the worker.

To try a deposit: a super admin enters a made-up company account under "Bank account", a Finance person records the deposit, and the super admin confirms it. The investor needs an approved identity check first.

To try investing: open a cycle under "Cycles", give an approved investor a confirmed deposit, then use Invest in the app. The signing code shows on the screen. Retail investors can invest up to 10% of the yearly income they declared.

Checks: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e` (needs `services:up`), `pnpm build`.

To install the app itself on an Android phone connected by USB, which fingerprint unlock needs:

```sh
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000
EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @almafarms/mobile exec expo run:android
```

This needs Android Studio's SDK and about 12 GB of free disk space. If space or memory is short, build in `apps/mobile/android` with `./gradlew app:assembleDebug --max-workers=2 -PreactNativeArchitectures=arm64-v8a` instead.

Change the database by editing `apps/api/prisma/schema.prisma` and running `pnpm db:migrate`. Commit the migration it writes. The end-to-end tests use their own database, `almafarms_test`, and empty it on every run.

## Access and audit rules for new code

- Every endpoint needs `@Public()`, `@Roles(...)` or `@AnyRole()`. One without any of them is refused to everybody.
- Every change calls `AuditService.record` inside the transaction that makes it. A forgotten call still leaves a `request.unlabelled` entry.
- Open a stored document only through `DocumentService`, which checks the link, who is asking, and logs it. Never put a file in a public folder.
- Never put passwords, codes, tokens or ID numbers in an audit entry. The database refuses to edit or delete entries.

## Run the full system in Docker

```sh
cp .env.example .env            # set POSTGRES_PASSWORD, AUTH_SECRET and ENCRYPTION_KEY
docker compose up -d --build --wait
docker compose exec api node dist/create-admin.js "Ama Mensah" ama@example.com
```

Then open https://admin.localhost and https://api.localhost/v1/health. The browser warns about the local test certificate. If ports 80 and 443 are taken, set `HTTP_PORT` and `HTTPS_PORT` in `.env`.

## Set up staging

1. Order a VPS with Ubuntu 24.04 or 26.04 (2 CPUs and 4 GB of memory is a sensible start).
2. Point two DNS names at it, for example `admin.staging.<domain>` and `api.staging.<domain>`.
3. Run `infra/vps/setup.sh` as its first lines explain.
4. On the server, put `.env` (from `.env.example`) in `/opt/almafarms` and run `chmod 600 .env`. Keep a copy of `ENCRYPTION_KEY` with the backup key: without it, encrypted data in a backup cannot be read.
5. In the GitHub repository, add the variable `STAGING_HOST` and, in an environment called `staging`, the secrets `STAGING_SSH_KEY` (a key made only for deploys, with its public half in the deploy user's `authorized_keys`) and `STAGING_KNOWN_HOSTS` (from `ssh-keyscan <host>`, after checking the fingerprint in the VPS console).
6. Merge to `main`. CI checks, builds and deploys, and fails if the HTTPS health check does not answer.

## Backups

Every night at 02:15 the `backup` container dumps the database, encrypts it and copies it to S3-compatible storage.

1. On your own computer run `age-keygen -o almafarms-backup.key`. Store that file in a password manager and one other safe place. Without it no backup can be read, and it must never be on the server.
2. On the server, copy `infra/backup/env.backup.example` to `/opt/almafarms/.env.backup`, fill it in and run `chmod 600` on it.
3. Set `COMPOSE_PROFILES=backup` in `.env` and run `docker compose up -d`.

Test a restore every month. It goes into a separate database, which is removed afterwards:

```sh
ssh deploy@SERVER 'cd /opt/almafarms && docker compose exec -T backup restore-test' < almafarms-backup.key
```

Add `--keep` to keep the restored database, which is the first step of a real recovery.

ID photos and proofs are copied to the same storage, under `documents`. They stay encrypted with `ENCRYPTION_KEY`, and the database restore test does not cover them. To recover, copy that folder back into the `documents` volume.

## Error tracking and uptime

Set `SENTRY_DSN` in the server's `.env` for the API and worker, the repository variable `ADMIN_SENTRY_DSN` for the admin, and `EXPO_PUBLIC_SENTRY_DSN` when building the app. Request bodies, headers, cookies and user details are switched off in all of them, because they carry passwords and identity data. Keep it that way.

Point an outside uptime monitor at `https://<api>/v1/health` and `https://<admin>/login`. The health address answers 503 when the database or Redis is down. It also shows `"worker":"down"` when background jobs have stopped, so add a keyword check for `"worker":"up"`.
