/* ==========================================================================
   Mie Ayam Bojoloro POS - Crash-Safe Local LAN Sync Server
   Dilengkapi atomic write + rolling backup (.bak.json) agar aman saat mati lampu.
   Jalankan di PC/Laptop utama warung: node server.js
   ========================================================================== */

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DB_FILE = path.join(DATA_DIR, "pos-db.json");
const DB_BAK_FILE = path.join(DATA_DIR, "pos-db.bak.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function loadInitialDb() {
  for (const candidate of [DB_FILE, DB_BAK_FILE]) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
        if (parsed && typeof parsed === "object") {
          if (candidate === DB_BAK_FILE) {
            console.warn("Pemulihan mati lampu: menggunakan cadangan pos-db.bak.json!");
          }
          return parsed;
        }
      } catch (err) {
        console.warn(`File DB ${path.basename(candidate)} rusak (${err.message}), mencoba cadangan...`);
      }
    }
  }
  return null;
}

let currentState = loadInitialDb();
const sseClients = new Set();

function persistDb(stateObj) {
  currentState = stateObj;
  const serialized = JSON.stringify(stateObj, null, 2);
  const tmpFile = DB_FILE + ".tmp";

  // 1. Tulis ke file sementara & pastikan valid
  const fd = fs.openSync(tmpFile, "w");
  try {
    fs.writeFileSync(fd, serialized, "utf8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }

  // 2. Simpan backup rolling dari file sehat sebelumnya
  if (fs.existsSync(DB_FILE)) {
    try {
      fs.copyFileSync(DB_FILE, DB_BAK_FILE);
    } catch (_) {}
  }

  // 3. Atomic swap ke file utama
  fs.renameSync(tmpFile, DB_FILE);
}

function broadcastState(stateObj) {
  const payload = `event: state\ndata: ${JSON.stringify(stateObj)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  if (urlPath === "/api/health" && req.method === "GET") {
    return sendJson(res, 200, { ok: true, mode: "lan", clients: sseClients.size });
  }

  if (urlPath === "/api/state" && req.method === "GET") {
    return sendJson(res, 200, currentState || {});
  }

  if (urlPath === "/api/backup" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="bojoloro-server-backup.json"',
      "Cache-Control": "no-store",
    });
    return res.end(JSON.stringify(currentState || {}, null, 2));
  }

  if (urlPath === "/api/state" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(body || "{}");
        if (!parsed || typeof parsed !== "object") {
          return sendJson(res, 400, { ok: false, error: "Payload tidak valid" });
        }
        persistDb(parsed);
        broadcastState(parsed);
        return sendJson(res, 200, { ok: true, revision: parsed.revision || 1 });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    });
    return;
  }

  if (urlPath === "/api/events" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    });
    res.write(": connected\n\n");
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  // Static File Serving (block private data/, tests/, and dotfiles like .git)
  const relPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const cleanSegments = relPath.split("/").filter(Boolean);
  const blockedRoot = cleanSegments[0] === "data" || cleanSegments[0] === "tests";
  const hasDotSegment = cleanSegments.some((seg) => seg.startsWith("."));
  const fullPath = path.resolve(ROOT_DIR, relPath);
  if ((fullPath !== ROOT_DIR && !fullPath.startsWith(ROOT_DIR + path.sep)) || blockedRoot || hasDotSegment) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      return res.end("Not found");
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" || relPath === "sw.js" ? "no-cache" : "public, max-age=3600",
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  Object.values(nets).forEach((list) => {
    (list || []).forEach((iface) => {
      if (iface.family === "IPv4" && !iface.internal) ips.push(iface.address);
    });
  });
  return ips;
}

server.listen(PORT, "0.0.0.0", () => {
  console.log("\n==================================================");
  console.log("  MIE AYAM BOJOLORO POS - CRASH-SAFE LAN SERVER");
  console.log("==================================================");
  console.log(`  Lokal PC  : http://localhost:${PORT}`);
  getLocalIPs().forEach((ip) => {
    console.log(`  Tablet/HP : http://${ip}:${PORT}`);
  });
  console.log(`  Database  : ${DB_FILE}`);
  console.log(`  Backup    : ${DB_BAK_FILE}`);
  console.log("==================================================\n");
});
