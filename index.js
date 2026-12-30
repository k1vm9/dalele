/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║         DAVID V1 — Watchdog (مراقب العملية)                    ║
 * ║         Copyright © 2025 DJAMEL — All rights reserved          ║
 * ╚═══════════════════════════════════════════════════════════════════╝
 */
"use strict";

const { spawn } = require("child_process");
const path      = require("path");
const http      = require("http");

const MAX_RESTARTS      = 25;
const BASE_DELAY_MS     = 3000;
const MAX_DELAY_MS      = 5 * 60 * 1000;
const BACKOFF_MULT      = 1.8;
const RESET_STABLE_MS   = 10 * 60 * 1000;

let restarts     = 0;
let currentDelay = BASE_DELAY_MS;
let child        = null;
let stableTimer  = null;

// Railway assigns PORT - child (David.js) will bind dashboard + health on this port
const RAILWAY_PORT = parseInt(process.env.PORT || "5000", 10);

const ts = () => new Date().toTimeString().slice(0, 8);
const log = (msg) => console.log(`${ts()} [WATCHDOG] ${msg}`);

// ── Health check: poll child's /health endpoint ──────────────────────────────────
function checkChildHealth(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: "localhost", port, path: "/health", timeout: 3000 }, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        try { resolve(JSON.parse(data).ok === true); } catch { resolve(false); }
      });
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => { req.destroy(); resolve(false); });
  });
}

function start() {
  if (restarts >= MAX_RESTARTS) {
    log(`وصل لأقصى إعادات التشغيل (${MAX_RESTARTS}). توقف.`);
    process.exit(1);
  }

  restarts++;
  log(`تشغيل DAVID V1... (محاولة ${restarts})`);

  child = spawn(process.execPath, [
    "--max-old-space-size=400",
    "--gc-interval=100",
    "--optimize-for-size",
    path.join(__dirname, "David.js"),
  ], {
    stdio: "inherit",
    env: { ...process.env, DASHBOARD_PORT: String(RAILWAY_PORT) },
  });

  if (stableTimer) clearTimeout(stableTimer);
  stableTimer = setTimeout(() => {
    restarts = 0;
    currentDelay = BASE_DELAY_MS;
    log("البوت مستقر — تم إعادة تعيين العداد");
  }, RESET_STABLE_MS);

  // Wait for child to be healthy, then consider it stable
  let healthChecks = 0;
  const healthInterval = setInterval(async () => {
    const healthy = await checkChildHealth(RAILWAY_PORT);
    if (healthy) {
      healthChecks++;
      if (healthChecks >= 2) { // 2 consecutive healthy checks
        clearInterval(healthInterval);
        log(`Child healthy on port ${RAILWAY_PORT} ✔`);
      }
    } else {
      healthChecks = 0;
    }
  }, 5000);

  child.on("exit", (code, signal) => {
    clearInterval(healthInterval);
    if (stableTimer) clearTimeout(stableTimer);
    if (code === 0) {
      log("خروج نظيف — إعادة تشغيل فورية…");
      restarts = 0; currentDelay = BASE_DELAY_MS;
      setTimeout(start, 1000);
      return;
    }
    log(`خرج بكود ${code}/${signal} — إعادة بعد ${Math.round(currentDelay/1000)}s`);
    setTimeout(() => { currentDelay = Math.min(currentDelay * BACKOFF_MULT, MAX_DELAY_MS); start(); }, currentDelay);
  });

  child.on("error", err => {
    log(`خطأ: ${err.message}`);
    setTimeout(start, currentDelay);
  });
}

process.on("SIGINT",  () => { if (child) child.kill("SIGINT");  process.exit(0); });
process.on("SIGTERM", () => { if (child) child.kill("SIGTERM"); process.exit(0); });
process.on("SIGHUP",  () => { if (child) child.kill("SIGTERM"); });

start();