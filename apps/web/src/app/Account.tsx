/**
 * Sign-in screen, the account and update settings, and the banners for a new version or a save
 * made on another device.
 */
import { useState } from 'react';
import { playOffline, resolveConflict, signIn, signOut, signUp, syncNow, useCloud } from '../cloud/cloud';
import { apply, check, isNewer, useUpdates } from '../cloud/updates';
import { SectionTitle } from './components/ui';
import { BRAND } from '../brand/assets';

export function SignInScreen() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setMsg('Enter your email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = mode === 'in' ? await signIn(email, password) : await signUp(email, password);
    setBusy(false);
    if (r === 'CHECK_EMAIL') {
      setMode('in');
      setMsg('Account created. Open the confirmation email we just sent, then sign in here.');
    } else if (r) setMsg(r);
  };
  return (
    <div className="signin" role="dialog" aria-label="Sign in">
      <form className="signin-card" onSubmit={(e) => void submit(e)}>
        <img className="signin-logo" src={BRAND.logo} alt="Artificial Kontrol" />
        <p className="muted small mono">LEVEL B-3 · DIRECTOR ACCESS</p>
        <p className="signin-lead">Sign in to keep your facility in sync between your phone and your computer.</p>
        <div className="seg signin-tabs" role="tablist">
          <button type="button" className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>
            Sign in
          </button>
          <button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>
            Create account
          </button>
        </div>
        <label className="field">
          Email
          <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          Password
          <input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {msg && <p className="small signin-msg">{msg}</p>}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
        <button className="btn ghost" type="button" onClick={playOffline}>
          Play on this device only
        </button>
      </form>
    </div>
  );
}

const ago = (t: number) => {
  if (!t) return 'never';
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleTimeString();
};

export function AccountSettings() {
  const cloud = useCloud();
  const up = useUpdates();
  const pending = !!up.latest && isNewer(up.latest.version, up.current);
  if (!cloud.enabled) return null;
  return (
    <>
      <SectionTitle>Account</SectionTitle>
      {cloud.session ? (
        <>
          <p className="small">
            Signed in as <b>{cloud.session.user.email}</b>. Your facility saves to your account every minute and when you leave the app.
          </p>
          <p className="small muted mono">
            Last sync: {ago(cloud.lastSync)} · {cloud.status}
            {cloud.message ? ` · ${cloud.message}` : ''}
          </p>
          <div className="btn-row">
            <button className="btn" onClick={() => void syncNow(true)}>
              Sync now
            </button>
            <button className="btn" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="small muted">Playing on this device only.</p>
          <button className="btn primary" onClick={() => useCloud.setState({ ready: false, offline: false })}>
            Sign in or create an account
          </button>
        </>
      )}
      <SectionTitle>App updates</SectionTitle>
      <p className="small muted mono">
        Version {up.current}
        {up.latest ? ` · latest ${up.latest.version}` : ''} · {up.status === 'available' ? 'update available' : up.status === 'ready' ? 'update downloaded' : up.status === 'current' ? 'up to date' : up.status}
        {up.message ? ` · ${up.message}` : ''}
      </p>
      <div className="btn-row">
        <button className="btn" disabled={up.status === 'checking' || up.status === 'downloading'} onClick={() => void check()}>
          Check for updates
        </button>
        <button className="btn primary" disabled={!(up.status === 'available' || up.status === 'ready' || (up.status === 'error' && pending))} onClick={() => void apply(() => syncNow(true))}>
          {up.status === 'downloading' ? `${up.step || 'Downloading'}… ${up.percent}%` : up.status === 'ready' ? 'Restart into it' : up.status === 'error' && pending ? 'Try again' : 'Update now'}
        </button>
      </div>
    </>
  );
}

export function CloudBanners() {
  const conflict = useCloud((s) => s.conflict);
  const up = useUpdates();
  const [hidden, setHidden] = useState('');
  return (
    <>
      {conflict && (
        <div className="cloud-banner warn-b" role="alert">
          <span>
            Your facility was saved on <b>{conflict.device}</b> at {new Date(conflict.at).toLocaleString()} after this device last synced.
          </span>
          <button className="btn primary" onClick={() => void resolveConflict('theirs')}>
            Load that one
          </button>
          <button className="btn" onClick={() => void resolveConflict('mine')}>
            Keep this one
          </button>
        </div>
      )}
      {up.latest && isNewer(up.latest.version, up.current) && (up.status === 'available' || up.status === 'downloading' || up.status === 'ready' || up.status === 'error') && hidden !== up.latest.version && (
        <div className="cloud-banner" role="status">
          <span>
            {up.status === 'ready' && up.native ? 'Update ' : 'New version '}
            <b>{up.latest.version}</b>
            {up.status === 'ready' && up.native ? ' is downloaded. Tap Update to switch now (or it switches next time you open the app).' : up.status === 'downloading' ? ` · ${up.step || 'Downloading'}… ${up.percent}%` : ' is ready.'}
            {up.status === 'downloading' && (
              <span className="update-bar" aria-hidden>
                <i style={{ width: `${Math.max(3, up.percent)}%` }} />
              </span>
            )}
            {up.status === 'error' && up.message && <span className="small warn"> {up.message}</span>}
          </span>
          {/* Once tapped it says what it is doing (saving, then restarting), so it never looks stuck. */}
          <button className="btn primary" disabled={up.status === 'downloading' || (up.status === 'ready' && !!up.step)} onClick={() => void apply(() => syncNow(true))}>
            {up.status === 'downloading' ? `${up.percent}%` : up.status === 'error' ? 'Try again' : up.status === 'ready' && up.step ? `${up.step}…` : 'Update'}
          </button>
          <button className="btn" onClick={() => setHidden(up.latest!.version)}>
            Later
          </button>
        </div>
      )}
    </>
  );
}
