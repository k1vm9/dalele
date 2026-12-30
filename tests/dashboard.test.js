"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const http = require("node:http");
const { test } = require("node:test");
const { dashboardPort, listenDashboard, railwayPorts } = require("../src/dashboard/listen");
const { startDashboard } = require("../src/dashboard/server");

test("direct starts and the watchdog prefer PORT and reject invalid ports", () => {
  assert.equal(dashboardPort({ PORT: "8080", DASHBOARD_PORT: "5001" }), 8080);
  assert.equal(dashboardPort({ DASHBOARD_PORT: "5001" }), 5001);
  assert.equal(dashboardPort({}), 5000);
  for (const PORT of ["0", "-1", "8080garbage", "65536"]) {
    assert.throws(() => dashboardPort({ PORT }), /PORT/);
  }
  assert.deepEqual(railwayPorts({}), []);
  assert.deepEqual(railwayPorts({ RAILWAY_PROJECT_ID: "test" }), [8080, 5000, 5001]);
});

test("legacy listeners serve the same application on / and /health", async t => {
  const server = http.createServer((req, res) => res.end(req.url === "/health" ? "ok" : "panel"));
  t.after(() => server.close());
  // Use ephemeral ports so tests never compete with a running instance.
  const ports = await listenDashboard(server, 0, [0, 0]);
  assert.equal(new Set(ports).size, 3);
  for (const port of ports) {
    const url = "http://127.0.0.1:" + port;
    assert.equal(await (await fetch(url + "/")).text(), "panel");
    assert.equal(await (await fetch(url + "/health")).text(), "ok");
  }
});

test("an unconfigured dashboard serves the login screen but grants no access", async t => {
  const saved = process.env;
  process.env = { ...saved };
  t.after(() => { process.env = saved; });
  for (const key of ["DASHBOARD_PASSWORD", "RAILWAY_PROJECT_ID", "RAILWAY_ENVIRONMENT_ID", "RAILWAY_PUBLIC_DOMAIN"]) {
    delete process.env[key];
  }
  const { server, io } = await startDashboard(0);
  t.after(() => io.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const login = password => fetch(base + "/api/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password })
  }).then(res => res.json());

  const root = await fetch(base + "/");
  assert.equal(root.status, 200);
  assert.match(await root.text(), /id="login-screen"/);
  const health = await (await fetch(base + "/health")).json();
  assert.equal(health.ok, true);
  assert.match(health.setup, /DASHBOARD_PASSWORD/);
  assert.equal(await (await fetch(base + "/ping")).text(), "pong");
  assert.equal((await fetch(base + "/socket.io/socket.io.js")).status, 200);
  assert.equal((await fetch(base + "/api/status")).status, 401);
  assert.equal((await login(null)).ok, false);
  process.env.DASHBOARD_PASSWORD = "david2025";
  assert.equal((await login("david2025")).ok, false);

  process.env.DASHBOARD_PASSWORD = randomUUID();
  assert.equal((await login("wrong")).ok, false);
  const auth = await login(process.env.DASHBOARD_PASSWORD);
  assert.equal(auth.ok, true);
  const status = await fetch(base + "/api/status", { headers: { "x-david-token": auth.token } });
  assert.equal(status.status, 200);
  assert.equal((await status.json()).online, false);
});
