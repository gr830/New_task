// src/app/features/network-topology/item-list.component.ts
import { Component, Input, Output, EventEmitter, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { NetworkItem, NetworkDevice, ItemStatus } from '../../core/models';
import { getItemDef } from '../../core/item-definitions';

@Component({
  selector: 'app-item-list',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="item-list">
      <div class="list-head">
        <span class="list-title">📋 Проверки ({{ items.length }})</span>
        <button class="add-btn" (click)="onAdd()" title="Добавить проверку">+ Добавить</button>
      </div>

      @if (loading) {
        <div class="loading-mini">Загрузка...</div>
      } @else if (items.length === 0) {
        <div class="empty">Нет проверок. Нажмите «+ Добавить».</div>
      } @else {
        <div class="items">
          @for (it of items; track it.id) {
            <div class="item-row" [class.disabled]="!it.enabled">
              <span class="status-dot" [ngClass]="statusClass(it)" [title]="statusTitle(it)"></span>

              <div class="item-main">
                <div class="item-name">
                  {{ defIcon(it) }} {{ it.name }}
                  @if (!it.enabled) { <span class="badge-off">выкл</span> }
                </div>
                <div class="item-meta">
                  <code class="item-key">{{ it.key }}</code>
                  <span class="item-timing">{{ it.intervalSec }}с</span>
                  @if (it.lastDurationMs !== undefined) {
                    <span class="item-ms">{{ it.lastDurationMs }}ms</span>
                  }
                </div>
                @if (it.lastStatus === 'error' && it.lastError) {
                  <div class="item-error" [title]="it.lastError">⚠ {{ truncate(it.lastError, 60) }}</div>
                }
                @if (it.lastStatus === 'success' && it.lastValue !== null && it.lastValue !== undefined) {
                  <div class="item-value">= {{ formatValue(it.lastValue) }}</div>
                }
              </div>

              <div class="item-actions">
                <button class="icon-btn" (click)="onHistory(it)" title="История / график">📈</button>
                <button class="icon-btn" (click)="onEdit(it)" title="Редактировать">✏️</button>
                <button class="icon-btn del" (click)="onDelete(it)" title="Удалить">🗑️</button>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .item-list { border-top: 1px solid #e2e8f0; padding-top: 12px; margin-top: 12px; }
    .list-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .list-title { font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; }
    .add-btn {
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af;
      padding: 3px 8px; border-radius: 4px; font-size: 11px; cursor: pointer; font-weight: 600;
    }
    .add-btn:hover { background: #dbeafe; }
    .loading-mini, .empty { font-size: 12px; color: #94a3b8; padding: 8px 0; font-style: italic; }
    .items { display: flex; flex-direction: column; gap: 4px; }
    .item-row {
      display: flex; align-items: flex-start; gap: 8px; padding: 8px;
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12px;
    }
    .item-row.disabled { opacity: 0.5; }
    .status-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; margin-top: 3px; background: #94a3b8; }
    .status-dot.success { background: #10b981; }
    .status-dot.error   { background: #ef4444; }
    .status-dot.timeout { background: #f59e0b; }
    .item-main { flex: 1; min-width: 0; }
    .item-name { font-weight: 600; color: #0f172a; margin-bottom: 2px; }
    .badge-off { font-size: 9px; color: #94a3b8; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; margin-left: 4px; }
    .item-meta { display: flex; gap: 6px; font-size: 11px; color: #64748b; align-items: center; flex-wrap: wrap; }
    .item-key { background: #fff; padding: 1px 4px; border-radius: 3px; font-family: monospace; font-size: 10px; }
    .item-error { font-size: 10px; color: #b91c1c; margin-top: 2px; }
    .item-value { font-size: 11px; color: #10b981; margin-top: 2px; font-family: monospace; font-weight: 600; }
    .item-actions { display: flex; gap: 2px; }
    .icon-btn {
      background: none; border: none; cursor: pointer; padding: 2px 4px;
      font-size: 13px; border-radius: 3px;
    }
    .icon-btn:hover { background: #e2e8f0; }
    .icon-btn.del:hover { background: #fee2e2; }
  `]
})
export class ItemListComponent implements OnInit {
  @Input() host!: NetworkDevice;
  @Input() refreshTrigger = 0;    // для ручного обновления из родителя
  @Output() addClick = new EventEmitter<void>();
  @Output() editClick = new EventEmitter<NetworkItem>();
  @Output() historyClick = new EventEmitter<NetworkItem>();

  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  items: NetworkItem[] = [];
  loading = true;

  ngOnInit(): void { this.load(); }

  ngOnChanges(): void {
    if (this.host && this.refreshTrigger !== undefined) this.load();
  }

  load(): void {
    if (!this.host) return;
    this.loading = true;
    this.cdr.detectChanges();
    this.api.getItemsByHost(this.host.id).subscribe({
      next: data => {
        this.items = data.sort((a, b) => a.name.localeCompare(b.name));
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  defIcon(it: NetworkItem): string {
    return getItemDef(it.type)?.icon || '•';
  }

  statusClass(it: NetworkItem): string {
    if (!it.lastStatus) return '';
    return it.lastStatus;
  }

  statusTitle(it: NetworkItem): string {
    if (!it.lastStatus) return 'не опрашивалось';
    return `${it.lastStatus}${it.lastError ? ': ' + it.lastError : ''}`;
  }

  formatValue(v: any): string {
    if (v === null || v === undefined) return '—';
    if (typeof v === 'object') return JSON.stringify(v).slice(0, 40);
    return String(v);
  }

  truncate(s: string, n: number): string {
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  onAdd(): void { this.addClick.emit(); }
  onEdit(it: NetworkItem): void { this.editClick.emit(it); }
  onHistory(it: NetworkItem): void { this.historyClick.emit(it); }

  onDelete(it: NetworkItem): void {
    if (!confirm(`Удалить проверку "${it.name}" (${it.key})?`)) return;
    this.api.deleteItem(it.id).subscribe({
      next: () => this.load(),
      error: (e) => alert('Ошибка удаления: ' + e.message)
    });
  }
}