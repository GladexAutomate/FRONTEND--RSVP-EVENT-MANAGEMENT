import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import Brand from '../components/Brand.jsx';
import { CopyField, useTitle } from '../components/ui.jsx';
import { api, apiUrl, guestPath, hashParams, loadMyRsvp, mediaSrc, saveMyRsvp, siteUrl } from '../lib/api.js';
import { NOTE_LABEL, NOTE_PLACEHOLDER, PHONE_HINT, PHONE_PATTERN, RSVP_BUTTON, RSVP_HEADING, STATUS_LABEL, additionalGuests } from '../lib/labels.js';
import { useEventBrand } from '../lib/brand.jsx';

// Guests can only confirm attendance; there is no Tentative or Not attending answer, and no withdrawing.
const EMPTY = { status: 'yes', name: '', email: '', phone: '', guests: '0', note: '' };
const ALREADY = 'You have already confirmed your attendance.'; // returning guest: no confetti
// Older responses saved before the change may still be Tentative or Not attending
const DONE_LABEL = {
  yes: 'Your attendance is confirmed. We look forward to seeing you.',
  maybe: 'Your response is recorded as tentative.',
  no: 'Your response is recorded as not attending.',
};

const fmtDay = iso => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const fmtTime = iso => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const fmtShort = iso => new Date(iso).toLocaleString(undefined, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const isLink = s => /^https?:\/\//i.test(s || '');
// Where the venue opens: the meeting link for an online event, the organizer's Google Maps link,
// or else a Google Maps search for the address
const venueHref = (location, mapUrl) => (isLink(location) ? location
  : mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`);
const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' };
const firstName = s => (s || '').trim().split(/\s+/)[0].slice(0, 40);

export default function EventPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const [ev, setEv] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [mine, setMine] = useState(null); // this browser's RSVP: { id, token }
  const [done, setDone] = useState(''); // success message; '' = show the form
  const [doneStatus, setDoneStatus] = useState('');
  // Set once the guest has checked in at the venue: their details are final and can no longer be changed
  const [checkedInAt, setCheckedInAt] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);
  useTitle(ev ? `${ev.title} | Invitation` : 'Event invitation');
  useEventBrand(ev?.brandId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let event;
      try {
        event = await api(`/api/events/${id}`);
      } catch (err) {
        if (!cancelled) setLoadError(err.message === 'Event not found' ? 'This invitation link is invalid, or the event has been removed.' : err.message);
        return;
      }
      if (cancelled) return;
      setEv(event);

      // Returning guest: private link (#r=…&t=…) or saved on this browser
      const h = hashParams(window.location.hash);
      const saved = h.get('r') && h.get('t') ? { id: h.get('r'), token: h.get('t') } : loadMyRsvp(id);
      if (!saved) return;
      try {
        const r = await api(`/api/events/${id}/rsvps/${saved.id}`, { headers: { 'X-Edit-Token': saved.token } });
        if (cancelled) return;
        saveMyRsvp(id, saved);
        setMine(saved);
        setForm({ status: 'yes', name: r.name, email: r.email, phone: r.phone || '', guests: String(r.guests), note: r.note || '' });
        setDoneStatus(r.status);
        setCheckedInAt(r.checkedIn ? (r.checkedInAt || 'yes') : '');
        setDone(ALREADY);
      } catch {
        saveMyRsvp(id, null);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const set = (field, value) => setForm(f => ({ ...f, [field]: value }));
  const refresh = async () => setEv(await api(`/api/events/${id}`));

  async function submit(e) {
    e.preventDefault();
    setAlert(null);
    const body = { ...form, status: 'yes', guests: Number(form.guests || 0) };
    setBusy(true);
    try {
      if (mine) {
        const r = await api(`/api/events/${id}/rsvps/${mine.id}`, { method: 'PUT', body, headers: { 'X-Edit-Token': mine.token } });
        setDoneStatus(r.status);
        setDone('Your details have been updated.');
      } else {
        const r = await api(`/api/events/${id}/rsvps`, { method: 'POST', body });
        const m = { id: r.id, token: r.editToken };
        saveMyRsvp(id, m);
        setMine(m);
        setDoneStatus(r.status);
        setDone('Thank you for confirming your attendance.');
      }
      await refresh();
    } catch (err) {
      setAlert({ kind: 'error', msg: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (loadError || !ev) {
    return (
      <div className="theme-guest grid min-h-screen place-items-center bg-bg px-6 text-ink">
        {loadError
          ? <div className="max-w-md text-center"><h1 className="text-2xl">Invitation unavailable</h1><p className="text-muted">{loadError}</p></div>
          : <LoadingInvite />}
      </div>
    );
  }

  const name = firstName(form.name && mine ? form.name : search.get('name'));
  const hasProgram = ev.program?.length > 0;
  const hasFaq = ev.faq?.length > 0;
  const dressGroups = outfitGroups(ev);
  const hasDressSamples = dressGroups.length > 0;
  const online = isLink(ev.location);
  const links = [
    ['details', 'Details'],
    ev.introVideoUrl && ['video', 'Video'],
    hasProgram && ['program', 'Program'],
    hasDressSamples && ['dress-code', 'Dress code'],
    (ev.location || ev.mapUrl) && ['venue', online ? 'Join' : 'Venue'],
    ['rsvp', 'RSVP'],
    hasFaq && ['faq', 'Questions'],
  ].filter(Boolean);

  return (
    <div className="theme-guest min-h-screen bg-bg text-ink">
      <Nav links={links} />
      <FlyingPlane />
      <main>
        <Hero ev={ev} name={name} responded={!!(done && mine)} />
        <Details ev={ev} online={online} />
        {ev.description && <About text={ev.description} host={ev.hostName} />}
        {ev.introVideoUrl && <IntroVideo src={mediaSrc(ev.introVideoUrl)} poster={mediaSrc(ev.bannerUrl)} host={ev.hostName} />}
        {hasProgram && <Program items={ev.program} />}
        {hasDressSamples && <DressCode text={ev.dressCode} groups={dressGroups} />}
        {(ev.location || ev.mapUrl) && <Venue location={ev.location} mapUrl={ev.mapUrl} online={online} />}

        <Wave />
        <section id="rsvp" className="bg-deep px-5 pt-10 pb-16 text-white sm:px-8 sm:pt-14 sm:pb-24">
          <div className="mx-auto max-w-5xl">
            <SectionHead title="Kindly respond" dark>
              {ev.closed
                ? 'Responses for this event are now closed.'
                : ev.deadline ? `Please let us know by ${fmtShort(ev.deadline)}.` : 'Please let us know if you can attend.'}
              {ev.spotsLeft != null && !ev.closed && (
                <> {ev.spotsLeft > 0 ? `${ev.spotsLeft} of ${ev.capacity} seats remain.` : 'All seats have been reserved.'}</>
              )}
            </SectionHead>

            {/* The response card is a boarding pass: a stub that fills in as the guest types, and the form */}
            {/* Pass beside the form on large screens; above it on phones and tablets */}
            <Reveal className="grid overflow-hidden rounded-3xl shadow-2xl shadow-black/40 lg:grid-cols-[17rem_1fr]">
              <PassStub ev={ev} form={form} done={done && mine ? doneStatus : ''} online={online} />
              <div className="relative border-t-2 border-dashed border-line bg-surface text-ink lg:border-t-0 lg:border-l-2">
                <span aria-hidden="true" className="absolute -top-4 -left-4 size-8 rounded-full bg-deep" />
                <span aria-hidden="true" className="absolute -top-4 -right-4 size-8 rounded-full bg-deep lg:top-auto lg:right-auto lg:-bottom-4 lg:-left-4" />
                {done && mine && (
                  <Success
                    message={done} status={doneStatus} form={form} editUrl={siteUrl(guestPath(id), `r=${mine.id}&t=${mine.token}`)}
                    checkedInAt={checkedInAt}
                    calendarUrl={apiUrl(`/api/events/${id}/ics`)}
                    onChange={ev.closed || checkedInAt ? null : () => { setDone(''); setAlert(null); }}
                  />
                )}
                {!done && !ev.closed && (
                  <RsvpForm ev={ev} form={form} set={set} alert={alert} busy={busy} editing={!!mine} onSubmit={submit} />
                )}
                {!done && ev.closed && (
                  <p className="m-0 p-6 text-muted sm:p-9">Please contact the organizer directly if you need to change your attendance.</p>
                )}
              </div>
            </Reveal>
          </div>
        </section>
        {hasFaq && <Wave flip />}

        {hasFaq && <Faq items={ev.faq} />}
      </main>
      {hasFaq && <Wave />}
      <Footer ev={ev} id={id} />
    </div>
  );
}

// Rises into place every time it scrolls into view, and fades back out once it has
// scrolled fully off screen, so the entrance plays again on the way back. `i` staggers siblings.
function Reveal({ as: Tag = 'div', i = 0, className = '', style, children, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return setShown(true);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && e.intersectionRatio >= 0.12) setShown(true);
      else if (!e.isIntersecting) setShown(false); // only once it is completely out of view
    }, { threshold: [0, 0.12] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${shown ? 'is-shown' : ''} ${className}`} style={{ '--i': i, ...style }} {...rest}>
      {children}
    </Tag>
  );
}

