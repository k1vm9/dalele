"use strict";

const http = require("node:http");
const { once } = require("node:events");

// Both the watchdog and direct starts must use the port the platform routes to.
function dashboardPort(env = process.env) {
  const value = env.PORT?.trim() || env.DASHBOARD_PORT?.trim() || "5000";
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error("PORT (or DASHBOARD_PORT) must be an integer from 1 to 65535");
  }
  return port;
}

function railwayPorts(env = process.env) {
  return env.RAILWAY_PROJECT_ID || env.RAILWAY_ENVIRONMENT_ID || env.RAILWAY_PUBLIC_DOMAIN
    ? [8080, 5000, 5001] : [];
}

// Older Railway domains may still target the previous health or child ports.
// Dispatch requests and upgrades to the same Socket.IO server so sessions,
// polling, and live updates work on every target.
async function listenDashboard(server, port, aliases = railwayPorts()) {
  server.listen(port, "0.0.0.0");
  await once(server, "listening");
  const ports = [server.address().port];
  for (const target of aliases) {
    if (ports.includes(target)) continue;
    const alias = http.createServer((req, res) => server.emit("request", req, res));
    alias.on("upgrade", (req, socket, head) => server.emit("upgrade", req, socket, head));
    try {
      alias.listen(target, "0.0.0.0");
      await once(alias, "listening");
      server.once("close", () => alias.close());
      ports.push(alias.address().port);
    } catch (err) {
      console.warn(`[Dashboard] Cannot bind legacy port ${target}: ${err.message}`);
    }
  }
  return ports;
}

module.exports = { dashboardPort, railwayPorts, listenDashboard };
