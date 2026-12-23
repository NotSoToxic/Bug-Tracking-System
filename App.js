import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Folder, FolderCog,
  LogOut, Menu, Pencil, Plus, Search, Signal, Ticket, UserRound, Users, X
} from 'lucide-react';
import { AppName, Editor, Login, priorities, statuses, ticketCode } from './forms.js';

const Workspace = createContext(null);

async function api(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== 'login') location.reload();
    throw new Error(data.error);
  }
  return data;
}

function Avatar({ user }) {
  const initials = user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('');
  return <span aria-hidden="true" className={'avatar color-' + (user.id % 6)}>{initials.toUpperCase()}</span>;
}

function ProjectMark({ id }) {
  return <span className={'project-mark color-' + (id % 6)} />;
}

function Sidebar({ open, close, logout }) {
  const { user, projects, page, go, edit, admin } = useContext(Workspace);

  function link(key, icon, label) {
    return <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
      {icon}<span className="truncate">{label}</span>
    </button>;
  }

  return <>
    {open && <button className="shade" aria-label="Close navigation" onClick={close} />}
    <aside className={open ? 'visible' : ''}>
      <div className="row"><AppName />
        <button className="mobile icon" aria-label="Close menu" onClick={close}><X /></button>
      </div>
      <nav>
        <h3>Workspace</h3>
        {link('All tickets', <Ticket />, 'All tickets')}
        {link('My tickets', <UserRound />, 'My tickets')}
        {link('Team', <Users />, 'Team')}
        <div className="section-title row">
          <h3>Projects</h3>
          {admin && <button className="icon" aria-label="New project" title="New project" onClick={() => edit('projects')}><Plus /></button>}
        </div>
        {projects.map(p => link(p.id, <ProjectMark id={p.id} />, p.name))}
        {link('Projects', <FolderCog />, admin ? 'Manage projects' : 'View projects')}
      </nav>
      <div className="account">
        <Avatar user={user} />
        <div><b className="truncate">{user.name}</b><small>{user.role}</small></div>
        <button className="icon" title="Sign out" aria-label="Sign out" onClick={logout}><LogOut /></button>
      </div>
    </aside>
  </>;
}

function Filter({ icon, label, value, display, onChange, children }) {
  return <div className={'filter outline' + (value ? ' active' : '')}>
    {icon}<span className="truncate">{display || value || label}</span><ChevronDown />
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">All {label === 'Priority' ? 'priorities' : label.toLowerCase() + 's'}</option>
      {children}
    </select>
  </div>;
}

function Priority({ value }) {
  return <span className="priority">
    <span className={'bars ' + value}><i /><i /><i /></span>{value}
  </span>;
}

function timeAgo(timestamp) {
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return Math.floor(minutes / 1440) + 'd ago';
}

function TicketRow({ ticket }) {
  const { users, projects, edit } = useContext(Workspace);
  const person = users.find(user => user.id === ticket.assigneeId);
  const project = projects.find(p => p.id === ticket.projectId);
  const open = () => edit('tickets', ticket);
  return <tr onClick={open}>
    <td className="subject">
      <button className="text-link">{ticket.title}</button>
      <small>{ticketCode(ticket.id)}<span>·</span>{project?.name}</small>
    </td>
    <td><span className={'status ' + ticket.status.toLowerCase().replace(' ', '-')}>{ticket.status}</span></td>
    <td><Priority value={ticket.priority} /></td>
    <td>{person
      ? <div className="person"><Avatar user={person} /><span className="truncate">{person.name}</span></div>
      : <span className="muted">Unassigned</span>}
    </td>
    <td className="updated" title={new Date(ticket.updatedAt).toLocaleString()}>{timeAgo(ticket.updatedAt)}</td>
    <td className="actions"><button className="icon" aria-label={'Edit ' + ticketCode(ticket.id)}><Pencil /></button></td>
  </tr>;
}

function Pagination({ page, size, total, onChange }) {
  const pages = Math.ceil(total / size);
  const first = Math.max(1, Math.min(page - 1, pages - 2));
  const numbers = Array.from({ length: Math.min(3, pages) }, (_, i) => first + i);
  return <div className="pagination row">
    <span>Showing {(page - 1) * size + 1}–{Math.min(page * size, total)} of {total} {total === 1 ? 'ticket' : 'tickets'}</span>
    {pages > 1 && <div>
      <button disabled={page === 1} aria-label="Previous page" onClick={() => onChange(page - 1)}><ChevronLeft /></button>
      {numbers.map(n => <button key={n} aria-current={page === n ? 'page' : undefined} onClick={() => onChange(n)}>{n}</button>)}
      <button disabled={page === pages} aria-label="Next page" onClick={() => onChange(page + 1)}><ChevronRight /></button>
    </div>}
  </div>;
}

