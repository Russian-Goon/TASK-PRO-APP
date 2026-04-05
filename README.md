MEMNERS IN THE GROUP















# TaskFlow — Simple Management App

A clean, beginner-friendly full-stack web app for managing tasks/items.
Built with **Node.js + Express + SQLite** (backend) and **vanilla HTML/CSS/JS** (frontend — no build step needed).

---

## ✨ Features

- 🔐 **Authentication** — Register & login with JWT, bcrypt password hashing
- 📊 **Dashboard** — Live stats, progress bars, activity feed
- 📋 **Item Management** — Full CRUD with title, description, status, priority, due date
- 🔍 **Search & Filter** — Real-time search, filter by status/priority, multiple sort options
- 🔔 **Toast Notifications** — Success/error/warning alerts for every action
- 👑 **Role System** — Admin (sees all items + user management) vs User (sees own items)
- 📱 **Responsive** — Works on mobile, tablet, and desktop
- ⌨️ **Keyboard Shortcuts** — `Esc` to close modals, `Ctrl+Enter` to save

---

## 📁 Project Structure

```
taskflow/
├── backend/
│   ├── src/
│   │   ├── server.js              # Express app entry point
│   │   ├── models/
│   │   │   └── database.js        # SQLite setup, schema, table creation
│   │   ├── middleware/
│   │   │   └── authMiddleware.js  # JWT verification, role guard
│   │   └── routes/
│   │       ├── auth.js            # /api/auth — register, login, me
│   │       ├── items.js           # /api/items — full CRUD + stats
│   │       └── users.js           # /api/users — user management + activity
│   ├── .env.example               # Environment variable template
│   └── package.json
│
├── frontend/
│   └── index.html                 # Complete single-file app (HTML + CSS + JS)
│
└── README.md
```

---

## 🚀 Quick Start

### Prerequisites
- [Node.js](https://nodejs.org) v18+ installed

### 1. Install backend dependencies
```bash
cd taskflow/backend
npm install
```

### 2. Set up environment variables
```bash
cp .env.example .env
# The defaults work fine for local development.
# Change JWT_SECRET to a strong random string before going to production!
```

### 3. Start the backend
```bash
npm run dev        # development mode (auto-restarts on changes)
# or
npm start          # production mode
```

The API will be running at **http://localhost:4000**

### 4. Open the frontend

Simply open `frontend/index.html` in your browser:
```bash
# Option A — just double-click the file
open taskflow/frontend/index.html

# Option B — serve with a simple HTTP server (avoids any CORS issues)
cd taskflow/frontend
npx serve .
# or
python3 -m http.server 3000
```

Visit **http://localhost:3000** (or wherever the file is served)

### 5. Create your first account

1. Click **Create Account**
2. Fill in your name, email, and password
3. **The very first account created is automatically Admin** — you'll get full access

---

## 🔌 API Reference

Base URL: `http://localhost:4000/api`

All protected routes require: `Authorization: Bearer <jwt_token>`

### Authentication
```
POST /auth/register    { name, email, password }
POST /auth/login       { email, password }
GET  /auth/me          (requires auth)
```

### Items
```
GET    /items          ?search=&status=&priority=&sort=newest|oldest|due_date|title
GET    /items/stats    Returns counts by status (+ user count for admins)
GET    /items/:id
POST   /items          { title, description?, status?, priority?, due_date? }
PUT    /items/:id      (same fields as POST, all optional)
DELETE /items/:id
```

### Users (admin only)
```
GET    /users                List all users with item counts
PUT    /users/:id/role       { role: "admin" | "user" }
DELETE /users/:id            Also deletes user's items
GET    /users/activity       Recent activity feed (30 entries)
```

---

## 🗄️ Database Schema

The SQLite database is automatically created at `backend/taskflow.db` on first run.

**users** — id, name, email, password (hash), role, avatar, created_at  
**items** — id, title, description, status, priority, due_date, owner_id, assigned_to, created_at, updated_at  
**activity** — id, user_id, action, target_id, target_name, created_at  

---

## 🔒 Security Features

- Passwords hashed with **bcrypt** (12 salt rounds)
- **JWT tokens** expire after 7 days
- **Rate limiting**: 100 req/15min globally, 20 req/15min for auth
- **Role-based access**: users can only modify their own items
- **Input validation**: all required fields checked server-side
- **XSS protection**: all user content is HTML-escaped before rendering

---

## 🛠️ Environment Variables

| Variable       | Default                     | Description                        |
|----------------|-----------------------------|------------------------------------|
| `PORT`         | `4000`                      | Backend server port                |
| `JWT_SECRET`   | *(you must set this)*       | Secret for signing JWTs            |
| `JWT_EXPIRES_IN` | `7d`                      | Token lifetime                     |
| `DB_PATH`      | `./taskflow.db`             | Path to SQLite database file       |
| `FRONTEND_URL` | `http://localhost:3000`     | Allowed CORS origin                |

---

## 🔧 Customisation Ideas

**Easy wins:**
- Change the app name ("TaskFlow") in `index.html` and `server.js`
- Add more item fields (e.g. category, tags) — just add columns in `database.js` and fields in the modal
- Change colours by editing the CSS custom properties in `:root {}`

**Next steps:**
- Add email notifications (nodemailer)
- Add file attachments per item
- Add a kanban board view
- Deploy backend to Railway/Render and frontend to Netlify/Vercel

---

## 📄 License

MIT — free to use and modify for any purpose.
