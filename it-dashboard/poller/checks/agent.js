// poller/checks/agent.js
const axios = require('axios');
const { BaseCheck } = require('./base');

/**
 * Пассивные проверки через наш собственный Agent.
 * Агент слушает HTTP на порту host.agentPort (по умолчанию 10050).
 * Endpoint: POST /check { key: "system.cpu.load[avg1]" } -> { value: 0.42 }
 * Или удобный GET /check?key=...
 */
class AgentCheck extends BaseCheck {
  constructor() { super('ZABBIX_AGENT'); }

  async execute(item, host) {
    const start = Date.now();
    const port = host.agentPort || 10050;
    const ip = (host.ip || '').trim();
    if (!ip) return this.fail('No IP', Date.now() - start);

    const url = `http://${ip}:${port}/check`;
    try {
      const res = await axios.post(url, {
        key: item.key,
        params: item.params || {}
      }, { timeout: (item.timeoutSec || 10) * 1000 });

      const durationMs = Date.now() - start;

      if (res.data && res.data.error) {
        return { status: 'error', value: null, error: res.data.error, durationMs };
      }

      let value = res.data?.value;
      if (item.valueType === 'number') value = Number(value);
      return { status: 'success', value, durationMs };
    } catch (e) {
      if (e.code === 'ECONNREFUSED') {
        return this.fail('Agent unreachable', Date.now() - start);
      }
      if (e.code === 'ECONNABORTED') return this.timeout(Date.now() - start);
      return this.fail(e.message, Date.now() - start);
    }
  }
}
module.exports = AgentCheck;