const { Router } = require("express");
const { getDb } = require("../db");
const { authenticate } = require("../middleware/auth");

const router = Router();

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

const TIER_LIMITS = {
  free:    { quizzesPerDay: 5,  model: "llama-3.3-70b-versatile" },
  pro:     { quizzesPerDay: 50, model: "llama-3.3-70b-versatile" },
  premium: { quizzesPerDay: Infinity, model: "llama-3.3-70b-versatile" },
};

function getTier(userId) {
  const db = getDb();
  const sub = db.prepare("SELECT tier, status FROM subscriptions WHERE user_id = ?").get(userId);
  if (sub && sub.status === "active") return sub.tier;
  return "free";
}

function checkAndIncrementQuizUsage(userId) {
  const db = getDb();
  const today = new Date().toISOString().split("T")[0];

  const row = db.prepare("SELECT quizzes_used FROM usage_log WHERE user_id = ? AND date = ?").get(userId, today);
  const used = row ? row.quizzes_used : 0;

  const tier = getTier(userId);
  const limit = TIER_LIMITS[tier]?.quizzesPerDay || 0;

  if (used >= limit) return { allowed: false, used, limit };

  if (row) {
    db.prepare("UPDATE usage_log SET quizzes_used = quizzes_used + 1 WHERE user_id = ? AND date = ?").run(userId, today);
  } else {
    db.prepare("INSERT INTO usage_log (user_id, date, quizzes_used) VALUES (?, ?, 1)").run(userId, today);
  }

  return { allowed: true, used: used + 1, limit };
}

router.post("/groq", authenticate, async (req, res) => {
  try {
    const { messages, type } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Messages array is required" });
    }

    const tier = getTier(req.userId);
    const limits = TIER_LIMITS[tier] || TIER_LIMITS.free;

    if (type === "quiz") {
      const usage = checkAndIncrementQuizUsage(req.userId);
      if (!usage.allowed) {
        return res.status(429).json({
          error: "Daily quiz limit reached",
          code: "QUIZ_LIMIT_REACHED",
          used: usage.used,
          limit: usage.limit,
          tier,
        });
      }
    }

    const response = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: limits.model,
        messages,
        temperature: 0.7,
        max_tokens: 1024,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("[proxy.groq]", `HTTP ${response.status}:`, errText);
      return res.status(response.status).json({ error: "Groq API error", detail: errText });
    }

    const data = await response.json();
    res.json({ content: data.choices?.[0]?.message?.content || "" });
  } catch (err) {
    console.error("[proxy.groq]", err);
    res.status(500).json({ error: "AI proxy error" });
  }
});

router.get("/limits", authenticate, (req, res) => {
  const tier = getTier(req.userId);
  const limits = TIER_LIMITS[tier] || TIER_LIMITS.free;

  const db = getDb();
  const today = new Date().toISOString().split("T")[0];
  const usage = db.prepare("SELECT quizzes_used FROM usage_log WHERE user_id = ? AND date = ?").get(req.userId, today);

  res.json({ tier, ...limits, quizzesUsed: usage?.quizzes_used || 0 });
});

module.exports = router;
