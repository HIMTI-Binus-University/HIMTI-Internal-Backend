import { z } from 'zod';
import { MembershipPositionSchema } from '@/features/membership/membershipSchema.js';

const studentId = z
   .string()
   .trim()
   .min(1)
   .max(50)
   .regex(/^(?!0+$).+$/, 'Student ID cannot be all zeros');
export const BinusNimSchema = z
   .string()
   .trim()
   .regex(
      /^[1-9][0-9]{9}$/,
      'BINUS NIM must be 10 digits and cannot start with zero',
   );
const phoneNumber = z
   .string()
   .trim()
   .max(20)
   .regex(
      /^(?=.*[1-9])[0-9]+$/,
      'WhatsApp number must contain digits and cannot be all zeros',
   );

export const UpdateUserSchema = z.object({
   // Identity
   name: z.string().trim().min(1).max(255).optional(),
   email: z.string().email().max(100).optional(),
   emailVerified: z.boolean().optional(),
   outlookEmail: z.string().email().max(100).optional().nullable(),
   outlookEmailVerified: z.boolean().optional(),
   image: z.string().optional().nullable(),
   status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),

   // Membership path
   memberType: z.enum(['STUDENT', 'LECTURER', 'OTHER']).optional().nullable(),
   institutionType: z.enum(['BINUS', 'NON_BINUS']).optional().nullable(),
   universityName: z.string().max(255).optional().nullable(),
   studyProgramName: z.string().max(255).optional().nullable(),
   department: z.string().max(255).optional().nullable(),
   affiliation: z.string().max(255).optional().nullable(),

   // Academic
   nim: studentId.optional().nullable(),
   universityId: z.string().optional().nullable(),
   studyProgramId: z.string().optional().nullable(),
   regionId: z.string().optional().nullable(),
   graduateBatch: z.string().max(20).optional().nullable(),

   // Contact
   phoneNumber: phoneNumber.optional().nullable(),
   lineId: z.string().max(50).optional().nullable(),
});

export const GetUserSchema = z.object({
   page: z.coerce.number().int().min(1).default(1),
   limit: z.coerce.number().int().min(1).max(100).default(10),
   search: z.string().optional(),
   sort: z.string().default('createdAt:desc'),
   status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
   memberType: z.enum(['STUDENT', 'LECTURER', 'OTHER']).optional(),
   institutionType: z.enum(['BINUS', 'NON_BINUS']).optional(),
   regionId: z.string().optional(),
   verification: z.stringbool().optional(),
   completed: z.stringbool().optional(),
});

export const UserFilterSchema = GetUserSchema.omit({ page: true, limit: true });

const requiredText = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => requiredText(max).optional();

export const CompleteProfileSchema = z
   .object({
      name: requiredText(255),
      phoneNumber,
      lineId: z.string().trim().max(50).optional(),
      membershipPosition: MembershipPositionSchema.default('MEMBER'),
      memberType: z.enum(['STUDENT', 'LECTURER', 'OTHER']),
      institutionType: z.enum(['BINUS', 'NON_BINUS']),
      universityId: optionalText(255),
      universityName: optionalText(255),
      regionId: optionalText(255),
      outlookEmail: z.string().trim().toLowerCase().email().max(100).optional(),
      studyProgramId: optionalText(255),
      studyProgramName: optionalText(255),
      nim: studentId.optional(),
      graduateBatch: optionalText(20),
      department: optionalText(255),
      affiliation: optionalText(255),
   })
   .strict()
   .superRefine((data, ctx) => {
      const required = (field: keyof typeof data) => {
         if (!data[field]) {
            ctx.addIssue({
               code: 'custom',
               path: [field],
               message: 'Required for the selected membership path',
            });
         }
      };

      if (data.institutionType === 'BINUS') {
         if (data.nim && !BinusNimSchema.safeParse(data.nim).success) {
            ctx.addIssue({
               code: 'custom',
               path: ['nim'],
               message:
                  'BINUS NIM must be 10 digits and cannot start with zero',
            });
         }
         required('universityId');
         required('regionId');
         required('outlookEmail');
         if (
            data.outlookEmail &&
            !data.outlookEmail.endsWith('@binus.ac.id') &&
            !data.outlookEmail.endsWith('@binus.edu')
         ) {
            ctx.addIssue({
               code: 'custom',
               path: ['outlookEmail'],
               message: 'Email must use @binus.ac.id or @binus.edu',
            });
         }
      } else {
         required('universityName');
      }

      if (data.memberType === 'STUDENT') {
         required('nim');
         if (data.institutionType === 'BINUS') {
            required('studyProgramId');
            required('graduateBatch');
         } else {
            required('studyProgramName');
         }
      } else if (data.memberType === 'LECTURER') {
         required('department');
      } else {
         required('affiliation');
      }
   });

const updateProfileContactShape = {
   name: requiredText(255),
   phoneNumber,
   lineId: z.string().trim().max(50),
};

const updateProfileBinusShape = {
   ...updateProfileContactShape,
   institutionType: z.literal('BINUS'),
   universityId: requiredText(255),
   regionId: requiredText(255),
};

const updateProfileNonBinusShape = {
   ...updateProfileContactShape,
   institutionType: z.literal('NON_BINUS'),
   universityName: requiredText(255),
};

const lecturerShape = {
   memberType: z.literal('LECTURER'),
   department: requiredText(255),
};

const otherShape = {
   memberType: z.literal('OTHER'),
   affiliation: requiredText(255),
};

// Requests without a member type follow the student rules.
const studentShape = { memberType: z.literal('STUDENT').optional() };

export const UpdateProfileSchema = z.discriminatedUnion('memberType', [
   z.discriminatedUnion('institutionType', [
      z
         .object({
            ...updateProfileBinusShape,
            ...studentShape,
            studyProgramId: requiredText(255),
            nim: BinusNimSchema,
         })
         .strict(),
      z
         .object({
            ...updateProfileNonBinusShape,
            ...studentShape,
            studyProgramName: requiredText(255),
         })
         .strict(),
   ]),
   z.discriminatedUnion('institutionType', [
      z.object({ ...updateProfileBinusShape, ...lecturerShape }).strict(),
      z.object({ ...updateProfileNonBinusShape, ...lecturerShape }).strict(),
   ]),
   z.discriminatedUnion('institutionType', [
      z.object({ ...updateProfileBinusShape, ...otherShape }).strict(),
      z.object({ ...updateProfileNonBinusShape, ...otherShape }).strict(),
   ]),
]);

const relationSchema = z
   .object({
      id: z.string(),
      name: z.string(),
      shortName: z.string().nullable(),
   })
   .nullable();

const periodSchema = z.object({ id: z.string(), label: z.string() }).nullable();

export const CurrentUserSchema = z.object({
   id: z.string(),
   name: z.string(),
   email: z.string().email(),
   emailVerified: z.boolean(),
   outlookEmail: z.string().email().nullable(),
   outlookEmailVerified: z.boolean(),
   image: z.string().nullable(),
   status: z.string(),
   memberType: z.enum(['STUDENT', 'LECTURER', 'OTHER']).nullable(),
   institutionType: z.enum(['BINUS', 'NON_BINUS']).nullable(),
   universityName: z.string().nullable(),
   studyProgramName: z.string().nullable(),
   department: z.string().nullable(),
   affiliation: z.string().nullable(),
   nim: z.string().nullable(),
   universityId: z.string().nullable(),
   studyProgramId: z.string().nullable(),
   regionId: z.string().nullable(),
   graduateBatch: z.string().nullable(),
   phoneNumber: z.string().nullable(),
   lineId: z.string().nullable(),
   university: relationSchema,
   studyProgram: relationSchema,
   region: relationSchema,
   registrationCompleted: z.boolean(),
   registrationCompletedAt: z.coerce.date().nullable(),
   createdAt: z.coerce.date(),
   createdBy: z.string().nullable(),
   updatedAt: z.coerce.date().nullable(),
   updatedBy: z.string().nullable(),
   roles: z.array(z.string()),
   permissions: z.array(z.string()),
   membershipPosition: MembershipPositionSchema.nullable(),
   membershipPeriod: periodSchema,
   reregistrationPeriod: periodSchema,
});

export const OutlookEmailSchema = z.object({
   email: z
      .string()
      .trim()
      .toLowerCase()
      .email()
      .max(100)
      .refine(
         (email) =>
            email.endsWith('@binus.ac.id') || email.endsWith('@binus.edu'),
         'Email must use @binus.ac.id or @binus.edu',
      ),
});

export const OutlookVerificationQuerySchema = z.object({
   token: z.string().min(1),
});
