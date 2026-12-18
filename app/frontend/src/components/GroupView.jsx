import { useCallback, useEffect, useState } from 'react';
import { api, rupees } from '../api.js';
import ExpenseForm from './ExpenseForm.jsx';

const CATEGORY_LABEL = {
  food: 'Food', rent: 'Rent', travel: 'Travel', utilities: 'Bills', shopping: 'Shopping', other: 'Other',
};

export default function GroupView({ groupId, onChanged }) {
  const [group, setGroup] = useState(null);
  const [member, setMember] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setGroup(await api.group(groupId));
    } catch (e) {
      setError(e.message);
    }
  }, [groupId]);

  useEffect(() => { load(); }, [load]);

  const refresh = async () => { await load(); onChanged(); };

  async function addMember(e) {
    e.preventDefault();
    if (!member.trim()) return;
    try {
      await api.addMember(groupId, member);
      setMember('');
      setError('');
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function removeExpense(id) {
    await api.deleteExpense(id);
    await refresh();
  }

  if (!group) return <p className="muted">Loading khata…</p>;

  const nameOf = (id) => group.members.find((m) => m.id === id)?.name ?? '—';
  const maxCat = Math.max(1, ...group.byCategory.map((c) => c.amount));

  return (
    <div className="group">
      <header className="group-head">
        <div>
          <p className="eyebrow">Khata</p>
          <h2 data-testid="group-title">{group.name}</h2>
        </div>
        <div className="total">
          <p className="eyebrow">Total kharcha</p>
          <p className="total-amount" data-testid="group-total">{rupees(group.total)}</p>
        </div>
      </header>

      {error && <div className="flash" role="alert">{error}</div>}

      <section className="members">
        <ul className="chips" data-testid="member-list">
          {group.members.map((m) => {
            const bal = group.balances.find((b) => b.memberId === m.id)?.net ?? 0;
            return (
              <li key={m.id} className="chip">
                {m.name}
                <span className={bal > 0 ? 'pos' : bal < 0 ? 'neg' : 'zero'}>
                  {bal > 0 ? '+' : bal < 0 ? '−' : ''}{rupees(Math.abs(bal))}
                </span>
              </li>
            );
          })}
        </ul>
        <form onSubmit={addMember} className="inline-form">
          <input
            id="member-name"
            data-testid="member-name"
            placeholder="Add a person"
            value={member}
            maxLength={40}
            onChange={(e) => setMember(e.target.value)}
          />
          <button id="add-member" data-testid="add-member" type="submit">Add</button>
        </form>
      </section>

      <div className="grid">
        <section className="card ledger">
          <h3>Entries</h3>
          {group.members.length > 0 ? (
            <ExpenseForm key={group.members.map((m) => m.id).join('-')} members={group.members} onSubmit={async (exp) => {
              await api.addExpense(groupId, exp);
              await refresh();
            }} />
          ) : (
            <p className="muted">Add at least one person before writing an entry.</p>
          )}

          <table className="entries" data-testid="expense-table">
            <thead>
              <tr><th>Date</th><th>Item</th><th>Paid by</th><th className="num">Amount</th><th /></tr>
            </thead>
            <tbody>
              {group.expenses.length === 0 && (
                <tr><td colSpan={5} className="muted">Nothing written yet.</td></tr>
              )}
              {group.expenses.map((e) => (
                <tr key={e.id} data-testid="expense-row">
                  <td className="mono">{e.spentOn?.slice(5)}</td>
                  <td>
                    {e.title}
                    <span className={`tag tag-${e.category}`}>{CATEGORY_LABEL[e.category]}</span>
                  </td>
                  <td>{nameOf(e.paidBy)}</td>
                  <td className="num mono">{rupees(e.amount)}</td>
                  <td>
                    <button className="link" title="Strike out" onClick={() => removeExpense(e.id)}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <aside className="side">
          <section className="card">
            <h3>Settle up</h3>
            <div data-testid="settlements">
              {group.settlements.length === 0 ? (
                <p className="muted">Sab barabar. Nobody owes anything.</p>
              ) : (
                group.settlements.map((s, i) => (
                  <div className="chit" key={i} data-testid="settlement">
                    <span className="who">{s.from}</span>
                    <span className="arrow">pays</span>
                    <span className="who">{s.to}</span>
                    <span className="amt mono">{rupees(s.amount)}</span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="card">
            <h3>Where it went</h3>
            {group.byCategory.length === 0 && <p className="muted">No spending yet.</p>}
            {group.byCategory.map((c) => (
              <div key={c.category} className="bar-row">
                <span className="bar-label">{CATEGORY_LABEL[c.category]}</span>
                <span className="bar"><span className={`fill tag-${c.category}`} style={{ width: `${(c.amount / maxCat) * 100}%` }} /></span>
                <span className="mono small">{rupees(c.amount)}</span>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
