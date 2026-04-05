/**
 * authMiddleware.js
 * Verifies the JWT sent in the Authorization header.
 * Attaches the decoded user to req.user for downstream handlers.
 */

const jwt = require('jsonwebtoken');
const { getDb } = require('../models/database');

/**
 * Middleware: require a valid JWT token.
 * Usage: router.get('/protected', requireAuth, handler)
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization;

  // Expect: "Bearer <token>"
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = header.slice(7); // strip "Bearer "

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch fresh user data so bans/role changes take effect immediately
    const user = getDb()
      .prepare('SELECT id, name, email, role, avatar FROM users WHERE id = ?')
      .get(decoded.userId);

    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Middleware: require admin role.
 * Must come AFTER requireAuth.
 * Usage: router.delete('/users/:id', requireAuth, requireAdmin, handler)
 */
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin };
