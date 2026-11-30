# NISAssist.URA

**NISAssist.URA** is a full-stack anonymous student feedback and campus issue-tracking web application built for **Nazarbayev Intellectual School in Uralsk (NIS Uralsk)**. Students can report campus facility issues or improvement ideas without creating an account, track progress privately with a random tracking code, and receive official updates from school moderators through a protected dashboard.

---

## Project Overview

Students regularly spot everyday campus issues—such as faulty classroom equipment, supply shortages, or cafeteria bottlenecks—but may hesitate to report them if a tool requires personal logins or exposes submissions publicly. **NISAssist.URA** addresses this with three design principles:

- **Anonymous submission:** No student accounts, logins, or name fields.
- **Private lookup:** Each submission receives an unpredictable `URA-XXXX-XXXX` code for single-record status checks rather than a public issue feed.
- **Accountable moderation:** School staff manage requests in `/admin`, post official replies, and provide required reasons when rejecting requests.

---

## Features

### Student Experience (`/` and `/track`)
- **Anonymous Submission (`/`):** Structured categories (`Equipment`, `Classroom`, `Cafeteria`, `Idea`, `Other`), an optional `Room` field (up to 60 characters), and a required `Description` (up to 1,000 characters) validated on both client and server.
- **Instant Tracking Code:** Confirmation screen displays the generated `URA-XXXX-XXXX` code, one-click clipboard copy, and a direct link to `/track?code=...`.
- **Single-Request Tracking (`/track`):** Case-insensitive lookup by exact tracking code showing status (`New`, `In progress`, `Resolved`, `Rejected`), room, timestamps, moderator reply, rejection reason (when applicable), and chronological status history.
- **Multilingual UI:** Default English (`EN`) with instant switching to Kazakh (`KZ`) and Russian (`RU`) across all views.

### Moderator Dashboard (`/admin`)
- **Protected Access:** Server-side login using `MODERATOR_PASSWORD` (or a one-time first-run setup if unset) backed by database-persisted sessions.
- **Queue Overview & Filtering:** Live status counters (`Total`, `New`, `In progress`, `Resolved`, `Rejected`), status filter tabs, tracking-code search, and a detail inspection drawer.
- **Controlled Workflow:** Transitions follow `NEW → IN_PROGRESS → RESOLVED | REJECTED`, with support for public moderator replies (up to 2,000 characters), mandatory rejection reasons on `REJECTED`, and confirmation dialogs before saving changes.

---

## Architecture & Technology Stack

