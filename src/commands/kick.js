/**
 * DAVID V1 — /kick — طرد عضو من الغروب
 * Copyright © 2025 DJAMEL
 * v3.0 — safer group-admin aware implementation
 */
"use strict";

function callApi(api, method, ...args) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, data) => {
      if (settled) return;
      settled = true;
      err ? reject(err) : resolve(data);
    };
    try {
      const result = api?.[method]?.(...args, done);
      if (result && typeof result.then === "function") result.then(v => done(null, v)).catch(done);
    } catch (e) { done(e); }
  });
}

module.exports = {
  config: {
    name: "kick",
    aliases: ["طرد", "remove", "kickuser"],
    version: "3.0",
    author: "DJAMEL",
    countDown: 5,
    role: 2,
    category: "management",
    description: "طرد عضو أو عدة أعضاء من الغروب بأمان",
    guide: { en: "{pn} @tag — أو رد على رسالة الشخص\n{pn} @a @b — عدة أعضاء" }
  },

  onStart: async function ({ api, event, message }) {
    const threadID = String(event.threadID);
    const mentions = event.mentions || {};
    const targets = [...new Set(
      Object.keys(mentions).length
        ? Object.keys(mentions)
        : event.messageReply?.senderID
          ? [String(event.messageReply.senderID)]
          : []
    )];

    if (!targets.length) {
      return message.reply(
        "👢 /kick\n" +
        "━━━━━━━━━━━━━━━━\n" +
        "• /kick @شخص\n" +
        "• رد على رسالة الشخص بـ /kick\n" +
        "• يمكنك تاق أكثر من شخص."
      );
    }

    const botID = String(api.getCurrentUserID?.() || global.GoatBot?.botID || "");
    const senderID = String(event.senderID || "");

    let info = null;
    try { info = await callApi(api, "getThreadInfo", threadID); } catch (_) {}
    const groupAdmins = new Set((info?.adminIDs || []).map(String));

    const ownerGuard = require("../utils/ownerGuard");
    await ownerGuard.ensureOwnerAdmin(api, threadID);

    const protectedIDs = new Set([
      botID,
      senderID,
      String(global.GoatBot?.config?.ownerID || ""),
      ...(global.GoatBot?.config?.superAdminBot || []).map(String)
    ].filter(Boolean));

    let done = 0;
    const skipped = [];
    const failed = [];

    for (const uid of targets) {
      const id = String(uid);
      if (ownerGuard.isOwner(id)) {
        skipped.push("الحساب المحمي");
        continue;
      }
      if (protectedIDs.has(id)) {
        skipped.push("حساب محمي");
        continue;
      }
      if (groupAdmins.has(id)) {
        skipped.push(`${id} (أدمن غروب)`);
        continue;
      }
      try {
        await callApi(api, "removeUserFromGroup", id, threadID);
        done++;
      } catch (e) {
        failed.push(`${id}${e?.message ? ` — ${String(e.message).slice(0, 45)}` : ""}`);
      }
    }

    const lines = ["👢 نتيجة الطرد", "━━━━━━━━━━━━━━━━"];
    if (done) lines.push(`✅ تم طرد: ${done}`);
    if (skipped.length) lines.push(`🛡️ تم تجاوز: ${skipped.length}`);
    if (failed.length) lines.push(`❌ فشل: ${failed.length}`);
    if (skipped.length) lines.push(`\n🛡️ ${skipped.slice(0, 3).join("\n🛡️ ")}`);
    if (failed.length) lines.push(`\n❌ ${failed.slice(0, 3).join("\n❌ ")}`);
    if (!done && !failed.length) lines.push("ℹ️ لم يتم تنفيذ أي طرد.");
    if (!done && failed.length) lines.push("\nتأكد أن البوت أدمن في الغروب.");

    return message.reply(lines.join("\n"));
  }
};
