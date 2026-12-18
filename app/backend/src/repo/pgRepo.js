'use strict';

const { Pool, types } = require('pg');
const { DuplicateError } = require('./memoryRepo');

// Return DATE columns as plain 'YYYY-MM-DD' strings. The default parser turns them into
// local-midnight Date objects, which shift by a day once serialised to UTC (e.g. in PKT, UTC+5).
types.setTypeParser(1082, (value) => value);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS groups (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(80)  NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS members (
  id        SERIAL PRIMARY KEY,
  group_id  INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  name      VARCHAR(40) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS members_group_name_uq ON members (group_id, lower(name));
CREATE TABLE IF NOT EXISTS expenses (
  id            SERIAL PRIMARY KEY,
  group_id      INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  title         VARCHAR(120) NOT NULL,
  category      VARCHAR(20)  NOT NULL,
  amount_paisa  BIGINT NOT NULL CHECK (amount_paisa > 0),
  paid_by       INT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  spent_on      DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_group_idx ON expenses (group_id);
CREATE TABLE IF NOT EXISTS expense_splits (
  expense_id   INT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id    INT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  share_paisa  BIGINT NOT NULL,
  PRIMARY KEY (expense_id, member_id)
);
`;

function createPgRepo(config = {}) {
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'hisaab',
    password: process.env.DB_PASSWORD || 'hisaab',
    database: process.env.DB_NAME || 'hisaab',
    max: 10,
    idleTimeoutMillis: 30000,
    ...config,
  });

  const mapExpense = (r) => ({
    id: r.id,
    groupId: r.group_id,
    title: r.title,
    category: r.category,
    amountPaisa: Number(r.amount_paisa),
    paidBy: r.paid_by,
    spentOn: r.spent_on instanceof Date ? r.spent_on.toISOString().slice(0, 10) : r.spent_on,
    createdAt: r.created_at,
    splits: (r.splits || []).map((s) => ({ memberId: s.member_id, sharePaisa: Number(s.share_paisa) })),
  });

  return {
    pool,

    async migrate() {
      await pool.query(SCHEMA);
    },

    async ping() {
      await pool.query('SELECT 1');
      return true;
    },

    async listGroups() {
      const { rows } = await pool.query(`
        SELECT g.id, g.name, g.created_at,
               (SELECT count(*) FROM members m WHERE m.group_id = g.id)::int AS member_count,
               COALESCE((SELECT sum(amount_paisa) FROM expenses e WHERE e.group_id = g.id), 0)::bigint AS total_paisa
        FROM groups g ORDER BY g.created_at DESC`);
      return rows.map((r) => ({
        id: r.id, name: r.name, createdAt: r.created_at,
        memberCount: r.member_count, totalPaisa: Number(r.total_paisa),
      }));
    },

    async createGroup(name) {
      const { rows } = await pool.query(
        'INSERT INTO groups (name) VALUES ($1) RETURNING id, name, created_at', [name]);
      return { id: rows[0].id, name: rows[0].name, createdAt: rows[0].created_at };
    },

    async getGroup(id) {
      const { rows } = await pool.query('SELECT id, name, created_at FROM groups WHERE id = $1', [id]);
      return rows[0] ? { id: rows[0].id, name: rows[0].name, createdAt: rows[0].created_at } : null;
    },

    async listMembers(groupId) {
      const { rows } = await pool.query(
        'SELECT id, name FROM members WHERE group_id = $1 ORDER BY id', [groupId]);
      return rows;
    },

    async addMember(groupId, name) {
      try {
        const { rows } = await pool.query(
          'INSERT INTO members (group_id, name) VALUES ($1, $2) RETURNING id, name', [groupId, name]);
        return rows[0];
      } catch (err) {
        if (err.code === '23505') throw new DuplicateError(`${name} is already in this group`);
        throw err;
      }
    },

    async listExpenses(groupId) {
      const { rows } = await pool.query(`
        SELECT e.*, COALESCE(json_agg(json_build_object('member_id', s.member_id, 'share_paisa', s.share_paisa))
                    FILTER (WHERE s.member_id IS NOT NULL), '[]') AS splits
        FROM expenses e LEFT JOIN expense_splits s ON s.expense_id = e.id
        WHERE e.group_id = $1
        GROUP BY e.id ORDER BY e.id DESC`, [groupId]);
      return rows.map(mapExpense);
    },

    async addExpense(groupId, data) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query(
          `INSERT INTO expenses (group_id, title, category, amount_paisa, paid_by, spent_on)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
          [groupId, data.title, data.category, data.amountPaisa, data.paidBy, data.spentOn]);
        const expense = rows[0];
        for (const s of data.splits) {
          await client.query(
            'INSERT INTO expense_splits (expense_id, member_id, share_paisa) VALUES ($1, $2, $3)',
            [expense.id, s.memberId, s.sharePaisa]);
        }
        await client.query('COMMIT');
        return mapExpense({ ...expense, splits: data.splits.map((s) => ({ member_id: s.memberId, share_paisa: s.sharePaisa })) });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async deleteExpense(id) {
      const { rowCount } = await pool.query('DELETE FROM expenses WHERE id = $1', [id]);
      return rowCount > 0;
    },
  };
}

module.exports = { createPgRepo };
