import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import type { UpdateProfileRequest } from './userTypes.js';

// Module loading only; every repository call below is mocked.
process.env.DATABASE_URL ??= 'postgresql://unused:unused@127.0.0.1:1/unused';
process.env.BETTER_AUTH_SECRET ??= 'user-service-test-secret-not-for-real-use';
process.env.RESEND_API_KEY ??= 're_test';
const { userRepository } = await import('./userRepository.js');
const { userService } = await import('./userService.js');

afterEach(() => mock.restoreAll());

const contact = { name: 'New Name', phoneNumber: '08123456789', lineId: '' };
const nonBinusEdit = {
   ...contact,
   institutionType: 'NON_BINUS' as const,
   universityName: 'University',
   studyProgramName: 'Program',
};
const binusEdit = {
   ...contact,
   institutionType: 'BINUS' as const,
   universityId: 'binus-id',
   studyProgramId: 'program-id',
   regionId: 'region-id',
   nim: '2700000000',
};

const stubProfile = (saved: Record<string, unknown>) => {
   const stub = (method: keyof typeof userRepository, value: unknown) =>
      mock.method(userRepository, method, async () => value as never);
   stub('findCurrentById', {
      memberType: 'STUDENT',
      nim: 'saved-id',
      outlookEmail: 'member@binus.ac.id',
      outlookEmailVerified: true,
      ...saved,
   });
   stub('findActiveUniversity', {
      name: 'BINUS University',
      shortName: 'BINUS',
   });
   const findStudyProgram = stub('findActiveStudyProgram', {
      id: 'program-id',
   });
   stub('findActiveRegion', { id: 'region-id' });
   const update = stub('updateProfile', { count: 1 });
   mock.method(userService, 'getCurrentUser', async () => null);
   return { update, findStudyProgram };
};

const savedProfileData = async (
   institutionType: 'BINUS' | 'NON_BINUS' | null,
   payload: UpdateProfileRequest,
   memberType = 'STUDENT',
) => {
   const { update } = stubProfile({ institutionType, memberType });
   await userService.updateProfile(payload, 'user-id');
   return update.mock.calls[0]!.arguments[1] as Record<string, unknown>;
};

test('a name-only edit that stays non-BINUS leaves the saved student ID alone', async () => {
   const data = await savedProfileData('NON_BINUS', nonBinusEdit);
   assert.equal(data.name, 'New Name');
   assert.equal(data.nim, undefined);
});

test('switching from BINUS to non-BINUS clears the student ID', async () => {
   const data = await savedProfileData('BINUS', nonBinusEdit);
   assert.equal(data.nim, null);
});

test('BINUS edits save the submitted student ID', async () => {
   for (const current of ['BINUS', 'NON_BINUS'] as const) {
      const data = await savedProfileData(current, binusEdit);
      assert.equal(data.nim, '2700000000');
      mock.restoreAll();
   }
});

const binusBase = {
   ...contact,
   institutionType: 'BINUS' as const,
   universityId: 'binus-id',
   regionId: 'region-id',
};
const nonBinusBase = {
   ...contact,
   institutionType: 'NON_BINUS' as const,
   universityName: 'University',
};
const lecturer = { memberType: 'LECTURER' as const, department: 'Computing' };
const other = { memberType: 'OTHER' as const, affiliation: 'Volunteer' };

for (const member of [lecturer, other]) {
   for (const current of ['BINUS', 'NON_BINUS'] as const) {
      for (const base of [binusBase, nonBinusBase]) {
         test(`${member.memberType} saves a ${current} to ${base.institutionType} edit`, async () => {
            const data = await savedProfileData(
               current,
               { ...base, ...member },
               member.memberType,
            );
            const isBinus = base.institutionType === 'BINUS';
            assert.deepEqual(data, {
               name: 'New Name',
               phoneNumber: '08123456789',
               lineId: null,
               institutionType: base.institutionType,
               universityId: isBinus ? 'binus-id' : null,
               regionId: isBinus ? 'region-id' : null,
               universityName: isBinus ? null : 'University',
               outlookEmail: isBinus ? undefined : null,
               outlookEmailVerified: isBinus ? undefined : false,
               department: member === lecturer ? 'Computing' : null,
               affiliation: member === other ? 'Volunteer' : null,
               studyProgramId: null,
               studyProgramName: null,
               nim: null,
               graduateBatch: null,
               updatedBy: 'user-id',
            });
         });
      }
   }
}

