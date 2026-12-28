import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import {
   KIT_SESSION_COOKIE,
   KIT_SESSION_TTL_SECONDS,
   createKitSessionToken,
   kitSessionLogout,
   kitSessionStatus,
   readCookie,
   requireKitAccess,
   setKitSessionCookie,
   verifyKitSessionToken,
} from './himtiKitSession.js';
import { EligibleAttendeeController } from './himtiKitController.js';
import type { EligibleAttendeeRepository } from './himtiKitRepository.js';
import { EligibleAttendeeService } from './himtiKitService.js';

process.env.BETTER_AUTH_SECRET ||= 'test-secret-for-himti-kit-session';
// Would take priority over the secret the tests sign with.
delete process.env.HIMTI_KIT_SESSION_SECRET;

const identity = { nim: '2501234567' };
const attendee = { id: 'attendee-1', nim: identity.nim, name: 'Test Attendee' };

const decodePayload = (token: string) =>
   JSON.parse(
      Buffer.from(token.split('.')[0]!, 'base64url').toString('utf8'),
   ) as Record<string, unknown>;

// Builds a cookie in the earlier format, whose payload also carried a name.
const createEarlierToken = (exp: number) => {
   const key = createHmac('sha256', process.env.BETTER_AUTH_SECRET!)
      .update('himti-kit-session:v1')
      .digest('hex');
   const encoded = Buffer.from(
      JSON.stringify({ nim: attendee.nim, name: attendee.name, exp }),
   ).toString('base64url');
   const signature = createHmac('sha256', key).update(encoded).digest('base64url');
   return `${encoded}.${signature}`;
};

describe('HIMTI Kit session token', () => {
   it('round-trips a signed token', () => {
      const token = createKitSessionToken(identity);
      assert.equal(verifyKitSessionToken(token)?.nim, identity.nim);
      assert.deepEqual(Object.keys(decodePayload(token)).sort(), ['exp', 'nim']);
   });

   it('accepts earlier tokens until they expire, without their name', () => {
      const exp = 1_800_000_000;
      const token = createEarlierToken(exp);
      assert.deepEqual(verifyKitSessionToken(token, new Date((exp - 1) * 1000)), {
         nim: attendee.nim,
         exp,
      });
      assert.equal(verifyKitSessionToken(token, new Date(exp * 1000)), null);
   });

   it('expires after exactly 7 days', () => {
      const issuedAt = new Date('2026-01-01T00:00:00Z');
      const token = createKitSessionToken(identity, issuedAt);
      const justBefore = new Date(issuedAt.getTime() + (KIT_SESSION_TTL_SECONDS - 1) * 1000);
      const atExpiry = new Date(issuedAt.getTime() + KIT_SESSION_TTL_SECONDS * 1000);
      assert.equal(KIT_SESSION_TTL_SECONDS, 604800);
      assert.ok(verifyKitSessionToken(token, justBefore));
      assert.equal(verifyKitSessionToken(token, atExpiry), null);
   });

   it('rejects tampered, malformed and re-signed tokens', () => {
      const token = createKitSessionToken(identity);
      const [encoded, signature] = token.split('.');
      const forged = Buffer.from(
         JSON.stringify({ nim: 'attacker', exp: 9999999999 }),
      ).toString('base64url');
      assert.equal(verifyKitSessionToken(`${forged}.${signature}`), null);
      assert.equal(verifyKitSessionToken(`${encoded}.${signature}x`), null);
      assert.equal(verifyKitSessionToken(`${encoded}.`), null);
      assert.equal(verifyKitSessionToken('garbage'), null);
      assert.equal(verifyKitSessionToken(`${token}.extra`), null);
      assert.equal(verifyKitSessionToken(undefined), null);
   });

   it('rejects tokens signed with a different secret', () => {
      const original = process.env.BETTER_AUTH_SECRET;
      const token = createKitSessionToken(identity);
      process.env.BETTER_AUTH_SECRET = 'a-different-secret';
      try {
         assert.equal(verifyKitSessionToken(token), null);
      } finally {
         process.env.BETTER_AUTH_SECRET = original;
      }
   });

   it('reads a named cookie from a Cookie header', () => {
      assert.equal(readCookie('a=1; b=two%20words; c=3', 'b'), 'two words');
      assert.equal(readCookie('a=1', 'missing'), undefined);
      assert.equal(readCookie(undefined, 'a'), undefined);
   });
});

