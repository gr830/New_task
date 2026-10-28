// poller/checks/icmp.js
const ping = require('ping');
const { BaseCheck } = require('./base');

class IcmpCheck extends BaseCheck {
  constructor() { super('ICMP'); }

  async execute(item, host) {
    const start = Date.now();
    const target = (item.params?.ip || host.ip || '').trim();
    if (!target) return this.fail('No IP', Date.now() - start);

    const timeout = item.timeoutSec || 5;
    try {
      const res = await ping.promise.probe(target, { timeout });
      const durationMs = Date.now() - start;
      if (res.alive) {
        return { status: 'success', value: 1, durationMs, extra: { time: res.time } };
      }
      return { status: 'success', value: 0, durationMs };
    } catch (e) {
      return this.fail(e.message, Date.now() - start);
    }
  }
}
module.exports = IcmpCheck;