The application runs as a single-origin TypeScript service (`server.ts`) that mounts Express `/api/*` routes alongside Vite middleware in development or serves the built `dist/` bundle in production.

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`
- **Backend:** Node.js (v22+), Express 4 (`express`), `cookie-parser`, `dotenv`, `tsx`
- **Database:** Neon Serverless PostgreSQL (`@neondatabase/serverless` WebSocket `Pool`)
- **Testing & Type-Checking:** Node.js built-in test runner (`node:test`, `node:assert/strict` via `tsx --test`) and TypeScript (`tsc --noEmit`)

### Project Structure & API Surface
- `src/` — React pages (`SubmitPage`, `TrackPage`, `AdminPage`), shared UI components, `i18n.ts` (`EN`/`KZ`/`RU`), and `api.ts` client.
- `server/` — Express app (`app.ts`), crypto/cookie utilities (`security.ts`), `NeonRequestStore` (`store.ts`), and 10 fictional seed records (`seedData.ts`).
- `shared/types.ts` — Shared validation, workflow transition rules, and TypeScript interfaces.
- `tests/` — Offline API/concurrency test suite (`api.test.ts`) and live Neon verification script (`neon.verify.ts`).
- **Endpoints:** `GET /api/health`, `POST /api/requests`, `GET /api/requests/track/:code`, `GET /api/admin/session`, `POST /api/admin/setup`, `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/requests`, `PATCH /api/admin/requests/:code`.

*(Unused legacy Firebase configuration/rule files and the `firebase-admin` dependency from an earlier prototype stage remain in the repository untouched and are not used by the runtime application.)*

---

## Database

All persistence is handled by `NeonRequestStore` (`server/store.ts`) over `@neondatabase/serverless` WebSocket `Pool` connections using parameterized SQL queries (`$1, $2, ...`). On startup, `ensureSchema()` initializes four tables inside `pg_advisory_xact_lock(286900)`:

| Table | Purpose |
| --- | --- |
| `requests` | Stores submissions (`public_code` PK, `category`, `description`, `room`, `status`, `moderator_reply`, `rejection_reason`, `created_at`, `updated_at`, `status_history` `JSONB`), indexed on `created_at DESC`. |
| `rate_limits` | Tracks active submission timestamps (`timestamps` `JSONB`) per HMAC-hashed device identifier (`device_hash` PK). |
| `admin_sessions` | Persists active moderator session token hashes (`token_hash` PK, `expires_at` indexed) across server restarts. |
| `admin_config` | Stores a one-time fallback salted `scrypt` credential (`id` PK) only when `MODERATOR_PASSWORD` is not set. |

When `requests` is empty, `seedIfEmpty()` acquires `pg_advisory_xact_lock(286901)` and inserts **10 fictional sample requests** (`3 NEW`, `3 IN_PROGRESS`, `2 RESOLVED`, `2 REJECTED`).

---

## Security & Privacy

- **Tracking Codes (`URA-XXXX-XXXX`) & Privacy:** Codes are generated server-side via `crypto.randomBytes(8)` using an unambiguous 30-character alphabet (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, omitting `0/O/1/I`) and checked for uniqueness inside the submission transaction (up to 5 retries). Lookups accept only normalized `PUBLIC_CODE_REGEX` strings and return a single matching record; no public feed or student identity data is stored or exposed.
- **Moderator Authentication & Persistent Sessions:** `MODERATOR_PASSWORD` is verified server-side with SHA-256 constant-time comparison (`crypto.timingSafeEqual`); if omitted, `/api/admin/setup` allows a single fallback setup using 16-byte salted `scrypt` (64-byte key). Login issues an 8-hour `nis_admin_session` token signed with `HMAC-SHA256` (`SESSION_SECRET`), whose SHA-256 hash is stored in `admin_sessions`, checked on every `/api/admin/*` request, and deleted on logout.
- **Cookies, CSRF & Request Limits:** Device and admin cookies use `HttpOnly` and `Path=/` (`Secure; SameSite=None; Partitioned` over HTTPS/production; `SameSite=Lax` over local HTTP). Mutating `/api/*` routes (`POST`, `PATCH`, `PUT`, `DELETE`) enforce a same-origin / `X-Requested-With` guard, and JSON payloads are capped at `64kb`.
- **Atomic Rate Limiting & Race-Condition Protection:** `submitRequestWithRateLimit()` caps submissions at **3 per device per rolling 60 minutes** using an `HttpOnly` 30-day `nis_device_id` cookie HMAC-hashed with `RATE_LIMIT_SECRET`. Inside a PostgreSQL transaction (`BEGIN`), it executes `INSERT ... ON CONFLICT DO NOTHING` followed by `SELECT ... FOR UPDATE` on `rate_limits`, serializing concurrent requests from the same device before validating the rolling window, allocating the tracking code, updating timestamps, and inserting into `requests` (`COMMIT`).
- **Workflow & Rejection Enforcement:** `updateRequestByModerator()` locks the row with `SELECT ... FOR UPDATE`, restricts transitions to `NEW → IN_PROGRESS → RESOLVED | REJECTED` (locking terminal states), and rejects any `REJECTED` update lacking a non-empty `rejectionReason` (up to 1,000 characters).

---

## Getting Started

### Prerequisites
- Node.js 22+
- A Neon PostgreSQL database connection string

### Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Create a local environment file from the template
cp .env.example .env

# 3. Start Express API + Vite dev middleware on http://localhost:3000
npm run dev
```

### Environment Variables

Configure secrets in `.env` locally (ignored by `.gitignore`) or in your hosting provider's server secrets. Never expose server secrets with a `VITE_` prefix.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Required | Neon PostgreSQL connection string (`sslmode=require`) |
| `MODERATOR_PASSWORD` | Required | Password for `/admin` moderator sign-in |
| `SESSION_SECRET` | Required | 32+ byte random hex secret for signing `nis_admin_session` cookies |
| `RATE_LIMIT_SECRET` | Required | 32+ byte random hex secret for HMAC hashing of `nis_device_id` |
| `PORT` | Optional | HTTP port for Express (defaults to `3000`) |
| `NODE_ENV` | Optional | Set to `production` to serve built `dist/` static files |
| `APP_URL` | Optional | Public application URL provided by the hosting environment |

Generate random 32-byte hex secrets with Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Testing

```bash
# Run offline API, validation, concurrency, and PostgreSQL transaction tests
npm test

# Type-check client, shared, and server TypeScript code
npm run lint

# Optional: run live end-to-end verification against Neon PostgreSQL
# (requires DATABASE_URL and MODERATOR_PASSWORD in your shell environment)
npm run verify:neon
```

`npm test` executes `tests/api.test.ts` offline against `InMemoryTestStore` and a transactional PostgreSQL pool test double, verifying input validation, rate limits, concurrent burst handling, workflow state rules, and session persistence without mutating live Neon data.

---

## Deployment

1. Build the production frontend bundle into `dist/`:
   ```bash
   npm run build
   ```
2. Set `DATABASE_URL`, `MODERATOR_PASSWORD`, `SESSION_SECRET`, `RATE_LIMIT_SECRET`, and `NODE_ENV=production` in your hosting platform's server environment secrets.
3. Start the production server (`node server.ts`):
   ```bash
   npm start
   ```

---

## AI Usage Disclosure

- **AI-Assisted Implementation:** **Google AI Studio** was used to generate and iteratively refine the React/TypeScript frontend, EN/KZ/RU localization strings, Express API endpoints, `NeonRequestStore` PostgreSQL transactions, automated test suites (`tests/api.test.ts`, `tests/neon.verify.ts`), and project documentation.
- **Author's Independent Decisions & Verification:** The project author defined the NIS Uralsk product scope and privacy requirements, made the architectural and security design decisions (choosing random `URA-XXXX-XXXX` tracking codes without user registration, a rolling 3-per-hour server-side submission limit, and Neon Serverless PostgreSQL persistence), configured environment secrets, manually tested the live application and `/admin` moderator workflow, and reviewed the generated code and documentation before submission.
