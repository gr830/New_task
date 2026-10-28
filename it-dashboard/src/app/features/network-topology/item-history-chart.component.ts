// src/app/features/network-topology/item-history-chart.component.ts
import { Component, Input, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { ItemHistory, NetworkItem } from '../../core/models';

@Component({
  selector: 'app-item-history-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="chart-modal-backdrop" (click)="close()">
      <div class="chart-modal" (click)="$event.stopPropagation()">
        <div class="head">
          <h3>📈 {{ item.name }}</h3>
          <button class="close-x" (click)="close()">✕</button>
        </div>
        <div class="sub">{{ item.key }} · последние {{ points.length }} точек</div>

        @if (loading) {
          <div class="loading">Загрузка истории...</div>
        } @else if (points.length === 0) {
          <div class="empty">Нет данных истории. Подождите несколько циклов опроса.</div>
        } @else {
          <div class="stats-row">
            <div class="stat"><span>Min</span><b>{{ min }}</b></div>
            <div class="stat"><span>Max</span><b>{{ max }}</b></div>
            <div class="stat"><span>Avg</span><b>{{ avg }}</b></div>
            <div class="stat"><span>Last</span><b>{{ last }}</b></div>
          </div>

          <svg viewBox="0 0 600 200" class="chart">
            <line x1="40" y1="20" x2="40" y2="180" stroke="#cbd5e1" />
            <line x1="40" y1="180" x2="580" y2="180" stroke="#cbd5e1" />
            <text x="35" y="25" font-size="10" fill="#94a3b8" text-anchor="end">{{ yMaxLabel }}</text>
            <text x="35" y="180" font-size="10" fill="#94a3b8" text-anchor="end">{{ yMinLabel }}</text>
            <polyline
              [attr.points]="polylinePoints"
              fill="none"
              stroke="#2563eb"
              stroke-width="2"
              stroke-linejoin="round" />
            @for (p of circlePoints; track $index) {
              <circle [attr.cx]="p.x" [attr.cy]="p.y" r="2.5" fill="#2563eb" />
            }
          </svg>

          <div class="legend">
            <span>{{ formatTime(points[0].timestamp) }}</span>
            <span>{{ formatTime(points[points.length - 1].timestamp) }}</span>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .chart-modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 2000; padding: 20px; }
    .chart-modal { background: white; border-radius: 12px; padding: 20px; width: 640px; max-width: 95vw; max-height: 90vh; overflow-y: auto; }
    .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .head h3 { margin: 0; font-size: 16px; color: #0f172a; }
    .close-x { background: none; border: none; font-size: 20px; cursor: pointer; color: #64748b; }
    .sub { font-size: 12px; color: #64748b; margin-bottom: 14px; font-family: monospace; }
    .loading, .empty { padding: 20px; text-align: center; color: #94a3b8; font-size: 13px; }
    .stats-row { display: flex; gap: 10px; margin-bottom: 12px; }
    .stat { background: #f8fafc; padding: 6px 10px; border-radius: 6px; flex: 1; text-align: center; }
    .stat span { display: block; font-size: 10px; color: #94a3b8; text-transform: uppercase; }
    .stat b { font-size: 14px; color: #1e293b; }
    .chart { width: 100%; height: 200px; background: #fafbfc; border-radius: 6px; }
    .legend { display: flex; justify-content: space-between; font-size: 11px; color: #94a3b8; margin-top: 4px; padding: 0 40px; }
  `]
})
export class ItemHistoryChartComponent implements OnInit {
  @Input() item!: NetworkItem;
  @Input() onClose?: () => void;

  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  points: ItemHistory[] = [];
  loading = true;

  min = 0;
  max = 0;
  avg = 0;
  last = 0;
  yMinLabel = '';
  yMaxLabel = '';
  polylinePoints = '';
  circlePoints: Array<{ x: number; y: number }> = [];

  ngOnInit(): void {
    this.api.getItemHistory(this.item.id, 200).subscribe({
      next: data => {
        this.points = data.reverse();   // старые → новые
        this.calcStats();
        this.calcChart();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.points = [];
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private calcStats(): void {
    const nums = this.points
      .map(p => Number(p.value))
      .filter(n => !isNaN(n) && isFinite(n));

    if (nums.length === 0) {
      this.min = this.max = this.avg = this.last = 0;
      this.yMinLabel = this.yMaxLabel = '—';
      return;
    }

    this.min = Math.min(...nums);
    this.max = Math.max(...nums);
    this.avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    this.last = nums[nums.length - 1];

    this.yMinLabel = this.min.toFixed(2);
    this.yMaxLabel = this.max.toFixed(2);
  }

  private calcChart(): void {
    if (this.points.length < 2) { this.polylinePoints = ''; return; }

    const W = 540;    // 580 - 40
    const H = 160;    // 180 - 20
    const x0 = 40;
    const y0 = 20;

    const nums = this.points.map(p => Number(p.value));
    const valid = nums.filter(n => !isNaN(n));
    if (valid.length === 0) return;

    const yMin = Math.min(...valid);
    const yMax = Math.max(...valid);
    const yRange = yMax - yMin || 1;

    const step = this.points.length > 1 ? W / (this.points.length - 1) : 0;

    const pts: Array<{ x: number; y: number }> = [];
    this.points.forEach((p, i) => {
      const v = Number(p.value);
      if (isNaN(v)) return;
      const x = x0 + i * step;
      const y = y0 + H - ((v - yMin) / yRange) * H;
      pts.push({ x, y });
    });

    this.circlePoints = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 20)) === 0);
    this.polylinePoints = pts.map(p => `${p.x},${p.y}`).join(' ');
  }

  formatTime(ts: number): string {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  close(): void {
    if (this.onClose) this.onClose();
  }
}