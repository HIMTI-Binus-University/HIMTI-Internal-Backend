import assert from 'node:assert/strict';
import test from 'node:test';
import { prisma } from '@/config/prisma.js';
import { educationRepository as repo } from './educationRepository.js';
import {
   resolveResponsiCapabilities,
   summaryPermissions,
} from './educationTypes.js';

test('editor picker accepts exactly the permissions that allow editing', async (t) => {
   // Prisma methods are proxied, so mock.method cannot replace them.
   const originalFindMany = prisma.user.findMany;
   t.after(() => {
      prisma.user.findMany = originalFindMany;
   });
   let where: unknown;
   prisma.user.findMany = (async (args: { where: unknown }) => {
      where = args.where;
      return [];
   }) as unknown as typeof originalFindMany;

   await repo.findEditorCandidates('made up');

   const { userHasRoles } = where as {
      userHasRoles: {
         some: {
            role: {
               roleHasPermissions: {
                  some: { permission: { name: { in: string[] } } };
               };
            };
         };
      };
   };
   const accepted =
      userHasRoles.some.role.roleHasPermissions.some.permission.name.in;
   const canEdit = summaryPermissions.any.filter(
      (name) => resolveResponsiCapabilities([name]).canEditDraft,
   );
   assert.ok(accepted.includes('edit_responsi'));
   assert.deepEqual([...accepted].sort(), [...canEdit].sort());
});
