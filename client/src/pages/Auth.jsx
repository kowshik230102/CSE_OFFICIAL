import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { mayOpen } from '../access.js';
import { useAuth } from '../auth.jsx';
import { api } from '../lib.js';
import { Button, Field, Notice } from '../ui.jsx';

function AuthCard({ title, subtitle, children }) {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand-row">
          <img src="/icons/icon.svg" alt="" />
          <div><strong>CSE Academic Portal</strong><div className="muted small">Department of CSE, Pabna University of Science and Technology</div></div>
        </div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}

export function Login({ from }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const user = await login(username.trim(), password);
      // Return to the page that was open (for example after a session expired), unless it belongs to another role.
      const back = from && from !== '/login' && mayOpen(user, from.split('?')[0]);
      navigate(back ? from : '/', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthCard title="Sign in" subtitle="Students sign in with their roll number. Teachers and staff use the username given by the department office.">
      {error && <Notice tone="error">{error}</Notice>}
      <form onSubmit={submit}>
        <Field label="Username or roll number"><input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" autoFocus required /></Field>
        <Field label="Password"><input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
        <Button type="submit" busy={busy}>Sign in</Button>
        <Link to="/forgot" className="small">Forgot your password?</Link>
      </form>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const [username, setUsername] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError(null);
    try { setResult(await api.post('/api/auth/forgot', { username: username.trim() })); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthCard title="Reset password" subtitle="If your account has an e-mail address, a reset link will be sent to it.">
      {error && <Notice tone="error">{error}</Notice>}
      {result ? (
        <>
          <Notice tone={result.emailAvailable === false ? 'warning' : 'success'}>
            {result.emailAvailable === false ? 'E-mail is not configured on this server. Please ask the department Admin to reset your password.' : result.message}
          </Notice>
          <Link to="/">Back to sign in</Link>
        </>
      ) : (
        <form onSubmit={submit}>
          <Field label="Username or roll number"><input value={username} onChange={e => setUsername(e.target.value)} required autoFocus /></Field>
          <Button type="submit" busy={busy}>Send reset link</Button>
          <Link to="/" className="small">Back to sign in</Link>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setError(null);
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try { await api.post('/api/auth/reset', { token: params.get('token'), password }); setDone(true); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthCard title="Choose a new password">
      {error && <Notice tone="error">{error}</Notice>}
      {done ? (<><Notice tone="success">Your password was changed. You can sign in now.</Notice><Link to="/">Sign in</Link></>) : (
        <form onSubmit={submit}>
          <Field label="New password" hint="At least 8 characters with letters and digits."><input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" required /></Field>
          <Field label="Repeat the new password"><input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required /></Field>
          <Button type="submit" busy={busy}>Save password</Button>
        </form>
      )}
    </AuthCard>
  );
}

/** Password change; `forced` = first sign-in with a temporary password. */
export function ChangePassword({ forced, onDone }) {
  const { setUser, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async e => {
    e.preventDefault(); setError(null); setFieldErrors({});
    if (next !== confirm) { setFieldErrors({ confirm: 'The two passwords do not match.' }); return; }
    setBusy(true);
    try {
      const r = await api.post('/api/auth/change-password', { current, next });
      setDone(true); setCurrent(''); setNext(''); setConfirm('');
      if (forced) setUser(r.user);
      if (onDone) onDone();
    } catch (err) { setError(err.message); setFieldErrors(err.fields || {}); } finally { setBusy(false); }
  };
  const form = (
    <form onSubmit={submit} className={forced ? '' : 'stack'}>
      {error && <Notice tone="error">{error}</Notice>}
      {done && !forced && <Notice tone="success">Password changed. Other devices were signed out.</Notice>}
      <Field label={forced ? 'Temporary password' : 'Current password'} error={fieldErrors.current}><input type="password" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" required /></Field>
      <Field label="New password" error={fieldErrors.password || fieldErrors.next} hint="At least 8 characters, with letters and digits, not containing your username."><input type="password" value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" required /></Field>
      <Field label="Repeat the new password" error={fieldErrors.confirm}><input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required /></Field>
      <div className="row"><Button type="submit" busy={busy}>Change password</Button>{forced && <button type="button" className="link-btn" onClick={logout}>Sign out</button>}</div>
    </form>
  );
  if (!forced) return form;
  return <AuthCard title="Change your temporary password" subtitle="For security, choose your own password before continuing.">{form}</AuthCard>;
}
