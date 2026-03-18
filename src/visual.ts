/* eslint-disable powerbi-visuals/no-inner-outer-html */
"use strict";

import "./../style/visual.less";
import powerbi from "powerbi-visuals-api";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import { VisualFormattingSettingsModel } from "./settings";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions    = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual                = powerbi.extensibility.visual.IVisual;
import DataView               = powerbi.DataView;
import IViewport              = powerbi.IViewport;
import PrimitiveValue         = powerbi.PrimitiveValue;

// ─── Data model ───────────────────────────────────────────────────────────────
interface GanttNode {
    id: string;
    label: string;
    level: number;
    parentId: string | null;
    children: GanttNode[];
    isLeaf: boolean;
    expanded: boolean;
    uiTop?: number;
    // task data (leaves; parents aggregate)
    uniqueId?: string;
    plannedStart?: Date;
    plannedEnd?: Date;
    actualStart?: Date;
    actualEnd?: Date;
    completion?: number;
    status?: string;
    predecessors?: string;
}

// ─── Visual ───────────────────────────────────────────────────────────────────
export class Visual implements IVisual {
    private readonly HOST: HTMLElement;
    private formattingSettings: VisualFormattingSettingsModel = new VisualFormattingSettingsModel();
    private readonly fmtSvc: FormattingSettingsService = new FormattingSettingsService();

    // persistent UI state
    private expandedNodes  = new Set<string>();
    private dayWidth       = 40;
    private expandLevel    = 3;  // how many levels open by default
    private minDate        = new Date();
    private maxDate        = new Date();
    private currentData: GanttNode[] = [];
    private scrollSyncDone = false;

    constructor(options: VisualConstructorOptions) {
        this.HOST = options.element;
        this.HOST.style.overflow  = "hidden";
        this.HOST.style.position  = "relative";
        this.HOST.style.fontFamily = "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
        this.buildShell();
    }

    // ─── Shell HTML (built once) ───────────────────────────────────────────────
    private buildShell(): void {
        this.HOST.innerHTML = `
<div class="g-wrap">
  <!-- toolbar -->
  <div class="g-toolbar">
    <div class="g-tb-left">
      <div class="g-group">
        <button class="g-btn" id="gZoomOut">Zoom&nbsp;−</button>
        <span class="g-zoom-lbl" id="gZoomLbl">100%</span>
        <button class="g-btn" id="gZoomIn">Zoom&nbsp;+</button>
      </div>
      <div class="g-group">
        <button class="g-btn g-btn-blue" id="gExpand">Expandir</button>
        <button class="g-btn" id="gCollapse">Recolher</button>
      </div>
      <button class="g-btn g-btn-today" id="gToday">&#9679;&nbsp;Hoje</button>
    </div>
    <div class="g-tb-right">
      <span class="g-legend-item"><span class="g-lb g-lb-real"></span>Real</span>
      <span class="g-legend-item"><span class="g-lb g-lb-plan"></span>Planejado</span>
      <span class="g-date-range" id="gDateRange">—</span>
    </div>
  </div>

  <!-- main area -->
  <div class="g-main">
    <!-- sidebar -->
    <div class="g-sidebar" id="gSidebar">
      <div class="g-sh">
        <div id="gRulerSpacer" style="flex-shrink:0;min-width:4px;width:4px"></div>
        <div class="g-col-wbs">Atividade</div>
        <div class="g-col-dates">Cronograma</div>
        <div class="g-col-status">Status</div>
        <div class="g-col-pct">%</div>
      </div>
      <div id="gSidebarRows"></div>
    </div>

    <!-- timeline -->
    <div class="g-timeline" id="gTimeline">
      <div class="g-th" id="gTimelineHeader"></div>
      <div class="g-tb" id="gTimelineBody">
        <div class="g-grid"  id="gGrid"></div>
        <div class="g-today" id="gToday2"><span class="g-today-lbl">HOJE</span></div>
        <svg class="g-svg" id="gSvg">
          <defs>
            <marker id="gArrow" viewBox="0 0 10 10" refX="9" refY="5"
                    markerWidth="5" markerHeight="5" orient="auto">
              <path d="M0,0 L10,5 L0,10z" fill="#94a3b8"/>
            </marker>
          </defs>
        </svg>
        <div class="g-bars" id="gBarsDiv"></div>
      </div>
    </div>
  </div>

  <!-- empty state -->
  <div class="g-empty" id="gEmpty">
    <div>
      <div class="g-empty-icon">&#128197;</div>
      <div>Arraste campos para os buckets do visual</div>
      <small>Hierarquia &rarr; Datas &rarr; Status</small>
    </div>
  </div>
</div>`;
        this.wireEvents();
    }

