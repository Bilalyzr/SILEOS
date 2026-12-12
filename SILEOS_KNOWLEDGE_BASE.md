# SILEOS Knowledge Base

Living document for developers working on SILEOS (the SashaInfinity learning platform). Read this first, then the module sections you touch.

**Maintenance rule:** whenever a feature, bug fix, config change or architecture change lands, update the relevant section here in the same commit. Record the date of the change in the changelog at the bottom.

---

## 1. Project overview

SILEOS is a learning management system with several product areas on one codebase:

- **Learning:** courses, lessons, quizzes, assignments, progress, certificates, labs (browser labs, virtual labs, 3D models), coding challenges, live classes and recordings.
- **Commerce:** cart, checkout, coupons, bundles, memberships, Razorpay payments, invoices.
- **Company and career:** company dashboards, internships, candidate profiles.
- **Campus OS:** admissions, tuition and fee collection, exams, transport, hostel, staff, parent portal, WhatsApp and mail messaging.
- **Content:** Tamil-language category pages (Meiporul, Seyappaduporul, Utporul), blog, content libraries, Hall of Fame.
- **Admin and superadmin tools:** course studio, certificate designer, analytics, AI layer, gradebook.

Roles: Student, Instructor, Admin, Company, CompanyManager, plus superadmin.

### Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, TypeScript, React Router 6, Zustand, TanStack Query, Axios, framer-motion, three.js 0.183 |
| Backend | Python, FastAPI 0.104, SQLAlchemy 2, Pydantic, uvicorn (4 workers in dev), Redis, Sentry |
| Database | PostgreSQL. Schema is created by `create_all` at backend startup; SQL files live in `backend/migrations/` |
| Queues and background work | `recording-worker` (runs background loops), `code-judge-worker` (Judge0 sandbox, opt-in profile `coding`) |
| Video | `streaming-service` (yt-dlp proxy on port 8001), Bunny CDN, Jitsi for live classes |
| Edge | Nginx reverse proxy, Cloudflare in front, Let's Encrypt certificates on the host |
| Deployment | Docker Compose; GitHub Actions self-hosted runner on the VPS |

---

## 2. Architecture

### 2.1 Runtime topology

```mermaid
flowchart LR
  U[Browser] --> CF[Cloudflare]
  CF --> HN[Host nginx<br/>TLS vhost]
  HN --> EN[Edge nginx container<br/>127.0.0.1:4100]
  EN -->|/| FE[frontend container<br/>static Vite build]
  EN -->|/api/v1/*, /health, /uploads| BE[backend container<br/>FastAPI + uvicorn x4]
  EN -->|/api/v1/stream/*| SS[streaming-service :8001]
  BE --> PG[(PostgreSQL)]
  BE --> RD[(Redis)]
  RW[recording-worker] --> PG
  RW --> RD
  CJ[code-judge-worker] --> PG
  CJ --> J0[Judge0 sandbox]
  BE --> EXT[Razorpay, Bunny, SMTP,<br/>Google/LinkedIn OAuth, Jitsi]
```

Production nginx (`nginx/conf.d/default.production.conf`) routes `/api/v1/stream/` straight to the streaming service on port 8001. The dev edge (`nginx/conf.d/default.conf`, `nginx/conf.d.local/default.conf`) sends `/` to the frontend container on port 3000 and `/api/v1/` to the backend.

### 2.2 Request lifecycle

1. The browser loads the SPA from nginx. Hashed `/assets/*` files are cached long-term; `*.html` is not cached.
2. The SPA calls `/api/v1/...` through the Axios instance in `frontend/src/api/axios.ts`. It attaches the access token and refreshes it on 401.
3. nginx proxies to the backend. `main.py` runs security middleware (rate limits, security headers, request logging, optional IP allow-list), then CORS, then the router.
4. The router validates input with Pydantic schemas, authenticates through `core/security.py` and `routers/auth.py`, and calls a service in `services/`.
5. Services use SQLAlchemy sessions from `core/database.py` and Redis via `core/redis.py`.
6. Media: uploads go to `./uploads` (served at `/uploads`), certificates to `./certificates` (served at `/certificate-files`). Video goes through the streaming service or Bunny signed URLs.

### 2.3 Repository layout

```
sileos-dev/                     project root (this folder)
├── backend/
│   ├── app/
│   │   ├── main.py             REAL entry point; registers ~116 routers
│   │   ├── core/               config, database, redis, security, TOTP, uploads, middleware
│   │   ├── routers/            HTTP endpoints, one module per feature (~140 files)
│   │   ├── services/           business logic called by routers (~100 files)
│   │   ├── models/             SQLAlchemy models (~79 files)
│   │   ├── schemas/            Pydantic request and response models
│   │   ├── workers/            runtime.py (scheduler), recording_lessons.py
│   │   ├── api/v1/             certificate verification (public)
│   │   ├── migration/          legacy data migration helpers
│   │   └── seed_data*.py       demo data
│   ├── migrations/             hand-written SQL migrations
│   ├── alembic/                upstream reference only (not used at runtime)
│   ├── tests/                  pytest suite (~140 test files)
│   └── requirements*.txt
├── frontend/
│   ├── src/
│   │   ├── App.tsx             route table
│   │   ├── pages/              route-level components (admin/, instructor/, student/, company/, superadmin/, parent/, spoc/ …)
│   │   ├── components/         feature folders: auth/gateway, sympho, labs, campus, ui, layout …
│   │   ├── api/                one module per backend area, plus axios.ts
│   │   ├── store/              Zustand stores (auth, cart, course, quiz)
│   │   ├── hooks/ utils/ lib/ types/ config/ styles/
│   │   └── offline/            offline support
│   ├── public/                 static assets, models/ar/*.glb (3D models), vendor/
│   └── vite.config.js          Vite config is JavaScript, not TypeScript
├── streaming-service/          video_streaming.py: yt-dlp proxy with range requests
├── code-judge-worker/          worker.py: runs learner code through Judge0
├── nginx/                      nginx.conf, conf.d/, conf.d.local/ (dev edge)
├── deploy/                     CI/CD scripts, production compose, runner bootstrap
├── .github/workflows/deploy.yml
├── docker-compose.yml          base dev stack
├── docker-compose.override.yml auto-merged locally
├── docker-compose.server.yml   THIS VPS only: port fixes, worker count, frontend volume fix
├── docker-compose.{prod,production,security,staging,ids,backup}.yml
└── .env                        secrets (gitignored). Never commit.
```

---

## 3. Modules and responsibilities

### 3.1 Backend core (`backend/app/core/`)

| File | Responsibility |
|---|---|
| `config.py` | pydantic-settings configuration with security defaults. `config_broken.py` is dead code; ignore it. |
| `database.py`, `database_async.py`, `database_postgres.py` | Sync and async SQLAlchemy engines and sessions. |
| `redis.py`, `redis_full.py` | Redis client. Redis stores sessions, revocations and rate-limit counters. |
| `security.py`, `auth_security.py` | Password hashing, JWT creation and validation, lockout rules. |
| `security_middleware.py` | Rate limiting, IP allow-list, request logging, security headers. |
| `totp.py` | RFC 6238 TOTP helpers (`pyotp`). Enforcement lives in `routers/auth.py`. |
| `cors.py`, `cache_headers.py` | CORS policy and cache-control headers. |
| `secure_upload.py`, `csv_safety.py`, `input_validation.py` | Upload checks, CSV formula-injection protection, input sanitising. |
| `runtime_telemetry.py`, `error_reporting.py` | Telemetry and Sentry. |
| `course_types.py`, `business_verticals.py`, `course_links.py` | Course-type rules and vertical (Meiporul / Seyappaduporul / Utporul) helpers. |

### 3.2 Backend routers (`backend/app/routers/`)

Each module is one feature area and is mounted in `main.py`, normally under `/api/v1/<name>`. Frequently touched groups:

| Group | Modules |
|---|---|
| Identity | `auth`, `users`, `admin`, `superadmin`, `platform_tenants` |
| Learning | `courses`, `lessons`, `quizzes`, `assignments`, `progress`, `certificates`, `certificate_designer`, `gradebook`, `mastery`, `learning_planner`, `learning_signals`, `scorable_items`, `question_banks`, `exam_papers` |
| Video and live | `video`, `video_streaming`, `player`, `bunny`, `youtube_embed`, `embed`, `live_classes`, `live_class_*`, `recording_lessons`, `jitsi` services |
| Labs and 3D | `labs`, `lab_studio`, `virtual_labs`, `three_d`, `three_d_tasks`, `geogebra`, `h5p`, `coding_assessments`, `coding_judge_internal` |
| Commerce | `checkout`, `cart`-related in `orders`, `payments`, `payments_proxy`, `coupons`, `bundles`, `memberships`, `commercial`, `payouts`, `company_billing` |
| Company | `companies`, `company_dashboard`, `internships`, `candidate`, `cohorts` |
| Campus OS | `admissions`, `tuition`, `tuition_collection`, `tuition_reminders`, `campus_*` (exams, staff, transport, hostel, growth, pilot, operations, control plane), `parent_portal`, `parents`, `whatsapp` |
| Growth and engagement | `growth`, `funnel`, `flywheel`, `gamification`, `games`, `notifications`, `wishlist`, `hall_of_fame`, `blog` |
| Content | `library`, `content_library_admin`, `studio`, `curriculum_workspace`, `assessment_studio`, `uploads`, `chunked_upload` (mounted at `/upload/chunked`) |
| Ops | `observability` (private metrics), `operations`, `course_ops`, `export_import` |

Two mounts to remember: `chunked_upload` is not under `/api/v1`, and the WhatsApp webhook has its own nginx location.

### 3.3 Services (`backend/app/services/`)

Services hold business rules. Routers stay thin. Examples:

- `auth_service`: account rules, login flow support.
- `course_service`, `course_access`, `course_ops_service`, `course_package_service`: enrolment and access checks.
- `cart_checkout`, `coupon_service`, `fulfillment_service`, `invoice_service`, `invoice_pdf`: order-to-enrolment flow.
- `certificate_service`, `certificate_html_renderer`: certificate generation.
- `email_service`, `campus_mail`, `campus_whatsapp`: messaging.
- `lab_*_service`, `glb_budget`: 3D lab catalogue and model budget checks.
- `campus_*`, `growth_*`, `attendance_report`, `class_report_service`: Campus OS reporting and operations.
- `jitsi_token_service`: signed Jitsi tokens.
- `ai_layer_service`, `ai_provider_vault`: AI provider selection and key storage.

### 3.4 Models and schemas

- `models/` holds about 79 SQLAlchemy models. Key ones: `user`, `course`, `enrollment`, `payment`, `certificate`, `quiz`, `assignment`, `company`, `internship`, `candidate`, `cohort`, `page_view`.
- `schemas/` holds Pydantic request and response types. Keep them in step with the models.

### 3.5 Background workers

