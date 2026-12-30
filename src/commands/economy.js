/**
 * DAVID V1 — Economy System
 * Copyright © 2025 DJAMEL
 * v3.0 — fixed aliases, safer persistence, polished wallet/bet/slot/pay
 */
"use strict";

const fs = require("fs-extra");
const path = require("path");

const ECON_FILE = path.join(process.cwd(), "database", "data", "economy.json");
const START_BALANCE = 1000;
const DAILY_BASE = 500;
const DAILY_COOLDOWN = 24 * 60 * 60 * 1000;
const BET_COOLDOWN = 1200;

let db = null;
let lastSave = 0;
const actionAt = new Map();

function load() {
  if (db) return db;
  try {
    db = fs.existsSync(ECON_FILE)
      ? JSON.parse(fs.readFileSync(ECON_FILE, "utf8")) || {}
      : {};
  } catch (_) { db = {}; }
  return db;
}

function save() {
  load();
  fs.ensureDirSync(path.dirname(ECON_FILE));
  const tmp = `${ECON_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, ECON_FILE);
  lastSave = Date.now();
}

function user(uid) {
  load();
  const id = String(uid);
  if (!db[id] || typeof db[id] !== "object") {
    db[id] = {
      balance: START_BALANCE,
      dailyAt: 0,
      wins: 0,
      losses: 0,
      games: 0,
      earned: 0,
      spent: 0,
      streak: 0,
      lastSeen: Date.now()
    };
  }
  const u = db[id];
  u.balance = Math.max(0, Number(u.balance) || 0);
  u.dailyAt = Number(u.dailyAt) || Number(u.daily) || 0;
  u.wins = Number(u.wins) || 0;
  u.losses = Number(u.losses) || 0;
  u.games = Number(u.games) || 0;
  u.earned = Number(u.earned) || 0;
  u.spent = Number(u.spent) || 0;
  u.streak = Number(u.streak) || 0;
  u.lastSeen = Date.now();
  return u;
}

function fmt(n) {
  n = Math.floor(Number(n) || 0);
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

function parseAmount(raw, balance) {
  const value = String(raw || "").trim().toLowerCase();
  if (["all", "max", "كل", "الكل"].includes(value)) return Math.floor(balance);
  const m = value.match(/^(\d+(?:\.\d+)?)(k|m|b)?$/i);
  if (!m) return 0;
  const mult = m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : m[2] === "b" ? 1e9 : 1;
  return Math.floor(Number(m[1]) * mult);
}

function cooldown(id) {
  const now = Date.now();
  const last = actionAt.get(String(id)) || 0;
  if (now - last < BET_COOLDOWN) return Math.ceil((BET_COOLDOWN - (now - last)) / 100) / 10;
  actionAt.set(String(id), now);
  return 0;
}

const SLOT_ITEMS = ["🍒", "🍋", "🍊", "🍉", "🔔", "⭐", "💎", "🎰"];
function spin() { return SLOT_ITEMS[Math.floor(Math.random() * SLOT_ITEMS.length)]; }
function slotMultiplier(a, b, c) {
  if (a === b && b === c) {
    if (a === "💎") return 10;
    if (a === "🎰") return 7;
    if (a === "⭐") return 5;
    return 3;
  }
  if (a === b || b === c || a === c) return 1.5;
  return 0;
}

function getTarget(event) {
  return Object.keys(event.mentions || {})[0] || event.senderID;
}

function commandFromContext(commandName, args) {
  const invoked = String(commandName || "").toLowerCase();
  if (["balance", "bal", "رصيد"].includes(invoked)) return ["balance", args];
  if (["daily", "يومي"].includes(invoked)) return ["daily", args];
  if (["bet", "رهان"].includes(invoked)) return ["bet", args];
  if (["slot", "سلوت"].includes(invoked)) return ["slot", args];
  if (["pay", "تحويل"].includes(invoked)) return ["pay", args];
  if (["top", "rich", "اغنى", "الأغنى"].includes(invoked)) return ["top", args];
  const sub = String(args[0] || "balance").toLowerCase();
  return [sub, args.slice(1)];
}

module.exports = {
  config: {
    name: "economy",
    aliases: ["balance", "bal", "daily", "bet", "slot", "pay", "top", "rich", "رصيد", "يومي", "رهان", "تحويل"],
    version: "3.0",
    author: "DJAMEL",
    countDown: 2,
    role: 0,
    category: "economy",
    description: "اقتصاد الغروب: رصيد، يومي، رهان، سلوت، تحويل وترتيب الأغنياء",
    guide: {
      en: "{pn} / {pn} balance — الرصيد\n{pn} daily — المكافأة اليومية\n{pn} bet 100 — رهان\n{pn} slot 100 — سلوت\n{pn} pay @user 100 — تحويل\n{pn} top — الأغنى"
    }
  },

  onStart: async function ({ event, args, message, commandName }) {
    const [sub, subArgs] = commandFromContext(commandName, args);
    const senderID = String(event.senderID);
    const prefix = global.GoatBot?.config?.prefix || "/";

    // Balance
    if (["balance", "bal", "رصيد"].includes(sub)) {
      const targetID = String(getTarget(event));
      const target = user(targetID);
      save();
      const self = targetID === senderID;
      return message.reply(
        `💳 DAVID WALLET\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `${self ? "👤 حسابك" : `👤 ${targetID}`}\n\n` +
        `💰 الرصيد   ${fmt(target.balance)} 🪙\n` +
        `🏆 الفوز    ${target.wins}\n` +
        `💀 الخسارة  ${target.losses}\n` +
        `🎮 الألعاب  ${target.games}\n` +
        `━━━━━━━━━━━━━━━━━━`
      );
    }

    // Daily
    if (["daily", "يومي"].includes(sub)) {
      const u = user(senderID);
      const now = Date.now();
      const diff = now - u.dailyAt;
      if (diff < DAILY_COOLDOWN) {
        const rem = DAILY_COOLDOWN - diff;
        const h = Math.floor(rem / 3600000);
        const m = Math.floor((rem % 3600000) / 60000);
        return message.reply(`⏳ المكافأة اليومية مستعملة.\n🕒 العودة بعد ${h}س ${m}د.`);
      }
      const wasYesterday = diff < 48 * 60 * 60 * 1000;
      u.streak = wasYesterday ? u.streak + 1 : 1;
      const bonus = DAILY_BASE + Math.min(1000, (u.streak - 1) * 50);
      u.balance += bonus;
      u.earned += bonus;
      u.dailyAt = now;
      save();
      return message.reply(
        `🎁 DAILY REWARD\n━━━━━━━━━━━━━━━━━━\n` +
        `🪙 +${fmt(bonus)} عملة\n` +
        `🔥 Streak: ${u.streak}\n` +
        `💰 الرصيد: ${fmt(u.balance)}\n━━━━━━━━━━━━━━━━━━`
      );
    }

    // Bet
    if (["bet", "رهان"].includes(sub)) {
      const wait = cooldown(senderID);
      if (wait) return message.reply(`⏳ انتظر ${wait}s قبل رهان آخر.`);
      const u = user(senderID);
      const amount = parseAmount(subArgs[0], u.balance);
      if (!amount || amount < 10) return message.reply(`⚠️ المبلغ يجب أن يكون 10 على الأقل. مثال: ${prefix}bet 100`);
      if (amount > u.balance) return message.reply(`❌ رصيدك ${fmt(u.balance)} فقط.`);

      const win = Math.random() < 0.5;
      u.games++;
      if (win) {
        u.balance += amount;
        u.wins++;
        u.earned += amount;
      } else {
        u.balance -= amount;
        u.losses++;
        u.spent += amount;
      }
      save();
      return message.reply(
        `${win ? "🟢 فوز" : "🔴 خسارة"}\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `${win ? `+${fmt(amount)}` : `-${fmt(amount)}`} 🪙\n` +
        `💰 الرصيد: ${fmt(u.balance)}\n` +
        `🎲 الاحتمال: 50/50`
      );
    }

    // Slot
    if (["slot", "سلوت"].includes(sub)) {
      const wait = cooldown(senderID);
      if (wait) return message.reply(`⏳ انتظر ${wait}s قبل لعبة أخرى.`);
      const u = user(senderID);
      const amount = parseAmount(subArgs[0], u.balance);
      if (!amount || amount < 10) return message.reply(`⚠️ المبلغ يجب أن يكون 10 على الأقل.`);
      if (amount > u.balance) return message.reply(`❌ رصيدك ${fmt(u.balance)} فقط.`);

      const [a, b, c] = [spin(), spin(), spin()];
      const mult = slotMultiplier(a, b, c);
      const payout = Math.floor(amount * mult);
      u.balance -= amount;
      u.balance += payout;
      u.games++;
      if (payout > amount) { u.wins++; u.earned += payout - amount; }
      else if (payout === 0) { u.losses++; u.spent += amount; }
      save();

      const label = mult >= 3 ? "🎉 JACKPOT" : mult > 0 ? "🟢 WIN" : "🔴 MISS";
      return message.reply(
        `🎰 DAVID SLOT\n━━━━━━━━━━━━━━━━━━\n` +
        `   ${a}  ${b}  ${c}\n\n` +
        `${label}  ×${mult}\n` +
        `${payout ? `🪙 +${fmt(payout)}` : `🪙 -${fmt(amount)}`}\n` +
        `💰 الرصيد: ${fmt(u.balance)}\n━━━━━━━━━━━━━━━━━━`
      );
    }

    // Pay
    if (["pay", "تحويل"].includes(sub)) {
      const targetID = Object.keys(event.mentions || {})[0];
      const amount = parseAmount(subArgs.find(x => /^(?:\d|all|max)/i.test(x)) || subArgs[0], user(senderID).balance);
      if (!targetID || !amount || amount < 1) return message.reply(`⚠️ الاستخدام: ${prefix}pay @شخص 100`);
      if (String(targetID) === senderID) return message.reply("❌ لا يمكنك التحويل لنفسك.");

      const sender = user(senderID);
      if (amount > sender.balance) return message.reply(`❌ رصيدك ${fmt(sender.balance)} فقط.`);
      const receiver = user(targetID);
      sender.balance -= amount;
      sender.spent += amount;
      receiver.balance += amount;
      receiver.earned += amount;
      save();
      return message.reply(`✅ تم تحويل ${fmt(amount)} 🪙\n💰 رصيدك: ${fmt(sender.balance)}`);
    }

    // Top
    if (["top", "rich", "اغنى", "الأغنى"].includes(sub)) {
      load();
      const rows = Object.entries(db)
        .sort((a, b) => (Number(b[1]?.balance) || 0) - (Number(a[1]?.balance) || 0))
        .slice(0, 10);
      if (!rows.length) return message.reply("📊 لا توجد بيانات اقتصاد بعد.");
      const lines = ["🏆 DAVID WEALTH", "━━━━━━━━━━━━━━━━━━"];
      rows.forEach(([id, u], i) => lines.push(`${i + 1}. ${id} — ${fmt(u.balance)} 🪙`));
      lines.push("━━━━━━━━━━━━━━━━━━");
      return message.reply(lines.join("\n"));
    }

    return message.reply(
      `💰 DAVID ECONOMY\n━━━━━━━━━━━━━━━━━━\n` +
      `${prefix}balance — رصيدك\n` +
      `${prefix}daily — مكافأة يومية\n` +
      `${prefix}bet 100 — رهان 50/50\n` +
      `${prefix}slot 100 — سلوت\n` +
      `${prefix}pay @شخص 100 — تحويل\n` +
      `${prefix}top — ترتيب الأغنى\n━━━━━━━━━━━━━━━━━━`
    );
  }
};
