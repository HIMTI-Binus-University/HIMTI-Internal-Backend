import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { globalErrorHandler } from '@/middleware/errorMiddleware.js';
import { publicEducationRepository } from '@/features/public-education/publicEducationRepository.js';
import { studyClubRepository } from './studyClubRepository.js';

test('public study sessions are reachable next to the other Education addresses', async (t) => {
   process.env.RESEND_API_KEY ??= 'test';
   const { default: routes } = await import('@/routes/routes.js');
   const session = {
      id: 'session-1',
      lecturer: null,
      title: 'Joins',
      type: 'Study Club',
      courseId: 'db',
      description: '',
      startsAt: new Date(0),
      endsAt: new Date(1000),
      location: 'Lab',
      regionId: null,
      registrationUrl: 'https://example.org/register',
      capacity: null,
      course: { id: 'db', name: 'Databases' },
      videos: [],
   };
   t.mock.method(studyClubRepository, 'listPublic', async () => [
      [
         session,
         {
            ...session,
            id: 'session-2',
            registrationUrl: 'https://example.org/register?token=value',
         },
      ],
      2,
   ]);
   t.mock.method(publicEducationRepository, 'catalog', async () => [
      [],
      null,
      [],
   ]);

   const app = express();
   app.use('/api', routes);
   app.use(globalErrorHandler);
   const server = app.listen(0, '127.0.0.1');
   await new Promise<void>((resolve) => server.once('listening', resolve));
   const address = server.address();
   assert.ok(address && typeof address !== 'string');
   const get = (path: string) =>
      fetch(`http://127.0.0.1:${address.port}/api${path}`);

   try {
      const sessions = await get('/public/education/sessions');
      assert.equal(sessions.status, 200);
      const { data, pagination } = await sessions.json();
      assert.equal(pagination.total, 2);
      assert.deepEqual(
         data.map((row: typeof session) => [row.id, row.registrationUrl]),
         [
            ['session-1', 'https://example.org/register'],
            ['session-2', ''],
         ],
      );
      assert.equal(
         (await get('/public/education/sessions?limit=0')).status,
         400,
      );
      assert.equal((await get('/public/catalog')).status, 200);
      assert.equal((await get('/public/summaries/bad.id')).status, 400);
      assert.equal((await get('/public/education/missing')).status, 404);
      assert.equal(
         (await get('/internal/education/study-clubs')).status,
         401,
      );
      assert.equal((await get('/internal/education/courses')).status, 401);
   } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
   }
});
