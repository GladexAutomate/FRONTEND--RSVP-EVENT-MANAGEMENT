import { useCallback, useEffect, useState } from 'react';
import { Alert, useTitle } from '../components/ui.jsx';
import { api, fmtDate } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { BRANDS, DEFAULT_BRAND, brandById } from '../lib/brands.js';

const TD = 'border-b border-line px-2 py-2.5 align-top';
const STATUS = {
  active: { label: 'Active', cls: 'pill-yes' },
  invited: { label: 'Invited', cls: 'pill-maybe' },
};

// Admin accounts: every signed-in admin can invite and remove admins.
// The invitation email comes from the Gmail of the company chosen here (POTB or GLADEX).
export default function TeamPage() {
  useTitle('Team | Organizer');
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => setList(await api('/api/team')), []);
  useEffect(() => { load().catch(err => setLoadError(err.message)); }, [load]);

  async function run(key, fn, okMsg) {
    setBusy(key);
    setAlert(null);
    try {
      await fn();
      if (okMsg) setAlert({ kind: 'ok', msg: okMsg });
    } catch (err) {
      setAlert({ kind: 'error', msg: err.message });
    } finally {
      // The list may have changed even when the email failed
      await load().catch(() => {});
      setBusy('');
    }
  }

  function invite(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = { name: form.name.value.trim(), email: form.email.value.trim(), brandId: form.brandId.value };
    run('invite', async () => {
      await api('/api/team/invite', { method: 'POST', body });
      form.reset();
    }, `Invitation sent to ${body.email} from ${brandById(body.brandId).name}.`);
  }

  const resend = a => run(a.id, () => api(`/api/team/${a.id}/resend`, { method: 'POST' }), `A new invitation was sent to ${a.email}.`);

  function remove(a) {
    const what = a.status === 'invited' ? `Cancel the invitation for ${a.email}?` : `Remove ${a.name || a.email}? They will no longer be able to sign in.`;
    if (!window.confirm(what)) return;
    run(a.id, () => api(`/api/team/${a.id}`, { method: 'DELETE' }),
      a.status === 'invited' ? `The invitation for ${a.email} was cancelled.` : `${a.name || a.email} was removed.`);
  }

  return (
    <div className="grid gap-6">
      <div className="card">
        <h2 className="mt-0">Invite an admin</h2>
        <p className="mt-0 mb-4 text-sm text-muted">They get an email with a link to choose their password. Admins can manage every event.</p>
        <Alert alert={alert} className="mb-4" />
        <form onSubmit={invite} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="t-name">Name</label>
            <input id="t-name" name="name" required maxLength={120} placeholder="Maria Santos" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="t-email">Email</label>
            <input id="t-email" name="email" type="email" required maxLength={200} placeholder="maria@gladextours.com" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="t-brand">Company</label>
            <select id="t-brand" name="brandId" defaultValue={DEFAULT_BRAND.id} aria-describedby="t-brand-hint">
              {BRANDS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <p className="hint" id="t-brand-hint">The invitation and password emails come from this company's email.</p>
          </div>
          <div className="flex items-start sm:pt-7">
            <button className="btn btn-primary" type="submit" disabled={busy === 'invite'}>
              {busy === 'invite' ? 'Sending…' : 'Send invitation'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="mb-3 flex items-center justify-between gap-2.5">
          <h2 className="m-0">Admins {list && <span className="text-base font-normal text-muted">{list.length}</span>}</h2>
          <button className="btn btn-sm" type="button" onClick={() => load().catch(err => setAlert({ kind: 'error', msg: err.message }))}>Refresh</button>
        </div>
        {loadError && <Alert alert={{ kind: 'error', msg: loadError }} />}
        {!list && !loadError && <p className="text-sm text-muted">Loading…</p>}
        {list && (
          <ul className="m-0 grid list-none p-0">
            {list.map(a => {
              const me = a.id === user?.id;
              const s = STATUS[a.status] || STATUS.active;
              return (
                <li key={a.id} className={`${TD} flex flex-wrap items-start justify-between gap-3 px-0!`}>
                  <div className="min-w-0">
                    <strong className="wrap-break-word">{a.name || a.email}</strong>
                    {me && <span className="ml-1 text-sm text-muted">(you)</span>}
                    <div className="text-sm break-all text-muted">{a.email}</div>
                    <div className="mt-1 text-xs text-muted">
                      {brandById(a.brandId).name}
                      {a.status === 'invited'
                        ? ` · Invited ${a.invitedAt ? fmtDate(a.invitedAt) : ''}${a.invitedBy ? ` by ${a.invitedBy}` : ''}`
                        : a.lastSignInAt ? ` · Last sign-in ${fmtDate(a.lastSignInAt)}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-none flex-wrap items-center gap-2">
                    <span className={`pill ${s.cls}`}>{s.label}</span>
                    {a.status === 'invited' && (
                      <button className="btn btn-sm" type="button" disabled={!!busy} onClick={() => resend(a)}>
                        {busy === a.id ? 'Sending…' : 'Resend'}
                      </button>
                    )}
                    {!me && (
                      <button className="btn btn-sm btn-danger" type="button" disabled={!!busy} onClick={() => remove(a)}>
                        {a.status === 'invited' ? 'Cancel' : 'Remove'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
