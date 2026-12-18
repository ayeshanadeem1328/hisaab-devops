'use strict';

const express = require('express');
const { toPaisa, toRupees, splitEqually, computeBalances, settle } = require('../lib/ledger');
const { expensesCreated, expenseAmount, groupsCreated } = require('../lib/metrics');

const CATEGORIES = ['food', 'rent', 'travel', 'utilities', 'shopping', 'other'];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const cleanText = (v, field, max) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) throw new HttpError(400, `${field} is required`);
  if (s.length > max) throw new HttpError(400, `${field} must be at most ${max} characters`);
  return s;
};

const parseId = (v) => {
  const id = Number.parseInt(v, 10);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid id');
  return id;
};

// wrap async handlers so thrown errors reach the error middleware
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function groupsRouter(repo) {
  const r = express.Router();

  async function loadGroup(id) {
    const group = await repo.getGroup(id);
    if (!group) throw new HttpError(404, 'Group not found');
    return group;
  }

  r.get('/groups', h(async (req, res) => {
    const groups = await repo.listGroups();
    res.json(groups.map((g) => ({
      id: g.id, name: g.name, createdAt: g.createdAt,
      memberCount: g.memberCount, total: toRupees(g.totalPaisa),
    })));
  }));

  r.post('/groups', h(async (req, res) => {
    const name = cleanText(req.body.name, 'Group name', 80);
    const group = await repo.createGroup(name);
    groupsCreated.inc();
    res.status(201).json(group);
  }));

  r.get('/groups/:id', h(async (req, res) => {
    const group = await loadGroup(parseId(req.params.id));
    const [members, expenses] = await Promise.all([
      repo.listMembers(group.id),
      repo.listExpenses(group.id),
    ]);
    const balances = computeBalances(members, expenses);
    const byCategory = {};
    for (const e of expenses) byCategory[e.category] = (byCategory[e.category] || 0) + e.amountPaisa;

    res.json({
      ...group,
      members,
      expenses: expenses.map((e) => ({
        id: e.id, title: e.title, category: e.category, amount: toRupees(e.amountPaisa),
        paidBy: e.paidBy, spentOn: e.spentOn, splitBetween: e.splits.map((s) => s.memberId),
      })),
      total: toRupees(expenses.reduce((s, e) => s + e.amountPaisa, 0)),
      byCategory: Object.entries(byCategory)
        .map(([category, paisa]) => ({ category, amount: toRupees(paisa) }))
        .sort((a, b) => b.amount - a.amount),
      balances: balances.map((b) => ({ memberId: b.memberId, name: b.name, net: toRupees(b.netPaisa) })),
      settlements: settle(balances),
    });
  }));

  r.post('/groups/:id/members', h(async (req, res) => {
    const group = await loadGroup(parseId(req.params.id));
    const name = cleanText(req.body.name, 'Member name', 40);
    try {
      const member = await repo.addMember(group.id, name);
      res.status(201).json(member);
    } catch (err) {
      if (err.code === 'DUPLICATE') throw new HttpError(409, err.message);
      throw err;
    }
  }));

  r.post('/groups/:id/expenses', h(async (req, res) => {
    const group = await loadGroup(parseId(req.params.id));
    const members = await repo.listMembers(group.id);
    const memberIds = new Set(members.map((m) => m.id));

    const title = cleanText(req.body.title, 'Title', 120);
    const category = CATEGORIES.includes(req.body.category) ? req.body.category : 'other';
    const amountPaisa = toPaisa(req.body.amount);
    if (!Number.isFinite(amountPaisa) || amountPaisa <= 0) throw new HttpError(400, 'Amount must be greater than 0');
    if (amountPaisa > toPaisa(10000000)) throw new HttpError(400, 'Amount is unrealistically large');

    const paidBy = Number(req.body.paidBy);
    if (!memberIds.has(paidBy)) throw new HttpError(400, 'Payer must be a member of this group');

    let splitBetween = Array.isArray(req.body.splitBetween) ? req.body.splitBetween.map(Number) : [];
    if (!splitBetween.length) splitBetween = [...memberIds];
    if (splitBetween.some((id) => !memberIds.has(id))) throw new HttpError(400, 'Split members must belong to this group');
    splitBetween = [...new Set(splitBetween)];

    const spentOn = /^\d{4}-\d{2}-\d{2}$/.test(req.body.spentOn || '')
      ? req.body.spentOn
      : new Date().toISOString().slice(0, 10);

    const expense = await repo.addExpense(group.id, {
      title, category, amountPaisa, paidBy, spentOn,
      splits: splitEqually(amountPaisa, splitBetween),
    });
    expensesCreated.inc({ category });
    expenseAmount.inc({ category }, toRupees(amountPaisa));
    res.status(201).json({ id: expense.id, title, category, amount: toRupees(amountPaisa), paidBy, spentOn });
  }));

  r.delete('/expenses/:id', h(async (req, res) => {
    const ok = await repo.deleteExpense(parseId(req.params.id));
    if (!ok) throw new HttpError(404, 'Expense not found');
    res.status(204).end();
  }));

  return r;
}

module.exports = { groupsRouter, HttpError, CATEGORIES };
