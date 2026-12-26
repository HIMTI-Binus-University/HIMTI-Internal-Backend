import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { educationRepository as repo } from './educationRepository.js';
import { educationService as service } from './educationService.js';
import { summaryPermissions } from './educationTypes.js';

const person = (id: string, ...permissions: string[]) => ({
   id,
   permissions: new Set(permissions),
});
const editor = person('editor-1', summaryPermissions.responsiEdit);
const publisher = person('publisher-1', summaryPermissions.responsiPublish);
const course = { id: 'course-1', name: 'Calculus', code: null };
const payload = {
   title: 'Made-up summary',
   summaryType: 'Responsi' as const,
   course: course.id,
   academicPeriod: '2026/2027',
   examType: 'Mid Exam' as const,
   pic: 'Test',
   content: 'Text',
   status: 'DRAFT' as const,
};

function mockSummary(t: TestContext, status: string) {
   const row = {
      ...payload,
      id: 'summary-1',
      status,
      courseId: course.id,
      course,
      approvedById: 'publisher-1',
      editors: [] as { userId: string; user: { name: string } }[],
      createdAt: new Date('2026-11-02T00:00:00Z'),
      updatedAt: null,
   };
   t.mock.method(repo, 'findCourseGroupById', async () => course);
   t.mock.method(repo, 'findResponsiById', async () => row);
   const create = t.mock.method(
      repo,
      'createResponsi',
      async ({ editorId }: { editorId?: string }) => {
         if (editorId) {
            row.editors = [{ userId: editorId, user: { name: 'Editor' } }];
         }
         return row;
      },
   );
   const update = t.mock.method(repo, 'updateResponsi', async () => row);
   return { create, update };
}

test('a Responsi Editor is assigned to the summary they create and can keep editing it', async (t) => {
   const { create, update } = mockSummary(t, 'DRAFT');
   await service.createResponsi(payload, editor);
   assert.equal(create.mock.calls[0].arguments[0]?.editorId, editor.id);
   await service.updateResponsi('summary-1', { content: 'More' }, editor);
   assert.equal(update.mock.callCount(), 1);
   await assert.rejects(
      service.updateResponsi(
         'summary-1',
         { content: 'Other' },
         person('editor-2', summaryPermissions.responsiEdit),
      ),
      /not assigned/,
   );
});

test('a Responsi Publisher can send a summary in review back to draft with a status-only request', async (t) => {
   const { update } = mockSummary(t, 'UNDER_REVIEW');
   await service.updateResponsi('summary-1', { status: 'DRAFT' }, publisher);
   const saved = update.mock.calls[0].arguments[1];
   assert.equal(saved?.status, 'DRAFT');
   assert.equal(saved?.approvedById, null);

   for (const extra of [{ content: 'Rewritten' }, { title: payload.title }]) {
      for (const actor of [
         publisher,
         // Also an editor, but not assigned to this summary.
         person(
            'both-1',
            summaryPermissions.responsiPublish,
            summaryPermissions.responsiEdit,
         ),
      ]) {
         await assert.rejects(
            service.updateResponsi(
               'summary-1',
               { status: 'DRAFT', ...extra },
               actor,
            ),
            { statusCode: 403 },
         );
      }
   }
   await assert.rejects(
      service.updateResponsi('summary-1', { status: 'DRAFT' }, editor),
      /not assigned/,
   );
   assert.equal(update.mock.callCount(), 1);
});

for (const [from, to] of [
   ['DRAFT', 'UNDER_REVIEW'],
   ['PUBLISHED', 'DRAFT'],
   ['ARCHIVED', 'DRAFT'],
] as const) {
   test(`a Responsi Publisher still cannot move ${from} to ${to}`, async (t) => {
      const { update } = mockSummary(t, from);
      await assert.rejects(
         service.updateResponsi('summary-1', { status: to }, publisher),
         { statusCode: 403 },
      );
      assert.equal(update.mock.callCount(), 0);
   });
}
