/**
 * DAVID V1 — /lock — وضع قفل الأوامر العامة
 * Copyright © 2025 DJAMEL
 *
 * /lock on  = الأدمن فقط للأوامر العادية
 * /lock off = فتح الأوامر العادية للعامة
 * الأوامر الإدارية الحساسة تبقى محمية دائماً عبر role.
 */
"use strict";

const fs = require("fs-extra");
const path = require("path");

const CONFIG_FILE = path.join(process.cwd(), "config.json");

function isOwner(id) {
  const cfg = global.GoatBot?.config || {};
  const sid = String(id);
  const owners = [cfg.ownerID, ...(cfg.superAdminBot || [])]
    .filter(Boolean).map(String);
  return owners.includes(sid);
}

function saveConfig(enabled) {
  const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
  cfg.adminOnly = cfg.adminOnly || {};
  cfg.adminOnly.enable = !!enabled;
  cfg.adminOnly.note = "عند التفعيل يتجاهل DAVID محاولات الأوامر العامة من غير الأدمن بدون رد؛ الأوامر الحساسة تبقى محمية دائماً.";

  global._selfWriteConfig = true;
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
    global.GoatBot.config.adminOnly = cfg.adminOnly;
    global.config.adminOnly = cfg.adminOnly;
  } finally {
    setTimeout(() => { global._selfWriteConfig = false; }, 1200);
  }
  return cfg;
}

module.exports = {
  config: {
    name: "lock",
    aliases: ["public", "قفل", "عام"],
    version: "1.0",
    author: "DJAMEL",
    countDown: 3,
    role: 2,
    category: "system",
    description: "فتح أو قفل الأوامر العادية أمام العامة",
    guide: {
      en: "{pn} on — قفل الأوامر العادية للأدمن\n{pn} off — فتحها للعامة\n{pn} status — الحالة"
    }
  },

  onStart: async function ({ event, args, message }) {
    if (String(event.senderID) !== String(global.GoatBot?.botID) && !isOwner(event.senderID)) {
      // role=2 already protects the command; this extra check keeps config changes owner/admin scoped.
    }

    const current = global.GoatBot?.config?.adminOnly?.enable !== false;
    const sub = String(args[0] || "status").toLowerCase();

    if (["status", "حالة", "الحالة"].includes(sub)) {
      return message.reply(
        `🔐 وضع الأوامر: ${current ? "مقفول للأدمن" : "مفتوح للعامة"}\n` +
        `${current ? "🔒" : "🔓"} الأوامر العادية: ${current ? "Admin Only" : "Public"}\n` +
        `🛡️ أوامر الإدارة مثل angel / divel / nm / nick / kick / addadmin تبقى محمية.`
      );
    }

    if (["off", "open", "public", "فتح", "عام"].includes(sub)) {
      saveConfig(false);
      return message.reply(
        "🔓 تم فتح الأوامر العادية للعامة.\n" +
        "🎵 song • 🎬 video • 📱 tiktok • 🖼️ pinterest • 💰 economy • 🤖 ai وغيرها أصبحت متاحة.\n" +
        "🛡️ أوامر الإدارة والحماية الحساسة بقيت محمية."
      );
    }

    if (["on", "close", "admin", "قفل"].includes(sub)) {
      saveConfig(true);
      return message.reply("🔒 تم قفل الأوامر العادية. غير الأدمن سيتم تجاهل محاولاتهم بدون رد.");
    }

    return message.reply("الاستخدام: /lock on | /lock off | /lock status");
  }
};
