const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com';
const GITHUB_AVATAR_BASE = 'https://avatars.githubusercontent.com';

function parsePath(url) {
  const { pathname } = new URL(url);
  // /gha/{username} -> github avatar
  const ghaMatch = pathname.match(/^\/gha\/([^/]+)$/);
  if (ghaMatch) {
    return { type: 'avatar', username: ghaMatch[1] };
  }
  // /gh/{user}/{repo}(@{vision})/{file...}
  const ghMatch = pathname.match(/^\/gh\/([^/]+)\/([^/@]+)(@[^/]+)?\/(.+)$/);
  if (ghMatch) {
    const user = ghMatch[1];
    let repo = ghMatch[2];
    const visionPart = ghMatch[3]; // e.g. @main or undefined
    const file = ghMatch[4];
    let branch = 'main';
    if (visionPart) {
      branch = visionPart.substring(1); // remove '@'
    }
    return { type: 'raw', user, repo, branch, file };
  }
  return null;
}

async function handleRequest(request) {
  const parsed = parsePath(request.url);

  if (!parsed) {
    return new Response(
      JSON.stringify({
        routes: {
          '/gha/{username}': 'GitHub user avatar',
          '/gh/{user}/{repo}(@{vision})/{file}': 'GitHub raw file (default branch: main)',
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  let targetUrl;
  if (parsed.type === 'avatar') {
    targetUrl = `${GITHUB_AVATAR_BASE}/${parsed.username}`;
  } else {
    targetUrl = `${GITHUB_RAW_BASE}/${parsed.user}/${parsed.repo}/${parsed.branch}/${parsed.file}`;
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'eo-img-proxy',
      },
      redirect: 'follow',
    });

    const headers = new Headers(upstream.headers);
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Cache-Control', 'public, max-age=3600');

    // Force content-type for avatars if needed
    if (parsed.type === 'avatar' && !headers.get('Content-Type')?.includes('image')) {
      headers.set('Content-Type', 'image/png');
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

addEventListener('fetch', (event) => {
  event.respondWith(handleRequest(event.request));
});
