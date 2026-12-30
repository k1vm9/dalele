/**
 * DAVID V1 — /video — universal video downloader
 * Copyright © 2025 DJAMEL
 * YouTube / YouTube Music / TikTok / SoundCloud video URLs where supported
 */
"use strict";

const fs = require("fs-extra");
const media = require("../utils/mediaDownloader");
const ytSearch = require("yt-search");

module.exports = {
  config: {
    name: "video",
    aliases: ["vid", "yt", "youtube", "يوتيوب", "فيديو"],
    version: "6.0",
    author: "DJAMEL",
    countDown: 8,
    role: 0,
    category: "media",
    description: "بحث وتحميل فيديو من YouTube ومصادر مدعومة",
    guide: { en: "{pn} [رابط أو اسم الفيديو]" }
  },

  onStart: async function ({ api, event, args, message }) {
    const input = args.join(" ").trim();
    if (!input) return message.reply(`🎬 /video [رابط أو اسم الفيديو]\n📦 الحد: ${media.MAX_MB}MB`);
    message.react("⏳", event.messageID);

    let url = input;
    let meta = null;
    let file = null;
    try {
      if (!media.isUrl(input)) {
        const results = await ytSearch(input);
        if (!results?.videos?.length) throw new Error(`لا توجد نتائج لـ "${input}"`);
        const best = results.videos[0];
        url = `https://www.youtube.com/watch?v=${best.videoId}`;
        meta = { title: best.title, author: best.author?.name || "", duration: best.timestamp, views: best.views || 0 };
      }
      file = await media.download(url, { audio: false });
      const sizeMB = (fs.statSync(file).size / 1048576).toFixed(2);
      let body = `🎬 ${meta?.title || "الفيديو"}\n📦 ${sizeMB} MB`;
      if (meta?.author) body += `\n📺 ${meta.author}`;
      if (meta?.duration) body += `\n⏱ ${meta.duration}`;
      body += "\n👑 DAVID V1";
      await new Promise((resolve, reject) => {
        api.sendMessage({ body, attachment: fs.createReadStream(file) }, event.threadID, err => err ? reject(err) : resolve());
      });
      message.react("✅", event.messageID);
    } catch (error) {
      message.react("❌", event.messageID);
      const raw = String(error?.stderr || error?.message || error).replace(/\s+/g, " ");
      message.reply(`❌ تعذر تحميل الفيديو.\n${raw.slice(0, 180)}`);
    } finally {
      media.remove(file);
    }
  }
};
