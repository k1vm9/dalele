/**
 * DAVID V1 — /memory — Group memory controls
 * Copyright © 2025 DJAMEL
 */
"use strict";

const memory = require("../utils/chatMemory");

module.exports = {
  config: {
    name: "memory",
    aliases: ["mem", "ذاكرة", "ذاكره"],
    version: "1.0",
    author: "DJAMEL",
    countDown: 3,
    role: 2,
    category: "ai",
    description: "إحصائيات ومسح ذاكرة دردشة المجموعة",
    guide: { en: "{pn} stats — إحصائيات الذاكرة\n{pn} clear — مسح ذاكرة المجموعة" }
  },

  onStart: async function ({ event, args, message }) {
    const sub = String(args[0] || "stats").toLowerCase();
    if (["clear", "reset", "مسح", "حذف"].includes(sub)) {
      memory.clearThread(event.threadID);
      return message.reply("🧹 تم مسح ذاكرة DAVID الخاصة بهذا الغروب.");
    }

    const s = memory.getStats(event.threadID);
    return message.reply(
      `🧠 DAVID MEMORY\n━━━━━━━━━━━━━━━━\n` +
      `💬 رسائل محفوظة: ${s.messages}\n` +
      `👥 أعضاء معروفون: ${s.users}\n` +
      `⚙️ الوضع: ${s.mode}\n` +
      `📦 الذاكرة محدودة تلقائياً للحفاظ على سرعة البوت.`
    );
  }
};
