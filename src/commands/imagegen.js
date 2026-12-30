/**
 * DAVID V1 — /imagegen — توليد صور بالذكاء الاصطناعي
 * Copyright © 2025 DJAMEL
 * Ported from WHITE-V3 (wgen/weigen) & adapted for DAVID engine
 */
"use strict";
const axios = require("axios");
const fs    = require("fs-extra");
const path  = require("path");
const os    = require("os");

const CACHE_DIR = path.join(os.tmpdir(), "david_imggen");

function cleanFile(f) {
  try { if (f && fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {}
}

module.exports = {
  config: {
    name: "imagegen",
    aliases: ["wgen", "imggen", "generate", "توليد", "صورة-AI"],
    version: "2.0",
    author: "DJAMEL",
    countDown: 15,
    role: 0,
    category: "ai",
    description: "توليد صور بالذكاء الاصطناعي",
    guide: { en: "{pn} [وصف الصورة]\nمثال: {pn} sunset over the ocean, photorealistic" }
  },

  onStart: async function ({ api, event, args, message }) {
    const { threadID, messageID } = event;
    const prompt = args.join(" ").trim();

    if (!prompt) {
      return message.reply(
        "╔═══════════════════════════╗\n" +
        "║  🖌️  توليد صورة AI        ║\n" +
        "╠═══════════════════════════╣\n" +
        "║  /imagegen [وصف الصورة]  ║\n" +
        "║  مثال: /imggen anime girl ║\n" +
        "╚═══════════════════════════╝"
      );
    }

    message.react("⏳", messageID);
    message.reply(`🖌️ جاري توليد الصورة...\n📝 "${prompt}"`);

    fs.ensureDirSync(CACHE_DIR);
    const tmpFile = path.join(CACHE_DIR, `imggen_${Date.now()}.png`);

    // Providers are configurable. Pollinations remains the no-key fallback.
    const apiUrl = String(process.env.IMAGEGEN_API_URL || "").trim();
    const apis = [];
    if (apiUrl) apis.push({ type: "url", url: apiUrl });
    if (process.env.HF_TOKEN) apis.push({
      type: "hf",
      url: `https://api-inference.huggingface.co/models/${process.env.HF_IMAGE_MODEL || "black-forest-labs/FLUX.1-schnell"}`
    });
    apis.push({
      type: "url",
      url: `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true`
    });

    let lastError = null;
    for (const provider of apis) {
      try {
        const request = provider.type === "hf"
          ? axios.post(provider.url, { inputs: prompt }, {
              responseType: "arraybuffer", timeout: 90000,
              headers: { Authorization: `Bearer ${process.env.HF_TOKEN}`, Accept: "image/png" }
            })
          : axios.get(provider.url, {
              responseType: "arraybuffer", timeout: 90000,
              headers: { "User-Agent": "DAVID-V1/2.3", Accept: "image/png,image/jpeg,image/webp" }
            });

        const res = await request;
        const contentType = String(res.headers?.["content-type"] || "").toLowerCase();
        const buffer = Buffer.from(res.data);
        if (!buffer.length || buffer.length < 1000 || (contentType && !contentType.startsWith("image/"))) {
          throw new Error("المصدر أعاد استجابة غير صالحة للصورة");
        }
        fs.writeFileSync(tmpFile, buffer);
        message.react("✅", messageID);
        await new Promise((resolve, reject) => {
          api.sendMessage(
            { body: `🎨 صورة AI\n📝 "${prompt}"`, attachment: fs.createReadStream(tmpFile) },
            threadID,
            err => { cleanFile(tmpFile); err ? reject(err) : resolve(); }
          );
        });
        return;
      } catch (error) {
        lastError = error;
        cleanFile(tmpFile);
      }
    }

    message.react("❌", messageID);
    message.reply("❌ فشل توليد الصورة. جرب وصفاً مختلفاً.");
  }
};
