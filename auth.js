/**
 * auth.js  –  Authentication routes
 *
 * POST /api/auth/register  – create a new account
 * POST /api/auth/login     – sign in and get JWT
 * GET  /api/auth/me        – return current user profile
 */

const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

const { getDb }       = require('../models/database');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// ─────────────────────────────────────────────
// Helper: generate a signed JWT for a user id
// ─────────────────────────────────────────────
function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// ─────────────────────────────────────────────
// Helper: compute initials avatar from name
// ─────────────────────────────────────────────
function initials(name) {
  return name
    .split(' ')
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

// ─────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;

  // Basic validation
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const db = getDb();

  // Check if email is already taken
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (existing) {
    return res.status(409).json({ error: 'Email is already registered' });
  }

  // Hash the password (12 salt rounds is a solid default)
  const hash = await bcrypt.hash(password, 12);

  const userId = uuidv4();
  const avatar = initials(name);

  // The FIRST registered user automatically becomes admin
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get();
  const role = userCount.c === 0 ? 'admin' : 'user';

  db.prepare(`
    INSERT INTO users (id, name, email, password, role, avatar)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, name.trim(), email.toLowerCase().trim(), hash, role, avatar);

  // Log activity
  db.prepare(`INSERT INTO activity (id, user_id, action, target_name) VALUES (?, ?, ?, ?)`)
    .run(uuidv4(), userId, 'registered', name);

  const token = signToken(userId);
  const user  = db.prepare('SELECT id, name, email, role, avatar, created_at FROM users WHERE id = ?').get(userId);

  res.status(201).json({ token, user });
});

// ─────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const db   = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());

  // Use a generic message to avoid leaking whether the email exists
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = signToken(user.id);
  const { password: _pw, ...safeUser } = user; // don't send the hash

  res.json({ token, user: safeUser });
});

// ─────────────────────────────────────────────
// GET /api/auth/me  (requires auth)
// ─────────────────────────────────────────────
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
