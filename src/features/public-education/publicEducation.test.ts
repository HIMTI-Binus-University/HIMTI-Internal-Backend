import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { apiCors } from '@/config/cors.js';
import { prisma } from '@/config/prisma.js';
import { publicEducationRepository } from './publicEducationRepository.js';
import { publicDocument, publicEducationService } from './publicEducationService.js';

test('Education origins can read only the public Education endpoints without credentials', async () => {
   const app = express();
   app.use(apiCors);
   app.use((_req, res) => res.sendStatus(200));
   const server = app.listen(0, '127.0.0.1');
   await new Promise<void>((resolve) => server.once('listening', resolve));
   const address = server.address();
   assert.ok(address && typeof address !== 'string');
   const base = `http://127.0.0.1:${address.port}`;
   const education = 'https://dev-education.himtibinus.or.id';
   const admin = 'https://dev-admin.himtibinus.or.id';

   try {
      const cases = [
         ['/api/public/catalog', education, education, null],
         ['/api/public/summaries/example', education, education, null],
         ['/api/public/catalog', `${education}.example`, null, 'true'],
         ['/api/auth/get-session', education, null, 'true'],
         ['/api/internal/education/course-groups', education, null, 'true'],
         ['/api/public/catalog', admin, admin, 'true'],
      ] as const;
      for (const [path, origin, allowOrigin, allowCredentials] of cases) {
         const response = await fetch(`${base}${path}`, {
            headers: { Origin: origin },
         });
         assert.equal(
            response.headers.get('access-control-allow-origin'),
            allowOrigin,
         );
         assert.equal(
            response.headers.get('access-control-allow-credentials'),
            allowCredentials,
         );
         await response.text();
      }
   } finally {
      await new Promise<void>((resolve, reject) => {
         server.close((error) => (error ? reject(error) : resolve()));
      });
   }
});

test('Tiptap converts stored Markdown without exposing unsafe URLs or raw HTML nodes', () => {
   const doc = publicDocument(
      '# Section\n\n**Bold** $x^2$ [safe](https://example.org) [bad](javascript:alert) [private](https://u:p@example.org) [signed](https://example.org/?token=secret) [local](https://127.0.0.1/)\n\n' +
         '![Diagram](https://example.org/diagram.png)\n\n![Unsafe](http://example.org/diagram.png)\n\n' +
         '| A | B |\n|---|---|\n| 1 | 2 |\n\n```python\nprint(1)\n```\n\n<b>text</b>',
   );
   const json = JSON.stringify(doc);
   for (const type of [
      'heading',
      'bold',
      'inlineMath',
      'link',
      'image',
      'table',
      'codeBlock',
   ])
      assert.ok(json.includes(`"type":"${type}"`), type);
   assert.match(json, /"level":2/);
   assert.doesNotMatch(
      json,
      /javascript:|https:\/\/u:p|http:\/\/example|token=secret|127\.0\.0\.1|"type":"html"/,
   );
   assert.deepEqual(publicDocument(''), { type: 'doc', content: [] });
   assert.throws(() => publicDocument('a'.repeat(256 * 1024 + 1)));
   assert.throws(() => publicDocument(`$${'a'.repeat(2049)}$`));
});

