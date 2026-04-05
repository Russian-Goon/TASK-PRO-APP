/**
 * users.js  –  User management & activity feed
 *
 * GET    /api/users           – list all users (admin only)
 * PUT    /api/users/:id/role  – change a user's role (admin only)
 * DELETE /api/users/:id       – delete user (admin only)
 * GET    /api/activity        – recent activity feed (current user)
 */

const express = require('express');
const { getDb }                    = require('../models/database');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(requireAuth); // all routes require login

// ─────────────────────────────────────────────
// GET /api/users  — admin: list all users
// ─────────────────────────────────────────────
router.get('/', requireAdmin, (req, res) => {
  const db    = getDb();
  const users = db.prepare(`
    SELECT id, name, email, role, avatar, created_at FROM users ORDER BY created_at DESC
  `).all();

  // Add item count per user
  const withCounts = users.map(u => {
    const count = db.prepare('SELECT COUNT(*) as c FROM items WHERE owner_id = ?').get(u.id);
    return { ...u, item_count: count.c };
  });

  res.json({ users: withCounts });
});

// ─────────────────────────────────────────────
// PUT /api/users/:id/role  — admin: change role
// ─────────────────────────────────────────────
router.put('/:id/role', requireAdmin, (req, res) => {
  const { role } = req.body;
  if (!['admin', 'user'].includes(role)) {
    return res.status(400).json({ error: 'Role must be "admin" or "user"' });
  }

  // Prevent demoting yourself
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot change your own role' });
  }

  const db = getDb();
  const result = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);

  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });

  res.json({ message: `Role updated to ${role}` });
});

// ─────────────────────────────────────────────
// DELETE /api/users/:id  — admin: delete user
// ─────────────────────────────────────────────
router.delete('/:id', requireAdmin, (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }

  const db = getDb();
  // Cascade: remove their items too
  db.prepare('DELETE FROM items WHERE owner_id = ?').run(req.params.id);
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);

  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });

  res.json({ message: 'User deleted' });
});

// ─────────────────────────────────────────────
// GET /api/activity  — recent activity feed
// ─────────────────────────────────────────────
router.get('/activity', (req, res) => {
  const db = getDb();

  // Admins see all activity; regular users only their own
  const query = req.user.role === 'admin'
    ? `SELECT a.*, u.name AS user_name, u.avatar FROM activity a
       LEFT JOIN users u ON a.user_id = u.id
       ORDER BY a.created_at DESC LIMIT 30`
    : `SELECT a.*, u.name AS user_name, u.avatar FROM activity a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.user_id = ?
       ORDER BY a.created_at DESC LIMIT 30`;

  const params = req.user.role === 'admin' ? [] : [req.user.id];
  const logs   = db.prepare(query).all(...params);

  res.json({ activity: logs });
});

module.exports = router;
