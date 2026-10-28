// poller/checks/ssh.js
const { Client } = require('ssh2');
const { BaseCheck } = require('./base');

class SshCheck extends BaseCheck {
  constructor() { super('SSH'); }

  async execute(item, host, ctx) {
    const start = Date.now();
    const p = item.params || {};
    const ip = (p.host || host.ip || '').trim();
    const username = p.username || host.macros?.['{$SSH_USER}'] || 'root';
    const password = p.password || host.macros?.['{$SSH_PASSWORD}'];
    const privateKey = p.privateKey;
    const command = p.command;

    if (!ip || !command) return this.fail('Missing ip or command', Date.now() - start);
    if (!password && !privateKey) return this.fail('No auth method', Date.now() - start);

    return new Promise(resolve => {
      const conn = new Client();
      let done = false;
      const finish = (r) => { if (done) return; done = true; try { conn.end(); } catch(_){} resolve(r); };

      const timer = setTimeout(() => finish({ status: 'timeout', value: null, error: 'SSH timeout', durationMs: Date.now() - start }), (item.timeoutSec || 10) * 1000);

      conn.on('ready', () => {
        conn.exec(command, (err, stream) => {
          if (err) { clearTimeout(timer); return finish(this.fail(err.message, Date.now() - start)); }
          let out = '', errOut = '';
          stream.on('data', d => out += d.toString());
          stream.stderr.on('data', d => errOut += d.toString());
          stream.on('close', () => {
            clearTimeout(timer);
            let value = out.trim();
            if (item.valueType === 'number') {
              const n = parseFloat(value);
              value = isNaN(n) ? null : n;
            }
            finish({ status: 'success', value, durationMs: Date.now() - start, extra: { stderr: errOut } });
          });
        });
      });

      conn.on('error', err => {
        clearTimeout(timer);
        finish(this.fail(err.message, Date.now() - start));
      });

      const config = { host: ip, port: p.port || 22, username, readyTimeout: (item.timeoutSec || 10) * 1000 };
      if (privateKey) config.privateKey = privateKey; else config.password = password;
      conn.connect(config);
    });
  }
}
module.exports = SshCheck;