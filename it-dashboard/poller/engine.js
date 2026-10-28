// poller/engine.js
const axios = require('axios');

class PollerEngine {
  constructor(baseUrl, opts = {}) {
    this.baseUrl = baseUrl;
    this.executors = new Map();      // type -> CheckExecutor
    this.hosts = new Map();          // id -> host
    this.items = new Map();          // id -> item
    this.templates = new Map();      // id -> template
    this.lastRun = new Map();        // itemId -> timestamp
    this.running = new Set();        // itemId in-flight
    this.lastHandledForce = 0;
    this.isStarted = false;
    this.concurrency = opts.concurrency || 20;
    this.configReloadMs = opts.configReloadMs || 30000;
    this.lastConfigReload = 0;
  }

  registerExecutor(type, executor) {
    this.executors.set(type, executor);
  }

  async start() {
    console.log('🚀 PollerEngine starting...');
    this.isStarted = true;
    await this.reloadConfig(true);
    this._loop();
  }

  stop() { this.isStarted = false; }

  async reloadConfig(force = false) {
    const now = Date.now();
    if (!force && now - this.lastConfigReload < this.configReloadMs) return;
    this.lastConfigReload = now;

    try {
      const [hosts, items, templates] = await Promise.all([
        axios.get(`${this.baseUrl}/network_devices`).then(r => r.data),
        axios.get(`${this.baseUrl}/network_items`).then(r => r.data),
        axios.get(`${this.baseUrl}/network_templates`).then(r => r.data)
      ]);

      this.hosts.clear(); hosts.forEach(h => this.hosts.set(h.id, h));
      this.items.clear(); items.forEach(i => this.items.set(i.id, i));
      this.templates.clear(); templates.forEach(t => this.templates.set(t.id, t));

      console.log(`📥 Config loaded: ${this.hosts.size} hosts, ${this.items.size} items, ${this.templates.size} templates`);
    } catch (e) {
      console.error('❌ Config reload failed:', e.message);
    }
  }

  async _loop() {
    while (this.isStarted) {
      try {
        await this.reloadConfig();

        const now = Date.now();
        const due = [];
        for (const [id, item] of this.items) {
          if (!item.enabled) continue;
          if (this.running.has(id)) continue;
          const last = this.lastRun.get(id) || 0;
          if (now - last >= (item.intervalSec || 60) * 1000) {
            due.push(item);
          }
        }

        if (due.length > 0) {
          console.log(`\n[${new Date().toLocaleTimeString()}] Опрос ${due.length} item(s)`);
          await this._runBatch(due);
        }

        // Проверка forcePoll
        try {
          const { data: cfg } = await axios.get(`${this.baseUrl}/network_settings/config`);
          if (cfg.forcePoll > this.lastHandledForce) {
            console.log('⚡ Force poll triggered');
            this.lastHandledForce = cfg.forcePoll;
            this.lastRun.clear();
            await this.reloadConfig(true);
          }
        } catch (_) { /* ignore */ }

      } catch (e) {
        console.error('Loop error:', e.message);
      }

      await sleep(1000);
    }
  }

  async _runBatch(items) {
    let idx = 0;
    const worker = async () => {
      while (idx < items.length) {
        const item = items[idx++];
        await this._executeItem(item);
      }
    };
    const workers = Array.from({ length: Math.min(this.concurrency, items.length) }, worker);
    await Promise.all(workers);
  }

