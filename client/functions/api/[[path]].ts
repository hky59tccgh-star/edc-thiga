interface PagesContext {
  request: Request;
  env: {
    API_ORIGIN?: string;
  };
}

const DEFAULT_API_ORIGIN = 'https://edc-thiga-api.malembetirick.workers.dev';

export async function onRequest(context: PagesContext): Promise<Response> {
  const incomingUrl = new URL(context.request.url);
  const upstreamBase = (context.env.API_ORIGIN || DEFAULT_API_ORIGIN).replace(/\/$/, '');
  const targetUrl = `${upstreamBase}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(context.request.headers);
  headers.delete('host');

  const init: RequestInit = {
    method: context.request.method,
    headers,
    redirect: 'manual',
  };

  if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
    init.body = context.request.body;
  }

  const upstream = await fetch(targetUrl, init);
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: upstream.headers,
  });
}
