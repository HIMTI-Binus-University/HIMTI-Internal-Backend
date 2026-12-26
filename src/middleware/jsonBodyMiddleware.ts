import express from 'express';
import type { RequestHandler } from 'express';

// These routes parse their own body with `largeJson`, after sign-in and
// permission checks. Every route listed here must mount `largeJson`.
const largeBodyRoutes: Record<string, RegExp> = {
   POST: /^\/api\/(himti-kit\/(attendees|resources|software)\/bulk-import|internal\/education\/responsi)\/?$/i,
   PATCH: /^\/api\/internal\/education\/responsi\/[^/]+\/?$/i,
};

const parseDefaultJson = express.json();

export const defaultJson: RequestHandler = (req, res, next) =>
   largeBodyRoutes[req.method]?.test(req.path)
      ? next()
      : parseDefaultJson(req, res, next);

export const largeJson = express.json({ limit: '2mb' });
