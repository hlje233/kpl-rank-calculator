const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const PORT = Number(process.env.PORT || 8765);
const DATA_FILE = path.join(ROOT, "data", "kpl_data.json");
const BACKUP_DIR = path.join(ROOT, "data", "backups");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, `http://localhost:${PORT}`).pathname);
  const relative = urlPath === "/" ? "kpl_ui.html" : urlPath.slice(1);
  const target = path.resolve(PUBLIC_DIR, relative);

  if (!target.startsWith(PUBLIC_DIR) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    send(res, 404, "Not found");
    return;
  }

  const type = MIME[path.extname(target).toLowerCase()] || "application/octet-stream";
  send(res, 200, fs.readFileSync(target), type);
}

function dateStamp() {
  const now = new Date();
  const pad = (value, size = 2) => String(value).padStart(size, "0");
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate())
  ].join("-") + "_" + [
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds())
  ].join("-") + `_${pad(now.getMilliseconds(), 3)}`;
}

function backupDataFile() {
  if (!fs.existsSync(DATA_FILE)) return null;
  fs.mkdirSync(BACKUP_DIR, {recursive: true});
  const backupName = `kpl_data_${dateStamp()}.json`;
  const backupFile = path.join(BACKUP_DIR, backupName);
  fs.copyFileSync(DATA_FILE, backupFile);
  return backupName;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === "/api/data" && req.method === "GET") {
      if (!fs.existsSync(DATA_FILE)) {
        send(res, 200, JSON.stringify({teams: [], played: []}, null, 2), MIME[".json"]);
        return;
      }
      send(res, 200, fs.readFileSync(DATA_FILE), MIME[".json"]);
      return;
    }

    if (req.url === "/api/data" && req.method === "POST") {
      const body = await readRequestBody(req);
      const parsed = JSON.parse(body);
      const normalized = {
        teams: Array.isArray(parsed.teams) ? parsed.teams : [],
        round1: {
          played: parsed.round1 && Array.isArray(parsed.round1.played)
            ? parsed.round1.played
            : (Array.isArray(parsed.played) ? parsed.played : []),
          schedule: parsed.round1 && Array.isArray(parsed.round1.schedule) ? parsed.round1.schedule : []
        },
        round2: {
          groups: parsed.round2 && parsed.round2.groups && typeof parsed.round2.groups === "object"
            ? parsed.round2.groups
            : {},
          played: parsed.round2 && Array.isArray(parsed.round2.played) ? parsed.round2.played : [],
          schedule: parsed.round2 && Array.isArray(parsed.round2.schedule) ? parsed.round2.schedule : []
        }
      };
      fs.mkdirSync(path.dirname(DATA_FILE), {recursive: true});
      const backup = backupDataFile();
      fs.writeFileSync(DATA_FILE, JSON.stringify(normalized, null, 2) + "\n", "utf8");
      send(res, 200, JSON.stringify({ok: true, backup}), MIME[".json"]);
      return;
    }

    if (req.method === "GET") {
      serveStatic(req, res);
      return;
    }

    send(res, 405, "Method not allowed");
  } catch (error) {
    send(res, 500, error.message);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`KPL UI: http://127.0.0.1:${PORT}/`);
});