test(
   'public endpoints use the DB and never return drafts, private sessions or internal fields',
   {
      skip: process.env.RUN_PUBLIC_EDUCATION_DB_TESTS !== 'true',
   },
   async () => {
      process.env.RESEND_API_KEY ??= 'test';
      const { default: routes } = await import('@/routes/routes.js');
      const key = `public-test-${crypto.randomUUID().slice(0, 12)}`;
      const app = express();
      app.use('/api', routes);
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const base =
         process.env.PUBLIC_EDUCATION_TEST_URL ??
         `http://127.0.0.1:${address.port}/api/public`;
      try {
         await prisma.course.createMany({
            data: [
               { id: key, code: key, name: key },
               {
                  id: `${key}-hidden`,
                  code: null,
                  name: `${key}-hidden`,
               },
            ],
         });
         const content = '## Markdown\n\n**Never stored as JSON.**';
         const summary = {
            title: 'Summary',
            content,
            pic: 'Private PIC',
            academicPeriod: '2026/2027',
            examType: 'Mid Exam',
            status: 'PUBLISHED' as const,
         };
         await prisma.responsi.createMany({
            data: [
               { ...summary, id: key, courseId: key },
               {
                  ...summary,
                  id: `${key}-draft`,
                  courseId: key,
                  status: 'DRAFT',
               },
               { ...summary, id: `${key}-hidden`, courseId: `${key}-hidden` },
            ],
         });
         await prisma.responsiPublication.create({
            data: {
               id: key,
               courseId: key,
               title: summary.title,
               academicPeriod: summary.academicPeriod,
               examType: summary.examType,
               content,
            },
         });
         const region = await prisma.region.findFirstOrThrow({
            where: { status: 'ACTIVE' },
            select: { id: true, name: true },
         });
         const session = {
            title: 'Session',
            courseId: key,
            type: 'Responsi',
            startsAt: new Date('2026-11-23T19:00:00Z'),
            endsAt: new Date('2026-11-23T20:00:00Z'),
            createdBy: 'Private user',
            updatedBy: 'Private user',
            meetingUrl: 'https://zoom.us/j/123456789?pwd=meeting-passcode',
            registrationUrl: 'https://example.org/registrants',
         };
         await prisma.studyClubSession.createMany({
            data: [
               { ...session, id: key, isPublic: true },
               {
                  ...session,
                  id: `${key}-partial`,
                  isPublic: true,
                  location: 'Lab',
                  regionId: region.id,
                  meetingUrl: '',
               },
               {
                  ...session,
                  id: `${key}-unsafe`,
                  isPublic: true,
                  meetingUrl: 'https://user:password@example.org/meeting',
                  registrationUrl: 'http://example.org/register',
               },
               { ...session, id: `${key}-private` },
               { ...session, id: `${key}-demo`, isPublic: true, isDemo: true },
               {
                  ...session,
                  id: `${key}-hidden`,
                  courseId: `${key}-hidden`,
                  isPublic: true,
               },
            ],
         });
         await prisma.educationVideo.create({
            data: {
               sessionId: key,
               title: 'Recording',
               youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
               youtubeVideoId: 'dQw4w9WgXcQ',
               status: 'PUBLISHED',
            },
         });
         const response = await fetch(`${base}/catalog`);
         assert.equal(response.status, 200);
         assert.equal(response.headers.get('cache-control'), 'no-store');
         const { courses, summaries, events, regions } = await response.json();
         assert.deepEqual(
            regions.find((item: { id: string }) => item.id === region.id),
            region,
         );
         assert.deepEqual(
            courses.filter((course: { id: string }) => course.id.startsWith(key)),
            [{ id: key, code: key, name: key, icon: null, description: '' }],
         );
         const visibleSummaries = summaries.filter((row: { id: string }) =>
            row.id.startsWith(key),
         );
         assert.deepEqual(visibleSummaries, [
            {
               id: key,
               title: 'Summary',
               courseId: key,
               academicPeriod: '2026/2027',
               examType: 'Mid Exam',
               contributors: [],
            },
         ]);
         const eventMetadata = {
            title: 'Session',
            lecturer: null,
            courseId: key,
            type: 'Responsi',
            startsAt: '2026-11-23T19:00:00.000Z',
            endsAt: '2026-11-23T20:00:00.000Z',
            location: '',
            regionId: null,
            description: '',
         };
         assert.deepEqual(
            events.filter((row: { id: string }) => row.id.startsWith(key)),
            [
               {
                  ...eventMetadata,
                  id: key,
                  meetingUrl: session.meetingUrl,
                  registrationUrl: session.registrationUrl,
                  recordingUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
               },
               {
                  ...eventMetadata,
                  id: `${key}-partial`,
                  location: 'Lab',
                  regionId: region.id,
                  registrationUrl: session.registrationUrl,
               },
               { ...eventMetadata, id: `${key}-unsafe` },
            ],
         );
         const sessionIds = async (courseId: string) => {
            const result = await fetch(
               `${base}/education/sessions?courseId=${courseId}`,
            );
            assert.equal(result.status, 200);
            return (await result.json()).data.map(
               (row: { id: string }) => row.id,
            );
         };
         assert.deepEqual(await sessionIds(key), [
            key,
            `${key}-partial`,
            `${key}-unsafe`,
         ]);
         assert.deepEqual(await sessionIds(`${key}-hidden`), []);
         const detail = await fetch(`${base}/summaries/${key}`);
         assert.equal(detail.status, 200);
         assert.deepEqual(await detail.json(), {
            ...visibleSummaries[0],
            content: publicDocument(content),
         });
         assert.equal((await fetch(`${base}/summaries/bad.id`)).status, 400);
         await prisma.$transaction([
            prisma.responsi.update({
               where: { id: key },
               data: { status: 'ARCHIVED' },
            }),
            prisma.responsiPublication.delete({ where: { id: key } }),
         ]);
         for (const id of [
            key,
            `${key}-draft`,
            `${key}-hidden`,
            `${key}-missing`,
         ]) {
            const result = await fetch(`${base}/summaries/${id}`);
            assert.equal(result.status, 404);
            assert.deepEqual(await result.json(), {
               error: { code: 'NOT_FOUND', message: 'Not found' },
            });
         }
         assert.equal(
            (await prisma.responsi.findUniqueOrThrow({ where: { id: key } }))
               .content,
            content,
         );
      } finally {
         server.close();
         await prisma.educationVideo.deleteMany({ where: { sessionId: key } });
         await prisma.studyClubSession.deleteMany({
            where: { courseId: { in: [key, `${key}-hidden`] } },
         });
         await prisma.course.deleteMany({
            where: { id: { in: [key, `${key}-hidden`] } },
         });
         await prisma.$disconnect();
      }
   },
);

