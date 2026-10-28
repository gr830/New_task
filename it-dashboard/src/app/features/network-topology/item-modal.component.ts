// src/app/features/network-topology/item-modal.component.ts
import { Component, Input, Output, EventEmitter, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { NetworkItem, NetworkDevice, ItemType, ValueType, ItemTrigger, TriggerSeverity } from '../../core/models';
import { ITEM_DEFINITIONS, ItemTypeDef, getItemDef } from '../../core/item-definitions';

@Component({
  selector: 'app-item-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal-backdrop" (click)="onBackdropClick($event)">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3>{{ editingItem ? '✏️ Редактирование проверки' : '➕ Новая проверка' }}</h3>
          <button class="close-x" (click)="close()">✕</button>
        </div>

        <p class="host-info">
          Устройство: <b>{{ host.name }}</b> ({{ host.ip || 'нет IP' }})
        </p>

        <!-- ТИП ПРОВЕРКИ -->
        <div class="form-group">
          <label>Тип проверки:</label>
          <div class="type-grid">
            @for (def of definitions; track def.type) {
              <button
                type="button"
                class="type-card"
                [class.active]="form.type === def.type"
                (click)="onTypeChange(def)"
                [title]="def.description">
                <span class="type-icon">{{ def.icon }}</span>
                <span class="type-name">{{ def.label }}</span>
              </button>
            }
          </div>
        </div>

        <!-- ДИНАМИЧЕСКИЕ ПОЛЯ ПО ТИПУ -->
        @if (selectedDef) {
          <div class="dynamic-fields">
            <div class="def-description">{{ selectedDef.description }}</div>

            @for (field of selectedDef.fields; track field.name) {
              <div class="form-group">
                <label>
                  {{ field.label }}
                  @if (field.required) { <span class="required">*</span> }
                </label>

                @if (field.type === 'select') {
                  <select [(ngModel)]="form.params[field.name]">
                    @for (opt of field.options; track opt.value) {
                      <option [value]="opt.value">{{ opt.label }}</option>
                    }
                  </select>
                } @else if (field.type === 'textarea') {
                  <textarea
                    [(ngModel)]="form.params[field.name]"
                    [placeholder]="field.placeholder || ''"
                    rows="3"></textarea>
                } @else {
                  <input
                    [type]="field.type"
                    [(ngModel)]="form.params[field.name]"
                    [placeholder]="field.placeholder || ''"
                    [min]="field.min || 0"
                    [max]="field.max || 999999" />
                }

                @if (field.helpText) {
                  <small class="help">{{ field.helpText }}</small>
                }
              </div>
            }
          </div>
        }

        <!-- ОБЩИЕ ПОЛЯ -->
        <div class="row">
          <div class="form-group flex-2">
            <label>Имя проверки: <span class="required">*</span></label>
            <input [(ngModel)]="form.name" placeholder="Например: CPU load" />
          </div>
          <div class="form-group flex-3">
            <label>Ключ (уникальный): <span class="required">*</span></label>
            <input [(ngModel)]="form.key" placeholder="icmp.ping, system.cpu.load[avg1]..." />
          </div>
        </div>

        <div class="row">
          <div class="form-group flex-1">
            <label>Интервал (сек):</label>
            <input type="number" [(ngModel)]="form.intervalSec" min="5" />
          </div>
          <div class="form-group flex-1">
            <label>Таймаут (сек):</label>
            <input type="number" [(ngModel)]="form.timeoutSec" min="1" />
          </div>
          <div class="form-group flex-1">
            <label>Тип значения:</label>
            <select [(ngModel)]="form.valueType">
              <option value="status">status (0/1)</option>
              <option value="number">number</option>
              <option value="string">string</option>
              <option value="json">json</option>
            </select>
          </div>
          <div class="form-group flex-1">
            <label>Включено:</label>
            <label class="toggle">
              <input type="checkbox" [(ngModel)]="form.enabled" />
              <span>{{ form.enabled ? 'Да' : 'Нет' }}</span>
            </label>
          </div>
        </div>

        <!-- ТРИГГЕРЫ -->
        <div class="triggers-section">
          <div class="triggers-head">
            <label>🚨 Триггеры ({{ form.triggers.length }}):</label>
            <button type="button" class="btn-mini" (click)="addTrigger()">+ Добавить триггер</button>
          </div>

          @for (trg of form.triggers; track trg.id; let i = $index) {
            <div class="trigger-row">
              <input [(ngModel)]="trg.name" placeholder="Имя триггера" class="trg-name" />
              <input [(ngModel)]="trg.expression" placeholder="value > 90" class="trg-expr" />
              <select [(ngModel)]="trg.severity" class="trg-sev">
                <option value="info">info</option>
                <option value="warning">warning</option>
                <option value="average">average</option>
                <option value="high">high</option>
                <option value="disaster">disaster</option>
              </select>
              <label class="trg-enabled">
                <input type="checkbox" [(ngModel)]="trg.enabled" /> вкл
              </label>
              <button type="button" class="trg-del" (click)="removeTrigger(i)" title="Удалить">✕</button>
            </div>
          } @empty {
            <div class="empty-triggers">Триггеров нет. Проверка будет только собирать метрики.</div>
          }
        </div>

        <!-- ДЕЙСТВИЯ -->
        @if (errorMsg) {
          <div class="error-msg">{{ errorMsg }}</div>
        }

        <div class="modal-actions">
          <button class="btn gray" (click)="close()" [disabled]="isSaving">Отмена</button>
          <button class="btn blue" (click)="save()" [disabled]="!isValid() || isSaving">
            @if (isSaving) { Сохранение... } @else { 💾 {{ editingItem ? 'Сохранить' : 'Создать' }} }
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 2000; padding: 20px; }
    .modal { background: white; border-radius: 12px; width: 100%; max-width: 640px; max-height: 90vh; overflow-y: auto; padding: 24px; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
    .modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .modal-head h3 { margin: 0; font-size: 18px; }
    .close-x { background: none; border: none; font-size: 20px; cursor: pointer; color: #64748b; }
    .host-info { font-size: 12px; color: #64748b; margin: 0 0 16px; }
    .form-group { margin-bottom: 12px; }
    .form-group label { display: block; font-size: 12px; font-weight: 600; color: #475569; margin-bottom: 4px; }
    .form-group input, .form-group select, .form-group textarea {
      width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px;
      font-size: 13px; box-sizing: border-box; font-family: inherit;
    }
    .required { color: #ef4444; }
    .help { color: #94a3b8; font-size: 11px; display: block; margin-top: 3px; }
    .type-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 6px; }
    .type-card {
      display: flex; align-items: center; gap: 6px; padding: 8px 10px;
      border: 2px solid #e2e8f0; background: white; border-radius: 6px;
      cursor: pointer; transition: all 0.15s; font-size: 12px; text-align: left;
    }
    .type-card:hover { border-color: #cbd5e1; background: #f8fafc; }
    .type-card.active { border-color: #2563eb; background: #eff6ff; color: #1e40af; font-weight: 600; }
    .type-icon { font-size: 16px; }
    .dynamic-fields { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin: 14px 0; }
    .def-description { font-size: 12px; color: #64748b; margin-bottom: 12px; font-style: italic; }
    .row { display: flex; gap: 10px; }
    .flex-1 { flex: 1; }
    .flex-2 { flex: 2; }
    .flex-3 { flex: 3; }
    .toggle { display: flex; align-items: center; gap: 6px; font-weight: normal; }
    .triggers-section { border-top: 1px solid #e2e8f0; padding-top: 12px; margin-top: 16px; }
    .triggers-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .triggers-head label { font-size: 12px; font-weight: 600; color: #475569; }
    .btn-mini { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; padding: 3px 8px; border-radius: 4px; font-size: 11px; cursor: pointer; font-weight: 600; }
    .btn-mini:hover { background: #dbeafe; }
    .trigger-row { display: flex; gap: 6px; margin-bottom: 6px; align-items: center; }
    .trg-name { flex: 2; padding: 6px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px; }
    .trg-expr { flex: 2; padding: 6px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px; font-family: monospace; }
    .trg-sev { flex: 1; padding: 6px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px; }
    .trg-enabled { font-size: 11px; display: flex; align-items: center; gap: 3px; white-space: nowrap; }
    .trg-del { background: #fee2e2; color: #b91c1c; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 12px; }
    .empty-triggers { font-size: 12px; color: #94a3b8; font-style: italic; padding: 8px 0; }
    .error-msg { background: #fee2e2; color: #991b1b; padding: 8px 12px; border-radius: 6px; font-size: 13px; margin-top: 12px; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
    .btn { padding: 9px 18px; border-radius: 6px; font-weight: bold; font-size: 13px; border: none; cursor: pointer; }
    .btn.blue { background: #2563eb; color: white; }
    .btn.blue:hover { background: #1d4ed8; }
    .btn.gray { background: #e2e8f0; color: #475569; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  `]
})
export class ItemModalComponent implements OnInit {
  @Input() host!: NetworkDevice;
  @Input() editingItem: NetworkItem | null = null;
  @Output() saved = new EventEmitter<NetworkItem>();
  @Output() cancelled = new EventEmitter<void>();

  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  definitions = ITEM_DEFINITIONS;
  selectedDef: ItemTypeDef | undefined;
  isSaving = false;
  errorMsg = '';

  form: Partial<NetworkItem> & { params: Record<string, any>; triggers: ItemTrigger[] } = {
    params: {},
    triggers: [],
    intervalSec: 60,
    timeoutSec: 10,
    enabled: true,
    valueType: 'number'
  };

  ngOnInit(): void {
    if (this.editingItem) {
      // Режим редактирования
      this.form = {
        ...this.editingItem,
        params: { ...(this.editingItem.params || {}) },
        triggers: (this.editingItem.triggers || []).map(t => ({ ...t }))
      };
      this.selectedDef = getItemDef(this.editingItem.type);
    } else {
      // Режим создания — начнём с ping
      const def = ITEM_DEFINITIONS[0];
      this.applyTypeDefaults(def);
      this.selectedDef = def;
    }
  }

  onTypeChange(def: ItemTypeDef): void {
    this.applyTypeDefaults(def);
    this.selectedDef = def;
  }

  private applyTypeDefaults(def: ItemTypeDef): void {
    this.form.type = def.type;
    this.form.name = def.label;
    this.form.key = def.defaultKey;
    this.form.intervalSec = def.defaultInterval;
    this.form.timeoutSec = def.defaultTimeout;
    this.form.valueType = def.valueTypeDefault;

    // Параметры по умолчанию из полей
    const params: Record<string, any> = {};
    for (const f of def.fields) {
      if (f.default !== undefined) params[f.name] = f.default;
    }
    this.form.params = params;

    // Автогенерация key по первому required полю
    if (def.fields.length > 0 && def.fields[0].required) {
      // будет обновляться при вводе, здесь — базовый
      this.form.key = def.defaultKey;
    }
  }

  addTrigger(): void {
    this.form.triggers.push({
      id: `trg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: 'Новый триггер',
      expression: 'value > 90',
      severity: 'warning',
      enabled: true
    });
  }

  removeTrigger(i: number): void {
    this.form.triggers.splice(i, 1);
  }

  isValid(): boolean {
    if (!this.form.type || !this.form.name?.trim() || !this.form.key?.trim()) return false;
    if (!this.selectedDef) return false;
    // Проверить required-поля params
    for (const f of this.selectedDef.fields) {
      if (f.required && (this.form.params[f.name] === undefined || this.form.params[f.name] === '' || this.form.params[f.name] === null)) {
        return false;
      }
    }
    return true;
  }

  save(): void {
    if (!this.isValid()) return;
    this.isSaving = true;
    this.errorMsg = '';
    this.cdr.detectChanges();

    const payload: any = {
      hostId: this.host.id,
      name: this.form.name,
      key: this.form.key,
      type: this.form.type,
      params: this.cleanParams(),
      intervalSec: Number(this.form.intervalSec) || 60,
      timeoutSec: Number(this.form.timeoutSec) || 10,
      enabled: !!this.form.enabled,
      valueType: this.form.valueType,
      triggers: this.form.triggers
    };

    const obs = this.editingItem
      ? this.api.updateItem(this.editingItem.id, payload)
      : this.api.createItem(payload);

    obs.subscribe({
      next: (saved) => {
        this.isSaving = false;
        this.saved.emit(saved);
      },
      error: (err) => {
        this.isSaving = false;
        this.errorMsg = `Ошибка сохранения: ${err.message || err.statusText || 'неизвестная'}`;
        this.cdr.detectChanges();
      }
    });
  }

  private cleanParams(): Record<string, any> {
    // Убираем пустые строки/null и приводим числа
    const out: Record<string, any> = {};
    const def = this.selectedDef;
    for (const f of def?.fields || []) {
      let v = this.form.params[f.name];
      if (v === '' || v === undefined || v === null) continue;
      if (f.type === 'number') v = Number(v);
      out[f.name] = v;
    }
    return out;
  }

  close(): void {
    if (this.isSaving) return;
    this.cancelled.emit();
  }

  onBackdropClick(e: MouseEvent): void {
    if (e.target === e.currentTarget) this.close();
  }
}