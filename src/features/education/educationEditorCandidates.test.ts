import assert from 'node:assert/strict';
import test from 'node:test';
import { prisma } from '@/config/prisma.js';
import { educationRepository as repo } from './educationRepository.js';
import { educationService as service } from './educationService.js';
import { summaryPermissions } from './educationTypes.js';

test('editor picker accepts exactly the people who can edit once assigned', async (t) => {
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

   t.mock.method(repo, 'findCollaborationDocument', async () => ({
      status: 'DRAFT',
      collaborationRevision: 0,
      editors: [{ userId: 'person-1' }],
   }));
   const canEdit: string[] = [];
   for (const name of summaryPermissions.any) {
      await service
         .authorizeCollaboration('summary-1:0', {
            id: 'person-1',
            permissions: new Set([name]),
         })
         .then(
            () => canEdit.push(name),
            (error) => assert.equal(error.statusCode, 403),
         );
   }
   assert.ok(accepted.includes('edit_responsi'));
   assert.deepEqual([...accepted].sort(), [...canEdit].sort());
});
