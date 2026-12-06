import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { SYSTEM_USER_EMAIL } from './seedPermissions.js';

const roles = [
   {
      roleName: 'Komisi Satu General Manager',
      permissionName: 'manage_education',
   },
   {
      roleName: 'Komisi Satu Responsi Manager',
      permissionName: 'manage_education',
   },
   {
      roleName: 'Komisi Satu Activist',
      permissionName: 'edit_education_summary',
   },
];

const prisma = new PrismaClient();

try {
   const created = await prisma.$transaction(async (tx) => {
      const creator = await tx.user.findUnique({
         where: { email: SYSTEM_USER_EMAIL },
         select: { id: true },
      });
      if (!creator) {
         throw new Error(
            'Run npm run seed:permissions before seeding Education roles.',
         );
      }

      const inserted = await tx.role.createManyAndReturn({
         data: roles.map(({ roleName }) => ({
            roleName,
            createdBy: creator.id,
         })),
         skipDuplicates: true,
         select: { id: true, roleName: true },
      });

      for (const { roleName, permissionName } of roles) {
         const role = inserted.find((row) => row.roleName === roleName);
         if (!role) continue;

         const permission = await tx.permission.findUnique({
            where: { name: permissionName, status: 'ACTIVE' },
            select: { id: true },
         });
         if (!permission) {
            throw new Error(
               `Required permission is missing or inactive: ${permissionName}.`,
            );
         }
         await tx.roleHasPermission.create({
            data: { roleId: role.id, permissionId: permission.id },
         });
      }

      return new Set(inserted.map(({ roleName }) => roleName));
   });

   for (const { roleName } of roles) {
      console.log(
         `${created.has(roleName) ? 'Created' : 'Skipped existing'}: ${roleName}`,
      );
   }
} catch (error) {
   console.error('Education role seed failed:', error);
   process.exitCode = 1;
} finally {
   await prisma.$disconnect();
}
