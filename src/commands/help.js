/**
 * DAVID V1 — /help — Premium command center
 * Copyright © 2025 DJAMEL
 * v6.0
 */
"use strict";

const GROUPS = [
  {
    title: "🛡️ الإدارة والحماية",
    items: [
      ["kick", "طرد عضو من الغروب"],
      ["addadmin", "إدارة مستويات أدمن البوت"],
      ["adduser", "إضافة عضو"],
      ["ban", "حظر عضو من البوت"],
      ["warn", "نظام التحذيرات"],
      ["badwords", "فلتر الكلمات"],
      ["all", "تاق الجميع"],
      ["tag", "إدارة مجموعات التاق"],
    ]
  },
  {
    title: "🔒 أقفال الغروب",
    items: [
      ["nm", "قفل اسم الغروب"],
      ["nick", "قفل الكنيات"],
      ["groupimg", "قفل صورة الغروب"],
      ["groupname", "تغيير اسم الغروب"],
      ["addlock", "تثبيت عدد الأعضاء"],
      ["thread", "ترحيب ووداع وإعدادات الغروب"],
    ]
  },
  {
    title: "💬 الأتمتة",
    items: [
      ["angel", "رسائل Angel الذكية"],
      ["divel", "رسائل دورية عشوائية"],
      ["greet", "رسالة تعريفية"],
    ]
  },
  {
    title: "🎵 الوسائط",
    items: [
      ["song", "YouTube → MP3"],
      ["video", "YouTube → فيديو"],
      ["tiktok", "TikTok بدون علامة مائية"],
      ["pinterest", "بحث صور Pinterest"],
      ["sticker", "تحويل صورة إلى ملصق"],
      ["pair", "اختيار ثنائي عشوائي"],
    ]
  },
  {
    title: "🤖 الذكاء والأدوات",
    items: [
      ["ai", "دردشة AI + ذاكرة المجموعة"],
      ["chatmode", "وضع الدردشة الذكية"],
      ["memory", "إدارة ذاكرة DAVID"],
      ["imagegen", "توليد صور"],
      ["translate", "ترجمة"],
      ["weather", "الطقس"],
      ["webss", "لقطة موقع"],
      ["uid", "Facebook ID"],
      ["info", "معلومات الغروب/الشخص"],
      ["rank", "XP والمستوى"],
    ]
  },
  {
    title: "💰 الاقتصاد",
    items: [
      ["economy", "Wallet / Daily / Bet / Slot / Pay / Top"],
      ["balance", "الرصيد"],
      ["daily", "المكافأة اليومية"],
      ["bet", "رهان 50/50"],
      ["slot", "سلوت"],
      ["pay", "تحويل العملات"],
      ["top", "ترتيب الأغنى"],
    ]
  },
  {
    title: "⚙️ النظام",
    items: [
      ["help", "هذه القائمة"],
      ["uptime", "لوحة حالة GIF متحركة"],
      ["lock", "فتح/قفل الأوامر العامة"],
      ["prefix", "تغيير Prefix"],
      ["autoseen", "رؤية الرسائل"],
      ["chats", "إدارة الغروبات"],
      ["ping", "سرعة الاستجابة"],
      ["getstate", "AppState للمالك"],
    ]
  }
];

const PROTECTED = new Set(["angel", "divel", "nm", "nick", "kick", "addadmin", "addlock", "ban", "warn", "badwords", "groupimg", "groupname", "prefix", "lock", "chatmode", "memory"]);
const DETAIL = {
  uptime: "GIF متحرك بتصميم DAVID V1 يعرض Uptime وPing والذاكرة وعدد الأوامر وNode والمنصة.",
  lock: " /lock off يفتح الأوامر العادية للعامة، بينما /lock on يعيد وضع الأدمن فقط. أوامر الإدارة الحساسة تبقى محمية.",
  economy: " /balance • /daily • /bet 100 • /slot 100 • /pay @user 100 • /top",
  bet: "استخدم /bet 100 أو /bet all. اللعبة 50/50 بعملة البوت فقط.",
  kick: "استخدم /kick @user أو رد على رسالة العضو. الأدمنات المحميون لا يتم طردهم تلقائياً.",
  addadmin: " /addadmin 1|2|3 @user • /addadmin list • /addadmin remove ID",
  ai: "دردشة مباشرة مع DAVID، مع سياق حديث وذاكرة خفيفة للمجموعة. يمكنك مناداته أو الرد على رسالته.",
  chatmode: "smart يرد عند مناداته، always يشارك تلقائياً بحد زمني، off يوقف الدردشة التلقائية.",
  memory: "إحصائيات ذاكرة المجموعة ومسحها عند الحاجة.",
};

