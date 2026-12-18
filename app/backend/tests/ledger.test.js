'use strict';

const { toPaisa, splitEqually, computeBalances, settle } = require('../src/lib/ledger');

describe('ledger maths', () => {
  test('converts rupees to paisa without float drift', () => {
    expect(toPaisa(0.1 + 0.2)).toBe(30);
    expect(toPaisa('1250.75')).toBe(125075);
  });

  test('equal split always adds back to the exact total', () => {
    const shares = splitEqually(10000, [1, 2, 3]); // Rs 100 between 3
    expect(shares.map((s) => s.sharePaisa)).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, s) => a + s.sharePaisa, 0)).toBe(10000);
  });

  test('split with no members is rejected', () => {
    expect(() => splitEqually(100, [])).toThrow();
  });

  test('balances: payer is owed, others owe their share', () => {
    const members = [{ id: 1, name: 'Arooba' }, { id: 2, name: 'Hira' }, { id: 3, name: 'Zainab' }];
    const expenses = [{ paidBy: 1, amountPaisa: 300000, splits: splitEqually(300000, [1, 2, 3]) }];
    const b = computeBalances(members, expenses);
    expect(b.find((x) => x.memberId === 1).netPaisa).toBe(200000);
    expect(b.find((x) => x.memberId === 2).netPaisa).toBe(-100000);
    expect(b.reduce((s, x) => s + x.netPaisa, 0)).toBe(0);
  });

  test('settlement uses the minimum number of transfers for a simple chain', () => {
    // A paid 900 and B paid 300, both split between A, B and C
    const members = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }];
    const expenses = [
      { paidBy: 1, amountPaisa: 90000, splits: splitEqually(90000, [1, 2, 3]) },
      { paidBy: 2, amountPaisa: 30000, splits: splitEqually(30000, [1, 2, 3]) },
    ];
    const transfers = settle(computeBalances(members, expenses));
    // A: +900 -300 -100 = +500 ; B: +300 -300 -100 = -100 ; C: -300 -100 = -400
    expect(transfers).toEqual([
      { from: 'C', fromId: 3, to: 'A', toId: 1, amount: 400 },
      { from: 'B', fromId: 2, to: 'A', toId: 1, amount: 100 },
    ]);
  });

  test('everyone settled => no transfers', () => {
    const members = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
    expect(settle(computeBalances(members, []))).toEqual([]);
  });
});