    async _executeItem(item) {
    // 1. СРАЗУ ставим блокировку и обновляем время, чтобы поллер не спамил
    this.running.add(item.id);
    this.lastRun.set(item.id, Date.now());

    const host = this.hosts.get(item.hostId);
    if (!host) {
      console.warn(`⚠️ [Ошибка] Хост не найден для item: ${item.key} (hostId: ${item.hostId})`);
      this.running.delete(item.id);
      return;
    }

    const executor = this.executors.get(item.type);
    if (!executor) {
      console.warn(`⚠️ [Ошибка] Нет обработчика для типа: ${item.type} (item: ${item.key})`);
      this.running.delete(item.id);
      return;
    }

    const start = Date.now();
    let result;
    try {
      const macros = this._resolveMacros(item, host);
      result = await executor.execute(item, host, { macros });
    } catch (e) {
      result = {
        status: 'error',
        value: null,
        error: e.message,
        durationMs: Date.now() - start
      };
    }

    // гарантируем поля
    result.durationMs = result.durationMs || (Date.now() - start);
    result.status = result.status || 'error';

    if (item.isDiscoveryRule && result.status === 'success') {
      await this._processDiscovery(item, host, result);
    }

    await this._saveResult(item, host, result);

    // ДИАГНОСТИКА: печатаем каждый результат
    const icon = result.status === 'success' ? '✅'
               : result.status === 'timeout' ? '⏱️' : '❌';
    const val = JSON.stringify(result.value);
    const err = result.error ? ` (${result.error})` : '';
    console.log(
      `  ${icon} [${host.name}] ${item.key} = ${val}${err} (${result.durationMs}ms)`
    );

    this.running.delete(item.id);
  }

  _resolveMacros(item, host) {
    const macros = {};
    // 1. из шаблона
    if (item.templateId && this.templates.has(item.templateId)) {
      Object.assign(macros, this.templates.get(item.templateId).macros || {});
    }
    // 2. из хоста (переопределяют шаблон)
    Object.assign(macros, host.macros || {});
    // 3. дефолты
    if (macros['{$SNMP_COMMUNITY}'] === undefined) {
      macros['{$SNMP_COMMUNITY}'] = host.snmpCommunity || 'public';
    }
    if (macros['{$CPU_WARN}'] === undefined) macros['{$CPU_WARN}'] = '85';
    return macros;
  }

  async _saveResult(item, host, result) {
    try {
      // 1. Обновляем item.lastValue
      await axios.patch(`${this.baseUrl}/network_items/${item.id}`, {
        lastValue: result.value,
        lastStatus: result.status,
        lastError: result.error || null,
        lastCheckedAt: Date.now(),
        lastDurationMs: result.durationMs
      });

      // 2. Пишем в историю
      await axios.post(`${this.baseUrl}/network_item_history`, {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        itemId: item.id,
        hostId: host.id,
        value: result.value,
        valueType: item.valueType,
        status: result.status,
        error: result.error || null,
        timestamp: Date.now()
      });

      // 3. Спец-логика: icmp.ping определяет status хоста
      if (item.key === 'icmp.ping') {
        const newStatus = result.value === 1 ? 'online' : 'offline';
        if (host.status !== newStatus) {
          await axios.patch(`${this.baseUrl}/network_devices/${host.id}`, { status: newStatus });
          host.status = newStatus;
        }
      }

      // 4. Триггеры
      if (item.triggers && item.triggers.length > 0) {
        await this._evaluateTriggers(item, host, result, this._resolveMacros(item, host));
      }

    } catch (e) {
      console.error(`Save result failed for ${item.key}:`, e.message);
    }
  }

    async _evaluateTriggers(item, host, result, macros) {
    for (const trg of item.triggers) {
      if (!trg.enabled) continue;

      const isProblem = this._evalExpression(trg.expression, result.value, macros);

      // Запрашиваем из БД, есть ли уже ОТКРЫТОЕ событие (resolved: false) для этого триггера
      let existingEvents = [];
      try {
        const res = await axios.get(`${this.baseUrl}/network_events?triggerId=${trg.id}&resolved=false`);
        existingEvents = res.data;
      } catch (_) {}

      if (isProblem && existingEvents.length === 0) {
        // 1. СИГНАЛ ТРЕВОГИ (Проблема): событие ещё не открыто — создаём
        try {
          await axios.post(`${this.baseUrl}/network_events`, {
            id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            itemId: item.id, hostId: host.id,
            triggerId: trg.id, triggerName: trg.name,
            severity: trg.severity, value: result.value,
            timestamp: Date.now(), resolved: false
          });
          console.log(`🚨 [${host.name}] ПРОБЛЕМА: ${trg.name} — value=${result.value}`);
        } catch (_) {}

      } else if (!isProblem && existingEvents.length > 0) {
        // 2. ВОССТАНОВЛЕНИЕ (Resolve): проблема была, но сейчас всё ок — закрываем её
        for (const evt of existingEvents) {
          try {
            await axios.patch(`${this.baseUrl}/network_events/${evt.id}`, {
              resolved: true, resolvedAt: Date.now()
            });
            console.log(`✅ [${host.name}] ВОССТАНОВЛЕНО: ${trg.name} — value=${result.value}`);
          } catch (_) {}
        }
      }
    }
  }

