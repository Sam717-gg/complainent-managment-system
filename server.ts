import express, { Request, Response, NextFunction } from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("complaints.db");
const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key";

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'user'
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_email TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT,
    priority TEXT,
    status TEXT DEFAULT 'Pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL,
    sender TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
  );
`);

// Create default admin if not exists
const adminEmail = "admin@resolveit.com";
const existingAdmin = db.prepare("SELECT * FROM users WHERE email = ?").get(adminEmail);
if (!existingAdmin) {
  const hashedPassword = bcrypt.hashSync("admin123", 10);
  db.prepare("INSERT INTO users (email, password, role) VALUES (?, ?, ?)").run(adminEmail, hashedPassword, "admin");
}

interface AuthRequest extends Request {
  user?: {
    id: number;
    email: string;
    role: string;
  };
}

const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: "Access denied" });

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.status(403).json({ error: "Invalid token" });
    req.user = user;
    next();
  });
};

async function startServer() {
  const app = express();
  app.use(express.json());
  const PORT = 3000;

  // Auth Routes
  app.post("/api/register", (req, res) => {
    const { email, password } = req.body;
    try {
      const hashedPassword = bcrypt.hashSync(password, 10);
      db.prepare("INSERT INTO users (email, password) VALUES (?, ?)").run(email, hashedPassword);
      res.json({ success: true });
    } catch (error: any) {
      if (error.code === 'SQLITE_CONSTRAINT') {
        res.status(400).json({ error: "Email already exists" });
      } else {
        res.status(500).json({ error: "Registration failed" });
      }
    }
  });

  app.post("/api/login", (req, res) => {
    const { email, password } = req.body;
    const user: any = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ token, user: { email: user.email, role: user.role } });
  });

  // API Routes
  app.get("/api/complaints", authenticateToken, (req: AuthRequest, res) => {
    const user = req.user!;
    let complaints;
    if (user.role === 'admin') {
      complaints = db.prepare("SELECT * FROM complaints ORDER BY created_at DESC").all();
    } else {
      complaints = db.prepare("SELECT * FROM complaints WHERE user_email = ? ORDER BY created_at DESC").all(user.email);
    }
    res.json(complaints);
  });

  app.get("/api/complaints/:id", authenticateToken, (req: AuthRequest, res) => {
    const user = req.user!;
    const complaint: any = db.prepare("SELECT * FROM complaints WHERE id = ?").get(req.params.id);
    
    if (!complaint) return res.status(404).json({ error: "Complaint not found" });
    if (user.role !== 'admin' && complaint.user_email !== user.email) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const messages = db.prepare("SELECT * FROM messages WHERE complaint_id = ? ORDER BY created_at ASC").all(req.params.id);
    res.json({ ...complaint, messages });
  });

  app.post("/api/complaints", authenticateToken, (req: AuthRequest, res) => {
    const user = req.user!;
    const { title, description, category, priority } = req.body;
    const info = db.prepare(
      "INSERT INTO complaints (user_email, title, description, category, priority) VALUES (?, ?, ?, ?, ?)"
    ).run(user.email, title, description, category, priority);
    res.json({ id: info.lastInsertRowid });
  });

  app.patch("/api/complaints/:id", authenticateToken, (req: AuthRequest, res) => {
    const user = req.user!;
    if (user.role !== 'admin') return res.status(403).json({ error: "Admin only" });

    const { status, category, priority } = req.body;
    const updates = [];
    const params = [];
    if (status) { updates.push("status = ?"); params.push(status); }
    if (category) { updates.push("category = ?"); params.push(category); }
    if (priority) { updates.push("priority = ?"); params.push(priority); }
    
    if (updates.length > 0) {
      updates.push("updated_at = CURRENT_TIMESTAMP");
      params.push(req.params.id);
      db.prepare(`UPDATE complaints SET ${updates.join(", ")} WHERE id = ?`).run(...params);
    }
    res.json({ success: true });
  });

  app.post("/api/complaints/:id/messages", authenticateToken, (req: AuthRequest, res) => {
    const user = req.user!;
    const { content } = req.body;
    
    const complaint: any = db.prepare("SELECT * FROM complaints WHERE id = ?").get(req.params.id);
    if (!complaint) return res.status(404).json({ error: "Complaint not found" });
    if (user.role !== 'admin' && complaint.user_email !== user.email) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    db.prepare("INSERT INTO messages (complaint_id, sender, content) VALUES (?, ?, ?)").run(
      req.params.id, 
      user.role === 'admin' ? 'Admin' : user.email, 
      content
    );
    res.json({ success: true });
  });

  app.get("/api/stats", authenticateToken, (req: AuthRequest, res) => {
    const user = req.user!;
    if (user.role !== 'admin') return res.status(403).json({ error: "Admin only" });

    const stats = db.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolved,
        SUM(CASE WHEN priority = 'Urgent' AND status != 'Resolved' THEN 1 ELSE 0 END) as urgent
      FROM complaints
    `).get();
    res.json(stats);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
