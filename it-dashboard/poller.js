// poller.js  (новый — полностью заменяет старый)
const { PollerEngine } = require('./poller/engine');
const IcmpCheck = require('./poller/checks/icmp');
const TcpCheck = require('./poller/checks/tcp');
const HttpCheck = require('./poller/checks/http');
const SnmpCheck = require('./poller/checks/snmp');
const AgentCheck = require('./poller/checks/agent');
const SshCheck = require('./poller/checks/ssh');
const DnsCheck = require('./poller/checks/dns');
const ScriptCheck = require('./poller/checks/script');

const DB_URL = process.env.DB_URL || 'http://localhost:3000';

async function main() {
  const engine = new PollerEngine(DB_URL, { concurrency: 20, configReloadMs: 30000 });

  // Регистрируем все типы проверок
  engine.registerExecutor('ICMP_PING',    new IcmpCheck());
  engine.registerExecutor('TCP_PORT',     new TcpCheck());
  engine.registerExecutor('HTTP_AGENT',   new HttpCheck());
  engine.registerExecutor('SNMP_AGENT',   new SnmpCheck());
  engine.registerExecutor('ZABBIX_AGENT', new AgentCheck());
  engine.registerExecutor('SSH',          new SshCheck());
  engine.registerExecutor('DNS',          new DnsCheck());
  engine.registerExecutor('CUSTOM_SCRIPT',new ScriptCheck());

  await engine.start();

  process.on('SIGINT', () => { console.log('\n🛑 Stopping...'); engine.stop(); process.exit(0); });
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });