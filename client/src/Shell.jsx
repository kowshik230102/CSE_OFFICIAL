import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, Bell, BookOpen, CalendarDays, CalendarRange, CheckSquare, ClipboardList, DatabaseBackup, FileText, GraduationCap, History,
  Inbox, LayoutDashboard, LogOut, Megaphone, Menu, MessageSquare, MessagesSquare, NotebookPen, School, Settings as SettingsIcon,
  ShieldCheck, Table2, UserCog, UserRound, Users as UsersIcon, BarChart3, Clock, Wand2,
} from 'lucide-react';
import { useAuth, can } from './auth.jsx';
import { api, onEvent, ROLE_LABELS } from './lib.js';

function navFor(user, counts) {
  const c = p => can(user, p);
  const r = user.role;
  const groups = [];
  const main = [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }];
  if (r === 'TEACHER') main.push({ to: '/teacher/classes', label: 'My classes', icon: Clock }, { to: '/courses', label: 'My courses', icon: BookOpen });
  if (r === 'STUDENT') {
    main.push({ to: '/student/classes', label: 'My classes', icon: Clock }, { to: '/courses', label: 'My courses', icon: BookOpen },
      { to: '/student/attendance', label: 'My attendance', icon: CheckSquare }, { to: '/student/assessment', label: 'My assessment', icon: NotebookPen },
      { to: '/student/profile', label: 'My record', icon: UserRound });
    if (c('reports.own')) main.push({ to: '/reports', label: 'My progress', icon: BarChart3 });
  }
  if (r !== 'STAFF') main.push({ to: '/rooms', label: 'Messages', icon: MessagesSquare, count: counts.chatUnread });
  main.push({ to: '/notifications', label: 'Notifications', icon: Bell, count: counts.unread }, { to: '/notices', label: 'Notice board', icon: Megaphone });
  groups.push({ title: null, items: main });

  const academic = [];
  academic.push({ to: '/routine', label: 'Class routine', icon: Table2 });
  if (c('routine.manage')) academic.push({ to: '/routine/builder', label: 'Routine builder', icon: Wand2 });
  academic.push({ to: '/routines/exam', label: 'Exam routine', icon: ClipboardList }, { to: '/calendar', label: 'Academic calendar', icon: CalendarDays });
  if (c('sessions.view') && r !== 'STUDENT') academic.push({ to: '/sessions', label: 'Sessions & semesters', icon: CalendarRange });
  if (r === 'ADMIN') academic.push({ to: '/courses', label: 'Courses', icon: BookOpen });
  academic.push({ to: '/syllabus', label: 'Syllabus', icon: FileText }, { to: '/teachers', label: 'Teachers', icon: School });
  if (c('students.view')) academic.push({ to: '/students', label: 'Students', icon: GraduationCap });
  if (c('corrections.review')) academic.push({ to: '/students/corrections', label: 'Correction requests', icon: UserCog });
  if (r === 'TEACHER') academic.push({ to: '/teacher/bookings', label: 'Private bookings', icon: CalendarDays });
  if (c('reports.view')) academic.push({ to: '/reports', label: 'Reports', icon: BarChart3 });
  groups.push({ title: 'Academic', items: academic });

  if (r === 'ADMIN') {
    groups.push({
      title: 'Administration', items: [
        { to: '/admin/approvals', label: 'Approval center', icon: ShieldCheck, count: counts.approvals },
        { to: '/admin/teachers', label: 'Teacher sync', icon: School },
        { to: '/admin/users', label: 'Users', icon: UsersIcon },
        { to: '/admin/settings', label: 'Settings', icon: SettingsIcon },
        { to: '/admin/audit', label: 'Audit trail', icon: History },
        { to: '/admin/monitoring', label: 'Monitoring', icon: Activity },
        { to: '/admin/backups', label: 'Backups', icon: DatabaseBackup },
        { to: '/admin/feedback', label: 'Feedback inbox', icon: Inbox },
      ],
    });
  }
  groups.push({ title: 'Account', items: [{ to: '/profile', label: 'Profile & alerts', icon: UserRound }, ...(r !== 'ADMIN' ? [{ to: '/feedback', label: 'Feedback', icon: MessageSquare }] : [])] });
  return groups;
}

export default function Shell() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({ unread: 0, chatUnread: 0, approvals: 0 });
  const [online, setOnline] = useState(navigator.onLine);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    let alive = true;
    const load = () => {
      api.get('/api/notifications/counts').then(c => alive && setCounts(s => ({ ...s, unread: c.unread || 0, chatUnread: c.chatUnread || 0 }))).catch(() => {});
      if (user.role === 'ADMIN') api.get('/api/approvals').then(a => alive && setCounts(s => ({ ...s, approvals: Object.values(a).reduce((n, x) => n + (Array.isArray(x) ? x.length : 0), 0) }))).catch(() => {});
    };
    load();
    const t = setInterval(load, 60000);
    const offs = ['notification', 'chat-message', 'chat-update'].map(n => onEvent(n, load));
    window.addEventListener('counts:refresh', load);
    return () => { alive = false; clearInterval(t); offs.forEach(f => f()); window.removeEventListener('counts:refresh', load); };
  }, [user.role, location.pathname]);
  useEffect(() => {
    const up = () => setOnline(true); const down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    const onMsg = e => { if (e.data && e.data.type === 'navigate' && e.data.link) navigate(e.data.link); };
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', onMsg);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); if (navigator.serviceWorker) navigator.serviceWorker.removeEventListener('message', onMsg); };
  }, [navigate]);

  const groups = navFor(user, counts);
  const initials = (user.display_name || user.username).split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="app">
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand">
          <img src="/icons/icon.svg" alt="" />
          <div><strong>CSE Academic Portal</strong><span>Dept. of CSE, PUST</span></div>
        </div>
        <nav className="nav">
          {groups.map((g, i) => (
            <div className="nav-group" key={i}>
              {g.title && <div className="nav-group-title">{g.title}</div>}
              {g.items.map(it => (
                <NavLink key={it.to + it.label} to={it.to} end={it.end || it.to === '/routine' || it.to === '/students'}>
                  <it.icon size={17} /> <span>{it.label}</span>{it.count ? <span className="count">{it.count > 99 ? '99+' : it.count}</span> : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">Signed in as <b>{user.username}</b> ({ROLE_LABELS[user.role]})</div>
      </aside>
      <div className={`scrim ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <div className="main">
        {!online && <div className="offline-bar">You are offline. Changes cannot be saved until the connection returns.</div>}
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(o => !o)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="spacer" />
          <button className="icon-btn bell" onClick={() => navigate('/notifications')} aria-label={`Notifications (${counts.unread} unread)`}>
            <Bell size={19} />{counts.unread > 0 && <span className="dot">{counts.unread > 99 ? '99+' : counts.unread}</span>}
          </button>
          <div className="user-chip">
            <div className="avatar" aria-hidden="true">{initials}</div>
            <div className="name"><div><b>{user.display_name}</b></div><div className="muted small">{ROLE_LABELS[user.role]}</div></div>
          </div>
          <button className="icon-btn" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={18} /></button>
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}
