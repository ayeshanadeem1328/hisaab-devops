import { useState } from 'react';

// local date (not UTC) so an entry written at 2am in Pakistan gets today's date
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export default function ExpenseForm({ members, onSubmit }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(members[0]?.id ?? '');
  const [category, setCategory] = useState('food');
  const [spentOn, setSpentOn] = useState(today());
  const [split, setSplit] = useState(members.map((m) => m.id));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = (id) =>
    setSplit((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  async function submit(e) {
    e.preventDefault();
    if (!split.length) return setError('Pick at least one person to split with');
    setBusy(true);
    try {
      await onSubmit({
        title, amount: Number(amount), paidBy: Number(paidBy || members[0].id), category, spentOn, splitBetween: split,
      });
      setTitle('');
      setAmount('');
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="expense-form" onSubmit={submit} data-testid="expense-form">
      <div className="row">
        <input id="expense-title" data-testid="expense-title" placeholder="What was it? (Biryani, bijli bill…)"
          value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} required />
        <input id="expense-amount" data-testid="expense-amount" type="number" min="1" step="0.01" placeholder="Rs"
          value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </div>
      <div className="row">
        <label>Paid by
          <select id="expense-paid-by" data-testid="expense-paid-by" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label>Category
          <select id="expense-category" data-testid="expense-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="food">Food</option>
            <option value="rent">Rent</option>
            <option value="travel">Travel</option>
            <option value="utilities">Bills</option>
            <option value="shopping">Shopping</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>Date
          <input type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} />
        </label>
      </div>
      <div className="split">
        <span className="muted small">Split between</span>
        {members.map((m) => (
          <label key={m.id} className={`pill ${split.includes(m.id) ? 'on' : ''}`}>
            <input type="checkbox" checked={split.includes(m.id)} onChange={() => toggle(m.id)} />
            {m.name}
          </label>
        ))}
      </div>
      {error && <p className="error small">{error}</p>}
      <button id="add-expense" data-testid="add-expense" type="submit" disabled={busy}>
        {busy ? 'Writing…' : 'Write entry'}
      </button>
    </form>
  );
}
