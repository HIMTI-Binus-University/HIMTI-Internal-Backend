import '@/docs/zodOpenApi.js';
import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { CreateVideoSchema, SingleVideoResponseSchema, UpdateVideoSchema, VideoListQuerySchema, VideoListResponseSchema } from './videoSchema.js';

export function registerEducationVideoDocs(registry: OpenAPIRegistry) {
   const single = registry.register('EducationVideoSingleResponse', SingleVideoResponseSchema);
   const list = registry.register('EducationVideoListResponse', VideoListResponseSchema);
   const create = registry.register('EducationVideoCreate', CreateVideoSchema);
   const update = registry.register('EducationVideoUpdate', UpdateVideoSchema);
   const security = [{ sessionCookie: [] }];
   const tags = ['Internal Education'];
   const denied = { description: 'Authentication and manage_education permission required' };

   registry.registerPath({
      method: 'get', path: '/api/internal/education/videos', operationId: 'listEducationVideos', tags, security,
      request: { query: VideoListQuerySchema },
      responses: { 200: { description: 'Paginated videos', content: { 'application/json': { schema: list } } }, 403: denied },
   });
   registry.registerPath({
      description: 'Supply either sessionId or courseId. Session recordings inherit the session course.',
      method: 'post', path: '/api/internal/education/videos', operationId: 'createEducationVideo', tags, security,
      request: { body: { required: true, content: { 'application/json': { schema: create } } } },
      responses: { 201: { description: 'Created draft video', content: { 'application/json': { schema: single } } }, 400: { description: 'Invalid video' }, 403: denied, 404: { description: 'Session or course not found' }, 409: { description: 'Session or course no longer available' } },
   });
   for (const [method, operationId] of [['get', 'getEducationVideo'], ['patch', 'updateEducationVideo'], ['delete', 'deleteEducationVideo']] as const) {
      registry.registerPath({
         ...(method === 'patch' ? { description: 'Supply one non-null sessionId or courseId to replace the source. Omit both to preserve it.' } : {}),
         method, path: '/api/internal/education/videos/{videoId}', operationId, tags, security,
         request: {
            params: z.object({ videoId: z.string().min(1) }),
            ...(method === 'patch' ? { body: { required: true, content: { 'application/json': { schema: update } } } } : {}),
         },
         responses: {
            ...(method === 'delete' ? { 204: { description: 'Video deleted' } } : { 200: { description: 'Video', content: { 'application/json': { schema: single } } } }),
            400: { description: 'Invalid video' },
            403: denied,
            404: { description: method === 'patch' ? 'Video, course or session not found' : 'Video not found' },
            ...(method === 'patch' ? { 409: { description: 'Session or course no longer available' } } : {}),
         },
      });
   }
}
