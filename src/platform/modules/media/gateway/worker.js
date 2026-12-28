// The media gateway: the only way into the bucket. A plain fetch handler, so it runs on Cloudflare Workers (with the bucket
// bound as MEDIA) and shows what a gateway written for another host has to do. `pnpm media setup` deploys it, with REPO,
// VISIBILITY and BRANCH from media.config.json, and VERSION, which says which gateway this is.
//
//   GET|HEAD /files/<sha256>   the file stored under that hash
//   PUT      /files/<sha256>   store a file; the bucket refuses bytes that don't match the hash
//   DELETE   /files/<sha256>   delete a stored file (cleanup and purge)
//   GET      /files?cursor=    what's stored, a page at a time: { files: [{ sha256, size, uploaded }], cursor }
//   GET|HEAD /pictures/<name>  a card's picture, which the studio can always take again (node/pictures.ts)
//   PUT      /pictures/<name>  keep one, or replace it
//   DELETE   /pictures/<name>  delete one (cleanup)
//   GET      /pictures?cursor= what's kept, a page at a time: { pictures: [{ name, size, uploaded }], cursor }
//   GET      /access           what the caller may do: { read, write, pictures, remove, public, version }
//
// Files are kept for as long as something in the repository names them, and pictures while a card wants them
// (node/cleanup.ts).
//
// Access follows the repository (REPO, such as owner/name), so nobody holds bucket keys:
// - A GitHub token (from gh, git's credential helper, or GITHUB_TOKEN) is asked of GitHub. Writing needs push access.
//   Reading needs read access on a private repository, and push access on a public one, where everyone can read.
// - A GitHub Actions OIDC token whose `repository` is REPO may read, so the studio's own CI can build with its media.
//   A fork's pull request gets no such token. One from a workflow run of the default branch (BRANCH) may also keep
//   pictures, never files, so the ones a deploy takes reach everyone.
// With VISIBILITY "public", anyone may read; writing still needs push access.
// Deleting and listing are for keeping the bucket clean (`pnpm media prune` and `purge`), so they're narrower: an Admin
// of the repository, or the studio's cleanup workflow (CLEANUP_WORKFLOW) running from its default branch (BRANCH).

const HASH = /^\/files\/([0-9a-f]{64})$/;
const ACCESS_TTL = 300; // seconds an answer from GitHub is reused
const OIDC_ISSUER = 'https://token.actions.githubusercontent.com';
const CLEANUP_WORKFLOW = '.github/workflows/media-cleanup.yml';
const PREFIX = 'sha256/';
const PICTURES = 'pictures/';
// A picture's name: the key of what it was drawn from, which of its versions it is, and an image type.
const PICTURE = /^\/pictures\/([0-9a-f]{64}-[a-z0-9-]+\.(?:webp|png|jpg))$/;
const PICTURE_LIMIT = 4 * 1024 * 1024;
const TYPES = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };
// What runs a workflow as merged, and nothing a stranger's pull request or comment can start.
const TRUSTED_EVENTS = ['push', 'schedule', 'workflow_dispatch'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const caller = await access(request, env, url.origin);

    if (url.pathname === '/access' && request.method === 'GET')
      return Response.json({ ...caller, version: env.VERSION ?? '' });

    if (url.pathname === '/files' && request.method === 'GET') {
      if (!caller.remove) return denied(caller);
      const page = await env.MEDIA.list({
        prefix: PREFIX,
        cursor: url.searchParams.get('cursor') || undefined,
        limit: 1000,
      });
      return Response.json({
        files: page.objects.map(o => ({
          sha256: o.key.slice(PREFIX.length),
          size: o.size,
          uploaded: new Date(o.uploaded).toISOString(),
        })),
        cursor: page.truncated ? page.cursor : null,
      });
    }

    if (url.pathname === '/pictures' && request.method === 'GET') {
      if (!caller.remove) return denied(caller);
      const page = await env.MEDIA.list({
        prefix: PICTURES,
        cursor: url.searchParams.get('cursor') || undefined,
        limit: 1000,
      });
      return Response.json({
        pictures: page.objects.map(o => ({
          name: o.key.slice(PICTURES.length),
          size: o.size,
          uploaded: new Date(o.uploaded).toISOString(),
        })),
        cursor: page.truncated ? page.cursor : null,
      });
    }

    const picture = url.pathname.match(PICTURE);
    if (picture) return onePicture(request, env, caller, picture[1]);

    const match = url.pathname.match(HASH);
    if (!match) return text(404, 'Not found.');
    const key = `${PREFIX}${match[1]}`;

    if (request.method === 'GET' || request.method === 'HEAD') {
      if (!caller.read) return denied(caller);
      const object = request.method === 'HEAD' ? await env.MEDIA.head(key) : await env.MEDIA.get(key);
      if (!object) return text(404, 'Not in the bucket.');
      const headers = new Headers({ 'content-type': 'application/octet-stream' });
      headers.set('etag', object.httpEtag);
      headers.set('content-length', String(object.size));
      // A hash names one exact file forever.
      headers.set(
        'cache-control',
        caller.public ? 'public, max-age=31536000, immutable' : 'private, max-age=31536000, immutable',
      );
      return new Response(request.method === 'HEAD' ? null : object.body, { headers });
    }

    if (request.method === 'PUT') {
      if (!caller.write) return denied(caller);
      if (await env.MEDIA.head(key)) return text(200, 'Already stored.');
      if (!request.headers.get('content-length')) return text(411, 'Send a Content-Length.');
      try {
        await env.MEDIA.put(key, request.body, { sha256: match[1] });
      } catch (e) {
        return text(400, `The bucket refused the file: ${e.message}`);
      }
      return text(201, 'Stored.');
    }

    if (request.method === 'DELETE') {
      if (!caller.remove) return denied(caller);
      await env.MEDIA.delete(key);
      return new Response(null, { status: 204 });
    }

    return text(405, 'Use GET, HEAD, PUT or DELETE.');
  },
};

