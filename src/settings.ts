"use strict";

import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";

// ─── General ────────────────────────────────────────────────────────────────
class GeneralCard extends formattingSettings.SimpleCard {
    background = new formattingSettings.ColorPicker({
        name: "background",
        displayName: "Cor de Fundo do Visual",
        value: { value: "#f8fafc" }
    });
    showToolbar = new formattingSettings.ToggleSwitch({
        name: "showToolbar",
        displayName: "Mostrar Barra de Controles",
        value: true
    });
    name = "general";
    displayName = "Geral";
    slices = [this.background, this.showToolbar];
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────
class SidebarCard extends formattingSettings.SimpleCard {
    level1Bg = new formattingSettings.ColorPicker({
        name: "level1Bg", displayName: "Nível 1 — Fundo", value: { value: "#f8fafc" }
    });
    level1Text = new formattingSettings.ColorPicker({
        name: "level1Text", displayName: "Nível 1 — Texto", value: { value: "#1e3a8a" }
    });
    level1Border = new formattingSettings.ColorPicker({
        name: "level1Border", displayName: "Nível 1 — Borda Lateral", value: { value: "#3b82f6" }
    });
    level2Bg = new formattingSettings.ColorPicker({
        name: "level2Bg", displayName: "Nível 2 — Fundo", value: { value: "#ffffff" }
    });
    level2Text = new formattingSettings.ColorPicker({
        name: "level2Text", displayName: "Nível 2 — Texto", value: { value: "#334155" }
    });
    level2Border = new formattingSettings.ColorPicker({
        name: "level2Border", displayName: "Nível 2 — Borda Lateral", value: { value: "#3b82f6" }
    });
    level3Bg = new formattingSettings.ColorPicker({
        name: "level3Bg", displayName: "Nível 3+ — Fundo", value: { value: "#ffffff" }
    });
    level3Text = new formattingSettings.ColorPicker({
        name: "level3Text", displayName: "Nível 3+ — Texto", value: { value: "#475569" }
    });
    level3Border = new formattingSettings.ColorPicker({
        name: "level3Border", displayName: "Nível 3+ — Borda Lateral", value: { value: "#10b981" }
    });
    name = "sidebar";
    displayName = "Sidebar";
    slices = [
        this.level1Bg, this.level1Text, this.level1Border,
        this.level2Bg, this.level2Text, this.level2Border,
        this.level3Bg, this.level3Text, this.level3Border
    ];
}

// ─── Columns ──────────────────────────────────────────────────────────────────
class ColumnsCard extends formattingSettings.SimpleCard {
    showDates = new formattingSettings.ToggleSwitch({
        name: "showDates", displayName: "Mostrar Coluna: Cronograma", value: true
    });
    showStatus = new formattingSettings.ToggleSwitch({
        name: "showStatus", displayName: "Mostrar Coluna: Status", value: true
    });
    showPct = new formattingSettings.ToggleSwitch({
        name: "showPct", displayName: "Mostrar Coluna: %", value: true
    });
    wbsWidth = new formattingSettings.NumUpDown({
        name: "wbsWidth", displayName: "Largura mínima: Atividade (px)", value: 140,
        options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 80 },
                   maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 350 } }
    });
    datesWidth = new formattingSettings.NumUpDown({
        name: "datesWidth", displayName: "Largura: Cronograma (px)", value: 110,
        options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 70 },
                   maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 220 } }
    });
    statusWidth = new formattingSettings.NumUpDown({
        name: "statusWidth", displayName: "Largura: Status (px)", value: 68,
        options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 40 },
                   maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 140 } }
    });
    pctWidth = new formattingSettings.NumUpDown({
        name: "pctWidth", displayName: "Largura: % (px)", value: 32,
        options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 20 },
                   maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 80 } }
    });
    labelFontSize = new formattingSettings.NumUpDown({
        name: "labelFontSize", displayName: "Fonte: Atividade (px)", value: 10,
        options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 7 },
                   maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 16 } }
    });
    dateFontSize = new formattingSettings.NumUpDown({
        name: "dateFontSize", displayName: "Fonte: Datas (px)", value: 8,
        options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 6 },
                   maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 13 } }
    });
    name = "columns";
    displayName = "Colunas";
    slices = [
        this.showDates, this.showStatus, this.showPct,
        this.wbsWidth, this.datesWidth, this.statusWidth, this.pctWidth,
        this.labelFontSize, this.dateFontSize
    ];
}

// ─── Bars ─────────────────────────────────────────────────────────────────────
class BarsCard extends formattingSettings.SimpleCard {
    actualColor = new formattingSettings.ColorPicker({
        name: "actualColor", displayName: "Cor da Barra Real", value: { value: "#3b82f6" }
    });
    plannedColor = new formattingSettings.ColorPicker({
        name: "plannedColor", displayName: "Cor da Barra Planejada", value: { value: "#fbbf24" }
    });
    useStatusColor = new formattingSettings.ToggleSwitch({
        name: "useStatusColor", displayName: "Usar cor do Status na barra", value: false
    });
    barHeight = new formattingSettings.NumUpDown({
        name: "barHeight", displayName: "Altura da barra (px)", value: 20,
        options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 6 },
                   maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 40 } }
    });
    name = "bars";
    displayName = "Barras";
    slices = [this.actualColor, this.plannedColor, this.useStatusColor, this.barHeight];
}

// ─── Grid ─────────────────────────────────────────────────────────────────────
class GridCard extends formattingSettings.SimpleCard {
    lineColor = new formattingSettings.ColorPicker({
        name: "lineColor", displayName: "Cor das Linhas de Grade", value: { value: "#f1f5f9" }
    });
    showWeekends = new formattingSettings.ToggleSwitch({
        name: "showWeekends", displayName: "Destacar Finais de Semana", value: true
    });
    name = "grid";
    displayName = "Grade";
    slices = [this.lineColor, this.showWeekends];
}

// ─── Today Line ───────────────────────────────────────────────────────────────
class TodayCard extends formattingSettings.SimpleCard {
    show = new formattingSettings.ToggleSwitch({
        name: "show", displayName: "Mostrar Linha de Hoje", value: true
    });
    color = new formattingSettings.ColorPicker({
        name: "color", displayName: "Cor da Linha", value: { value: "#ef4444" }
    });
    name = "todayLine";
    displayName = "Linha de Hoje";
    slices = [this.show, this.color];
}

// ─── Model ────────────────────────────────────────────────────────────────────
export class VisualFormattingSettingsModel extends formattingSettings.Model {
    general   = new GeneralCard();
    columns   = new ColumnsCard();
    sidebar   = new SidebarCard();
    bars      = new BarsCard();
    grid      = new GridCard();
    todayLine = new TodayCard();
    cards = [this.general, this.columns, this.sidebar, this.bars, this.grid, this.todayLine];
}

import powerbi from "powerbi-visuals-api";