    private wireEvents(): void {
        const q = (id: string) => this.HOST.querySelector("#" + id) as HTMLElement;
        q("gZoomIn") .addEventListener("click", () => this.zoom(1.25));
        q("gZoomOut").addEventListener("click", () => this.zoom(0.8));
        q("gExpand") .addEventListener("click", () => this.stepExpand());
        q("gCollapse").addEventListener("click", () => this.stepCollapse());
        q("gToday")  .addEventListener("click", () => this.scrollToToday());
    }

    // ─── IVisual.update ────────────────────────────────────────────────────────
    public update(options: VisualUpdateOptions): void {
        const vp: IViewport = options.viewport;
        const wrap = this.HOST.querySelector(".g-wrap") as HTMLElement;
        if (wrap) { wrap.style.width = vp.width + "px"; wrap.style.height = vp.height + "px"; }

        this.formattingSettings = this.fmtSvc.populateFormattingSettingsModel(
            VisualFormattingSettingsModel, options.dataViews[0]
        );

        const dv: DataView | undefined = options.dataViews?.[0];
        if (!dv?.table?.columns?.length) { this.showEmpty(true); return; }
        this.showEmpty(false);

        this.currentData = this.parseTable(dv);
        this.applyBackground();
        this.applyToolbarVisibility();
        this.applyColumnStyles();
        this.render();
        // scroll to today on first paint
        setTimeout(() => this.scrollToToday(), 150);
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.fmtSvc.buildFormattingModel(this.formattingSettings);
    }

    // ─── Helpers ───────────────────────────────────────────────────────────────
    private showEmpty(show: boolean): void {
        const main  = this.HOST.querySelector(".g-main")    as HTMLElement;
        const tb    = this.HOST.querySelector(".g-toolbar") as HTMLElement;
        const empty = this.HOST.querySelector("#gEmpty")    as HTMLElement;
        if (main)  main.style.display  = show ? "none" : "flex";
        if (tb)    tb.style.display    = show ? "none" : "flex";
        if (empty) empty.style.display = show ? "flex" : "none";
    }

    private applyBackground(): void {
        const bg   = this.formattingSettings.general.background.value?.value ?? "#f8fafc";
        const wrap = this.HOST.querySelector(".g-wrap") as HTMLElement;
        if (wrap) wrap.style.background = bg;
    }

    private applyToolbarVisibility(): void {
        const tb = this.HOST.querySelector(".g-toolbar") as HTMLElement;
        if (!tb) return;
        tb.style.display = this.formattingSettings.general.showToolbar.value !== false ? "flex" : "none";
    }

    private applyColumnStyles(): void {
        const c = this.formattingSettings.columns;
        const showDates  = c.showDates.value  !== false;
        const showStatus = c.showStatus.value !== false;
        const showPct    = c.showPct.value    !== false;
        const datesW  = Math.max(70,  Math.min(220, c.datesWidth.value  ?? 110));
        const statusW = Math.max(40,  Math.min(140, c.statusWidth.value ?? 68));
        const pctW    = Math.max(20,  Math.min(80,  c.pctWidth.value    ?? 32));
        const lblFs   = Math.max(7,   Math.min(16,  c.labelFontSize.value ?? 10));
        const dateFs  = Math.max(6,   Math.min(13,  c.dateFontSize.value  ?? 8));

        let styleEl = this.HOST.querySelector("#g-col-style") as HTMLStyleElement;
        if (!styleEl) {
            styleEl = document.createElement("style");
            styleEl.id = "g-col-style";
            this.HOST.appendChild(styleEl);
        }
        styleEl.textContent = [
            `.g-col-dates  { width:${datesW}px !important; min-width:${datesW}px !important; display:${showDates  ? 'flex' : 'none'} !important; }`,
            `.g-col-status { width:${statusW}px !important; min-width:${statusW}px !important; display:${showStatus ? 'flex' : 'none'} !important; }`,
            `.g-col-pct    { width:${pctW}px !important; min-width:${pctW}px !important; display:${showPct    ? 'flex' : 'none'} !important; }`,
            `.g-rlabel     { font-size:${lblFs}px !important; }`,
            `.g-drow2 span:last-child { font-size:${dateFs}px !important; }`,
        ].join("\n");
    }

    private parseDate(v: PrimitiveValue): Date | undefined {
        if (v == null) return undefined;
        if (v instanceof Date) return isNaN(v.getTime()) ? undefined : v;
        const d = new Date(v as string | number);
        return isNaN(d.getTime()) ? undefined : d;
    }

