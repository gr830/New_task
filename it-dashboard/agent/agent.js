// agent/agent.js
const http = require('http');
const si = require('systeminformation');
const os = require('os');

const PORT = process.env.AGENT_PORT || 10050;
const HOST = process.env.AGENT_HOST || '0.0.0.0';

// ================ Реестр проверок ================
const checks = {
  'agent.ping': async () => 1,

  'system.cpu.load[avg1]':  async () => (await si.currentLoad()).avgLoad,
  'system.cpu.load[avg5]':  async () => os.loadavg()[1],
  'system.cpu.load[avg15]': async () => os.loadavg()[2],
  'system.cpu.util':       async () => (await si.currentLoad()).currentLoad,

  'system.mem.total':   async () => (await si.mem()).total,
  'system.mem.used':    async () => (await si.mem()).used,
  'system.mem.free':    async () => (await si.mem()).free,
  'system.mem.used.pct':async () => {
    const m = await si.mem();
    return +((m.used / m.total) * 100).toFixed(2);
  },

  'system.uptime': async () => os.uptime(),

    // Старая проверка (оставляем для совместимости)
  'vfs.fs.used.pct[/]': async () => {
    const fs = await si.fsSize();
    const root = fs.find(f => f.mount === '/') || fs[0];
    return root ? +root.use.toFixed(2) : null;
  },

  // НОВОЕ: Правило обнаружения (возвращает JSON со списком дисков)
  'vfs.fs.discovery': async () => {
    const fs = await si.fsSize();
    // Возвращаем массив объектов для LLD
    return JSON.stringify(fs.map(f => ({
      '{#FSNAME}': f.mount,
      '{#FSTYPE}': f.type
    })));
  },

    // Универсальная проверка использования конкретного диска
  'vfs.fs.used.pct': async (params) => {
    const fs = await si.fsSize();
    // Ищем диск, который передали в параметре (например, "C:")
    const disk = fs.find(f => f.mount === params.mount || f.mount === params.arg || f.mount === params.arg + '\\');
    return disk ? +disk.use.toFixed(2) : null;
  },

  'net.if.discovery': async () => {
    const ifaces = await si.networkInterfaces();
    const arr = Array.isArray(ifaces) ? ifaces : [ifaces];
    return JSON.stringify(arr.map(i => ({ '{#IFNAME}': i.iface })));
  },

  'net.if.in':  async (params) => {
    const iface = params?.ifname;
    const stats = await si.networkStats(iface);
    return stats[0]?.rx_bytes || 0;
  },
  'net.if.out': async (params) => {
    const iface = params?.ifname;
    const stats = await si.networkStats(iface);
    return stats[0]?.tx_bytes || 0;
  },

  'system.hostname': async () => os.hostname(),
  'system.os':       async () => `${os.type()} ${os.release()}`
};

// Резолвер ключа: "vfs.fs.used.pct[/]" -> base="vfs.fs.used.pct", params={arg:"/"}
function resolveKey(fullKey, paramsFromReq) {
  const m = fullKey.match(/^([^\[]+)(?:\[([^\]]*)\])?$/);
  const base = m ? m[1] : fullKey;
  const arg = m && m[2] !== undefined ? m[2] : undefined;
  const params = { ...(paramsFromReq || {}) };
  if (arg !== undefined) params.arg = arg;
  if (base.startsWith('vfs.fs.used.pct')) params.mount = arg;
  if (base === 'net.if.in' || base === 'net.if.out') params.ifname = arg;
  return { base, params };
}

// ================ HTTP-сервер ================
const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'GET' && req.url === '/ping') {
    res.end(JSON.stringify({ ok: true, hostname: os.hostname() }));
    return;
  }

  if (req.method === 'POST' && req.url === '/check') {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', async () => {
      try {
        const { key, params: paramsFromReq } = JSON.parse(body || '{}');
        const { base, params } = resolveKey(key, paramsFromReq);

        const fn = checks[base];
        if (!fn) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: `Unknown key: ${key}` }));
          return;
        }
        const value = await fn(params);
        res.end(JSON.stringify({ value }));
      } catch (e) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // Discovery endpoint
  if (req.method === 'GET' && req.url === '/discovery') {
    const ifaces = await si.networkInterfaces();
    const arr = Array.isArray(ifaces) ? ifaces : [ifaces];
    res.end(JSON.stringify(arr.map(i => ({ '{#IFNAME}': i.iface }))));
    return;
  }

  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, HOST, () => {
  console.log(`🤖 Agent listening on ${HOST}:${PORT}`);
  console.log(`   Hostname: ${os.hostname()}`);
  console.log(`   Keys: ${Object.keys(checks).length}`);
});