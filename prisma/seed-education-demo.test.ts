import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { prefix } from './education-demo-data.js';

const origin = 'https://dev-api.himtibinus.or.id';
function run(
   url: string,
   mode: string,
   api = origin,
   expected = new URL(url).host + new URL(url).pathname,
) {
   const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'prisma/seed-education-demo.ts', mode],
      {
         encoding: 'utf8',
         env: {
            ...process.env,
            DATABASE_URL: url,
            BETTER_AUTH_URL: api,
            EDUCATION_DEMO_TARGET: expected,
            NODE_ENV: 'production',
         },
      },
   );
   assert.doesNotMatch(result.stdout + result.stderr, /secret-canary/);
   return result;
}

test('rejects missing consent, wrong API, ambiguous and production targets before connecting', () => {
   const base = 'postgresql://user:secret-canary@127.0.0.1:1/';
   const dev = base + 'himti_dev';
   for (const result of [
      run(dev, ''),
      run(dev, '--apply-dev', origin, ''),
      run(dev, '--apply-dev', origin, '127.0.0.1:1/other_dev'),
      run(dev, '--apply-dev', 'https://api.himtibinus.or.id'),
      run(base + 'himti', '--apply-dev'),
      run(base + 'himti_prod', '--apply-dev'),
      run(base + 'himti_dev_prod', '--apply-dev'),
      run(dev + '?schema=production', '--apply-dev'),
      run(dev + '?host=other', '--apply-dev'),
   ]) {
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Specify exactly|Expected the dev API/);
   }
});

// Opt-in only, against a fresh local cluster with migrations applied. Never use the app's URL.
const url = process.env.EDUCATION_DEMO_TEST_URL;
test(
   'one batch is visible through the real public service and survives a retry',
   { skip: !url },
   async (t) => {
      assert.ok(
         url &&
            /^postgresql:\/\/edu_test@127\.0\.0\.1:\d+\/himti_education_dev_test$/.test(
               url,
            ),
      );
      process.env.DATABASE_URL = url;
      const { prisma } = await import('../src/config/prisma.js');
      const { publicEducationService: api } =
         await import('../src/features/public-education/publicEducationService.js');
      t.after(() => prisma.$disconnect());
      assert.equal(await prisma.course.count(), 0);
      assert.equal(await prisma.educationAnnouncement.count(), 0);
      const preview = run(url, '--preview');
      assert.equal(preview.status, 0, preview.stderr);
      assert.match(preview.stdout, /Would insert/);
      assert.equal(await prisma.course.count(), 0);
      const applied = run(url, '--apply-dev');
      assert.equal(applied.status, 0, applied.stderr);
      const catalog = await api.catalog();
      assert.match(catalog.announcement!.text, /^\[TEST\]/);
      assert.equal(catalog.summaries.length, 4);
      assert.equal(catalog.videos.length, 3);
      assert.equal(catalog.events.length, 12);
      assert.equal(
         catalog.events.filter(
            (e) => e.recordingUrl && Date.parse(e.endsAt) < Date.now(),
         ).length,
         2,
      );
      assert.ok(
         catalog.events.every((e) => !e.meetingUrl && !e.registrationUrl),
      );
      const focus = applied.stdout.match(/(\d{4}-\d\d-\d\d) WIB/)![1];
      const sessions = catalog.events.filter((e) =>
         new Date(Date.parse(e.startsAt) + 7 * 3600000)
            .toISOString()
            .startsWith(focus),
      );
      assert.equal(sessions.length, 5);
      assert.ok(sessions.every((e) => Date.parse(e.startsAt) > Date.now()));
      assert.equal(new Set(sessions.map((e) => e.startsAt)).size, 5);
      assert.equal(new Set(sessions.map((e) => e.type)).size, 2);
      assert.equal(new Set(sessions.map((e) => e.regionId)).size, 5);
      assert.ok(
         sessions.every((e) =>
            e.regionId
               ? catalog.regions.some((r) => r.id === e.regionId)
               : e.location === 'Online',
         ),
      );
      const docs = await Promise.all(
         catalog.summaries.map((s) => api.summary(s.id)),
      );
      for (const type of [
         'heading',
         'table',
         'inlineMath',
         'codeBlock',
         'link',
      ])
         assert.ok(JSON.stringify(docs).includes(`"type":"${type}"`));
      await assert.rejects(
         api.summary(prefix + 'summary-integral'),
         /not found/i,
      );
      assert.equal(await prisma.responsiVersion.count(), 4);
      assert.equal(
         await prisma.educationVideo.count({ where: { status: 'DRAFT' } }),
         1,
      );
      assert.equal(
         await prisma.studyClubSession.count({ where: { isPublic: false } }),
         1,
      );
      const id = prefix + 'summary-integral';
      await prisma.responsi.update({
         where: { id },
         data: { content: 'Team edit' },
      });
      const retry = run(url, '--apply-dev');
      assert.equal(retry.status, 0, retry.stderr);
      assert.match(retry.stdout, /Inserted 0/);
      assert.equal(
         (await prisma.responsi.findUniqueOrThrow({ where: { id } })).content,
         'Team edit',
      );
      assert.deepEqual(await api.catalog(), catalog);
   },
);
