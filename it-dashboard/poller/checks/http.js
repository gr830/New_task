// poller/checks/http.js
const axios = require('axios');
const { BaseCheck } = require('./base');

class HttpCheck extends BaseCheck {
  constructor() { super('HTTP'); }

  async execute(item, host) {
    const start = Date.now();
    const p = item.params || {};
    const url = p.url || (host.ip ? `http://${host.ip}` : '');
    if (!url) return this.fail('Missing url', Date.now() - start);

    const method = (p.method || 'GET').toUpperCase();
    const expectedStatus = p.expectedStatus;
    const expectedContains = p.expectedContains;
    const timeout = (item.timeoutSec || 5) * 1000;

    try {
      const res = await axios({
        url,
        method,
        timeout,
        headers: p.headers || {},
        data: p.body,
        validateStatus: () => true,
        maxRedirects: 3
      });
      const durationMs = Date.now() - start;

      // Проверка статуса
      if (expectedStatus !== undefined) {
        const ok = Array.isArray(expectedStatus)
          ? expectedStatus.includes(res.status)
          : res.status === expectedStatus;
        if (!ok) return { status: 'success', value: 0, durationMs, extra: { httpStatus: res.status } };
      }
      // Проверка содержимого
      if (expectedContains) {
        const bodyStr = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
        if (!bodyStr.includes(expectedContains)) {
          return { status: 'success', value: 0, durationMs, extra: { httpStatus: res.status } };
        }
      }
      // По умолчанию: 2xx/3xx → успех
      const ok = res.status >= 200 && res.status < 400;
      return { status: 'success', value: ok ? 1 : 0, durationMs, extra: { httpStatus: res.status } };
    } catch (e) {
      if (e.code === 'ECONNABORTED') return this.timeout(Date.now() - start);
      return this.fail(e.message, Date.now() - start);
    }
  }
}
module.exports = HttpCheck;