'use strict';

/**
 * In-memory implementation of the repository contract.
 * Used by the unit/API tests so they run in milliseconds without a database.
 * pgRepo.js implements exactly the same methods against PostgreSQL.
 */
class DuplicateError extends Error {
  constructor(msg) {
    super(msg);
    this.code = 'DUPLICATE';
  }
}

function createMemoryRepo() {
  let seq = 0;
  const nextId = () => ++seq;
  const groups = [];
  const members = [];
  const expenses = [];

  return {
    async ping() { return true; },

    async listGroups() {
      return groups.map((g) => ({
        ...g,
        memberCount: members.filter((m) => m.groupId === g.id).length,
        totalPaisa: expenses.filter((e) => e.groupId === g.id).reduce((s, e) => s + e.amountPaisa, 0),
      }));
    },

    async createGroup(name) {
      const g = { id: nextId(), name, createdAt: new Date().toISOString() };
      groups.push(g);
      return g;
    },

    async getGroup(id) {
      return groups.find((g) => g.id === id) || null;
    },

    async listMembers(groupId) {
      return members.filter((m) => m.groupId === groupId).map(({ id, name }) => ({ id, name }));
    },

    async addMember(groupId, name) {
      if (members.some((m) => m.groupId === groupId && m.name.toLowerCase() === name.toLowerCase())) {
        throw new DuplicateError(`${name} is already in this group`);
      }
      const m = { id: nextId(), groupId, name };
      members.push(m);
      return { id: m.id, name: m.name };
    },

    async listExpenses(groupId) {
      return expenses
        .filter((e) => e.groupId === groupId)
        .sort((a, b) => b.id - a.id)
        .map((e) => ({ ...e }));
    },

    async addExpense(groupId, data) {
      const e = { id: nextId(), groupId, createdAt: new Date().toISOString(), ...data };
      expenses.push(e);
      return { ...e };
    },

    async deleteExpense(id) {
      const idx = expenses.findIndex((e) => e.id === id);
      if (idx === -1) return false;
      expenses.splice(idx, 1);
      return true;
    },
  };
}

module.exports = { createMemoryRepo, DuplicateError };
