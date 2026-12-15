import type { IncomingMessage, ServerResponse } from 'node:http';
import handleAdminApi from '../_lib/handler.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleAdminApi(req, res);
}
