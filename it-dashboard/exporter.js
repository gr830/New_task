// exporter.js
const http = require('http');
const axios = require('axios');

const PORT = 9090;
const DB_URL = 'http://localhost:3000';

const server = http.createServer(async (req, res) => {
  // Разрешаем CORS (на всякий случай)
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (req.url === '/metrics') {
    try {
      // 1. Запрашиваем все проверки и хосты из БД
      const [items, hosts] = await Promise.all([
        axios.get(`${DB_URL}/network_items`).then(r => r.data),
        axios.get(`${DB_URL}/network_devices`).then(r => r.data)
      ]);

      // 2. Создаем мапу хостов для быстрого поиска имен
      const hostMap = new Map(hosts.map(h => [h.id, h.name]));

      // 3. Формируем текстовый ответ в формате Prometheus
      let output = '';

      // Заголовки (HELP и TYPE) — обязательны для Prometheus
      output += '# HELP network_item_value Current value of a network item\n';
      output += '# TYPE network_item_value gauge\n';

      for (const item of items) {
        // Отдаем в Прометеус только числа (игнорируем строки, json и статусы)
        if (item.lastValue === null || item.lastValue === undefined) continue;
        
        const numValue = Number(item.lastValue);
        if (isNaN(numValue)) continue; // Пропускаем, если это не число

        const hostName = hostMap.get(item.hostId) || 'Unknown';
        
        // Экранируем кавычки в названиях
        const safeHost = hostName.replace(/"/g, '\\"');
        const safeKey = item.key.replace(/"/g, '\\"');

        // Формат: имя_метрики{метка="значение"} само_значение
        output += `network_item_value{host="${safeHost}",host_id="${item.hostId}",key="${safeKey}",type="${item.type}"} ${numValue}\n`;
      }

      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4' });
      res.end(output);
    } catch (e) {
      res.writeHead(500);
      res.end(`Error: ${e.message}`);
    }
  } else {
    res.writeHead(404);
    res.end('Not Found. Try /metrics');
  }
});

server.listen(PORT, () => {
  console.log(`📊 Prometheus Exporter запущен на http://localhost:${PORT}/metrics`);
});