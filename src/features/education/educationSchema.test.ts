import assert from 'node:assert/strict';
import test from 'node:test';
import {
   AnnouncementSchema,
   CreateCourseGroupSchema,
   CreateResponsiSchema,
   ResponsiListQuerySchema,
   UpdateCourseGroupSchema,
   UpdateResponsiSchema,
} from './educationSchema.js';

test('create course group requires valid name and trims whitespace', () => {
   assert.equal(CreateCourseGroupSchema.safeParse({ name: '   ' }).success, false);
   assert.equal(CreateCourseGroupSchema.safeParse({ name: '' }).success, false);

   const valid = CreateCourseGroupSchema.safeParse({
      name: '  Data Structures  ',
      code: '  CS-201  ',
   });
   assert.equal(valid.success, true);
   if (valid.success) {
      assert.equal(valid.data.name, 'Data Structures');
      assert.equal(valid.data.code, 'CS-201');
   }
});

test('update course group allows optional fields', () => {
   assert.equal(UpdateCourseGroupSchema.safeParse({}).success, true);
   const withStatus = UpdateCourseGroupSchema.safeParse({
      status: 'INACTIVE',
   });
   assert.equal(withStatus.success, true);
});

test('create responsi validates required fields and enum values', () => {
   const invalid = CreateResponsiSchema.safeParse({
      title: '',
      course: 'Calculus',
      academicPeriod: '2026/2027',
      examType: 'Mid Exam',
      pic: 'Tester',
   });
   assert.equal(invalid.success, false);

   const invalidExamType = CreateResponsiSchema.safeParse({
      title: 'Valid Title',
      course: 'Calculus',
      academicPeriod: '2026/2027',
      examType: 'Quiz',
      pic: 'Tester',
   });
   assert.equal(invalidExamType.success, false);

   const valid = CreateResponsiSchema.safeParse({
      title: 'Limits & Continuity',
      course: 'Calculus',
      academicPeriod: '2026/2027',
      examType: 'Mid Exam',
      pic: 'Tester',
      content: '# Title',
   });
   assert.equal(valid.success, true);
});

test('responsi list query parses filters and pagination', () => {
   const query = ResponsiListQuerySchema.parse({
      search: 'calculus',
      examType: 'Mid Exam',
      status: 'PUBLISHED',
      page: '2',
      limit: '10',
   });
   assert.equal(query.search, 'calculus');
   assert.equal(query.examType, 'Mid Exam');
   assert.equal(query.status, 'PUBLISHED');
   assert.equal(query.page, 2);
   assert.equal(query.limit, 10);
});

test('update responsi allows partial fields and status changes', () => {
   const valid = UpdateResponsiSchema.safeParse({
      status: 'UNDER_REVIEW',
      content: 'Updated content',
   });
   assert.equal(valid.success, true);
});

test('course icons use Lucide names and null restores automatic detection', () => {
   assert.equal(CreateCourseGroupSchema.parse({ name: 'SQL', icon: 'Database' }).icon, 'Database');
   assert.equal(UpdateCourseGroupSchema.parse({ icon: null }).icon, null);
   assert.equal(UpdateCourseGroupSchema.safeParse({ icon: 'unknown' }).success, false);
});

test('hero requires text, a public HTTPS link and a boolean toggle', () => {
   const hero = { text: ' Register ', link: 'https://himti.or.id', active: false };
   assert.equal(AnnouncementSchema.parse(hero).text, 'Register');
   for (const patch of [{ text: ' ' }, { active: 'false' }, { link: 'javascript:alert(1)' }, { link: 'https://user@example.com' }])
      assert.equal(AnnouncementSchema.safeParse({ ...hero, ...patch }).success, false);
});
