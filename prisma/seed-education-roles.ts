import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { pathToFileURL } from 'node:url';

export const RESPONSI_EDITOR_ROLE = 'Responsi Editor';
export const RESPONSI_PUBLISHER_ROLE = 'Responsi Publisher';

export const EDUCATION_ROLE_NAMES = [
   RESPONSI_EDITOR_ROLE,
   RESPONSI_PUBLISHER_ROLE,
] as const;

export type EducationRoleName = (typeof EDUCATION_ROLE_NAMES)[number];

export const RESPONSI_EDITOR_PERMISSION = 'edit_responsi';
export const RESPONSI_PUBLISHER_PERMISSION = 'publish_responsi';

export const EDUCATION_PERMISSION_NAMES = [
   RESPONSI_EDITOR_PERMISSION,
   RESPONSI_PUBLISHER_PERMISSION,
] as const;

export const EDUCATION_ROLE_PERMISSIONS: Record<
   EducationRoleName,
   readonly string[]
> = {
   [RESPONSI_EDITOR_ROLE]: [RESPONSI_EDITOR_PERMISSION],
   [RESPONSI_PUBLISHER_ROLE]: [RESPONSI_PUBLISHER_PERMISSION],
};

const KOMISI_SATU_ROLES = [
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
] as const;

export interface SyncEducationRolesOptions {
   /**
    * Deploy mode. Only grants default permissions to an education role when
    * either the role or the permission was created by this run, so later RBAC
    * edits are preserved across deploys.
    */
   grantDefaultsOnlyToNew?: boolean;
   createdPermissions?: ReadonlySet<string>;
}

export async function syncEducationRoles(
   prisma: PrismaClient,
   systemUserId: string,
   permissions: Record<string, { id: string }>,
   options: SyncEducationRolesOptions = {},
) {
   const onlyNew = options.grantDefaultsOnlyToNew ?? false;
   const createdPermissions = options.createdPermissions ?? new Set<string>();
   const createdRoles: EducationRoleName[] = [];

   for (const roleName of EDUCATION_ROLE_NAMES) {
      const existingRole = await prisma.role.findUnique({
         where: { roleName },
      });
      if (!existingRole) {
         createdRoles.push(roleName);
      }

      const role = await prisma.role.upsert({
         where: { roleName },
         update: {},
         create: { roleName, creator: { connect: { id: systemUserId } } },
      });

      const rolePermissions = EDUCATION_ROLE_PERMISSIONS[roleName];
      for (const permName of rolePermissions) {
         const permission = permissions[permName];
         if (!permission) continue;
         if (onlyNew && existingRole && !createdPermissions.has(permName)) {
            continue;
         }

         await prisma.roleHasPermission.upsert({
            where: {
               roleId_permissionId: {
                  roleId: role.id,
                  permissionId: permission.id,
               },
            },
            update: {},
            create: { roleId: role.id, permissionId: permission.id },
         });
      }
   }

   return { createdRoles };
}

async function seedKomisiSatuRoles(prisma: PrismaClient, systemUserId: string) {
   const created = await prisma.$transaction(async (tx) => {
      const inserted = await tx.role.createManyAndReturn({
         data: KOMISI_SATU_ROLES.map(({ roleName }) => ({
            roleName,
            createdBy: systemUserId,
         })),
         skipDuplicates: true,
         select: { id: true, roleName: true },
      });

      for (const { roleName, permissionName } of KOMISI_SATU_ROLES) {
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

   for (const { roleName } of KOMISI_SATU_ROLES) {
      console.log(
         `${created.has(roleName) ? 'Created' : 'Skipped existing'}: ${roleName}`,
      );
   }
}

async function main() {
   const { ensureSystemUser, syncPermissionsAndRoles } = await import(
      './seedPermissions.js'
   );
   const prisma = new PrismaClient();
   try {
      const systemUser = await ensureSystemUser(prisma);
      const { created, createdEducationRoles } = await syncPermissionsAndRoles(
         prisma,
         systemUser.id,
         { grantDefaultsOnlyToNewPermissions: true },
      );
      await seedKomisiSatuRoles(prisma, systemUser.id);
      console.log(
         `Education roles synced. New permissions: ${created.join(', ') || 'none'}. New roles: ${createdEducationRoles.join(', ') || 'none'}.`,
      );
   } finally {
      await prisma.$disconnect();
   }
}

const isDirectRun =
   process.argv[1] &&
   import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
   main().catch((error) => {
      console.error('Education role seed failed:', error);
      process.exitCode = 1;
   });
}