describe('HIMTI Kit session HTTP behaviour', () => {
   let server: Server;
   let base: string;

   before(async () => {
      const app = express();
      app.get('/login', (_req, res) => {
         setKitSessionCookie(res, identity);
         res.json({ ok: true });
      });
      const repository = {
         findByNim: async (nim: string) => (nim === attendee.nim ? attendee : null),
      } as unknown as EligibleAttendeeRepository;
      const controller = new EligibleAttendeeController(
         new EligibleAttendeeService(repository),
      );
      app.get('/attendees/validate/:nim', controller.validateAttendee);
      app.get('/session', kitSessionStatus);
      app.post('/logout', kitSessionLogout);
      app.get('/protected', requireKitAccess, (_req, res) => {
         res.json({ success: true });
      });
      server = app.listen(0);
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
   });

   after(() => {
      server.close();
   });

   it('issues an httpOnly, SameSite=Lax, 7-day cookie', async () => {
      const response = await fetch(`${base}/login`);
      const cookie = response.headers.get('set-cookie') ?? '';
      assert.ok(cookie.startsWith(`${KIT_SESSION_COOKIE}=`));
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /SameSite=Lax/i);
      assert.match(cookie, /Path=\//i);
      assert.match(cookie, new RegExp(`Max-Age=${KIT_SESSION_TTL_SECONDS}`, 'i'));
   });

   it('returns 401 without a session cookie', async () => {
      for (const path of ['/protected', '/session']) {
         const response = await fetch(`${base}${path}`);
         assert.equal(response.status, 401);
         assert.equal((await response.json()).code, 'AUTHENTICATION_REQUIRED');
      }
   });

   it('validates a listed NIM with only eligible, and a cookie without a name', async () => {
      const response = await fetch(`${base}/attendees/validate/${attendee.nim}`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
         success: true,
         data: { eligible: true },
      });
      const token = readCookie(
         response.headers.get('set-cookie')?.split(';')[0],
         KIT_SESSION_COOKIE,
      );
      assert.ok(token);
      const payload = decodePayload(token);
      assert.deepEqual(Object.keys(payload).sort(), ['exp', 'nim']);
      assert.equal(payload.nim, attendee.nim);
   });

   it('validates an unlisted NIM as not eligible, without a cookie', async () => {
      const response = await fetch(`${base}/attendees/validate/0000000000`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
         success: true,
         data: { eligible: false },
      });
      assert.equal(response.headers.get('set-cookie'), null);
   });

   it('keeps earlier cookies working without returning their name', async () => {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const headers = { cookie: `${KIT_SESSION_COOKIE}=${createEarlierToken(exp)}` };

      const protectedResponse = await fetch(`${base}/protected`, { headers });
      assert.equal(protectedResponse.status, 200);

      const status = await fetch(`${base}/session`, { headers });
      assert.equal(status.status, 200);
      assert.deepEqual(await status.json(), {
         success: true,
         data: { nim: attendee.nim, expiresAt: exp * 1000 },
      });
   });

   it('lets a valid session through and reports the identity', async () => {
      const login = await fetch(`${base}/login`);
      const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];

      const protectedResponse = await fetch(`${base}/protected`, { headers: { cookie } });
      assert.equal(protectedResponse.status, 200);

      const status = await fetch(`${base}/session`, { headers: { cookie } });
      assert.equal(status.status, 200);
      const body = await status.json();
      assert.equal(body.data.nim, identity.nim);
      assert.deepEqual(Object.keys(body.data).sort(), ['expiresAt', 'nim']);
   });

   it('logout clears the cookie', async () => {
      const response = await fetch(`${base}/logout`, { method: 'POST' });
      assert.equal(response.status, 200);
      const cookie = response.headers.get('set-cookie') ?? '';
      assert.ok(cookie.startsWith(`${KIT_SESSION_COOKIE}=;`));
      assert.match(cookie, /Expires=Thu, 01 Jan 1970/i);
   });
});
