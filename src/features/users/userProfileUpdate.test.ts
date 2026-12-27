import assert from 'node:assert/strict';
import test from 'node:test';

process.env.RESEND_API_KEY ??= 're_test';
const { userRepository } = await import('./userRepository.js');
const { userService } = await import('./userService.js');

const contact = { name: 'Member', phoneNumber: '08123456789', lineId: '' };
const lecturer = {
   ...contact,
   memberType: 'LECTURER' as const,
   institutionType: 'NON_BINUS' as const,
   universityName: 'University',
   department: 'Computer Science',
};

const mockUser = (
   t: test.TestContext,
   memberType: 'STUDENT' | 'LECTURER' | 'OTHER' | null,
) => {
   t.mock.method(userRepository, 'findCurrentById', async () => ({
      id: 'user-1',
      memberType,
   }));
   const update = t.mock.method(userRepository, 'updateProfile', async () => ({
      count: 1,
   }));
   t.mock.method(userService, 'getCurrentUser', async () => ({}));
   return update;
};

test('a lecturer can update their profile', async (t) => {
   const update = mockUser(t, 'LECTURER');
   await userService.updateProfile(lecturer, 'user-1');
   assert.equal(update.mock.callCount(), 1);
});

test('a member type that differs from the saved one is refused', async (t) => {
   for (const saved of ['STUDENT', 'OTHER', null] as const) {
      const update = mockUser(t, saved);
      await assert.rejects(userService.updateProfile(lecturer, 'user-1'), {
         statusCode: 400,
      });
      assert.equal(update.mock.callCount(), 0);
      t.mock.restoreAll();
   }
   const update = mockUser(t, 'LECTURER');
   await assert.rejects(
      userService.updateProfile(
         {
            ...contact,
            institutionType: 'NON_BINUS',
            universityName: 'University',
            studyProgramName: 'Program',
         },
         'user-1',
      ),
      { statusCode: 400 },
   );
   assert.equal(update.mock.callCount(), 0);
});

test('a student request without memberType still works', async (t) => {
   const update = mockUser(t, 'STUDENT');
   await userService.updateProfile(
      {
         ...contact,
         institutionType: 'NON_BINUS',
         universityName: 'University',
         studyProgramName: 'Program',
      },
      'user-1',
   );
   assert.equal(update.mock.callCount(), 1);
});
