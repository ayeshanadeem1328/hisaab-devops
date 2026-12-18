'use strict';

/**
 * Ledger maths. Everything is done in paisa (integer) so that
 * 1000 / 3 never turns into 333.33333 rupees.
 */

const toPaisa = (rupees) => Math.round(Number(rupees) * 100);
const toRupees = (paisa) => Math.round(paisa) / 100;

/**
 * Split an amount equally between members. The left-over paisa
 * (e.g. 100 / 3 = 33 + 1 extra) goes to the first members so the
 * shares always add back to the exact total.
 */
function splitEqually(amountPaisa, memberIds) {
  if (!memberIds.length) throw new Error('At least one member is required for a split');
  const base = Math.floor(amountPaisa / memberIds.length);
  let remainder = amountPaisa - base * memberIds.length;
  return memberIds.map((memberId) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return { memberId, sharePaisa: base + extra };
  });
}

/**
 * Net balance per member: positive = others owe them, negative = they owe.
 * expenses: [{ paidBy, amountPaisa, splits: [{ memberId, sharePaisa }] }]
 */
function computeBalances(members, expenses) {
  const net = new Map(members.map((m) => [m.id, 0]));
  for (const e of expenses) {
    net.set(e.paidBy, (net.get(e.paidBy) || 0) + e.amountPaisa);
    for (const s of e.splits) {
      net.set(s.memberId, (net.get(s.memberId) || 0) - s.sharePaisa);
    }
  }
  return members.map((m) => ({ memberId: m.id, name: m.name, netPaisa: net.get(m.id) || 0 }));
}

/**
 * Greedy settlement: repeatedly match the biggest debtor with the
 * biggest creditor. Produces at most (n - 1) transfers.
 */
function settle(balances) {
  const creditors = balances.filter((b) => b.netPaisa > 0).map((b) => ({ ...b }));
  const debtors = balances.filter((b) => b.netPaisa < 0).map((b) => ({ ...b, netPaisa: -b.netPaisa }));
  creditors.sort((a, b) => b.netPaisa - a.netPaisa);
  debtors.sort((a, b) => b.netPaisa - a.netPaisa);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].netPaisa, creditors[j].netPaisa);
    if (amount > 0) {
      transfers.push({
        from: debtors[i].name,
        fromId: debtors[i].memberId,
        to: creditors[j].name,
        toId: creditors[j].memberId,
        amount: toRupees(amount),
      });
    }
    debtors[i].netPaisa -= amount;
    creditors[j].netPaisa -= amount;
    if (debtors[i].netPaisa === 0) i += 1;
    if (creditors[j].netPaisa === 0) j += 1;
  }
  return transfers;
}

module.exports = { toPaisa, toRupees, splitEqually, computeBalances, settle };
