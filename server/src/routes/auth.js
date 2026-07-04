const { Router } = require("express");
const bcrypt = require("bcrypt");
const { getDb } = require("../db");
const { authenticate, signToken } = require("../middleware/auth");

const router = Router();

router.post("/signup", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const db = getDb();
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const info = db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)").run(email, passwordHash);

    db.prepare("INSERT INTO subscriptions (user_id, tier, status) VALUES (?, 'free', 'active')").run(info.lastInsertRowid);

    const token = signToken(info.lastInsertRowid, email);
    res.status(201).json({ token, email, tier: "free" });
  } catch (err) {
    console.error("[auth.signup]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const db = getDb();
    const user = db.prepare("SELECT id, email, password_hash FROM users WHERE email = ?").get(email);
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const sub = db.prepare("SELECT tier, status FROM subscriptions WHERE user_id = ?").get(user.id);
    const tier = sub && sub.status === "active" ? sub.tier : "free";

    const token = signToken(user.id, user.email);
    res.json({ token, email: user.email, tier });
  } catch (err) {
    console.error("[auth.login]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/me", authenticate, (req, res) => {
  const db = getDb();
  const user = db.prepare("SELECT id, email, created_at FROM users WHERE id = ?").get(req.userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  const sub = db.prepare("SELECT tier, status, current_period_end FROM subscriptions WHERE user_id = ?").get(req.userId);
  const tier = sub && sub.status === "active" ? sub.tier : "free";

  res.json({ email: user.email, tier, createdAt: user.created_at, periodEnd: sub?.current_period_end || null });
});

module.exports = router;