// Staggered entrance for the hero, played once on load.
const enter = n => ({ animationDelay: `${120 + n * 110}ms` });
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const PLANE = 'M-30 0 L20 -4 L35 0 L20 4 Z M-5 -3 L-20 -30 L-10 -30 L12 -3 Z M-5 3 L-20 30 L-10 30 L12 3 Z M-27 -2 L-36 -14 L-31 -14 L-20 -2 Z M-27 2 L-36 14 L-31 14 L-20 2 Z';

// While the invitation loads: the plane from the boarding pass, floating, with three bouncing dots
function LoadingInvite() {
  return (
    <div role="status" className="flex flex-col items-center gap-5">
      <svg viewBox="-40 -34 80 68" aria-hidden="true" className="size-14 animate-float fill-lagoon"><path d={PLANE} /></svg>
      <div aria-hidden="true" className="flex gap-1.5">
        {[0, 1, 2].map(i => <span key={i} className="size-2 animate-bob rounded-full bg-lagoon" style={{ animationDelay: `${i * 150}ms` }} />)}
      </div>
      <p className="m-0 text-muted">Loading your invitation…</p>
    </div>
  );
}

// One plane that crosses the screen now and then on a different curved route each time, over the
// whole page as the guest scrolls. It never blocks a click, and is left out for reduced motion.
function FlyingPlane() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !CSS.supports?.('offset-path', 'path("M0 0L1 1")')) return undefined;
    let timer;
    let anim;
    const rnd = (a, b) => a + Math.random() * (b - a);
    function fly() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const ltr = Math.random() < 0.5; // left to right, or the other way
      const [x0, x3] = ltr ? [-80, w + 80] : [w + 80, -80];
      const y0 = rnd(0.15, 0.85) * h;
      const y3 = rnd(0.15, 0.85) * h;
      const c1 = [x0 + (x3 - x0) * 0.33, rnd(0.05, 0.95) * h];
      const c2 = [x0 + (x3 - x0) * 0.66, rnd(0.05, 0.95) * h];
      el.style.offsetPath = `path("M${x0} ${y0} C${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${x3} ${y3}")`;
      anim = el.animate(
        [{ offsetDistance: '0%', opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.94 }, { offsetDistance: '100%', opacity: 0 }],
        { duration: Math.max(7000, w * 7), easing: 'ease-in-out', fill: 'both' },
      );
      anim.onfinish = () => { timer = setTimeout(fly, rnd(4000, 9000)); }; // rest, then a new route
    }
    timer = setTimeout(fly, 1800); // after the hero has come in
    return () => { clearTimeout(timer); anim?.cancel(); };
  }, []);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      <svg ref={ref} viewBox="-40 -34 80 68" className="absolute top-0 left-0 size-10 opacity-0 [offset-rotate:auto]">
        <path d={PLANE} className="fill-sun stroke-deep" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

