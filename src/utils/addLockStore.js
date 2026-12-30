"use strict";

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.resolve(
  process.env.ADDLOCK_DATA_DIR ||
    path.join(process.cwd(), "database", "data", "addlock")
);
const LEGACY_FILE = path.join(
  process.cwd(),
  "database",
  "data",
  "addLockConfig.json"
);
const MANIFEST_FILE = path.join(DATA_DIR, "manifest.json");

function ensureDirectory() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function validThreadID(value) {
  return /^\d{1,30}$/.test(String(value || ""));
}

function readObject(file) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`تعذر قراءة ملف AddLock ${path.basename(file)}: ${error.message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`تنسيق ملف AddLock غير صالح: ${path.basename(file)}`);
  }
  return parsed;
}

function writeAtomic(file, value) {
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(value, null, 2), {
      encoding: "utf8",
      mode: 0o600
    });
    fs.renameSync(temp, file);
  } catch (error) {
    try {
      fs.unlinkSync(temp);
    } catch (_) {}
    throw error;
  }
}

function readLegacy() {
  if (!fs.existsSync(LEGACY_FILE)) return {};
  return readObject(LEGACY_FILE);
}

function save(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("إعدادات AddLock غير صالحة.");
  }

  ensureDirectory();
  const threadIDs = Object.keys(config).sort();
  for (const tid of threadIDs) {
    if (!validThreadID(tid)) {
      throw new Error(`معرف مجموعة غير صالح في إعدادات AddLock: ${tid}`);
    }
  }

  for (const tid of threadIDs) {
    writeAtomic(path.join(DATA_DIR, `${tid}.json`), config[tid]);
  }

  // The manifest is the commit point: deleted group files stop being visible
  // only after the complete new list of group IDs has been written.
  writeAtomic(MANIFEST_FILE, { version: 1, threadIDs });

  const keep = new Set(threadIDs.map(tid => `${tid}.json`));
  for (const file of fs.readdirSync(DATA_DIR)) {
    if (/^\d{1,30}\.json$/.test(file) && !keep.has(file)) {
      fs.unlinkSync(path.join(DATA_DIR, file));
    }
  }

  // Keep the old aggregate file current for older releases and existing tools.
  try {
    fs.mkdirSync(path.dirname(LEGACY_FILE), { recursive: true });
    writeAtomic(LEGACY_FILE, config);
  } catch (error) {
    global.log?.warn?.(
      "ADDLOCK",
      `تعذر تحديث نسخة التوافق القديمة: ${error.message}`
    );
  }
}

function load() {
  ensureDirectory();

  if (!fs.existsSync(MANIFEST_FILE)) {
    const legacy = readLegacy();
    save(legacy);
    return legacy;
  }

  const manifest = readObject(MANIFEST_FILE);
  if (
    manifest.version !== 1 ||
    !Array.isArray(manifest.threadIDs) ||
    manifest.threadIDs.some(tid => !validThreadID(tid))
  ) {
    throw new Error("ملف فهرس AddLock غير صالح.");
  }

  const config = {};
  for (const tid of new Set(manifest.threadIDs.map(String))) {
    const file = path.join(DATA_DIR, `${tid}.json`);
    if (!fs.existsSync(file)) {
      throw new Error(`ملف إعدادات AddLock للمجموعة ${tid} مفقود.`);
    }
    config[tid] = readObject(file);
  }
  return config;
}

module.exports = {
  dataDir: DATA_DIR,
  legacyFile: LEGACY_FILE,
  load,
  save
};