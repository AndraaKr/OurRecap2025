import {
  ADMIN_NO_STORE_HEADERS,
  buildAdminSetCookie,
  isAdminConfigured,
  notFoundResponse,
  safeEqualStr,
  verifyAdminCookie,
  verifyAdminKey,
} from './_utils.js';

function renderShellHtml() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <title>Panel Overview</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="">
  <link rel="stylesheet" href="/p.css">
</head>
<body>
  <div id="app"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
  <script src="/p.js" defer></script>
</body>
</html>`;
}

export async function GET(req) {
  try {
    if (!isAdminConfigured()) {
      return notFoundResponse();
    }

    const url = new URL(req.url, 'https://localhost');
    const rawPath = url.pathname.replace(/^\/+|\/+$/g, '');
    const slug = url.searchParams.get('slug') || (!rawPath.startsWith('api/') ? rawPath : '');

    if (!slug || !safeEqualStr(slug, process.env.ADMIN_PATH)) {
      return notFoundResponse();
    }

    if (url.searchParams.has('key')) {
      const candidateKey = url.searchParams.get('key') || '';
      if (!verifyAdminKey(candidateKey)) {
        return notFoundResponse();
      }
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/${encodeURIComponent(process.env.ADMIN_PATH)}`,
          'Set-Cookie': buildAdminSetCookie(),
          ...ADMIN_NO_STORE_HEADERS,
        },
      });
    }

    if (!verifyAdminCookie(req)) {
      return notFoundResponse();
    }

    return new Response(renderShellHtml(), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        ...ADMIN_NO_STORE_HEADERS,
      },
    });
  } catch {
    return notFoundResponse();
  }
}