// A picture's name says what it was drawn from, not what its bytes are, so whoever may keep one may replace it (the same
// page, taken again).
async function onePicture(request, env, caller, name) {
  const key = `${PICTURES}${name}`;
  const contentType = TYPES[name.split('.').pop()];
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (!caller.read) return denied(caller);
    const object = request.method === 'HEAD' ? await env.MEDIA.head(key) : await env.MEDIA.get(key);
    if (!object) return text(404, 'No such picture.');
    const headers = new Headers({ 'content-type': contentType });
    headers.set('etag', object.httpEtag);
    headers.set('content-length', String(object.size));
    headers.set('cache-control', caller.public ? 'public, max-age=86400' : 'private, max-age=86400');
    return new Response(request.method === 'HEAD' ? null : object.body, { headers });
  }
  if (request.method === 'PUT') {
    if (!caller.pictures) return denied(caller);
    const size = Number(request.headers.get('content-length'));
    if (!size) return text(411, 'Send a Content-Length.');
    if (size > PICTURE_LIMIT) return text(413, 'A picture is at most 4 MB.');
    await env.MEDIA.put(key, request.body, { httpMetadata: { contentType } });
    return text(201, 'Kept.');
  }
  if (request.method === 'DELETE') {
    if (!caller.remove) return denied(caller);
    await env.MEDIA.delete(key);
    return new Response(null, { status: 204 });
  }
  return text(405, 'Use GET, HEAD, PUT or DELETE.');
}

async function access(request, env, audience) {
  const isPublic = env.VISIBILITY === 'public';
  const none = { read: isPublic, write: false, pictures: false, remove: false, public: isPublic };
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return none;
  try {
    if (token.split('.').length === 3) {
      const claims = await actionsToken(token, env.REPO, audience);
      if (!claims) return none;
      const branch = env.BRANCH || 'main';
      return {
        ...none,
        read: true,
        pictures: onDefaultBranch(claims, env.REPO, branch) && TRUSTED_EVENTS.includes(claims.event_name),
        remove: onDefaultBranch(claims, env.REPO, branch, CLEANUP_WORKFLOW),
      };
    }
    const repo = await githubRepo(token, env.REPO);
    if (!repo) return none;
    const { pull, push, admin } = repo.permissions || {};
    const read = isPublic || (repo.private ? !!pull : !!push);
    return { read, write: !!push, pictures: !!push, remove: !!admin, public: isPublic };
  } catch {
    return none;
  }
}

// GitHub's view of the repository for this token, reused briefly by the token's hash (never the token itself).
async function githubRepo(token, repo) {
  const digest = await sha256(token);
  const cacheKey = new Request(`https://media-gateway.internal/repo/${digest}`);
  const cached = await caches.default.match(cacheKey);
  if (cached) return cached.json();
  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'studio-media-gateway',
    },
  });
  const body = res.ok ? await res.json() : null;
  const answer = body && { private: body.private, permissions: body.permissions };
  // Keep only GitHub's settled answers; a rate limit or an outage is asked again next time.
  if (!res.ok && res.status !== 401 && res.status !== 404) return answer;
  await caches.default.put(cacheKey, Response.json(answer, { headers: { 'cache-control': `max-age=${ACCESS_TTL}` } }));
  return answer;
}

// The claims of a GitHub Actions OIDC token signed by GitHub, for this gateway, from a workflow in this repository, or
// null.
async function actionsToken(token, repo, audience) {
  const [head, body, signature] = token.split('.');
  const header = JSON.parse(decode(head));
  const claims = JSON.parse(decode(body));
  if (header.alg !== 'RS256' || claims.iss !== OIDC_ISSUER) return null;
  if (claims.repository !== repo || claims.exp * 1000 < Date.now()) return null;
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(audience)) return null;
  const jwks = await (await fetch(`${OIDC_ISSUER}/.well-known/jwks`, { cf: { cacheTtl: 3600 } })).json();
  const jwk = jwks.keys.find(k => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, [
    'verify',
  ]);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    bytes(decode(signature, true)),
    new TextEncoder().encode(`${head}.${body}`),
  );
  return valid ? claims : null;
}

// Whether a token is a workflow's, or the given one's, run from the default branch (BRANCH, `main` unless set): a branch
// can't rewrite the workflow to do what it likes, since only what's merged runs as the default branch's.
function onDefaultBranch(claims, repo, branch, workflow) {
  const ref = `refs/heads/${branch}`;
  const [from, at] = String(claims.workflow_ref).split('@');
  return claims.ref === ref && at === ref && (workflow ? from === `${repo}/${workflow}` : from.startsWith(`${repo}/`));
}

function decode(part, raw = false) {
  const binary = atob(
    part
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(part.length / 4) * 4, '='),
  );
  return raw ? binary : new TextDecoder().decode(bytes(binary));
}

function bytes(binary) {
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function denied(caller) {
  return text(caller.read || caller.write ? 403 : 401, 'No access: this media follows access to the repository.');
}

function text(status, message) {
  return new Response(`${message}\n`, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
