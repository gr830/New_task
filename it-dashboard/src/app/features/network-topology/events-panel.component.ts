// src/app/features/network-topology/events-panel.component.ts
import { Component, Input, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { NetworkEvent, SEVERITY_COLORS } from '../../core/models';

@Component({
  selector: 'app-events-panel',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="events-panel">
      <div class="panel-head">
        <span class="title">🚨 События ({{ events.length }})</span>
        <button class="refresh-btn" (click)="load()" title="Обновить">🔄</button>
      </div>

      @if (events.length === 0) {
        <div class="empty">Событий нет. Всё спокойно ✨</div>
      } @else {
        <div class="events">
          @for (e of events.slice(0, 5); track e.id) {
            <div class="event" [style.border-left-color]="severityColor(e.severity)">
              <div class="event-head">
                <span class="event-sev" [style.background]="severityColor(e.severity)">{{ e.severity }}</span>
                <span class="event-name">{{ e.triggerName }}</span>
                <span class="event-time">{{ formatTime(e.timestamp) }}</span>
              </div>
              <div class="event-value">value = {{ e.value }}</div>
            </div>
          }
        </div>
        @if (events.length > 5) {
          <div class="more">+ ещё {{ events.length - 5 }} событий…</div>
        }
      }
    </div>
  `,
  styles: [`
    .events-panel { border-top: 1px solid #e2e8f0; padding-top: 12px; margin-top: 12px; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .title { font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; }
    .refresh-btn { background: none; border: none; font-size: 13px; cursor: pointer; padding: 2px 6px; border-radius: 4px; }
    .refresh-btn:hover { background: #e2e8f0; }
    .empty { font-size: 12px; color: #10b981; padding: 6px 0; }
    .events { display: flex; flex-direction: column; gap: 4px; }
    .event {
      background: #f8fafc; padding: 6px 8px; border-radius: 4px;
      border-left: 3px solid #94a3b8; font-size: 11px;
    }
    .event-head { display: flex; align-items: center; gap: 6px; margin-bottom: 2px; flex-wrap: wrap; }
    .event-sev {
      color: white; padding: 1px 5px; border-radius: 3px;
      font-size: 9px; font-weight: bold; text-transform: uppercase;
    }
    .event-name { font-weight: 600; color: #1e293b; flex: 1; }
    .event-time { color: #94a3b8; font-size: 10px; }
    .event-value { font-family: monospace; color: #64748b; font-size: 10px; }
    .more { font-size: 11px; color: #94a3b8; text-align: center; padding: 4px 0; font-style: italic; }
  `]
})
export class EventsPanelComponent implements OnInit {
  @Input() hostId!: string;

  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  events: NetworkEvent[] = [];

  ngOnInit(): void { this.load(); }

  ngOnChanges(): void {
    if (this.hostId) this.load();
  }

  load(): void {
    if (!this.hostId) return;
    this.api.getEventsByHost(this.hostId, 20).subscribe({
      next: data => {
        this.events = data;
        this.cdr.detectChanges();
      },
      error: () => { this.events = []; }
    });
  }

  severityColor(s: string): string {
    return SEVERITY_COLORS[s as keyof typeof SEVERITY_COLORS] || '#94a3b8';
  }

  formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
}