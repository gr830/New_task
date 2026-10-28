// poller/checks/dns.js
const dns = require('dns').promises;
const { BaseCheck } = require('./base');

class DnsCheck extends BaseCheck {
  constructor() { super('DNS'); }

  async execute(item, host) {
    const start = Date.now();
    const p = item.params || {};
    const name = p.name || host.ip;
    const recordType = (p.recordType || 'A').toUpperCase();
    const expected = p.expected;

    if (!name) return this.fail('Missing dns name', Date.now() - start);

    try {
      let values;
      switch (recordType) {
        case 'A':    values = await dns.resolve4(name); break;
        case 'AAAA': values = await dns.resolve6(name); break;
        case 'CNAME':values = await dns.resolveCname(name); break;
        case 'MX':   values = await dns.resolveMx(name); break;
        case 'TXT':  values = await dns.resolveTxt(name).then(x => x.map(a => a.join(''))); break;
        case 'NS':   values = await dns.resolveNs(name); break;
        default: return this.fail(`Unsupported record: ${recordType}`, Date.now() - start);
      }
      const durationMs = Date.now() - start;

      if (expected) {
        const ok = values.some(v =>
          typeof v === 'string' ? v === expected :
          (v.exchange === expected || v.address === expected)
        );
        return { status: 'success', value: ok ? 1 : 0, durationMs };
      }
      return { status: 'success', value: values.length > 0 ? 1 : 0, durationMs, extra: { values } };
    } catch (e) {
      const durationMs = Date.now() - start;
      if (e.code === 'ENOTFOUND' || e.code === 'ENODATA') {
        return { status: 'success', value: 0, durationMs, extra: { code: e.code } };
      }
      return this.fail(e.message, durationMs);
    }
  }
}
module.exports = DnsCheck;