function Tickets({ project }) {
  const { tickets, user, users, projects, page, admin, edit } = useContext(Workspace);
  const [filters, setFilters] = useState({});
  const [current, setCurrent] = useState(1);
  const [newest, setNewest] = useState(true);
  const search = useRef(null);
  const mine = page === 'My tickets';
  const { query = '', status = 'All', priority = '', assigneeId = '', projectId = '' } = filters;
  const size = 8;

  useEffect(() => {
    function focusSearch(event) {
      if (event.key === '/' && !document.querySelector('dialog') && document.activeElement !== search.current) {
        event.preventDefault();
        search.current.focus();
      }
    }
    document.addEventListener('keydown', focusSearch);
    return () => document.removeEventListener('keydown', focusSearch);
  }, []);

  function filter(key, value) {
    setFilters(key ? { ...filters, [key]: value } : {});
    setCurrent(1);
  }

  const results = tickets.filter(ticket => {
    const text = [ticketCode(ticket.id), ticket.title, ticket.description].join(' ').toLowerCase();
    return text.includes(query.trim().toLowerCase())
      && (!mine || ticket.assigneeId === user.id)
      && (!project || ticket.projectId === project.id)
      && (!projectId || String(ticket.projectId) === projectId)
      && (!priority || ticket.priority === priority)
      && (!assigneeId || String(ticket.assigneeId) === assigneeId);
  });
  const matching = tab => results.filter(t => tab === 'All' || t.status === tab);
  const visible = matching(status);
  if (!newest) visible.reverse();
  const number = Math.min(current, Math.ceil(visible.length / size) || 1);
  const filtered = query || projectId || priority || assigneeId || status !== 'All';

  return <>
    <div className="row heading">
      <h1>{project ? project.name : page}</h1>
      {projects.length > 0
        ? <button className="primary" onClick={() => edit('tickets', {
          projectId: project?.id || projectId || projects[0].id,
          assigneeId: mine ? user.id : assigneeId === 'null' ? '' : assigneeId,
          priority, status: status === 'All' ? 'Open' : status
        })}><Plus /> New ticket</button>
        : admin && <button className="primary" onClick={() => edit('projects')}><Plus /> New project</button>}
    </div>
    <div className="tabs" aria-label="Filter by status">
      {['All', ...statuses].map(tab => <button key={tab} aria-pressed={tab === status}
        onClick={() => filter('status', tab)}>{tab}<span>{matching(tab).length}</span></button>)}
    </div>
    <div className="toolbar">
      <div className="search">
        <Search />
        <input ref={search} aria-label="Search tickets" placeholder="Search tickets..." value={query}
          onChange={event => filter('query', event.target.value)} />
        {query ? <button className="icon" aria-label="Clear search" onClick={() => filter('query', '')}><X /></button> : <kbd>/</kbd>}
      </div>
      <div className="filters">
        {filtered && <button className="clear" onClick={() => filter()}>Reset</button>}
        {!project && <Filter label="Project" icon={<Folder />} value={projectId}
          display={projects.find(p => p.id === Number(projectId))?.name} onChange={v => filter('projectId', v)}>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Filter>}
        <Filter label="Priority" icon={<Signal />} value={priority} onChange={v => filter('priority', v)}>
          {priorities.map(p => <option key={p}>{p}</option>)}
        </Filter>
        {!mine && <Filter label="Assignee" icon={<UserRound />} value={assigneeId}
          display={assigneeId === 'null' ? 'Unassigned' : users.find(u => u.id === Number(assigneeId))?.name}
          onChange={v => filter('assigneeId', v)}>
          <option value="null">Unassigned</option>
          {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Filter>}
      </div>
    </div>

    {visible.length ? <>
      <div className="table-wrap">
        <table className="tickets">
          <thead><tr>
            <th>Ticket</th><th>Status</th><th>Priority</th><th>Assignee</th>
            <th aria-sort={newest ? 'descending' : 'ascending'}>
              <button onClick={() => { setNewest(!newest); setCurrent(1); }}>Updated {newest ? <ArrowDown /> : <ArrowUp />}</button>
            </th>
            <th aria-label="Actions" />
          </tr></thead>
          <tbody>{visible.slice((number - 1) * size, number * size).map(t => <TicketRow key={t.id} ticket={t} />)}</tbody>
        </table>
      </div>
      <Pagination page={number} size={size} total={visible.length} onChange={setCurrent} />
    </> : <div className="empty">
      <Ticket size={26} />
      <h2>{filtered ? 'No matching tickets' : mine ? 'No tickets assigned to you' : 'No tickets yet'}</h2>
      {filtered ? <button className="clear" onClick={() => filter()}>Clear filters</button>
        : !projects.length && <p>{admin ? 'Create a project to start tracking tickets.' : 'An admin needs to create the first project.'}</p>}
    </div>}
  </>;
}

function Directory() {
  const { page, projects, users, tickets, edit, admin, go } = useContext(Workspace);
  const team = page === 'Team';
  const type = team ? 'users' : 'projects';
  const items = team ? users : projects;
  return <>
    <div className="row heading">
      <h1>{page}</h1>
      {admin && <button className="primary" onClick={() => edit(type)}><Plus /> {team ? 'Add member' : 'New project'}</button>}
    </div>
    {items.length ? <div className="table-wrap directory">
      <table>
        <thead><tr>
          <th>{team ? 'Name' : 'Project'}</th><th>{team ? 'Role' : 'Description'}</th>
          <th>{team ? 'Assigned tickets' : 'Tickets'}</th>{admin && <th aria-label="Actions" />}
        </tr></thead>
        <tbody>{items.map(item => <tr key={item.id}>
          <td>{team ? <div className="person"><Avatar user={item} />
            <div><b>{item.name}</b><small>{item.email}</small></div>
          </div> : <button className="text-link" onClick={() => go(item.id)}><ProjectMark id={item.id} />{item.name}</button>}</td>
          <td>{team ? item.role : item.description || '—'}</td>
          <td>{tickets.filter(t => (team ? t.assigneeId : t.projectId) === item.id).length}</td>
          {admin && <td className="actions"><button className="icon" aria-label={'Edit ' + item.name} onClick={() => edit(type, item)}><Pencil /></button></td>}
        </tr>)}</tbody>
      </table>
    </div> : <div className="empty">No projects yet.</div>}
  </>;
}

function App() {
  const [session, setSession] = useState(null);
  const [data, setData] = useState(null);
  const [page, setPage] = useState('All tickets');
  const [sidebar, setSidebar] = useState(false);
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    const [users, projects, tickets] = await Promise.all([api('users'), api('projects'), api('tickets')]);
    setData({ users, projects, tickets });
  }

  async function start() {
    const info = await api('session');
    if (info.demo && location.hash === '#demo') {
      history.replaceState(null, '', '/');
      // If the demo admin changed their password, fall back to the sign-in form.
      if (!info.user) {
        info.user = await api('login', 'POST', { email: 'alex@example.com', password: 'tracker123' }).catch(() => null);
      }
    }
    setSession(info);
    if (info.user) await refresh();
  }

  useEffect(() => { start().catch(err => setError(err.message)); }, []);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timeout);
  }, [notice]);

  async function login(values) {
    const user = await api(session.setup ? 'setup' : 'login', 'POST', values);
    await refresh();
    setSession({ ...session, user, setup: false });
  }

  async function logout() {
    await api('logout', 'POST', {});
    location.reload();
  }

  function go(next) {
    setPage(next);
    setSidebar(false);
  }

  function edit(type, item = {}) {
    setSidebar(false);
    setNotice('');
    setEditor({ type, item });
  }

  async function save(method, values) {
    const { type, item } = editor;
    const path = item.id ? type + '/' + item.id : type;
    const saved = await api(path, method, method === 'DELETE' ? undefined : values);
    await refresh();
    setEditor(null);
    const label = type === 'tickets' ? ticketCode(saved?.id || item.id) : type === 'projects' ? 'Project' : 'Member';
    const action = { POST: ' created', PUT: ' updated', DELETE: ' deleted' }[method];
    const email = {
      accepted: 'EmailJS accepted the notification.',
      disabled: 'Assignment email is off.',
      failed: 'Email unconfirmed. Check with the assignee.'
    }[saved?.assignmentEmail];
    setNotice(label + action + (email ? '. ' + email : ''));
  }

  if (error) return <div className="empty" role="alert">{error}<button className="clear" onClick={() => location.reload()}>Retry</button></div>;
  if (session && !session.user) return <Login session={session} onLogin={login} />;
  if (!data) return <div className="empty">Loading…</div>;

  const user = data.users.find(u => u.id === session.user.id);
  const project = data.projects.find(p => p.id === page);
  return <Workspace.Provider value={{ ...data, user, admin: user.role === 'Admin', page, go, edit }}>
    <Sidebar open={sidebar} close={() => setSidebar(false)} logout={() => logout().catch(err => setError(err.message))} />
    <header className="mobile"><AppName /><button className="icon" aria-label="Open menu" onClick={() => setSidebar(true)}><Menu /></button></header>
    <main className="content">
      {page === 'Team' || page === 'Projects' ? <Directory /> : <Tickets key={page} project={project} />}
    </main>
    {editor && <Editor {...editor} {...data} user={user} onSave={save} onClose={() => setEditor(null)} />}
    {notice && <div role="status">{notice}</div>}
  </Workspace.Provider>;
}

createRoot(document.getElementById('root')).render(<App />);
