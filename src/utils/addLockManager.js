"use strict";

const addLockStore = require("./addLockStore");
const axios = require("axios");

const MAX_GROUP_MEMBERS = 250;
const ADD_TIMEOUT_MS = 12000;
const INFO_TIMEOUT_MS = 10000;
const RETRY_MIN_MS = 3000;
const RETRY_MAX_MS = 30000;
const WATCHDOG_MS = 60000;

if (global._addLockWatchdogV4) {
  clearInterval(global._addLockWatchdogV4);
  global._addLockWatchdogV4 = null;
}

if (!(global._addLockRuntimeV4 instanceof Map)) {
  global._addLockRuntimeV4 = new Map();
}
if (!(global._addLockSeenEventsV4 instanceof Map)) {
  global._addLockSeenEventsV4 = new Map();
}

function normalizeUID(value) {
  if (value && typeof value === "object") {
    value = value.id || value.userID || value.fbId || value.uid || "";
  }
  return String(value || "")
    .trim()
    .replace(/^["'<>\[\]()]+|["'<>\[\](),]+$/g, "");
}

function uniqueIDs(values) {
  return [
    ...new Set(
      (Array.isArray(values) ? values : [])
        .map(normalizeUID)
        .filter(Boolean)
    )
  ];
}

function normalizeGroup(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) data = {};

  const accountSource =
    Array.isArray(data.accounts) && data.accounts.length
      ? data.accounts
      : data.links;
  const accounts = uniqueIDs(accountSource);

  data.enabled = Boolean(data.enabled);
  data.accounts = accounts;
  data.links = accounts.slice();
  data.pending = Math.max(0, Number(data.pending) || 0);
  data.lastEventAt = Number(data.lastEventAt) || 0;
  data.lastSuccessAt = Number(data.lastSuccessAt) || 0;
  data.retryAt = Number(data.retryAt) || 0;
  data.inFlight = normalizeUID(data.inFlight) || null;
  return data;
}

function setSharedConfig(config) {
  global._addLockConfigV4 = config;
  global._addLockConfigV3 = config;
  global._addLockConfig = config;
}

function loadConfig() {
  let config = global._addLockConfigV4;
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    config = addLockStore.load();
    let changed = false;
    for (const [tid, data] of Object.entries(config)) {
      const before = JSON.stringify(data);
      config[tid] = normalizeGroup(data);
      if (before !== JSON.stringify(config[tid])) changed = true;
    }
    if (changed) addLockStore.save(config);
    setSharedConfig(config);
  }
  return config;
}

function saveConfig(config) {
  addLockStore.save(config);
  setSharedConfig(config);
  return config;
}

function normalizeAllConfig() {
  const config = loadConfig();
  let changed = false;
  for (const [tid, data] of Object.entries(config)) {
    const before = JSON.stringify(data);
    config[tid] = normalizeGroup(data);
    if (before !== JSON.stringify(config[tid])) changed = true;
  }
  if (changed) saveConfig(config);
  return config;
}

function log(level, text) {
  try {
    global.log?.[level]?.("ADDLOCK", text);
  } catch (_) {}
}

function errorText(error) {
  return String(error?.message || error?.error || error || "");
}

function runtimeFor(tid) {
  const key = String(tid);
  let state = global._addLockRuntimeV4.get(key);
  if (!state) {
    state = { running: false, timer: null, retryMs: RETRY_MIN_MS };
    global._addLockRuntimeV4.set(key, state);
  }
  return state;
}

function withTimeout(operation, timeoutMs, label) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`${label} timeout (${timeoutMs}ms)`));
    }, timeoutMs);

    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };

    try {
      operation(finish);
    } catch (error) {
      finish(error);
    }
  });
}

function getThreadInfo(api, tid) {
  if (typeof api?.getThreadInfo !== "function") {
    return Promise.reject(new Error("getThreadInfo غير مدعوم"));
  }
  return withTimeout(
    done => api.getThreadInfo(String(tid), done),
    INFO_TIMEOUT_MS,
    "getThreadInfo"
  ).then(info => info || {});
}

function addUserToGroup(api, uid, tid) {
  if (typeof api?.addUserToGroup !== "function") {
    return Promise.reject(new Error("addUserToGroup غير مدعوم"));
  }
  return withTimeout(
    done => api.addUserToGroup(String(uid), String(tid), done),
    ADD_TIMEOUT_MS,
    "addUserToGroup"
  );
}

