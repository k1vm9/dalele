/**
 * DAVID V1 — /uptime — Premium animated system GIF
 * Copyright © 2025 DJAMEL
 *
 * Railway-safe:
 * - sharp renders the dashboard from SVG
 * - gif-encoder creates the animated GIF
 * - no system ImageMagick/ffmpeg required for this command
 */
"use strict";

const os = require("os");
const fs = require("fs-extra");
const path = require("path");
const sharp = require("sharp");
const GifEncoder = require("gif-encoder");

const WIDTH = 720;
const HEIGHT = 420;
const FRAME_COUNT = 8;
const FRAME_DELAY = 650;
const TMP_DIR = path.join(os.tmpdir(), "david-v1-uptime");

function formatUptime(ms) {
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(" ");
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function roundedRect(x, y, w, h, r, fill, stroke = "none", sw = 1) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

function text(value, x, y, size, color, weight = 400, anchor = "start") {
  return `<text x="${x}" y="${y}" fill="${color}" font-family="Arial, Helvetica, sans-serif" font-size="${size}px" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="middle">${esc(value)}</text>`;
}

function makeSvg(data, frame) {
  const pulse = 0.10 + (Math.sin(frame / FRAME_COUNT * Math.PI * 2) + 1) * 0.035;
  const dotOpacity = 0.65 + ((frame % 2) * 0.35);
  const title = esc(data.botName);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <radialGradient id="glow" cx="50%" cy="5%" r="80%">
      <stop offset="0%" stop-color="#0A84FF" stop-opacity="${pulse}"/>
      <stop offset="55%" stop-color="#0A84FF" stop-opacity="0.035"/>
      <stop offset="100%" stop-color="#05070C" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="header" x1="0" x2="1">
      <stop offset="0" stop-color="#0A1427"/>
      <stop offset="1" stop-color="#09111F"/>
    </linearGradient>
    <linearGradient id="blue" x1="0" x2="1">
      <stop offset="0" stop-color="#0A84FF"/>
      <stop offset="1" stop-color="#54A5FF"/>
    </linearGradient>
  </defs>

  <rect width="720" height="420" fill="#05070C"/>
  <rect width="720" height="420" fill="url(#glow)"/>

  ${roundedRect(24, 22, 672, 116, 22, "url(#header)", "#19345D", 1)}
  ${roundedRect(45, 45, 5, 55, 3, "#0A84FF")}
  ${text(title, 70, 52, 25, "#FFFFFF", 700)}
  ${text("SYSTEM STATUS", 70, 80, 10, "#73829A", 700)}
  ${text("ONLINE", 70, 106, 12, "#73B1FF", 700)}

  ${roundedRect(570, 45, 94, 32, 16, "#071D16", "#1E6A49", 1)}
  <circle cx="590" cy="61" r="5" fill="#67E5A2" opacity="${dotOpacity}"/>
  ${text("ONLINE", 603, 61, 10, "#67E5A2", 700)}
  ${text("DJAMEL", 664, 113, 9, "#4D5B70", 700, "end")}

  ${roundedRect(24, 154, 326, 94, 18, "#080D17", "#182C4B", 1)}
  ${roundedRect(364, 154, 158, 94, 18, "#080D17", "#182C4B", 1)}
  ${roundedRect(536, 154, 160, 94, 18, "#080D17", "#182C4B", 1)}

  ${text("UPTIME", 44, 176, 10, "#66758B", 700)}
  ${text(data.uptime, 44, 212, 22, "#FFFFFF", 700)}

  ${text("RESPONSE", 384, 176, 10, "#66758B", 700)}
  ${text(`${data.ping} ms`, 384, 212, 21, "#FFFFFF", 700)}

  ${text("COMMANDS", 556, 176, 10, "#66758B", 700)}
  ${text(data.commands, 556, 212, 21, "#FFFFFF", 700)}

  ${roundedRect(24, 264, 672, 108, 18, "#080D17", "#15253E", 1)}
  <line x1="44" y1="318" x2="676" y2="318" stroke="#142137" stroke-width="1"/>

  ${text("MEMORY", 44, 284, 9, "#5F6F86", 700)}
  ${text(data.ram, 44, 305, 13, "#FFFFFF", 700)}

  ${text("SYSTEM RAM", 220, 284, 9, "#5F6F86", 700)}
  ${text(data.systemRam, 220, 305, 13, "#FFFFFF", 700)}

  ${text("NODE", 410, 284, 9, "#5F6F86", 700)}
  ${text(data.node, 410, 305, 13, "#FFFFFF", 700)}

  ${text("PLATFORM", 560, 284, 9, "#5F6F86", 700)}
  ${text(data.platform, 560, 305, 13, "#FFFFFF", 700)}

  ${text("BOT ID", 44, 340, 9, "#5F6F86", 700)}
  ${text(data.botID, 44, 358, 11, "#A9B7CC", 600)}

  ${text("PREFIX", 250, 340, 9, "#5F6F86", 700)}
  ${text(data.prefix, 250, 358, 14, "#6EAFFF", 700)}

  ${text("ENGINE", 410, 340, 9, "#5F6F86", 700)}
  ${text("DAVID V1", 410, 358, 11, "#A9B7CC", 700)}

  ${text(data.footer, 676, 358, 9, "#3D4A5D", 700, "end")}
</svg>`;
}

async function renderFrame(data, frame) {
  const svg = Buffer.from(makeSvg(data, frame));
  const result = await sharp(svg)
    .png()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return result.data;
}

async function buildGif(data) {
  fs.ensureDirSync(TMP_DIR);

  return new Promise(async (resolve, reject) => {
    const encoder = new GifEncoder(WIDTH, HEIGHT, { highWaterMark: 1024 * 1024 * 4 });
    const chunks = [];
    encoder.on("data", chunk => chunks.push(Buffer.from(chunk)));
    encoder.on("error", reject);
    encoder.on("end", () => resolve(Buffer.concat(chunks)));

    try {
      encoder.setRepeat(0);
      encoder.setDelay(FRAME_DELAY);
      encoder.setQuality(8);
      encoder.writeHeader();

      for (let frame = 0; frame < FRAME_COUNT; frame++) {
        const pixels = await renderFrame(data, frame);
        // gif-encoder expects an RGBA array and mutates it during encoding.
        encoder.addFrame(Array.from(pixels));
      }

      encoder.finish();
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = {
  config: {
    name: "uptime",
    aliases: ["up", "ping", "وقت"],
    version: "10.0",
    author: "DJAMEL",
    countDown: 5,
    role: 0,
    category: "info",
    description: "لوحة حالة DAVID V1 متحركة بصيغة GIF",
    guide: { en: "{pn} — عرض حالة البوت" }
  },

  onStart: async function ({ api, event, message }) {
    const start = global.GoatBot?.startTime || Date.now();
    const uptimeMs = Date.now() - start;
    const memory = process.memoryUsage();
    const totalSystem = os.totalmem();
    const usedSystem = totalSystem - os.freemem();
    const commands = global.GoatBot?.commands?.size || 0;
    const botID = global.GoatBot?.botID || "Unknown";
    const prefix = global.GoatBot?.config?.prefix || "/";

    const pingStart = Date.now();
    await new Promise(resolve => setTimeout(resolve, 8));
    const ping = Date.now() - pingStart;

    const data = {
      botName: "DAVID V1",
      uptime: formatUptime(uptimeMs),
      ping,
      commands,
      ram: `${(memory.heapUsed / 1048576).toFixed(1)} MB`,
      systemRam: `${(usedSystem / 1073741824).toFixed(2)} / ${(totalSystem / 1073741824).toFixed(2)} GB`,
      node: process.version,
      platform: process.platform,
      botID,
      prefix,
      footer: "SYSTEM MONITOR • DJAMEL"
    };

    let file = null;
    try {
      message.react("⏳", event.messageID);
      const gif = await buildGif(data);
      file = path.join(TMP_DIR, `uptime-${Date.now()}.gif`);
      fs.writeFileSync(file, gif);

      return api.sendMessage(
        {
          body: `⚡ DAVID V1\n🟢 ONLINE  •  ${data.uptime}\n📊 ${commands} commands  •  ${data.ram}`,
          attachment: fs.createReadStream(file)
        },
        event.threadID,
        () => {
          try { fs.removeSync(file); } catch (_) {}
        },
        event.messageID
      );
    } catch (error) {
      if (file) try { fs.removeSync(file); } catch (_) {}
      console.error("[DAVID /uptime]", error?.message || error);
      message.react("❌", event.messageID);
      return message.reply(
        `⚡ DAVID V1 — ONLINE\n` +
        `⏱ ${data.uptime}\n` +
        `🏓 ${ping} ms\n` +
        `📦 ${commands} commands\n` +
        `💾 ${data.ram}`
      );
    }
  }
};
