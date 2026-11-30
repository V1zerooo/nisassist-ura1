# NISAssist.URA

**NISAssist.URA** is a full-stack student feedback and request-management web application for **Nazarbayev Intellectual School in Uralsk (NIS Uralsk)**. It allows students to submit campus facility reports or school-improvement suggestions anonymously, follow progress from any device using a private tracking code, and lets authorized school moderators review, reply to, and update request statuses through a protected dashboard.

---

## Purpose of the Application

Students frequently notice maintenance issues (broken equipment, missing classroom supplies, cafeteria bottlenecks) or have practical campus ideas, but often lack a low-friction, trustworthy channel to report them and see whether action was taken. **NISAssist.URA** solves this by:

- Removing login barriers and personal name fields so students feel comfortable reporting real issues honestly.
- Giving each submission an unpredictable tracking code for private progress checks without exposing other students' reports.
- Giving school moderators a centralized, password-protected workspace to track open issues and publish official replies or rejection reasons.

---

## Main Student Features

- **Anonymous Submission (`/`):**
  - No registration, login, or student name required.
  - Five structured categories: `Equipment`, `Classroom`, `Cafeteria`, `Idea`, and `Other`.
  - Optional `Room` field (up to 60 characters) and required `Description` (up to 1,000 characters with a live character counter), validated on both client and server.
  - Displays a confirmation screen with a random tracking code (`URA-XXXX-XXXX`), one-click copy button, and direct link to the tracking page.
- **Private Single-Request Tracking (`/track`):**
  - Looks up one request at a time by tracking code (`URA-XXXX-XXXX`, case-insensitive input normalized on the server).
  - Never displays a public feed or list of other students' requests.
  - Shows current status (`New`, `In progress`, `Resolved`, `Rejected`), category, room, timestamps, moderator reply, mandatory rejection reason (when rejected), and a chronological status timeline.
- **Multilingual Interface:**
  - English (`EN`) by default with instant switching to Kazakh (`KZ`) and Russian (`RU`) across all pages.
- **Server-Side Spam Protection:**
  - Enforces a maximum of **3 submissions per device per rolling 60 minutes** on the server using an `HttpOnly` device cookie (`nis_device_id`) and an atomic PostgreSQL transaction.

---

## Moderator Dashboard Features (`/admin`)

- **Protected Authentication:**
  - Server-side password verification using `MODERATOR_PASSWORD` (constant-time SHA-256 digest comparison), or a one-time first-run `scrypt` setup if `MODERATOR_PASSWORD` is unset.
  - Issues signed `HttpOnly` session cookies (`nis_admin_session`) backed by the `admin_sessions` PostgreSQL table and revoked immediately on logout.
- **Queue Overview & Filtering:**
  - Live summary counters for `Total`, `New`, `In progress`, `Resolved`, and `Rejected`.
  - Filter tabs by status, tracking code search, and a detail inspection drawer.
- **Strict Workflow & Accountability:**
  - Enforces valid status transitions on the server: `NEW → IN_PROGRESS`, `IN_PROGRESS → RESOLVED`, and `IN_PROGRESS → REJECTED`.
  - Supports public moderator replies (up to 2,000 characters).
  - Rejecting a request requires a non-empty rejection reason (up to 1,000 characters) validated on both client and server, with a confirmation dialog before committing status updates.

---

## Technology Stack Actually Used

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `motion`
- **Backend:** Node.js (v22+), Express 4 (`express`), `cookie-parser`, `dotenv`, `tsx` (development & test runner)
- **Database:** Neon Serverless PostgreSQL (`@neondatabase/serverless`)
- **Testing & Verification:** Node.js built-in test runner (`node:test`, `node:assert/strict`) and TypeScript (`tsc --noEmit`)

*(Legacy Firebase configuration files and the unused `firebase-admin` dependency from an earlier stage remain in the repository untouched and are not used by the application runtime.)*

---

## Neon PostgreSQL Architecture

All persistence runs through `NeonRequestStore` in `server/store.ts`, using `@neondatabase/serverless` WebSocket `Pool` connections over TLS (port `443`) so interactive multi-statement transactions and row-level locking work reliably. Every SQL query uses parameterized `$1, $2, ...` bindings.

### Tables (auto-initialized inside `pg_advisory_xact_lock(286900)`)

1. **`requests`**
   - `public_code` (`TEXT PRIMARY KEY`), `category`, `description`, `room`, `status`, `moderator_reply`, `rejection_reason`, `created_at` (`TIMESTAMPTZ`), `updated_at` (`TIMESTAMPTZ`), `status_history` (`JSONB`).
