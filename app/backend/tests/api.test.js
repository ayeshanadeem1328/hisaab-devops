'use strict';

const request = require('supertest');
const { createApp } = require('../src/app');
const { createMemoryRepo } = require('../src/repo/memoryRepo');

describe('Hisaab API', () => {
  let app;
  beforeEach(() => { app = createApp({ repo: createMemoryRepo() }); });

  async function seedGroup() {
    const g = await request(app).post('/api/groups').send({ name: 'Hostel Room 12' });
    const a = await request(app).post(`/api/groups/${g.body.id}/members`).send({ name: 'Arooba' });
    const b = await request(app).post(`/api/groups/${g.body.id}/members`).send({ name: 'Hira' });
    return { groupId: g.body.id, a: a.body.id, b: b.body.id };
  }

  test('health and version endpoints', async () => {
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok', db: 'up' });
    const v = await request(app).get('/api/version');
    expect(v.status).toBe(200);
    expect(v.body).toHaveProperty('pod');
  });

  test('health returns 503 when the database is down', async () => {
    const repo = createMemoryRepo();
    repo.ping = async () => { throw new Error('connection refused'); };
    const res = await request(createApp({ repo })).get('/api/health');
    expect(res.status).toBe(503);
  });

  test('prometheus metrics are exposed', async () => {
    await request(app).get('/api/groups');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('hisaab_http_requests_total');
  });

  test('create group + members + expense, then settle up', async () => {
    const { groupId, a, b } = await seedGroup();
    const e = await request(app).post(`/api/groups/${groupId}/expenses`)
      .send({ title: 'Biryani night', amount: 1800, paidBy: a, category: 'food' });
    expect(e.status).toBe(201);

    const res = await request(app).get(`/api/groups/${groupId}`);
    expect(res.body.total).toBe(1800);
    expect(res.body.settlements).toEqual([{ from: 'Hira', fromId: b, to: 'Arooba', toId: a, amount: 900 }]);
    expect(res.body.byCategory).toEqual([{ category: 'food', amount: 1800 }]);

    const list = await request(app).get('/api/groups');
    expect(list.body[0]).toMatchObject({ name: 'Hostel Room 12', memberCount: 2, total: 1800 });
  });

  test('validation errors', async () => {
    const { groupId, a } = await seedGroup();
    expect((await request(app).post('/api/groups').send({ name: '   ' })).status).toBe(400);
    expect((await request(app).post(`/api/groups/${groupId}/members`).send({ name: 'arooba' })).status).toBe(409);
    expect((await request(app).post(`/api/groups/${groupId}/expenses`).send({ title: 'x', amount: -5, paidBy: a })).status).toBe(400);
    expect((await request(app).post(`/api/groups/${groupId}/expenses`).send({ title: 'x', amount: 5, paidBy: 999 })).status).toBe(400);
    expect((await request(app).post(`/api/groups/${groupId}/expenses`).send({ title: 'x', amount: 5, paidBy: a, splitBetween: [999] })).status).toBe(400);
    expect((await request(app).get('/api/groups/abc')).status).toBe(400);
    expect((await request(app).get('/api/groups/999')).status).toBe(404);
    expect((await request(app).get('/api/nope')).status).toBe(404);
  });

  test('malformed JSON is a 400, not a crash', async () => {
    const res = await request(app).post('/api/groups').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
  });

  test('delete expense', async () => {
    const { groupId, a } = await seedGroup();
    const e = await request(app).post(`/api/groups/${groupId}/expenses`).send({ title: 'Chai', amount: 100, paidBy: a });
    expect((await request(app).delete(`/api/expenses/${e.body.id}`)).status).toBe(204);
    expect((await request(app).delete(`/api/expenses/${e.body.id}`)).status).toBe(404);
  });

  test('unknown category falls back to other, split defaults to everyone', async () => {
    const { groupId, a } = await seedGroup();
    await request(app).post(`/api/groups/${groupId}/expenses`).send({ title: 'Misc', amount: 50, paidBy: a, category: 'weird' });
    const res = await request(app).get(`/api/groups/${groupId}`);
    expect(res.body.expenses[0].category).toBe('other');
    expect(res.body.expenses[0].splitBetween).toHaveLength(2);
  });
});
