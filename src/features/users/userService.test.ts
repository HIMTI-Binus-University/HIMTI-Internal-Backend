import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';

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

const savedProfileData = async (
   institutionType: 'BINUS' | 'NON_BINUS' | null,
   payload: typeof nonBinusEdit | typeof binusEdit,
) => {
   const stub = (method: keyof typeof userRepository, value: unknown) =>
      mock.method(userRepository, method, async () => value as never);
   stub('findCurrentById', {
      institutionType,
      nim: 'saved-id',
      outlookEmail: 'member@binus.ac.id',
      outlookEmailVerified: true,
   });
   stub('findActiveUniversity', { name: 'BINUS University', shortName: 'BINUS' });
   stub('findActiveStudyProgram', { id: 'program-id' });
   stub('findActiveRegion', { id: 'region-id' });
   const update = stub('updateProfile', { count: 1 });
   mock.method(userService, 'getCurrentUser', async () => null);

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
