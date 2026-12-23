import { z } from 'zod';
import { CourseIconSchema, AnnouncementSchema } from '../education/educationSchema.js';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const title = z.string().trim().min(1);
export const publicSummaryParams = z.object({ id });

export const publicCourseSchema = z.object({
   id,
   name: title,
   icon: CourseIconSchema,
   code: z.string().trim(),
   description: z.string(),
});

export const publicSummaryMetadataSchema = z.object({
   id,
   title,
   courseId: id,
   academicPeriod: title,
   examType: z.enum(['Mid Exam', 'Final Exam']),
   contributors: z.array(z.object({ id, displayName: title })),
});

const sessionLink = z.url({ protocol: /^https$/ }).optional();

export const publicEventSchema = z
   .object({
      id,
      title,
      courseId: id,
      type: z.enum(['Study Club', 'Responsi']),
      lecturer: z.string().nullable(),
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      location: z.string(),
      regionId: z.string().nullable(),
      description: z.string(),
      meetingUrl: sessionLink,
      registrationUrl: sessionLink,
      recordingUrl: z.string().optional(),
      quota: z.number().int().nonnegative().optional(),
   })
   .refine((event) => Date.parse(event.endsAt) > Date.parse(event.startsAt));

export const publicVideoSchema = z.object({
   id,
   title,
   courseId: id,
   tutor: z.string().nullable(),
   youtubeVideoId: z.string().regex(/^[\w-]{11}$/),
   youtubeUrl: z.string(),
});

export const publicAnnouncementSchema = AnnouncementSchema.omit({ active: true });

export const publicCatalogSchema = z.object({
   regions: z.array(z.object({ id: z.string(), name: z.string() })),
   videos: z.array(publicVideoSchema),
   announcement: publicAnnouncementSchema.nullable(),
   courses: z.array(publicCourseSchema),
   summaries: z.array(publicSummaryMetadataSchema),
   events: z.array(publicEventSchema),
});

export const publicSummarySchema = publicSummaryMetadataSchema.extend({
   content: z.object({
      type: z.literal('doc'),
      content: z.array(z.object({ type: z.string() }).passthrough()),
   }),
});

export const publicErrorSchema = z.object({
   error: z.object({ code: z.string(), message: z.string() }),
});
