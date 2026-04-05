/**
 * items.js  –  CRUD routes for Items
 *
 * GET    /api/items          – list items (with search & filter)
 * POST   /api/items          – create a new item
 * GET    /api/items/:id      – get one item
 * PUT    /api/items/:id      – update an item
 * DELETE /api/items/:id      – delete an item
 * GET    /api/items/stats    – counts by status (for dashboard)
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');

const { getDb }                    = require('../models/database');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

// All item routes require a logged-in user
router.use(requireAuth);

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

/** Log an action to the activity feed */
function logActivity(db, userId, action, targetId, targetName) {
  db.prepare(`INSERT INTO activity (id, user_id, action, target_id, target_name) VALUES (?, ?, ?, ?, ?)`)
    .run(uuidv4(), userId, action, targetId, targetName);
}

/** Validate item fields */
function validateItem({ title, status, priority }) {
  const errors = [];
  if (!title || !title.trim()) errors.push('Title is required');
  if (status && !['todo', 'in_progress', 'done'].includes(status))
    errors.push('Invalid status');
  if (priority && !['low', 'medium', 'high'].includes(priority))
    errors.push('Invalid priority');
  return errors;
}

// ─────────────────────────────────────────────
// GET /api/items/stats  — must be before /:id
// ─────────────────────────────────────────────
router.get('/stats', (req, res) => {
  const db = getDb();

  // Admins see all items; regular users see only their own
  const filter = req.user.role === 'admin' ? '' : 'WHERE i.owner_id = ?';
  const params = req.user.role === 'admin' ? [] : [req.user.id];

  const rows = db.prepare(`
    SELECT status, COUNT(*) as count
    FROM items i
    ${filter}
    GROUP BY status
  `).all(...params);

  // Convert rows to a map: { todo: 3, in_progress: 1, done: 5 }
  const counts = { todo: 0, in_progress: 0, done: 0, total: 0 };
  rows.forEach(r => {
    counts[r.status] = r.count;
    counts.total += r.count;
  });

  // Total user count (admin only)
  const userCount = req.user.role === 'admin'
    ? db.prepare('SELECT COUNT(*) as c FROM users').get().c
    : null;

  res.json({ ...counts, users: userCount });
});

// ─────────────────────────────────────────────
// GET /api/items  — list with search & filter
// ─────────────────────────────────────────────
router.get('/', (req, res) => {
  const db = getDb();
  const { search = '', status = '', priority = '', sort = 'newest' } = req.query;

  // Build WHERE clauses dynamically
  const conditions = [];
  const params     = [];

  // Regular users only see their own items; admins see everything
  if (req.user.role !== 'admin') {
    conditions.push('i.owner_id = ?');
    params.push(req.user.id);
  }

  if (search.trim()) {
    conditions.push('(i.title LIKE ? OR i.description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  if (status) {
    conditions.push('i.status = ?');
    params.push(status);
  }

  if (priority) {
    conditions.push('i.priority = ?');
    params.push(priority);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  // Sort options
  const orderMap = {
    newest:   'i.created_at DESC',
    oldest:   'i.created_at ASC',
    due_date: 'i.due_date ASC',
    title:    'i.title ASC',
  };
  const order = orderMap[sort] || orderMap.newest;

  const items = db.prepare(`
    SELECT
      i.*,
      u.name  AS owner_name,
      u.avatar AS owner_avatar,
      a.name  AS assignee_name
    FROM items i
    LEFT JOIN users u ON i.owner_id    = u.id
    LEFT JOIN users a ON i.assigned_to = a.id
    ${where}
    ORDER BY ${order}
  `).all(...params);

  res.json({ items, total: items.length });
});

// ─────────────────────────────────────────────
// POST /api/items  — create item
// ─────────────────────────────────────────────
router.post('/', (req, res) => {
  const { title, description, status, priority, due_date, assigned_to } = req.body;

  const errors = validateItem({ title, status, priority });
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const db   = getDb();
  const id   = uuidv4();

  db.prepare(`
    INSERT INTO items (id, title, description, status, priority, due_date, owner_id, assigned_to)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    title.trim(),
    description?.trim() || null,
    status     || 'todo',
    priority   || 'medium',
    due_date   || null,
    req.user.id,
    assigned_to || null,
  );

  logActivity(db, req.user.id, 'created_item', id, title.trim());

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  res.status(201).json({ item });
});

// ─────────────────────────────────────────────
// GET /api/items/:id  — read single item
// ─────────────────────────────────────────────
router.get('/:id', (req, res) => {
  const db   = getDb();
  const item = db.prepare(`
    SELECT i.*, u.name AS owner_name, a.name AS assignee_name
    FROM items i
    LEFT JOIN users u ON i.owner_id    = u.id
    LEFT JOIN users a ON i.assigned_to = a.id
    WHERE i.id = ?
  `).get(req.params.id);

  if (!item) return res.status(404).json({ error: 'Item not found' });

  // Non-admins can only view their own items
  if (req.user.role !== 'admin' && item.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  res.json({ item });
});

// ─────────────────────────────────────────────
// PUT /api/items/:id  — update item
// ─────────────────────────────────────────────
router.put('/:id', (req, res) => {
  const db   = getDb();
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);

  if (!item) return res.status(404).json({ error: 'Item not found' });

  // Only owner or admin can update
  if (req.user.role !== 'admin' && item.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const { title, description, status, priority, due_date, assigned_to } = req.body;

  const errors = validateItem({
    title:    title    ?? item.title,
    status:   status   ?? item.status,
    priority: priority ?? item.priority,
  });
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  db.prepare(`
    UPDATE items
    SET title       = ?,
        description = ?,
        status      = ?,
        priority    = ?,
        due_date    = ?,
        assigned_to = ?,
        updated_at  = strftime('%s','now')
    WHERE id = ?
  `).run(
    title?.trim()       ?? item.title,
    description?.trim() ?? item.description,
    status              ?? item.status,
    priority            ?? item.priority,
    due_date            ?? item.due_date,
    assigned_to         ?? item.assigned_to,
    req.params.id,
  );

  logActivity(db, req.user.id, 'updated_item', item.id, title ?? item.title);

  const updated = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  res.json({ item: updated });
});

// ─────────────────────────────────────────────
// DELETE /api/items/:id  — remove item
// ─────────────────────────────────────────────
router.delete('/:id', (req, res) => {
  const db   = getDb();
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);

  if (!item) return res.status(404).json({ error: 'Item not found' });

  // Only owner or admin can delete
  if (req.user.role !== 'admin' && item.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  db.prepare('DELETE FROM items WHERE id = ?').run(req.params.id);
  logActivity(db, req.user.id, 'deleted_item', item.id, item.title);

  res.json({ message: 'Item deleted', id: req.params.id });
});

module.exports = router;
