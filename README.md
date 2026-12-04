# Project Change Desk

A small multi-tenant web app for a (fictional) real-estate developer. Design uploads a revised project brief, AI identifies what changed, an authorised reviewer approves or rejects each change, and Marketing and Sales see approved changes and in-app alerts.

**Stack:** MongoDB Atlas + Mongoose, Express, React (Vite), Node.js. OpenAI is called only from the server. Zod validation, bcrypt, JWT in an HTTP-only cookie, Multer + pdf-parse for uploads, Jest + Supertest for tests.

## Contents
1. [Setup](#setup) · 2. [Environment variables](#environment-variables) · 3. [Commands](#commands) · 4. [Seed accounts](#seed-accounts) · 5. [Architecture](#architecture) · 6. [Database schema](#database-schema) · 7. [API](#api) · 8. [Security model](#security-model) · 9. [AI usage and cost](#ai-usage-and-approximate-api-cost) · 10. [Known limitations](#known-limitations) · 11. [Demo checklist](#demo-checklist) · 12. [Deployment notes](#deployment-notes)

## Setup
Requires Node 20+ and a MongoDB Atlas cluster (a replica set, which Atlas always is, so transactions work).

```bash
npm run install:all                 # installs server and client dependencies
cp server/.env.example server/.env  # then fill it in (see below)
npm run seed                        # creates organisations, users, projects, version 1
```

Run in development (two terminals):

```bash
cd server && npm run dev            # API on http://localhost:4000
cd client && npm run dev            # UI on  http://localhost:5173 (proxies /api to :4000)
```

Run as one process, the way production does (Express serves the React build):

```bash
npm run build && NODE_ENV=production npm start
```

## Environment variables
Only `server/.env.example` is committed. Real values live in `server/.env` (git-ignored) or the host's settings.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` or `production` (production makes cookies `Secure`) |
| `PORT` | API port (default 4000) |
| `MONGODB_URI` | Atlas connection string, **including the database name** |
| `JWT_SECRET` | 32+ random characters; signs session tokens |
| `OPENAI_API_KEY` | OpenAI key (server only) |
| `OPENAI_MODEL` | Model name, e.g. `gpt-5.4-mini` (never hard-coded) |
| `OPENAI_TIMEOUT_MS` | AI call timeout (default 30000) |
| `MAX_UPLOAD_MB` | Upload size limit (default 5) |
| `TRUST_PROXY_HOPS` | Proxies in front of the app (default 1; `2` when Vercel proxies to Render) |
| `SEED_PASSWORD_ALPHA_DESIGNER`, `..._ALPHA_REVIEWER`, `..._ALPHA_MARKETING`, `..._ALPHA_SALES`, `..._BETA_REVIEWER` | Seed passwords, one per user |

## Commands
| Command | What it does |
|---|---|
| `npm run seed` | Idempotent seed from `server/src/config/organisations.js` |
| `npm test` | 85 Jest tests on an in-memory MongoDB replica set (never touches Atlas; AI is mocked) |
| `npm run build` | Builds the React app into `client/dist` |
| `npm start` | Starts the API (and serves `client/dist` when it exists) |

## Seed accounts
Passwords come from the `SEED_PASSWORD_*` variables. All emails are fictional.

| User | Email | Role | Dept | Org |
|---|---|---|---|---|
| Alpha Designer | `designer@alpha.example.test` | Designer | Design | Alpha |
| Alpha Reviewer | `reviewer@alpha.example.test` | Reviewer | Management | Alpha |
| Alpha Marketing | `marketing@alpha.example.test` | Marketing | Marketing | Alpha |
| Alpha Sales | `sales@alpha.example.test` | Marketing | Sales | Alpha |
| Beta Reviewer | `reviewer@beta.example.test` | Reviewer | Management | Beta |

Alpha Sales is an addition: the AI routes buyer-facing date/price changes to "Sales", and alerts go to a department, so Sales needs a recipient.
Sample documents are in `sample-data/` (Alpha v1, Alpha v2, Beta v1; the seed loads the v1 files, you upload Alpha v2 in the demo).

## Architecture

```
 Browser (React, Vite)                       Express API (server/src)                     External
┌──────────────────────┐   same origin    ┌───────────────────────────────────┐
│ Login · Versions     │  cookie + CSRF   │ helmet · json · cookieParser      │
│ Compare · Review     │ ───────────────► │ csrfProtection (double submit)    │
│ Feed · Alerts        │                  │ requireAuth → req.user{org,role}  │
└──────────────────────┘                  │ requireRole · loadProject (org)   │
                                          │ routes → services                 │
                                          │   comparison.js ──► ai.js ────────┼──► OpenAI
                                          │   review.js (transaction)         │    (server only)
                                          └───────────────┬───────────────────┘
                                                          ▼
                                          MongoDB Atlas (Mongoose, every query has orgId)
```

- **Routes** are thin: validate input (Zod), check role and organisation, call a **service**.
- **services/comparison.js** runs the AI lifecycle (reuse, claim, run, fail, retry). **services/review.js** holds the approval transaction.
- **services/ai.js** is the only file that talks to OpenAI. **lib/aiOutput.js** validates and fact-checks what comes back.
- Tenants are **data**: `config/organisations.js` + `npm run seed`. See [Demo checklist](#demo-checklist).

## Database schema
Every tenant collection carries `orgId`, and every query filters by it.

| Collection | Fields | Notes |
|---|---|---|
| **Organisation** | name, slug, branding{primaryColor, logoText, tagline}, approvalSettings{requireComment} | |
| **User** | orgId, name, email, passwordHash, role (`DESIGNER`/`REVIEWER`/`MARKETING`), department | email unique; hash never selected by default |
| **Project** | orgId, name | unique (orgId, name) |
| **DocumentVersion** | orgId, projectId, versionNo, filename, content, uploadedBy, createdAt | **immutable**; unique (projectId, versionNo) |
| **Comparison** | orgId, projectId, fromVersionId, toVersionId, status (`PROCESSING`/`READY`/`FAILED`), error, tokenUsage{input,output}, requestedBy | unique (orgId, from, to) |
| **Change** | orgId, comparisonId, field, oldValue, newValue, oldEvidence, newEvidence, department, suggestedAction, certainty (`stated`/`inferred`/`uncertain`), status (`PENDING`/`APPROVED`/`REJECTED`) | |
| **Decision** | orgId, changeId, reviewerId, decision, comment, createdAt | **append-only** |
| **Alert** | orgId, changeId, department, read | unique (orgId, changeId, department) |

## API
| Method & path | Who | Notes |
|---|---|---|
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` | any | login is rate-limited |
| `GET /api/projects` · `GET /api/projects/:id` | any | org-scoped |
| `GET/POST /api/projects/:id/versions` | read: Designer, Reviewer · upload: Designer | multipart field `file` |
| `GET/POST /api/projects/:id/comparisons` | Designer, Reviewer | POST is rate-limited; reuses a READY result |
| `GET /api/comparisons/:id` · `POST /api/comparisons/:id/retry` | Designer, Reviewer | retry only FAILED or stale |
| `GET /api/changes?status=` | Designer, Reviewer | includes decision history |
| `POST /api/changes/:id/decision` | Reviewer | one transaction |
| `GET /api/feed` | any | approved only, plus current approved state |
| `GET /api/alerts` · `POST /api/alerts/:id/read` | any | own department only |

Errors: `401` not signed in, `403` wrong role or bad CSRF token, `404` not found **or another organisation's**, `409` already decided / not retryable, `413` file too large, `502` AI failed (record stays retryable).

## Security model
- **Identity comes from the session only.** The JWT holds just the user id; `orgId` and role are re-read from the database on every request. Nothing about org or role is read from body, query or params.
- **Tenant isolation:** every query includes `orgId`. Another organisation's record returns **404**, a wrong role returns **403**. Role is checked before lookup, lookup before input validation.
- **Cookies:** session cookie is `HttpOnly`, `SameSite=Strict`, `Secure` in production. State-changing requests also need an `X-CSRF-Token` header matching a CSRF cookie (double submit).
- **Rate limits:** login (10 / 15 min) and AI routes (20 / 15 min).
- **Uploads:** `.txt`/`.pdf` only, checked by bytes as well as name; size and text-length caps; memory only, never written to disk.
- **Secrets** are environment variables; only `.env.example` is committed. Provider errors are never returned to users or logged beyond the error type.
- **Server-side authorisation everywhere:** the UI hides buttons for convenience, but every rule is enforced (and tested) on the server.

## AI usage and approximate API cost
**How it works.** `POST …/comparisons` sends the full text of two versions to the model with OpenAI structured output (strict JSON schema). The reply is parsed and validated with Zod (unknown keys rejected). Each evidence quote must exist verbatim (whitespace-insensitive) in its own version; otherwise the change is saved as `uncertain`. The model name comes from `OPENAI_MODEL`. The call has a timeout (`OPENAI_TIMEOUT_MS`) and **no automatic retries**.

**Prompt-injection handling.** Instructions live only in the system message and state that the documents are data. Document text sits in the user message between markers carrying a random per-call token. Output is schema-validated and cannot trigger any action by itself: a human reviewer approves every change.

**Failure handling.** Timeouts, invalid output, refusals and provider errors save the comparison as `FAILED` with a safe message; nothing partial is stored; **Retry** re-runs it. A READY result is reused, so repeats cost nothing.

**Cost.** Measured with `gpt-5.4-mini` on the Alpha sample (v1 → v2, about 150 characters each): **513 input and 214 output tokens, ~2.3 s**. Cost = input tokens × input price + output tokens × output price. I have not looked up current prices, so check OpenAI's pricing page for your model. As an upper-bound illustration only, at a hypothetical $5 per million input and $20 per million output tokens, one such comparison would cost under **$0.01**. Real briefs are longer; a 10,000-token brief compared against another is roughly 20,000 input tokens per comparison. Each comparison's token usage is stored on the `Comparison` record and shown in the UI.

## Known limitations
- **Not yet deployed or load tested;** demo is intended for a handful of users.
- **Immutability of versions and decisions is enforced in application code.** Someone with direct database access could still edit them; a restricted production database user would close this.
- **PDF support is text-based only** (no OCR). Complex layouts may extract in an odd order. Scanned PDFs are rejected.
- **Comparisons run inside the request** (about 2–10 s). A background queue would be better at scale.
- **A rejected change cannot be re-decided,** by design (only PENDING changes can be decided). To correct a mistake, upload a fixed version and compare again.
- **Uncertain changes need an explicit confirmation to approve** (enforced by the server); any reviewer in the organisation can approve.
- **Notifications are in-app only:** a badge on the tab (polled every 30 s) plus the Alerts screen. No email, WhatsApp or push, by requirement.
- **"Current approved state"** picks, per project field, the change from the newest version (version numbers are assigned in upload order), then the latest approval.
- **Alerts go to one department per change** (the department the AI picks). Users see alerts for their own department only.
- **Login is exempt from CSRF** (no session to protect) and rate-limited instead. The CSRF token is not signed, which is acceptable alongside `SameSite=Strict`.
- **No UI automated tests;** the API is covered by tests, the UI was checked manually.
- **Seed never overwrites** existing users or versions, so changing a seed password later does not update an existing account.
- **The department list is fixed** (`Marketing`, `Sales`) in `constants.js`.

## Demo checklist
- **Alpha comparison shows three changes.** Log in as the Designer, upload `sample-data/alpha-project-a-v2.txt`, compare v1 → v2: facade, clubhouse area, opening date.
- **Beta Reviewer is denied Alpha's project, by URL and API.** Signed in as Beta, `GET /api/projects/<alpha project id>` returns `404`, and Alpha's versions, comparisons, changes, feed and alerts are all empty or `404` (covered by `access.test.js`, `review.test.js`).
- **A non-reviewer's approval fails.** Marketing, Sales or Designer posting `/api/changes/:id/decision` gets `403`, and nothing changes.
- **A forced AI timeout can be retried.** Set `OPENAI_TIMEOUT_MS=1`, restart, compare a new pair → `FAILED: timed out`. Set it back to `30000`, restart, click **Retry** → `READY`.
- **Add a status filter or validation rule yourself.** Status filter: `listQuery` in `server/src/routes/changes.js` (and the filter buttons in `client/src/pages/Review.jsx`). Upload rule: `extractText` in `server/src/lib/extractText.js`. Decision rule: `decisionSchema` in `routes/changes.js`.
- **How 100 organisations share one codebase.** One deployment, one database. Every tenant document carries `orgId`, which comes from the verified session and is added to every query. A tenant is a config entry plus `npm run seed`: name, branding (the UI re-colours itself from it), approval settings, projects and users. No code is copied. Cost of adding an organisation is one config block; isolation is enforced centrally (`requireAuth`, `loadProject`) and tested.

## Deployment notes
Frontend on **Vercel**, backend on **Render** (Docker). *Status: being deployed; this section describes the setup.*

**Why Vercel proxies `/api`.** The session cookie is `SameSite=Strict` and CSRF uses a cookie the page must read, so the browser must see **one origin**. `client/vercel.json` rewrites `/api/*` to the Render service. The browser only ever talks to the Vercel domain; Vercel forwards API calls (including `Set-Cookie`) to Render. The Render URL also serves the full app on its own as a fallback.

1. **Backend (Render):** New Web Service from the GitHub repo, runtime **Docker**, health check path `/api/health`. Environment variables: `MONGODB_URI` (demo database), `JWT_SECRET` (fresh, 32+ chars), `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_TIMEOUT_MS`, `MAX_UPLOAD_MB`, `TRUST_PROXY_HOPS=2`. Render provides `PORT`.
2. **Seed once** against the demo database from a trusted machine, with strong passwords passed as environment variables (`npm run seed`).
3. **Frontend (Vercel):** import the repo, **Root Directory `client`**, framework Vite. Put the Render URL in `client/vercel.json`.
4. **Atlas:** a database user limited to the demo database; network access open (`0.0.0.0/0`) because Render and Vercel have no fixed IPs, so rely on the strong DB password.
5. **Restricted temporary demo:** seeded fictional accounts only, a low spend limit on the OpenAI key, a stated expiry; delete the services and rotate the key afterwards.
6. **Free-tier note:** a sleeping Render service takes about a minute to wake. Open `/api/health` before a demo.