function participantIDs(info) {
  const participants =
    info?.participantIDs || info?.participantIds || info?.participants;
  if (!Array.isArray(participants)) {
    throw new Error("Messenger لم يرجع قائمة أعضاء صالحة");
  }
  return uniqueIDs(participants);
}

function accountList(data) {
  normalizeGroup(data);
  return data.accounts;
}

function removeAccount(config, tid, uid) {
  const data = config[String(tid)];
  if (!data) return false;
  normalizeGroup(data);
  const before = data.accounts.length;
  data.accounts = data.accounts.filter(id => id !== String(uid));
  data.links = data.accounts.slice();
  return data.accounts.length !== before;
}

function rotateAccount(config, tid, uid) {
  const data = config[String(tid)];
  if (!data) return;
  normalizeGroup(data);
  const remaining = data.accounts.filter(id => id !== String(uid));
  if (remaining.length !== data.accounts.length) remaining.push(String(uid));
  data.accounts = remaining;
  data.links = remaining.slice();
}

function replaceAccount(config, tid, oldUID, newUID) {
  const data = config[String(tid)];
  if (!data) return;
  normalizeGroup(data);
  data.accounts = uniqueIDs(
    data.accounts.map(uid => uid === String(oldUID) ? String(newUID) : uid)
  );
  data.links = data.accounts.slice();
  if (data.inFlight === String(oldUID)) data.inFlight = String(newUID);
}

