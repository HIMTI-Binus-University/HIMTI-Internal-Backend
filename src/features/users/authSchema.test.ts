import assert from 'node:assert/strict';
import test from 'node:test';
import { Prisma } from '@prisma/client';
import { getAuthTables } from 'better-auth/db';
import { auth } from '@/utils/auth.js';

test('every auth field has a matching Prisma column', () => {
   const missing = Object.values(getAuthTables(auth.options)).flatMap(({ modelName, fields }) => {
      const model = Prisma.dmmf.datamodel.models.find(({ name }) => name.toLowerCase() === modelName.toLowerCase());
      const columns = new Set(model?.fields.map(({ name }) => name));
      return Object.entries(fields)
         .map(([key, field]) => field.fieldName ?? key)
         .filter((name) => !columns.has(name))
         .map((name) => `${modelName}.${name}`);
   });
   assert.deepEqual(missing, []);
});