- **`recording-worker`** runs `python -m app.workers.recording_lessons` and the background loops (`BACKGROUND_TASK_MODE=worker`). Keeping loops out of the API workers stops them running once per uvicorn process.
- **`app/workers/runtime.py`** is a supervised maintenance scheduler. Redis picks the scheduler. Durable database claims and Postgres advisory locks are the safety boundary, so duplicate delivery is avoided at the database layer.
- **Judge0 sandbox** (`docker-compose.judge0.yml`, `judge0/judge0.conf`, gitignored): `judge0-server`, `judge0-workers`, `judge0-db`, `judge0-redis`. Internal network only, privileged. Runs on dev and is wired to `code-judge-worker`. Java is currently blocked; see `docs/CODING_PLATFORM_PLAN.md`, Phase 0.
- **`code-judge-worker`** leases Utporul coding submissions and runs each test case in a Judge0 sandbox with networking disabled. It never executes learner code itself. Enable with compose profile `coding`.

### 3.6 Streaming service (`streaming-service/video_streaming.py`)

- Standalone FastAPI app on port 8001.
- Resolves unlisted YouTube videos with `yt-dlp` and proxies the stream with HTTP range support.
- In-memory URL cache with a 10-minute TTL.
- Its own CORS is open (`*`) and it has no auth. **The backend must authorise the learner before a client is sent here.**
- Code is baked into its image; only the yt-dlp cache is mounted.

### 3.7 Frontend (`frontend/src/`)

- **Routing** (`App.tsx`): public pages (`/`, `/courses`, `/labs`, `/hall-of-fame`, `/bundles`, `/membership`), auth pages (`/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`), and role-based areas (`/dashboard`, `/admin/*`, `/instructor/*`, `/company/*`, `/parent/*`, `/superadmin/*`, `/spoc/*`).
- **API layer** (`api/`): one module per backend area, all using the shared `axios.ts`. Keep URL paths in these modules, not in components.
- **State** (`store/`): Zustand for auth, cart, course and quiz state. TanStack Query handles server data.
- **Auth gateway** (`components/auth/gateway/`): the sign-in and sign-up experience ("Infinity Gateway"). `auth-layout.tsx` wraps `/login` and `/register`, and `GatewayCanvas.tsx` draws the animated network behind them.
- **3D** (`components/sympho/`, `pages/meiporul-ar.tsx`): three.js scenes for the hero and the AR gallery. Models are GLB files in `frontend/public/models/ar/` and are meshopt-compressed for the gallery (decoder at `public/vendor/meshopt_decoder.js`).
- **Lesson practice** (`components/coding/LessonPracticeBlocks.tsx`, `LessonPracticeEditor.tsx`): instructors attach challenges to video lessons in the curriculum editor. **New challenge** in that section (`ChallengeCreator.tsx`) creates and publishes a challenge without leaving the course builder, then adds it as a practice row; the instructor still clicks **Save practice**. The lesson player pauses at a timed block and opens `CodingWorkspace`. Data in `lesson_coding_blocks`; learner drafts in `coding_drafts`. See `docs/CODING_PLATFORM_PLAN.md`, Phase 2.
- **Coding workspace editor** (`components/coding/`): Monaco, loaded lazily on `/coding/:slug`. `VITE_CODING_EDITOR=textarea` at build time restores the plain textarea. Error markers come from `errorLocations.ts`. See `docs/CODING_PLATFORM_PLAN.md`, Phase 1.
- **HTML and CSS challenges** (2026-11-27): `html` and `css` are coding languages, but they are not run by Judge0. The judge worker renders the page in headless Chromium (`code-judge-worker/web_check.py`) with page scripts off, the context offline and every request aborted, then reads the values each test asks for. Tests store a check as JSON in `input_text` (`{"kind": "text|css|exists|count|attr", "selector": "...", "property"/"attribute": ...}`) and the expected value in `expected_output`. Style checks compare after converting hex and named colours to `rgb()` (`backend/app/services/web_checks.py`). A CSS challenge keeps the page markup in `starter_code.html`; the claim payload sends it as `page_html`. HTML/CSS cannot be mixed with programming languages in one challenge. Learners get a live preview in a permission-less sandboxed iframe. The worker image is pinned to `python:3.12-slim-bookworm` (Playwright 1.48 does not support newer Debian) and is about 1.5 GB because of Chromium.
- **Coding analytics** (Phase 3): `backend/app/services/coding_analytics_service.py`. Ranking is score first, then total judge time, then peak memory, then submit time. Routes under `/api/v1/utporul/coding/`: `courses/{id}/metrics` (JSON), `courses/{id}/metrics.csv` (sanitised with `csv_safety`), `learner/progress`. The instructor report is `components/coding/InstructorReport.tsx` in Coding Studio. The learner progress panel is on `/coding`. Editors only; students get 403 on metrics. No schema change. Per-challenge tie-break weights and the certificate setting are not built yet. See `docs/CODING_PLATFORM_PLAN.md`, Phase 3.
- **Page guides** (`page-guides.ts`): contextual help. Auth pages are excluded on purpose.
- **Frontend is baked at build time.** `VITE_*` variables are read during `npm run build`, so changing them needs a rebuild.

---

## 4. Key business logic and concepts

### 4.1 Authentication and sessions

- **Access and refresh tokens:** JWTs. Access tokens are short-lived. The refresh flow is `POST /api/v1/auth/refresh`.
- **Shared session cookie:** `sf_ss` is set by `_set_shared_session` in `routers/auth.py` so the LMS and SILEOS can recognise the same user.
- **Revocation:** sessions are tracked in Redis. `revoke_all_user_sessions` runs on logout.
- **Logout** (`POST /api/v1/auth/logout`) does not require a valid access token. It always clears the shared cookie and revokes sessions. It identifies the user from the bearer token or from the refresh token in the body or cookie. Impersonation tokens do not revoke all sessions. Before this rule, a refresh could bring back a logged-out session.
- **Admin 2FA:** mandatory for admins. The secret is stored on `User.totp_secret`, with `User.totp_enabled` as the flag. `_federated_totp_gate` applies the check to Google and LinkedIn sign-ins too.
- **Lockout and rate limits:** governed by `MAX_LOGIN_ATTEMPTS`, `LOCKOUT_DURATION_MINUTES` and `RATE_LIMIT_*` in `.env`.
- **OAuth:** Google (`/api/v1/auth/google/...`) and LinkedIn (`/api/v1/auth/linkedin/...`). The LinkedIn redirect is hard-coded to the LMS host, so check it before using LinkedIn on SILEOS.

### 4.2 Enrolment and access

- Purchases, bundles and memberships create enrolments through `fulfillment_service` and `course_access`.
- Course access is checked on the server for every lesson and video request. Frontend checks are for display only.
- Certificates are issued when progress and assessment rules are met. Public verification is at `api/v1/certificate_verification.py`, and the verification endpoint requires a certificate hash.

### 4.3 Payments

- Razorpay handles checkout. Webhooks are verified with `RAZORPAY_WEBHOOK_SECRET`.
- Dev keys are placeholders, so checkout cannot be tested on the dev server.
- Invoices are generated as PDFs (`invoice_pdf.py`).

### 4.4 Video and content protection

- Bunny CDN serves signed URLs (`BUNNY_SIGNED_URL_TTL`).
- YouTube lessons go through the streaming service. The backend checks access before handing out the stream.
- Uploads are scanned and checked by `secure_upload.py` (`SCAN_UPLOADED_FILES`, `QUARANTINE_INFECTED_FILES`).

### 4.5 3D models and performance

- Each GLB must stay within the budget in `glb_budget.py`. Large models should be compressed with meshopt (gltf-transform).
- The hero scene caps device pixel ratio at 2 (1.25 in low-quality mode), and it starts only after the opening loader has been removed.
- Models in `public/models/ar/` are gitignored by `.gitignore`. Force-add them when committing.
- **Meiporul AR Gallery (2026-12-03).** The public page `/meiporul-ar` lists library models tagged `collection="meiporul-ar"` (`GET /three-d/gallery`, per-caller `free` / `owned` / `locked`, listing is `no-store`). Free models stream to anyone and are publicly cacheable (`max-age=604800, immutable`); paid models stream only to buyer/campus-licence/owner/admin. The 20-second teaser is a signed, model-bound preview token (`POST /three-d/models/{id}/preview`, 60 s TTL, 12/min per IP, no entitlement); the frontend `LockedModelPreview` starts its countdown only after the mesh `load` event. Admins rename models and set collection/category/description in Content Libraries → 3D Assets (inline Rename, pricing-dialog "Show in the Meiporul AR Gallery" checkbox). 38 models imported from sashainfinity.com/models/ar/ (`scripts/meiporul_gallery_catalog.json`): 9 free, 29 payable at ₹299. The banner is the shared `SymphoPageHero` (same as Courses) with a spec ledger.
- **Theme strips gradient text.** `.astra-theme :is(.bg-clip-text,.text-gradient)` forces `background:none!important` and an ink fill site-wide. A `bg-clip-text` gradient title in the gallery modal rendered invisible on the dark sheet, so it was reverted to plain `text-limestone-50`. Do not use `bg-clip-text`/`text-gradient` for gradient text without an inline-style gradient (inline styles beat the theme rule only when the class is absent).

### 4.6 Campus OS

