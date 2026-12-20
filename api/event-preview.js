// Link preview for an event invitation (Vercel function).
// Messenger, Facebook, Viber and other apps do not run JavaScript, so they only see the plain index.html.
// vercel.json sends /event/:id here: this adds the event's name, date, venue and picture as Open Graph
// tags to index.html. Guests' browsers then load the app from that page as usual.
import { brandById } from '../src/lib/brands.js';

const API_BASE = (process.env.VITE_API_URL || 'https://backend-rsvp-event-management.vercel.app').replace(/\/$/, '');
const TIMEZONE = 'Asia/Manila';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function whenText(ev) {
  if (!ev.startsAt) return '';
  return new Date(ev.startsAt).toLocaleString('en-US', {
    timeZone: TIMEZONE, weekday: 'short', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

// Absolute address of a picture: uploads kept on the backend, files in the public folder, or a full link
function absolute(u, origin) {
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('/uploads/')) return API_BASE + u;
  return origin + (u.startsWith('/') ? u : `/${u}`);
}

function previewTags(ev, origin, url) {
  const brand = brandById(ev.brandId);
  const title = ev.title || 'Event RSVP';
  const description = clip([whenText(ev), ev.location].filter(Boolean).join(' · ') || `Hosted by ${ev.hostName || brand.name}`, 200);
  // The cover picture, or the company logo when the event has none
  const image = absolute(ev.bannerUrl, origin) || absolute(brand.logo, origin);
  const tags = [
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', brand.name],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:url', url],
    ['property', 'og:image', image],
    ['property', 'og:image:alt', title],
    ['name', 'twitter:card', ev.bannerUrl ? 'summary_large_image' : 'summary'],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    ['name', 'twitter:image', image],
    ['name', 'description', description],
  ];
  return {
    title: `${title} | ${brand.name}`,
    icon: brand.logo,
    meta: tags.map(([attr, key, value]) => `<meta ${attr}="${key}" content="${esc(value)}">`).join('\n  '),
  };
}

export default async function handler(req, res) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const id = String(req.query.id || '');
  const url = `${origin}/event/${encodeURIComponent(id)}`;

  // The built page; static files are served before vercel.json rewrites, so this is not sent back here
  let html;
  try {
    html = await (await fetch(`${origin}/index.html`)).text();
  } catch (e) {
    console.error('Link preview could not load index.html:', e.message);
    res.setHeader('Location', '/');
    return res.status(302).end();
  }

  try {
    const r = await fetch(`${API_BASE}/api/events/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(4000) });
    if (r.ok) {
      const p = previewTags(await r.json(), origin, url);
      html = html
        .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`)
        .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="${esc(p.icon)}">`)
        .replace('</head>', `  ${p.meta}\n</head>`);
    }
  } catch (e) {
    // Without the event details the page still opens normally, only without a rich preview
    console.error(`Link preview for event ${id} failed:`, e.message);
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // Short cache, so a changed event name or picture shows in new previews within minutes
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(html);
}
