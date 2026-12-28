import { PrismaClient, type Prisma } from '@prisma/client';
import { syllabusCourses } from './seed-course-data.js';
import {
   campuses,
   courses,
   notes,
   prefix,
   slots,
   tutors,
   videos,
} from './education-demo-data.js';

class Refusal extends Error {}

function target() {
   const { DATABASE_URL, BETTER_AUTH_URL, EDUCATION_DEMO_TARGET } = process.env;
   const [mode, ...extra] = process.argv.slice(2);
   if (extra.length || !['--preview', '--apply-dev'].includes(mode))
      throw new Refusal('Specify exactly --preview or --apply-dev.');
   const url = URL.parse(DATABASE_URL ?? '');
   const name = url?.pathname.slice(1) ?? '';
   if (
      !url ||
      !['postgresql:', 'postgres:'].includes(url.protocol) ||
      !/^[a-z0-9.-]+$/i.test(url.hostname) ||
      url.hash ||
      ![...url.searchParams].every(
         ([key, value]) =>
            (key === 'schema' && value === 'public') || key === 'sslmode',
      ) ||
      !/^[a-z0-9_-]+$/i.test(name) ||
      !/(^|[-_])dev(elopment)?($|[-_])/i.test(name) ||
      /prod|live|staging/i.test(`${url.hostname}/${name}/${url.username}`) ||
      EDUCATION_DEMO_TARGET !==
         `${url.hostname}:${url.port || '5432'}/${name}` ||
      !/^https:\/\/dev-api\.himtibinus\.or\.id\/?$/.test(BETTER_AUTH_URL ?? '')
   )
      throw new Refusal(
         'Expected the dev API and a confirmed dev PostgreSQL host:port/database in EDUCATION_DEMO_TARGET.',
      );
   return { name, apply: mode === '--apply-dev', datasourceUrl: DATABASE_URL };
}

const day = 86_400_000;
const wib = 7 * 3_600_000;
const date = (time: number) => new Date(time + wib).toISOString().slice(0, 10);

async function schedule(tx: Prisma.TransactionClient) {
   const today = Date.parse(`${date(Date.now())}T00:00:00+07:00`);
   const existing = await tx.studyClubSession.findMany({
      where: {
         isPublic: true,
         isDemo: false,
         startsAt: { gte: new Date(today), lt: new Date(today + 36 * day) },
      },
      select: { startsAt: true },
   });
   const busy = new Set(existing.map((row) => date(row.startsAt.getTime())));
   for (let offset = 2; offset <= 35; offset++) {
      const focus = today + offset * day;
      // Keep the extra public agenda rows in the same calendar month.
      if (
         !busy.has(date(focus)) &&
         date(focus).slice(0, 7) === date(focus + 4 * day).slice(0, 7)
      )
         return { today, focus };
   }
   throw new Refusal('No free five-session date in the next 35 days.');
}

