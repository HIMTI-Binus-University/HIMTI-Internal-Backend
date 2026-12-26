import assert from 'node:assert/strict';
import test from 'node:test';
import { prisma } from '@/config/prisma.js';
import { eventGroupRepository as repo } from './eventGroupRepository.js';

// Adding a public field must be a deliberate change to these lists.
const expectedSelect = {
   id: true,
   name: true,
   publicDescription: true,
   coverImageUrl: true,
   primaryColor: true,
   secondaryColor: true,
   status: true,
   events: {
      where: { status: 'PUBLISHED', deletedAt: null },
      select: {
         id: true,
         eventGroupId: true,
         name: true,
         publicDescription: true,
         startsAt: true,
         endsAt: true,
         locationName: true,
         locationAddress: true,
         locationUrl: true,
         coverImageUrl: true,
         primaryColor: true,
         secondaryColor: true,
         status: true,
      },
   },
};

type Query = { select?: unknown; include?: unknown };
const capture = async (
   method: 'findMany' | 'findFirst' | 'findUnique',
   run: () => PromiseLike<unknown>,
): Promise<Query> => {
   const delegate = prisma.eventGroup as unknown as Record<string, unknown>;
   const original = delegate[method];
   let query: Query | undefined;
   delegate[method] = async (args: Query) => {
      query = args;
      return null;
   };
   try {
      await run();
   } finally {
      delegate[method] = original;
   }
   assert.ok(query, `${method} was not called`);
   return query;
};

test('public event group list selects only public fields', async () => {
   const query = await capture('findMany', () =>
      repo.listPublic({ page: 1, limit: 20 }),
   );
   assert.deepEqual(query.select, expectedSelect);
   assert.equal(query.include, undefined);
});

test('public event group detail selects only public fields', async () => {
   const query = await capture('findFirst', () => repo.getPublic('group'));
   assert.deepEqual(query.select, expectedSelect);
   assert.equal(query.include, undefined);
});

test('internal event group reads keep every group field', async () => {
   const list = await capture('findMany', () =>
      repo.listInternal({ page: 1, limit: 20 }, 'user', true),
   );
   assert.equal(list.select, undefined);
   assert.deepEqual(list.include, { organizers: true });
   const detail = await capture('findUnique', () => repo.find('group'));
   assert.equal(detail.select, undefined);
});
