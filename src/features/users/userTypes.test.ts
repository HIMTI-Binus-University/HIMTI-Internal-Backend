import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProfileUpdateData } from './userTypes.js';

const contact = {
   name: 'Member',
   phoneNumber: '08123456789',
   lineId: '',
};

test('profile repair clears fields from the opposite institution path', () => {
   const binus = buildProfileUpdateData(
      {
         ...contact,
         institutionType: 'BINUS',
         universityId: 'binus-id',
         studyProgramId: 'program-id',
         regionId: 'region-id',
         nim: '2600000000',
      },
      'user-id',
   );
   const nonBinus = buildProfileUpdateData(
      {
         ...contact,
         institutionType: 'NON_BINUS',
         universityName: 'University',
         studyProgramName: 'Program',
      },
      'user-id',
   );

   assert.equal(binus.universityName, null);
   assert.equal(binus.studyProgramName, null);
   assert.equal(nonBinus.universityId, null);
   assert.equal(nonBinus.studyProgramId, null);
   assert.equal(nonBinus.regionId, null);
   assert.equal(nonBinus.nim, null);
   assert.equal(nonBinus.outlookEmail, null);
   assert.equal(nonBinus.outlookEmailVerified, false);
   assert.equal('memberType' in nonBinus, false);
   assert.equal('registrationCompletedAt' in nonBinus, false);
});

test('lecturer and other updates set their field and clear student fields', () => {
   const lecturer = buildProfileUpdateData(
      {
         ...contact,
         memberType: 'LECTURER',
         institutionType: 'BINUS',
         universityId: 'binus-id',
         regionId: 'region-id',
         department: 'Computer Science',
      },
      'user-id',
   );
   const other = buildProfileUpdateData(
      {
         ...contact,
         memberType: 'OTHER',
         institutionType: 'NON_BINUS',
         universityName: 'University',
         affiliation: 'Volunteer',
      },
      'user-id',
   );

   assert.equal(lecturer.department, 'Computer Science');
   assert.equal(lecturer.affiliation, null);
   assert.equal(lecturer.nim, null);
   assert.equal(lecturer.studyProgramId, null);
   assert.equal(other.affiliation, 'Volunteer');
   assert.equal(other.department, null);
   assert.equal(other.universityName, 'University');
   assert.equal(other.outlookEmail, null);
   assert.equal('memberType' in lecturer, false);
});
