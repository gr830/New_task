// migrate.js — создаёт network_items для network_devices на основе шаблонов
// Использование:
//   node migrate.js            — создать items только для хостов без items
//   node migrate.js --force    — пересоздать items для ВСЕХ хостов
//   node migrate.js --dry      — только показать что будет сделано

const axios = require('axios');
const DB_URL = process.env.DB_URL || 'http://localhost:3000';

const FORCE = process.argv.includes('--force');
const DRY   = process.argv.includes('--dry');

// Приоритет специфичности шаблонов — чем меньше число, тем приоритетнее.
// Специфичные шаблоны (SNMP/Agent) идут первыми, чтобы их items "выигрывали"
// при dedupe по key.
function templatePriority(tpl) {
  if (tpl.id.includes('snmp')) return 10;
  if (tpl.id.includes('agent')) return 20;
  if (tpl.id.includes('ping')) return 90;
  return 50;
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function migrate() {
  console.log(`🔧 Migration start ${FORCE ? '(FORCE — пересоздание)' : ''}${DRY ? ' (DRY-RUN)' : ''}\n`);

  const [hosts, templates, existingItems] = await Promise.all([
    axios.get(`${DB_URL}/network_devices`).then(r => r.data),
    axios.get(`${DB_URL}/network_templates`).then(r => r.data),
    axios.get(`${DB_URL}/network_items`).then(r => r.data)
  ]);

  console.log(`📦 Загружено: ${hosts.length} hosts, ${templates.length} templates, ${existingItems.length} items\n`);

  if (FORCE) {
    // 1. Удаляем все items существующих хостов
    const hostIds = new Set(hosts.map(h => h.id));
    const toDelete = existingItems.filter(i => hostIds.has(i.hostId));
    if (!DRY) {
      for (const it of toDelete) {
        await axios.delete(`${DB_URL}/network_items/${it.id}`);
      }
    }
    console.log(`🗑️  Удалено старых items: ${toDelete.length}\n`);
  }

  // Индексируем существующие items по hostId (для идемпотентности)
  const itemsByHost = new Map();
  existingItems.forEach(i => {
    if (!itemsByHost.has(i.hostId)) itemsByHost.set(i.hostId, []);
    itemsByHost.get(i.hostId).push(i);
  });

  let totalCreated = 0;
  let hostsSkipped = 0;
  let hostsProcessed = 0;

  for (const host of hosts) {
    const existing = itemsByHost.get(host.id) || [];

    // Пропускаем хосты, у которых уже есть items (если не --force)
    if (!FORCE && existing.length > 0) {
      console.log(`⏭️  ${pad(host.name, 22)} — уже имеет ${existing.length} item(s), пропуск`);
      hostsSkipped++;
      continue;
    }

    // 1. Находим ВСЕ шаблоны, подходящие под тип устройства
    const matching = templates
      .filter(t => Array.isArray(t.linkedDeviceTypes) && t.linkedDeviceTypes.includes(host.type))
      .sort((a, b) => templatePriority(a) - templatePriority(b));

    if (matching.length === 0) {
      console.log(`⚠️  ${pad(host.name, 22)} — нет подходящих шаблонов (тип: ${host.type})`);
      continue;
    }

    // 2. Собираем itemPrototypes из всех шаблонов с dedupe по key
    const itemsToCreate = [];
    const seenKeys = new Set();

    for (const tpl of matching) {
      for (const proto of tpl.itemPrototypes) {
        if (seenKeys.has(proto.key)) continue;   // dedupe
        seenKeys.add(proto.key);
        itemsToCreate.push({ proto, tpl });
      }
    }

    // 3. Создаём items
    const createdIds = [];
    for (const { proto, tpl } of itemsToCreate) {
      const item = {
        ...proto,
        id: genId('item'),
        hostId: host.id,
        templateId: tpl.id,
        // триггеры — новые id (unique per host+item+trigger)
        triggers: (proto.triggers || []).map((t, i) => ({
          ...t,
          id: `${t.id}_${host.id}_${i}`
        }))
      };

      if (DRY) {
        createdIds.push(item.id);
      } else {
        try {
          await axios.post(`${DB_URL}/network_items`, item);
          createdIds.push(item.id);
        } catch (e) {
          console.error(`   ❌ Не удалось создать item ${item.key}: ${e.message}`);
        }
      }
    }

    // 4. Привязываем шаблоны к хосту (templateIds)
    const usedTemplateIds = [...new Set(matching.map(t => t.id))];
    if (!DRY) {
      await axios.patch(`${DB_URL}/network_devices/${host.id}`, {
        templateIds: usedTemplateIds
      });
    }

    const tplNames = matching.map(t => t.name).join(' + ');
    console.log(
      `✅ ${pad(host.name, 22)} ← ${pad(tplNames, 40)} → ${createdIds.length} item(s)`
    );
    totalCreated += createdIds.length;
    hostsProcessed++;
  }

  console.log('\n' + '─'.repeat(70));
  console.log(`📊 Итого:`);
  console.log(`   Хостов обработано:   ${hostsProcessed}`);
  console.log(`   Хостов пропущено:    ${hostsSkipped}`);
  console.log(`   Items создано:       ${totalCreated}`);
  if (DRY) console.log(`\n⚠️  Это был DRY-RUN. Запустите без --dry для применения.`);
  if (!DRY && totalCreated > 0) {
    console.log(`\n▶️  Теперь запустите:  node poller.js`);
  }
}

function pad(str, len) {
  str = String(str);
  return str.length >= len ? str.slice(0, len - 1) + '…' : str.padEnd(len, ' ');
}

migrate().catch(e => {
  console.error('❌ Migration failed:', e.response?.data || e.message);
  process.exit(1);
});