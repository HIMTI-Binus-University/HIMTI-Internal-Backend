# HIMTI Internal Backend

The one API and database behind the HIMTI BINUS sites. It handles sign-in, member
accounts, roles, events, elections, Education, HIMTI KIT and short links. Members
never open it directly: Internal Tools, Registration, Election, Education and
HIMTI KIT call it, so start this repo before any of them.

| | Address | Updated by |
| --- | --- | --- |
| Local | http://localhost:8000 | you |
| Test | https://dev-api.himtibinus.or.id | pushing to `dev` |
| Live | https://api.himtibinus.or.id | pushing to `main` |

In a hurry? With Docker: [quick start](#quick-start-with-docker), then
[sign in](#signing-in-locally).

## What it does

Every path starts with `/api`. "Internal" paths need a signed-in account with the
right permission.

| Area | Main paths | What it covers |
| --- | --- | --- |
| Sign-in | `/auth/*` | Google sign-in, sessions, sign-out, local development login |
| People | `/user/me`, `/users`, `/user/:id` | Sign-up, profiles, yearly re-registration, BINUS email check, member list and export |
| Roles | `/roles`, `/role`, `/permission` | Roles, permissions, and who holds them |
| Membership | `/membership/*` | Status, membership periods and resources |
| Events | `/events`, `/event-groups`, `/internal/events/*`, `/internal/event-groups/*` | Events, groups, organizers, packages, registration forms |
| Event sign-up | `/events/:eventId/*`, `/me/event-registrations`, `/me/event-payments`, `/me/event-tickets` | Registrations, team bundles, payment proofs, QR tickets, check-in |
| Elections | `/elections/*`, `/internal/elections/*` | Candidates, eligibility, voting, turnout, results and the live reveal |
| Education | `/public/*`, `/internal/education/*` | Courses, Responsi summaries with review and version history, videos, announcement. `/public/catalog` and `/public/summaries/:id` need no sign-in |
| Study clubs | `/public/education/sessions`, `/internal/education/study-clubs` | Study Club and Responsi schedules. See [STUDY-CLUBS.md](./STUDY-CLUBS.md) |
| HIMTI KIT | `/himti-kit/*` | Learning resources, software, the list of students allowed in, page appearance |
| Links | `/url/*`, `/link-workspaces/*` | Short links, click counts, shared link workspaces |
| Health | `/health` | Says the server is running. It does not check the database |

**Certificates are not built yet.** Only a `manage_certificates` permission
exists; there are no certificate endpoints or tables.

The full list of requests and responses is in [`openapi.json`](./openapi.json). To
browse it, set `ENABLE_API_DOCS=true`, sign in, and open
http://localhost:8000/api/docs.

## How it fits together

```text
Internal Tools   Registration   Election   Education   HIMTI KIT
      \               \            |           /           /
       +---------------+---- HTTPS, /api -----+-----------+
                                   |
                        this backend (Express)
                       /           |           \
              PostgreSQL     private files    Google (sign-in)
              (Prisma)       (on disk)        Resend (email)
```

| Site | Local address | What it calls |
| --- | --- | --- |
| [Internal Tools](https://github.com/HIMTI-Binus-University/HIMTI-Internal-Frontend) | http://localhost:3000 | Nearly everything under `/internal`, plus users, roles, links and HIMTI KIT management. Also serves the short-link address |
| [Registration](https://github.com/HIMTI-Binus-University/HIMTI-Registration-Frontend) | http://localhost:3001 | Sign-in, sign-up, membership, event sign-up |
| [Election](https://github.com/HIMTI-Binus-University/HIMTI-Election) | http://localhost:3002 | Sign-in and `/elections` |
| [Education](https://github.com/HIMTI-Binus-University/Education-Frontend) | http://localhost:3003 | `/public/*` only, without sign-in |
| [HIMTI KIT](https://github.com/HIMTI-Binus-University/HIMTI-KIT-Frontend) | http://localhost:3001 | `/himti-kit/*` |

HIMTI KIT and Registration both use port 3001, so run one at a time.

**A request passes through these steps:**

```text
rate limit -> JSON body -> allowed site (CORS) -> route -> signed in? -> permission?
  -> controller -> service -> repository -> Prisma -> PostgreSQL
```

**Things that surprise newcomers:**

- **One sign-in for all sites.** [Better Auth](https://www.better-auth.com) keeps
  the session in the database and sets a cookie for the backend's address. No site
  stores a password or token. Google is the only real sign-in method.
- **Sites must be on a list.** Only addresses in `src/config/origins.ts` may send
  requests with the cookie. The Education addresses are separate, in
  `src/config/cors.ts`, and can only read the catalog and summaries.
- **Permissions, not role names, open most doors.** A person has roles, a role has
  permissions such as `manage_events`, and both are read from the database on each
  request, so changes apply at once. The seed creates the roles; Admin gets every
  permission.
- **Finished sign-up is a separate fact.** `registrationCompletedAt` on the user
  says sign-up is done. The sites use it to route people, and event sign-up,
  membership and voting check it too.
- **HIMTI KIT visitors have no account.** A student ID on the allowed list gets a
  separate 7-day cookie. Managing the kit needs `manage_himti_kit`.
- **Payment proofs are files, not database rows.** They are JPG, PNG or PDF up to
  1.5 MB, stored under `PRIVATE_UPLOAD_ROOT` with random names. The database keeps
  only the reference, so back up both. Only the uploader and authorised reviewers
  can open one, through the API. Everything else, such as candidate photos, is
  saved as a link.
- **Live editing uses a WebSocket.** Several people can edit one summary at
  `/api/internal/education/collaboration` when `EDUCATION_COLLABORATION=true`.

## Before you start

- Git
- **With Docker:** Docker with Compose v2. Nothing else.
- **Without Docker:** Node.js 22 (includes npm) and PostgreSQL 17.

No other HIMTI repo has to run first. You do not need Google or Resend accounts to
sign in locally.

On Windows PowerShell, type `curl.exe` where these steps say `curl`.

## Quick start without Docker

1. Get the code and its packages:

   ```bash
   git clone https://github.com/HIMTI-Binus-University/HIMTI-Internal-Backend.git
   cd HIMTI-Internal-Backend
   npm ci
   ```

2. Create the database. Open `psql -U postgres` and paste:

   ```sql
   CREATE ROLE himtiadmin LOGIN CREATEDB PASSWORD 'himtiadmin';
   CREATE DATABASE "himti-internal" OWNER himtiadmin;
   ```

   No PostgreSQL installed, but you have Docker? Do step 3 first, then run
   `docker compose up -d db`. It creates the same database.

3. Create your settings file:

   ```bash
   cp .env.example .env
   ```

4. Make a secret:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

   Then change these three lines in `.env`:

   ```dotenv
   BETTER_AUTH_SECRET=<the secret you just made>
   ENABLE_DEV_AUTO_LOGIN=true
   PRIVATE_UPLOAD_ROOT=.private-uploads
   ```

5. Create the tables and the starting data (roles, the Admin account, regions, study
   programs, courses, a membership period):

   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npm run seed
   ```

6. Start the API. It restarts when you save a file:

   ```bash
   npm run dev
   ```

7. In a second terminal, check that it runs:

   ```bash
   curl http://localhost:8000/api/health
   ```

   You should see `"status":"ok"`. Next: [sign in](#signing-in-locally).

## Quick start with Docker

1. Get the code and create your settings file:

   ```bash
   git clone https://github.com/HIMTI-Binus-University/HIMTI-Internal-Backend.git
   cd HIMTI-Internal-Backend
   cp .env.example .env
   ```

2. Make a secret with `openssl rand -base64 32`, or with
   `docker run --rm node:22-alpine node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
   Then change these two lines in `.env`:

   ```dotenv
   BETTER_AUTH_SECRET=<the secret you just made>
   ENABLE_DEV_AUTO_LOGIN=true
   ```

3. Build and start everything:

   ```bash
   docker compose up --build -d
   ```

   This starts PostgreSQL, creates the tables, adds the starting data, then starts
   the API. If one step fails, the API does not start.

4. Check that it runs:

   ```bash
   docker compose ps
   curl http://localhost:8000/api/health
   ```

   `app` and `db` should be `healthy`, and the last command should show
   `"status":"ok"`. Next: [sign in](#signing-in-locally).

After editing code, run `docker compose up --build -d` again; this setup does not
reload by itself. After editing only `.env`, `docker compose up -d` is enough.

```bash
docker compose logs -f app   # read the logs
docker compose down          # stop; your data is kept
```

Resetting the data, changing database credentials and old volumes are covered in
[docs/local-development.md](./docs/local-development.md#docker-data).

## Environment variables

`.env.example` lists every setting below. Never commit `.env`. Make a different
secret for each environment, with the command from the quick start. For the test and
live servers, real values belong in the deployment secrets.

**Needed to run and sign in**

| Name | Required? | Example or default | What it does | Without it |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | Yes, without Docker | `postgresql://himtiadmin:himtiadmin@127.0.0.1:5432/himti-internal?schema=public` | Database address. Compose replaces it | Migrations and seeds stop. The server starts and `/health` is fine, but anything using data fails |
| `BETTER_AUTH_SECRET` | Yes | A random secret | Signs session cookies, and backs up the ticket and HIMTI KIT keys below | In production the server stops. In development it uses a publicly known default, and tickets and HIMTI KIT entry fail |
| `RESEND_API_KEY` | Yes, any text | `re_local_placeholder` | [Resend](https://resend.com) key for BINUS confirmation emails | Empty: the server stops with `Missing API key`. Placeholder: everything works except sending email |
| `NODE_ENV` | Yes, locally | `development` | `development` allows the settings marked "development only" and shows error details. `production` enforces secrets | The Docker image assumes `production`. The development login then stops the server |
| `ENABLE_DEV_AUTO_LOGIN` | No | `false` | Development only. `true` turns on the [System login](#signing-in-locally) | The login is off. `true` outside development stops the server |
| `BETTER_AUTH_URL` | Yes | `http://localhost:8000` | Public address of this backend, used for Google's return address and cookies | A warning, an address guessed from each request, and unreliable Google sign-in |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Only for Google | Empty | OAuth client from the [Google Cloud console](https://console.cloud.google.com/apis/credentials) | A startup warning. Google sign-in fails; the System login still works |

**Needed by one feature**

| Name | Required? | Example or default | What it does | Without it |
| --- | --- | --- | --- | --- |
| `REGISTRATION_FRONTEND_URL` | For email | `http://localhost:3001` | Site opened by the BINUS confirmation link | Uses `FRONTEND_URL` if this line is absent. If neither is set, sending the email fails |
| `FRONTEND_URL` | No | `http://localhost:3000` | Only the fallback above | Nothing, if the line above is set |
| `PRIVATE_UPLOAD_ROOT` | With Docker | `/var/lib/himti/private-uploads` | Folder for payment proofs. Without Docker use `.private-uploads` | Uses `.private-uploads` in the project folder, which the container cannot write to. Remove the line rather than leaving it empty |
| `BUNDLE_CODE_HMAC_SECRET` | For bundles | A random secret of 32 or more characters | Protects the codes used to join an event bundle | Creating or joining a bundle returns 503 |
| `TICKET_CREDENTIAL_KEY_VERSION` | No | `v1` | Which ticket key encrypts new QR tickets | Uses `v1` |
| `TICKET_CREDENTIAL_KEY_V1` | In production | A random secret from the command above (exactly 32 bytes) | Encrypts QR ticket codes. For version `v2`, add `TICKET_CREDENTIAL_KEY_V2` and keep the old one | In development a key is made from `BETTER_AUTH_SECRET`. In production tickets return 503 |
| `HIMTI_KIT_SESSION_SECRET` | No | Empty | Signs the HIMTI KIT visitor cookie | Uses `BETTER_AUTH_SECRET`. Changing either one asks visitors for their student ID again |
| `EDUCATION_COLLABORATION` | No | `false` | `true` turns on live editing of summaries | Summaries are still saved normally, one editor at a time |
| `ENABLE_API_DOCS` | No | `false` | `true` serves `/api/docs` and `/api/openapi.json` to signed-in accounts | Both return 404 |
| `DEV_TRUSTED_ORIGINS` | No | Empty | Development only. Extra site addresses, such as a phone on your network, separated by commas: `http://192.168.1.10:3000` | Only the built-in list works. An address with a path or a trailing `/` stops the server |

**Ports and Docker**

| Name | Required? | Default | What it does |
| --- | --- | --- | --- |
| `PORT` | No | `8000` | Port the server listens on. Keep 8000 with Docker |
| `APP_PORT` | No | `8000` | Docker only: port on your computer |
| `DB_PORT` | No | `5432` | Docker only: database port on your computer |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | No | `himtiadmin`, `himtiadmin`, `himti-internal` | Docker only: used once, when the database is first created |
| `CONTAINER` | Never set it | Set by Compose | Lets the server accept connections from outside its container while the development login is on |

If you change the API port, change `BETTER_AUTH_URL` too, and the backend address in
each site's `.env`.

**Only for tests.** These are not in `.env.example`. Each turns on a check that
writes to a database, so use a throwaway one.

| Name | What it does |
| --- | --- |
| `RUN_STUDY_CLUB_DB_TESTS=true` | Study club tests |
| `RUN_PUBLIC_EDUCATION_DB_TESTS=true` | Public Education tests |
| `PUBLIC_EDUCATION_TEST_URL` | Optional: points those tests at a running server, for example `http://localhost:8000/api/public` |
| `PHASE5_POSTGRES_TEST=true` | Payment tests. Accepts only its own database on port 55435 |
| `ELECTION_REVISION_DB_TEST=1`, `AUTH_HTTP_REGRESSION=1` | Election and account tests. Accept only their own database on port 55436 |
| `ALLOW_SEED_CHECK=true` | Lets `node prisma/seed.check.mjs` run the seed twice and compare. Works on macOS and Linux, not Windows |

## Signing in locally

### Fastest: the development System login

> For development on your own computer only. Anyone who can reach the server becomes
> Admin without a password. Never turn it on for a shared or public server.

The seed creates a `System` account with the Admin role and finished sign-up. With
`NODE_ENV=development` and `ENABLE_DEV_AUTO_LOGIN=true` in `.env`, it needs no
password, Google account or email.

**In a browser:** start Internal Tools, Registration or Election, open its sign-in
page and choose **Development System login**.

**In a terminal:**

```bash
curl -c cookies.txt -X POST http://localhost:8000/api/auth/dev-login
curl -b cookies.txt http://localhost:8000/api/user/me
curl -b cookies.txt http://localhost:8000/api/roles
```

The first answers `{"success":true}`, the second shows the `System` account, and the
third lists the roles, which only an administrator can read. Delete `cookies.txt`
afterwards; it is a working sign-in.

The System account is not a BINUS member, so it cannot vote.

### Second option: your own Google account

Use this to test real sign-in or sign-up.

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials),
   create an OAuth client of type "Web application" with this redirect address:
   `http://localhost:8000/api/auth/callback/google`
2. Put its ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then
   restart the backend.
3. Sign in once with Google from any of the sites. This creates your account. Do not
   create the user by hand; the sign-in records would be missing.
4. Make that account an Admin with finished sign-up. Open the database with
   `docker compose exec db psql -U himtiadmin -d himti-internal`, or your own `psql`,
   and paste this with your email:

   ```sql
   UPDATE users
   SET status = 'ACTIVE', "registrationCompletedAt" = now(), "institutionType" = 'NON_BINUS'
   WHERE email = 'you@example.com';

   INSERT INTO user_has_roles ("userId", "roleId")
   SELECT u.id, r.id FROM users u, roles r
   WHERE u.email = 'you@example.com' AND r."roleName" = 'Admin'
   ON CONFLICT DO NOTHING;
   ```

   Both should report `1`. Reload the site. To test the sign-up steps instead, leave
   out the `UPDATE` and complete them in Registration. BINUS sign-up needs a real
   `RESEND_API_KEY`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the API and restart on changes |
| `npm run build` | Compile into `dist/` |
| `npm start` | Run the compiled API |
| `npm test` | Run the tests. Needs `.env` and `npx prisma generate`, but no database |
| `npx eslint src prisma --ext .ts` | Check the code style rules |
| `npx prettier . --check` | Check formatting |
| `npx prisma validate` | Check the database schema file |
| `npx prisma migrate deploy` | Apply new migrations |
| `npx prisma migrate status` | Show which migrations are applied |
| `npx prisma migrate dev --name <change-name>` | Create a migration after editing the schema |
| `npx prisma studio` | Browse the database at http://localhost:5555 |
| `npm run seed` | Add missing starting data. Safe to repeat; course codes and descriptions are reset |
| `npm run seed:permissions` | Add only missing permissions and roles. Runs on every deployment |
| `npm run seed:courses` | Add only missing courses |
| `npm run seed:education-roles` | Add the Education team roles |
| `npm run seed:election` | Add a [demo election](./docs/local-development.md#election-demo) |
| `npm run contract:generate` | Update `openapi.json` and its types after changing an endpoint |
| `npm run contract:distribute -- <path>` | Copy the types over a site's existing `src/generated/openapi.ts` |

Before a pull request, run `npm test`, `npm run build` and `npx prisma validate`,
then eslint and prettier on the files you changed. The whole repo does not pass those
two yet.

## Where things live

| Folder | What is in it |
| --- | --- |
| `src/index.ts` | Starts the server |
| `src/routes/routes.ts` | Connects every feature to its path |
| `src/features/<name>/` | One folder per feature: routes, controller, service, repository, schema, docs and tests |
| `src/middleware/` | Sign-in, permission, body size and error handling |
| `src/config/` | Database, allowed sites, rate limit |
| `src/storage/` | Private files |
| `src/docs/` | Builds `openapi.json` |
| `src/generated/` | Generated types. Do not edit by hand |
| `prisma/` | Database schema, migrations and seeds |
| `docs/` | Longer guides |

**To add an endpoint:**

1. Add it to the feature's `...Routes.ts`, with `requireAuth` and
   `requirePermission('...')` unless it is public. Put input rules in `...Schema.ts`,
   decisions in `...Service.ts` and database queries in `...Repository.ts`.
2. For a new feature, register its routes in `src/routes/routes.ts`, its docs in
   `src/docs/openapi.ts`, and its tests in the `test` script of `package.json`.
3. For a new permission, add it to `prisma/seedPermissions.ts`. Add it to
   `ADMIN_ONLY_PERMISSIONS` too, unless the manager roles should get it.
4. For a new table or column, edit `prisma/schema.prisma` and create a migration.
   Commit both. Never edit a migration that already ran on a shared database.
5. Describe it in `...Docs.ts` and run `npm run contract:generate`. `npm test` fails
   when `openapi.json` is out of date.

Imports use `@/` for `src/` and end in `.js`, also for TypeScript files.

## Branches and releases

Work on your own branch and open a pull request into `dev`.

| Push to | Deploys to |
| --- | --- |
| `dev` | https://dev-api.himtibinus.or.id |
| `main` | https://api.himtibinus.or.id |

GitHub Actions builds the image, applies migrations, adds missing permissions, then
restarts the API. **It does not run the tests**, so run them before you merge. If a
migration fails, the running version stays.

To undo a release, revert the change and push again. This does not undo a database
migration; that needs a new migration.

When a change needs both the backend and a site, release the backend first. Details
are in [DEPLOYMENT.md](./DEPLOYMENT.md).

## Common problems

| What you see | What to do |
| --- | --- |
| `Missing API key. Pass it to the constructor` | `RESEND_API_KEY` is empty. Put any text there |
| `ENABLE_DEV_AUTO_LOGIN requires NODE_ENV=development` | Set `NODE_ENV=development`, or turn the login off |
| `Can't reach database server at localhost:...` | Use `127.0.0.1` instead of `localhost` in `DATABASE_URL`, and check that PostgreSQL runs on that port |
| `/api/health` is fine but everything else fails | The health check does not use the database. Check `DATABASE_URL` and run `npx prisma migrate deploy` |
| `port is already allocated`, or `EADDRINUSE` | Something else uses 8000 or 5432. With Docker, change `APP_PORT` or `DB_PORT`; without, change `PORT`. Then update `BETTER_AUTH_URL` or `DATABASE_URL` to match |
| `Seed the System administrator first` | Run `npm run seed`, or `docker compose run --rm seed` |
| The **Development System login** button is missing | Open http://localhost:8000/api/auth/dev-login. If it shows `false`, check both settings and restart. With Docker use `docker compose up -d`; `restart` does not reread `.env` |
| `Missing or null Origin` when repeating the login with `curl -b` | Send the login without the old cookie, as shown above |
| `Invalid origin`, or a CORS error in the browser | The site's address is not trusted. Use the ports listed above, or add yours to `DEV_TRUSTED_ORIGINS` |
| Google shows `redirect_uri_mismatch` | The address in Google must match `BETTER_AUTH_URL` followed by `/api/auth/callback/google` |
| `Too many request, please try again later` | The limit is 500 requests in 10 minutes. Restart the backend to clear it locally |
| Uploading a payment proof fails | Check `PRIVATE_UPLOAD_ROOT`: `.private-uploads` without Docker, the default with Docker |
| Database password errors after changing `DB_PASSWORD` | Docker keeps the first password. See [Docker data](./docs/local-development.md#docker-data) |
| Prettier reports nearly every file on Windows | Git changed the line endings. Use `npx prettier . --check --end-of-line auto` |
