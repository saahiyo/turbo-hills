/**
 * Turbo Hills — Cloudflare Worker
 * Serves the minimalist landing page, visual assets, and direct APK download.
 */

// Embedded fallback HTML in case deployed without static assets binding
const FALLBACK_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Turbo Hills — 2D Arcade Hill Climb Racing Game</title>
  <meta name="description" content="A physics-driven 2D side-scrolling hill climb racer. Procedural hills, authentic suspension, fuel budget management, and zero telemetry. Download the Android APK.">
  <style>
    :root {
      --bg: #0d0f12;
      --surface: #14171d;
      --border: #232732;
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --text-dim: #6b7280;
      --accent: #ff6200;
      --accent-hover: #ff7722;
      --container-max: 680px;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html {
      background-color: var(--bg);
      color: var(--text-main);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 16px;
      line-height: 1.6;
    }
    body {
      min-height: 100svh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 64px 20px 80px;
    }
    .page-wrap { width: 100%; max-width: var(--container-max); }
    .brand-row { display: flex; align-items: center; gap: 16px; margin-bottom: 32px; }
    .brand-name { font-size: 1.125rem; font-weight: 700; letter-spacing: -0.02em; }
    .brand-tag { font-size: 0.8125rem; color: var(--text-dim); text-transform: uppercase; font-weight: 500; }
    h1 { font-size: clamp(2rem, 1.4rem + 2.8vw, 3rem); font-weight: 700; line-height: 1.08; letter-spacing: -0.035em; margin-bottom: 16px; text-wrap: balance; }
    .hero-lead { font-size: 1.125rem; color: var(--text-muted); margin-bottom: 28px; text-wrap: pretty; }
    .actions { display: flex; flex-direction: column; gap: 12px; margin-bottom: 44px; }
    .btn-download {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 16px 20px; background-color: var(--accent); color: #ffffff;
      text-decoration: none; border-radius: 10px; font-weight: 700;
    }
    .btn-download:hover { background-color: var(--accent-hover); }
    .btn-meta { font-size: 0.8125rem; opacity: 0.9; font-weight: 500; }
    .section-block { border-top: 1px solid var(--border); padding-top: 36px; margin-bottom: 44px; }
    h2 { font-size: 1.375rem; font-weight: 700; letter-spacing: -0.025em; margin-bottom: 14px; }
    p { color: var(--text-muted); margin-bottom: 14px; }
    footer { border-top: 1px solid var(--border); margin-top: 56px; padding-top: 24px; font-size: 0.8125rem; color: var(--text-dim); }
  </style>
</head>
<body>
  <main class="page-wrap">
    <header class="brand-row">
      <div>
        <div class="brand-name">Turbo Hills</div>
        <div class="brand-tag">2D Arcade Physics Racer</div>
      </div>
    </header>
    <section>
      <h1>Hill climb racing with honest physics</h1>
      <p class="hero-lead">Drive procedural terrain, budget every drop of fuel, and tune your suspension before gravity takes over.</p>
      <div class="actions">
        <a href="/TurboHills.apk" class="btn-download" download="TurboHills.apk">
          <div>
            <div>Download TurboHills.apk</div>
            <div class="btn-meta">Version 1.2.0 • 16.3 MB • Android 7.0+ • Offline</div>
          </div>
          <span>&darr;</span>
        </a>
      </div>
    </section>
    <section class="section-block">
      <h2>Twenty-four seconds of pedal</h2>
      <p>A full tank provides roughly 24 seconds of continuous throttle. Fuel cans spawn along the hills, but each can restores slightly less fuel than you burned reaching it.</p>
    </section>
    <footer>Turbo Hills &copy; 2026 · Pure offline physics racer</footer>
  </main>
</body>
</html>`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Security & Cache headers
    const securityHeaders = {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    };

    // Route alias: /download -> direct APK download
    if (url.pathname === '/download' || url.pathname === '/apk') {
      return Response.redirect(`${url.origin}/TurboHills.apk`, 302);
    }

    // Try serving via Cloudflare Workers Static Assets if configured
    if (env.ASSETS) {
      try {
        const response = await env.ASSETS.fetch(request);
        if (response.status < 400) {
          // Clone and append headers
          const newHeaders = new Headers(response.headers);
          Object.entries(securityHeaders).forEach(([k, v]) => newHeaders.set(k, v));

          if (url.pathname.endsWith('.apk')) {
            newHeaders.set('Content-Type', 'application/vnd.android.package-archive');
            newHeaders.set('Content-Disposition', 'attachment; filename="TurboHills.apk"');
            newHeaders.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          } else if (url.pathname.endsWith('.html') || url.pathname === '/') {
            newHeaders.set('Cache-Control', 'public, max-age=3600, must-revalidate');
          }

          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: newHeaders,
          });
        }
      } catch (e) {
        // Fall back to embedded response
      }
    }

    // Direct HTML response fallback
    return new Response(FALLBACK_HTML, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
        ...securityHeaders,
      },
    });
  },
};