// The section currently on screen, for the highlight in the top bar
function useActiveSection(ids) {
  const [active, setActive] = useState('');
  const key = ids.join(',');
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return undefined;
    const seen = new Map();
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => seen.set(e.target.id, e.isIntersecting));
      setActive(key.split(',').find(id => seen.get(id)) || '');
    }, { rootMargin: '-45% 0px -50% 0px' }); // a thin band across the middle of the screen
    key.split(',').forEach(id => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [key]);
  return active;
}

function Nav({ links }) {
  const active = useActiveSection(links.map(([to]) => to));
  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-deep/95 backdrop-blur">
      <nav aria-label="Invitation" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Brand size="size-12" light />
        <ul className="m-0 hidden list-none items-center gap-7 p-0 md:flex">
          {links.filter(([to]) => to !== 'rsvp').map(([to, label]) => (
            <li key={to}>
              <a
                href={`#${to}`} aria-current={active === to ? 'true' : undefined}
                className={`relative py-1 text-sm font-medium no-underline transition-colors hover:text-white ${active === to ? 'text-white' : 'text-white/75'}`}
              >
                {label}
                <span aria-hidden="true" className={`absolute inset-x-0 -bottom-0.5 h-0.5 origin-left rounded-full bg-sun transition-transform duration-500 ${active === to ? 'scale-x-100' : 'scale-x-0'}`} />
              </a>
            </li>
          ))}
        </ul>
        <a
          href="#rsvp"
          className={`rounded-full bg-sun px-4 py-2 text-sm font-bold text-cta-ink no-underline transition hover:-translate-y-0.5 hover:brightness-105 ${active === 'rsvp' ? 'ring-4 ring-sun/30' : ''}`}
        >
          RSVP
        </a>
      </nav>
      <div aria-hidden="true" className="scroll-progress absolute inset-x-0 -bottom-px h-0.5 bg-linear-to-r from-sun to-sky" />
    </header>
  );
}

// The event name rises in one word at a time
function TitleWords({ text, from }) {
  return text.split(/(\s+)/).map((w, i) => (/^\s+$/.test(w)
    ? w
    : <span key={i} className="inline-block animate-rise" style={{ animationDelay: `${from + i * 45}ms` }}>{w}</span>));
}

function Hero({ ev, name, responded }) {
  const start = new Date(ev.startsAt);
  return (
    <section className="relative overflow-hidden bg-deep text-white">
      {ev.videoUrl ? (
        <BackgroundVideo src={mediaSrc(ev.videoUrl)} poster={mediaSrc(ev.bannerUrl)} />
      ) : (
        /* Two soft lights drifting slowly behind the invitation */
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="absolute -top-48 -right-40 size-144 animate-drift rounded-full bg-lagoon/70 blur-3xl" />
          <span className="absolute -bottom-56 -left-32 size-112 animate-drift rounded-full bg-sun/15 blur-3xl [animation-delay:-8s]" />
        </div>
      )}
      <div className="relative mx-auto grid max-w-6xl gap-10 px-5 pt-12 pb-16 sm:px-8 md:grid-cols-[1.1fr_1fr] md:items-center md:gap-14 md:pt-20 md:pb-24">
        <div>
          <p className="animate-rise m-0 text-lg text-white/85" style={enter(0)}>{name ? `Dear ${name},` : 'Dear guest,'}</p>
          <p className="animate-rise mt-1 mb-4 text-white/70" style={enter(1)}>
            {ev.hostName ? `${ev.hostName} requests the pleasure of your company at` : 'You are cordially invited to'}
          </p>
          <h1 className="m-0 text-[clamp(2.25rem,7vw,4rem)] leading-[1.02] font-display font-bold tracking-tight text-balance wrap-break-word">
            <TitleWords text={ev.title} from={340} />
          </h1>
          <p className="animate-rise mt-5 mb-0 text-lg font-semibold text-sun" style={enter(3)}>{fmtDay(ev.startsAt)}</p>

          <div className="animate-rise mt-8 flex flex-wrap items-center gap-x-5 gap-y-3" style={enter(4)}>
            {!ev.closed && (
              <a href="#rsvp" className="rounded-full bg-sun px-7 py-3.5 font-bold text-cta-ink no-underline shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:shadow-xl hover:brightness-105">
                {responded ? 'View my response' : 'Respond to invitation'}
              </a>
            )}
            {ev.deadline && (
              <p className="m-0 text-sm text-white/75">
                {ev.closed ? 'Responses closed on' : 'Please respond by'}{' '}
                <strong className="font-semibold text-white">{fmtShort(ev.deadline)}</strong>
              </p>
            )}
          </div>

          <Countdown startsAt={ev.startsAt} endsAt={ev.endsAt} />
        </div>

        {ev.bannerUrl ? (
          <img
            src={mediaSrc(ev.bannerUrl)} alt=""
            className="aspect-4/3 w-full animate-rise rounded-3xl object-cover shadow-2xl shadow-black/30 ring-1 ring-white/10" style={enter(2)}
          />
        ) : (
          <DateCard start={start} />
        )}
      </div>
    </section>
  );
}

