import { z } from 'zod';
import { isHttpUrl } from './httpUrl.js';

/** The one rule for link fields: a full http:// or https:// address. */
export const httpUrlSchema = z
   .string()
   .url({ message: 'Invalid URL format' })
   .refine(isHttpUrl, 'Only HTTP and HTTPS URLs are allowed');
