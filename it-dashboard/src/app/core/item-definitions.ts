// src/app/core/item-definitions.ts
import { ItemType, ValueType } from './models';

export interface ItemField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'password' | 'textarea';
  required?: boolean;
  placeholder?: string;
  default?: any;
  options?: { value: any; label: string }[];
  helpText?: string;
  min?: number;
  max?: number;
}

export interface ItemTypeDef {
  type: ItemType;
  label: string;
  icon: string;
  description: string;
  defaultKey: string;
  defaultInterval: number;
  defaultTimeout: number;
  valueTypeDefault: ValueType;
  fields: ItemField[];
}

export const ITEM_DEFINITIONS: ItemTypeDef[] = [
  {
    type: 'ICMP_PING',
    label: 'ICMP Ping',
    icon: '📶',
    description: 'Проверка доступности через ping. Значение: 1 (жив) / 0 (мёртв).',
    defaultKey: 'icmp.ping',
    defaultInterval: 60,
    defaultTimeout: 5,
    valueTypeDefault: 'status',
    fields: []
  },
  {
    type: 'TCP_PORT',
    label: 'TCP порт',
    icon: '🔌',
    description: 'Проверка, что порт открыт. Значение: 1 / 0.',
    defaultKey: 'tcp.port',
    defaultInterval: 60,
    defaultTimeout: 5,
    valueTypeDefault: 'number',
    fields: [
      { name: 'port', label: 'Порт', type: 'number', required: true, placeholder: '22, 80, 443, 1433...', min: 1, max: 65535 },
      { name: 'host', label: 'Хост (опционально)', type: 'text', placeholder: 'если не IP устройства' }
    ]
  },
  {
    type: 'HTTP_AGENT',
    label: 'HTTP(S) проверка',
    icon: '🌐',
    description: 'Запрос к URL. Значение: 1 если статус/тело соответствуют.',
    defaultKey: 'http.check',
    defaultInterval: 120,
    defaultTimeout: 10,
    valueTypeDefault: 'status',
    fields: [
      { name: 'url', label: 'URL', type: 'text', required: true, placeholder: 'http://example.com/api/health' },
      { name: 'method', label: 'Метод', type: 'select', default: 'GET',
        options: [{ value: 'GET', label: 'GET' }, { value: 'POST', label: 'POST' }, { value: 'HEAD', label: 'HEAD' }] },
      { name: 'expectedStatus', label: 'Ожидаемый HTTP-статус', type: 'number', placeholder: '200 (пусто = 2xx/3xx)' },
      { name: 'expectedContains', label: 'Строка в теле ответа', type: 'text', placeholder: 'ok, healthy, ...' }
    ]
  },
  {
    type: 'SNMP_AGENT',
    label: 'SNMP запрос',
    icon: '📡',
    description: 'GET по OID. Требует SNMP-агент на устройстве.',
    defaultKey: 'snmp.get',
    defaultInterval: 300,
    defaultTimeout: 10,
    valueTypeDefault: 'number',
    fields: [
      { name: 'oid', label: 'OID', type: 'text', required: true, placeholder: '1.3.6.1.2.1.1.3.0',
        helpText: 'sysUpTime = 1.3.6.1.2.1.1.3.0, sysName = 1.3.6.1.2.1.1.5.0' },
      { name: 'community', label: 'Community (опц.)', type: 'text', placeholder: 'public — по умолчанию {$SNMP_COMMUNITY}' },
      { name: 'version', label: 'Версия', type: 'select', default: '2c',
        options: [{ value: '1', label: 'v1' }, { value: '2c', label: 'v2c' }, { value: '3', label: 'v3' }] }
    ]
  },
  {
    type: 'ZABBIX_AGENT',
    label: 'Zabbix Agent',
    icon: '🤖',
    description: 'Запрос к нашему агенту (порт 10050). Ключ задаёт что спросить.',
    defaultKey: 'system.cpu.load[avg1]',
    defaultInterval: 60,
    defaultTimeout: 10,
    valueTypeDefault: 'number',
    fields: [
      { name: 'agentPort', label: 'Порт агента', type: 'number', placeholder: '10050',
        helpText: 'Оставьте пустым для дефолта (10050)' }
    ]
  },
  {
    type: 'SSH',
    label: 'SSH команда',
    icon: '🔑',
    description: 'Выполнить команду по SSH и вернуть вывод.',
    defaultKey: 'ssh.command',
    defaultInterval: 300,
    defaultTimeout: 15,
    valueTypeDefault: 'string',
    fields: [
      { name: 'command', label: 'Команда', type: 'text', required: true, placeholder: 'uptime, df -h /, systemctl is-active nginx' },
      { name: 'username', label: 'Пользователь', type: 'text', required: true, placeholder: 'root' },
      { name: 'password', label: 'Пароль', type: 'password', placeholder: 'или используйте privateKey' },
      { name: 'port', label: 'Порт', type: 'number', placeholder: '22', default: 22 }
    ]
  },
  {
    type: 'DNS',
    label: 'DNS запрос',
    icon: '🌍',
    description: 'Резолв имени. Значение: 1 если найдено.',
    defaultKey: 'dns.resolve',
    defaultInterval: 300,
    defaultTimeout: 5,
    valueTypeDefault: 'status',
    fields: [
      { name: 'name', label: 'Имя', type: 'text', required: true, placeholder: 'example.com' },
      { name: 'recordType', label: 'Тип записи', type: 'select', default: 'A',
        options: [{ value: 'A', label: 'A' }, { value: 'AAAA', label: 'AAAA' }, { value: 'CNAME', label: 'CNAME' },
                  { value: 'MX', label: 'MX' }, { value: 'TXT', label: 'TXT' }, { value: 'NS', label: 'NS' }] },
      { name: 'expected', label: 'Ожидаемое значение (опц.)', type: 'text', placeholder: '1.2.3.4' }
    ]
  },
  {
    type: 'CUSTOM_SCRIPT',
    label: 'Свой скрипт',
    icon: '💻',
    description: 'Shell-команда. Доступны {IP} и {HOSTNAME}. ⚠️ Осторожно, выполняется на сервере поллера!',
    defaultKey: 'script.check',
    defaultInterval: 300,
    defaultTimeout: 30,
    valueTypeDefault: 'string',
    fields: [
      { name: 'command', label: 'Команда', type: 'textarea', required: true,
        placeholder: 'powershell -c "Test-Connection {IP} -Count 1"' }
    ]
  }
];

export function getItemDef(type: ItemType): ItemTypeDef | undefined {
  return ITEM_DEFINITIONS.find(d => d.type === type);
}