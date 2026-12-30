/**
 * DAVID V1 — /rank — XP / Level System
 * Copyright © 2025 DJAMEL
 * v3.0 — debounced persistence for Railway-friendly group chat
 */
"use strict";

const fs = require("fs-extra");
const path = require("path");

const XP_FILE = path.join(process.cwd(), "database", "data", "xp.json");
let xpData = null;
let saveTimer = null;
let dirty = false;

function loadXP() {
  if (xpData) return xpData;
  try { xpData = fs.existsSync(XP_FILE) ? JSON.parse(fs.readFileSync(XP_FILE, "utf8")) : {}; }
  catch (_) { xpData = {}; }
  return xpData;
}

function scheduleSave() {
  dirty = true;
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!dirty) return;
    dirty = false;
    try {
      fs.ensureDirSync(path.dirname(XP_FILE));
      const tmp = `${XP_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(loadXP()));
      fs.renameSync(tmp, XP_FILE);
    } catch (_) { dirty = true; }
  }, 1500);
  if (saveTimer.unref) saveTimer.unref();
}

function xpToLevel(xp) { return Math.floor(Math.sqrt(Math.max(0, xp) / 10)); }
function levelToXP(lvl) { return lvl * lvl * 10; }
function progressBar(current, max, len = 10) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, current / max)) : 0;
  const filled = Math.round(ratio * len);
  return "█".repeat(filled) + "░".repeat(len - filled);
}
function rankLabel(level) {
  if (level >= 50) return "💎 أسطورة";
  if (level >= 30) return "🏆 بطل";
  if (level >= 20) return "🥇 خبير";
  if (level >= 10) return "🥈 متقدم";
  if (level >= 5) return "🥉 ماهر";
  return "🌱 مبتدئ";
}

process.once("beforeExit", () => { if (dirty) { try { fs.ensureDirSync(path.dirname(XP_FILE)); fs.writeFileSync(XP_FILE, JSON.stringify(loadXP(), null, 2)); } catch (_) {} } });

module.exports = {
  config: {
    name: "rank",
    aliases: ["level", "xp", "مستوى", "رتبة"],
    version: "3.0",
    author: "DJAMEL",
    countDown: 5,
    role: 0,
    category: "utility",
    description: "عرض مستواك وXP في الغروب",
    guide: { en: "{pn} — مستواك\n{pn} @tag — مستوى شخص آخر\n{pn} top — أعلى 5" }
  },

  onStart: async function ({ event, args, message }) {
    const { senderID, threadID, mentions } = event;
    const sub = String(args[0] || "").toLowerCase();
    const data = loadXP();
    const key = uid => `${threadID}:${uid}`;

    if (sub === "top" || sub === "أعلى") {
      const entries = Object.entries(data)
        .filter(([k]) => k.startsWith(threadID + ":"))
        .map(([k, v]) => ({ uid: k.split(":")[1], xp: Number(v?.xp) || 0 }))
        .sort((a, b) => b.xp - a.xp)
        .slice(0, 5);
      if (!entries.length) return message.reply("📊 لا توجد بيانات بعد.");
      const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];
      const lines = ["╔══════════════════════════╗", "║  🏆 أعلى 5 أعضاء نشاطاً  ║", "╠══════════════════════════╣"];
      entries.forEach((e, i) => lines.push(`║  ${medals[i]} Lv${xpToLevel(e.xp)} — ${e.uid.slice(-6)} — ${e.xp} XP`));
      lines.push("╚══════════════════════════╝");
      return message.reply(lines.join("\n"));
    }

    const targetID = Object.keys(mentions || {})[0] || senderID;
    const k = key(targetID);
    if (!data[k]) data[k] = { xp: 0 };
    const xp = Number(data[k].xp) || 0;
    const level = xpToLevel(xp);
    const nextXP = levelToXP(level + 1);
    const curXP = Math.max(0, xp - levelToXP(level));
    const neededXP = Math.max(1, nextXP - levelToXP(level));
    return message.reply(
      `╔══════════════════════════════╗\n` +
      `║  📊 بطاقة المستوى            ║\n` +
      `╠══════════════════════════════╣\n` +
      `║  🆔 ${targetID}\n` +
      `║  🎖 ${rankLabel(level)}\n` +
      `║  📈 المستوى: ${level}\n` +
      `║  ⭐ XP: ${xp}\n` +
      `║  [${progressBar(curXP, neededXP)}] ${curXP}/${neededXP}\n` +
      `╚══════════════════════════════╝`
    );
  },

  onChat: async function ({ event }) {
    const { senderID, threadID, body = "" } = event;
    if (!senderID || !threadID || !String(body).trim()) return;
    const data = loadXP();
    const k = `${threadID}:${senderID}`;
    if (!data[k]) data[k] = { xp: 0 };
    data[k].xp = (Number(data[k].xp) || 0) + 1;
    scheduleSave();
  }
};
