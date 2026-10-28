// poller/checks/tcp.js
const net = require('net');
const { BaseCheck } = require('./base');

class TcpCheck extends BaseCheck {
  constructor() { super('TCP'); }

  async execute(item, host) {
    const start = Date.now();
    // params.port обязателен, params.host — опционально (по умолчанию host.ip)
    const ip = (item.params?.host || host.ip || '').trim();
    const port = parseInt(item.params?.port, 10);
    if (!ip || !port) return this.fail('Missing ip or port', Date.now() - start);

    return new Promise(resolve => {
      const sock = new net.Socket();
      let done = false;
      const finish = (status, value, error) => {
        if (done) return;
        done = true;
        sock.destroy();
        resolve({ status, value, error, durationMs: Date.now() - start });
      };

      sock.setTimeout((item.timeoutSec || 5) * 1000);
      sock.once('connect', () => finish('success', 1));
      sock.once('timeout', () => finish('timeout', 0, 'Timeout'));
      sock.once('error', err => finish('success', 0, err.message));
      sock.connect(port, ip);
    });
  }
}
module.exports = TcpCheck;