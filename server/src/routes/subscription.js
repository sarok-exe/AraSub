const { Router } = require("express");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const { getDb } = require("../db");
const { authenticate } = require("../middleware/auth");

const router = Router();

const PRICE_IDS = {
  pro: process.env.STRIPE_PRICE_PRO,
  premium: process.env.STRIPE_PRICE_PREMIUM,
};

router.post("/create-checkout-session", authenticate, async (req, res) => {
  try {
    const { tier } = req.body;
    if (!tier || !PRICE_IDS[tier]) {
      return res.status(400).json({ error: "Invalid tier. Must be 'pro' or 'premium'" });
    }

    const db = getDb();
    let sub = db.prepare("SELECT stripe_customer_id FROM subscriptions WHERE user_id = ?").get(req.userId);

    let customerId = sub?.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: req.userEmail,
        metadata: { userId: String(req.userId) },
      });
      customerId = customer.id;
      db.prepare("UPDATE subscriptions SET stripe_customer_id = ? WHERE user_id = ?").run(customerId, req.userId);
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: PRICE_IDS[tier], quantity: 1 }],
      success_url: `${process.env.CLIENT_URL}?payment=success`,
      cancel_url: `${process.env.CLIENT_URL}?payment=cancelled`,
      metadata: { userId: String(req.userId), tier },
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error("[subscription.create-checkout]", err);
    res.status(500).json({ error: "Failed to create checkout session" });
  }
});

router.get("/status", authenticate, (req, res) => {
  const db = getDb();
  const sub = db.prepare("SELECT tier, status, current_period_end FROM subscriptions WHERE user_id = ?").get(req.userId);

  if (!sub) {
    return res.json({ tier: "free", status: "active", periodEnd: null });
  }

  const today = new Date().toISOString().split("T")[0];
  const usage = db.prepare("SELECT quizzes_used FROM usage_log WHERE user_id = ? AND date = ?").get(req.userId, today);

  res.json({
    tier: sub.status === "active" ? sub.tier : "free",
    status: sub.status,
    periodEnd: sub.current_period_end,
    quizzesUsed: usage?.quizzes_used || 0,
  });
});

router.post("/webhook", async (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("[subscription.webhook] Signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  const db = getDb();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      const userId = Number(session.metadata.userId);
      const tier = session.metadata.tier;
      const subId = session.subscription;
      const periodEnd = new Date(session.current_period_end * 1000).toISOString();

      const sub = db.prepare("SELECT id FROM subscriptions WHERE user_id = ?").get(userId);
      if (sub) {
        db.prepare(`
          UPDATE subscriptions
          SET stripe_subscription_id = ?, tier = ?, status = 'active',
              current_period_start = datetime('now'), current_period_end = ?, updated_at = datetime('now')
          WHERE user_id = ?
        `).run(subId, tier, periodEnd, userId);
      }
      break;
    }

    case "invoice.paid": {
      const invoice = event.data.object;
      const subId = invoice.subscription;
      const periodEnd = new Date(invoice.lines.data[0].period.end * 1000).toISOString();

      db.prepare(`
        UPDATE subscriptions
        SET status = 'active', current_period_end = ?, updated_at = datetime('now')
        WHERE stripe_subscription_id = ?
      `).run(periodEnd, subId);
      break;
    }

    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      const status = subscription.status === "active" || subscription.status === "trialing" ? "active" : "inactive";
      const tier = subscription.metadata?.tier ||
        (subscription.items.data[0]?.price?.nickname || "").toLowerCase() ||
        "free";

      db.prepare(`
        UPDATE subscriptions
        SET status = ?, tier = ?, updated_at = datetime('now')
        WHERE stripe_subscription_id = ?
      `).run(status, tier, subscription.id);
      break;
    }
  }

  res.json({ received: true });
});

module.exports = router;