- **Separate Campus administrators (2026-11-28).** Campus has its own sign-in, `/campus/login`, and its own platform role, `campus_admin`. LMS `admin` and `superadmin` have **no** Campus access: `CampusRoute` (`components/routing/campus-route.tsx`) sends them back to their own dashboard, the backend `PLATFORM_ADMIN_ROLES` (`services/institution_service.py`) is `("campus_admin",)`, and the plan-request and billing-recovery endpoints answer 403 to them. Campus members (owner, admin, teacher, student) get in through their institution membership. Signed-out visitors to `/institutions/*` go to `/campus/login`. The login form takes `portal="campus"`: LMS admin accounts are logged straight out with a message, everyone else lands on `/institutions`.
- **Campus role structure (2026-12-03).** The platform role `campus_admin` was renamed **`camp_superadmin`** (idempotent `UPDATE users` in `core/database.py`; script `backend/scripts/create_camp_superadmin.py`, same `CAMPUS_ADMIN_*` env names). It is now the **only account that may create institutions** (`INSTITUTION_CREATORS` in `institution_service.py`; no Create-institution button for anyone else), keeps owner powers in every campus through the `_PlatformAdminMember` stand-in (never a member row), and runs the plan queue and billing recovery. When it creates a campus there are no member rows; the **first Camp-Admin it mints becomes that campus's Owner**. A new **`camp_parent`** account role exists: hierarchy in `CAMP_ID_HIERARCHY` — Owner mints every kind, Admin mints teacher/parent/student, **Teacher and Parent mint students only**. A parent minting a student is auto-linked (`parent_students`), managers can link/unlink existing students (`POST|DELETE /institutions/{id}/parents/{mid}/children`). Students are managed via `GET /institutions/{id}/students` and `POST .../students/{mid}/reset-password` (teacher: any student; parent: own linked children; fresh one-time password, audit-logged). Parents see only Overview + "My children" in the campus sidebar and are **not mirrored into the platform tenant** (no `parent` in `TENANT_ROLES` — that CHECK constraint is why the mint 409'd before the skip). Tests keep the old "any verified user creates institutions" behaviour through the conftest `_open_campus_creation` fixture; the strict production guard has `strict_institution_creation`-based tests. Full matrix: `docs/CAMPUS_ROLE_PERMISSIONS_PLAN.md`.
- **Campus admin has owner powers everywhere (2026-11-30).** The Campus platform admin acts as an Owner in every institution: it can create Camp-Admins, run billing and plan actions and change owner-only settings. This is a stand-in (`_PlatformAdminMember` in `institution_service.py`), not a member row, so each institution's own owner and member list are unchanged. A Camp-Admin does not get this. (2026-12-03: the role is now `camp_superadmin` and may also create institutions.)
- **Campus superadmin account.** Create one with `backend/scripts/create_camp_superadmin.py` inside the backend container (`CAMPUS_ADMIN_EMAIL` and `CAMPUS_ADMIN_PASSWORD` from the environment; it refuses to convert an LMS admin). Unlike LMS admin and superadmin, a Campus superadmin is **not forced into 2FA**: 2FA is optional and can be turned on later in `/settings`, after which sign-in asks for the code. Do not put its password in docs.
- **Camp-Admin, Camp-Teacher, Camp-Parent and Camp-Student (2026-11-30; parent added 2026-12-03).** Campus creates its own admin, teacher, parent and student sign-ins, as separate account roles `camp_admin`, `camp_teacher`, `camp_parent` and `camp_student` (shown as Camp-Admin, Camp-Teacher, Camp-Parent and Camp-Student). Only the institution owner can create a Camp-Admin; a Camp-Admin manages that institution like an Admin but is not the Campus platform superadmin (`camp_superadmin`), so they never collide with the LMS `instructor` and `student` roles. Create Camp IDs (**People → Create Camp IDs**, `POST /api/v1/institutions/{id}/accounts`) is available to owners, admins, **teachers and parents** — the dialog offers only the kinds the actor may mint: it creates a verified account, adds it to the institution and returns a one-time password, shown once and stored only hashed. They sign in at `/campus/login`; the LMS `/login` and LMS pages like `/dashboard` send them to `/institutions`; they have no "My LMS dashboard" link and cannot create institutions. Existing LMS accounts keep their roles and can still be invited. Not covered: LMS API endpoints that accept any signed-in user are still reachable directly; the separation is enforced by role-specific checks and by the frontend routes. No bulk creation yet (CSV import still sends invitations).
- **Campus end-to-end suite.** `bash e2e/campus/run.sh` (5 sign-ins — the whole 5-per-5-minutes budget, so leave a good gap between runs) drives an owner and the four Camp roles in real browsers against dev: setup provisions the campus through the service as a throwaway camp_superadmin (creation is superadmin-only now), the owner adds Camp-Teacher / Camp-Student / Camp-Admin / Camp-Parent IDs and a batch, the teacher mints a student, the parent signs in and manages only its linked child, and each role is checked for its exact sections, blocked sections, LMS redirect and cross-institution isolation, with server-truth checks. It cleans up after itself. See `e2e/campus/README.md`.
- **Campus dashboard.** The landing page at `/institutions` is titled "Campus dashboard". A Campus admin sees the plan-request queue and billing recovery there, every institution, and no "My LMS dashboard" link. The LMS admin header hides the Campus link.
- **Role flow check (2026-11-28).** Owner, teacher and student were driven through a real browser on dev: 66 of 66 checks passed (owner 18 tabs, teacher 14, student 12; restricted sections closed). Tabs by role: owner/admin all 18; teacher drops Admissions, Plan & usage, Settings, Trust; student also drops People and Staff. Clean up afterwards with `e2e/live-class/cleanup_campus_check.py` (removes only `Campus flow check %` institutions and `campchk-%` users). Login is limited to 5 attempts per IP per 5 minutes, so batch test sign-ins accordingly. Not yet verified in a browser: a real LMS admin being turned away (LMS admin sign-in needs 2FA); covered by unit and backend tests.
- Admissions, tuition and fee collection, exams, transport, hostel, staff leave and substitution, parent portal and messaging. Each has a `campus_*` router and service.
- Reminders are run by `tuition_reminders`. WhatsApp uses `whatsapp` and `campus_whatsapp`.

---

## 5. Setup

### 5.1 Local development (Docker, recommended)

```bash
cp .env.example .env          # then fill in real values
docker compose up -d
docker compose logs -f backend
```

Local ports: frontend `http://localhost:4000`, edge `http://localhost:4100`, backend `http://localhost:8100`, streaming `http://localhost:8101`, Postgres `127.0.0.1:15432`.

### 5.2 Frontend without Docker

```bash
cd frontend
npm ci
npm run dev        # Vite dev server
npm run build      # production bundle to dist/
npx --no-install vitest run
```

### 5.3 Backend without Docker

```bash
cd backend
pip install -r requirements.txt
pytest
```

### 5.4 Creating an admin

- `backend/create_admin.py` and `seed_admin.py` create admin users. `create_admin.sh` wraps them.
- The admin account needs 2FA enrolment on first login.
- **Never put admin passwords in documentation or commit them.** Keep credentials in `.env` or a password manager.

---

## 6. Deployment and maintenance

### 6.1 CI/CD

`.github/workflows/deploy.yml` runs on push to `main`:

```
quality (lint, pytest, shellcheck) → build (images, local) → deploy (blue-safe recreate) → verify (public URL)
```

- Runs on the self-hosted runner on the VPS. Pull requests run quality and build only.
- `workflow_dispatch` allows a manual deploy or rollback.

### 6.2 Git workflow

- Work on `development`. Push to GitHub with `git push origin development:main`.
- Commit identity: use the deploy author configured for this repo.
- Do not commit `docker-compose.server.yml`, `frontend/dist*` or `.env`.
- Git history and conventions for AI-assisted commits are in `CLAUDE.md` and `AGENTS.md`.

### 6.3 Deploying changes

| Change type | Command |
|---|---|
| Backend code | `docker compose restart backend` (code is bind-mounted) |
| Backend dependencies | `docker compose build backend && docker compose up -d backend` |
| Frontend | `docker compose build frontend && docker compose up -d --no-deps frontend && docker compose restart nginx` |
| Streaming service | rebuild its image, then `up -d` |
| Database schema | applied at backend startup via `create_all`; run SQL in `backend/migrations/` by hand when a change is not additive |

Restarting nginx after a frontend rebuild is needed because nginx caches container IP addresses.

### 6.4 Server-specific rules (this VPS)

- Production LMS containers share this host. `docker-compose.server.yml` strips ports 3100 and 8000 so the dev stack does not collide with them.
- `UVICORN_WORKERS` in `.env` sets the backend worker count (default 4).
- The old `frontend/dist.stale-sep26/` folder is quarantined. Do not restore it, because it once masked every frontend rebuild.
- Never run `build-production.sh` casually: it runs `docker system prune -f` on the whole host.

### 6.5 Backups

- Database dumps go to `database/backups/`.
- Restore guidance is in `RESTORE_GUIDE.md`.

### 6.6 Monitoring

- `/health` and `/health/ready` on the backend, `/health/version` for the deployed version.
- Sentry through `sentry-sdk` if configured.
- Private metrics at `/api/v1/internal/observability`.

