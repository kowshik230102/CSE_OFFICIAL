import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { labelOf, toneOf } from './lib.js';

// ------------------------------------------------------------------ data loading
/** Runs an async loader; keeps the previous data while reloading. */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ loading: true, data: undefined, error: null });
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => {
    const my = ++seq.current;
    setState(s => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      if (my === seq.current) setState({ loading: false, data, error: null });
      return data;
    } catch (error) {
      if (my === seq.current) setState(s => ({ loading: false, data: s.data, error }));
      return undefined;
    }
  }, deps);
  useEffect(() => { run(); }, [run]);
  const setData = useCallback(d => setState(s => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })), []);
  return { ...state, reload: run, setData };
}

/** Renders loading / error states, then children(data). */
export function Async({ state, children, empty }) {
  if (state.error && state.data === undefined) return <ErrorBox error={state.error} onRetry={state.reload} />;
  if (state.data === undefined) return <Loading />;
  if (empty && (Array.isArray(state.data) ? !state.data.length : !state.data)) return <Empty>{empty}</Empty>;
  return children(state.data);
}

// ------------------------------------------------------------------ toasts
const ToastContext = createContext(null);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const remove = id => setItems(xs => xs.filter(x => x.id !== id));
  const push = useCallback((tone, text) => {
    const id = Math.random().toString(36).slice(2);
    setItems(xs => [...xs.slice(-3), { id, tone, text }]);
    setTimeout(() => remove(id), tone === 'error' ? 7000 : 4000);
  }, []);
  const api = useRef({ success: t => push('success', t), error: t => push('error', t), info: t => push('info', t) });
  return (
    <ToastContext.Provider value={api.current}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {t.tone === 'success' ? <CheckCircle2 size={18} /> : t.tone === 'error' ? <XCircle size={18} /> : <Info size={18} />}
            <span>{t.text}</span>
            <button className="icon-btn" onClick={() => remove(t.id)} aria-label="Dismiss"><X size={16} /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

/** Wraps an async action: busy flag + error toast + optional success toast. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, success) => {
    setBusy(true);
    try {
      const r = await fn();
      if (success) toast.success(typeof success === 'function' ? success(r) : success);
      return r;
    } catch (e) {
      toast.error(e.message || 'Something went wrong.');
      return undefined;
    } finally { setBusy(false); }
  }, [toast]);
  return [run, busy];
}

// ------------------------------------------------------------------ dialogs
const DialogContext = createContext(null);
export function DialogProvider({ children }) {
  const [dlg, setDlg] = useState(null);
  const [text, setText] = useState('');
  const open = useCallback(opts => new Promise(resolve => { setText(opts.defaultValue || ''); setDlg({ ...opts, resolve }); }), []);
  const close = v => { if (dlg) dlg.resolve(v); setDlg(null); };
  const needsText = dlg && dlg.input;
  const valid = !needsText || ((!dlg.required || text.trim()) && (!dlg.match || text.trim() === dlg.match));
  return (
    <DialogContext.Provider value={open}>
      {children}
      {dlg && (
        <Modal title={dlg.title} onClose={() => close(needsText ? null : false)} small
          footer={<>
            <Button variant="secondary" onClick={() => close(needsText ? null : false)}>Cancel</Button>
            <Button variant={dlg.danger ? 'danger' : 'primary'} disabled={!valid} onClick={() => close(needsText ? text.trim() : true)}>{dlg.confirmLabel || 'Confirm'}</Button>
          </>}>
          {dlg.message && <p className="pre-line">{dlg.message}</p>}
          {needsText && (
            <Field label={dlg.input} hint={dlg.match ? `Type ${dlg.match} to confirm.` : undefined}>
              {dlg.multiline
                ? <textarea rows={3} value={text} onChange={e => setText(e.target.value)} autoFocus placeholder={dlg.placeholder} />
                : <input value={text} onChange={e => setText(e.target.value)} autoFocus placeholder={dlg.placeholder}
                  onKeyDown={e => { if (e.key === 'Enter' && valid) close(text.trim()); }} />}
            </Field>
          )}
        </Modal>
      )}
    </DialogContext.Provider>
  );
}
/** confirm({title, message, danger}) → true/false; with {input: 'Reason'} → text or null. */
export const useDialog = () => useContext(DialogContext);

export function Modal({ title, children, footer, onClose, wide, small }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose && onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className={`modal ${wide ? 'modal-wide' : ''} ${small ? 'modal-small' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          {onClose && <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ building blocks
export function Page({ title, subtitle, actions, children, back }) {
  useEffect(() => { document.title = `${title} · CSE Portal`; }, [title]);
  return (
    <div className="page">
      <div className="page-head">
        <div>
          {back && <Link className="back-link" to={back.to}>← {back.label}</Link>}
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Card({ title, actions, children, className = '', pad = true }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && <div className="card-head">{title && <h2>{title}</h2>}{actions && <div className="card-actions">{actions}</div>}</div>}
      <div className={pad ? 'card-body' : ''}>{children}</div>
    </section>
  );
}

export function Button({ variant = 'primary', size, busy, icon: Icon, children, className = '', type = 'button', ...rest }) {
  return (
    <button type={type} className={`btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${className}`} disabled={busy || rest.disabled} {...rest}>
      {busy ? <Loader2 size={16} className="spin" /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  );
}

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <label className={`field ${error ? 'has-error' : ''} ${className}`}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Badge({ tone = 'gray', children, title }) {
  return <span className={`badge tone-${tone}`} title={title}>{children}</span>;
}
export function StatusBadge({ status, label }) {
  if (!status) return null;
  return <Badge tone={toneOf(status)}>{label || labelOf(status)}</Badge>;
}

export function Notice({ tone = 'info', title, children }) {
  const Icon = tone === 'warning' || tone === 'error' ? AlertTriangle : tone === 'success' ? CheckCircle2 : Info;
  return (
    <div className={`notice notice-${tone}`}>
      <Icon size={18} />
      <div>{title && <strong>{title}</strong>}{children && <div>{children}</div>}</div>
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <Notice tone="error" title={error.status === 403 ? 'Not allowed' : error.status === 404 ? 'Not found' : 'Could not load'}>
      {error.message}
      {onRetry && error.status !== 403 && error.status !== 404 && <div><button className="link-btn" onClick={onRetry}>Try again</button></div>}
    </Notice>
  );
}

export const Loading = ({ text = 'Loading…' }) => <div className="loading"><Loader2 size={18} className="spin" /> {text}</div>;
export const Empty = ({ children }) => <div className="empty">{children}</div>;

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.filter(Boolean).map(t => (
        <button key={t.key} role="tab" aria-selected={value === t.key} className={`tab ${value === t.key ? 'active' : ''}`} onClick={() => onChange(t.key)}>
          {t.label}{t.count ? <span className="tab-count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** columns: [{ key, label, render(row), className, nowrap }] */
export function Table({ columns, rows, rowKey = 'id', empty = 'Nothing to show.', onRowClick, rowClass, dense, footer }) {
  if (!rows || !rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="table-wrap">
      <table className={`data ${dense ? 'dense' : ''}`}>
        <thead><tr>{columns.map(c => <th key={c.key} className={c.className}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={typeof rowKey === 'function' ? rowKey(r, i) : r[rowKey] ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={onRowClick ? e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onRowClick(r); } } : undefined}
              className={`${onRowClick ? 'clickable' : ''} ${rowClass ? rowClass(r) || '' : ''}`}>
              {columns.map(c => <td key={c.key} className={`${c.className || ''} ${c.nowrap ? 'nowrap' : ''}`}>{c.render ? c.render(r, i) : r[c.key] ?? '—'}</td>)}
            </tr>
          ))}
        </tbody>
        {footer}
      </table>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <div className="pager muted">{total} record{total === 1 ? '' : 's'}</div>;
  return (
    <div className="pager">
      <span className="muted">{total} records · page {page} of {pages}</span>
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
    </div>
  );
}

export function Stat({ label, value, hint, to, tone }) {
  const body = (<><div className="stat-value">{value ?? '—'}</div><div className="stat-label">{label}</div>{hint && <div className="stat-hint">{hint}</div>}</>);
  return to ? <Link to={to} className={`stat ${tone ? `stat-${tone}` : ''}`}>{body}</Link> : <div className={`stat ${tone ? `stat-${tone}` : ''}`}>{body}</div>;
}

export function KV({ items }) {
  return (
    <dl className="kv">
      {items.filter(Boolean).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v === null || v === undefined || v === '' ? '—' : v}</dd></div>)}
    </dl>
  );
}

/** Simple controlled form state with server-side field errors. */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const set = (k, v) => { setValues(s => ({ ...s, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };
  const bind = k => ({ value: values[k] ?? '', onChange: e => set(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value) });
  return { values, setValues, set, bind, errors, setErrors };
}

/** Runs fn; on a validation error, shows field errors on the form. */
export function useSubmit(form) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const submit = useCallback(async (fn, success) => {
    setBusy(true);
    try {
      const r = await fn();
      if (success) toast.success(success);
      return r;
    } catch (e) {
      if (e.fields && Object.keys(e.fields).length && form) form.setErrors(e.fields);
      toast.error(e.message || 'Something went wrong.');
      return undefined;
    } finally { setBusy(false); }
  }, [toast, form]);
  return [submit, busy];
}
