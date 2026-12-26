import {
   CompleteProfileSchema,
   GetUserSchema,
   UpdateProfileSchema,
   UpdateUserSchema,
   UserFilterSchema,
} from './userSchema.js';
import { z } from 'zod';
import type { InstitutionType, Prisma } from '@prisma/client';

export type GetUserSchema = z.infer<typeof GetUserSchema>;
export type UpdateUserRequest = z.infer<typeof UpdateUserSchema>;
export type CompleteProfileRequest = z.infer<typeof CompleteProfileSchema>;
export type UpdateProfileRequest = z.infer<typeof UpdateProfileSchema>;
export type UserFilters = z.infer<typeof UserFilterSchema>;

export const buildProfileUpdateData = (
   payload: UpdateProfileRequest,
   userId: string,
   currentInstitutionType: InstitutionType | null,
): Prisma.UserUncheckedUpdateManyInput => {
   const isBinus = payload.institutionType === 'BINUS';

   // The non-BINUS form has no student ID field, so keep a saved one unless it
   // belonged to another institution path.
   const keptNim = currentInstitutionType === 'NON_BINUS' ? undefined : null;

   return {
      name: payload.name,
      phoneNumber: payload.phoneNumber,
      lineId: payload.lineId || null,
      institutionType: payload.institutionType,
      universityId: isBinus ? payload.universityId : null,
      studyProgramId: isBinus ? payload.studyProgramId : null,
      regionId: isBinus ? payload.regionId : null,
      nim: isBinus ? payload.nim : keptNim,
      universityName: isBinus ? null : payload.universityName,
      studyProgramName: isBinus ? null : payload.studyProgramName,
      graduateBatch: isBinus ? undefined : null,
      outlookEmail: isBinus ? undefined : null,
      outlookEmailVerified: isBinus ? undefined : false,
      updatedBy: userId,
   };
};
