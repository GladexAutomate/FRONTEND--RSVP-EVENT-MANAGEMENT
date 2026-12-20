import { useEffect, useRef, useState } from 'react';
import { toLocalInput, fromLocalInput } from '../lib/api.js';
import { Alert } from './ui.jsx';
import MediaField, { ImageListField } from './MediaField.jsx';
import { BRANDS, DEFAULT_BRAND, brandById } from '../lib/brands.js';
import { useBrand } from '../lib/brand.jsx';
import { NOTE_LABEL, NOTE_PLACEHOLDER, RSVP_BUTTON, RSVP_HEADING } from '../lib/labels.js';

// Repeating rows (program, FAQ) are uncontrolled inputs; read them back from the DOM in order.
const readRows = (form, kind, fields) =>
  [...form.querySelectorAll(`[data-row="${kind}"]`)].map(row =>
    Object.fromEntries(fields.map(f => [f, row.querySelector(`[data-field="${f}"]`).value])));

function readForm(form) {
  return {
    brandId: form.brandId.value,
    bannerUrl: form.bannerUrl.value.trim(),
    videoUrl: form.videoUrl.value.trim(),
    introVideoUrl: form.introVideoUrl.value.trim(),
    dressCode: form.dressCode.value,
    dressCodeWomen: JSON.parse(form.dressCodeWomen.value || '[]'),
    dressCodeMen: JSON.parse(form.dressCodeMen.value || '[]'),
    // Outfit ideas without a group exist only on events saved before the women/men groups
    dressCodeImages: JSON.parse(form.dressCodeImages?.value || '[]'),
    program: readRows(form, 'program', ['time', 'title', 'detail']).filter(r => r.title.trim()),
    faq: readRows(form, 'faq', ['q', 'a']).filter(r => r.q.trim()),
    title: form.title.value,
    startsAt: fromLocalInput(form.startsAt.value),
    endsAt: fromLocalInput(form.endsAt.value),
    location: form.location.value,
    mapUrl: form.mapUrl.value.trim(),
    hostName: form.hostName.value,
    deadline: fromLocalInput(form.deadline.value),
    capacity: form.capacity.value === '' ? null : Number(form.capacity.value),
    // Switched off means each invitation admits one person only
    maxPlusOnes: !form.allowGuests.checked || form.maxPlusOnes.value === '' ? 0 : Number(form.maxPlusOnes.value),
    // Switched off means guests see no message
    description: form.showMessage.checked ? form.description.value : '',
    rsvpHeading: form.rsvpHeading.value,
    rsvpButton: form.rsvpButton.value,
    askNote: form.askNote.checked,
    noteLabel: form.noteLabel.value,
    notePlaceholder: form.notePlaceholder.value,
  };
}

const Opt = ({ children = '(optional)' }) => <span className="opt">{children}</span>;

