import cors, { type CorsOptions } from 'cors';
import type { Request } from 'express';
import { trustedOrigins } from './origins.js';

const defaultOptions: CorsOptions = {
   origin: trustedOrigins,
   allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
   credentials: true,
};

const educationOrigins = [
   'https://dev-education.himtibinus.or.id',
   'https://www.dev-education.himtibinus.or.id',
   'https://education.himtibinus.or.id',
   'https://www.education.himtibinus.or.id',
];

const educationOptions: CorsOptions = {
   origin: educationOrigins,
   methods: ['GET', 'HEAD'],
   allowedHeaders: [],
};

const publicEducationPath = /^\/api\/public\/(?:catalog|summaries\/[^/]+)\/?$/i;

export const apiCors = cors<Request>((req, callback) => {
   const isEducationRead =
      educationOrigins.includes(req.get('Origin') ?? '') &&
      (req.method === 'GET' ||
         req.method === 'HEAD' ||
         req.method === 'OPTIONS') &&
      publicEducationPath.test(req.path);

   callback(null, isEducationRead ? educationOptions : defaultOptions);
});
