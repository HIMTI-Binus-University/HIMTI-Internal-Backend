# Study Clubs

Study Club and Responsi schedules use the separate `src/features/study-clubs`
module and `study_club_sessions` table. They reuse the existing course groups,
authentication, and Education permission checks.

Summaries also store `summaryType` (`Responsi` or `Study Club`) for creation,
editing, and filtering before pagination. The additive migration defaults existing
summaries to `Responsi` and preserves their content. Updates that omit the field
preserve its existing value.

## Local Docker setup

Follow the [README](./README.md#quick-start-with-docker). Compose applies the
migrations and adds the courses that a session needs. There is no demo seed: Study
Club lists start empty. All session dates are stored as timezone-aware timestamps; the frontend
displays and edits WIB (UTC+7).

## API

The admin endpoints require an active session and `manage_education`:

- `GET /api/internal/education/study-clubs`: search, course/type/schedule filters,
  pagination (`page`, `limit`, maximum 100). Upcoming includes ongoing sessions.
- `POST /api/internal/education/study-clubs`: create a session.
- `GET /api/internal/education/study-clubs/:sessionId`: session details.
- `PATCH /api/internal/education/study-clubs/:sessionId`: partial update.

Creation requires title, type (`Study Club` or `Responsi`), courseId, description,
startsAt, endsAt, location, meetingUrl, registrationUrl, and nullable capacity.
`lecturer`, `regionId` and `isPublic` are optional.
Use empty strings for optional text and links. Dates must include a timezone.
A location or meeting URL is required; capacity is informational only.
Registration happens at `registrationUrl`; the backend does not take sign-ups.

One endpoint is public and needs no session:

- `GET /api/public/education/sessions`: sessions with `isPublic` set to true, with
  their public recordings. Filters are `courseId`, `from`, `to`, `view` (`all`,
  `upcoming`, `recent-recordings`), `page` and `limit`. It leaves out `meetingUrl`.

## Verification

```bash
npm test
npm run build
RUN_STUDY_CLUB_DB_TESTS=true npx tsx --test src/features/study-clubs/*.test.ts
```

The last command writes to the database in `DATABASE_URL`, which must have the
migrations and seed applied. It creates and removes only its own test sessions; use a
throwaway database anyway.
