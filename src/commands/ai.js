/**
 * DAVID V1 — /ai — Group AI with memory + smart chat mode
 * Copyright © 2025 DJAMEL
 *
 * Providers (auto): Anthropic -> OpenAI-compatible -> YouAI fallback.
 * Set AI_PROVIDER to anthropic/openai/youai to force one provider.
 */
"use strict";

const axios = require("axios");
const memory = require("../utils/chatMemory");

const aiConfig = global.GoatBot?.config?.ai || {};
const MAX_INPUT = 1400;
const AI_TIMEOUT = Math.max(8000, Number(process.env.AI_TIMEOUT_MS) || 30000);
const MAX_HISTORY = Math.max(8, Math.min(40, Number(process.env.AI_HISTORY) || Number(aiConfig.historyMessages) || 20));
const AI_PROVIDER = String(process.env.AI_PROVIDER || aiConfig.provider || "auto").toLowerCase();

let anthropicClient = null;

function clean(value, max = 5000) {
  return String(value ?? "").replace(/\u0000/g, "").trim().slice(0, max);
}

function getBotNames() {
  const cfg = global.GoatBot?.config || {};
  return [cfg.botName || "DAVID V1", "david", "دافيد", "ديفيد"]
    .map(x => clean(x, 60).toLowerCase()).filter(Boolean);
}

function isAddressed(event, text) {
  const botID = String(global.GoatBot?.botID || "");
  if (event.messageReply?.senderID && botID && String(event.messageReply.senderID) === botID) return true;
  const mentions = event.mentions || {};
  if (botID && Object.prototype.hasOwnProperty.call(mentions, botID)) return true;
  const lower = text.toLowerCase();
  return getBotNames().some(name => lower === name || lower.startsWith(name + " ") || lower.startsWith(name + ",") || lower.startsWith(name + "،"));
}

function stripAddress(text) {
  let out = clean(text, MAX_INPUT);
  for (const name of getBotNames()) {
    const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[,،:]?\\s*`, "i");
    out = out.replace(re, "");
  }
  return out.trim();
}

function modeAllows(event, text) {
  const mode = memory.getMode(event.threadID);
  if (mode === "off") return false;
  if (mode === "always") return true;
  return isAddressed(event, text);
}

function formatHistory(threadID) {
  return memory.getMessages(threadID, MAX_HISTORY).map(m => {
    const who = clean(m.name || m.userID, 60);
    return `${m.bot ? "DAVID" : who}: ${clean(m.text, 500)}`;
  }).join("\n");
}

async function enrichUsers(api, threadID) {
  if (!api?.getThreadInfo) return;
  try {
    const info = await new Promise((resolve, reject) => api.getThreadInfo(threadID, (e, d) => e ? reject(e) : resolve(d)));
    const users = Array.isArray(info?.userInfo) ? info.userInfo : [];
    for (const u of users.slice(0, 200)) {
      if (u?.id && u?.name) memory.rememberUser(threadID, u.id, u.name);
    }
  } catch (_) {}
}

function buildPrompt(threadID, question) {
  const users = memory.getUsers(threadID).slice(0, 60)
    .map(u => {
      const facts = Array.isArray(u.facts) && u.facts.length ? ` — ${u.facts.join("؛ ")}` : "";
      return `${clean(u.name || "Unknown", 60)} [${u.id}]${facts}`;
    }).join(" | ");
  const history = formatHistory(threadID);

  return `أنت DAVID V1، بوت دردشة عربي داخل مجموعة Messenger.
شخصيتك: طبيعي، سريع، ودود، ذكي، وفيه مزاح خفيف عندما يناسب الموقف. لا تكن رسمياً زيادة ولا تحوّل كل إجابة إلى نكتة.
قواعد مهمة:
- أجب حسب المعلومات الموجودة في السياق، ولا تخترع معلومات عن أعضاء المجموعة.
- إذا لم تعرف شيئاً قل بوضوح إنك لا تعرفه.
- لا تدّعي أنك تتذكر شيئاً غير موجود في السياق.
- إذا سأل المستخدم عن شخص في المجموعة، استخدم أسماء الأعضاء والرسائل السابقة فقط.
- لا تكشف بيانات تقنية أو أسرار أو مفاتيح API.
- اجعل الرد مناسباً للدردشة، غالباً من 1 إلى 5 فقرات قصيرة.

أعضاء معروفون في المجموعة:
${users || "لا توجد أسماء محفوظة بعد."}

آخر سياق من الدردشة:
${history || "لا يوجد سياق سابق."}

رسالة المستخدم الحالية:
${clean(question, MAX_INPUT)}`;
}

async function callAnthropic(prompt) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY غير موجود");
  if (!anthropicClient) {
    const Anthropic = require("@anthropic-ai/sdk");
    anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";
  const result = await anthropicClient.messages.create({
    model,
    max_tokens: Number(process.env.AI_MAX_TOKENS) || Number(aiConfig.maxTokens) || 700,
    system: "أنت DAVID V1، مساعد دردشة عربي لمجموعات Messenger.",
    messages: [{ role: "user", content: prompt }]
  });
  return clean(result?.content?.map(x => x?.text || "").join("\n"), 5000);
}

async function callOpenAI(prompt) {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY غير موجود");
  const url = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1/chat/completions";
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const res = await axios.post(url, {
    model,
    temperature: 0.75,
    max_tokens: Number(process.env.AI_MAX_TOKENS) || Number(aiConfig.maxTokens) || 700,
    messages: [
      { role: "system", content: "أنت DAVID V1، مساعد دردشة عربي لمجموعات Messenger." },
      { role: "user", content: prompt }
    ]
  }, {
    timeout: AI_TIMEOUT,
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }
  });
  return clean(res?.data?.choices?.[0]?.message?.content, 5000);
}

async function callGroq(prompt) {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY غير موجود");
  const res = await axios.post("https://api.groq.com/openai/v1/chat/completions", {
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
    messages: [{ role: "system", content: "أنت DAVID V1، مساعد دردشة عربي لمجموعات Messenger." }, { role: "user", content: prompt }],
    max_tokens: Number(process.env.AI_MAX_TOKENS) || 700,
    temperature: 0.75
  }, { timeout: AI_TIMEOUT, headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` } });
  return clean(res?.data?.choices?.[0]?.message?.content, 5000);
}

