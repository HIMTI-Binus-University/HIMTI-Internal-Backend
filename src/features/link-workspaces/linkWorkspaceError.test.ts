import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Prisma } from '@prisma/client';
import express, { type Request, type Response } from 'express';
import { globalErrorHandler } from '@/middleware/errorMiddleware.js';

it('maps Prisma serialization conflicts to a retryable 409 response', () => {
   const body: { statusCode?: number; payload?: unknown } = {};
   const response = {
      status(statusCode: number) {
         body.statusCode = statusCode;
         return this;
      },
      json(payload: unknown) {
         body.payload = payload;
         return this;
      },
   } as unknown as Response;
   const error = new Prisma.PrismaClientKnownRequestError(
      'Transaction conflict',
      { code: 'P2034', clientVersion: Prisma.prismaVersion.client },
   );

   globalErrorHandler(error, {} as Request, response, () => undefined);

   assert.equal(body.statusCode, 409);
   assert.deepEqual(body.payload, {
      status: 'fail',
      code: 'TRANSACTION_CONFLICT',
      message: 'The operation conflicted with another update. Please retry.',
      msg: 'The operation conflicted with another update. Please retry.',
   });
});

it('explains malformed and oversized requests instead of returning a server error', async () => {
   const app = express();
   app.use(express.json());
   app.post('/', (_req, res) => {
      res.sendStatus(204);
   });
   app.get('/:id', (_req, res) => {
      res.sendStatus(204);
   });
   app.use(globalErrorHandler);
   const server = app.listen(0, '127.0.0.1');
   await new Promise<void>((resolve) => server.once('listening', resolve));
   const address = server.address();
   assert.ok(address && typeof address !== 'string');
   const base = `http://127.0.0.1:${address.port}`;
   const post = (body: string, headers = {}) =>
      fetch(base, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json', ...headers },
         body,
      });

   try {
      const cases = [
         [
            await post('{"name":'),
            400,
            'INVALID_JSON',
            'Request body is not valid JSON',
         ],
         [
            await post(JSON.stringify({ name: 'a'.repeat(101 * 1024) })),
            413,
            'PAYLOAD_TOO_LARGE',
            'Request body is too large',
         ],
         [
            await post('{}', { 'Content-Encoding': 'unknown' }),
            415,
            'INVALID_REQUEST',
            'Request could not be read',
         ],
         [
            await fetch(`${base}/%E0%A4%A`),
            400,
            'INVALID_REQUEST',
            'Request could not be read',
         ],
      ] as const;
      for (const [response, status, code, message] of cases) {
         assert.equal(response.status, status);
         assert.deepEqual(await response.json(), {
            status: 'fail',
            code,
            message,
            msg: message,
         });
      }
      assert.equal((await post('{}')).status, 204);
   } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
   }
});
