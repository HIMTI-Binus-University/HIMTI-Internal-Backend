import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { syllabusCourses } from './seed-course-data.js';

const prisma = new PrismaClient();

try {
   const { count } = await prisma.course.createMany({
      data: syllabusCourses,
      skipDuplicates: true,
   });
   console.log(
      `Courses inserted: ${count}; skipped existing names or codes: ${syllabusCourses.length - count}.`,
   );
} catch (error) {
   console.error('Course seed failed:', error);
   process.exitCode = 1;
} finally {
   await prisma.$disconnect();
}
