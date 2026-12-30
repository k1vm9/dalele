/**
 * DAVID V1 — /tiktok — TikTok downloader/search
 * Copyright © 2025 DJAMEL
 * Direct URL uses yt-dlp first, API fallback only when configured.
 */
"use strict";

const fs = require("fs-extra");
const axios = require("axios");
const media = require("../utils/mediaDownloader");

const SEARCH_API = process.env.TIKTOK_SEARCH_API || "https://www.tikwm.com/api/feed/search";
const DIRECT_API = process.env.TIKTOK_API_URL || "https://www.tikwm.com/api/";
const TMP = media.ROOT_TMP;

function fmtViews(n) {
  if (!n) return "0";
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(n);
}

async function apiDownload(url, out) {
  const r = await axios.get(`${DIRECT_API}?url=${encodeURIComponent(url)}`, { timeout: 20000, headers: { "User-Agent": "Mozilla/5.0" } });
  const data = r.data?.data;
  const videoUrl = data?.hdplay || data?.play || data?.wmplay;
  if (!videoUrl) throw new Error("مصدر TikTok لم يعط رابط فيديو");
  const file = await axios.get(videoUrl, { responseType: "stream", timeout: 120000, maxContentLength: media.MAX_BYTES, headers: { "User-Agent": "Mozilla/5.0", Referer: "https://www.tiktok.com/" } });
  await new Promise((resolve, reject) => {
    const w = fs.createWriteStream(out);
    file.data.pipe(w); file.data.on("error", reject); w.on("error", reject); w.on("finish", resolve);
  });
  return data;
}

module.exports = {
  config: {
    name: "tiktok",
    aliases: ["tik", "tt", "تيك"],
    version: "5.0",
    author: "DJAMEL",
    countDown: 10,
    role: 0,
    category: "media",
    description: "تحميل فيديو TikTok مع fallback متعدد",
    guide: { en: "{pn} [رابط TikTok أو كلمة بحث]" }
  },

  onStart: async function ({ api, event, args, message }) {
    const input = args.join(" ").trim();
    if (!input) return message.reply("❗ أرسل رابط TikTok أو كلمة بحث.");
    message.react("⏳", event.messageID);
    let file = null;
    try {
      if (/tiktok\.com|vm\.tiktok/i.test(input)) {
        file = await media.download(input, { audio: false });
        await new Promise((resolve, reject) => api.sendMessage({ body: "🎵 TikTok\n👑 DAVID V1", attachment: fs.createReadStream(file) }, event.threadID, e => e ? reject(e) : resolve()));
        message.react("✅", event.messageID);
        return;
      }

      const r = await axios.get(SEARCH_API, { params: { keywords: input, count: 5, cursor: 0, hd: 1 }, timeout: 20000, headers: { "User-Agent": "Mozilla/5.0" } });
      const videos = r.data?.data?.videos || [];
      if (!videos.length) throw new Error("لم أجد نتائج TikTok");
      const lines = videos.map((v, i) => `${i + 1}️⃣ ${(v.title || v.content_desc || "بلا عنوان").slice(0, 60)}\n   👤 ${v.author?.nickname || v.author?.unique_id || ""} · 👁 ${fmtViews(v.play_count)}`).join("\n\n");
      const sent = await message.reply(`🎵 نتائج TikTok لـ: ${input}\n━━━━━━━━━━━━\n${lines}\n━━━━━━━━━━━━\nأرسل رقم النتيجة لتحميلها.`);
      global.GoatBot.onReply.set(`tik_${sent.messageID}`, {
        messageID: sent.messageID, author: event.senderID, ts: Date.now(),
        callback: async ({ api: a, event: re, message: rm }) => {
          global.GoatBot.onReply.delete(`tik_${sent.messageID}`);
          const index = Number(re.body?.trim()) - 1;
          if (!Number.isInteger(index) || index < 0 || index >= videos.length) return rm.reply("❌ رقم غير صالح.");
          const v = videos[index];
          let out = null;
          try {
            out = await media.download(v.play || v.hdplay || v.wmplay, { audio: false });
          } catch (_) {
            out = require("path").join(TMP, `tik-${Date.now()}.mp4`);
            await apiDownload(v.play || v.hdplay || v.wmplay, out);
          }
          try {
            await new Promise((resolve, reject) => a.sendMessage({ body: `🎵 ${(v.title || v.content_desc || "TikTok").slice(0, 100)}\n👑 DAVID V1`, attachment: fs.createReadStream(out) }, re.threadID, e => e ? reject(e) : resolve()));
          } finally { media.remove(out); }
        }
      });
    } catch (e) {
      message.react("❌", event.messageID);
      message.reply(`❌ تعذر تحميل TikTok.\n${String(e?.stderr || e?.message || e).replace(/\s+/g, " ").slice(0, 180)}`);
    } finally { media.remove(file); }
  }
};
