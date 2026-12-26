import assert from 'node:assert/strict';
import test, { after, before, beforeEach, mock } from 'node:test';
import type { Server } from 'node:http';
import express from 'express';
import { prisma } from '@/config/prisma.js';
import educationRoutes from '@/features/education/educationRoutes.js';
import { educationService } from '@/features/education/educationService.js';
import { globalErrorHandler } from '@/middleware/errorMiddleware.js';
import { defaultJson } from '@/middleware/jsonBodyMiddleware.js';
import { auth } from '@/utils/auth.js';
import himtiKitRoutes from './himtiKitRoutes.js';
import {
   EligibleAttendeeService,
   ResourceService,
   SoftwareService,
} from './himtiKitService.js';

// Real parsers, routes, guards and validation. Only the session, permission
// lookup and database writes are replaced.
let server: Server;
let base: string;
let signedIn: boolean;
let allowed: boolean;
let savedRows: number;
let savedContent: string | undefined;
const originalFindFirst = prisma.user.findFirst;

const text = 'Made-up description. '.repeat(20);
const url = `https://example.com/${'a'.repeat(150)}`;
const imports = {
   attendees: (i: number) => ({
      nim: `99${String(i).padStart(8, '0')}`,
      name: `Made Up Attendee ${i} ${'Longname '.repeat(25)}`,
   }),
   resources: (i: number) => ({
      title: `Resource ${i}`,
      description: text,
      majors: ['COMPUTER_SCIENCE'],
      downloadUrl: url,
      coverImageUrl: url,
   }),
   software: (i: number) => ({
      name: `Software ${i}`,
      description: text,
      downloadUrl: url,
      coverImageUrl: url,
   }),
};
type Kind = keyof typeof imports;
const kinds = Object.keys(imports) as Kind[];
const payload = (kind: Kind, count: number) => ({
   [kind]: Array.from({ length: count }, (_, i) => imports[kind](i)),
});

const send = (path: string, body: unknown, method = 'POST') =>
   fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
   });

before(async () => {
   mock.method(console, 'error', () => {});
   mock.method(auth.api, 'getSession', async () =>
      signedIn
         ? { user: { id: 'staff', status: 'ACTIVE' }, session: {} }
         : null,
   );
   // requirePermission only needs a row; requireAnyPermission reads the roles.
   // Prisma methods are proxied, so mock.method cannot replace them.
   prisma.user.findFirst = (async () =>
      allowed
         ? {
              id: 'staff',
              userHasRoles: [
                 {
                    role: {
                       roleHasPermissions: [
                          { permission: { name: 'manage_education' } },
                       ],
                    },
                 },
              ],
           }
         : null) as unknown as typeof originalFindFirst;
   mock.method(
      EligibleAttendeeService.prototype,
      'bulkImportAttendees',
      async (data: { attendees: unknown[] }) => {
         savedRows = data.attendees.length;
      },
   );
   mock.method(
      ResourceService.prototype,
      'bulkImportResources',
      async (data: { resources: unknown[] }) => {
         savedRows = data.resources.length;
      },
   );
   mock.method(
      SoftwareService.prototype,
      'bulkImportSoftware',
      async (data: { software: unknown[] }) => {
         savedRows = data.software.length;
      },
   );
   mock.method(educationService, 'summaryActor', async () => ({}));
   mock.method(
      educationService,
      'createResponsi',
      async (data: { content?: string }) => {
         savedContent = data.content;
      },
   );
   mock.method(
      educationService,
      'updateResponsi',
      async (_id: string, data: { content?: string }) => {
         savedContent = data.content;
      },
   );

   const app = express();
   app.use(defaultJson);
   app.use('/api', educationRoutes);
   app.use('/api/himti-kit', himtiKitRoutes);
   app.use(globalErrorHandler);
   server = app.listen(0, '127.0.0.1');
   await new Promise<void>((resolve) => server.once('listening', resolve));
   const address = server.address();
   assert.ok(address && typeof address === 'object');
   base = `http://127.0.0.1:${address.port}/api`;
});

beforeEach(() => {
   signedIn = true;
   allowed = true;
   savedRows = 0;
   savedContent = undefined;
});

after(async () => {
   mock.restoreAll();
   prisma.user.findFirst = originalFindFirst;
   await new Promise((resolve) => server.close(resolve));
});

for (const kind of kinds) {
   const path = `/himti-kit/${kind}/bulk-import`;

   test(`${kind}: 500 rows over 100 KB import`, async () => {
      const body = payload(kind, 500);
      assert.ok(JSON.stringify(body).length > 100 * 1024);
      assert.ok((await send(path, body)).ok);
      assert.equal(savedRows, 500);
   });

   test(`${kind}: 501 rows get the row limit message`, async () => {
      const response = await send(path, payload(kind, 501));
      assert.equal(response.status, 400);
      const { errors } = await response.json();
      assert.equal(errors[0].field, kind);
      assert.match(errors[0].message, /<=500 items/);
      assert.equal(savedRows, 0);
   });

   test(`${kind}: sign-in and permission are checked before the body`, async () => {
      // Broken JSON would fail differently if it were parsed first.
      const sendBroken = () =>
         fetch(`${base}${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: '{',
         });
      signedIn = false;
      assert.equal((await sendBroken()).status, 401);
      signedIn = true;
      allowed = false;
      assert.equal((await sendBroken()).status, 403);
   });

   test(`${kind}: a body over 2 MB is refused`, async () => {
      const response = await send(path, { pad: 'x'.repeat(2 * 1024 * 1024) });
      assert.equal(response.ok, false);
      assert.equal(savedRows, 0);
   });
}

test('import addresses match like the router: any case, trailing slash', async () => {
   const response = await send(
      '/HIMTI-Kit/Resources/Bulk-Import/',
      payload('resources', 500),
   );
   assert.ok(response.ok);
   assert.equal(savedRows, 500);
});

test('other addresses keep the normal limit', async () => {
   // Unparsed bodies would reach validation and return 400 instead.
   for (const path of [
      '/himti-kit/resources',
      '/himti-kit/software',
      '/himti-kit/attendees',
      '/internal/education/course-groups',
   ]) {
      const response = await send(path, { pad: 'x'.repeat(110 * 1024) });
      // 500 until errorMiddleware.ts maps parser errors to 413.
      assert.ok([413, 500].includes(response.status), path);
   }
});

const summary = {
   title: 'Made-up summary',
   course: 'course-1',
   academicPeriod: '2026/2027',
   examType: 'Mid Exam',
   pic: 'Test',
};
// Backslashes double in JSON, as in summaries full of formulas.
const fullContent = '\\'.repeat(256 * 1024);

for (const [method, path] of [
   ['POST', '/internal/education/responsi'],
   ['PATCH', '/internal/education/responsi/summary-1'],
]) {
   test(`${method} saves a 256 KB summary and refuses a longer one`, async () => {
      const saved = await send(
         path,
         { ...summary, content: fullContent },
         method,
      );
      assert.ok(saved.ok);
      assert.equal(savedContent, fullContent);

      savedContent = undefined;
      const longer = await send(
         path,
         { ...summary, content: `${fullContent}x` },
         method,
      );
      assert.equal(longer.status, 400);
      assert.match((await longer.json()).message, /256 KB/);
      assert.equal(savedContent, undefined);
   });
}
