// poller/checks/snmp.js
const snmp = require('net-snmp');
const { BaseCheck } = require('./base');

class SnmpCheck extends BaseCheck {
  constructor() { super('SNMP'); }

  async execute(item, host, ctx) {
    const start = Date.now();
    const p = item.params || {};
    const target = (p.host || host.ip || '').trim();
    const oid = p.oid;
    if (!target || !oid) return this.fail('Missing host or oid', Date.now() - start);

    const community = p.community || ctx.macros['{$SNMP_COMMUNITY}'] || 'public';
    const version = p.version || snmp.Version2c;
    const timeout = (item.timeoutSec || 5) * 1000;

    return new Promise(resolve => {
      const session = snmp.createSession(target, community, {
        version,
        timeout,
        retries: 1
      });

      const finish = (result) => {
        try { session.close(); } catch (_) {}
        resolve(result);
      };

      session.get([oid], (error, varbinds) => {
        if (error) {
          const dur = Date.now() - start;
          if (error.message && error.message.includes('Timeout')) {
            return finish({ status: 'timeout', value: null, error: 'SNMP timeout', durationMs: dur });
          }
          return finish({ status: 'error', value: null, error: error.message, durationMs: dur });
        }

        const vb = varbinds[0];
        if (snmp.isVarbindError(vb)) {
          return finish({ status: 'error', value: null, error: snmp.varbindError(vb), durationMs: Date.now() - start });
        }

        // Приводим к числу, если valueType=number
        let value = vb.value;
        if (item.valueType === 'number') {
          value = Number(vb.value);
          if (isNaN(value)) value = null;
        } else if (Buffer.isBuffer(vb.value)) {
          value = vb.value.toString('utf8');
        }

        return finish({ status: 'success', value, durationMs: Date.now() - start });
      });
    });
  }
}
module.exports = SnmpCheck;