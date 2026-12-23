export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      if (!env.API_ORIGIN) {
        return new Response('API_ORIGIN is not configured.', { status: 503 });
      }

      const target = new URL(request.url);
      const apiOrigin = new URL(env.API_ORIGIN);
      target.protocol = apiOrigin.protocol;
      target.host = apiOrigin.host;
      return fetch(new Request(target, request));
    }

    return env.ASSETS.fetch(request);
  }
};
