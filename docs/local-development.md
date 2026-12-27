# Local development reference

Extra detail for the [README](../README.md). Everything here is for your own computer
only.

## Docker data

Docker keeps your data in two volumes: `postgres_data` (the database) and
`private_uploads` (payment proofs). Both survive `docker compose down` and rebuilds.

### Start again with an empty database

> This permanently deletes the local database and uploaded files.

```bash
docker compose down --volumes
docker compose up --build -d
```

### Changed credentials or an old volume

PostgreSQL uses `DB_USER`, `DB_PASSWORD` and `DB_NAME` only when it creates an empty
database. Changing them later does nothing to an existing volume, and the API then
cannot connect.

- If the data can go, start again as above.
- If you need the data, put the old values back in `.env`, or create the new role and
  database yourself with `psql`.

A volume made by another major version of PostgreSQL does not start with version 17.
Export the data with the old version first, or start again.

### Run the starting data again

The `seed` service runs on every `docker compose up`. It adds what is missing and
keeps your active membership period and region settings. To run it alone:

```bash
docker compose run --rm seed
```

### Look at the data

```bash
docker compose exec db psql -U himtiadmin -d himti-internal
```

For a browser view:

```bash
docker compose run --rm -p 127.0.0.1:5555:5555 app npx prisma studio --hostname 0.0.0.0 --port 5555 --browser none
```

Then open http://localhost:5555. Stop it with Ctrl+C.

## Election demo

`npm run seed:election` adds one open election, `[DEMO] HIMTI Election`, so you can
see voting and results without real people. It never runs by itself.

Run the migrations and `npm run seed` first.

| | Without Docker | With Docker |
| --- | --- | --- |
| Create it | `npm run seed:election` | `docker compose exec app npm run seed:election` |
| Clear its votes and reopen it | `npm run seed:election -- --reset` | `docker compose exec app npm run seed:election -- --reset` |

**What you get**

- Three candidates and 40 made-up voters.
- 30 anonymous votes, split 15, 10 and 5. Ten voters have not voted.
- Voting that opened yesterday and closes seven days from now. Both debates are over.

Close and publish it in Internal Tools to see the results and winner reveal. To see
only the animation, use **Replay reveal** on the election site.

**Good to know**

- Candidates have no photo or video. Add the links in Internal Tools; a reset keeps
  them.
- The made-up voters cannot sign in. To cast a vote yourself, use a real account that
  may vote. The System account cannot.
- Running it again changes nothing. `--reset` deletes every vote in the demo,
  including yours, and leaves other elections and accounts alone.
- Do not change the demo's `demo-election` address name. The script uses it to find
  the demo.
- It stops if another election is open, if `NODE_ENV` is not `development` or `test`,
  or if the database is not on your computer.

## Tests that need a database

`npm test` skips five checks that write to a database. To run them, use a throwaway
database with migrations and the seed applied, never one you want to keep.

```bash
RUN_STUDY_CLUB_DB_TESTS=true npx tsx --test src/features/study-clubs/*.test.ts
RUN_PUBLIC_EDUCATION_DB_TESTS=true npx tsx --test src/features/public-education/*.test.ts
```

In PowerShell, set the variable first: `$env:RUN_STUDY_CLUB_DB_TESTS='true'`.

The payment, election and account tests accept only a database with a fixed address,
port and user. The top of each test file shows what it expects.
