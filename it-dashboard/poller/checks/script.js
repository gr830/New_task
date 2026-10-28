// poller/checks/script.js
const { exec } = require('child_process');
const { BaseCheck } = require('./base');

class ScriptCheck extends BaseCheck {
  constructor() { super('CUSTOM_SCRIPT'); }

  async execute(item, host) {
    const start = Date.now();
    const cmd = item.params?.command;
    if (!cmd) return this.fail('Missing command', Date.now() - start);

    // Простая подстановка {IP} и {HOSTNAME}
    const finalCmd = cmd
      .replace(/\{IP\}/g, host.ip || '')
      .replace(/\{HOSTNAME\}/g, host.name || '');

    return new Promise(resolve => {
      exec(finalCmd, { timeout: (item.timeoutSec || 10) * 1000, shell: true }, (err, stdout, stderr) => {
        const durationMs = Date.now() - start;
        if (err) {
          if (err.killed) return resolve(this.timeout(durationMs));
          return resolve({ status: 'success', value: 0, error: err.message, durationMs, extra: { stderr } });
        }
        let value = stdout.trim();
        if (item.valueType === 'number') {
          const n = parseFloat(value);
          value = isNaN(n) ? null : n;
        }
        return resolve({ status: 'success', value, durationMs, extra: { stderr } });
      });
    });
  }
}
module.exports = ScriptCheck;