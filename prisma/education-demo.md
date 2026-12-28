# One-time Education data for Komsat testing

Run this manually on the VPS after the reviewed backend image reaches **dev** and its migrations have finished. The data will be visible to visitors on the dev Education site. Keep these commands out of deployment scripts and cron jobs.

The backend deployment workflow uses `/opt/himti-platform`, profile `dev`, service `internal-backend-dev` and `env/internal-backend-dev.env`. The running container inherits `DATABASE_URL` and `BETTER_AUTH_URL`. The Dockerfile sets `NODE_ENV=production` even for dev.

## 1. Confirm the target and preview

Obtain the **dev** PostgreSQL hostname, port and database name from the infrastructure owner or an independent inventory. Enter only `host:port/database` at the prompt. Use the hostname as seen from the container and port `5432` if omitted. Never paste a connection URL, username or password.

```sh
cd /opt/himti-platform
printf 'Confirmed dev host:port/database: '
read -r EDUCATION_DEMO_TARGET
docker compose --profile dev exec -T \
  -e EDUCATION_DEMO_TARGET="$EDUCATION_DEMO_TARGET" \
  internal-backend-dev npm run seed:education-demo -- --preview
```

Preview runs a read-only transaction. The database name must contain a separate `dev` or `development` segment delimited by hyphens or underscores. The script checks the supplied identity against the container URL, verifies the connected database and `public` schema, and requires `BETTER_AUTH_URL=https://dev-api.himtibinus.or.id` (optional trailing slash). Only `schema=public` and `sslmode` URL parameters are supported. If any check fails, stop and review the configuration. Do not override the container URLs.

## 2. Apply once

Review the counts and calendar date. In the same shell, run:

```sh
docker compose --profile dev exec -T \
  -e EDUCATION_DEMO_TARGET="$EDUCATION_DEMO_TARGET" \
  internal-backend-dev npm run seed:education-demo -- --apply-dev
unset EDUCATION_DEMO_TARGET
```

Use the date printed by **apply**. The script picks a free WIB date at execution time. On the dev Schedule page, select that month and clear all filters. Expect two chips and `+3 more`. Select the date to see five sessions, then return to the monthly agenda. Each of the four featured regions should show its onsite session and the online session on that date.

The transaction inserts the whole batch or rolls back. A retry skips the batch if any `komsat-demo-v1-` summary, session or video remains. It preserves team edits, including unpublished content. Existing announcements, even inactive ones, are left alone. The script never refreshes dates or removes data.