  /** Очень простой evaluator: value > N, value < N, value != N, value == N, contains('x') */
  _evalExpression(expr, value, macros) {
    // подставляем макросы
    let e = expr;
    for (const [k, v] of Object.entries(macros)) {
      e = e.split(k).join(v);
    }
    // contains('str')
    const containsMatch = e.match(/contains\(['"]([^'"]+)['"]\)/);
    if (containsMatch) {
      return typeof value === 'string' && value.includes(containsMatch[1]);
    }
    // сравнения
    const m = e.match(/^value\s*(>|<|>=|<=|==|!=)\s*(.+)$/);
    if (!m) return false;
    const [, op, rhsRaw] = m;
    const rhs = parseFloat(rhsRaw);
    const lhs = parseFloat(value);
    if (isNaN(lhs) || isNaN(rhs)) return false;
    switch (op) {
      case '>': return lhs > rhs;
      case '<': return lhs < rhs;
      case '>=': return lhs >= rhs;
      case '<=': return lhs <= rhs;
      case '==': return lhs === rhs;
      case '!=': return lhs !== rhs;
    }
    return false;
  }

    async _processDiscovery(item, host, result) {
    try {
      const discovered = JSON.parse(result.value);
      if (!Array.isArray(discovered) || discovered.length === 0) return;
      if (!item.prototypes || item.prototypes.length === 0) return;

      console.log(`🔍 [${host.name}] Discovery: найдено ${discovered.length} сущностей`);

      for (const entity of discovered) {
        for (const proto of item.prototypes) {
          // 1. Подставляем макросы {#FSNAME} в ключ и имя
          let newKey = proto.key;
          let newName = proto.name;
          
          for (const [macro, val] of Object.entries(entity)) {
            newKey = newKey.replace(new RegExp(macro, 'g'), val);
            newName = newName.replace(new RegExp(macro, 'g'), val);
          }

          // 2. Проверяем, существует ли уже такой item у этого хоста
          const exists = Array.from(this.items.values()).some(
            i => i.hostId === host.id && i.key === newKey
          );

          if (!exists) {
            // 3. Создаем новый item в БД
            const newItem = {
              ...proto,
              id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              hostId: host.id,
              key: newKey,
              name: newName,
              templateId: item.templateId,
              enabled: true,
              lastStatus: null,
              lastValue: null
            };
            
            // Если в params есть макросы — подставляем и туда
            if (newItem.params) {
               const paramsStr = JSON.stringify(newItem.params);
               let newParamsStr = paramsStr;
               for (const [macro, val] of Object.entries(entity)) {
                 newParamsStr = newParamsStr.replace(new RegExp(macro, 'g'), val);
               }
               newItem.params = JSON.parse(newParamsStr);
            }

            await axios.post(`${this.baseUrl}/network_items`, newItem);
            this.items.set(newItem.id, newItem); // добавляем в кэш, чтобы не создать дубль
            console.log(`✨ [${host.name}] Создана авто-проверка: ${newName} (${newKey})`);
          }
        }
      }
    } catch (e) {
      console.error(`❌ Ошибка Discovery для ${host.name}:`, e.message);
    }
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = { PollerEngine, sleep };