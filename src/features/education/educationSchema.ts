import { z } from 'zod';
import { isHttpUrl } from '@/utils/httpUrl.js';

export const CourseIconSchema = z.enum([
   'BookOpen', 'GraduationCap', 'Library', 'Code', 'CodeXml', 'Terminal',
   'Braces', 'Binary', 'Database', 'Server', 'Network', 'Cloud',
   'Cpu', 'CircuitBoard', 'Monitor', 'Laptop', 'Smartphone', 'Globe',
   'Shield', 'Lock', 'Brain', 'Bot', 'Calculator', 'Sigma', 'ChartBar',
   'ChartLine', 'GitBranch', 'Workflow', 'Palette', 'PenTool',
]).nullable().describe('Lucide component name, or null for automatic detection');

export const AnnouncementSchema = z.object({
   text: z.string().trim().min(1).max(255),
   link: z.string().trim().max(2048).regex(/^https:\/\/[^/\s\\][^\s\\]*$/i).refine(isHttpUrl),
   active: z.boolean(),
}).strict();

export const CourseGroupListSchema = z.object({
   search: z.string().trim().optional(),
});

export const CreateCourseGroupSchema = z.object({
   name: z.string().trim().min(1, 'Course name is required').max(255),
   code: z.string().trim().max(50).optional().nullable(),
   icon: CourseIconSchema.optional(),
   description: z.string().trim().max(2000).optional().nullable(),
   semester: z.number().int().min(1).max(2147483647).nullable().optional(),
});

export const UpdateCourseGroupSchema = z.object({
   name: z
      .string()
      .trim()
      .min(1, 'Course name is required')
      .max(255)
      .optional(),
   code: z.string().trim().max(50).optional().nullable(),
   icon: CourseIconSchema.optional(),
   description: z.string().trim().max(2000).optional().nullable(),
   status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
   semester: CreateCourseGroupSchema.shape.semester,
});

export const CourseGroupIdParamSchema = z.object({
   courseId: z.string().min(1),
});

export const CourseGroupSchema = z.object({
   id: z.string(),
   name: z.string(),
   code: z.string().nullable(),
   icon: CourseIconSchema,
   description: z.string().nullable().optional(),
   semester: CreateCourseGroupSchema.shape.semester,
   status: z.enum(['ACTIVE', 'INACTIVE']),
});

export const CourseGroupSingleResponseSchema = z.object({
   data: CourseGroupSchema,
});

export const CourseGroupListResponseSchema = z.object({
   data: z.array(
      CourseGroupSchema.extend({
         counts: z.object({
            summaries: z.number().int().nonnegative(),
            schedules: z.number().int().nonnegative(),
            videos: z.number().int().nonnegative(),
         }),
      }),
   ),
});

// ==========================================
// RESPONSI SCHEMAS
// ==========================================

export const ResponsiStatusEnum = z.enum([
   'DRAFT',
   'UNDER_REVIEW',
   'PUBLISHED',
   'ARCHIVED',
]);

export const ResponsiExamTypeEnum = z.enum(['Mid Exam', 'Final Exam']);
export const SummaryTypeEnum = z.enum(['Responsi', 'Study Club']);

