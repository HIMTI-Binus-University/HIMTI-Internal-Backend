import assert from 'node:assert/strict';
import test from 'node:test';
import { CreateUrlSchema, UpdateUrlSchema } from './urlSchema.js';

test('short links accept only HTTP and HTTPS addresses', () => {
   const accepts = (originalUrl: string) => [
      CreateUrlSchema.safeParse({ originalUrl, shortCode: 'himti' }).success,
      UpdateUrlSchema.safeParse({ originalUrl }).success,
   ];
   for (const url of [
      'https://himti.or.id/path?q=1#top',
      'http://localhost:3000',
   ])
      assert.deepEqual(accepts(url), [true, true], url);
   for (const url of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java\nscript:alert(1)',
      'data:text/html,hello',
      'ftp://example.org/file',
      'not-a-url',
   ])
      assert.deepEqual(accepts(url), [false, false], url);
   assert.equal(UpdateUrlSchema.safeParse({}).success, true);
});
