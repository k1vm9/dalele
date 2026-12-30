/**
 * DAVID V1 — /addlock — قفل عدد المجموعة
 * Copyright © 2025 DJAMEL — v4.0
 *
 * عند مغادرة أي شخص للمجموعة، يُضاف أحد حسابات المالك تلقائياً
 * لإبقاء عدد الأعضاء ثابتاً.
 *
 * الاستخدام:
 *  /addlock [UID/link] ...                 — ضبط حسابات المجموعة الحالية
 *  /addlock Group:GROUP_ID [UID/link] ...  — ضبط حسابات مجموعة محددة
 *  /addlock on                              — تفعيل للمجموعة الحالية
 *  /addlock off                             — إيقاف للمجموعة الحالية
 *  /addlock status                          — عرض الحالة
 *  /addlock list                            — عرض كل المجموعات المضبوطة
 *  /addlock clear                           — مسح روابط المجموعة الحالية
 */
"use strict";
const axios = require("axios");
const addLockManager = require("../utils/addLockManager");

function loadConfig() { return addLockManager.loadConfig(); }
function saveConfig(cfg) { return addLockManager.saveConfig(cfg); }
function normalizeGroup(data) { return addLockManager.normalizeGroup(data); }

// ── صلاحيات ──────────────────────────────────────────────────────────────────
function isBotAdmin(id) {
  const cfg = global.GoatBot?.config || {};
  const sid = String(id);
  return [cfg.ownerID, ...(cfg.superAdminBot || []), ...(cfg.adminBot || [])]
    .filter(Boolean).map(String).includes(sid);
}

