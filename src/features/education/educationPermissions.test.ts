import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '@/utils/appError.js';
import {
   assertCanCreateResponsi,
   assertCanDeleteResponsi,
   assertCanUpdateResponsi,
   resolveResponsiCapabilities,
   summaryPermissions,
} from './educationTypes.js';

test('Responsi Editor can create/edit drafts and submit for review, but cannot publish or archive', () => {
   const editorCaps = resolveResponsiCapabilities([summaryPermissions.edit]);

   assert.equal(editorCaps.canView, true);
   assert.equal(editorCaps.canEditDraft, true);
   assert.equal(editorCaps.canPublish, false);
   assert.equal(editorCaps.canManageEducation, false);

   // Allowed: create draft or submit for review
   assert.doesNotThrow(() => assertCanCreateResponsi(editorCaps, 'DRAFT'));
   assert.doesNotThrow(() =>
      assertCanCreateResponsi(editorCaps, 'UNDER_REVIEW'),
   );

   // Forbidden: create directly as PUBLISHED or ARCHIVED
   assert.throws(
      () => assertCanCreateResponsi(editorCaps, 'PUBLISHED'),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );
   assert.throws(
      () => assertCanCreateResponsi(editorCaps, 'ARCHIVED'),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );

   // Allowed: edit draft content and submit for review
   assert.doesNotThrow(() =>
      assertCanUpdateResponsi(editorCaps, 'DRAFT', {
         title: 'Updated Draft',
         content: '# Notes',
         status: 'UNDER_REVIEW',
      }),
   );

   // Forbidden: approve/publish or archive a submission
   assert.throws(
      () =>
         assertCanUpdateResponsi(editorCaps, 'UNDER_REVIEW', {
            status: 'PUBLISHED',
         }),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );
   assert.throws(
      () =>
         assertCanUpdateResponsi(editorCaps, 'PUBLISHED', {
            status: 'ARCHIVED',
         }),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );

   // Forbidden: edit content of an already published responsi
   assert.throws(
      () =>
         assertCanUpdateResponsi(editorCaps, 'PUBLISHED', {
            content: 'Tampered content',
         }),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );

   // Allowed: delete own draft; Forbidden: delete published
   assert.doesNotThrow(() => assertCanDeleteResponsi(editorCaps, 'DRAFT'));
   assert.throws(
      () => assertCanDeleteResponsi(editorCaps, 'PUBLISHED'),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );
});

test('Responsi Publisher can approve, publish, archive, and return to draft, but cannot author drafts', () => {
   const publisherCaps = resolveResponsiCapabilities([
      summaryPermissions.publish,
   ]);

   assert.equal(publisherCaps.canView, true);
   assert.equal(publisherCaps.canEditDraft, false);
   assert.equal(publisherCaps.canPublish, true);

   // Allowed: approve/publish, archive, send back to draft
   assert.doesNotThrow(() =>
      assertCanUpdateResponsi(publisherCaps, 'UNDER_REVIEW', {
         status: 'PUBLISHED',
      }),
   );
   assert.doesNotThrow(() =>
      assertCanUpdateResponsi(publisherCaps, 'PUBLISHED', {
         status: 'ARCHIVED',
      }),
   );
   assert.doesNotThrow(() =>
      assertCanUpdateResponsi(publisherCaps, 'UNDER_REVIEW', {
         status: 'DRAFT',
      }),
   );

   // Forbidden: create a new draft or edit markdown content without editor role
   assert.throws(
      () => assertCanCreateResponsi(publisherCaps, 'DRAFT'),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );
   assert.throws(
      () =>
         assertCanUpdateResponsi(publisherCaps, 'UNDER_REVIEW', {
            content: 'Rewritten by publisher',
         }),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );
});

test('Stacked roles (Responsi Editor + Responsi Publisher) combine permissions additively', () => {
   const stackedCaps = resolveResponsiCapabilities([
      summaryPermissions.edit,
      summaryPermissions.publish,
   ]);

   assert.equal(stackedCaps.canView, true);
   assert.equal(stackedCaps.canEditDraft, true);
   assert.equal(stackedCaps.canPublish, true);
   assert.equal(stackedCaps.canManageEducation, false);

   assert.doesNotThrow(() => assertCanCreateResponsi(stackedCaps, 'DRAFT'));
   assert.doesNotThrow(() => assertCanCreateResponsi(stackedCaps, 'PUBLISHED'));
   assert.doesNotThrow(() =>
      assertCanUpdateResponsi(stackedCaps, 'UNDER_REVIEW', {
         content: 'Final polish',
         status: 'PUBLISHED',
      }),
   );
   assert.doesNotThrow(() =>
      assertCanUpdateResponsi(stackedCaps, 'PUBLISHED', {
         status: 'ARCHIVED',
      }),
   );
});

test('Revoking a role takes effect immediately on the next permission resolution', () => {
   // Simulate user holding both roles, then revoking Responsi Publisher
   const userPermissions = new Set<string>([
      summaryPermissions.edit,
      summaryPermissions.publish,
   ]);

   assert.doesNotThrow(() =>
      assertCanUpdateResponsi(
         resolveResponsiCapabilities(userPermissions),
         'UNDER_REVIEW',
         { status: 'PUBLISHED' },
      ),
   );

   // Revoke publish_responsi immediately
   userPermissions.delete(summaryPermissions.publish);

   assert.throws(
      () =>
         assertCanUpdateResponsi(
            resolveResponsiCapabilities(userPermissions),
            'UNDER_REVIEW',
            { status: 'PUBLISHED' },
         ),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
   );

   // Revoke edit_responsi immediately
   userPermissions.delete(summaryPermissions.edit);
   const revokedCaps = resolveResponsiCapabilities(userPermissions);
   assert.equal(revokedCaps.canView, false);
   assert.equal(revokedCaps.canEditDraft, false);
   assert.equal(revokedCaps.canPublish, false);
});

test('manage_education grants full Responsi capabilities', () => {
   const managerCaps = resolveResponsiCapabilities([summaryPermissions.manage]);
   assert.equal(managerCaps.canView, true);
   assert.equal(managerCaps.canEditDraft, true);
   assert.equal(managerCaps.canPublish, true);
   assert.equal(managerCaps.canManageEducation, true);
});
