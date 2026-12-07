import { env } from 'cloudflare:workers';
import { handleApi } from '../../../core/api.mjs';
export const dynamic = 'force-dynamic';
async function handler(request: Request) {
  let name = request.headers.get('oai-authenticated-user-full-name') || '';
  if (request.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
    try { name = decodeURIComponent(name); } catch { name = ''; }
  }
  return handleApi(request, {db: env.DB, identity: {
    id: request.headers.get('oai-authenticated-user-id'),
    name: name || request.headers.get('oai-authenticated-user-email')?.split('@')[0] || 'You',
  }, env});
}
export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };
