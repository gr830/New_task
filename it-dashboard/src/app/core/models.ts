// src/app/core/models.ts

// ============ СУЩЕСТВУЮЩИЕ МОДЕЛИ (CMDB) ============
export interface Department { id: string; name: string; }
export interface Employee { id: string; name: string; departmentId: string; }
export interface CatalogSoftware { id: string; name: string; }
export interface Computer { id: string; name: string; ip: string; employeeId: string; }
export interface InstalledSoftware { id: string; computerId: string; softwareCatalogId: string; version: string; licenseKey: string; expiryDate: string; }
export interface SoftwareLink { id: string; fromInstalledId: string; toInstalledId: string; type: string; description: string; }

export function calculateLicenseStatus(expiryDate: string): { status: 'active' | 'warning' | 'danger'; label: string; daysLeft: number; } {
  if (!expiryDate) return { status: 'active', label: 'Бессрочно', daysLeft: 9999 };
  const diffDays = Math.ceil((new Date(expiryDate).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
  if (diffDays < 0) return { status: 'danger', label: `Просрочено на ${Math.abs(diffDays)} дн.!`, daysLeft: diffDays };
  if (diffDays <= 30) return { status: 'warning', label: `Истекает через ${diffDays} дн.`, daysLeft: diffDays };
  return { status: 'active', label: `Активно (${diffDays} дн.)`, daysLeft: diffDays };
}

// ============ СЕТЕВАЯ ТОПОЛОГИЯ ============
export interface DashboardImage {
  id: string;
  name?: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  locked: boolean;
}

export interface NetworkDashboard {
  id: string;
  name: string;
  bgImage?: string;
  images?: DashboardImage[];
}

export type NetworkDeviceType =
  | 'Микротик' | 'Свитч' | 'Сервер' | 'Вайфай' | 'Принтер' | 'Компьютер'
  | 'Тонкий клиент' | 'Ноутбук' | 'Телефон' | 'Станок ЧПУ' | 'Камера' | 'Другой';

/**
 * Устройство (Host). Больше НЕ содержит pollingMethod — все проверки
 * описаны в отдельных NetworkItem (см. ниже). pollingMethod оставлен
 * опциональным для обратной совместимости со старыми данными.
 */
export interface NetworkDevice {
  id: string;
  dashboardId: string;
  name: string;
  type: NetworkDeviceType;
  customIcon?: string;
  ip: string;
  status: 'online' | 'offline' | 'warning';
  x?: number;
  y?: number;
  locked?: boolean;
  attachedImageId?: string;

  // --- Новые поля для системы опроса ---
  templateIds?: string[];            // привязанные шаблоны
  macros?: Record<string, string>;   // переопределения макросов (приоритет выше шаблона)
  agentPort?: number;                // порт Zabbix Agent (default 10050)
  snmpCommunity?: string;            // SNMP community (если не в макросе)

  // --- Deprecated (оставлено для совместимости со старыми данными) ---
  /** @deprecated используйте NetworkItem.type */
  pollingMethod?: 'ICMP_PING' | 'SNMP' | 'TCP_PORT' | 'HTTP_API';
}

export interface NetworkLink {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  description?: string;
}

// ============ НОВОЕ: СИСТЕМА ОПРОСА (аналог Zabbix Items) ============

export type ItemType =
  | 'ICMP_PING'
  | 'TCP_PORT'
  | 'HTTP_AGENT'
  | 'SNMP_AGENT'
  | 'ZABBIX_AGENT'
  | 'SSH'
  | 'TELNET'
  | 'DNS'
  | 'CUSTOM_SCRIPT'
  | 'TRAPPER'
  | 'CALCULATED';

export type ValueType = 'status' | 'number' | 'string' | 'json';
export type ItemStatus = 'success' | 'error' | 'timeout';
export type TriggerSeverity = 'info' | 'warning' | 'average' | 'high' | 'disaster';

export interface ItemTrigger {
  id: string;
  name: string;
  expression: string;     // "value > 90", "value != 1", "contains('error')"
  severity: TriggerSeverity;
  enabled: boolean;
  lastFiredAt?: number;
}

/**
 * Единица опроса. Аналог Item в Zabbix.
 * Один Host может иметь много Items (ping, cpu, disk_usage, порт, ...).
 */
export interface NetworkItem {
  id: string;
  hostId: string;                // FK → NetworkDevice.id
  templateId?: string;           // FK → NetworkTemplate.id (если пришёл из шаблона)
  name: string;
  key: string;                   // "icmp.ping", "system.cpu.load[avg1]", ...
  type: ItemType;
  params: Record<string, any>;
  intervalSec: number;
  timeoutSec: number;
  enabled: boolean;
  valueType: ValueType;
  isDiscoveryRule?: boolean;     // LLD-правило (возвращает JSON-массив)
  prototypes?: Partial<NetworkItem>[]; // Прототипы, которые создаются для каждой найденной сущности

  // Runtime (заполняется поллером)
  lastValue?: any;
  lastStatus?: ItemStatus;
  lastError?: string | null;
  lastCheckedAt?: number;
  lastDurationMs?: number;

  triggers?: ItemTrigger[];
}

export interface ItemHistory {
  id: string;
  itemId: string;
  hostId: string;
  value: any;
  valueType: ValueType;
  status: ItemStatus;
  error?: string | null;
  timestamp: number;
}

export interface NetworkTemplate {
  id: string;
  name: string;
  description?: string;
  linkedDeviceTypes: string[];
  itemPrototypes: Array<Omit<NetworkItem, 'id' | 'hostId' | 'lastValue' | 'lastCheckedAt' | 'lastStatus' | 'lastDurationMs'>>;
  macros?: Record<string, string>;
}

// ============ СОБЫТИЯ (триггеры) ============
export interface NetworkEvent {
  id: string;
  itemId: string;
  hostId: string;
  triggerId: string;
  triggerName: string;
  severity: TriggerSeverity;
  value: any;
  timestamp: number;
  resolved: boolean;
}

// ============ TRAPPER ============
export interface TrapperPayload {
  request: 'sender data';
  host: string;   // hostId | ip | name
  key: string;
  value: any;
  timestamp?: number;
}

// ============ УТИЛИТЫ ДЛЯ UI ============
export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  ICMP_PING:    '⬇️ ICMP Ping',
  TCP_PORT:     '🔌 TCP порт',
  HTTP_AGENT:   '🌐 HTTP(S) проверка',
  SNMP_AGENT:   '📡 SNMP запрос',
  ZABBIX_AGENT: '🤖 Zabbix Agent',
  SSH:          '🔑 SSH команда',
  TELNET:       '📟 Telnet',
  DNS:          '🌍 DNS запрос',
  CUSTOM_SCRIPT:'💻 Свой скрипт',
  TRAPPER:      '📥 Trapper (push)',
  CALCULATED:   '🧮 Вычисляемое'
};

export const ITEM_STATUS_COLORS: Record<ItemStatus, string> = {
  success: '#10b981',
  error:   '#ef4444',
  timeout: '#f59e0b'
};

export const SEVERITY_COLORS: Record<TriggerSeverity, string> = {
  info:     '#3b82f6',
  warning:  '#f59e0b',
  average:  '#f97316',
  high:     '#ef4444',
  disaster: '#7f1d1d'
};