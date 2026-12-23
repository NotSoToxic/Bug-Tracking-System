import { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';

export const statuses = ['Open', 'In progress', 'In review', 'Closed'];
export const priorities = ['High', 'Medium', 'Low'];
export const ticketCode = id => 'BUG-' + String(id).padStart(3, '0');

export function AppName() {
  return <div className="app-name">Bug Tracking System</div>;
}

function AccountFields({ item = {}, includeName, demo }) {
  return <>
    {includeName && <label>Full name
      <input name="name" required maxLength={60} autoComplete="name" defaultValue={item.name} />
    </label>}
    <label>Email address
      <input name="email" type="email" required maxLength={254} autoComplete="username"
        defaultValue={demo ? 'alex@example.com' : item.email} />
    </label>
    <label>{item.id ? 'New password' : 'Password'}
      <input name="password" type="password" required={!item.id} minLength={8} maxLength={128}
        autoComplete={includeName ? 'new-password' : 'current-password'} defaultValue={demo ? 'tracker123' : ''}
        placeholder={item.id ? 'Leave blank to keep current password' : 'At least 8 characters'} />
    </label>
  </>;
}

export function Login({ session, onLogin }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { setup, demo } = session;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await onLogin(Object.fromEntries(new FormData(event.currentTarget)));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return <main className="login">
    <form onSubmit={submit}>
      <AppName />
      <h1>{setup ? 'Create your admin account' : 'Sign in'}</h1>
      {setup && <p>Set up your workspace. You can add teammates after you sign in.</p>}
      {demo && <p>The demo admin details are filled in. Sample accounts use the password <b>tracker123</b>.</p>}
      <AccountFields includeName={setup} demo={demo} />
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{setup ? 'Create account' : 'Sign in'}</button>
    </form>
  </main>;
}

function Description({ item, ticket }) {
  return <label>Description
    <textarea name="description" defaultValue={item.description} rows={4} maxLength={ticket ? 4000 : 1000}
      placeholder={ticket ? 'What happened? How can someone reproduce it?' : 'What is this project for?'} />
  </label>;
}

function TicketFields({ item, projects, users }) {
  return <>
    <label>Title
      <input name="title" required maxLength={150} defaultValue={item.title} placeholder="Briefly describe the issue" />
    </label>
    <Description item={item} ticket />
    <div className="field-grid">
      <label>Project
        <select name="projectId" required defaultValue={item.projectId || ''}>
          <option value="" disabled>Select a project</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label>Assignee
        <select name="assigneeId" defaultValue={item.assigneeId || ''}>
          <option value="">Unassigned</option>
          {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </label>
      <label>Status
        <select name="status" defaultValue={item.status || 'Open'}>
          {statuses.map(status => <option key={status}>{status}</option>)}
        </select>
      </label>
      <label>Priority
        <select name="priority" defaultValue={item.priority || 'Medium'}>
          {priorities.map(priority => <option key={priority}>{priority}</option>)}
        </select>
      </label>
    </div>
  </>;
}

export function Editor({ type, item, projects, users, user, onClose, onSave }) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const editing = Boolean(item.id);
  const self = type === 'users' && item.id === user.id;
  const name = { tickets: 'ticket', projects: 'project', users: 'member' }[type];
  const action = editing ? 'Edit' : type === 'users' ? 'Add' : 'New';

  useEffect(() => { dialog.current.showModal(); }, []);

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      await onSave(deleting ? 'DELETE' : editing ? 'PUT' : 'POST', values);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function cancel() {
    if (!deleting) return onClose();
    setError('');
    setDeleting(false);
  }

  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={onClose}>
    <form onSubmit={submit}>
      <div className="row">
        <h2 id="dialog-title">{deleting ? 'Delete' : action} {name}{editing && type === 'tickets' && ' · ' + ticketCode(item.id)}</h2>
        <button className="icon" aria-label="Close" type="button" onClick={onClose}><X /></button>
      </div>
      {deleting && <p>Delete <b>{item.title || item.name}</b>? This cannot be undone.
        {type === 'users' && ' Their tickets will become unassigned.'}</p>}
      <fieldset hidden={deleting} disabled={deleting}>
        {type === 'tickets' && <TicketFields item={item} projects={projects} users={users} />}
        {type === 'projects' && <>
          <label>Project name<input required name="name" maxLength={60} defaultValue={item.name} /></label>
          <Description item={item} />
        </>}
        {type === 'users' && <>
          <AccountFields item={item} includeName />
          <label>Role
            <select name="role" defaultValue={item.role || 'Member'}>
              {!self && <option>Member</option>}
              <option>Admin</option>
            </select>
          </label>
        </>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <footer>
        {editing && !deleting && !self && user.role === 'Admin' &&
          <button type="button" className="remove" onClick={() => { setError(''); setDeleting(true); }}>
            <Trash2 /> Delete
          </button>}
        <button type="button" className="outline" onClick={cancel}>Cancel</button>
        <button className={deleting ? 'danger' : 'primary'} disabled={busy}>
          {deleting ? 'Delete ' + name : editing ? 'Save changes' : type === 'users' ? 'Add member' : 'Create ' + name}
        </button>
      </footer>
    </form>
  </dialog>;
}