async function callYouAI(prompt) {
  const apiUrl = process.env.YOUAI_URL;
  if (!apiUrl) throw new Error("YOUAI_URL غير مضبوط");
  // GET-based fallback APIs can reject very long URLs, so keep this fallback compact.
  const compactPrompt = clean(prompt, 7000);
  const res = await axios.get(apiUrl, { params: { chat: compactPrompt }, timeout: AI_TIMEOUT });
  const value = res?.data?.response || res?.data?.answer || res?.data?.message;
  if (!value) throw new Error("YouAI أعاد استجابة فارغة");
  return clean(value, 5000);
}

async function askAI(prompt) {
  const providers = AI_PROVIDER === "anthropic" ? [callAnthropic]
    : AI_PROVIDER === "openai" ? [callOpenAI]
    : AI_PROVIDER === "youai" ? [callYouAI]
    : AI_PROVIDER === "groq" ? [callGroq]
    : [
      ...(process.env.ANTHROPIC_API_KEY ? [callAnthropic] : []),
      ...(process.env.OPENAI_API_KEY ? [callOpenAI] : []),
      ...(process.env.GROQ_API_KEY ? [callGroq] : []),
      ...(process.env.YOUAI_URL ? [callYouAI] : [])
    ];

  let lastError = null;
  for (const provider of providers) {
    try {
      const answer = await provider(prompt);
      if (answer) return answer;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error("لا يوجد مزود AI متاح");
}

async function answer({ api, event, message, question, react = true }) {
  const input = clean(question, MAX_INPUT);
  if (!input) return message.reply("🤖 اكتب سؤالك بعد /ai أو نادِ DAVID مباشرة.");

  if (react) message.react("⏳", event.messageID);
  await enrichUsers(api, event.threadID);

  try {
    const prompt = buildPrompt(event.threadID, input);
    const answerText = await askAI(prompt);
    memory.addMessage({ threadID: event.threadID, userID: "DAVID", name: "DAVID V1", text: answerText, isBot: true });
    if (react) message.react("✅", event.messageID);
    return message.reply(`🤖 DAVID
━━━━━━━━━━━━━━━━
${answerText}`);
  } catch (error) {
    if (react) message.react("❌", event.messageID);
    const reason = clean(error?.message || "AI unavailable", 100);
    return message.reply(`⚠️ DAVID AI غير متاح حالياً.
${reason}`);
  }
}

module.exports = {
  config: {
    name: "ai",
    aliases: ["gpt", "youai", "chat", "ذكاء", "بوت", "دافيد"],
    version: "4.0",
    author: "DJAMEL",
    countDown: 4,
    role: 0,
    category: "ai",
    description: "ذكاء اصطناعي بذاكرة المجموعة ووضع دردشة ذكي",
    guide: { en: "{pn} [سؤالك]\nمثال: {pn} ما الذي تعرفه عن أحمد؟\nنادِ DAVID أو رد على رسالته للدردشة المباشرة." }
  },

  onStart: async function ({ api, event, args, message }) {
    const input = args.join(" ").trim();
    return answer({ api, event, message, question: input });
  },

  onChat: async function ({ api, event, message, role }) {
    if (!event?.threadID || !event?.senderID) return false;
    if (global.GoatBot?.config?.adminOnly?.enable !== false && Number(role || 0) < 2) return false;
    try { if (!require("../utils/cmdControl").isEnabled(event.threadID, "ai")) return false; } catch (_) {}
    const body = clean(event.body, MAX_INPUT);
    if (!body) return false;
    const prefix = global.GoatBot?.config?.prefix || "/";
    if (body.trimStart().startsWith(prefix)) return false;
    if (!modeAllows(event, body)) return false;

    const mode = memory.getMode(event.threadID);
    if (mode === "always") {
      const state = global._davidChatState || (global._davidChatState = new Map());
      const now = Date.now();
      const last = state.get(String(event.threadID)) || 0;
      const cooldown = Math.max(8000, Number(process.env.AI_ALWAYS_COOLDOWN_MS) || Number(aiConfig.alwaysCooldownMs) || 15000);
      if (now - last < cooldown) return false;
      state.set(String(event.threadID), now);
    }

    const question = isAddressed(event, body) ? stripAddress(body) : body;
    if (!question) return false;
    await answer({ api, event, message, question, react: true });
    return true;
  }
};
