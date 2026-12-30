/**
 * DAVID V1 — /chatmode — Group AI conversation mode
 * Copyright © 2025 DJAMEL
 */
"use strict";

const memory = require("../utils/chatMemory");

module.exports = {
  config: {
    name: "chatmode",
    aliases: ["chatai", "دردشة", "وضع-الدردشة"],
    version: "1.0",
    author: "DJAMEL",
    countDown: 3,
    role: 2,
    category: "ai",
    description: "التحكم في طريقة تفاعل DAVID مع دردشة الغروب",
    guide: { en: "{pn} smart — يرد عند مناداته أو الرد عليه\n{pn} always — يشارك تلقائياً مع تباطؤ\n{pn} off — إيقاف الدردشة التلقائية\n{pn} status — الحالة" }
  },

  onStart: async function ({ event, args, message }) {
    const sub = String(args[0] || "status").toLowerCase();
    const current = memory.getMode(event.threadID);

    if (["status", "حالة", "الحالة"].includes(sub)) {
      const labels = { smart: "🧠 SMART — عند المناداة/الرد", always: "💬 ALWAYS — مشاركة تلقائية محدودة", off: "🔕 OFF — متوقف" };
      return message.reply(`🤖 DAVID CHAT MODE\n━━━━━━━━━━━━━━━━\nالحالة: ${labels[current] || current}\n
smart هو الوضع الموصى به للدردشات الكبيرة.`);
    }

    const map = {
      smart: "smart", on: "always", always: "always", تشغيل: "always",
      off: "off", إيقاف: "off", stop: "off", smartmode: "smart", ذكي: "smart"
    };
    const mode = map[sub];
    if (!mode) return message.reply("الاستخدام: /chatmode smart | always | off | status");

    memory.setMode(event.threadID, mode);
    const labels = { smart: "🧠 SMART: سينتظر مناداته أو الرد عليه.", always: "💬 ALWAYS: سيشارك تلقائياً مع حد زمني لمنع الإزعاج.", off: "🔕 OFF: تم إيقاف الرد التلقائي." };
    return message.reply(`✅ تم تحديث وضع DAVID\n${labels[mode]}`);
  }
};
