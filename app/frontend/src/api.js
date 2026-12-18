async function call(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  groups: () => call('/groups'),
  createGroup: (name) => call('/groups', { method: 'POST', body: { name } }),
  group: (id) => call(`/groups/${id}`),
  addMember: (id, name) => call(`/groups/${id}/members`, { method: 'POST', body: { name } }),
  addExpense: (id, expense) => call(`/groups/${id}/expenses`, { method: 'POST', body: expense }),
  deleteExpense: (id) => call(`/expenses/${id}`, { method: 'DELETE' }),
  version: () => call('/version'),
};

export const rupees = (n) =>
  `Rs ${Number(n).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