test('catalog separates tutor videos from session recordings and handles an absent hero', async (t) => {
   const regions = [{ id: 'kemanggisan', name: 'Kemanggisan' }];
   const hero = { text: 'Register', link: 'https://himti.or.id' };
   const video = { id: 'v', title: 'SQL', tutor: 'Raka', youtubeVideoId: 'dQw4w9WgXcQ' };
   const row = {
      id: 'db', code: 'DB', name: 'Databases', icon: 'Database',
      summaryPublications: [], videos: [video],
      studyClubSessions: [{
         id: 's', title: 'Joins', type: 'Study Club', lecturer: 'Ayu', location: 'Lab',
         regionId: 'kemanggisan',
         description: '', startsAt: new Date(0), endsAt: new Date(1000), videos: [video],
      }],
   };
   const mock = t.mock.method(publicEducationRepository, 'catalog', async () => [[row], hero, regions]);
   const data = await publicEducationService.catalog();
   assert.deepEqual(data.regions, regions);
   assert.equal(data.events[0]?.regionId, 'kemanggisan');
   assert.deepEqual(data.announcement, hero);
   assert.equal(data.courses[0]?.icon, 'Database');
   assert.equal(data.events[0]?.lecturer, 'Ayu');
   assert.deepEqual(data.videos, [{ ...video, courseId: 'db', youtubeUrl: data.events[0]?.recordingUrl }]);
   mock.mock.mockImplementation(async () => [[], null, []]);
   assert.equal((await publicEducationService.catalog()).announcement, null);
});

test('catalog and summary detail preserve the academic period without a course term', async (t) => {
   const course = { id: 'db', code: 'DB', name: 'Databases', icon: null, description: '' };
   const summary = { id: 'mid', title: 'SQL', academicPeriod: '2026/2027', examType: 'Mid Exam' };
   const metadata = { ...summary, courseId: course.id, contributors: [] };
   t.mock.method(publicEducationRepository, 'catalog', async () => [
      [{ ...course, summaryPublications: [summary], videos: [], studyClubSessions: [] }],
      null,
      [],
   ]);
   t.mock.method(publicEducationRepository, 'summary', async () => ({
      ...summary, course, content: 'Queries',
   }));

   const catalog = await publicEducationService.catalog();
   assert.deepEqual(catalog.courses, [course]);
   assert.deepEqual(catalog.summaries, [metadata]);
   assert.deepEqual(await publicEducationService.summary(summary.id), {
      ...metadata,
      content: publicDocument('Queries'),
   });
});
