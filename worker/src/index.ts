import type { WorkerEnv } from './types';
export { PulsePOWorkspaceDO } from './workspace_do';

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed =
    origin &&
    (origin.endsWith('.pages.dev') ||
      origin.endsWith('.workers.dev') ||
      origin.startsWith('http://localhost:') ||
      origin.startsWith('http://127.0.0.1:'))
      ? origin
      : '*';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const origin = request.headers.get('Origin');
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response(
        JSON.stringify({
          service: 'edc-thiga-api',
          app: 'PulsePO (Kairo PM)',
          runtime: 'Cloudflare Workers + Durable Objects SQLite',
          endpoints: ['/api/health', '/api/workspace', '/api/benchmarks', '/api/mcp'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) } },
      );
    }

    const stub = env.WORKSPACE_DO.get(env.WORKSPACE_DO.idFromName('kairo-pm-demo'));
    const doResp = await stub.fetch(request);
    const headers = new Headers(doResp.headers);
    for (const [k, v] of Object.entries(corsHeaders(origin))) {
      headers.set(k, v);
    }
    return new Response(doResp.body, {
      status: doResp.status,
      statusText: doResp.statusText,
      headers,
    });
  },
};
