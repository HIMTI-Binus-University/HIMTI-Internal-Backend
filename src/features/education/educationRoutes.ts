import type { Server } from 'node:http';
import { Hocuspocus } from '@hocuspocus/server';
import { fromNodeHeaders } from 'better-auth/node';
import { WebSocketServer } from 'ws';
import { trustedOrigins } from '@/config/origins.js';
import { auth } from '@/utils/auth.js';
import { educationService } from './educationService.js';
import express from 'express';
import type { RequestHandler, Router } from 'express';
import { requireAuth } from '@/middleware/authMiddleware.js';
import { largeJson } from '@/middleware/jsonBodyMiddleware.js';
import {
   requireAnyPermission,
   requirePermission,
} from '@/middleware/permissionMiddleware.js';
import {
   createVideo,
   deleteVideo,
   getVideo,
   listVideos,
   updateVideo,
} from './videoController.js';
import {
   approveResponsi,
   assignResponsiEditors,
   createCourseGroup,
   createResponsi,
   deleteResponsi,
   getAnnouncement,
   putAnnouncement,
   getCourseGroup,
   getResponsi,
   grantEducationRole,
   listCourseGroups,
   listEducationRoleAssignments,
   listResponsiEditorCandidates,
   listResponsiVersions,
   listResponsies,
   restoreResponsiVersion,
   revokeEducationRole,
   updateCourseGroup,
   updateResponsi,
} from './educationController.js';
import { summaryPermissions } from './educationTypes.js';
import { AppError } from '@/utils/appError.js';

const router: Router = express.Router();

// All internal education endpoints require authentication
router.use('/internal/education', requireAuth);

const requireManageEducation = requirePermission(summaryPermissions.manage);
const requireResponsiAccess = requireAnyPermission(summaryPermissions.any);
const requireEducationRoleManager = requireAnyPermission(
   summaryPermissions.roleManagers,
);

// Same cap as live editing, so a saved summary can always be edited there.
const limitSummarySize: RequestHandler = (req, _res, next) => {
   const content: unknown = req.body?.content;
   if (
      typeof content === 'string' &&
      Buffer.byteLength(content) > 256 * 1024
   ) {
      throw new AppError('Summary exceeds the 256 KB size limit', 400);
   }
   next();
};

router
   .route('/internal/education/announcement')
   .all(requireManageEducation)
   .get(getAnnouncement)
   .put(putAnnouncement);

// Videos (manage_education only)
router
   .route('/internal/education/videos')
   .get(requireManageEducation, listVideos)
   .post(requireManageEducation, createVideo);

router
   .route('/internal/education/videos/:videoId')
   .get(requireManageEducation, getVideo)
   .patch(requireManageEducation, updateVideo)
   .delete(requireManageEducation, deleteVideo);

// Course Groups (read allowed for Responsi Editor/Publisher, write for manage_education)
router
   .route('/internal/education/course-groups')
   .get(requireResponsiAccess, listCourseGroups)
   .post(requireManageEducation, createCourseGroup);

router
   .route('/internal/education/course-groups/:courseId')
   .get(requireResponsiAccess, getCourseGroup)
   .patch(requireManageEducation, updateCourseGroup);

// Responsi (stackable Responsi Editor / Responsi Publisher / manage_education)
router.get(
   '/internal/education/responsi/editor-candidates',
   requireResponsiAccess,
   listResponsiEditorCandidates,
);
router
   .route('/internal/education/responsi')
   .get(requireResponsiAccess, listResponsies)
   .post(requireResponsiAccess, largeJson, limitSummarySize, createResponsi);

router
   .route('/internal/education/responsi/:responsiId')
   .get(requireResponsiAccess, getResponsi)
   .patch(requireResponsiAccess, largeJson, limitSummarySize, updateResponsi)
   .delete(requireResponsiAccess, deleteResponsi);

router
   .route('/internal/education/responsi/:responsiId/versions')
   .get(requireResponsiAccess, listResponsiVersions);

router.post(
   '/internal/education/responsi/:responsiId/versions/:versionId/restore',
   requireResponsiAccess,
   restoreResponsiVersion,
);

router.post(
   '/internal/education/responsi/:responsiId/approve',
   requireResponsiAccess,
   approveResponsi,
);
router.put(
   '/internal/education/responsi/:responsiId/editors',
   requireResponsiAccess,
   assignResponsiEditors,
);

// Education Role Assignments (manage_education / manage_users / manage_roles)
router
   .route('/internal/education/roles')
   .get(requireEducationRoleManager, listEducationRoleAssignments);

router
   .route('/internal/education/roles/:userId/grant')
   .post(requireEducationRoleManager, grantEducationRole);

router
   .route('/internal/education/roles/:userId/revoke')
   .delete(requireEducationRoleManager, revokeEducationRole);

export default router;

export function attachEducationCollaboration(server: Server) {
   const getActor = async (headers: Headers) => {
      const session = await auth.api.getSession({
         headers,
         query: { disableCookieCache: true },
      });
      if (!session || session.user.status !== 'ACTIVE') {
         throw new Error('Sign in to edit this summary');
      }
      return {
         actor: await educationService.summaryActor(session.user.id),
         name: session.user.name,
      };
   };
   const collaboration = new Hocuspocus<Awaited<ReturnType<typeof getActor>>>({
      debounce: 300,
      maxDebounce: 1000,
      async onAuthenticate({ requestHeaders, documentName }) {
         const user = await getActor(requestHeaders);
         await educationService.authorizeCollaboration(
            documentName,
            user.actor,
         );
         return user;
      },
      async beforeHandleMessage({ requestHeaders, documentName }) {
         const user = await getActor(requestHeaders);
         await educationService.authorizeCollaboration(
            documentName,
            user.actor,
         );
      },
      async beforeHandleAwareness({ states, context }) {
         if (!context) return;
         for (const state of states.values()) {
            if (state.user)
               state.user = { name: context.name, color: '#2563eb' };
         }
      },
      async onLoadDocument({ document, documentName, context }) {
         await educationService.loadCollaboration(
            documentName,
            context.actor,
            document,
         );
      },
      async onStoreDocument({ document, documentName }) {
         await educationService.storeCollaboration(documentName, document);
      },
   });
   educationService.useCollaborationDocuments(collaboration.documents);
   const sockets = new WebSocketServer({
      noServer: true,
      maxPayload: 1024 * 1024,
   });
   const heartbeat = setInterval(() => {
      for (const socket of sockets.clients) socket.ping();
   }, 25_000).unref();
   server.once('close', () => {
      clearInterval(heartbeat);
      educationService.useCollaborationDocuments(new Map());
   });
   server.on('upgrade', (req, socket, head) => {
      if (
         req.url !== '/api/internal/education/collaboration' ||
         !trustedOrigins.includes(req.headers.origin ?? '')
      ) {
         socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
         return;
      }
      sockets.handleUpgrade(req, socket, head, (websocket) => {
         const request = new Request(
            'http://localhost/api/internal/education/collaboration',
            {
               headers: fromNodeHeaders(req.headers),
            },
         );
         const connection = collaboration.handleConnection(websocket, request);
         websocket.on('message', (message) => {
            const data = Array.isArray(message)
               ? Buffer.concat(message)
               : new Uint8Array(message);
            connection.handleMessage(data);
         });
         websocket.on('pong', () => connection.touch());
         websocket.on('close', (code, reason) =>
            connection.handleClose({ code, reason: reason.toString() }),
         );
         websocket.on('error', () => websocket.terminate());
      });
   });
}
