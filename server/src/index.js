require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { getDb } = require("./db");
const authRoutes = require("./routes/auth");
const subscriptionRoutes = require("./routes/subscription");
const proxyRoutes = require("./routes/proxy");

const app = express();

const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: process.env.CLIENT_URL || "chrome-extension://*",
  exposedHeaders: ["Content-Type"],
}));

app.use("/api/subscription/webhook", express.raw({ type: "application/json" }), subscriptionRoutes);

app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/subscription", subscriptionRoutes);
app.use("/api/proxy", proxyRoutes);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use((err, _req, res, _next) => {
  console.error("[server] Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

getDb();
app.listen(PORT, () => {
  console.log(`AraSub server running on http://localhost:${PORT}`);
});
