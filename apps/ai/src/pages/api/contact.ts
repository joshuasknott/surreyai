import type { APIRoute } from 'astro';
import { handleContactRequest } from '@surreysocieties/admin/contact';
export const prerender = false;
export const POST: APIRoute = ({ request, clientAddress }) => handleContactRequest(request, 'ai', {
  apiKey: process.env.RESEND_API_KEY,
  fromEmail: process.env.CONTACT_FROM_EMAIL,
}, clientAddress);