---

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Site shows old UI after a deploy | Frontend image not rebuilt, or stale `dist` folder mounted | Rebuild frontend, `up -d`, restart nginx. Confirm `frontend/dist` is not mounted. |
| API calls return 502 or 404 | Backend not up, or nginx holding an old container IP | `docker compose ps`, then `docker compose restart nginx`. |
| Backend code change has no effect | Container not restarted | `docker compose restart backend`. |
| Every institution page shows an error and `/api/v1/institutions/:id` returns 500 | `Institution` model missing `tenant_id` (the database column exists) | Keep `tenant_id` on `models/institution.py`; restart backend. |
| A user cannot open Campus, or an LMS admin is sent to their dashboard | By design: LMS admin/superadmin have no Campus access | Use a `campus_admin` account at `/campus/login` (`backend/scripts/create_campus_admin.py`). |
| Logout does not end session | Refresh token still valid, or sessions not revoked | Confirm `/auth/logout` returns 200 and Redis revocation keys exist. |
| Admin 2FA code rejected | Phone clock drift, or secret replaced | Enable automatic time on the phone and retry. If the secret is lost, an admin with DB access re-enrols the user. Never share codes. |
| Tokens invalid after restart | `SECRET_KEY` / `JWT_SECRET` left as placeholder (regenerated each boot) | Set real values in `.env`. |
| Video will not play | Streaming service down, or yt-dlp cache stale, or cookies expired | Check `streaming-service` health on 8101 and refresh `youtube_cookies.txt`. |
| 3D model missing in AR gallery | GLB not in `public/models/ar`, or meshopt decoder not loaded | Confirm the file exists and that `MESHOPT_DECODER_SRC` is set in `meiporul-ar.tsx`. |
| Payments fail on dev | Razorpay keys are placeholders | Expected on dev. Use test keys on a staging stack. |
| Email not sent | SMTP not configured or invalid | Check `SMTP_*` in `.env` and run `backend/check_smtp.py`. |
| Coding challenge never graded | `code-judge-worker` not running, or Judge0 down | `docker compose ps judge0-server code-judge-worker`. The worker runs by default on dev. |
| Coding submissions stay `queued` for a long time | Worker throttled by the general rate limit (1000 requests per hour) | `/api/v1/internal/coding/` is exempt in `security_middleware.py`. Check the worker log for `429`. |
| Instructor can't create a coding challenge; lesson practice box says to publish one first | Coding Studio had no menu link before 2026-11-27 | It is now under **Content Studio → Coding Studio** (`/instructor/coding-studio`). The lesson's Coding practice box now also has **New challenge**, which creates and publishes one in place. The box links to Coding Studio with `?course=<id>` and shows the real error if loading fails. The course must be type Utporul. |
| New backend routes return 404 on dev, or new tables are missing | The dev backend runs uvicorn with 4 workers and **no auto-reload**. The code is bind-mounted but not reloaded. | `docker compose restart backend` after backend changes. The frontend serves a built image, so after frontend changes run `docker compose build frontend && docker compose up -d --no-deps frontend && docker compose restart nginx`. |
| Live class stuck on "Connecting to class…", console says `Refused to frame 'https://liveclass.sashainfinity.com/'` | The Jitsi vhost (`/etc/nginx/sites-enabled/sashainfinity-liveclass.conf`, host nginx) only lets listed sites embed it (`frame-ancestors`). It was missing `sileos.sashainfinity.com` and `dev.sashainfinity.com`. | Add the page's origin to the `frame-ancestors` list in that file, `nginx -t`, `nginx -s reload`. Test from the real origin, not `localhost`, because `localhost` is never allowed. |
| Live class: `xmpp-websocket` returns 502, error log says `xmpp.meet.jitsi could not be resolved` | `jitsi-web`'s `/config/nginx/meet.conf` (bind mount `sasha_lms/deploy/jitsi/web/nginx/meet.conf`) pointed at `xmpp.meet.jitsi`, a name the stack does not define. The chat server is `prosody`. | Use `prosody:5280` for `/http-bind` and `/xmpp-websocket` in that file, then `docker exec sasha-jitsi-web nginx -t && docker exec sasha-jitsi-web nginx -s reload`. A graceful reload does not drop calls. |
| Live class: "The WebSocket connection could not be established or was disconnected" while `/xmpp-websocket` shows `limiting requests` in `/var/log/nginx/error.log` | The per-IP limit (`sasha_general`, 10 r/s, burst 20) from `snippets/sasha-ratelimit.conf` rejected the WebSocket in the burst of requests a Jitsi page load makes. | `sashainfinity-liveclass.conf` now exempts `/xmpp-websocket`, `/http-bind` and static assets from the per-IP request and connection limits and keeps a burst of 60 on everything else. Proxy settings live in `snippets/sasha-live-proxy.conf`, used only by that vhost. Do not edit the shared `sasha-ratelimit.conf` for this; other sites use it. |
| Pushing a live coding test, or a student submitting code, returns 403 from the public domain but works on `localhost:4100` | The host firewall (Coraza with OWASP CRS 4.25, in the Caddy on port 8082) matches code in request bodies. Rule 932370 "Windows command injection" fires on `print` at the start of a line, so a normal multi-line Python program is blocked; `console.log(5)` and `import os` are blocked too. | Find the rule in `/var/log/coraza/audit.log` (inside the Caddy's filesystem, `/proc/<caddy pid>/root/var/log/coraza/audit.log`; search the request URI, read `[id "…"]`). The coding endpoints need to be handled in detection-only mode like the existing `@richtext` handle in the Caddyfile. This changes a shared production security component, so it needs the owner's approval. Do not hide code from the firewall by encoding it. |
| Live class: "Recording unavailable", or recording never starts | Four separate causes were found. (1) Recorder `sasha-jitsi-jibri` must be running; it is no longer profile-gated, so `docker compose -p sasha-live -f compose.live.yml --env-file .env.live up -d` starts it with the stack. Run `bash e2e/live-class/healthcheck.sh` (about 2 s, read-only) to see which of these causes applies. (2) Host needs `snd_aloop` (persisted in `/etc/modules-load.d/snd_aloop.conf`), `/dev/snd` and `DISPLAY=:0` on the container (set in `compose.live.yml`). (3) Prosody must create the recorder login domain: `.env.live` needs `XMPP_HIDDEN_DOMAIN=recorder.meet.jitsi` (the image default `hidden.meet.jitsi` does not match the recorder; symptom is `no-auth-mech` in the recorder browser log `/config/logs/browser.0.txt`). (4) Jicofo must wait longer for the recorder: `jicofo.xmpp.client.reply-timeout = 60 seconds` in `deploy/jitsi/jicofo/custom-jicofo.conf` (symptom: "Jibri start request timed out" then "all Jibris were busy"). Starting takes 15-30 s. `POST /live/classes/{id}/recording/failed` resets a stuck "requested" status. Recordings are uploaded to the video CDN by the recording worker. |
| Students see "End meeting for all" in the call and can use moderator tools | Two things promote students. Prosody needs `token_affiliation` so the token `moderator` claim decides (`XMPP_MUC_MODULES=token_affiliation` in `.env.live`). And Jicofo's JWT authentication also promotes every logged-in user, so `deploy/jitsi/jicofo/custom-jicofo.conf` sets `jicofo.authentication.enabled = false` and `jicofo.conference.enable-auto-owner = false`. | Recreate prosody (`up -d --no-deps --force-recreate prosody`, always with `--env-file .env.live`) and restart jicofo when no class is live. Check by reading `APP.store.getState()['features/base/participants'].local.role` in a student call: it must not be `moderator`. |
| Instructor clicks End class and sees "Couldn't connect to the class: Cannot read properties of null (reading 'appendChild')" | `JitsiStage` removed its call container whenever an error was shown, so the error the video server reports while closing the room (and the Retry button) tried to attach a call to a missing element. | Fixed 2026-11-28: the container is always rendered and init is skipped if it is missing. Jitsi reports `conference.destroyed` ("The meeting has been terminated") when the instructor uses the call toolbar's **End meeting for all**; that now ends the class on the server and opens the report, and learners leave to the ended page. A call error first checks the class status. Fullscreen button added to the call toolbar. Tests in `JitsiStage.test.tsx`. |
| A class created for "now" or started late disappears from the instructor's and students' lists | The Upcoming list used the start time. | Fixed: Upcoming uses the scheduled end (`routers/live_classes.py`). |
| Students stay in the call after the instructor ends the class | Ending only changed the database. | Fixed: a student's call checks the class every 10 seconds and leaves, and End class also sends `endConference` to the room. |
| Live class: "Couldn't connect to the class — Invalid signature" | The backend signs the call token with `JITSI_JWT_APP_ID` and `JITSI_JWT_SECRET`, and the video server (`sasha-jitsi-prosody`, `AUTH_TYPE=jwt`) only accepts its own `JWT_APP_ID` and `JWT_APP_SECRET`. Dev had its own pair (`sashainfinity-dev`). | Dev's `.env` now uses the video server's pair (`sashainfinity` and its secret). Compare fingerprints instead of printing secrets: `sha256` of the value on both sides. `.env` is mode 600, so keep it that way. Recreate the backend with `docker compose up -d --no-deps backend`, because `restart` does not re-read `.env`. |
| Judge0 runs fail with `Internal Error … /box/script.py` | isolate cannot use cgroup v2 | Judge0 must use per-process limits (`ENABLE_PER_PROCESS_AND_THREAD_*=true` in `judge0/judge0.conf`). |
| Node or TypeScript run times out or aborts | Memory cap too low for Node's address space | The worker applies a 1 GB floor (`MIN_MEMORY_MB` in `code-judge-worker/worker.py`). |
| Java submissions fail with `pthread_create EAGAIN` | JVM exceeds Judge0 thread and address-space caps | Known blocker. Do not enable Java in challenges yet. |
| Tests fail on stale expectations | Tests out of date with UI or API changes | Update the test to the current behaviour, after checking the change is intended. |

Useful commands:

```bash
docker compose ps
docker compose logs --tail=200 backend
docker compose exec postgres psql -U "$DB_USER" "$DB_NAME"   # DB_USER / DB_NAME from .env
cd backend && pytest -q                                       # run tests on the host (pytest is not in the backend image)
```

---

## 8. Onboarding guide for new developers

1. **Read in this order:** this file, `CLAUDE.md` (conventions and traps), `AGENTS.md` (boundaries and gotchas), `DEV-README.md` (this server), `BUILD.md`.
2. **Get the stack running** using section 5.1. Confirm the homepage loads at the local edge.
3. **Learn the entry points:** `backend/app/main.py`, `frontend/src/App.tsx`, and the API modules in `frontend/src/api/`.
4. **Pick a small first task** such as a copy change or a test fix. Follow the path: router, service, model, schema, then API client, then page.
5. **Know the traps:**
   - Only `main.py` is the real backend entry. Ignore `main_*.py` variants and `config_broken.py`.
   - The frontend is baked at build time. Rebuild after `VITE_*` or UI changes.
   - Five compose files exist. Check which one applies before editing.
   - Do not commit secrets or `.env`.
6. **Test before pushing:** `pytest` for backend, `vitest` and `tsc --noEmit` for frontend.
7. **Update this file** if your change alters behaviour, setup or deployment.

---

## 9. Known gaps and open items

- The LinkedIn OAuth redirect is hard-coded to the LMS host.
- `apple-vision-pro.glb` is no longer used by the hero; the Meta Quest 3S model replaced it. Confirm before deleting.
- The Meta Quest 3S model has no licence recorded. Confirm usage rights before public launch.
- Razorpay, Bunny, Firebase, Edgyy and Jitsi credentials are placeholders on dev.
- Some older docs (`README.md`, `CLAUDE.md` router counts, the frontend port 3000 in the architecture diagram) describe earlier states. Trust the code and compose files first.
- **Firewall rule for code (drift risk).** Applied only inside the running firewall container (`incubaseos-coraza-1`, `/etc/caddy/Caddyfile`), inside the `sasha_waf` snippet before `SecRuleEngine On`: `SecRule REQUEST_URI "@rx ^/api/v1/(utporul/coding/|live/coding-challenges/|live/classes/[0-9]+/coding-challenges)" "id:1009001,phase:1,pass,nolog,chain"` then `SecRule REQUEST_URI "!@rx (\.\.|%2[eEfF]|%5[cC]|//|;)" "ctl:ruleEngine=DetectionOnly"`. The same rule was added on 2026-11-28 to the source `/opt/incubaseos/waf/Caddyfile` (backup `Caddyfile.bak-20261128-before-coding-rule`), so a rebuild keeps it. If code submissions return 403 again (CRS rule 932370), check that file still contains `id:1009001`.
- Several `.md` files at the root are historical release notes. Keep new documentation in this file, or in `docs/`.

---

## 10. Changelog

- **2026-12-12 (UI tuning on sileos: auth background, 3D preview, course cards):** (1) `components/auth/gateway/GatewayCanvas.tsx`: Create Account now holds the sign-in ∞ path (constant `SHARED_SHAPE_MIX = 0`; set to 1 to bring back the Knowledge Triad rose). The shape sits higher on wide screens (cy 0.38H, scale min(0.26W, 0.34H)) so it clears the bottom-left story text. A resize no longer rebuilds the nodes (it rebuilt on every frame while the panel animated between the two pages and restarted the animation); nodes rebuild only when the node count changes or in calm-motion mode. Test: `components/layout/__tests__/auth-layout-canvas.test.tsx` (one canvas survives /login to /register). (2) `pages/meiporul-ar.tsx` and `components/three-d/LockedModelPreview.tsx`: the model preview dialog goes back to the vivid header from `6654381`, now in brand navy (`#17233A` to `#2c4166`) with light text and glass pills, over the original grey stage (`#8a93a0` to `#454c58`). The orange panel glow and warm backdrop are gone (neutral scrim and navy shadow). Dialog narrowed to `max-w-3xl`; viewer height `min(clamp(280px, 36vw, 400px), 52vh)`; locked preview `min(380px, 52vh)`. The soft peach theme of `059054f` is reverted. (3) `components/course/course-card.tsx` and `pages/courses.tsx`: default card is compact (content padding 16px, smaller title and price, 2:1 thumbnail, card capped at `max-w-sm` and centred); the Courses grid adds a 4th column at 2xl. The card is shared by category, search and instructor pages, so they shrink too. Live on sileos via `docker compose build frontend` on the dev stack (the public sileos domain serves the `development-frontend-1` container).
- **2026-12-10 (Campus `manager` = Transport Manager, not committed):** Decision: the membership role `manager` runs transport only. `campus_permissions.py` groups `STAFF`, `OPERATIONS`, `FEE_OPS`, `WARDEN_OPS`, `HOSTEL_STAFF` and `CAMP_ID_CREATORS` no longer include it; `OPERATIONS` equals `MANAGERS`. `TRANSPORT_OPS` and `TRANSPORT_STAFF` keep it. Manager can no longer mint Camp IDs. `campus_metrics.dashboard` gives the manager the transport dashboard. Frontend mirrors (`utils/campus-roles.ts`, `utils/campus-nav.ts`, `CampusServiceOverview`, `pages/institutions.tsx` `sectionsForRole`) follow. Tests: `backend/tests/test_rbac_seven_roles.py`, `frontend/src/pages/__tests__/rbac-seven-roles.test.ts`, `frontend/src/auth/rbac/__tests__/seven-role-guards.test.tsx`, `frontend/src/__tests__/legacy-redirects.test.ts`. Architecture doc: `docs/CAMPUS_OS_RBAC_ARCHITECTURE.md`.
- **2026-12-09 (Campus sign-in opened to all accounts, not committed):** `components/auth/login-form.tsx` no longer refuses LMS or other non-Campus accounts at `/campus/login`; every signed-in account is sent to `/institutions`. The Campus workspace guard (`components/routing/campus-route.tsx`) still sends non-Campus accounts to their own home, so Campus itself stays closed to them. This reverses decision R6 in `docs/CAMPUS_OS_DECISIONS.md`.
- **2026-12-09 (Campus OS walkthrough accounts, dev DB only):** Three test accounts on campus 5 ("Sona college of technology"), minted through the app's own `create_camp_account` and then given new passwords with `get_password_hash`: `walkthrough-finance@example.org`, `walkthrough-warden@example.org`, `walkthrough-transport@example.org` (account roles `camp_finance`, `camp_warden`, `camp_transport`). Passwords are kept only in the private file `/root/sileos-walkthrough-credentials.txt` (mode 600), not in the repo. Each signs in and gets its own dashboard role on `/institutions/5/dashboard`.
- **2026-12-09 (Campus OS phase 9, verification, not committed):** Release report in `docs/CAMPUS_OS_RELEASE_REPORT.md`. 20 Campus backend suites: 320 passed. Frontend passes (DOM tests can hit the 5 s limit when the server load is above 50: rerun with `--testTimeout=60000`). No schema change in the series. Dev DB has no finance, warden or transport members; "green college" (campus 2) is still owned by an LMS admin account. A real browser walkthrough per role is still open.
- **2026-12-05 (Campus OS phase 8, reporting, not committed):** Two new exports: `GET /institutions/{id}/fees/discounts.csv` (owner, admin, finance) and `GET /institutions/{id}/attendance.csv` (owner, admin, teacher; teacher limited to own batches; total row equals the dashboard attendance figure, late counts as present, excused left out). Every staff export now writes an `institution_audit` row `export.<report>` through `campus_csv.record_export` (after the file is built; refusals log nothing). Cash desk, transport roster, hostel occupancy and leave report CSVs now defuse formulas and start with a BOM (tests that expected no BOM were updated). Frontend: discounts button in Finance, attendance button on Progress. Tests `backend/tests/test_campus_reports.py`. Per-student PDFs (marksheet, report card, receipt, invoice) are not audited.
- **2026-12-05 (Campus OS phase 7, page design and hidden pages, not committed):** Hidden campus pages (URL typed, not in the role's list) now show "This section isn't available" with no data requests: the branded hero renders only for pages that open (`some(isOpen)`) and invitations load only on the campus list (`pages/institutions.tsx`). Page map generated into `docs/CAMPUS_OS_PAGE_MAP.md` from `sectionsForRole`; regenerate with `UPDATE_PAGE_MAP=1 npx vitest run src/pages/__tests__/campus-page-map.test.ts` in `frontend`. New tests: `institutions-hidden.test.tsx` (17), `campus-page-map.test.ts`, `src/__tests__/lms-routes-refuse-campus.test.ts` (29, reads `App.tsx`). Not done: browser walkthrough per role (no Playwright in the backend container); `pages/quiz.tsx`, `pages/instructor/create-course.tsx`, `pages/server-down.tsx` are kept on purpose (decision).
- **2026-12-05 (Campus OS phase 6, role dashboards, not committed):** `GET /institutions/{id}/dashboard[?role=&days=&student_user_id=]` now gives every member their own dashboard: manager (owner and admin; plan usage for owner only), teacher, student, parent, finance, warden, transport. `backend/app/services/campus_metrics.py` holds one function per KPI (`attendance_rate`, `marks_completion`, `pending_leave`, `plan_usage`, `collection_trend`) and one builder per role; response shape is `tiles` (with optional `progress`), `bars`, `trends`, `funnels`, `tables`. Owner and admin may preview finance, warden and transport with `role=`; nobody opens another role's; a student asking for another student gets 404; a guardian reaches only linked children. `days` must be 7, 30, 90 or 365. Frontend: `RoleDashboard.tsx` (replaces `ServiceDashboard.tsx`) at the top of every Overview, with period, preview and child switchers; `api/campus-dashboard.ts`. Decisions: attendance counts late as present (matches report cards); a teacher's batches are those they marked attendance or set work for (Campus has no teacher-batch link); no timetable widget; superadmin unchanged. Permission row for `/dashboard` is now ANY_MEMBER. Tests: `test_campus_dashboards.py` (8), frontend `RoleDashboard.test.tsx` (7). Still open: owner move R1, phases 7 to 9.
- **2026-12-05 (Campus OS gap analysis Group E, role dashboards, not committed):** Finance, warden and transport dashboards, pulled forward from phase 6. `GET /institutions/{id}/dashboard[?role=]` (`backend/app/services/campus_metrics.py`) returns `tiles`, `bars` and `tables`; the role gets its own, owner and admin can preview with `role=`, anyone else 403. Frontend: `api/campus-dashboard.ts`, `components/institutions/ServiceDashboard.tsx` (mounted under `CampusServiceOverview`), styles at the end of `styles/campus-os.css`. Permission row `SERVICE_DASHBOARD` in `campus_permissions.py`. Tests: 4 in `test_campus_service_roles.py` (31 pass with the permission map), 3 frontend (138 Campus tests pass); type check clean. Not built: dashboards for the other roles, trend, funnel and gauge charts, date range, full KPI list (phase 6). Still open: owner move R1, phases 6 to 9.
- **2026-12-05 (Campus OS gap analysis Group F, docs only, not committed):** `docs/CAMPUS_OS_ROLES_AND_PAGES.md` §2 and §4 updated for Camp-Finance, Camp-Warden and Camp-Transport (new table rows and matrix columns, permission groups now in `campus_permissions.py`, closed bugs noted); a note at the top says other sections are the original audit. Plan rows 2.1 (P1) and 2.6 (R4) in `docs/CAMPUS_OS_IMPLEMENTATION_PLAN.md` marked superseded. No code changed. Still open: group E (role dashboards), owner move R1, phases 6 to 9.
- **2026-12-05 (Campus OS gap analysis Group D, reports, not committed):** New downloads. Finance: `GET /fees/assignments/{id}/statement.pdf` (student, linked guardian, fee staff; others 404), `GET /fees/collection.csv?start&end` and `GET /fees/aging.csv` (fee staff). Warden and hostel staff: `GET /hostel/passes.csv` (a warden sees only its blocks) and `GET /hostel/visitors.csv`. Transport staff: `GET /transport/routes/{id}/boarding.csv?start&end` (max 92 days) and `GET /transport/occupancy.csv`. Code: report functions in `tuition_collection.py`, `campus_hostel.py`, `campus_transport.py`; `campus_csv.py` (formula-safe cells, UTF-8 BOM); `build_fee_statement_pdf` in `campus_report_pdf.py`. All routes are in `campus_permissions.py`. Frontend: shared `ReportButton`, buttons in CampusFinance, CampusHostel, CampusTransport. Tests: 23 in `test_campus_service_roles.py`, permission map 4, related fee/hostel/transport suites 33 pass; 65 frontend component tests pass; Campus type check clean. Old CSVs (cash desk, roster, hostel occupancy, leave report) still do not defuse formulas. Still open: groups E and F, owner move R1, phases 6 to 9.
- **2026-12-05 (Campus OS gap analysis Group B, foundation, not committed):** Campus accounts are sent from LMS pages to `/institutions` (`ProtectedRoute`, `allowCampus` for `/profile` and `/settings`, which show the new `CAMPUS_ACCOUNT_NAV`). Bad campus ids show "Campus not found" (`isValidCampusId`). Demo data moved to `api/campus-os-demo.ts`, imported only when `import.meta.env.DEV`; production build checked, no demo text. Role groups now live in `backend/app/services/campus_permissions.py` (re-exported from `institution_service`) with `ENDPOINT_AUDIENCE` for all campus routes; `tests/test_campus_permission_map.py` checks coverage and probes read routes per role. Fixed: `GET /fees/online/status` required no membership. Frontend groups in `utils/campus-roles.ts`. Tests: backend permission map (4), frontend protected-route (20), bad id, role map; Campus type check clean. Still open: gap analysis groups D to F, owner move R1 (needs go-ahead), phases 6 to 9.
- **2026-12-05 (Campus OS gap analysis Group C, tests only, not committed):** `backend/tests/test_campus_service_roles.py` now has 19 tests (all pass). New: leave self-approval; per-block pass decisions with owner override and teacher fallback; transport end, boarding, roster CSV and its refusals; finance cash receipt and the "another fee manager must verify" rule; teacher refused as cash receiver; one guard test over every `/fees` route (fails if a new route is not classified as fee-staff or shared); outsider and other-campus 404s. No product code changed.
- **2026-12-05 (Campus OS gap analysis, Group A fixed, not committed):** Finance, warden and transport now work as pages, not only as API rules. `overview()` lists active students (no emails) to the three roles, and finance also sees cash receivers (`SERVICE_ROLES` in `institution_service.py`). `sectionsForRole` gives each role its own page list (finance: Fees and Hostel fees; warden: Hostel; transport: Transport), which also fixes their sidebars. New `CampusServiceOverview` landing page. Today has its own branch per role (`_service_role_today` in `campus_action_center.py`): finance sees cash to verify, excess online payments and dues; warden sees passes in its blocks; transport sees routes without boarding; the staff block (grading, attendance) is staff-only again. Finance can read hostel blocks and set a fee in a new "Hostel fees" view; `BlockUpdate` accepts `fee_amount`. Warden pass list is limited to its blocks (decision N3). Camp ID dialog, invite form and member-role form offer Camp-Finance, Camp-Warden and Camp-Transport. Found on the way: the Today page had no banner for the three roles, and `InstitutionRole`/`CampusOsRole` types lacked them. Tests: `test_campus_service_roles.py` (13), frontend sections, nav, `CampusServiceOverview`, finance hostel fee; 241 backend and 32 frontend tests pass. Campus type check is clean; `tsc` still reports errors in `live/__tests__` and `pages/Home.tsx` (not touched). Still open: gap analysis groups B to F.
- **2026-12-05 (Campus OS phase 1–5 gap analysis):** `docs/CAMPUS_OS_PHASE_1_5_GAP_ANALYSIS.md` compares the build with the implementation plan. Verdict: phases 1–5 are not complete. Blocking: the new roles' pages get an empty student list (`overview()` returns only the caller's own row to non-staff), `sectionsForRole` shows pages the backend refuses, the Overview and Today pages treat the three roles as learners, and finance has no UI path to set a hostel fee. Also missing: permission-map module, one frontend role map, LMS-route refusal of `camp_*`, demo data removal, the plan's reports (fee statement PDF, collection and aging CSV, pass and visitor logs, boarding log, route occupancy), role dashboards, and several tests. Analysis only; no code changed. The entry below ("phases 1–5 built") should be read with this.
- **2026-12-05 (Campus OS phases 1–5 built, not committed):** New membership roles `finance`, `warden`, `transport` (accounts `camp_finance`, `camp_warden`, `camp_transport`), minted by owner and admin; the platform tenant mirror maps them to `finance` and `operations` (`TENANT_ROLE_FOR_CAMPUS`). Guardian links centralised in `services/campus_guardian.py`: a camp parent sees a child's fees only with an approved link and a parent membership. Fee rules: `FEE_OPS` (owner, admin, finance); a non-owner discount or waiver above 5,000 is refused and needs the owner; cash receipts are finance-only (decision R2, so teachers lose them); transport and hostel fee steps call the tuition service with `internal=True`, restricted to their own fee plan. Hostel: only the block's warden decides its passes (owner and admin override; teachers only for blocks with no warden); the warden sets rooms and beds, owner, admin and finance set the fee; `BlockUpdate` gained `fee_amount`, and a changed fee creates a new hostel fee plan (existing assignments keep theirs). Transport: routes and assignments by `TRANSPORT_OPS`, roster and boarding by `TRANSPORT_STAFF`. Leave: a manager cannot approve their own leave (R5). Frontend: Campus-only guard and login (R6), Revoke for owner and admin only (R8), finance, warden and transport sidebar layouts and labels. Tests: `test_campus_service_roles.py` (8), `test_fee_collection.py` (cash receipt test now expects a teacher to be refused, R2), `test_campus_hostel.py`, `test_campus_role_permissions.py`, `test_institutions.py`, plus the earlier transport, tuition, reminder, staff and exam suites; 192 passed in the main backend run, and the affected suites pass after the last fixes. Frontend: routing, campus-nav, sections, institutions, auth, and the cash desk and exam files (20 of 20 when run alone; under full parallel load four of these hit 5-second timeouts). Decided by the owner: student emails stay visible to teachers (decision P1 in `docs/CAMPUS_OS_DECISIONS.md`). Not done: owner migration on dev (R1), phase 6 to 9, removing demo data from `frontend/src/api/campus-os.ts`. Nothing committed.
- **2026-12-03 (Meiporul AR Gallery on the pricing stack; commit `4c199b8` pushed to `main`, live on dev):** `/meiporul-ar` is now API-driven over the 3D pricing stack. Backend: `three_d_models` gained `collection`/`category`/`description` (Alembic-free startup patch in `core/database.py`); `GET /three-d/gallery` (collection `meiporul-ar`, library-only) reports per-caller free/owned/locked; `GET /three-d/models/{id}/preview` issues a signed, model-bound 60 s preview token (12/min per IP, in-memory) that unlocks one paid model's stream for the teaser; free gallery files are `public, max-age=604800, immutable`, paid streams and the listing stay `no-store`. Frontend: gallery page with category + text search and free-first ordering; `LockedModelPreview` (spinner → countdown starts on mesh `load` → 20 s → purchase card / sign-in prompt / Preview again); admin inline Rename and pricing-dialog "Show in the Meiporul AR Gallery" checkbox. Data: 38 models imported from sashainfinity.com/models/ar/ (`scripts/meiporul_gallery_catalog.json`), 9 free (Pythagorean Theorem, Pascal Pyramid, Hyperboloid, Hyperbolic Paraboloid, Extruded sine waves, 3D Hilbert curve, Julia Quaternion, Möbius strip, Costa minimal surface), 29 payable at ₹299. Banner rebuilt as the shared `SymphoPageHero` (Courses style: pointer spotlight, blueprint drawing, staggered reveals, spec ledger, "Browse the gallery" scroll + "Meiporul courses"). A white→copper gradient modal title was attempted and **reverted** — see the theme note in 4.5; the title is plain `text-limestone-50`. Deploy note: `docker-compose.server.yml` (committed) removes the stale `frontend/dist` bind-mount that used to mask rebuilds. Tests: backend `tests/test_three_d_gallery.py` (17), frontend `LockedModelPreview.test.tsx` (7) and `meiporul-ar.test.tsx` (10). Open: real Razorpay payment still impossible on dev (placeholder keys), so purchase→grant→stream was never exercised end to end with money; "Rough Work (Interactive VR Demo)" is currently paid — owner may want it free.
- **2026-12-03 (pulled fixes rebuilt and verified on dev):** local tree rebased onto `origin/main` (`2b5af15`) and pushed as `4c199b8`. The running frontend image predated three commits, so a rebuild was required: `5bb4f99` sidebar nested-section highlight (most-specific `matchPrefix` wins), `2b5af15` courses price-radio "All" (`price_type || "all"`) + Clear-filters motion feedback + AR search-icon clearance (`!pl-10`, focus-within animation), and the frontend side of `59b27fb` (`RuntimeMonitor` in the operations chunk, `astra-tokens.css` served). Verified live: markers present in the served chunks; admin sign-in (2FA) → `GET /admin/operations/runtime` and `/summary` return 200 with real queue/worker/job data; `GET /signals/courses/{id}/sasha-insights` exists (401-gated); meiporul-ar, courses, home all 200. Backend was already current without a restart (bind-mounted, uvicorn `--reload`).
- **2026-12-03 (Campus OS role structure rebuilt):** `campus_admin` renamed **`camp_superadmin`** and made the only account that can create institutions; new **`camp_parent`** role; Teachers and Parents may now create and manage student Camp IDs (hierarchy in `CAMP_ID_HIERARCHY`); first Camp-Admin minted by the superadmin becomes the campus's Owner; new endpoints `GET /institutions/{id}/students`, `POST .../students/{mid}/reset-password`, `POST|DELETE .../parents/{mid}/children`; parent auto-links to students it mints; parents are excluded from the platform-tenant mirror (`TENANT_ROLES` CHECK constraint was the 409 trap). Frontend: camp-roles/role-routing/sidebar/navbar labels, parent layout ("Family" → My children), per-actor Camp ID dialog, `CampStudentsPanel` (list + reset with one-time notice), Create-institution button superadmin-only. Backend tests 133 role-matrix cases + new hierarchy/ownership/parent tests; frontend camp-roles, campus-nav, campus-sections, campus-route, CampAccountDialog tests updated; `e2e/campus` reworked (superadmin provisions the campus; Camp-Parent signs in; 6 members at the end). Docs: `docs/CAMPUS_ROLE_PERMISSIONS_PLAN.md` rewritten to the implemented matrix.
- **2026-11-30:** Campus role-permission plan written (`docs/CAMPUS_ROLE_PERMISSIONS_PLAN.md`) and a backend permission suite added (`backend/tests/test_campus_role_permissions.py`, 100 tests passing): 19 endpoints checked for Owner, Admin, Teacher, Student and non-members. Confirmed: progress CSV is staff-only; exam publish and ending a transport assignment are Owner/Admin only. Not yet covered: finance, admissions, academics, resources. Nothing committed.
- **2026-12-01 (shared server, option 1 chosen by owner):** Jitsi branding changed on the shared video server `sasha_lms/deploy/jitsi/web/interface_config.js` (backup kept in scratchpad): APP_NAME, PROVIDER_NAME, NATIVE_APP_NAME = Sileos; SHOW_JITSI_WATERMARK false; SHOW_BRAND_WATERMARK true; DEFAULT_LOGO_URL = `https://sileos.sashainfinity.com/brand/sileos-mark.svg`. Effect: this also changes sashainfinity.com live-class calls (same server). Checked on a fresh call: page title now "Sileos" and Jitsi logo gone. The Sileos logo is NOT yet visible: the call uses an inline watermark SVG that ignores DEFAULT_LOGO_URL. Next step needs owner approval: replace the watermark image inside sasha-jitsi-web (recreate that one container). Nothing committed.
- **2026-12-01 (shared server, final):** Sileos logo and name now show in the call. The Jitsi web container was recreated with a read-only bind of `sasha_lms/deploy/jitsi/web/sileos/rightwatermark.png` (240 px Sileos wordmark) at `/usr/share/jitsi-meet/images/rightwatermark.png`, set in `deploy/compose.live.yml`. Branding overrides live in `deploy/jitsi/web/custom-interface_config.js`, which the container appends at each start. **Restart caveat:** every start of `sasha-jitsi-web` rewrites `/config/nginx/meet.conf` from its template and brings back `xmpp.meet.jitsi`. After any restart, run `sed -i s#http://xmpp.meet.jitsi:5280#http://prosody:5280#g` on `deploy/jitsi/web/nginx/meet.conf`, then `docker exec sasha-jitsi-web nginx -s reload`. Checked on a real call: Sileos title, no Jitsi logo, Sileos wordmark top right, call connects for instructor and student. Nothing committed.
- **2026-12-01 (call logo):** The Sileos lion (black background removed, `frontend/public/brand/sileos-lion.png`, also copied into `frontend/dist/brand/`) now shows in the top-left of the call. Set through `custom-interface_config.js`: DEFAULT_LOGO_URL = that PNG and SHOW_JITSI_WATERMARK = true. Checked on a real call. Cloudflare caches `interface_config.js` for 4 hours, so a call started soon after a change can still load the older settings. Each restart of `sasha-jitsi-web` still needs the `meet.conf` proxy fix from the note above. Nothing committed.
- **2026-12-01 (logo size):** The top-left lion is slightly larger. Jitsi caps it in `.leftwatermark` (140×70 px) in `all.css`. The container now mounts an edited copy (`deploy/jitsi/web/sileos/all.css`, only that rule changed to 190×95 px) read-only over `/usr/share/jitsi-meet/css/all.css`, set in `deploy/compose.live.yml`. The container was recreated, and the `meet.conf` proxy fix was reapplied. Checked on a real call. Nothing committed.
- **2026-12-01 (dev LMS pruned):** Mock and test accounts and courses removed from the Sileos dev LMS (sileos.sashainfinity.com). Kept: course 23 "Phase 2 course" (for manual live-class tests), instructor `phase2-instructor@example.com`, students `phase1-student@example.com`, `bsheikmohamed19@gmail.com` (kept: looks like a real person) and `demo-owner@dev.sashainfinity.com` (owner of Demo Campus), plus the platform admin and Campus/Camp accounts. Removed: 54 users (other students and instructors), 22 courses, and their related rows (about 12,000, including live-class events and page views). sashainfinity.com was not touched. Nothing committed.
- **2026-12-02 (3D model pricing, phase 1):** Plan in `docs/3D_MODEL_PRICING_PLAN.md`. Decisions: platform keeps all money, one-time purchase, admin library models only, refund removes access at once, no coupons, same GST rate as the platform, separate campus price. Built phase 1 only: `three_d_models` price fields (`price_inr`, `discount_price_inr`, `campus_price_inr`, `is_for_sale`), `three_d_model_grants` table, `three_d_model_id` on `orders` and `order_items`, Alembic `0054`, startup patches in `core/database.py`, rules in `services/three_d_pricing.py`, tests in `tests/test_three_d_pricing.py`. Nothing is sold yet: no access check, checkout or screen uses the prices. Dev DB is not Alembic-managed; 6 older `test_cart_payments.py` tests already fail. Nothing committed.
- **2026-12-02 (3D model pricing, phase 2):** Paid models (price above zero) now open only for admins, the model owner, buyers (grant row) and campus members with an active asset licence (`has_paid_access()` in `services/three_d_pricing.py`, used by `GET /three-d/models/{id}/file`, tiers included). Instructor library shortcut, lesson enrolment, course author, public preview, published lab and published 3D task no longer unlock a paid model. Course backups refuse a course that uses a paid model (import would make a free copy). A model with buyers cannot be deleted. Free models are unchanged. Tests: `tests/test_three_d_access.py` (12) plus 86 passing across the related suites. No model has a price on dev yet, so nothing changed there. Nothing committed.
- **2026-12-02 (3D model pricing, phase 3):** Checkout built. `create-order` and `verify` accept `three_d_model_id`; access is granted by one function `fulfill_model_purchase` through /verify, the webhook and the sweeper (`routers/payments.py`, `services/fulfillment_service.py`, `webhook_processor.py`, `reconciliation.py`, notes snapshot in `services/three_d_pricing.py`). No coupons. Refunds remove the grant at once (admin refund, and a full dashboard refund; partial keeps access) and a late duplicate event cannot re-grant. Tests: `tests/test_three_d_checkout.py` (26, three deliberate breaks were caught) plus 287 passing across the payment suites; the 6 older `test_cart_payments.py` failures are unchanged. Not done: a real Razorpay test payment (needs a priced model and the buy screen); GST is not shown as a separate line, same as courses and ebooks; ebook refunds still do not remove the ebook grant (older gap). Nothing committed.
- **2026-12-03 (demo logins removed):** The Demo Campus (id 10), its tenant and its four demo logins (`demo-owner`, `demo-camp-admin`, `demo-camp-teacher`, `demo-camp-student`) were deleted from dev at the owner's request. Kept: the platform Campus admin login `campus-admin@sileos.sashainfinity.com` and campuses 1, 2 and 5. Earlier notes about the Demo Campus logins are history. Nothing committed.
- **2026-12-03 (Campus data model audit):** Read-only audit, written up in `docs/CAMPUS_DATA_MODEL_AUDIT.md` with the 19-section table map. Code and dev database agree over 108 tables. **Check before the next deploy:** the restored tenant code reads `institutions.tenant_id`; a database already at the latest migration but without that column would fail (the startup patch list has no line for it). Run the query in section 0 of the report on the real database and say where SILEOS runs. Other findings: campus separation is enforced only in code (no composite keys), no uniqueness for active transport and hostel assignments, 45 unindexed lookup columns, deleting a campus or a campus member fails by design, four unused tables, no ORM relationships on Campus tables. Nothing changed. Nothing committed.
- **2026-12-03 (Campus database fix list):** Todo list written in `docs/CAMPUS_DATABASE_FIX_TODO.md` from the audit: phase A (tenant column on the real database, needs where it runs), B (migration tooling), C (indexes), D (campus separation and active-assignment rules), E (what delete means), F (unused tables), G (release). Four decisions needed from the owner (A1, D2, E1, F1). Nothing done. Nothing committed.
- **2026-12-05 (Campus OS audit):** `docs/CAMPUS_OS_AUDIT.md` documents Campus roles (account and membership), permission groups, page and sidebar inventory, navigation and deep links, workflows, data model relationships, hidden and unused code, and the security gaps found (frontend `CampusRoute` only blocks admin/superadmin; `camp_parent` not matched by `"parent"` checks in tuition/exam/transport; student emails returned by `list_students` to teachers and parents; leave self-approval; LMS pages reachable by Campus accounts). Read-only, no code changed. Findings are marked Confirmed, Reported or Uncertain; the live database was not inspected. The audit keeps two role families apart: LMS (course platform: `student`, `instructor`, `parent` guardian) and Campus OS (`camp_student`, `camp_teacher`, `camp_parent`, `camp_admin`, `camp_superadmin`, with membership `student`/`teacher`/`parent`/`admin`/`owner`). The Campus matrix uses Camp-* labels only.
- **2026-12-05 (Campus decision record):** `docs/CAMPUS_OS_DECISIONS.md` records the owner's answers: owner must be camp_admin; cash receipts finance only; parents see child's fees; My students removed; managers cannot self-approve leave; LMS users refused at /campus/login; plan hidden from students; revoke managers only; finance records discounts and owner approves above 5,000; finance mints by owner and admin; finance sub-tabs; finance sees all students; warden sets rooms, not fees; block warden decides passes; teacher fallback kept; transport fee via internal call; no fee status on roster; no driver login; teachers may record boarding. Remaining items use recorded defaults.
- **2026-12-05 (Campus implementation plan):** `docs/CAMPUS_OS_IMPLEMENTATION_PLAN.md` sets out ten phases (0 decisions, 1 access foundation, 2 security fixes, 3 finance, 4 warden, 5 transport, 6 role dashboards and metrics, 7 page design and hidden pages, 8 reporting, 9 verification). It lists the missing roles, all open decisions with defaults, a KPI catalogue with formulas and sources, a dashboard per role, and the reports per role. Plan only; no code changed.
- **2026-12-05 (Campus transport role plan):** `docs/CAMPUS_OS_TRANSPORT_ROLE_PLAN.md` plans a membership `transport` (account `camp_transport`) for routes, stops, student assignments, rosters and boarding. Found: assigning a student creates a transport fee through tuition functions that only owner and admin may call, so a transport user would fail at the fee step unless that link changes (recommended: an internal service call limited to the transport fee plan). Seven decisions (T1 to T7). Plan only, no code changed.
- **2026-12-05 (Campus warden role plan):** `docs/CAMPUS_OS_WARDEN_ROLE_PLAN.md` plans a membership `warden` (account `camp_warden`) for hostel operations. Found: the block's `warden_member_id` is only a link, not authorization; any teacher can decide any out-pass; hostel fee plans are created from block and allocation changes. Eight decisions (W1 to W8). Plan only, no code changed, no migration needed.
- **2026-12-05 (Campus finance role plan):** `docs/CAMPUS_OS_FINANCE_ROLE_PLAN.md` plans a membership `finance` (account `camp_finance`): which fee services it runs, the three fee permission groups that must change together (`FEE_MANAGERS`, `RECEIVER_ROLES`, and `MANAGERS` in `tuition_collection.py` and `tuition_reminders.py`), schema and frontend changes, tests, release steps and six decisions. No code changed, no migration needed. Plan only.
- **2026-12-05 (Campus roles and pages):** `docs/CAMPUS_OS_ROLES_AND_PAGES.md` lists every Campus role (account and membership), every section page with its sidebar roles and backend rule, hidden pages and controls, LMS pages Campus accounts can reach, the page flow by role, the enforcement layers, a proposed target access matrix, and decisions needed. Found: owner membership on dev can belong to an LMS admin account; My students is hidden from owner and admin. Read-only, nothing changed.
- **2026-12-05 (Campus parent tests):** `backend/tests/test_institutions.py` gains three tests on `tuition_service._can_view_assignment`. A control for the LMS `parent` role passes. An unlinked camp_parent is refused and passes. A linked camp_parent (via `ParentStudent`) is an xfail (strict) reproducing the bug: Campus parents are `camp_parent`, but the check only accepts `parent` and `ParentLinkRequest`. Remove the xfail marker when the fix lands. Not committed.
- **2026-12-04 (Campus demo data):** `backend/scripts/seed_campus_demo.py` fills the existing Sona College of Technology campus (id 5) on dev, the campus the five standing logins (`campus-admin@`, `sona-admin@`, `sona-teacher@`, `sona-parent@`, `sona-student@` `@sileos.sashainfinity.com`) already belong to. Their passwords are untouched. It uses the real API and adds a registrar, 5 more teachers, 15 more parents, 23 more students (3 batches: CSE Y2, ECE Y3, Mechanical Y1), 15 days of attendance, assessments and scores, two exams with marks, fee plans with payments/waiver/discount, 3 bus routes, 2 hostels with passes and a visitor, staff leave, timetable and calendar, notices, goals, report-card comments, resources, 2 learning courses, 10 admissions applications and a pending plan request. Extra accounts end `@sona-demo.example.com` and share one demo password kept in a mode-600 file outside the repo (`/root/sileos-demo-credentials.txt`), never in git. `--remove` clears that content and those accounts only (never the five logins or the campus). Dev database only. Not committed.
- **2026-12-02 (3D model pricing, phase 4):** Admin pricing screen. `PATCH /admin/content-library/three-d/{id}/pricing` (admin only, validated), sales figures on the admin 3D list, pricing dialog and Price/Sales columns on the 3D Assets tab (`frontend/src/components/admin/ModelPricingDialog.tsx`, `pages/admin/content-libraries.tsx`, `utils/model-pricing.ts`). A priced model cannot be unshared. Instructor and library lists now carry the public price fields (campus price and sales stay admin-only). Tests: `tests/test_three_d_pricing_admin.py` (17), frontend 29. Deployed to dev. Not done: a look at the screen as a signed-in admin (two-factor sign-in). Nothing committed.
- **2026-12-02 (3D model pricing, phase 5):** Buyer side. Viewer shows a purchase card (price, Buy, Razorpay, server verify) when a paid model is refused (`components/three-d/ModelPurchaseCard.tsx`, `ThreeDViewer.tsx`, `utils/model-offer.ts`, `utils/razorpay.ts`); `/my-3d-models` page and nav link; price badge in the instructor picker; new `GET /three-d/models/{id}/offer` and `GET /three-d/purchases`. Tests: backend `test_three_d_offer.py` (7), frontend card/page/util tests. Checked in a real browser with a temporary test model (locked card, error without gateway keys, unlocked after access, My 3D models). Not done: a real Razorpay test payment, because dev has no Razorpay keys. Older gap: the ebook Buy button never opens Razorpay. Nothing committed.
- **2026-12-02 (3D model pricing, phase 6):** Campus licences. Admin button **Create campus licence offer** (`POST /admin/content-library/three-d/{id}/licence-offer`, offer `MODEL-<id>-CAMPUS-<price>` at the campus price); campus members open a licensed model through their campus (`user_tenant_ids`, `licensed_assets`, `campus_names` in `services/growth_fulfillment.py`); My 3D models lists licensed models; the locked card tells campus members the campus price; admin list shows active campus licences. New admin call `POST /platform/tenants/institutions/{id}/provision` gives a campus its tenant. **Found:** campuses are not given a tenant (calls removed by commit a5e0665); five older tests fail because of it (3 in `test_platform_tenant_kernel.py`, 2 in `test_commercial_revenue.py`). Decision pending: restore the calls so every new campus gets a tenant. Tests: `tests/test_three_d_licence.py` (15). Nothing committed.
- **2026-12-02 (3D model pricing, phase 7, and campus tenants restored):** Campus tenant wiring restored (tenant at campus creation, member mirroring on invite, member change, Camp ID and admissions; `tenant_id` back in campus data); existing campuses backfilled with `backend/scripts/provision_campus_tenants.py` (dev: campuses 2, 5, 10; campus 1 skipped, no owner; **run once on production**). Refund result lists `revoked_model_ids`; admin revenue breakdown names each model (was "Course #None"); new end-to-end suite `e2e/model-pricing/` (`bash e2e/model-pricing/run.sh`, with its own cleanup). Tests: `test_campus_tenant_wiring.py`, additions to `test_three_d_checkout.py`; 313 passed across campus, admissions, tenant, growth, commercial and 3D suites. Open: Razorpay test keys on dev for a real payment and refund, a hand check of the admin pricing screen. Nothing committed.
- **2026-12-01 (not yet working):** Call branding. `JitsiStage.tsx` now sends Sileos name and logo (`sileosBranding()`, logo at `frontend/public/brand/sileos-mark.svg`). Checked in a real call on dev: the Jitsi logo and the "Jitsi Meet" page title still show, so the video server ignores these overrides. Fixing it needs the Jitsi web branding config on the shared video server (`sasha_lms/deploy`), which needs owner approval. Also: call error messages no longer say "Jitsi". Nothing committed.
- **2026-12-01:** Live class fixes. Polls: the instructor form now has **Launch now** (creates and opens the poll in one step; **Save draft** keeps the old behaviour, drafts are invisible to students); refresh is 3 s for the instructor and 5 s for students (was 10 s). Live coding: a learner's **Run** shows the program output before Submit and never reaches the instructor's board; a task with no expected output now says "Your code ran" instead of "Wrong answer"; a challenge from Coding Studio with no sample case is flagged (`runnable: false`) to the instructor and the learner because Run cannot execute it. Verified in real browsers on dev (instructor + 2 students): students saw the poll in about 6 s, votes reached the instructor in under 3 s, Run output showed before Submit. Tests: backend `test_coding_live.py`, frontend PollPanel, LiveChallengePanel, CodingWorkspace; poll and Run-before-Submit steps added to `e2e/live-class/suite.py` (P01–P06, R01–R02, not run as part of the full suite yet). Nothing committed.
- **2026-11-30:** Campus sidebar now has its own grouped layout per role (`frontend/src/utils/campus-nav.ts`): Student (My learning, My services), Teacher (Teaching, Campus), Owner/Admin (People, Academics, Services, Administration), with "My ..." labels for students. The duplicate tab strip is hidden on desktop and kept on phones. Dev note: `docker-compose.override.yml` mounts `frontend/dist` into the frontend container, and `docker compose up` also tries to bind `127.0.0.1:8000`, which `sasha_lms-backend-1` already holds; after a rebuild, copy `/app/dist` from the new image into `frontend/dist` and start the backend with only the 8100 port bound.
- **2026-11-30:** Campus dashboard pages now follow the institution role (`frontend/src/pages/institutions.tsx`, `sectionsForRole`). Teacher: no Admissions, Finance, Plan, Settings, Trust. Student: only own-data pages (Finance is own fees). Owner/Admin: all 18. A blocked page address shows "This section isn't available". Tests: `frontend/src/pages/__tests__/campus-sections.test.ts`. Checked in a real browser as Camp-Teacher and Camp-Student; hiding is UI only, the backend role checks are the real boundary. A demo campus (id 10, "Demo Campus", recreated 2026-11-30) with four demo logins exists on dev and is not removed by test cleanup.
- **2026-11-30:** Campus end-to-end suite added in `e2e/campus/` (24 steps, all passing on dev): owner creates a campus, adds Camp-Teacher, Camp-Student and Camp-Admin IDs and a batch; each role's sections, restrictions and redirects are checked. Not yet committed.
- **2026-11-30:** Campus admin (`campus_admin`) promoted to owner-level rights in every institution (role `owner` instead of `admin` in the stand-in member). Test: `test_campus_admin_has_owner_powers_in_every_institution_without_changing_its_owner`; checked in a browser on institutions 1, 2 and 5 (18 tabs, Camp-Admin option offered).
- **2026-11-30:** Camp-Admin, Camp-Teacher and Camp-Student account roles added (`camp_admin`, `camp_teacher`, `camp_student`), with **Create Camp IDs** in People. Campus role labels now read Camp-Teacher and Camp-Student. Browser-checked on dev: IDs created, sign-in at `/campus/login`, 14 and 12 tabs, LMS `/dashboard` redirects to Campus. Backend tests in `test_institutions.py` (17 pass); frontend `CampAccountDialog.test.tsx` and `camp-roles.test.ts`. Also typed live coding tasks (instructor types a task during the class; live suite 27/27). Not yet committed. `role-routing.test.ts` has one older failing test (expects `/admin/operations`).
- **2026-11-28:** Campus given its own admin login (commit `db0126b`, pushed to `main`, live on dev). `/campus/login` and the `campus_admin` role added; LMS admin/superadmin blocked from `/institutions/*` (frontend `CampusRoute`, backend `PLATFORM_ADMIN_ROLES`); landing page renamed "Campus dashboard" and the role label added to the shared sidebar and top bar. Also restored `Institution.tenant_id` on the model: its removal in commit `a5e0665` made every institution workspace return 500. Backend tests `test_institutions.py` and `test_campus_operations.py` (35 pass), frontend `campus-route.test.tsx`; browser role check 66 of 66.
- **2026-11-26:** Live coding platform plan added at `docs/CODING_PLATFORM_PLAN.md` (proposed, not started).
- **2026-11-26:** Lesson practice blocks and learner drafts added (Phase 2). Instructors set blocks in the curriculum editor; learners practise in the lesson player.
- **2026-11-26:** Coding workspace uses Monaco with error markers and a textarea fallback (Phase 1). Judge worker routes exempt from the general rate limit and blocked at the dev edge.
- **2026-11-26:** Judge0 sandbox added on dev for the coding worker (Phase 0): 5 of 6 languages pass end to end; Java blocked. Worker gained a Node memory floor.
- **2026-11-27:** Coding analytics built on dev (Phase 3): instructor metrics and CSV export in Coding Studio, learner progress on `/coding`. Backend tests in `tests/test_coding_analytics.py`; frontend formatting tests in `metricsFormat.test.ts`. Not yet committed or pushed.
- **2026-11-27:** Live class coding challenges built on dev (Phase 4): instructors push a published challenge into a live session, learners submit from the live view, and the instructor watches a results board. Backend: `models/coding_live.py`, `services/coding_live_service.py`, `routers/coding_live.py` under `/api/v1/live/`. Frontend: `components/live/LiveChallengePanel.tsx` (Coding tab in the instructor dock, panel under the stage on the student join page). Not yet committed or pushed.
- **2026-11-27:** Coding review built on dev (Phase 5 part A): line-anchored comments on submissions, learner review requests, and the instructor review queue in Coding Studio. Backend: `models/coding_review.py`, `services/coding_review_service.py`, `routers/coding_review.py` under `/api/v1/utporul/coding/`. Frontend: `components/coding/ReviewThread.tsx`, `ReviewQueuePanel.tsx`. Not yet committed or pushed.
- **2026-11-27:** Coding hardening built on dev (Phase 6): learners get 6 new submissions per minute (429 with `Retry-After`), and submissions return 503 when 500 judge jobs are waiting. The queue gauges are in `/metrics` (`sasha_coding_*`), from `services/coding_ops.py`. Limits are constants in `coding_assessment_service.py`. HTTP load test on dev with 100 learners: all accepted and judged, but the worker drains about 0.46 jobs per second (218 s for 100). That run used the pre-restart backend, so pacing and backpressure were not active. Rerun with limits active: 100 of 100 accepted, submit p95 1.99 s, drain 191 s. The worker judges one job at a time (single loop, one container on dev); add replicas to judge faster. 2026-11-27: Coding Studio added to the instructor menu and Code practice to the student menu. Dev backend restarted and frontend rebuilt so Phases 3 to 6 are live on dev.
- **2026-11-27:** Live classes on `sileos.sashainfinity.com` fixed. Three separate causes (see Troubleshooting): the Jitsi `frame-ancestors` list did not include the sileos and dev hosts, `jitsi-web` proxied to an unresolvable `xmpp.meet.jitsi`, and dev signed call tokens with a key the video server rejects. Changes were made outside this repo: the host nginx file `sashainfinity-liveclass.conf`, the Jitsi web config under `sasha_lms/deploy/jitsi/web/nginx/meet.conf`, and dev's git-ignored `.env`. Dev now shares the production Jitsi key (chosen by the owner), and `.env` was tightened from 644 to 600. Verified in a browser from the real origin for both instructor and learner. A fourth cause surfaced from a real browser: the live class vhost used the shared per-IP limit (10 requests per second, burst 20), and a Jitsi page load fires dozens of requests, so the signalling WebSocket itself was answered 429 ("The WebSocket connection could not be established or was disconnected"). Fixed in the live class vhost only (see Troubleshooting). Known gap: the shared limit still applies to the LMS site's own vhosts (`sashainfinity-sileos.conf` and others), where two sessions from one IP loading the app at once got 429 on API calls and JS files. A classroom behind one network address may hit that. It is a site-wide protection choice, so it was not changed.
- **2026-11-28:** Live class workflow test finished: **26 of 26 steps pass** (`e2e/live-class/`, report `docs/LIVE_CLASS_TEST_REPORT.md`). Recording now works (recorder login domain, Jicofo reply timeout 60 s, `snd_aloop` persisted, healthcheck fixed), students are no longer moderators (Jicofo override file), and live coding works through the firewall (detection-only rule for coding routes, applied to the running firewall container only; `/opt/incubaseos/waf/Caddyfile` source not edited, so a rebuild of that project would lose it). Earlier fixes on 2026-11-27: late classes vanishing, students staying in the call after end, ended classes offering Join, dock clipping, misleading recording status.
- **2026-11-28:** Fixed the "Couldn't connect to the class (appendChild)" screen after the instructor clicks End class; Retry on that panel now works. Recorder is no longer profile-gated; added `e2e/live-class/healthcheck.sh`; firewall rule 1009001 also added to `/opt/incubaseos/waf/Caddyfile`.
- **2026-11-27:** Coding pair rooms built on dev (Phase 5 part B): shared Monaco editor over a FastAPI WebSocket. Relay is across workers through Redis pub/sub channel `coding:collab:{room}`. Backend: `models/coding_collab.py`, `services/collab_hub.py`, `services/coding_collab_service.py`, `routers/coding_collab.py`. Frontend: `components/coding/CollabEditor.tsx`, `PairPanel.tsx`, `collabFrames.ts`. Dev nginx edge has a WebSocket location for `/api/v1/utporul/coding/collab-rooms/`. The live production edge is `deploy/nginx/conf.d/10-app.conf` (blue/green), and it has the same WebSocket location; `deploy.sh` validates it with `nginx -t` and reloads it. The location was also added to `nginx/conf.d/default.conf` in the SILEOS server blocks, but the blue/green deploy does not use that file. The host TLS proxy in front of the edge must also forward WebSocket upgrades (not checked; it runs on the production server). Two-browser test on dev passed 8 of 8 (2026-11-27). Note for browser tests: a new learner account gets an "Add your mobile number" prompt until `user_profiles.phone` is set.
- **2026-11-26:** First version of this knowledge base, written from the repository layout, compose files, routers, services, nginx configs and CI workflow.
- **2026-10-30:** Infinity Gateway sign-in and sign-up redesign; logout now fully revokes sessions; hero swapped to Meta Quest 3S; gallery models compressed (meshopt); opening loader smoothed; page-header blueprints redesigned.
- **2026-10-29:** Backend moved to 4 uvicorn workers without reload (performance fix); frontend stale-build volume fixed.
- **2026-10-19:** Dev stack moved out of the LMS tree; `docker-compose.server.yml` added.