// ── استخراج UID من رابط فيسبوك ──────────────────────────────────────────────
function extractUID(raw) {
  const s = String(raw || "").trim();
  // رقم مباشر
  if (/^\d{8,20}$/.test(s)) return s;
  // profile.php?id=123
  const m1 = s.match(/profile\.php\?[^"]*id=(\d+)/);
  if (m1) return m1[1];
  // /100xxx (id في المسار)
  const m2 = s.match(/facebook\.com\/(\d{8,20})\/?/);
  if (m2) return m2[1];
  return null; // اسم مستخدم — سنتعامل معه لاحقاً
}

// ── محاولة حل username إلى UID عبر HTTP ─────────────────────────────────────
async function resolveUsername(raw) {
  const uid = extractUID(raw);
  if (uid) return uid;
  // استخراج username
  const m = String(raw).match(/facebook\.com\/([^/?#]+)/);
  if (!m) return null;
  const username = m[1].replace(/^@/, "");
  if (["profile.php", "groups", "pages", "events"].includes(username)) return null;
  try {
    const r = await axios.get(`https://www.facebook.com/${username}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" },
      timeout: 10000, maxRedirects: 3,
    });
    const m2 = r.data.match(/"userID":"(\d+)"|"USER_ID":"(\d+)"|entity_id["\s:]+(\d{8,})/);
    if (m2) return m2[1] || m2[2] || m2[3];
  } catch (_) {}
  return null;
}

function uniqueIDs(values) {
  return [...new Set((Array.isArray(values) ? values : []).map(v => {
    if (v && typeof v === "object") return v.id || v.userID || v.fbId || v.uid || "";
    return v;
  }).map(v => String(v || "").trim()).filter(Boolean))];
}

function reconcileAddLock(api, tid) {
  return addLockManager.reconcile(api, tid);
}

function parseAddLockArgs(args, currentTid) {
  const first = String(args[0] || "").trim();
  const explicit = first.match(/^(?:group|groupid|g)\s*:\s*(\d{8,30})$/i);
  if (explicit) {
    return {
      targetTid: explicit[1],
      values: args.slice(1),
      activateOnly: args.length === 1
    };
  }

  if (
    /^(?:group|groupid|g)$/i.test(first) &&
    /^\d{8,30}$/.test(String(args[1] || ""))
  ) {
    return {
      targetTid: String(args[1]),
      values: args.slice(2),
      activateOnly: args.length === 2
    };
  }

  return {
    targetTid: String(currentTid),
    values: args.slice(),
    activateOnly: false
  };
}

// ─────────────────────────────────────────────────────────────────────────────

module.exports = {
  config: {
    name: "addlock",
    aliases: ["قفل-الأعضاء", "memberlock"],
    version: "4.0",
    author: "DJAMEL",
    countDown: 5,
    role: 2,
    category: "management",
    description: "قفل عدد أعضاء المجموعة — يُضاف حساب تلقائياً عند مغادرة أي شخص",
    guide: {
      en:
        "{pn} UID/link UID/link ... — ضبط حسابات المجموعة الحالية\n" +
        "{pn} Group:GROUP_ID UID/link ... — ضبط مجموعة محددة\n" +
        "{pn} Group:GROUP_ID — تفعيل إعدادات مجموعة محفوظة\n" +
        "{pn} on  — تفعيل للمجموعة الحالية\n" +
        "{pn} off — إيقاف للمجموعة الحالية\n" +
        "{pn} status — عرض الحالة\n" +
        "{pn} list   — كل المجموعات المضبوطة\n" +
        "{pn} clear  — مسح روابط المجموعة الحالية",
    },
  },

  onStart: async function ({ api, event, args, message }) {
    if (!isBotAdmin(event.senderID))
      return message.reply("⛔ هذا الأمر للمالك والأدمن فقط.");

    addLockManager.normalizeAllConfig();
    const tid = String(event.threadID);
    const cfg = loadConfig();
    const sub = (args[0] || "").toLowerCase();

    // ── /addlock on ───────────────────────────────────────────────────────
    if (sub === "on" || sub === "تفعيل") {
      if (!(cfg[tid]?.accounts || cfg[tid]?.links || []).length)
        return message.reply(
          "⚠️ لا توجد روابط لهذه المجموعة بعد.\n" +
          `استخدم: /addlock UID/link UID/link ...`
        );
      cfg[tid].enabled = true;
      saveConfig(cfg);
      // إذا كانت هناك سعة شاغرة، ابدأ الإضافة مباشرة بدون انتظار مغادرة جديدة.
      reconcileAddLock(api, tid).catch(() => {});
      return message.reply(
        "╔══════════════════════════════╗\n" +
        "║  ✅ تم تفعيل AddLock         ║\n" +
        "╠══════════════════════════════╣\n" +
          `║  الحسابات: ${(cfg[tid].accounts || cfg[tid].links || []).length} حساب              ║\n` +
        "║  عند مغادرة أي عضو سيُضاف  ║\n" +
        "║  أحد حساباتك تلقائياً      ║\n" +
        "╚══════════════════════════════╝"
      );
    }

    // ── /addlock off ──────────────────────────────────────────────────────
    if (sub === "off" || sub === "إيقاف") {
      if (cfg[tid]) { cfg[tid].enabled = false; saveConfig(cfg); }
      return message.reply(
        "╔══════════════════════════════╗\n" +
        "║  🔓 تم إيقاف AddLock         ║\n" +
        "╚══════════════════════════════╝"
      );
    }

    // ── /addlock status ───────────────────────────────────────────────────
    if (sub === "status" || sub === "حالة") {
      const data  = cfg[tid];
      const state = data?.enabled ? "✅ مفعّل" : "⏹ موقوف";
      const count = data?.accounts?.length || data?.links?.length || 0;
      return message.reply(
        "╔══════════════════════════════╗\n" +
        "║  🔒 AddLock — الحالة         ║\n" +
        "╠══════════════════════════════╣\n" +
        `║  الحالة : ${state.padEnd(18)}║\n` +
        `║  الروابط: ${String(count).padEnd(18)}║\n` +
          `║  المعلّق: ${String(data?.pending || 0).padEnd(18)}║\n` +
        (count
          ? (data.accounts || data.links || []).map((l, i) => `║  ${i + 1}. ${String(l).slice(0, 26)}\n`).join("")
          : "║  لا توجد روابط مضبوطة      ║\n") +
        "╚══════════════════════════════╝"
      );
    }

    // ── /addlock clear ────────────────────────────────────────────────────
    if (sub === "clear" || sub === "مسح") {
      delete cfg[tid];
      saveConfig(cfg);
      return message.reply("✅ تم مسح إعدادات AddLock لهذه المجموعة.");
    }

    // ── /addlock list ─────────────────────────────────────────────────────
    if (sub === "list" || sub === "قائمة") {
      const entries = Object.entries(cfg);
      if (!entries.length)
        return message.reply("📋 لا توجد مجموعات مضبوطة في AddLock.");
      const lines = [
        "╔══════════════════════════════╗",
        "║  📋 AddLock — المجموعات      ║",
        "╠══════════════════════════════╣",
      ];
      for (const [id, data] of entries) {
        lines.push(`║  ${(data?.enabled ? "✅" : "⏹")} ID: ${id}`);
        lines.push(`║     حسابات: ${data?.accounts?.length || data?.links?.length || 0}`);
      }
      lines.push("╚══════════════════════════════╝");
      return message.reply(lines.join("\n"));
    }

    const parsed = parseAddLockArgs(args, tid);
    const targetTid = parsed.targetTid;
    const linkArgs = parsed.values;

    if (parsed.activateOnly) {
      if (!cfg[targetTid]) {
        return message.reply("❌ هذه المجموعة غير مجهزة بعد.");
      }
      cfg[targetTid].enabled = true;
      saveConfig(cfg);
      reconcileAddLock(api, targetTid).catch(() => {});
      return message.reply(`✅ تم تفعيل AddLock للمجموعة ${targetTid}`);
    }

    if (!linkArgs.length) {
      return message.reply(
        "╔══════════════════════════════════════╗\n" +
        "║  🔒 AddLock — تعليمات الاستخدام      ║\n" +
        "╠══════════════════════════════════════╣\n" +
        "║  ضبط روابط:                          ║\n" +
        "║  /addlock Group:ID UID/link ...      ║\n" +
        "║  أو في الغروب الحالي:               ║\n" +
      "║  /addlock [UID أو رابط] ...          ║\n" +
        "╠══════════════════════════════════════╣\n" +
        "║  /addlock on     — تفعيل             ║\n" +
        "║  /addlock off    — إيقاف             ║\n" +
        "║  /addlock status — الحالة            ║\n" +
        "║  /addlock list   — كل المجموعات     ║\n" +
        "╚══════════════════════════════════════╝"
      );
    }

    message.react("⏳", event.messageID);

    // معالجة الروابط
    const resolvedLinks = [];
    const failedLinks   = [];

    for (const raw of linkArgs) {
      const uid = await resolveUsername(raw);
      if (uid) resolvedLinks.push({ raw, uid });
      else     failedLinks.push(raw);
    }

    if (!resolvedLinks.length) {
      message.react("❌", event.messageID);
      return message.reply(
        "❌ لم يتم حل أي رابط إلى UID.\n" +
        "تأكد من الروابط أو استخدم UID مباشرة (أرقام فقط)."
      );
    }

    if (!cfg[targetTid]) {
      cfg[targetTid] = {
        enabled: false,
        accounts: [],
        links: [],
        pending: 0,
        lastEventAt: 0,
        lastSuccessAt: 0,
        retryAt: 0,
        inFlight: null
      };
    }
    normalizeGroup(cfg[targetTid]);
    cfg[targetTid].accounts = uniqueIDs([
      ...cfg[targetTid].accounts,
      ...resolvedLinks.map(link => link.uid)
    ]);
    cfg[targetTid].links = cfg[targetTid].accounts.slice();
    cfg[targetTid].enabled = true;
    saveConfig(cfg);
    reconcileAddLock(api, targetTid).catch(() => {});

    message.react("✅", event.messageID);
    const lines = [
      "╔══════════════════════════════╗",
      "║  ✅ تم ضبط AddLock           ║",
      "╠══════════════════════════════╣",
      `║  المجموعة : ${targetTid.slice(0, 17)}`,
      `║  الحسابات المحفوظة : ${cfg[targetTid].accounts.length}`,
    ];
    resolvedLinks.forEach((l, i) =>
      lines.push(`║  ${i + 1}. UID: ${l.uid.slice(0, 18)}`)
    );
    if (failedLinks.length)
      lines.push(`║  ⚠️ لم يُحل: ${failedLinks.length} رابط`);
    lines.push("╠══════════════════════════════╣");
    lines.push("║  تم التفعيل تلقائياً        ║");
    lines.push("╚══════════════════════════════╝");
    return message.reply(lines.join("\n"));
  },

  // ── كشف مغادرة الأعضاء وإضافة حساب بديل ────────────────────────────────────
  onEvent: async function ({ api, event }) {
    try {
      await addLockManager.onEvent(api, event);
    } catch (error) {
      global.log?.error?.("ADDLOCK", `تعذر معالجة حدث المجموعة: ${error.message}`);
    }
  },
  reconcile: reconcileAddLock,
};
