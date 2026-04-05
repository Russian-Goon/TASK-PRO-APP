/**
 * database.js
 * Sets up SQLite database and creates all tables on first run.
 * Uses better-sqlite3 for synchronous, straightforward queries.
 */

const Database = require('better-sqlite3');
const path = require('path');
require('dotenv').config();

const DB_PATH = process.env.DB_PATH || './taskflow.db';

let db; // singleton connection

/**
 * Returns (and lazily creates) the database connection.
 */
function getDb() {
  if (!db) {
    db = new Database(path.resolve(DB_PATH));
    // WAL mode makes reads/writes faster and safer
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

/**
 * Creates all tables if they don't already exist.
 * Safe to run on every startup.
 */
function initDb() {
  const db = getDb();

  db.exec(`
    -- ─── Users ────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS users (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      email       TEXT UNIQUE NOT NULL,
      password    TEXT NOT NULL,          -- bcrypt hash
      role        TEXT DEFAULT 'user',   -- 'admin' | 'user'
      avatar      TEXT,                  -- initials or URL
      created_at  INTEGER DEFAULT (strftime('%s','now')),
      updated_at  INTEGER DEFAULT (strftime('%s','now'))
    );

    -- ─── Items (the main CRUD resource) ───────────────────────
    CREATE TABLE IF NOT EXISTS items (
      id          TEXT PRIMARY KEY,
      title       TEXT NOT NULL,
      description TEXT,
      status      TEXT DEFAULT 'todo',   -- 'todo' | 'in_progress' | 'done'
      priority    TEXT DEFAULT 'medium', -- 'low' | 'medium' | 'high'
      due_date    TEXT,                  -- ISO date string e.g. 2025-12-31
      owner_id    TEXT NOT NULL,         -- user who created the item
      assigned_to TEXT,                  -- user it's assigned to
      created_at  INTEGER DEFAULT (strftime('%s','now')),
      updated_at  INTEGER DEFAULT (strftime('%s','now')),
      FOREIGN KEY(owner_id)    REFERENCES users(id),
      FOREIGN KEY(assigned_to) REFERENCES users(id)
    );

    -- ─── Activity log (for the notification feed) ─────────────
    CREATE TABLE IF NOT EXISTS activity (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL,
      action      TEXT NOT NULL,         -- e.g. 'created_item'
      target_id   TEXT,                  -- item id
      target_name TEXT,                  -- snapshot of name at time of action
      created_at  INTEGER DEFAULT (strftime('%s','now')),
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);

  console.log('✅ Database ready:', DB_PATH);
}

module.exports = { getDb, initDb };
