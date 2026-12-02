import { PrismaClient } from '@prisma/client';
import { syllabusCourses } from './seed-course-data.js';
import {
   ensureSystemUser,
   syncPermissionsAndRoles,
} from './seedPermissions.js';
const prisma = new PrismaClient();

async function main() {
   console.log('🌱 Memulai proses database seeding...');

   // ==========================================
   // SEED UNIVERSITY
   // ==========================================
   console.log('⏳ Seeding University...');
   await prisma.university.upsert({
      where: { name: 'BINUS University' },
      update: {},
      create: {
         name: 'BINUS University',
         shortName: 'BINUS',
      },
   });

   // ==========================================
   // SEED STUDY PROGRAMS
   // ==========================================
   console.log('⏳ Seeding Study Programs...');
   const studyPrograms = [
      { name: 'Artificial Intelligence', shortName: 'AI' },
      { name: 'Computer Science - Global Class', shortName: 'CS Global' },
      { name: 'Computer Science - Regular Class', shortName: 'CS Regular' },
      { name: 'Computer Science - Master Track', shortName: 'CS Master' },
      {
         name: 'Computer Science - Software Engineering',
         shortName: 'CS Software Engineering',
      },
      { name: 'Cyber Security', shortName: 'Cyber Security' },
      { name: 'Data Science', shortName: 'Data Science' },
      { name: 'Digital Psychology', shortName: 'Digital Psychology' },
      {
         name: 'Game Application and Technology',
         shortName: 'GAT',
      },
   ];
   for (const sp of studyPrograms) {
      await prisma.studyProgram.upsert({
         where: { name: sp.name },
         update: {},
         create: { name: sp.name, shortName: sp.shortName },
      });
   }

   // ==========================================
   // SEED REGIONS
   // ==========================================
   console.log('⏳ Seeding Regions...');
   const regions = [
      ['alam-sutera', 'Alam Sutera'],
      ['bandung', 'Bandung'],
      ['bekasi', 'Bekasi'],
      ['kemanggisan', 'Kemanggisan'],
      ['malang', 'Malang'],
      ['medan', 'Medan'],
      ['senayan', 'Senayan'],
      ['semarang', 'Semarang'],
   ] as const;
   for (const [id, name] of regions) {
      await prisma.region.upsert({
         where: { name },
         update: {},
         create: { id, name },
      });
   }

   // ==========================================
   // SEED SYSTEM USER, PERMISSIONS, ROLES (shared with sync-permissions.ts)
   // ==========================================
   console.log('⏳ Seeding System User, Permissions and Roles...');
   const systemUser = await ensureSystemUser(prisma);
   await syncPermissionsAndRoles(prisma, systemUser.id);

   // ==========================================
   // SEED MEMBERSHIP PERIOD
   // ==========================================
   console.log('⏳ Seeding Membership Period...');
   await prisma.$transaction(async (tx) => {
      const activePeriod = await tx.membershipPeriod.findFirst({
         where: { isActive: true },
      });
      await tx.membershipPeriod.upsert({
         where: { id: '2026-2027' },
         update: {},
         create: {
            id: '2026-2027',
            label: '2026/2027',
            isActive: !activePeriod,
         },
      });
   });

   // ==========================================
   // SEED COURSES (EDUCATION - BINUS CS SYLLABUS)
   // ==========================================
   console.log('Seeding Courses from Binus CS Syllabus...');
   for (const course of syllabusCourses) {
      await prisma.course.upsert({
         where: { name: course.name },
         update: { code: course.code, description: course.description },
         create: course,
      });
   }

   console.log('✅ Seeding berhasil diselesaikan!');
}

main()
   .catch((e) => {
      console.error('❌ Terjadi kesalahan saat seeding:', e);
      process.exit(1);
   })
   .finally(async () => {
      await prisma.$disconnect();
   });