// The organizer's video fills the hero behind the text. A dark wash keeps the words readable,
// and a button lets guests pause it (it also stays paused for reduced-motion users).
function BackgroundVideo({ src, poster }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    v.play().catch(() => {}); // some browsers block autoplay; the button still works
  }, [src]);
  const toggle = () => { const v = ref.current; v.paused ? v.play() : v.pause(); };
  return (
    <>
      <video
        ref={ref} src={src} poster={poster || undefined} muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        className="absolute inset-0 size-full object-cover"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-linear-to-r from-deep via-deep/80 to-deep/30" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-deep to-transparent" />
      <button
        type="button" onClick={toggle} aria-label={playing ? 'Pause background video' : 'Play background video'}
        className="absolute right-4 bottom-12 z-10 grid size-10 cursor-pointer place-items-center rounded-full border-0 bg-white/15 text-white backdrop-blur transition hover:bg-white/25 sm:right-8"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-current">
          {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l10.5-6.5z" />}
        </svg>
      </button>
    </>
  );
}

// Shown in place of a banner photo: the date itself, set large.
function DateCard({ start }) {
  return (
    <div aria-hidden="true" className="hidden animate-rise md:block" style={enter(2)}>
      <div className="animate-float rounded-3xl bg-accent p-10 shadow-2xl shadow-black/30 ring-1 ring-white/10">
      <p className="m-0 text-xl font-semibold text-white/80">{start.toLocaleDateString(undefined, { month: 'long' })}</p>
      <p className="m-0 text-[10rem] leading-none font-display font-bold tracking-tighter text-sun tabular-nums">{start.getDate()}</p>
      <p className="m-0 text-xl font-semibold text-white/80">
        {start.toLocaleDateString(undefined, { weekday: 'long' })} · {start.getFullYear()}
      </p>
      </div>
    </div>
  );
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Countdown({ startsAt, endsAt }) {
  const now = useNow();
  const start = new Date(startsAt).getTime();
  const end = endsAt ? new Date(endsAt).getTime() : start + 3 * 3600e3;
  if (now >= end) return <p className="mt-10 mb-0 text-white/75">This event has concluded. Thank you to everyone who attended.</p>;
  if (now >= start) return <p className="mt-10 mb-0 font-semibold text-sun">The event is taking place now.</p>;

  const s = Math.floor((start - now) / 1000);
  const units = [
    [Math.floor(s / 86400), 'Days'],
    [Math.floor(s / 3600) % 24, 'Hours'],
    [Math.floor(s / 60) % 60, 'Minutes'],
    [s % 60, 'Seconds'],
  ];
  return (
    <div className="mt-10 animate-rise" style={enter(5)}>
      <p className="sr-only">Time remaining until the event</p>
      <dl className="m-0 grid max-w-md grid-cols-4 gap-2 sm:gap-3">
        {units.map(([n, label]) => (
          <div key={label} className="flex flex-col-reverse overflow-hidden rounded-2xl bg-white/8 px-2 py-3 text-center ring-1 ring-white/10">
            <dt className="text-xs text-white/65">{label}</dt>
            <dd className="m-0 text-3xl font-display font-bold text-white tabular-nums sm:text-4xl" aria-live={label === 'Days' ? 'polite' : 'off'}>
              <span key={n} className="inline-block animate-tick">{String(n).padStart(2, '0')}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SectionHead({ title, children, dark = false }) {
  return (
    <Reveal className="mb-10 max-w-2xl">
      <h2 className={`m-0 text-3xl font-display font-bold tracking-tight sm:text-4xl ${dark ? 'text-white' : 'text-deep'}`}>{title}</h2>
      {children && <p className={`mt-3 mb-0 text-lg ${dark ? 'text-white/75' : 'text-muted'}`}>{children}</p>}
    </Reveal>
  );
}

const STRIP_ICONS = {
  date: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  time: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  venue: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  dress: 'M9 3 4 6l2 4 2-1v12h8V9l2 1 2-4-5-3a3 3 0 0 1-6 0Z',
};

function Details({ ev, online }) {
  const time = fmtTime(ev.startsAt) + (ev.endsAt ? ` – ${fmtTime(ev.endsAt)}` : '');
  const sameDay = !ev.endsAt || new Date(ev.endsAt).toDateString() === new Date(ev.startsAt).toDateString();
  const items = [
    ['date', 'Date', sameDay ? fmtDay(ev.startsAt) : `${fmtDay(ev.startsAt)} to ${fmtDay(ev.endsAt)}`],
    ['time', 'Time', time],
    ['venue', 'Venue', ev.location || ev.mapUrl ? (
      <a href={venueHref(ev.location, ev.mapUrl)} {...EXTERNAL} className="text-ink underline decoration-lagoon/40 decoration-2 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent">
        {online ? 'Join online' : ev.location || 'View on Google Maps'}
      </a>
    ) : 'To be announced'],
  ];
  // With sample pictures, the dress code links down to them
  const samples = outfitGroups(ev).length > 0;
  if (ev.dressCode || samples) {
    items.push(['dress', 'Dress code', samples ? (
      <a href="#dress-code" className="text-ink underline decoration-lagoon/40 decoration-2 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent">
        {ev.dressCode || 'See outfit samples'}
      </a>
    ) : ev.dressCode]);
  }

  return (
    <section id="details" className="px-5 sm:px-8">
      <div className="relative mx-auto -mt-8 max-w-6xl">
        <Reveal as="dl" className={`m-0 grid gap-px overflow-hidden rounded-3xl bg-line shadow-card sm:grid-cols-2 ${items.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          {items.map(([icon, label, value], j) => (
            <div key={label} className="rise-in flex gap-4 bg-surface p-6" style={{ '--j': j }}>
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 flex-none fill-none stroke-lagoon stroke-[1.8]">
                <path d={STRIP_ICONS[icon]} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="min-w-0">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="m-0 font-semibold wrap-break-word">{value}</dd>
              </div>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

// Title on the left, content on the right on large screens (title above the content on phones and tablets):
// the layout shared by About, Program and Questions
function Split({ id, title, intro, className = '', children }) {
  return (
    <section id={id} className={`px-5 pt-20 sm:px-8 sm:pt-28 ${className}`}>
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[17rem_1fr] lg:gap-16">
        <Reveal className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="m-0 text-3xl font-display font-bold tracking-tight text-deep sm:text-4xl">{title}</h2>
          {intro && <div className="mt-3 text-lg text-muted">{intro}</div>}
        </Reveal>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

function About({ text, host }) {
  return (
    <Split id="about" title="About the event">
      <Reveal>
        <p className="m-0 text-xl leading-relaxed whitespace-pre-wrap text-ink/85 sm:text-2xl sm:leading-relaxed">{text}</p>
        {host && <p className="mt-6 mb-0 text-muted">Hosted by <strong className="text-ink">{host}</strong></p>}
      </Reveal>
    </Split>
  );
}

// The organizer's introduction video, with sound and the browser's own controls. Only shown when one was uploaded.
// It never plays by itself; the large button starts it, and the cover picture shows until then.
function IntroVideo({ src, poster, host }) {
  const ref = useRef(null);
  const [started, setStarted] = useState(false);
  const play = () => { setStarted(true); ref.current?.play().catch(() => {}); };
  return (
    <Split id="video" title="Introduction" intro={host ? `A message from ${host}.` : 'Watch before the event.'}>
      <Reveal className="relative overflow-hidden rounded-3xl bg-deep shadow-card">
        <video
          ref={ref} src={src} poster={poster || undefined} playsInline preload="metadata"
          controls={started} onPlay={() => setStarted(true)}
          className="block aspect-video w-full bg-black object-contain"
        />
        {!started && (
          <button
            type="button" onClick={play} aria-label="Play the introduction video"
            className="group absolute inset-0 grid cursor-pointer place-items-center border-0 bg-deep/35 transition-colors hover:bg-deep/20"
          >
            <span className="grid size-20 place-items-center rounded-full bg-sun text-cta-ink shadow-2xl shadow-black/30 transition group-hover:scale-110 sm:size-24">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="ml-1 size-8 fill-current sm:size-10"><path d="M8 5.5v13l10.5-6.5z" /></svg>
            </span>
          </button>
        )}
      </Reveal>
    </Split>
  );
}

// Outfit pictures in their groups: For women, For men, and (events saved before the groups) Outfit ideas.
// Empty groups are left out.
function outfitGroups(ev) {
  return [
    ['For women', ev.dressCodeWomen],
    ['For men', ev.dressCodeMen],
    ['Outfit ideas', ev.dressCodeImages],
  ].filter(([, list]) => list?.length).map(([label, list]) => ({ label, images: list.map(mediaSrc) }));
}

// Sample outfits for the dress code. Only shown when the organizer added pictures; a picture opens larger
// in a viewer with previous and next buttons (arrow keys too) and closes with Esc or the Close button.
// The viewer steps through every picture of every group, and names the group of the one shown.
function DressCode({ text, groups }) {
  const [open, setOpen] = useState(-1);
  const all = groups.flatMap(g => g.images.map(src => ({ src, label: g.label })));
  const images = all.map(p => p.src);
  const n = images.length;
  const go = d => setOpen(i => (i + d + n) % n);
  useEffect(() => {
    if (open < 0) return undefined;
    const onKey = e => {
      if (e.key === 'Escape') setOpen(-1);
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Split id="dress-code" title="Dress code" intro={text || 'Here are some outfit ideas for the event.'}>
      <div className={`grid gap-8 ${groups.length > 1 ? 'sm:grid-cols-2' : ''}`}>
        {groups.map(g => (
          <div key={g.label} className={g.label === 'Outfit ideas' && groups.length === 3 ? 'sm:col-span-2' : ''}>
            {/* One group of the older outfit ideas only: no heading needed */}
            {!(groups.length === 1 && g.label === 'Outfit ideas') && (
              <h3 className="mt-0 mb-3 text-lg font-bold text-deep">{g.label}</h3>
            )}
            <ul className={`m-0 grid list-none gap-3 p-0 ${g.images.length === 1 && groups.length === 1 ? 'max-w-sm' : g.label === 'Outfit ideas' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
              {g.images.map(src => {
                const i = images.indexOf(src);
                return (
                  <Reveal as="li" key={src} i={i}>
                    <button
                      type="button" onClick={() => setOpen(i)} aria-label={`View outfit sample ${i + 1} of ${n}, ${g.label.toLowerCase()}`}
                      className="group block w-full cursor-zoom-in overflow-hidden rounded-2xl border-0 bg-surface p-0 shadow-card"
                    >
                      <img src={src} alt="" loading="lazy" className="aspect-3/4 w-full object-cover transition duration-500 group-hover:scale-105" />
                    </button>
                  </Reveal>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {open >= 0 && (
        <div
          role="dialog" aria-modal="true" aria-label={`Outfit sample ${open + 1} of ${n}`}
          className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-deep/95 p-4 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setOpen(-1); }}
        >
          <img key={open} src={images[open]} alt={`Outfit sample ${open + 1} of ${n}`} className="max-h-[78vh] max-w-full animate-rise rounded-2xl object-contain shadow-2xl" />
          <div className="flex items-center gap-3">
            {n > 1 && <button type="button" className="btn rounded-full" onClick={() => go(-1)} aria-label="Previous picture">Previous</button>}
            <span className="text-sm text-white/80 tabular-nums">{all[open].label}, {open + 1} / {n}</span>
            {n > 1 && <button type="button" className="btn rounded-full" onClick={() => go(1)} aria-label="Next picture">Next</button>}
            <button type="button" className="btn btn-primary rounded-full" onClick={() => setOpen(-1)} autoFocus>Close</button>
          </div>
        </div>
      )}
    </Split>
  );
}

// The day's schedule as an itinerary: each stop joined by a dashed route, like the flight path in the hero
function Program({ items }) {
  return (
    <Split id="program" title="Program" intro="The schedule for the day.">
      <ol className="m-0 list-none rounded-3xl bg-surface p-6 shadow-card sm:p-9">
        {items.map((it, i) => (
          <Reveal as="li" key={i} i={i} className="relative grid gap-x-10 gap-y-1.5 pb-9 pl-9 last:pb-0 sm:grid-cols-[6.5rem_1fr] sm:pl-0">
            {i < items.length - 1 && (
              <span aria-hidden="true" className="draw-y absolute top-5 bottom-0 left-1.25 border-l-2 border-dashed border-line sm:left-30.75" />
            )}
            <span aria-hidden="true" className="absolute top-1.5 left-0 size-3 animate-pulse-ring rounded-full bg-sun sm:left-29.5" style={{ animationDelay: `${i * 300}ms` }} />
            <p className="m-0 sm:text-right">
              <span className="inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-sm font-bold text-accent tabular-nums">{it.time || '—'}</span>
            </p>
            <div>
              <h3 className="m-0 text-lg font-bold text-deep">{it.title}</h3>
              {it.detail && <p className="mt-1 mb-0 text-muted">{it.detail}</p>}
            </div>
          </Reveal>
        ))}
      </ol>
    </Split>
  );
}

// A large map with the address card laid over it
function Venue({ location, mapUrl, online }) {
  const href = venueHref(location, mapUrl);
  // The embedded map uses the pin's coordinates when the Google Maps link has them, else the address.
  // A short share link (maps.app.goo.gl) carries no coordinates, so without an address there is no map, only the card.
  const pin = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(mapUrl || '') || /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(mapUrl || '');
  const mapQuery = pin ? `${pin[1]},${pin[2]}` : location;
  const withMap = !online && !!mapQuery;
  const card = (
    <div className={`rounded-2xl bg-surface p-6 sm:p-7 ${withMap ? 'm-3 shadow-xl sm:absolute sm:bottom-6 sm:left-6 sm:m-0 sm:max-w-sm' : 'shadow-card'}`}>
      <div className="flex items-start gap-4">
        <span aria-hidden="true" className="grid size-11 flex-none place-items-center rounded-full bg-sun text-cta-ink">
          <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2"><path d={STRIP_ICONS.venue} strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <div className="min-w-0">
          <h2 className="m-0 text-2xl font-display font-bold tracking-tight text-deep">{online ? 'Joining online' : 'Venue'}</h2>
          <p className="mt-1 mb-0 font-semibold wrap-break-word">
            {online ? 'This event is held online.' : (
              <a href={href} {...EXTERNAL} className="text-ink underline decoration-lagoon/40 decoration-2 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent">
                {location || 'View on Google Maps'}
              </a>
            )}
          </p>
        </div>
      </div>
      <a
        className="mt-5 inline-flex items-center rounded-full bg-accent px-6 py-3 font-bold text-white no-underline transition hover:-translate-y-0.5 hover:bg-deep"
        href={href} {...EXTERNAL}
      >
        {online ? 'Open meeting link' : 'Get directions'}
      </a>
    </div>
  );
  return (
    <section id="venue" className="px-5 pt-20 pb-14 sm:px-8 sm:pt-28 sm:pb-20">
      <Reveal className="mx-auto max-w-6xl">
        {!withMap ? <div className="max-w-xl">{card}</div> : (
          <div className="relative overflow-hidden rounded-3xl bg-surface shadow-card">
            <iframe
              title={`Map of ${location || 'the venue'}`}
              src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`}
              loading="lazy" referrerPolicy="no-referrer-when-downgrade"
              className="block h-80 w-full border-0 bg-line sm:h-120"
            />
            {card}
          </div>
        )}
      </Reveal>
    </section>
  );
}

// Wavy edge into the deep brand color, echoing the waves in the hero art
function Wave({ flip = false }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 1440 60" preserveAspectRatio="none" className="-mb-px block h-8 w-full sm:h-14">
      <path className="fill-deep" d={flip ? 'M0 0H1440V28C1200 56 960 56 720 36S240 0 0 26Z' : 'M0 60V34C240 6 480 6 720 26S1200 60 1440 32V60Z'} />
    </svg>
  );
}

const STAMP = { yes: 'Confirmed', maybe: 'Tentative', no: 'Declined' };
const BARCODE = 'repeating-linear-gradient(90deg, currentColor 0 2px, transparent 2px 4px, currentColor 4px 7px, transparent 7px 9px, currentColor 9px 10px, transparent 10px 14px)';

// The ticket stub of the boarding pass. It repeats what the form says, so it is hidden from screen readers.
function PassStub({ ev, form, done, online }) {
  const status = done || form.status;
  const party = status === 'yes' ? 1 + Number(form.guests || 0) : 0;
  const Field = ({ label, children, faded = false, clamp = '' }) => (
    <div className="min-w-0">
      <p className="m-0 text-xs font-semibold opacity-70">{label}</p>
      <p className={`m-0 font-bold wrap-break-word ${clamp} ${faded ? 'opacity-50' : ''}`}>{children}</p>
    </div>
  );
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 bg-sun p-7 text-cta-ink">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 font-display text-xl font-bold">Boarding pass</p>
        {done ? (
          <span key={done} className="animate-pop rotate-6 rounded-md border-2 border-current px-2 py-0.5 text-sm font-bold">{STAMP[done]}</span>
        ) : (
          <svg viewBox="-40 -34 80 68" className="size-7 fill-current"><path d={PLANE} /></svg>
        )}
      </div>
      <Field label="Guest" faded={!form.name}>{form.name || 'Your name'}</Field>
      <Field label="Event" clamp="line-clamp-3">{ev.title}</Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Date">{new Date(ev.startsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</Field>
        <Field label="Time">{fmtTime(ev.startsAt)}</Field>
      </div>
      {ev.location && <Field label="Venue" clamp="line-clamp-2">{online ? 'Online' : ev.location}</Field>}
      <div className="grid grid-cols-2 gap-4">
        {/* The value drops in again each time the guest changes it */}
        <Field label="Attendance" faded={!status}>
          <span key={status} className="inline-block animate-tick">{status ? STATUS_LABEL[status] : 'Not selected yet'}</span>
        </Field>
        {party > 0 && <Field label="Party"><span key={party} className="inline-block animate-tick">{party === 1 ? '1 person' : `${party} people`}</span></Field>}
      </div>
      <div className="mt-auto pt-2">
        <div className="relative h-10 overflow-hidden">
          <div className="h-full opacity-80" style={{ backgroundImage: BARCODE }} />
          {/* Scanned once the response is saved */}
          {done && <span key={done} className="absolute inset-y-0 left-0 w-1/4 animate-scan bg-linear-to-r from-transparent via-white/80 to-transparent" />}
        </div>
      </div>
    </div>
  );
}

// Every response is "Attending": the guest only enters their details
function RsvpForm({ ev, form, set, alert, busy, editing, onSubmit }) {
  return (
    <form noValidate onSubmit={onSubmit} className="p-6 sm:p-9">
      {alert && (
        <div role={alert.kind === 'error' ? 'alert' : 'status'} className={`alert alert-${alert.kind} mb-6 animate-rise`}>{alert.msg}</div>
      )}
      <h3 className="m-0 text-lg font-bold text-deep">{editing ? 'Update your details' : ev.rsvpHeading || RSVP_HEADING}</h3>

      <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="r-name">Full name</label>
          <input id="r-name" required maxLength={120} autoComplete="name" value={form.name} onChange={e => set('name', e.target.value)} />
        </div>
        <div>
          <label htmlFor="r-email">Email address</label>
          <input id="r-email" type="email" required maxLength={200} autoComplete="email" value={form.email} onChange={e => set('email', e.target.value)} />
        </div>
        <div>
          <label htmlFor="r-phone">Mobile number</label>
          <input id="r-phone" type="tel" required maxLength={40} autoComplete="tel" pattern={PHONE_PATTERN} title={PHONE_HINT} value={form.phone} onChange={e => set('phone', e.target.value)} />
        </div>
        {ev.maxPlusOnes > 0 && (
          <div>
            <label htmlFor="r-guests">Additional guests</label>
            <select id="r-guests" value={form.guests} onChange={e => set('guests', e.target.value)}>
              {Array.from({ length: ev.maxPlusOnes + 1 }, (_, i) => (
                <option key={i} value={String(i)}>{i === 0 ? 'None, attending alone' : additionalGuests(i)}</option>
              ))}
            </select>
          </div>
        )}
        {ev.askNote !== false && (
          <div className="sm:col-span-2">
            <label htmlFor="r-note">{ev.noteLabel?.trim() || NOTE_LABEL} <span className="opt">(optional)</span></label>
            <textarea id="r-note" maxLength={1000} placeholder={ev.notePlaceholder?.trim() || NOTE_PLACEHOLDER} value={form.note} onChange={e => set('note', e.target.value)} />
          </div>
        )}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="submit" disabled={busy}
          className="cursor-pointer rounded-full border-0 bg-sun px-8 py-3.5 font-bold text-cta-ink transition hover:-translate-y-0.5 hover:brightness-105 active:scale-97 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? 'Sending…' : editing ? 'Save changes' : ev.rsvpButton || RSVP_BUTTON}
        </button>
      </div>
    </form>
  );
}

function Success({ message, status, form, editUrl, calendarUrl, onChange, checkedInAt }) {
  const party = status === 'yes' ? 1 + Number(form.guests || 0) : 0;
  if (checkedInAt) {
    // Checked in at the venue: a confirmation only, with nothing left to change
    const at = checkedInAt !== 'yes' ? fmtShort(checkedInAt) : '';
    return (
      <div role="status" className="animate-rise p-6 sm:p-9">
        <div className="flex items-start gap-4">
          <span aria-hidden="true" className="grid size-12 flex-none place-items-center rounded-full bg-sun text-cta-ink">
            <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-[2.5]"><path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <div>
            <p className="m-0 text-xl font-bold text-deep">You are checked in.</p>
            <p className="mt-1 mb-0 text-muted">Welcome to the event. Your details can no longer be changed.</p>
          </div>
        </div>
        <dl className="mt-7 mb-0 grid gap-x-6 gap-y-3 rounded-2xl bg-bg p-5 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">Name</dt><dd className="m-0 font-semibold wrap-break-word">{form.name}</dd></div>
          {at && <div><dt className="text-muted">Checked in</dt><dd className="m-0 font-semibold">{at}</dd></div>}
          {party > 0 && <div><dt className="text-muted">Party size</dt><dd className="m-0 font-semibold">{party === 1 ? '1 person' : `${party} people`}</dd></div>}
        </dl>
      </div>
    );
  }
  return (
    <div role="status" className="animate-rise p-6 sm:p-9">
      {status === 'yes' && message !== ALREADY && <Confetti key={message} />}
      <div className="flex items-start gap-4">
        <span aria-hidden="true" className="grid size-12 flex-none animate-pop place-items-center rounded-full bg-sun text-cta-ink [animation-delay:200ms]">
          <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-[2.5]"><path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <div>
          <p className="m-0 text-xl font-bold text-deep">{message}</p>
          <p className="mt-1 mb-0 text-muted">{DONE_LABEL[status]}</p>
        </div>
      </div>

      <dl className="mt-7 mb-0 grid gap-x-6 gap-y-3 rounded-2xl bg-bg p-5 text-sm sm:grid-cols-2">
        <div><dt className="text-muted">Response</dt><dd className="m-0 font-semibold">{STATUS_LABEL[status]}</dd></div>
        <div><dt className="text-muted">Name</dt><dd className="m-0 font-semibold wrap-break-word">{form.name}</dd></div>
        {party > 0 && <div><dt className="text-muted">Party size</dt><dd className="m-0 font-semibold">{party === 1 ? '1 person' : `${party} people`}</dd></div>}
      </dl>

      <div className="mt-7">
        <p className="mt-0 mb-2 text-sm">To update your details later, use this private link. Please keep it for your records.</p>
        <CopyField value={editUrl} label="Your private link" />
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        {status !== 'no' && (
          <a className="rounded-full bg-accent px-6 py-3 font-bold text-white no-underline transition hover:-translate-y-0.5 hover:bg-deep" href={calendarUrl}>Add to calendar</a>
        )}
        {onChange && <button className="btn rounded-full px-6 py-3" type="button" onClick={onChange}>Update my details</button>}
      </div>
    </div>
  );
}

// A short burst of brand-colored confetti over the page when a guest confirms they will attend.
// Not shown to people who prefer reduced motion, and removed once it has fallen.
const CONFETTI_COLORS = ['var(--brand-sun)', 'var(--brand-sky)', 'var(--brand-primary)', 'var(--brand-tangerine)', '#ffffff'];
function Confetti({ count = 70 }) {
  const [pieces] = useState(() => (reducedMotion() ? [] : Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100,
    x: `${(Math.random() - 0.5) * 30}vw`,
    r: `${(Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540)}deg`,
    d: `${2.2 + Math.random() * 1.6}s`,
    delay: `${Math.random() * 0.4}s`,
    w: 6 + Math.random() * 6,
    round: i % 3 === 0,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  }))));
  const [gone, setGone] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGone(true), 4500); return () => clearTimeout(t); }, []);
  if (gone || !pieces.length) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className={`absolute -top-4 block animate-confetti ${p.round ? 'rounded-full' : 'rounded-[2px]'}`}
          style={{
            left: `${p.left}%`, width: p.w, height: p.round ? p.w : p.w * 1.6, background: p.color,
            '--x': p.x, '--r': p.r, '--d': p.d, '--delay': p.delay,
          }}
        />
      ))}
    </div>
  );
}

function Faq({ items }) {
  return (
    <Split
      id="faq" title="Questions" className="pb-20 sm:pb-28"
      intro={<>For anything not covered here, add a message to <a href="#rsvp" className="font-semibold">your response</a>.</>}
    >
      <div className="grid gap-3">
        {items.map((it, i) => (
          <Reveal as="details" key={i} i={i} className="group rounded-2xl bg-surface px-6 py-5 shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold text-deep [&::-webkit-details-marker]:hidden">
              {it.q}
              <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-accent-soft text-accent transition-transform group-open:rotate-45">
                <svg viewBox="0 0 24 24" className="size-4 fill-none stroke-current stroke-[2.5]"><path d="M12 5v14M5 12h14" strokeLinecap="round" /></svg>
              </span>
            </summary>
            <p className="mt-3 mb-0 pr-12 whitespace-pre-wrap text-muted">{it.a}</p>
          </Reveal>
        ))}
      </div>
    </Split>
  );
}

function Footer({ ev, id }) {
  return (
    <footer className="bg-deep px-5 py-12 text-white/75 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Brand size="size-12" light />
          <p className="mt-3 mb-0 text-sm">
            {ev.title}{ev.hostName ? `, hosted by ${ev.hostName}` : ''}.
          </p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <a className="text-white/85 hover:text-white" href={apiUrl(`/api/events/${id}/ics`)}>Add to calendar</a>
          <a className="text-white/85 hover:text-white" href="#rsvp">Respond to invitation</a>
          <a className="text-white/85 hover:text-white" href="#top" onClick={e => { e.preventDefault(); window.scrollTo({ top: 0 }); }}>Back to top</a>
        </div>
      </div>
    </footer>
  );
}
