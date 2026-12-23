import type { Prisma } from '@prisma/client';
import { prisma } from '@/config/prisma.js';

const publicCourse = {
   status: 'ACTIVE',
   code: { not: null },
} satisfies Prisma.CourseWhereInput;

const allowedExams = { in: ['Mid Exam', 'Final Exam'] };

const summaryFields = {
   id: true,
   title: true,
   academicPeriod: true,
   examType: true,
} satisfies Prisma.ResponsiPublicationSelect;

export const publicEducationRepository = {
   catalog() {
      return prisma.$transaction(
         [
            prisma.course.findMany({
               where: publicCourse,
               orderBy: [{ name: 'asc' }, { code: 'asc' }],
               select: {
                  id: true,
                  code: true,
                  name: true,
                  description: true,
                  icon: true,
                  videos: {
                     where: { status: 'PUBLISHED', sessionId: null },
                     orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
                     select: { id: true, title: true, tutor: true, youtubeVideoId: true },
                  },
                  summaryPublications: {
                     where: { examType: allowedExams },
                     orderBy: [{ title: 'asc' }, { id: 'asc' }],
                     select: summaryFields,
                  },
                  studyClubSessions: {
                     where: { isPublic: true, isDemo: false },
                     orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
                     select: {
                        id: true,
                        title: true,
                        type: true,
                        lecturer: true,
                        description: true,
                        startsAt: true,
                        endsAt: true,
                        location: true,
                        regionId: true,
                        meetingUrl: true,
                        registrationUrl: true,
                        capacity: true,
                        videos: {
                           where: { status: 'PUBLISHED' },
                           orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
                           take: 1,
                           select: { youtubeVideoId: true },
                        },
                     },
                  },
               },
            }),
            prisma.educationAnnouncement.findUnique({
               where: { id: 'hero', active: true },
               select: { text: true, link: true },
            }),
            prisma.region.findMany({
               where: { status: 'ACTIVE' },
               orderBy: { name: 'asc' },
               select: { id: true, name: true },
            }),
         ],
         { isolationLevel: 'RepeatableRead' },
      );
   },

   summary(id: string) {
      return prisma.responsiPublication.findFirst({
         where: { id, examType: allowedExams, course: publicCourse },
         select: {
            ...summaryFields,
            content: true,
            course: {
               select: {
                  id: true,
                  icon: true,
                  code: true,
                  name: true,
                  description: true,
               },
            },
         },
      });
   },
};