    private fmt(d: Date | undefined): string {
        if (!d) return "--/--/----";
        return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    }

    private fmtShort(d: Date | undefined): string {
        if (!d) return "--/--/--";
        return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
    }

    private esc(s: string): string {
        return s.replace(/&/g, "&amp;").replace(/</g, "&lt;")
                .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    private getX(d: Date): number {
        return Math.round((d.getTime() - this.minDate.getTime()) / 86400000 * this.dayWidth);
    }

    // ─── Parse DataView.table ──────────────────────────────────────────────────
    private parseTable(dv: DataView): GanttNode[] {
        const { columns, rows } = dv.table!;

        const catIdx: number[] = [];
        let uidIdx = -1, psIdx = -1, peIdx = -1, asIdx = -1, aeIdx = -1;
        let compIdx = -1, statusIdx = -1, predsIdx = -1;

        columns.forEach((col, i) => {
            const r = col.roles as Record<string, boolean>;
            if (r["category"])     catIdx.push(i);
            if (r["uniqueId"])     uidIdx    = i;
            if (r["plannedStart"]) psIdx     = i;
            if (r["plannedEnd"])   peIdx     = i;
            if (r["actualStart"])  asIdx     = i;
            if (r["actualEnd"])    aeIdx     = i;
            if (r["completion"])   compIdx   = i;
            if (r["status"])       statusIdx = i;
            if (r["predecessors"]) predsIdx  = i;
        });

        if (catIdx.length === 0) return [];

        const nodeMap = new Map<string, GanttNode>();
        const roots: GanttNode[] = [];

        rows.forEach(row => {
            const parts = catIdx
                .map(ci => String(row[ci] ?? "").trim())
                .filter(Boolean);
            if (parts.length === 0) return;

            for (let d = 0; d < parts.length; d++) {
                const key       = parts.slice(0, d + 1).join("\u2060|||");
                const parentKey = d > 0 ? parts.slice(0, d).join("\u2060|||") : null;
                const isLeaf    = d === parts.length - 1;

                if (!nodeMap.has(key)) {
                    const expanded = this.expandedNodes.size === 0
                        ? d < this.expandLevel
                        : this.expandedNodes.has(key);
                    const node: GanttNode = {
                        id: key, label: parts[d], level: d,
                        parentId: parentKey, children: [], isLeaf, expanded,
                        uniqueId: isLeaf && uidIdx >= 0
                            ? String(row[uidIdx] ?? key) : key
                    };
                    nodeMap.set(key, node);
                    if (expanded) this.expandedNodes.add(key);
                    if (parentKey)
                        nodeMap.get(parentKey)?.children.push(node);
                    else
                        roots.push(node);
                } else {
                    // keep isLeaf in sync: if this row goes deeper, node is not a leaf
                    if (!isLeaf) nodeMap.get(key)!.isLeaf = false;
                    else         nodeMap.get(key)!.isLeaf = true;
                }

                // assign leaf data
                if (isLeaf) {
                    const n = nodeMap.get(key)!;
                    n.plannedStart = psIdx     >= 0 ? this.parseDate(row[psIdx])    : undefined;
                    n.plannedEnd   = peIdx     >= 0 ? this.parseDate(row[peIdx])    : undefined;
                    n.actualStart  = asIdx     >= 0 ? this.parseDate(row[asIdx])    : undefined;
                    n.actualEnd    = aeIdx     >= 0 ? this.parseDate(row[aeIdx])    : undefined;
                    n.completion   = compIdx   >= 0 ? (Number(row[compIdx]) || 0)   : undefined;
                    n.status       = statusIdx >= 0 ? String(row[statusIdx] ?? "")  : undefined;
                    n.predecessors = predsIdx  >= 0 ? String(row[predsIdx]  ?? "")  : undefined;
                }
            }
        });

        // aggregate parent dates & completion
        const agg = (n: GanttNode): void => {
            n.children.forEach(agg);          // always recurse depth-first
            if (n.children.length === 0) return; // leaves: nothing to aggregate
            const starts  = n.children.map(c => c.actualStart  ?? c.plannedStart ).filter(Boolean) as Date[];
            const ends    = n.children.map(c => c.actualEnd    ?? c.plannedEnd   ).filter(Boolean) as Date[];
            const pStarts = n.children.map(c => c.plannedStart).filter(Boolean) as Date[];
            const pEnds   = n.children.map(c => c.plannedEnd  ).filter(Boolean) as Date[];
            const comps   = n.children.map(c => c.completion  ).filter(v => v !== undefined) as number[];
            n.actualStart  = starts .length ? new Date(Math.min(...starts .map(d => d.getTime()))) : undefined;
            n.actualEnd    = ends   .length ? new Date(Math.max(...ends   .map(d => d.getTime()))) : undefined;
            n.plannedStart = pStarts.length ? new Date(Math.min(...pStarts.map(d => d.getTime()))) : undefined;
            n.plannedEnd   = pEnds  .length ? new Date(Math.max(...pEnds  .map(d => d.getTime()))) : undefined;
            n.completion   = comps  .length ? Math.round(comps.reduce((a,b)=>a+b,0)/comps.length) : undefined;
        };
        roots.forEach(agg);
        return roots;
    }

    // ─── Main render ───────────────────────────────────────────────────────────
    private render(): void {
        const visible = this.collectVisible(this.currentData);
        this.calcRange(visible);
        this.renderSidebar(visible);
        this.renderTimeline(visible);
        this.setupScrollSync();
        this.updateZoomLabel();
    }

    private collectVisible(roots: GanttNode[]): GanttNode[] {
        const out: GanttNode[] = [];
        const walk = (nodes: GanttNode[]) => nodes.forEach(n => {
            out.push(n);
            if (n.expanded && n.children.length) walk(n.children);
        });
        walk(roots);
        return out;
    }

    private calcRange(visible: GanttNode[]): void {
        const ts: number[] = [Date.now()];
        visible.forEach(n => {
            if (n.plannedStart) ts.push(n.plannedStart.getTime());
            if (n.plannedEnd)   ts.push(n.plannedEnd.getTime());
            if (n.actualStart)  ts.push(n.actualStart.getTime());
            if (n.actualEnd)    ts.push(n.actualEnd.getTime());
        });
        this.minDate = new Date(Math.min(...ts) - 10 * 86400000);
        this.maxDate = new Date(Math.max(...ts) + 45 * 86400000);
        const el = this.HOST.querySelector("#gDateRange") as HTMLElement;
        if (el) el.textContent = `${this.fmt(this.minDate)} — ${this.fmt(this.maxDate)}`;
    }

    // ─── Sidebar ───────────────────────────────────────────────────────────────
    private renderSidebar(visible: GanttNode[]): void {
        const container = this.HOST.querySelector("#gSidebarRows") as HTMLElement;
        if (!container) return;
        container.innerHTML = "";
        const s = this.formattingSettings;
        const ROW_H   = 38;
        const STRIP_W = 4;

        // Keep ruler spacer in sticky header aligned with data rows
        const maxDepth = visible.length > 0 ? Math.max(...visible.map(n => n.level)) : 0;
        const rulerSpacer = this.HOST.querySelector("#gRulerSpacer") as HTMLElement;
        const rulerTotalW = (maxDepth + 1) * STRIP_W;
        if (rulerSpacer) rulerSpacer.style.width = rulerTotalW + "px";

        // Update sidebar width dynamically based on visible columns
        const c = s.columns;
        const showDates  = c.showDates.value  !== false;
        const showStatus = c.showStatus.value !== false;
        const showPct    = c.showPct.value    !== false;
        const wbsW    = Math.max(80, Math.min(350, c.wbsWidth.value   ?? 140));
        const datesW  = Math.max(70, Math.min(220, c.datesWidth.value  ?? 110));
        const statusW = Math.max(40, Math.min(140, c.statusWidth.value ?? 68));
        const pctW    = Math.max(20, Math.min(80,  c.pctWidth.value    ?? 32));
        const totalSidebarW = wbsW
            + (showDates  ? datesW  : 0)
            + (showStatus ? statusW : 0)
            + (showPct    ? pctW    : 0)
            + rulerTotalW;
        const sidebarEl = this.HOST.querySelector("#gSidebar") as HTMLElement;
        if (sidebarEl) {
            sidebarEl.style.width    = totalSidebarW + "px";
            sidebarEl.style.minWidth = totalSidebarW + "px";
        }

        visible.forEach(node => {
            const lvl = this.getLevelStyle(node.level, s);
            const sc  = this.statusColors(node.status);
            const hasChild   = node.children.length > 0;
            const toggleChar = hasChild ? (node.expanded ? "▼" : "▶") : "";

            const row = document.createElement("div");
            row.className = "g-row";
            row.style.height     = ROW_H + "px";
            row.style.background = lvl.bg;
            row.style.color      = lvl.text;
            if (node.level === 0) row.style.fontWeight = "800";
            else if (node.level === 1) row.style.fontWeight = "700";

            // ── Ruler: stacked strips (one per ancestor level) ─────────────
            let rulerHtml = `<div class="g-ruler" style="width:${(node.level + 1) * STRIP_W}px">`;
            for (let l = 0; l <= node.level; l++) {
                rulerHtml += `<div class="g-ruler-strip" style="left:${l * STRIP_W}px;background:${this.getLevelStripColor(l, s)}"></div>`;
            }
            rulerHtml += `</div>`;

            row.innerHTML = rulerHtml + `<div class="g-col-wbs" style="padding-left:${lvl.pl}px">
  <span class="g-toggle" data-nid="${this.esc(node.id)}">${toggleChar}</span>
  <span class="g-rlabel" title="${this.esc(node.label)}">${this.esc(node.label)}</span>
</div>
<div class="g-col-dates">
  <div class="g-drow2"><span class="g-dpfx g-dpfx-plan">PL</span><span>${this.fmtShort(node.plannedStart)}→${this.fmtShort(node.plannedEnd)}</span></div>
  <div class="g-drow2"><span class="g-dpfx g-dpfx-real">RL</span><span>${this.fmtShort(node.actualStart)}→${this.fmtShort(node.actualEnd)}</span></div>
</div>
<div class="g-col-status">
  ${node.status
    ? `<span class="g-badge" style="background:${sc.bg};color:${sc.text}">${this.esc(node.status)}</span>`
    : ""}
</div>
<div class="g-col-pct">${node.completion !== undefined ? node.completion + "%" : ""}</div>`;

            // click row → scroll timeline to start date
            const scrollDate = node.actualStart ?? node.plannedStart;
            row.addEventListener("click", () => {
                if (scrollDate) this.scrollToDate(scrollDate);
            });

            // toggle expand/collapse
            if (hasChild) {
                const btn = row.querySelector(".g-toggle") as HTMLElement;
                btn.style.cursor = "pointer";
                btn.addEventListener("click", e => {
                    e.stopPropagation();
                    this.toggleNode(node.id);
                });
            }

            container.appendChild(row);
        });
    }

    // ─── Timeline ──────────────────────────────────────────────────────────────
    private renderTimeline(visible: GanttNode[]): void {
        const hdr   = this.HOST.querySelector("#gTimelineHeader") as HTMLElement;
        const body  = this.HOST.querySelector("#gTimelineBody")   as HTMLElement;
        const grid  = this.HOST.querySelector("#gGrid")           as HTMLElement;
        const barsDiv = this.HOST.querySelector("#gBarsDiv")      as HTMLElement;
        const todayEl = this.HOST.querySelector("#gToday2")       as HTMLElement;
        const svgEl   = this.HOST.querySelector("#gSvg")          as SVGSVGElement;
        if (!hdr || !body || !grid || !barsDiv) return;

        barsDiv.innerHTML = "";
        grid.innerHTML    = "";
        const defs = svgEl.querySelector("defs");
        svgEl.innerHTML   = "";
        if (defs) svgEl.appendChild(defs);

        const ROW_H    = 38;
        const totalDays = Math.ceil((this.maxDate.getTime() - this.minDate.getTime()) / 86400000);
        const totalW    = totalDays * this.dayWidth;
        const totalH    = visible.length * ROW_H;
        const s         = this.formattingSettings;
        const lineColor    = s.grid.lineColor.value?.value    ?? "#f1f5f9";
        const showWeekends = s.grid.showWeekends.value !== false;
        const barH         = Math.max(6, Math.min(40, s.bars.barHeight.value ?? 20));
        const actualColor  = s.bars.actualColor.value?.value  ?? "#3b82f6";
        const plannedColor = s.bars.plannedColor.value?.value ?? "#fbbf24";
        const useStatusClr = s.bars.useStatusColor.value === true;
        const showToday    = s.todayLine.show.value  !== false;
        const todayColor   = s.todayLine.color.value?.value   ?? "#ef4444";

        hdr.style.width  = totalW + "px";
        body.style.width = totalW + "px";
        body.style.height= totalH + "px";

        // ── Timeline header: two bands (month / day) ──────────────────────────
        hdr.innerHTML = "";
        const compactMode = this.dayWidth < 16;

        // Month band — one absolute block per month spanning all its days
        const monthsRow = document.createElement("div");
        monthsRow.className = "g-th-months";
        monthsRow.style.width = totalW + "px";

        // Day row — one cell per day (hidden in compact mode)
        const daysRow = document.createElement("div");
        daysRow.className = "g-th-days";
        daysRow.style.width = totalW + "px";

        let cur = new Date(this.minDate);
        let monthStartX = 0;
        let monthStartIdx = 0;
        let lastMonth = -1;

        const flushMonthBlock = (endIdx: number, refDate: Date) => {
            const blockW = (endIdx - monthStartX) * this.dayWidth;
            if (blockW <= 0) return;
            const block = document.createElement("div");
            block.className = "g-month-block";
            block.style.left  = (monthStartX * this.dayWidth) + "px";
            block.style.width = blockW + "px";
            const label = document.createElement("span");
            const mo = refDate.toLocaleDateString("pt-BR", { month: compactMode ? "short" : "long" })
                               .replace(".", "").toUpperCase();
            label.textContent = `${mo} ${refDate.getFullYear()}`;
            block.appendChild(label);
            monthsRow.appendChild(block);
        };

        for (let i = 0; i < totalDays; i++) {
            const isWeekend = cur.getDay() === 0 || cur.getDay() === 6;
            const mo = cur.getMonth();

            // flush previous month block when month changes
            if (mo !== lastMonth && i > 0) {
                // record end of previous month
                const prevDate = new Date(cur);
                prevDate.setDate(prevDate.getDate() - 1);
                flushMonthBlock(i, new Date(prevDate.getFullYear(), prevDate.getMonth(), 1));
                monthStartX = i;
            }
            if (mo !== lastMonth) lastMonth = mo;

            // day cell (bottom half)
            if (!compactMode) {
                const cell = document.createElement("div");
                cell.className = "g-day-cell";
                cell.style.width = this.dayWidth + "px";
                if (isWeekend && showWeekends) cell.style.background = "#f1f5f9";

                const dl = document.createElement("span");
                dl.className   = "g-day-num";
                dl.style.color = isWeekend ? "#94a3b8" : "#475569";
                dl.textContent = String(cur.getDate());
                cell.appendChild(dl);
                daysRow.appendChild(cell);
            }

            // vertical grid line
            if (!compactMode || (cur.getDate() === 1 || i === 0)) {
                const vl = document.createElement("div");
                vl.className = "g-vline";
                vl.style.left        = (i * this.dayWidth) + "px";
                vl.style.borderColor = compactMode ? "#cbd5e1" : lineColor;
                if (!compactMode && isWeekend && showWeekends) vl.style.background = "rgba(241,245,249,0.5)";
                vl.style.width = this.dayWidth + "px";
                grid.appendChild(vl);
            }

            cur.setDate(cur.getDate() + 1);
        }
        // flush last month block
        const lastRef = new Date(cur);
        lastRef.setDate(lastRef.getDate() - 1);
        flushMonthBlock(totalDays, new Date(lastRef.getFullYear(), lastRef.getMonth(), 1));

        hdr.appendChild(monthsRow);
        if (!compactMode) hdr.appendChild(daysRow);
        void monthStartIdx; // suppress unused-var warning

        // today line
        if (todayEl) {
            todayEl.style.display     = showToday ? "block" : "none";
            todayEl.style.left        = this.getX(new Date()) + "px";
            todayEl.style.borderColor = todayColor;
            const lbl = todayEl.querySelector(".g-today-lbl") as HTMLElement;
            if (lbl) lbl.style.background = todayColor;
        }

        // uid → render-position map for dependency arrows
        const posMap = new Map<string, { node: GanttNode; top: number }>();

        // bars + horizontal grid lines
        visible.forEach((node, idx) => {
            const top = idx * ROW_H;
            node.uiTop = top;

            // horizontal line
            const hl = document.createElement("div");
            hl.className = "g-hline";
            hl.style.top = top + "px";
            hl.style.borderColor = lineColor;
            grid.appendChild(hl);

            // store for dependency arrows
            if (node.uniqueId)
                posMap.set(node.uniqueId, { node, top });

            if (!node.isLeaf) {
                // ── SUMMARY BAR — Primavera P6 style (triangular endcaps) ──────────
                const drawStart = node.actualStart ?? node.plannedStart;
                const drawEnd   = node.actualEnd   ?? node.plannedEnd;
                if (drawStart && drawEnd) {
                    const sx  = this.getX(drawStart);
                    const sw  = Math.max(this.getX(drawEnd) - sx, 14);
                    const SH  = 6;                          // cap bar height (px)
                    const TH  = 8;                          // triangle extra height (px)
                    const TW  = Math.min(7, sw / 2);        // triangle width (px)
                    const barY = top + Math.round((ROW_H - SH - TH) / 2);
                    const bc  = this.levelBarColor(node.level, actualColor);

                    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
                    g.setAttribute("fill", bc);

                    // cap rectangle
                    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                    rect.setAttribute("x",      String(sx));
                    rect.setAttribute("y",      String(barY));
                    rect.setAttribute("width",  String(sw));
                    rect.setAttribute("height", String(SH));
                    rect.setAttribute("rx",     "1");
                    g.appendChild(rect);

                    // left endcap — triangle pointing down-left
                    const lTri = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
                    lTri.setAttribute("points",
                        `${sx},${barY} ${sx + TW},${barY} ${sx},${barY + SH + TH}`);
                    g.appendChild(lTri);

                    // right endcap — triangle pointing down-right
                    const rTri = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
                    rTri.setAttribute("points",
                        `${sx + sw},${barY} ${sx + sw - TW},${barY} ${sx + sw},${barY + SH + TH}`);
                    g.appendChild(rTri);

                    svgEl.appendChild(g);
                }
            } else {
                // ── LEAF: planned baseline bar (thin, behind) ─────────────────────
                if (node.plannedStart && node.plannedEnd) {
                    const pX = this.getX(node.plannedStart);
                    const pW = Math.max(this.getX(node.plannedEnd) - pX, 4);
                    const pb = document.createElement("div");
                    pb.className = "g-bar-plan";
                    pb.style.left       = pX + "px";
                    pb.style.top        = (top + ROW_H - 12) + "px";
                    pb.style.width      = pW + "px";
                    pb.style.background = plannedColor;
                    barsDiv.appendChild(pb);
                }

                // ── LEAF: actual bar ──────────────────────────────────────────────
                if (node.actualStart && node.actualEnd) {
                    const aX = this.getX(node.actualStart);
                    const aW = Math.max(this.getX(node.actualEnd) - aX, 4);
                    const bc = useStatusClr
                        ? this.statusColors(node.status).bar
                        : actualColor;   // fix: respects user's chosen actualColor

                    const bar = document.createElement("div");
                    bar.className = "g-bar-act";
                    bar.style.left       = aX + "px";
                    bar.style.top        = (top + Math.round((ROW_H - barH) / 2) - 1) + "px";
                    bar.style.width      = aW + "px";
                    bar.style.height     = barH + "px";
                    bar.style.background = bc;
                    if (aW > 50) bar.textContent = node.label;
                    barsDiv.appendChild(bar);

                    // completion overlay
                    if (node.completion && node.completion > 0) {
                        const fill = document.createElement("div");
                        fill.className = "g-bar-fill";
                        fill.style.width  = Math.round(aW * node.completion / 100) + "px";
                        fill.style.height = barH + "px";
                        bar.appendChild(fill);
                    }
                }
            }
        });

        // dependency arrows (drawn after bars so positions are known)
        visible.forEach(target => {
            if (!target.predecessors?.trim()) return;
            const predIds = target.predecessors.split(",").map(x => x.trim()).filter(Boolean);
            predIds.forEach(predId => {
                const srcEntry = posMap.get(predId);
                const tgtEntry = posMap.get(target.uniqueId ?? "");
                if (!srcEntry || !tgtEntry) return;

                const srcEndDate   = srcEntry.node.actualEnd   ?? srcEntry.node.plannedEnd;
                const tgtStartDate = tgtEntry.node.actualStart ?? tgtEntry.node.plannedStart;
                if (!srcEndDate || !tgtStartDate) return;

                const sX = this.getX(srcEndDate) + this.dayWidth;
                const sY = srcEntry.top + 19;
                const tX = this.getX(tgtStartDate);
                const tY = tgtEntry.top + 19;

                const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
                let d: string;
                if (tX > sX + 4) {
                    d = `M${sX} ${sY} L${sX+10} ${sY} L${sX+10} ${tY} L${tX} ${tY}`;
                } else {
                    const bend = tY + ROW_H / 3;
                    d = `M${sX} ${sY} L${sX+10} ${sY} L${sX+10} ${bend} L${tX-10} ${bend} L${tX-10} ${tY} L${tX} ${tY}`;
                }
                path.setAttribute("d", d);
                path.setAttribute("stroke", "#94a3b8");
                path.setAttribute("stroke-width", "1.5");
                path.setAttribute("fill", "none");
                path.setAttribute("marker-end", "url(#gArrow)");
                svgEl.appendChild(path);
            });
        });
    }

    // ─── Expand / Collapse / Zoom / Scroll ────────────────────────────────────
    private toggleNode(id: string): void {
        const found = this.findNode(this.currentData, id);
        if (!found) return;
        found.expanded = !found.expanded;
        if (found.expanded) this.expandedNodes.add(id);
        else                this.expandedNodes.delete(id);
        this.render();
    }

    private findNode(nodes: GanttNode[], id: string): GanttNode | null {
        for (const n of nodes) {
            if (n.id === id) return n;
            const f = this.findNode(n.children, id);
            if (f) return f;
        }
        return null;
    }

    private stepExpand(): void {
        if (this.expandLevel < 6) this.expandLevel++;
        this.applyLevel(this.currentData, 0);
        this.render();
    }

    private stepCollapse(): void {
        if (this.expandLevel > 0) this.expandLevel--;
        this.applyLevel(this.currentData, 0);
        this.render();
    }

    private applyLevel(nodes: GanttNode[], depth: number): void {
        nodes.forEach(n => {
            n.expanded = depth < this.expandLevel;
            if (n.expanded) this.expandedNodes.add(n.id);
            else            this.expandedNodes.delete(n.id);
            this.applyLevel(n.children, depth + 1);
        });
    }

    private zoom(factor: number): void {
        this.dayWidth = Math.max(8, Math.min(120, this.dayWidth * factor));
        this.render();
    }

    private updateZoomLabel(): void {
        const el = this.HOST.querySelector("#gZoomLbl") as HTMLElement;
        if (el) el.textContent = Math.round(this.dayWidth / 0.4) + "%";
    }

    private scrollToDate(d: Date): void {
        const tl = this.HOST.querySelector("#gTimeline") as HTMLElement;
        if (!tl) return;
        const x = this.getX(d) - tl.clientWidth / 3;
        tl.scrollTo({ left: Math.max(0, x), behavior: "smooth" });
    }

    private scrollToToday(): void {
        this.scrollToDate(new Date());
    }

    private setupScrollSync(): void {
        if (this.scrollSyncDone) return;
        this.scrollSyncDone = true;
        const sb = this.HOST.querySelector("#gSidebar")  as HTMLElement;
        const tl = this.HOST.querySelector("#gTimeline") as HTMLElement;
        if (!sb || !tl) return;
        let busy = false;
        tl.addEventListener("scroll", () => { if (!busy) { busy=true; sb.scrollTop=tl.scrollTop; busy=false; } });
        sb.addEventListener("scroll", () => { if (!busy) { busy=true; tl.scrollTop=sb.scrollTop; busy=false; } });
    }

    // ─── Styling helpers ───────────────────────────────────────────────────────
    private statusColors(status: string | undefined): { bg: string; text: string; bar: string } {
        const s = (status ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (s === "ok")                               return { bg: "#dcfce7", text: "#166534", bar: "#22c55e" };
        if (s === "critico" || s === "critical")      return { bg: "#fee2e2", text: "#991b1b", bar: "#ef4444" };
        if (s === "atraso" || s === "delay")          return { bg: "#fef9c3", text: "#854d0e", bar: "#f59e0b" };
        if (s === "aguardando" || s === "pendente")   return { bg: "#f1f5f9", text: "#475569", bar: "#94a3b8" };
        return                                               { bg: "#dbeafe", text: "#1e40af", bar: "#3b82f6" };
    }

    private getLevelStyle(lvl: number, s: VisualFormattingSettingsModel) {
        const sb = s.sidebar;
        if (lvl === 0) return {
            bg: sb.level1Bg.value?.value   ?? "#f8fafc",
            text: sb.level1Text.value?.value ?? "#1e3a8a",
            border: sb.level1Border.value?.value ?? "#3b82f6",
            pl: 6
        };
        if (lvl === 1) return {
            bg: sb.level2Bg.value?.value   ?? "#ffffff",
            text: sb.level2Text.value?.value ?? "#334155",
            border: sb.level2Border.value?.value ?? "#3b82f6",
            pl: 5
        };
        return {
            bg: sb.level3Bg.value?.value   ?? "#ffffff",
            text: sb.level3Text.value?.value ?? "#475569",
            border: sb.level3Border.value?.value ?? "#10b981",
            pl: 4
        };
    }

    private levelBarColor(level: number, fallback: string): string {
        const palette = ["#1e40af", "#3b82f6", "#10b981", "#0ea5e9", "#8b5cf6", "#f59e0b"];
        return palette[Math.min(level, palette.length - 1)] ?? fallback;
    }

    private getLevelStripColor(level: number, s: VisualFormattingSettingsModel): string {
        const sb = s.sidebar;
        if (level === 0) return sb.level1Border.value?.value ?? "#3b82f6";
        if (level === 1) return sb.level2Border.value?.value ?? "#22c55e";
        return sb.level3Border.value?.value ?? "#10b981";
    }
}