2. **`rate_limits`**
   - `device_hash` (`TEXT PRIMARY KEY` — HMAC-SHA256 hash of `nis_device_id` cookie), `timestamps` (`JSONB` array of active epoch-ms timestamps within the rolling 60-minute window), `updated_at` (`TIMESTAMPTZ`).
3. **`admin_sessions`**
   - `token_hash` (`TEXT PRIMARY KEY` — SHA-256 hash of the signed session cookie), `created_at` (`TIMESTAMPTZ`), `expires_at` (`TIMESTAMPTZ`).
4. **`admin_config`**
   - `id` (`TEXT PRIMARY KEY`), `password_hash`, `salt`, `updated_at` — used only as a first-run `scrypt` fallback if `MODERATOR_PASSWORD` is not configured in server secrets.

### Key Transactional Flows

- **One-Time Seed (`seedIfEmpty()`):** Acquires `pg_advisory_xact_lock(286901)` and inserts **10 fictional test requests** (`3 NEW`, `3 IN_PROGRESS`, `2 RESOLVED`, `2 REJECTED`) once when `requests` is empty.
- **Atomic Submission + Rate Limit (`submitRequestWithRateLimit()`):** Runs `BEGIN` → `INSERT INTO rate_limits ... ON CONFLICT DO NOTHING` → `SELECT timestamps ... FOR UPDATE` → rolling 60-minute window check (`< 3`) → collision-free tracking code check → `UPDATE rate_limits` + `INSERT INTO requests` → `COMMIT`. Concurrent requests from the same device serialize at the row lock, preventing race conditions.
- **Atomic Moderator Update (`updateRequestByModerator()`):** Runs `BEGIN` → `SELECT ... FROM requests WHERE public_code = $1 FOR UPDATE` → workflow & rejection-reason validation → `UPDATE requests` → `COMMIT`.

---

## Required Environment Variables

Create a local `.env` file from `.env.example` (`.gitignore` excludes `.env*` files except `.env.example`; never commit real secrets or prefix server secrets with `VITE_`).

| Variable | Required | Placeholder / Example | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Required** | `""` | Neon PostgreSQL connection string (`postgresql://user:password@host/dbname?sslmode=require`) |
| `MODERATOR_PASSWORD` | **Required** | `""` | Secret password for `/admin` moderator sign-in |
| `SESSION_SECRET` | **Required** | `""` | 32+ byte random hex string used to sign moderator session cookies across restarts |
| `RATE_LIMIT_SECRET` | **Required** | `""` | 32+ byte random hex string used for HMAC-SHA256 hashing of device rate-limit cookies |
| `PORT` | Optional | `3000` | HTTP port Express listens on (defaults to `3000`) |
| `APP_URL` | Optional | `"MY_APP_URL"` | Public app URL injected by hosting platform |

Generate random 32-byte hex secrets locally:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Installation and Local Startup

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template and fill in your private secrets in .env
cp .env.example .env

# 3. Start the full-stack dev server (Express API + Vite middleware on http://localhost:3000)
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Testing Instructions

```bash
# Run automated unit and transactional PostgreSQL store tests (offline, 9 tests)
npm test

# Type-check all frontend, shared, and server TypeScript code
npm run lint

# Run live end-to-end verification against a Neon database (requires DATABASE_URL and MODERATOR_PASSWORD in shell env)
npm run verify:neon
```

Note: `npm test` runs offline against `InMemoryTestStore` and a transactional PostgreSQL pool test double (`tests/api.test.ts`), so it safely tests concurrency, validation, rate limiting, and session persistence without mutating live database data.

---

## Deployment Instructions

1. Build the production frontend bundle into `dist/`:
   ```bash
   npm run build
   ```
2. Configure `DATABASE_URL`, `MODERATOR_PASSWORD`, `SESSION_SECRET`, and `RATE_LIMIT_SECRET` in your hosting provider's server environment secrets (never in client-side variables), along with `NODE_ENV=production`.
3. Start the production Express server (`node server.ts`):
   ```bash
   npm start
   ```

---

## Honest AI Usage Disclosure

- **Author's Decisions, Setup & Verification:** The project concept for NIS Uralsk, product requirements, privacy rules, tracking code design, rate-limiting strategy, database migration choice (Neon Free Tier PostgreSQL), environment secret configuration, and manual verification of the live application and moderator dashboard were decided and carried out by the project author.
- **AI-Assisted Implementation:** Google AI Studio coding assistance was used to generate and refine the React/TypeScript frontend components, EN/KZ/RU translation tables, Express API routes, `NeonRequestStore` PostgreSQL implementation, automated tests (`tests/api.test.ts`, `tests/neon.verify.ts`), and technical documentation. All generated code and documentation were reviewed and verified against the running application before submission.
