import {
   CompleteProfileSchema,
   GetUserSchema,
   UpdateProfileSchema,
   UpdateUserSchema,
   UserFilterSchema,
} from './userSchema.js';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';

export type GetUserSchema = z.infer<typeof GetUserSchema>;
export type UpdateUserRequest = z.infer<typeof UpdateUserSchema>;
export type CompleteProfileRequest = z.infer<typeof CompleteProfileSchema>;
export type UpdateProfileRequest = z.infer<typeof UpdateProfileSchema>;
export type UserFilters = z.infer<typeof UserFilterSchema>;

export const buildProfileUpdateData = (
   payload: UpdateProfileRequest,
   userId: string,
): Prisma.UserUncheckedUpdateManyInput => {
   const isBinus = payload.institutionType === 'BINUS';
   const common = {
      name: payload.name,
      phoneNumber: payload.phoneNumber,
      lineId: payload.lineId || null,
      institutionType: payload.institutionType,
      universityId: isBinus ? payload.universityId : null,
      regionId: isBinus ? payload.regionId : null,
      universityName: isBinus ? null : payload.universityName,
      graduateBatch: isBinus ? undefined : null,
      outlookEmail: isBinus ? undefined : null,
      outlookEmailVerified: isBinus ? undefined : false,
      updatedBy: userId,
   };

   if ('memberType' in payload) {
      return {
         ...common,
         studyProgramId: null,
         studyProgramName: null,
         nim: null,
         graduateBatch: null,
         department:
            payload.memberType === 'LECTURER' ? payload.department : null,
         affiliation:
            payload.memberType === 'OTHER' ? payload.affiliation : null,
      };
   }

   return {
      ...common,
      studyProgramId: isBinus ? payload.studyProgramId : null,
      studyProgramName: isBinus ? null : payload.studyProgramName,
      nim: isBinus ? payload.nim : null,
   };
};
