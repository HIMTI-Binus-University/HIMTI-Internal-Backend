import assert from 'node:assert/strict';
import test from 'node:test';
import type { Role } from '@prisma/client';
import { roleRepository } from './roleRepository.js';
import { roleService } from './roleService.js';

type User = Parameters<typeof roleService.updateRole>[2];
const user = { id: 'user-1' } as User;

test('the Admin role stays active and keeps its name while other roles can change', async (t) => {
   let roleName = 'Admin';
   t.mock.method(roleRepository, 'findById', async (id: string) => ({
      id,
      roleName,
      status: 'ACTIVE',
      createdAt: new Date(0),
      roleHasPermissions: [],
   }));
   const update = t.mock.method(
      roleRepository,
      'update',
      async () => ({ id: 'role-1' }) as Role,
   );
   const changes = [
      () => roleService.updateRole({ status: 'INACTIVE' }, 'role-1', user),
      () => roleService.updateRole({ roleName: 'Staff' }, 'role-1', user),
      () => roleService.deleteRole('role-1', user),
   ];

   for (const change of changes)
      await assert.rejects(change, {
         statusCode: 409,
         message: 'The Admin role cannot be deactivated, renamed or deleted',
      });
   assert.equal(update.mock.callCount(), 0);

   await roleService.updateRole(
      { roleName: 'Admin', status: 'ACTIVE' },
      'role-1',
      user,
   );
   assert.equal(update.mock.callCount(), 1);

   roleName = 'Editor';
   for (const change of changes) await change();
   assert.equal(update.mock.callCount(), 4);
});
