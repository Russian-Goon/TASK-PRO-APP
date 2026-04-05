/**
 * server.js  –  Entry point for the TaskFlow backend
 *
 * Starts Express, registers middleware and routes, then listens.
 * Run:  node src/server.js   (or: npm run dev)
 */

require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const rateLimit  = require('express-rate-limit');

const { initDb }  = require('./models/database');
const authRoutes  = require('./routes/auth');
const itemRoutes  = require('./routes/items');
const userRoutes  = require('./routes/users');

const app  = express();
const PORT = process.env.PORT || 4000;

// ─────────────────────────────────────────────
// Database — create tables if they don't exist
// ─────────────────────────────────────────────
initDb();

// ─────────────────────────────────────────────
// Global middleware
// ─────────────────────────────────────────────

// Allow requests from the React dev server (and production URL)
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || 'http://localhost:3000',
    'http://localhost:3000',
    'http://localhost:5173', // Vite default
  ],
  credentials: true,
}));

// Parse JSON bodies
app.use(express.json());

// Rate limiting — prevents brute-force attacks
// 100 requests per IP per 15 minutes
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please slow down.' },
});
app.use('/api/', limiter);

// Stricter limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login attempts.' },
});
app.use('/api/auth/', authLimiter);

// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────
app.use('/api/auth',     authRoutes);
app.use('/api/items',    itemRoutes);
app.use('/api/users',    userRoutes);

// Health-check endpoint — useful for deployment monitoring
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─────────────────────────────────────────────
// 404 & global error handler
// ─────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ─────────────────────────────────────────────
// Start listening
// ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 TaskFlow API running → http://localhost:${PORT}`);
  console.log(`   Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:3000'}\n`);
});

module.exports = app;
