// poller/trapper.js (HTTP версия)
const http = require('http');
const axios = require('axios');

const PORT = process.env.TRAPPER_PORT || 10051;
const DB_URL = process.env.DB_URL || 'http://localhost:3000';

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/') {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body);
        if (payload.request !== 'sender data' || !Array.isArray(payload.data)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ response: 'failed', info: 'Bad request format' }));
        }
        const processed = await processBatch(payload.data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ response: 'success', info: processed }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ response: 'failed', info: e.message }));
      }
    });
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

async function processBatch(entries) {
  let ok = 0, failed = 0;
  for (const entry of entries) {
    try {
      const host = await resolveHost(entry.host);
      if (!host) { failed++; continue; }

      const items = await axios.get(`${DB_URL}/network_items?hostId=${host.id}`, { timeout: 2000 }).then(r => r.data);
      const item = items.find(i => i.key === entry.key);
      if (!item) { failed++; continue; }

      const value = entry.value;
      const ts = entry.timestamp || Date.now();

      await axios.patch(`${DB_URL}/network_items/${item.id}`, {
        lastValue: value, lastStatus: 'success', lastCheckedAt: ts, lastDurationMs: 0
      });
      await axios.post(`${DB_URL}/network_item_history`, {
        id: `hist_${ts}_${Math.random().toString(36).slice(2,7)}`,
        itemId: item.id, hostId: host.id,
        value, valueType: item.valueType,
        status: 'success', timestamp: ts
      });
      ok++;
    } catch (_) { failed++; }
  }
  return `processed: ${ok}; failed: ${failed}; total: ${entries.length}`;
}

async function resolveHost(identifier) {
  try {
    const hosts = await axios.get(`${DB_URL}/network_devices`, { timeout: 2000 }).then(r => r.data);
    return hosts.find(h => h.id === identifier || h.ip === identifier || h.name === identifier);
  } catch (e) { return null; }
}

server.listen(PORT, () => {
  console.log(`📥 Trapper (HTTP) слушает на http://localhost:${PORT}`);
});