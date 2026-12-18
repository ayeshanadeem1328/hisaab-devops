import { useCallback, useEffect, useState } from 'react';
import { api, rupees } from './api.js';
import GroupView from './components/GroupView.jsx';

export default function App() {
  const [groups, setGroups] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const [version, setVersion] = useState(null);

  const loadGroups = useCallback(async () => {
    try {
      const list = await api.groups();
      setGroups(list);
      setActiveId((cur) => cur ?? list[0]?.id ?? null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadGroups();
    api.version().then(setVersion).catch(() => setVersion(null));
  }, [loadGroups]);

  async function createGroup(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const g = await api.createGroup(newName);
      setNewName('');
      setError('');
      await loadGroups();
      setActiveId(g.id);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-ur" lang="ur">حساب</span>
          <div>
            <h1>Hisaab</h1>
            <p>khata for shared kharcha</p>
          </div>
        </div>

        <form className="new-group" onSubmit={createGroup}>
          <input
            id="new-group-name"
            data-testid="new-group-name"
            placeholder="New khata, e.g. Murree trip"
            value={newName}
            maxLength={80}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button id="create-group" data-testid="create-group" type="submit">Open</button>
        </form>

        <nav className="tabs" data-testid="group-list">
          {groups.length === 0 && <p className="muted small">No khatas yet. Open your first one above.</p>}
          {groups.map((g) => (
            <button
              key={g.id}
              className={`tab ${g.id === activeId ? 'active' : ''}`}
              onClick={() => setActiveId(g.id)}
              data-testid="group-tab"
            >
              <span className="tab-name">{g.name}</span>
              <span className="tab-meta">{g.memberCount} people · {rupees(g.total)}</span>
            </button>
          ))}
        </nav>

        <footer className="build" data-testid="build-info">
          {version ? (
            <>
              <span>build <b>{version.version}</b></span>
              <span>commit {String(version.commit).slice(0, 7)}</span>
              <span>served by {version.pod}</span>
            </>
          ) : (
            <span>api offline</span>
          )}
        </footer>
      </aside>

      <main className="page">
        {error && <div className="flash" role="alert">{error}</div>}
        {activeId ? (
          <GroupView key={activeId} groupId={activeId} onChanged={loadGroups} />
        ) : (
          <div className="empty">
            <h2>Kis ka kitna banta hai?</h2>
            <p>Open a khata on the left, add the people sharing the cost, and start writing expenses.
              Hisaab works out who pays whom — with the fewest transfers possible.</p>
          </div>
        )}
      </main>
    </div>
  );
}