async function seed(
   tx: Prisma.TransactionClient,
   { name, apply }: ReturnType<typeof target>,
) {
   if (!apply) await tx.$executeRaw`SET TRANSACTION READ ONLY`;
   const [db] = await tx.$queryRaw<{ name: string; schema: string }[]>`
      SELECT current_database() AS name, current_schema() AS schema`;
   if (db.name !== name || db.schema !== 'public')
      throw new Refusal(
         'Connected database or schema does not match the dev target.',
      );

   // This batch commits atomically. Never recreate deleted rows or republish edits on a retry.
   const owned = { id: { startsWith: prefix } };
   if (
      (await tx.responsi.count({ where: owned })) ||
      (await tx.studyClubSession.count({ where: owned })) ||
      (await tx.educationVideo.count({ where: owned }))
   )
      return 'Inserted 0; skipped existing Komsat batch.';

   const { today, focus } = await schedule(tx);
   const courseIds = new Map<string, string>();
   const missingCourses = [];
   for (const code of Object.values(courses)) {
      const reference = syllabusCourses.find((c) => c.code === code)!;
      const matches = await tx.course.findMany({
         where: {
            OR: [
               { code: { equals: code, mode: 'insensitive' } },
               { name: { equals: reference.name, mode: 'insensitive' } },
            ],
         },
         select: { id: true, code: true, status: true },
      });
      const [current] = matches;
      if (
         matches.length > 1 ||
         (current &&
            (current.status !== 'ACTIVE' ||
               current.code?.toUpperCase() !== code ||
               !/^[A-Za-z0-9_-]{1,128}$/.test(current.id)))
      )
         throw new Refusal(`Inactive or conflicting course: ${code}.`);
      const id = current?.id ?? `${prefix}course-${code}`;
      if (!current) missingCourses.push({ ...reference, id });
      courseIds.set(code, id);
   }
   const regionIds = new Map<string, string>();
   const missingRegions = [];
   for (const [key, regionName] of Object.entries(campuses)) {
      const matches = await tx.region.findMany({
         where: {
            OR: [
               { id: key },
               { name: { equals: regionName, mode: 'insensitive' } },
            ],
         },
      });
      const [current] = matches;
      if (
         matches.length > 1 ||
         (current &&
            (current.status !== 'ACTIVE' ||
               current.name.toLowerCase() !== regionName.toLowerCase()))
      )
         throw new Refusal(`Inactive or conflicting region: ${key}.`);
      if (!current) missingRegions.push({ id: key, name: regionName });
      regionIds.set(key, current?.id ?? key);
   }
   const hero = await tx.educationAnnouncement.findUnique({
      where: { id: 'hero' },
   });
   const published = notes.filter((note) => !('draft' in note)).length;
   const references = missingCourses.length + missingRegions.length;
   const skipped =
      courseIds.size + regionIds.size - references + Number(Boolean(hero));
   const total =
      references +
      notes.length +
      2 * published +
      slots.length +
      videos.length +
      Number(!hero);
   const report = `${apply ? 'Inserted' : 'Would insert'} ${total} rows: ${references} references, ${notes.length} summaries, ${published} publications + ${published} versions, ${slots.length} sessions, ${videos.length} videos, ${hero ? 0 : 1} announcement. Skipped ${skipped} existing rows. Five public sessions: ${date(focus)} WIB.`;
   if (!apply) return report;

   await tx.course.createMany({ data: missingCourses });
   await tx.region.createMany({ data: missingRegions });
   for (const note of notes) {
      const snapshot = {
         title: `[TEST] ${note.title}`,
         courseId: courseIds.get(courses[note.course])!,
         academicPeriod: note.academicPeriod,
         examType: note.examType,
         content: note.content,
      };
      const id = `${prefix}summary-${note.key}`;
      const draft = 'draft' in note;
      await tx.responsi.create({
         data: {
            id,
            ...snapshot,
            pic: tutors[0],
            status: draft ? 'DRAFT' : 'PUBLISHED',
         },
      });
      if (!draft) {
         await tx.responsiPublication.create({ data: { id, ...snapshot } });
         await tx.responsiVersion.create({
            data: {
               id: `${id}-v1`,
               responsiId: id,
               version: 'v1',
               status: 'PUBLISHED',
               content: note.content,
            },
         });
      }
   }
   await tx.studyClubSession.createMany({
      data: slots.map(
         ([key, course, title, type, campus, offset, hour], index) => {
            const start =
               (offset < 0 ? today : focus) + offset * day + hour * 3_600_000;
            return {
               id: `${prefix}session-${key}`,
               title: `[TEST] ${title}`,
               type,
               courseId: courseIds.get(courses[course])!,
               regionId: campus ? regionIds.get(campus)! : null,
               location: campus ? `${campuses[campus]} - Test Lab` : 'Online',
               startsAt: new Date(start),
               endsAt: new Date(start + 90 * 60_000),
               lecturer: tutors[index % tutors.length],
               capacity: campus ? 30 : 80,
               description:
                  'Synthetic Komsat testing session. No real event or registration.',
               isDemo: false,
               isPublic: key !== 'rehearsal',
               createdBy: 'komsat-demo',
               updatedBy: 'komsat-demo',
            };
         },
      ),
   });
   await tx.educationVideo.createMany({
      data: videos.map((video, index) => ({
         id: `${prefix}video-${video.id}`,
         title: `[TEST] ${video.title}`,
         tutor: tutors[index % tutors.length],
         courseId:
            'course' in video ? courseIds.get(courses[video.course])! : null,
         sessionId:
            'session' in video ? `${prefix}session-${video.session}` : null,
         youtubeUrl: `https://www.youtube.com/watch?v=${video.id}`,
         youtubeVideoId: video.id,
         status: 'draft' in video ? 'DRAFT' : 'PUBLISHED',
      })),
   });
   if (!hero)
      await tx.educationAnnouncement.create({
         data: {
            id: 'hero',
            active: true,
            text: '[TEST] Komsat calendar practice: find five sessions on one day.',
            link: `https://dev-education.himtibinus.or.id/study-clubs?month=${date(focus).slice(0, 7)}`,
         },
      });
   return report;
}

async function main() {
   const options = target();
   const prisma = new PrismaClient({
      datasourceUrl: options.datasourceUrl,
      log: [],
   });
   try {
      console.log(
         await prisma.$transaction((tx) => seed(tx, options), {
            isolationLevel: 'Serializable',
            timeout: 30_000,
         }),
      );
   } finally {
      await prisma.$disconnect();
   }
}

main().catch((error) => {
   // Connection and ORM errors may include sensitive configuration.
   console.error(
      error instanceof Refusal
         ? error.message
         : 'Education demo failed. Check dev connectivity, migrations and record conflicts, then preview again.',
   );
   process.exitCode = 1;
});