function Section({ title, hint, children }) {
  return (
    <fieldset className="m-0 grid gap-x-4 gap-y-4 border-0 border-t border-line p-0 pt-6 first:border-t-0 first:pt-0 sm:grid-cols-[11rem_1fr]">
      <legend className="sr-only">{title}</legend>
      <div className="sm:col-start-1 sm:row-start-1">
        <span aria-hidden="true" className="block font-display text-lg font-semibold tracking-tight">{title}</span>
        {hint && <p className="m-0 text-sm text-muted sm:mt-1">{hint}</p>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:col-start-2 sm:row-start-1 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

// A list of repeating input groups with add/remove buttons. Each row keeps a stable key so
// removing one row does not shift typed values into its neighbours.
let rowSeq = 0;
function Rows({ kind, initial, blank, max, addLabel, render, onChange }) {
  const [rows, setRows] = useState(() => (initial?.length ? initial : []).map(r => ({ key: ++rowSeq, ...blank, ...r })));
  const first = useRef(true);
  // Runs after the DOM is updated, so the parent can read the new set of rows.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    onChange?.();
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid gap-3 sm:col-span-2">
      {rows.map((row, i) => (
        <div key={row.key} data-row={kind} className="flex items-start gap-2 rounded-xl border border-line p-3">
          <div className="min-w-0 flex-1">{render(row, i + 1)}</div>
          <button
            type="button" className="btn btn-sm" aria-label={`Remove item ${i + 1}`}
            onClick={() => setRows(rs => rs.filter(r => r.key !== row.key))}
          >
            Remove
          </button>
        </div>
      ))}
      {rows.length < max && (
        <div>
          <button type="button" className="btn btn-sm" onClick={() => setRows(rs => [...rs, { key: ++rowSeq, ...blank }])}>{addLabel}</button>
        </div>
      )}
    </div>
  );
}

// Create/edit event form, shared by the home and manage pages.
// onSubmit(data) may return a success message; a thrown error is shown in the form.
// onValuesChange(data) is called while typing (used for the live invitation preview).
// brandId + onBrandChange make the brand picker follow the page's brand switcher (home page);
// without them it starts from initial.brandId (organizer page).
export default function EventForm({ initial = {}, submitLabel, onSubmit, onValuesChange, footnote, className = '', brandId, onBrandChange }) {
  const brand = useBrand();
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);
  const [minEnd, setMinEnd] = useState(toLocalInput(initial.startsAt));
  const formRef = useRef(null);
  const rowsChanged = () => formRef.current && onValuesChange?.(readForm(formRef.current));

  // Additional guests switch: starts off for events saved with 0 additional guests
  const [allowGuests, setAllowGuests] = useState((initial.maxPlusOnes ?? 2) > 0);
  const firstGuests = useRef(true);
  useEffect(() => {
    if (firstGuests.current) { firstGuests.current = false; return; }
    rowsChanged();
  }, [allowGuests]); // eslint-disable-line react-hooks/exhaustive-deps

  // Message to guests switch: starts on for a new event and for events saved with a message
  const [showMessage, setShowMessage] = useState(!initial.id || !!initial.description);
  const firstMessage = useRef(true);
  useEffect(() => {
    if (firstMessage.current) { firstMessage.current = false; return; }
    rowsChanged();
  }, [showMessage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Message box on the guest RSVP form: on unless the event was saved with it switched off
  const [askNote, setAskNote] = useState(initial.askNote !== false);
  const firstAskNote = useRef(true);
  useEffect(() => {
    if (firstAskNote.current) { firstAskNote.current = false; return; }
    rowsChanged();
  }, [askNote]); // eslint-disable-line react-hooks/exhaustive-deps

  // Company brand: follows the page's brand switcher when one is given (home page)
  const [selBrand, setSelBrand] = useState(brandId ?? (initial.brandId || DEFAULT_BRAND.id));
  useEffect(() => { if (brandId) setSelBrand(brandId); }, [brandId]);
  // "Hosted by" follows the brand while it is empty or still shows the previous company's name.
  // A new event starts with the brand's name; an existing event keeps what was saved.
  const lastBrand = useRef(initial.id ? selBrand : null);
  useEffect(() => {
    const host = formRef.current?.hostName;
    const next = brandById(selBrand);
    const prev = lastBrand.current && brandById(lastBrand.current);
    if (host && lastBrand.current !== selBrand) {
      if (!host.value.trim() || host.value === prev?.name) host.value = next.name;
      onValuesChange?.(readForm(formRef.current));
    }
    lastBrand.current = selBrand;
  }, [selBrand]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setAlert(null);
    try {
      const msg = await onSubmit(readForm(e.currentTarget));
      if (msg) setAlert({ kind: 'ok', msg });
    } catch (err) {
      setAlert({ kind: 'error', msg: err.message });
    } finally {
      setBusy(false);
    }
  }

  function handleInput(e) {
    // The brand picker is a controlled select: re-rendering on its "input" event would put the old
    // value back before its "change" event is read. It reports through onChange and the effect above.
    // The additional guests switch works the same way and reports through the effect above.
    if (e.target.name === 'brandId' || e.target.name === 'allowGuests' || e.target.name === 'showMessage' || e.target.name === 'askNote') return;
    setMinEnd(e.currentTarget.startsAt.value);
    onValuesChange?.(readForm(e.currentTarget));
  }

  return (
    <form ref={formRef} className={className} onSubmit={handleSubmit} onInput={handleInput}>
      <Alert alert={alert} className="mb-5" />
      <div className="flex flex-col gap-6">
        <Section title="Basic information" hint="Shown at the top of the invitation.">
          {initial.id ? (
            // An existing event keeps the brand it was created with
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-semibold">Company brand</span>
              <input type="hidden" name="brandId" value={selBrand} />
              <div className="flex items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2.5">
                <img src={brandById(selBrand).logo} alt="" className="size-8 flex-none rounded-md bg-white object-contain" />
                <span className="font-semibold">{brandById(selBrand).name}</span>
              </div>
              <p className="mt-1.5 mb-0 text-sm text-muted">The company brand is set when the event is created and cannot be changed.</p>
            </div>
          ) : (
            <div className="sm:col-span-2">
              <label htmlFor="f-brand">Company brand</label>
              <select
                id="f-brand" name="brandId" value={selBrand}
                onChange={e => { setSelBrand(e.target.value); onBrandChange?.(e.target.value); }}
              >
                {BRANDS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <p className="mt-1.5 mb-0 text-sm text-muted">The invitation and organizer page use this company's logo, colors, fonts and name.</p>
            </div>
          )}
          <div className="sm:col-span-2">
            <label htmlFor="f-title">Event name</label>
            {initial.id ? (
              // An existing event keeps the name it was created with
              <>
                <input
                  id="f-title" name="title" readOnly aria-describedby="f-title-hint" defaultValue={initial.title || ''}
                  className="cursor-default bg-bg font-semibold"
                />
                <p className="mt-1.5 mb-0 text-sm text-muted" id="f-title-hint">The event name is set when the event is created and cannot be changed.</p>
              </>
            ) : (
              <input id="f-title" name="title" required maxLength={120} placeholder="e.g. Ticketing & Bills Payment Orientation" defaultValue={initial.title || ''} />
            )}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="f-host">Hosted by <Opt /></label>
            <input id="f-host" name="hostName" maxLength={120} placeholder={`e.g. ${brand.name}`} defaultValue={initial.hostName || ''} />
          </div>
        </Section>

        <Section title="Cover" hint="The first thing guests see at the top of the invitation.">
          <MediaField
            kind="image" name="bannerUrl" label="Cover picture" initial={initial.bannerUrl || ''} onChange={rowsChanged}
            hint="Shown beside the event name. A wide photo works best."
          />
          <MediaField
            kind="video" name="videoUrl" label="Background video" initial={initial.videoUrl || ''} onChange={rowsChanged}
            hint="Plays silently behind the event name for every guest, so keep it short and small. Choose footage without text."
          />
        </Section>

        <Section title="Introduction video" hint="A video with sound that guests can play on the invitation.">
          <div className="sm:col-span-2">
            <MediaField
              kind="video" name="introVideoUrl" label="Introduction video" initial={initial.introVideoUrl || ''} onChange={rowsChanged}
              hint="For example a welcome message from the host or highlights of the event. If you leave this empty, the invitation has no video section."
            />
          </div>
        </Section>

        <Section title="When" hint="Times follow your device's time zone.">
          <div>
            <label htmlFor="f-start">Starts</label>
            <input id="f-start" name="startsAt" type="datetime-local" required defaultValue={toLocalInput(initial.startsAt)} />
          </div>
          <div>
            <label htmlFor="f-end">Ends <Opt /></label>
            <input id="f-end" name="endsAt" type="datetime-local" min={minEnd || undefined} defaultValue={toLocalInput(initial.endsAt)} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="f-deadline">Reply by <Opt /></label>
            <input id="f-deadline" name="deadline" type="datetime-local" aria-describedby="f-deadline-hint" defaultValue={toLocalInput(initial.deadline)} className="sm:max-w-[calc(50%-.5rem)]" />
            <p className="hint" id="f-deadline-hint">Guests cannot submit or change their RSVP after this time.</p>
          </div>
        </Section>

        <Section title="Where">
          <div className="sm:col-span-2">
            <label htmlFor="f-loc">Venue and address</label>
            <input id="f-loc" name="location" maxLength={300} placeholder="e.g. Office address, or a Zoom / Google Meet link" defaultValue={initial.location || ''} aria-describedby="f-loc-hint" />
            <p className="hint" id="f-loc-hint">
              Enter the venue name and full address, for example "Marriott Grand Ballroom, Pasay City", so it is found on Google Maps.
              Guests see a map, and the address opens directions. For an online event, paste the meeting link.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="f-map">Google Maps link <Opt /></label>
            <input
              id="f-map" name="mapUrl" type="url" inputMode="url" maxLength={1000} placeholder="https://maps.app.goo.gl/…"
              defaultValue={initial.mapUrl || ''} aria-describedby="f-map-hint"
            />
            <p className="hint" id="f-map-hint">
              For the exact spot: open Google Maps, find the venue, tap Share, then Copy link, and paste it here.
              The address and the Get directions button will open this link.
            </p>
          </div>
        </Section>

        <Section title="Guests">
          <div>
            <label htmlFor="f-cap">Capacity <Opt /></label>
            <input id="f-cap" name="capacity" type="number" min="1" inputMode="numeric" placeholder="No limit" aria-describedby="f-cap-hint" defaultValue={initial.capacity ?? ''} />
            <p className="hint" id="f-cap-hint">Includes invitees and their additional guests. Leave blank for no limit.</p>
          </div>
          <div>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span>Allow additional guests</span>
              <input
                name="allowGuests" type="checkbox" role="switch" className="peer sr-only"
                checked={allowGuests} onChange={e => setAllowGuests(e.target.checked)}
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-11 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
              />
            </label>
            {/* Kept in the form while switched off (disabled), so the number comes back when switched on again */}
            <div hidden={!allowGuests} className="mt-2">
              <label htmlFor="f-plus" className="text-sm! font-normal! text-muted">Additional guests per invitee</label>
              <input
                id="f-plus" name="maxPlusOnes" type="number" min="0" max="20" inputMode="numeric" aria-describedby="f-plus-hint"
                disabled={!allowGuests} defaultValue={initial.maxPlusOnes > 0 ? initial.maxPlusOnes : 2}
              />
              <p className="hint" id="f-plus-hint">Each invitee may bring up to this many guests.</p>
            </div>
            {!allowGuests && <p className="hint">Each invitation admits one person only.</p>}
          </div>
        </Section>

        <Section title="RSVP form" hint="Texts guests see on the RSVP form.">
          <div>
            <label htmlFor="f-rsvp-heading">Form heading <Opt /></label>
            <input id="f-rsvp-heading" name="rsvpHeading" maxLength={80} placeholder={RSVP_HEADING} aria-describedby="f-rsvp-heading-hint" defaultValue={initial.rsvpHeading || ''} />
            <p className="hint" id="f-rsvp-heading-hint">Leave blank to use "{RSVP_HEADING}".</p>
          </div>
          <div>
            <label htmlFor="f-rsvp-button">Button text <Opt /></label>
            <input id="f-rsvp-button" name="rsvpButton" maxLength={40} placeholder={RSVP_BUTTON} aria-describedby="f-rsvp-button-hint" defaultValue={initial.rsvpButton || ''} />
            <p className="hint" id="f-rsvp-button-hint">Leave blank to use "{RSVP_BUTTON}".</p>
          </div>
          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span>Ask guests for a message</span>
              <input
                name="askNote" type="checkbox" role="switch" className="peer sr-only"
                checked={askNote} onChange={e => setAskNote(e.target.checked)}
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-11 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
              />
            </label>
            {/* Kept in the form while switched off, so the texts are saved and come back when switched on again */}
            <div hidden={!askNote} className="mt-2 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="f-note-label" className="text-sm! font-normal! text-muted">Message box label <Opt /></label>
                <input id="f-note-label" name="noteLabel" maxLength={80} placeholder={NOTE_LABEL} aria-describedby="f-note-label-hint" defaultValue={initial.noteLabel || ''} />
                <p className="hint" id="f-note-label-hint">Leave blank to use "{NOTE_LABEL}".</p>
              </div>
              <div>
                <label htmlFor="f-note-hint" className="text-sm! font-normal! text-muted">Message box hint <Opt /></label>
                <input id="f-note-hint" name="notePlaceholder" maxLength={200} placeholder={NOTE_PLACEHOLDER} aria-describedby="f-note-hint-hint" defaultValue={initial.notePlaceholder || ''} />
                <p className="hint" id="f-note-hint-hint">The grey example text inside the box. Leave blank to use the default.</p>
              </div>
            </div>
            {!askNote && <p className="hint">Guests do not see a message box on the RSVP form.</p>}
          </div>
        </Section>

        <Section title="Details" hint="What guests should know before they arrive.">
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="f-desc" className="mb-0!">Message to guests <Opt /></label>
              <label className="mb-0! flex cursor-pointer items-center gap-2 font-normal! text-muted">
                <span>{showMessage ? 'On' : 'Off'}</span>
                <input
                  name="showMessage" type="checkbox" role="switch" className="peer sr-only" aria-label="Show message to guests"
                  checked={showMessage} onChange={e => setShowMessage(e.target.checked)}
                />
                <span
                  aria-hidden="true"
                  className="relative h-6 w-11 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
                />
              </label>
            </div>
            {/* Kept in the form while switched off, so the text comes back when switched on again before saving */}
            <div hidden={!showMessage} className="mt-1.5">
              <textarea id="f-desc" name="description" maxLength={4000} rows={4} placeholder="e.g. Bring a valid ID and your laptop. Registration opens at 1:30 PM." defaultValue={initial.description || ''} />
            </div>
            {!showMessage && <p className="hint">Guests see no message on the invitation.</p>}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="f-dress">Dress code <Opt /></label>
            <input id="f-dress" name="dressCode" maxLength={300} placeholder="e.g. Business casual" defaultValue={initial.dressCode || ''} className="sm:max-w-[calc(50%-.5rem)]" />
          </div>
          <div>
            <ImageListField
              name="dressCodeWomen" label="Outfit samples for women" initial={initial.dressCodeWomen} max={2} onChange={rowsChanged}
              hint="Shown to guests under For women."
            />
          </div>
          <div>
            <ImageListField
              name="dressCodeMen" label="Outfit samples for men" initial={initial.dressCodeMen} max={2} onChange={rowsChanged}
              hint="Shown to guests under For men."
            />
          </div>
          {initial.dressCodeImages?.length > 0 && (
            <div className="sm:col-span-2">
              <ImageListField
                name="dressCodeImages" label="Earlier outfit samples" initial={initial.dressCodeImages} canAdd={false} onChange={rowsChanged}
                hint="Added before pictures were split into women and men. Guests see them as Outfit ideas. Remove them once you have added pictures above."
              />
            </div>
          )}
        </Section>

        <Section title="Program" hint="The schedule guests see as a timeline.">
          <Rows
            kind="program" onChange={rowsChanged} initial={initial.program} max={30} addLabel="Add program item"
            blank={{ time: '', title: '', detail: '' }}
            render={(row, n) => (
              <div className="grid gap-2 sm:grid-cols-[7rem_1fr]">
                <input data-field="time" aria-label={`Item ${n} time`} maxLength={40} placeholder="1:30 PM" defaultValue={row.time} />
                <input data-field="title" aria-label={`Item ${n} title`} maxLength={120} placeholder="Registration" defaultValue={row.title} />
                <input data-field="detail" aria-label={`Item ${n} details`} maxLength={300} placeholder="Details (optional)" defaultValue={row.detail} className="sm:col-start-2" />
              </div>
            )}
          />
        </Section>

        <Section title="Questions" hint="Answers to what guests usually ask.">
          <Rows
            kind="faq" onChange={rowsChanged} initial={initial.faq} max={20} addLabel="Add question"
            blank={{ q: '', a: '' }}
            render={(row, n) => (
              <div className="grid gap-2">
                <input data-field="q" aria-label={`Question ${n}`} maxLength={200} placeholder="e.g. Is parking available?" defaultValue={row.q} />
                <textarea data-field="a" aria-label={`Answer ${n}`} maxLength={1000} rows={2} placeholder="Answer" defaultValue={row.a} />
              </div>
            )}
          />
        </Section>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-6">
        <button className="btn btn-primary px-5 py-3" type="submit" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
        {footnote && <p className="m-0 text-sm text-muted">{footnote}</p>}
      </div>
    </form>
  );
}
