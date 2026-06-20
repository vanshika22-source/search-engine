const express = require("express");
const cors    = require("cors");
const { spawn } = require("child_process");
const path    = require("path");
const readline = require("readline");

const app  = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// ── Spawn C++ index process ──────────────────────────────────────────────
const INDEX_BIN = path.join(__dirname, "../cpp/index_server");

const indexProc = spawn(INDEX_BIN, [], { stdio: ["pipe", "pipe", "inherit"] });
const rl = readline.createInterface({ input: indexProc.stdout });

// Promise queue — one in-flight command at a time
let pending = null;
const cmdQueue = [];

function sendCommand(cmd) {
    return new Promise((resolve, reject) => {
        cmdQueue.push({ resolve, reject });
        if (cmdQueue.length === 1) flushQueue(cmd);
        else pendingCmds.push(cmd);
    });
}

// simpler: direct promise per write
const pendingCmds = [];
const resolvers   = [];

function writeCmd(cmd) {
    return new Promise((resolve) => {
        resolvers.push(resolve);
        indexProc.stdin.write(cmd + "\n");
    });
}

rl.on("line", (line) => {
    if (resolvers.length > 0) {
        const resolve = resolvers.shift();
        try { resolve(JSON.parse(line)); }
        catch { resolve({ raw: line }); }
    }
});

indexProc.on("exit", (code) => {
    console.error(`[C++ index] exited with code ${code}`);
    process.exit(1);
});

// ── In-memory Redis-style cache ──────────────────────────────────────────
const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function cacheGet(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL_MS) { cache.delete(key); return null; }
    return entry.value;
}
function cacheSet(key, value) {
    cache.set(key, { value, ts: Date.now() });
}

// ── Routes ───────────────────────────────────────────────────────────────

// POST /index — add a document (called by crawler)
app.post("/index", async (req, res) => {
    const { id, url, title, content } = req.body;
    if (!id || !url || !title || !content)
        return res.status(400).json({ error: "Missing fields: id, url, title, content" });

    // Escape pipes in content
    const safe = (s) => String(s).replace(/\|/g, " ").replace(/\n/g, " ");
    const cmd = `ADD|${id}|${safe(url)}|${safe(title)}|${safe(content)}`;

    const result = await writeCmd(cmd);
    cache.clear(); // invalidate cache on new doc
    res.json(result);
});

// GET /search?q=query — ranked TF-IDF search
app.get("/search", async (req, res) => {
    const q = (req.query.q || "").trim();
    if (!q) return res.status(400).json({ error: "Query parameter 'q' required" });

    const cached = cacheGet(`search:${q}`);
    if (cached) {
        return res.json({ ...cached, cached: true });
    }

    const result = await writeCmd(`SEARCH|${q}`);
    const payload = { query: q, results: result.results || [], cached: false };
    cacheSet(`search:${q}`, payload);
    res.json(payload);
});

// GET /bool?type=AND&terms=a,b,c
app.get("/bool", async (req, res) => {
    const { type, terms, term } = req.query;

    let cmd;
    if (type === "AND")      cmd = `BOOL_AND|${terms}`;
    else if (type === "OR")  cmd = `BOOL_OR|${terms}`;
    else if (type === "NOT") cmd = `BOOL_NOT|${term}`;
    else return res.status(400).json({ error: "type must be AND, OR, or NOT" });

    const result = await writeCmd(cmd);
    res.json(result);
});

// GET /stats
app.get("/stats", async (req, res) => {
    const result = await writeCmd("STATS");
    res.json({ ...result, cache_entries: cache.size });
});

// Health check
app.get("/health", (req, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
    console.log(`Search Engine API running on http://localhost:${PORT}`);
    console.log(`C++ index process spawned: ${INDEX_BIN}`);
});
