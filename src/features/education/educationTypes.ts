import { z } from 'zod';
import { AppError } from '@/utils/appError.js';
import {
   AnnouncementSchema,
   CourseGroupIdParamSchema,
   CourseGroupListSchema,
   CourseGroupSchema,
   CreateCourseGroupSchema,
   CreateResponsiSchema,
   ResponsiDetailSchema,
   ResponsiIdParamSchema,
   ResponsiListQuerySchema,
   ResponsiStatusEnum,
   ResponsiSummarySchema,
   ResponsiVersionSchema,
   UpdateCourseGroupSchema,
   UpdateResponsiSchema,
} from './educationSchema.js';

export type Announcement = z.infer<typeof AnnouncementSchema>;

export const summaryPermissions = {
   legacy: 'manage_education',
   manage: 'manage_education',
   create: 'create_education_summary',
   edit: 'edit_education_summary',
   review: 'review_education_summary',
   publish: 'publish_education_summary',
   archive: 'archive_education_summary',
   responsiEdit: 'edit_responsi',
   responsiPublish: 'publish_responsi',
   any: [
      'manage_education',
      'edit_responsi',
      'publish_responsi',
      'create_education_summary',
      'edit_education_summary',
      'review_education_summary',
      'publish_education_summary',
      'archive_education_summary',
   ] as const,
   roleManagers: ['manage_education', 'manage_users', 'manage_roles'] as const,
} as const;

// Any one of these allows editing an assigned summary, so the editor picker
// lists these people. create_education_summary only allows creating.
export const responsiEditPermissions = [
   summaryPermissions.manage,
   summaryPermissions.responsiEdit,
   summaryPermissions.edit,
] as const;

export const EDUCATION_ROLE_NAMES = [
   'Responsi Editor',
   'Responsi Publisher',
] as const;

export type EducationRoleName = (typeof EDUCATION_ROLE_NAMES)[number];

export interface ResponsiCapabilities {
   canView: boolean;
   canEditDraft: boolean;
   canPublish: boolean;
   canManageEducation: boolean;
}

export function resolveResponsiCapabilities(
   permissions: Iterable<string>,
): ResponsiCapabilities {
   const permSet =
      permissions instanceof Set ? permissions : new Set(permissions);
   const canManageEducation = permSet.has(summaryPermissions.manage);
   const canEditDraft =
      responsiEditPermissions.some((name) => permSet.has(name)) ||
      permSet.has(summaryPermissions.create);
   const canPublish =
      canManageEducation ||
      permSet.has(summaryPermissions.responsiPublish) ||
      permSet.has(summaryPermissions.publish) ||
      permSet.has(summaryPermissions.archive);
   const canView =
      canEditDraft || canPublish || permSet.has(summaryPermissions.review);

   return {
      canView,
      canEditDraft,
      canPublish,
      canManageEducation,
   };
}

export function assertCanCreateResponsi(
   capabilities: ResponsiCapabilities,
   status: ResponsiStatus,
): void {
   if (!capabilities.canEditDraft) {
      throw new AppError(
         'Responsi Editor or manage_education permission required to create responsi drafts',
         403,
      );
   }
   if (
      (status === 'PUBLISHED' || status === 'ARCHIVED') &&
      !capabilities.canPublish
   ) {
      throw new AppError(
         'Responsi Publisher or manage_education permission required to publish or archive responsi',
         403,
      );
   }
}

export function assertCanUpdateResponsi(
   capabilities: ResponsiCapabilities,
   existingStatus: ResponsiStatus,
   data: UpdateResponsi,
): void {
   const hasContentOrMetadataEdits =
      data.summaryType !== undefined ||
      data.title !== undefined ||
      data.course !== undefined ||
      data.academicPeriod !== undefined ||
      data.examType !== undefined ||
      data.pic !== undefined ||
      data.content !== undefined;

   const isStatusTransitionToPublishedOrArchived =
      data.status === 'PUBLISHED' || data.status === 'ARCHIVED';

   if (isStatusTransitionToPublishedOrArchived && !capabilities.canPublish) {
      throw new AppError(
         'Responsi Publisher or manage_education permission required to publish or archive responsi',
         403,
      );
   }

   if (hasContentOrMetadataEdits) {
      if (!capabilities.canEditDraft) {
         throw new AppError(
            'Responsi Editor or manage_education permission required to edit responsi content',
            403,
         );
      }
      if (
         (existingStatus === 'PUBLISHED' || existingStatus === 'ARCHIVED') &&
         !capabilities.canPublish
      ) {
         throw new AppError(
            'Responsi Publisher or manage_education permission required to modify a published or archived responsi',
            403,
         );
      }
   }

   if (
      !hasContentOrMetadataEdits &&
      data.status !== undefined &&
      !isStatusTransitionToPublishedOrArchived &&
      !capabilities.canEditDraft &&
      !capabilities.canPublish
   ) {
      throw new AppError(
         'You do not have permission to update responsi status',
         403,
      );
   }
}

export function assertCanDeleteResponsi(
   capabilities: ResponsiCapabilities,
   existingStatus: ResponsiStatus,
): void {
   if (capabilities.canManageEducation || capabilities.canPublish) {
      return;
   }
   if (capabilities.canEditDraft && existingStatus === 'DRAFT') {
      return;
   }
   throw new AppError(
      'You do not have permission to delete this responsi',
      403,
   );
}
export type CourseGroupList = z.infer<typeof CourseGroupListSchema>;
export type CreateCourseGroup = z.infer<typeof CreateCourseGroupSchema>;
export type UpdateCourseGroup = z.infer<typeof UpdateCourseGroupSchema>;
export type CourseGroupIdParam = z.infer<typeof CourseGroupIdParamSchema>;
export type CourseGroupResponse = z.infer<typeof CourseGroupSchema>;

export type ResponsiStatus = z.infer<typeof ResponsiStatusEnum>;
export type ResponsiListQuery = z.infer<typeof ResponsiListQuerySchema>;
export type ResponsiIdParam = z.infer<typeof ResponsiIdParamSchema>;
export type CreateResponsi = z.infer<typeof CreateResponsiSchema>;
export type UpdateResponsi = z.infer<typeof UpdateResponsiSchema>;
export type ResponsiSummary = z.infer<typeof ResponsiSummarySchema>;
export type ResponsiDetail = z.infer<typeof ResponsiDetailSchema>;
export type ResponsiVersion = z.infer<typeof ResponsiVersionSchema>;

export type SummaryActor = {
   id: string;
   permissions: ReadonlySet<string>;
};
