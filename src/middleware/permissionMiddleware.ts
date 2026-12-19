import { Request, Response, NextFunction } from 'express';
import { prisma } from '@/config/prisma.js';

export async function getUserActivePermissions(
   userId: string,
): Promise<Set<string>> {
   const user = await prisma.user.findFirst({
      where: {
         id: userId,
         status: 'ACTIVE',
      },
      select: {
         userHasRoles: {
            where: {
               role: {
                  status: 'ACTIVE',
               },
            },
            select: {
               role: {
                  select: {
                     roleHasPermissions: {
                        where: {
                           permission: {
                              status: 'ACTIVE',
                           },
                        },
                        select: {
                           permission: {
                              select: {
                                 name: true,
                              },
                           },
                        },
                     },
                  },
               },
            },
         },
      },
   });

   const permissions = new Set<string>();
   if (!user) return permissions;

   for (const uhr of user.userHasRoles) {
      for (const rhp of uhr.role.roleHasPermissions) {
         permissions.add(rhp.permission.name);
      }
   }

   return permissions;
}

export const requireAnyPermission = (permissionNames: readonly string[]) => {
   return async (_req: Request, res: Response, next: NextFunction) => {
      const user = res.locals.user;
      const activePermissions = await getUserActivePermissions(user.id);
      const hasAny = permissionNames.some((name) =>
         activePermissions.has(name),
      );

      if (!hasAny) {
         const message = 'You do not have permission to access this feature.';
         return res.status(403).json({
            success: false,
            status: 'fail',
            code: 'PERMISSION_DENIED',
            message,
            msg: message,
         });
      }

      res.locals.permissions = activePermissions;
      next();
   };
};

export const requirePermission = (
   permissionName: string,
   ...alternatives: string[]
) => {
   return async (_req: Request, res: Response, next: NextFunction) => {
      const user = res.locals.user;
      const userWithPermission = await prisma.user.findFirst({
         where: {
            id: user.id,
            status: 'ACTIVE',
            userHasRoles: {
               some: {
                  role: {
                     status: 'ACTIVE',
                     roleHasPermissions: {
                        some: {
                           permission: {
                              name: { in: [permissionName, ...alternatives] },
                              status: 'ACTIVE',
                           },
                        },
                     },
                  },
               },
            },
         },
      });

      if (!userWithPermission) {
         const message = 'You do not have permission to access this feature.';
         return res.status(403).json({
            success: false,
            status: 'fail',
            code: 'PERMISSION_DENIED',
            message,
            msg: message,
         });
      }

      next();
   };
};

export const requirePermissionOrRole = (
   permissionName: string,
   roleName: string,
) => {
   return async (_req: Request, res: Response, next: NextFunction) => {
      const user = res.locals.user;
      const authorizedUser = await prisma.user.findFirst({
         where: {
            id: user.id,
            status: 'ACTIVE',
            userHasRoles: {
               some: {
                  role: {
                     status: 'ACTIVE',
                     OR: [
                        { roleName },
                        {
                           roleHasPermissions: {
                              some: {
                                 permission: {
                                    name: permissionName,
                                    status: 'ACTIVE',
                                 },
                              },
                           },
                        },
                     ],
                  },
               },
            },
         },
      });

      if (!authorizedUser) {
         const message = 'You do not have permission to access this feature.';
         return res.status(403).json({
            success: false,
            status: 'fail',
            code: 'PERMISSION_DENIED',
            message,
            msg: message,
         });
      }

      next();
   };
};