test('sending STUDENT saves the same data as leaving the member type out', async () => {
   for (const edit of [binusEdit, nonBinusEdit]) {
      for (const current of ['BINUS', 'NON_BINUS'] as const) {
         const untyped = await savedProfileData(current, edit);
         mock.restoreAll();
         const typed = await savedProfileData(current, {
            ...edit,
            memberType: 'STUDENT',
         });
         mock.restoreAll();
         assert.deepEqual(typed, untyped);
      }
   }
});

test('a member type that differs from the saved one is refused', async () => {
   for (const [saved, payload] of [
      ['STUDENT', { ...nonBinusBase, ...lecturer }],
      ['LECTURER', { ...binusBase, ...other }],
      ['OTHER', { ...nonBinusEdit, memberType: 'STUDENT' }],
      [null, { ...nonBinusBase, ...lecturer }],
   ] as const) {
      const { update } = stubProfile({ memberType: saved });
      await assert.rejects(userService.updateProfile(payload, 'user-id'), {
         statusCode: 400,
         message: /Member type does not match/,
      });
      assert.equal(update.mock.callCount(), 0);
      mock.restoreAll();
   }
});

test('BINUS lecturers and other members need a verified email but no study program', async () => {
   for (const member of [lecturer, other]) {
      const { update, findStudyProgram } = stubProfile({
         memberType: member.memberType,
         outlookEmailVerified: false,
      });
      await assert.rejects(
         userService.updateProfile({ ...binusBase, ...member }, 'user-id'),
         { statusCode: 400, message: /Outlook email must be verified/ },
      );
      assert.equal(findStudyProgram.mock.callCount(), 0);
      assert.equal(update.mock.callCount(), 0);
      mock.restoreAll();
   }
});

const exportCsv = async (records: Record<string, unknown>[]) => {
   mock.method(
      userRepository,
      'findAll',
      async () => ({ data: records, total: records.length }) as never,
   );
   return await userService.exportUsers(
      { page: 1, limit: 10, sort: 'createdAt:desc' },
      {} as never,
   );
};

test('export keeps its columns and leaves ordinary values unchanged', async () => {
   const csv = await exportCsv([
      { id: 'u1', name: 'Ann "A" O-Neil', phoneNumber: '08123', nim: null },
   ]);
   assert.equal(
      csv,
      [
         'id,name,email,emailVerified,outlookEmail,outlookEmailVerified,phoneNumber,memberType,institutionType,regionId,nim,universityName,studyProgramName,graduateBatch,department,affiliation,status,registrationCompletedAt,createdAt',
         '"u1","Ann ""A"" O-Neil","","","","","08123","","","","","","","","","","","",""',
      ].join('\n'),
   );
});

test('export writes values starting with a formula character as text', async () => {
   for (const [value, cell] of [
      ['=1+1', `"'=1+1"`],
      ['+1+1', `"'+1+1"`],
      ['-1+1', `"'-1+1"`],
      ['@SUM(1)', `"'@SUM(1)"`],
      ['\t=1+1', `"'\t'=1+1"`],
      ['\r=1+1', `"'\r'=1+1"`],
      // Where the list separator is ";", this starts a new cell.
      ['A;=1+1;', `"A;'=1+1;"`],
      ['A;"=1+1&"', `"A;'""=1+1&"""`],
      ['A\n=1+1', `"A\n'=1+1"`],
   ] as const) {
      const csv = await exportCsv([{ id: 'u1', name: value }]);
      assert.ok(csv.includes(`"u1",${cell},""`), JSON.stringify(csv));
   }
});

test('export keeps phone numbers starting with + readable', async () => {
   const csv = await exportCsv([{ phoneNumber: '+628123456789' }]);
   assert.match(csv, /"'\+628123456789"/);
});
