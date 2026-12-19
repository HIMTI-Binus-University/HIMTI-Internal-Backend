import { Request, Response, NextFunction } from 'express';
import { auth } from '@/utils/auth.js';
import { fromNodeHeaders } from 'better-auth/node';

export const requireAuth = async (
   req: Request,
   res: Response,
   next: NextFunction,
) => {
   const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      query: { disableCookieCache: true },
   });

   if (!session) {
      return res.status(401).json({
         status: 'fail',
         code: 'AUTHENTICATION_REQUIRED',
         message: 'Unauthorized',
         msg: 'Unauthorized',
      });
   }

   if (session.user.status !== 'ACTIVE') {
      return res.status(403).json({
         status: 'fail',
         code: 'ACCOUNT_INACTIVE',
         message: 'Account is not active',
         msg: 'Account is not active',
      });
   }

   res.locals.user = session.user;
   res.locals.session = session.session;

   next();
};

declare global {
   // eslint-disable-next-line @typescript-eslint/no-namespace
   namespace Express {
      interface Locals {
         user: typeof auth.$Infer.Session.user;
         session: typeof auth.$Infer.Session.session;
         permissions?: Set<string>;
      }
   }
}
