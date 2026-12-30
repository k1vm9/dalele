"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const { after, before, test } = require("node:test");

const projectRoot = process.cwd();
const originalLoad = Module._load;
let tempRoot;
let store;
let manager;
let profileHTML = '';

before(() => {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "david-addlock-test-"));
  process.chdir(tempRoot);
  process.env.ADDLOCK_DATA_DIR = path.join(
    tempRoot,
    "database",
    "data",
    "addlock"
  );

  Module._load = function (request, parent, isMain) {
    if (request === "axios") {
      return { get: async () => ({ data: profileHTML }) };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  store = require(path.join(projectRoot, "src/utils/addLockStore.js"));
  manager = require(path.join(projectRoot, "src/utils/addLockManager.js"));
});

after(() => {
  Module._load = originalLoad;
  clearInterval(global._addLockWatchdogV4);
  for (const state of global._addLockRuntimeV4?.values?.() || []) {
    clearTimeout(state.timer);
  }
  process.chdir(projectRoot);
  delete process.env.ADDLOCK_DATA_DIR;
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

test("migrates legacy data and persists separate group queues", () => {
  const legacyPath = path.join(
    tempRoot,
    "database",
    "data",
    "addLockConfig.json"
  );
  fs.mkdirSync(path.dirname(legacyPath), { recursive: true });
  fs.writeFileSync(
    legacyPath,
    JSON.stringify({
      "1234567890": { enabled: true, links: ["1111111111"], pending: 2 }
    })
  );

  let config = store.load();
  assert.deepEqual(config["1234567890"].links, ["1111111111"]);
  assert.ok(
    fs.existsSync(path.join(process.env.ADDLOCK_DATA_DIR, "1234567890.json"))
  );

  store.save({
    "1234567890": {
      enabled: true,
      accounts: ["1111111111"],
      links: ["1111111111"],
      pending: 1
    },
    "9876543210": {
      enabled: false,
      accounts: ["2222222222"],
      links: ["2222222222"],
      pending: 0
    }
  });
  config = store.load();
  assert.equal(Object.keys(config).length, 2);

  store.save({ "9876543210": config["9876543210"] });
  assert.deepEqual(Object.keys(store.load()), ["9876543210"]);
});

test("handles concurrent departures, retries another account, and deduplicates events", async () => {
  const tid = "9876543210";
  const members = new Set(["9000000001", "9000000002"]);
  let failFirstUID = true;
  profileHTML = '"userID":"3333333333"';

  const api = {
    getThreadInfo(threadID, callback) {
      setTimeout(() => callback(null, { participantIDs: [...members] }), 20);
    },
    addUserToGroup(uid, threadID, callback) {
      if (uid === "2222222222" && failFirstUID) {
        failFirstUID = false;
        callback(new Error("Temporary add failure"));
        return;
      }
      members.add(uid);
      callback(null);
    }
  };

  global.GoatBot = { botID: "9999999999" };
  manager.saveConfig({
    [tid]: {
      enabled: true,
      accounts: ["2222222222", "https://www.facebook.com/demo.user"],
      links: ["2222222222", "https://www.facebook.com/demo.user"],
      pending: 0,
      inFlight: null
    }
  });

  members.delete("9000000001");
  const firstEvent = manager.onEvent(api, {
    logMessageType: "log:unsubscribe",
    threadID: tid,
    messageID: "departure-a",
    logMessageData: { leftParticipantFbId: "9000000001" }
  });
  await new Promise(resolve => setTimeout(resolve, 2));

  members.delete("9000000002");
  const secondEvent = {
    logMessageType: "log:unsubscribe",
    threadID: tid,
    messageID: "departure-b",
    logMessageData: { leftParticipantFbId: "9000000002" }
  };
  await manager.onEvent(api, secondEvent);
  await firstEvent;

  const config = manager.loadConfig()[tid];
  assert.equal(config.pending, 0);
  assert.deepEqual(config.accounts, []);
  assert.equal(config.inFlight, null);
  assert.ok(members.has("2222222222"));
  assert.ok(members.has("3333333333"));

  await manager.onEvent(api, secondEvent);
  assert.equal(manager.loadConfig()[tid].pending, 0);
});

test("recovers a timed-out add after membership is confirmed", async () => {
  const tid = "123456789012";
  const account = "4444444444";
  const members = new Set(["9000000003"]);
  let addCalls = 0;

  const api = {
    getThreadInfo(threadID, callback) {
      callback(null, { participantIDs: [...members] });
    },
    addUserToGroup(uid, threadID, callback) {
      addCalls += 1;
      callback(new Error("addUserToGroup timeout (12000ms)"));
    }
  };

  manager.saveConfig({
    [tid]: {
      enabled: true,
      accounts: [account],
      links: [account],
      pending: 0,
      inFlight: null
    }
  });
  await manager.onEvent(api, {
    logMessageType: "log:unsubscribe",
    threadID: tid,
    messageID: "departure-timeout",
    logMessageData: { leftParticipantFbId: "9000000004" }
  });

  let data = manager.loadConfig()[tid];
  assert.equal(data.pending, 1);
  assert.equal(data.inFlight, account);
  assert.deepEqual(data.accounts, [account]);

  members.add(account);
  await manager.reconcile(api, tid);
  data = manager.loadConfig()[tid];
  assert.equal(data.pending, 0);
  assert.equal(data.inFlight, null);
  assert.deepEqual(data.accounts, []);
  assert.equal(addCalls, 1);
});