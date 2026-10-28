// poller/checks/base.js
/**
 * Базовый интерфейс executor'а.
 * execute(item, host, ctx) -> { status, value, error?, durationMs? }
 *  - status: 'success' | 'error' | 'timeout'
 *  - value:  любое (обычно number|string|json)
 */
class BaseCheck {
  constructor(name) { this.name = name; }
  async execute(item, host, ctx) {
    throw new Error(`Not implemented: ${this.name}`);
  }
  success(value, durationMs) {
    return { status: 'success', value, durationMs };
  }
  fail(error, durationMs) {
    return { status: 'error', value: null, error, durationMs };
  }
  timeout(durationMs) {
    return { status: 'timeout', value: null, error: 'Timeout', durationMs };
  }
}
module.exports = { BaseCheck };