export const ResponsiListQuerySchema = z.object({
   summaryType: SummaryTypeEnum.optional(),
   search: z.string().trim().optional(),
   course: z.string().trim().optional(),
   academicPeriod: z.string().trim().optional(),
   examType: z.string().trim().optional(),
   status: ResponsiStatusEnum.optional(),
   page: z.coerce.number().int().min(1).optional().default(1),
   limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const ResponsiIdParamSchema = z.object({
   responsiId: z.string().min(1),
});

export const CreateResponsiSchema = z.object({
   summaryType: SummaryTypeEnum.default('Responsi'),
   title: z.string().trim().min(1, 'Title is required').max(255),
   course: z.string().trim().min(1, 'Course is required'),
   academicPeriod: z
      .string()
      .trim()
      .min(1, 'Academic period is required')
      .max(50),
   examType: ResponsiExamTypeEnum,
   pic: z.string().trim().min(1, 'PIC is required').max(255),
   content: z.string().optional().default(''),
   status: ResponsiStatusEnum.optional().default('DRAFT'),
});

export const UpdateResponsiSchema = z.object({
   summaryType: SummaryTypeEnum.optional(),
   title: z.string().trim().min(1).max(255).optional(),
   course: z.string().trim().min(1).optional(),
   academicPeriod: z.string().trim().min(1).max(50).optional(),
   examType: ResponsiExamTypeEnum.optional(),
   pic: z.string().trim().min(1).max(255).optional(),
   content: z.string().optional(),
   status: ResponsiStatusEnum.optional(),
});

export const ResponsiSummarySchema = z.object({
   summaryType: SummaryTypeEnum,
   id: z.string(),
   title: z.string(),
   course: z.string(),
   courseId: z.string(),
   academicPeriod: z.string(),
   examType: z.string(),
   pic: z.string(),
   status: ResponsiStatusEnum,
   lastUpdated: z.string(),
   createdAt: z.string(),
});

export const ResponsiDetailSchema = ResponsiSummarySchema.extend({
   content: z.string(),
   semester: z.number().nullable().optional(),
   approvedById: z.string().nullable().optional(),
   collaborationRevision: z.number().int().nonnegative().optional(),
   editorIds: z.array(z.string()).optional(),
   editors: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
});

export const ResponsiListResponseSchema = z.object({
   data: z.array(ResponsiSummarySchema),
   pagination: z.object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
   }),
});

export const ResponsiDetailResponseSchema = z.object({
   data: ResponsiDetailSchema,
});

export const ResponsiVersionSchema = z.object({
   id: z.string(),
   responsiId: z.string(),
   version: z.string(),
   content: z.string(),
   status: ResponsiStatusEnum,
   createdBy: z.string().nullable(),
   reviewerId: z.string().nullable(),
   author: z.string().nullable(),
   reviewerName: z.string().nullable(),
   editorNames: z.array(z.string()),
   editorIds: z.array(z.string()),
   createdAt: z.string(),
});

export const ResponsiVersionListResponseSchema = z.object({
   data: z.array(ResponsiVersionSchema),
});

export const ResponsiEditorsSchema = z.object({
   editorIds: z
      .array(z.string().trim().min(1).max(100))
      .max(100)
      .transform((ids) => [...new Set(ids)]),
});

// ==========================================
// EDUCATION ROLE ASSIGNMENT SCHEMAS
// ==========================================

export const EducationRoleNameEnum = z.enum([
   'Responsi Editor',
   'Responsi Publisher',
]);

export const EducationRoleListQuerySchema = z.object({
   search: z.string().trim().optional(),
   role: EducationRoleNameEnum.optional(),
   page: z.coerce.number().int().min(1).optional().default(1),
   limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const EducationRoleUserIdParamSchema = z.object({
   userId: z.string().min(1),
});

export const EducationRoleMutationBodySchema = z.object({
   roleName: EducationRoleNameEnum,
});

export const EducationRoleInfoSchema = z.object({
   id: z.string(),
   roleName: EducationRoleNameEnum,
   status: z.enum(['ACTIVE', 'INACTIVE']),
   permissions: z.array(z.string()),
});

export const EducationUserRoleAssignmentSchema = z.object({
   id: z.string(),
   name: z.string(),
   email: z.string(),
   nim: z.string().nullable(),
   roles: z.array(EducationRoleNameEnum),
});

export const EducationRoleAssignmentListResponseSchema = z.object({
   roles: z.array(EducationRoleInfoSchema),
   data: z.array(EducationUserRoleAssignmentSchema),
   pagination: z.object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
   }),
});

export const EducationRoleMutationResponseSchema = z.object({
   data: z.object({
      userId: z.string(),
      roles: z.array(EducationRoleNameEnum),
   }),
});