async function resolveQueuedAccount(value) {
  const raw = String(value || "").trim();
  if (/^\d{8,20}$/.test(raw)) return raw;

  const direct = raw.match(/[?&]id=(\d{8,20})(?:[&#]|$)/i) ||
    raw.match(/(?:https?:\/\/)?(?:www\.)?facebook\.com\/(\d{8,20})(?:[/?#]|$)/i);
  if (direct?.[1]) return direct[1];

  const usernameMatch = raw.match(
    /(?:https?:\/\/)?(?:www\.)?facebook\.com\/([^/?#]+)/i
  );
  if (!usernameMatch) return null;
  const username = usernameMatch[1].replace(/^@/, "");
  if (/^(profile\.php|groups|pages|events|watch|share|sharer)$/i.test(username)) {
    return null;
  }

  try {
    const response = await axios.get(
      `https://www.facebook.com/${encodeURIComponent(username)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
        },
        timeout: 9000,
        maxRedirects: 4
      }
    );
    const html = String(response.data || "");
    const patterns = [
      /"userID"\s*:\s*"(\d+)"/i,
      /"USER_ID"\s*:\s*"(\d+)"/i,
      /"profile_id"\s*:\s*"(\d+)"/i,
      /"entity_id"\s*:\s*"(\d+)"/i,
      /"entity_id"\s*:\s*(\d+)/i
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) return match[1];
    }
  } catch (error) {
    log("warn", `تعذر حل رابط الحساب ${raw}: ${errorText(error)}`);
  }
  return null;
}

function completeInFlight(config, tid, uid) {
  const data = config[String(tid)];
  if (!data) return;
  removeAccount(config, tid, uid);
  data.pending = Math.max(0, Number(data.pending || 0) - 1);
  data.inFlight = null;
  data.lastSuccessAt = Date.now();
  data.retryAt = 0;
}

function scheduleRetry(api, tid) {
  const key = String(tid);
  const state = runtimeFor(key);
  if (state.timer) return;

  const data = loadConfig()[key];
  if (!data?.enabled || Number(data.pending || 0) <= 0) return;

  const wait = Math.max(
    RETRY_MIN_MS,
    Math.min(RETRY_MAX_MS, state.retryMs || RETRY_MIN_MS)
  );
  state.retryMs = Math.min(RETRY_MAX_MS, wait * 2);
  data.retryAt = Date.now() + wait;
  try {
    saveConfig(loadConfig());
  } catch (error) {
    log("warn", `تعذر حفظ موعد إعادة المحاولة للمجموعة ${key}: ${errorText(error)}`);
  }

  state.timer = setTimeout(() => {
    state.timer = null;
    runWorker(api, key).catch(error => {
      log("warn", `فشل العامل للمجموعة ${key}: ${errorText(error)}`);
      scheduleRetry(api, key);
    });
  }, wait);
  state.timer.unref?.();
}

async function attemptAccount(api, tid, uid) {
  try {
    await addUserToGroup(api, uid, tid);
    const info = await getThreadInfo(api, tid);
    const confirmed = new Set(participantIDs(info)).has(String(uid));
    return confirmed ? "added" : "uncertain";
  } catch (error) {
    const text = errorText(error);
    if (/timeout/i.test(text)) {
      return "uncertain";
    }
    if (/already\s+(?:in|a)\s+(?:the\s+)?group|already\s+(?:a\s+)?member|موجود|مضاف/i.test(text)) {
      try {
        const info = await getThreadInfo(api, tid);
        return new Set(participantIDs(info)).has(String(uid))
          ? "already"
          : "uncertain";
      } catch (_) {
        return "uncertain";
      }
    }
    if (/full|maximum|capacity|member.?limit|ممتل|الحد/i.test(text)) {
      return "full";
    }
    log("warn", `فشل إضافة UID ${uid} إلى ${tid}: ${text}`);
    return "failed";
  }
}

async function runWorker(api, tid) {
  const key = String(tid || "");
  if (!key) return;
  const state = runtimeFor(key);
  if (state.running) return;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  state.running = true;
  const attempted = new Set();

  try {
    while (true) {
      const config = loadConfig();
      const data = config[key];
      if (!data?.enabled || Number(data.pending || 0) <= 0) return;

      const accounts = accountList(data);
      if (!accounts.length && !data.inFlight) {
        scheduleRetry(api, key);
        return;
      }

      let info;
      let members;
      try {
        info = await getThreadInfo(api, key);
        members = new Set(participantIDs(info));
      } catch (error) {
        log("warn", `تعذر قراءة أعضاء المجموعة ${key}: ${errorText(error)}`);
        scheduleRetry(api, key);
        return;
      }

      // Recover a successful add if the process stopped before saving completion.
      if (data.inFlight && members.has(data.inFlight)) {
        completeInFlight(config, key, data.inFlight);
        saveConfig(config);
        state.retryMs = RETRY_MIN_MS;
        continue;
      }

      let candidate = data.inFlight;
      if (!candidate) {
        for (const queued of accounts) {
          if (attempted.has(queued)) continue;
          if (members.has(queued)) {
            removeAccount(config, key, queued);
            saveConfig(config);
          } else {
            candidate = queued;
            break;
          }
        }
      }

      if (!candidate) {
        scheduleRetry(api, key);
        return;
      }

      const queuedValue = candidate;
      const resolved = await resolveQueuedAccount(queuedValue);
      if (!resolved) {
        log("warn", `تعذر تحويل الحساب المنتظر إلى UID: ${queuedValue}`);
        attempted.add(queuedValue);
        rotateAccount(config, key, queuedValue);
        data.inFlight = null;
        saveConfig(config);
        continue;
      }
      if (resolved !== queuedValue) {
        replaceAccount(config, key, queuedValue, resolved);
        candidate = resolved;
        saveConfig(config);
      }

      // The queue may contain a link/username that resolves to an existing member.
      if (members.has(candidate)) {
        removeAccount(config, key, candidate);
        data.inFlight = null;
        saveConfig(config);
        continue;
      }

      if (members.size >= MAX_GROUP_MEMBERS) {
        log("info", `المجموعة ${key} وصلت إلى حد ${MAX_GROUP_MEMBERS} عضواً.`);
        scheduleRetry(api, key);
        return;
      }

      if (!data.inFlight) {
        data.inFlight = candidate;
        saveConfig(config);
      }

      const result = await attemptAccount(api, key, candidate);
      if (result === "added") {
        completeInFlight(config, key, candidate);
        saveConfig(config);
        state.retryMs = RETRY_MIN_MS;
        attempted.clear();
        log("info", `تمت إضافة UID ${candidate} وتأكيده في المجموعة ${key}.`);
        continue;
      }
      if (result === "already") {
        // This queued account was already in the group before the vacancy.
        removeAccount(config, key, candidate);
        data.inFlight = null;
        saveConfig(config);
        continue;
      }
      if (result === "failed") {
        attempted.add(candidate);
        rotateAccount(config, key, candidate);
        data.inFlight = null;
        saveConfig(config);
        continue;
      }

      // Keep both the account and pending vacancy when the result is uncertain.
      scheduleRetry(api, key);
      return;
    }
  } catch (error) {
    log("warn", `خطأ في عامل AddLock للمجموعة ${key}: ${errorText(error)}`);
    scheduleRetry(api, key);
  } finally {
    state.running = false;
    const data = loadConfig()[key];
    if (data?.enabled && Number(data.pending || 0) > 0 && !state.timer) {
      setImmediate(() => runWorker(api, key).catch(error => {
        log("warn", `تعذر استئناف العامل ${key}: ${errorText(error)}`);
        scheduleRetry(api, key);
      }));
    }
  }
}

function isLeaveEvent(event) {
  const type = String(event?.logMessageType || event?.type || "");
  return (
    type === "log:unsubscribe" ||
    type === "log:thread-remove-members" ||
    (type === "event" &&
      ["log:unsubscribe", "log:thread-remove-members"].includes(
        String(event?.logMessageType || "")
      ))
  );
}

function removedUIDs(event) {
  const data = event?.logMessageData || event?.eventData || {};
  const ids = [];
  for (const value of [
    data.leftParticipantFbId,
    data.removedParticipantFbId,
    ...(Array.isArray(data.removed_participants) ? data.removed_participants : []),
    ...(Array.isArray(data.participants) ? data.participants : [])
  ]) {
    const uid = normalizeUID(value);
    if (uid) ids.push(uid);
  }
  return [...new Set(ids)];
}

function isDuplicateEvent(event, tid, type, ids) {
  const logData = event?.logMessageData || {};
  const timestamp =
    logData.timestamp || logData.timestampMs || event?.timestamp || "";
  const eventID = event?.messageID || event?.eventID || "";
  if (!eventID && !timestamp) return false;

  const key = `${tid}:${type}:${eventID || timestamp}:${ids.join(",")}`;
  const now = Date.now();
  for (const [seenKey, seenAt] of global._addLockSeenEventsV4) {
    if (now - seenAt > 10 * 60 * 1000) {
      global._addLockSeenEventsV4.delete(seenKey);
    }
  }
  if (global._addLockSeenEventsV4.has(key)) return true;
  global._addLockSeenEventsV4.set(key, now);
  return false;
}

function startWatchdog(api) {
  if (api) global._addLockApiV4 = api;
  if (global._addLockWatchdogV4) return;

  global._addLockWatchdogV4 = setInterval(() => {
    const currentAPI = global._addLockApiV4;
    if (!currentAPI) return;
    try {
      const config = normalizeAllConfig();
      for (const [tid, data] of Object.entries(config)) {
        if (data.enabled && Number(data.pending || 0) > 0) {
          runWorker(currentAPI, tid).catch(error => {
            log("warn", `مراقب AddLock للمجموعة ${tid}: ${errorText(error)}`);
            scheduleRetry(currentAPI, tid);
          });
        }
      }
    } catch (error) {
      log("warn", `تعذر على مراقب AddLock قراءة التخزين: ${errorText(error)}`);
    }
  }, WATCHDOG_MS);
  global._addLockWatchdogV4.unref?.();
}

async function onEvent(api, event) {
  startWatchdog(api);
  if (!event || !isLeaveEvent(event)) return;
  const tid = String(event.threadID || "");
  if (!tid) return;

  const config = normalizeAllConfig();
  const data = config[tid];
  if (!data?.enabled) return;

  const type = String(event.logMessageType || event.type || "");
  const ids = removedUIDs(event);
  const botID = String(global.GoatBot?.botID || "");
  const departed = ids.filter(uid => uid !== botID);
  if (botID && ids.length && !departed.length) return;
  if (isDuplicateEvent(event, tid, type, ids)) return;

  data.pending += Math.max(1, departed.length);
  data.lastEventAt = Date.now();
  saveConfig(config);
  log("info", `تم حفظ مغادرة ${departed.join(", ") || "عضو"} من ${tid} في قائمة الانتظار.`);
  await runWorker(api, tid);
}

function reconcile(api, tid) {
  startWatchdog(api);
  return runWorker(api, String(tid));
}

module.exports = {
  loadConfig,
  saveConfig,
  normalizeGroup,
  normalizeAllConfig,
  runWorker,
  onEvent,
  reconcile
};