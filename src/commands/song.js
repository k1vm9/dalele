/**
 * DAVID V1 — /song — MP3 downloader
 * Copyright © 2025 DJAMEL
 * YouTube / YouTube Music / SoundCloud + Spotify track resolver
 */
"use strict";

const fs = require("fs-extra");
const path = require("path");
const ytSearch = require("yt-search");
const spotifyInfo = require("spotify-url-info")(global.fetch);
const media = require("../utils/mediaDownloader");

function isYouTubeMusic(v) { return /music\.youtube\.com/i.test(v); }
function isSoundCloud(v) { return /soundcloud\.com/i.test(v); }
function isSpotify(v) { return /open\.spotify\.com|spotify\.com/i.test(v); }

async function resolveSpotify(url) {
  const data = await spotifyInfo.getPreview(url);
  const title = data?.title || data?.name;
  const artist = data?.artist || data?.artists?.map(a => a.name).join(", ");
  if (!title) throw new Error("تعذر قراءة بيانات Spotify");
  return { title, artist: artist || "", query: `${title} ${artist || ""}`.trim() };
}

module.exports = {
  config: {
    name: "song",
    aliases: ["mp3", "music", "اغنية", "أغنية", "موسيقى", "youtubeMusic", "ytmusic", "soundcloud", "spotify"],
    version: "4.0",
    author: "DJAMEL",
    countDown: 10,
    role: 0,
    category: "media",
    description: "تحميل صوت MP3 من YouTube/YouTube Music/SoundCloud أو حل رابط Spotify إلى النسخة المتاحة على YouTube",
    guide: { en: "{pn} [اسم/رابط YouTube أو YouTube Music أو SoundCloud أو Spotify]" }
  },

  onStart: async function ({ api, event, args, message }) {
    const input = args.join(" ").trim();
    if (!input) return message.reply("🎵 استخدم /song ثم اسم الأغنية أو رابط YouTube / YouTube Music / SoundCloud / Spotify.");
    message.react("⏳", event.messageID);

    let url = input;
    let meta = null;
    let spotifyResolved = false;
    let file = null;

    try {
      if (isSpotify(input)) {
        meta = await resolveSpotify(input);
        const result = await ytSearch(meta.query);
        if (!result?.videos?.length) throw new Error("لم أجد نسخة متاحة للأغنية على YouTube");
        url = `https://www.youtube.com/watch?v=${result.videos[0].videoId}`;
        spotifyResolved = true;
      } else if (!media.isUrl(input)) {
        const result = await ytSearch(input);
        if (!result?.videos?.length) throw new Error(`لا توجد نتائج لـ "${input}"`);
        const best = result.videos[0];
        url = `https://www.youtube.com/watch?v=${best.videoId}`;
        meta = { title: best.title, artist: best.author?.name || "", duration: best.timestamp };
      }

      // Public SoundCloud tracks are handled directly by yt-dlp.
      file = await media.download(url, { audio: true });
      const sizeMB = (fs.statSync(file).size / 1048576).toFixed(2);
      let title = meta?.title || path.basename(file, ".mp3");
      let body = `🎵 ${title}\n📦 ${sizeMB} MB`;
      if (meta?.artist) body += `\n👤 ${meta.artist}`;
      if (meta?.duration) body += `\n⏱ ${meta.duration}`;
      if (spotifyResolved) body += "\n🔎 المصدر: تم حل رابط Spotify إلى النسخة المتاحة على YouTube";
      body += "\n👑 DAVID V1";

      await new Promise((resolve, reject) => {
        api.sendMessage({ body, attachment: fs.createReadStream(file) }, event.threadID, err => err ? reject(err) : resolve());
      });
      message.react("✅", event.messageID);
    } catch (error) {
      message.react("❌", event.messageID);
      const raw = String(error?.stderr || error?.message || error).replace(/\s+/g, " ");
      message.reply(`❌ تعذر تحميل الصوت.\n${raw.slice(0, 180)}`);
    } finally {
      media.remove(file);
    }
  }
};