function commandCount() {
  const map = global.GoatBot?.commands;
  if (!map?.size) return 0;
  const names = new Set();
  for (const [, cmd] of map) if (cmd?.config?.name) names.add(String(cmd.config.name));
  return names.size;
}

function getCommand(name) {
  const map = global.GoatBot?.commands;
  if (!map) return null;
  return map.get(String(name).toLowerCase()) || null;
}

function roleLabel(role) {
  if (role >= 3) return "👑 Owner";
  if (role >= 2) return "🔑 Admin";
  if (role >= 1) return "🛡️ Lv1";
  return "👤 Public";
}

function buildAll(prefix) {
  const publicMode = global.GoatBot?.config?.adminOnly?.enable === false;
  const lines = [
    "╭────────────────────────────╮",
    "│      ✦ DAVID V1 ✦          │",
    "│     COMMAND CENTER          │",
    "╰────────────────────────────╯",
    `⚡ DJAMEL  •  Prefix: ${prefix}`,
    `🌐 الوضع: ${publicMode ? "PUBLIC" : "ADMIN ONLY"}  •  📦 ${commandCount()} commands`,
    ""
  ];

  for (const group of GROUPS) {
    lines.push(`┌─ ${group.title}`);
    for (const [name, desc] of group.items) {
      const cmd = getCommand(name);
      if (!cmd && name !== "balance" && name !== "daily" && name !== "bet" && name !== "slot" && name !== "pay" && name !== "top") continue;
      const actual = cmd?.config?.name || name;
      const role = cmd?.config?.role ?? (name === "economy" || name === "help" || name === "uptime" ? 0 : 0);
      const lock = PROTECTED.has(actual) ? " 🔒" : "";
      lines.push(`│ ${prefix}${name}${lock} — ${desc}`);
    }
    lines.push("└────────────────────────────");
  }

  lines.push("", `💡 ${prefix}help ai  ← تفاصيل نظام الدردشة والذاكرة`);
  lines.push(`💡 ${prefix}chatmode smart  ← وضع الدردشة الذكية`);
  lines.push(`🔓 ${prefix}lock off  ← فتح الأوامر العادية للعامة`);
  lines.push("🛡️ أوامر angel / divel / nm / nick والإدارة الحساسة تبقى محمية.");
  lines.push("────────────────────────────");
  lines.push("DAVID V1 • Built by DJAMEL");
  return lines.join("\n");
}

function buildOne(raw, prefix) {
  const name = String(raw || "").toLowerCase().replace(/^\//, "");
  const cmd = getCommand(name);
  const canonical = cmd?.config?.name || name;
  const cfg = cmd?.config || {};
  const aliases = Array.isArray(cfg.aliases) ? cfg.aliases.filter(Boolean) : [];
  const usage = cfg.guide?.en
    ? String(cfg.guide.en).replace(/\{p[n]?\}/g, prefix)
    : `${prefix}${canonical}`;
  const desc = DETAIL[canonical] || cfg.description || "لا يوجد وصف إضافي.";
  const role = roleLabel(cfg.role ?? 0);
  const locked = PROTECTED.has(canonical) ? "🔒 محمي" : (cfg.role > 0 ? "🛡️ إداري" : "🌐 عام");

  return [
    "╭────────────────────────────╮",
    `│  ${prefix}${canonical.toUpperCase()}`,
    "╰────────────────────────────╯",
    `📝 ${desc}`,
    "",
    "📌 الاستخدام:",
    ...usage.split("\n").map(x => `  ${x}`),
    "",
    `🔑 الصلاحية: ${role}`,
    `🛡️ الحالة: ${locked}`,
    aliases.length ? `🔀 aliases: ${aliases.join(" • ")}` : "",
    "────────────────────────────",
    "DAVID V1 • DJAMEL"
  ].filter(Boolean).join("\n");
}

module.exports = {
  config: {
    name: "help",
    aliases: ["h", "مساعدة", "أوامر", "commands"],
    version: "6.0",
    author: "DJAMEL",
    countDown: 2,
    role: 0,
    category: "info",
    description: "مركز أوامر DAVID V1 بشكل منظم ومحدث",
    guide: { en: "{pn} — كل الأوامر\n{pn} [command] — تفاصيل أمر" }
  },

  onStart: async function ({ args, message, prefix }) {
    return message.reply(args[0] ? buildOne(args[0], prefix) : buildAll(prefix));
  }
};
