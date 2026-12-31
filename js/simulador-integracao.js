/**
 * ============================================================================
 * SIMULADOR INTERATIVO BELLAPLAST — PADRÃO ESTÚDIO DETAILER (PLACA 33 × 33 CM)
 * ============================================================================
 * Inclui:
 * - Pintura livre (Pincel, Borracha, Área, Mover, traços 1 / 3×3 / 5×5)
 * - 4 Modelos prontos de 1 clique (Box Estética, Garagem, Academia, Playground)
 * - Rampas de acabamento (Entrada frontal / Todos os lados com 4 cantos)
 * - Silhueta de carro em escala real (~4,45 × 1,85 m) sobre a grade
 * - Exportação direta em PNG (ideal para celular/WhatsApp) e PDF vetorial
 * - Envio pré-preenchido para WhatsApp 1 ((41) 99102-0174)
 *
 * GANCHO DE INTEGRAÇÃO EXTERNA:
 * Defina `window.BELLAPLAST_CUSTOM_SIMULATOR = { mount(root, helpers) { ... } }`
 * antes de carregar este script para substituir o motor padrão se desejar.
 */
(() => {
  'use strict';

  const config = window.BELLAPLAST_CONFIG;
  const root = document.getElementById('bellaplast-simulator-root');
  if (!config || !root) return;

  const TILE_M = config.product.tileSizeMeters; // 0.33 m (33 × 33 cm)
  const TILE_CM = config.product.tileWidthCm; // 33
  const TILE_THICKNESS = String(config.product.tileThicknessCm).replace('.', ','); // 1,4
  const BASE_TILE_PX = 36;
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 3.0;
  const MAX_HISTORY = 60;

  const COLORS = config.product.colors.map((c, idx) => ({
    ...c,
    numId: idx + 1,
  }));
  const COLOR_BY_NUM = new Map(COLORS.map((c) => [c.numId, c]));
  const COLOR_BY_SLUG = new Map(COLORS.map((c) => [c.id, c]));

  const fmtNum = (val, decimals = 2) => val.toFixed(decimals).replace('.', ',');
  const fmtCurrency = (val) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmtRuler = (val) => {
    const rounded = Math.round(val * 100) / 100;
    return rounded.toFixed(2).replace(/0$/, '').replace(/\.$/, '').replace('.', ',');
  };
  const hexToRgb = (hex) => {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  };

  function buildWhatsAppUrl(stats) {
    const baseUrl = config.contacts.whatsapp1.url;
    const tileSummary =
      stats.empty > 0
        ? `${stats.painted} de ${stats.total} posições pintadas (${stats.empty} sem cor)`
        : `${stats.painted} placas`;
    const lines = [
      'Olá, BellaPlast! Montei meu piso no simulador do site e quero pedir orçamento:',
      '',
      `• Medidas informadas: ${fmtNum(stats.widthM)} m × ${fmtNum(stats.lengthM)} m`,
      `• Área total da grade: ${fmtNum(stats.gridArea)} m² (${stats.cols} col. × ${stats.rows} lin. · placa ${TILE_CM}×${TILE_CM}×${TILE_THICKNESS} cm)`,
      `• Total de placas: ${tileSummary}`,
    ];

    if (stats.breakdown.length > 0) {
      lines.push('', 'Placas por cor:');
      for (const item of stats.breakdown) {
        lines.push(`- ${item.name}: ${item.count} placa(s)`);
      }
    }

    if (stats.rampCount > 0) {
      const rampLabel =
        stats.rampMode === 'front'
          ? `Entrada frontal — ${stats.rampCount} rampas de 33 cm (cor ${stats.rampColorName})`
          : `Todos os lados — ${stats.rampCount} rampas de 33 cm + ${stats.cornerCount} cantos (cor ${stats.rampColorName})`;
      lines.push('', `• Acabamento: ${rampLabel}`);
    }

    lines.push('', `• Valor estimado: ${stats.estimatedValueLabel}`);
    if (stats.isRounded) {
      lines.push(
        `* Grade ajustada em múltiplos de 33 cm (${fmtNum(stats.gridWidthM)} × ${fmtNum(stats.gridLengthM)} m).`
      );
    }
    lines.push('', 'Poderia confirmar disponibilidade, valor e frete?');

    return `${baseUrl}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  if (
    window.BELLAPLAST_CUSTOM_SIMULATOR &&
    typeof window.BELLAPLAST_CUSTOM_SIMULATOR.mount === 'function'
  ) {
    window.BELLAPLAST_CUSTOM_SIMULATOR.mount(root, { config, buildWhatsAppUrl });
    return;
  }

  // Estado do Estúdio Interativo
  const state = {
    widthM: 4.95, // 15 placas × 33 cm
    lengthM: 3.3, // 10 placas × 33 cm
    cols: 15,
    rows: 10,
    cells: new Uint8Array(150),
    activeColor: COLOR_BY_SLUG.get('verde')?.numId || 3,
    tool: 'brush', // brush | eraser | select | pan
    brushSize: 1, // 1 | 3 | 5
    fillMode: 'empty', // empty | all | border
    rampMode: 'front', // none | front | all
    rampColor: COLOR_BY_SLUG.get('preto')?.numId || 1,
    showCar: false,
    activePreset: 'garage',
    presetColor: COLOR_BY_SLUG.get('verde')?.numId || 3,
    selection: new Set(),
    anchorCell: null,
    focusCell: { col: 0, row: 0 },
    hoverCell: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    history: [],
    historyIndex: -1,
    pointerMode: null,
    pointerId: null,
    lastPaintCell: null,
    strokeMutated: false,
    dragStartCell: null,
    dragCurrentCell: null,
    panStart: null,
    spacePressed: false,
    viewportFocused: false,
  };

  function seedInitialFloor() {
    const pretoId = COLOR_BY_SLUG.get('preto')?.numId || 1;
    const verdeId = COLOR_BY_SLUG.get('verde')?.numId || 3;
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const onEdge = r === 0 || c === 0 || r === state.rows - 1 || c === state.cols - 1;
        state.cells[r * state.cols + c] = onEdge ? verdeId : pretoId;
      }
    }
  }
  seedInitialFloor();

  root.innerHTML = `
    <div class="bp-studio">
      <!-- Header do Estúdio -->
      <div class="bp-studio-header">
        <div class="bp-studio-brand">
          <div class="bp-brand-mark" aria-hidden="true">
            <span></span><span></span><span></span><span></span>
          </div>
          <div>
            <p class="bp-eyebrow">BELLAPLAST · PISO MODULAR ${TILE_CM}×${TILE_CM} CM</p>
            <h3 class="bp-studio-title">Planejador de <span class="bp-accent">piso modular</span></h3>
          </div>
        </div>

        <div class="bp-studio-actions">
          <button type="button" id="bp-btn-help" class="bp-btn bp-btn-secondary">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            <span>Como usar</span>
          </button>
          <button type="button" id="bp-btn-png" class="bp-btn bp-btn-secondary">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            <span>Baixar PNG</span>
          </button>
          <button type="button" id="bp-btn-pdf" class="bp-btn bp-btn-secondary">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Baixar PDF</span>
          </button>
        </div>
      </div>

      <!-- Corpo em 2 Colunas -->
      <div class="bp-studio-layout">
        <aside class="bp-sidebar" aria-label="Controles do simulador">
          <!-- 01 · Medidas do espaço -->
          <div class="bp-card">
            <div class="bp-card-head">
              <h4>Medidas do espaço</h4>
              <span class="bp-step">01</span>
            </div>
            <form id="bp-dims-form" class="bp-dims-form" novalidate>
              <div class="bp-field-row">
                <div class="bp-field">
                  <label for="bp-input-width">Largura</label>
                  <div class="bp-unit-input">
                    <input id="bp-input-width" type="number" min="0.33" max="50" step="0.01" value="${state.widthM.toFixed(2)}" inputmode="decimal" required />
                    <span>m</span>
                  </div>
                </div>
                <div class="bp-field">
                  <label for="bp-input-length">Comprimento</label>
                  <div class="bp-unit-input">
                    <input id="bp-input-length" type="number" min="0.33" max="50" step="0.01" value="${state.lengthM.toFixed(2)}" inputmode="decimal" required />
                    <span>m</span>
                  </div>
                </div>
              </div>
              <button type="submit" id="bp-btn-update-grid" class="bp-btn bp-btn-light bp-btn-full">Atualizar grade</button>
              <p id="bp-dims-readout" class="bp-muted-text">4,95 × 3,30 m · 16,34 m²</p>
            </form>
          </div>

          <!-- 02 · Cores do piso -->
          <div class="bp-card">
            <div class="bp-card-head">
              <h4>Cores do piso</h4>
              <span class="bp-step">02</span>
            </div>
            <div id="bp-swatches" class="bp-swatch-grid" role="group" aria-label="7 cores do piso BellaPlast"></div>
            <p class="bp-muted-text">Cor ativa · <strong id="bp-active-color-name" class="bp-strong">Verde</strong></p>
          </div>

          <!-- 03 · Ferramentas -->
          <div class="bp-card">
            <div class="bp-card-head">
              <h4>Ferramentas</h4>
              <span class="bp-step">03</span>
            </div>
            <div class="bp-tools-grid" role="group" aria-label="Ferramentas de desenho">
              <button type="button" class="bp-tool-btn" data-tool="brush" aria-pressed="true" title="Pincel (P)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                <span>Pincel</span>
              </button>
              <button type="button" class="bp-tool-btn" data-tool="eraser" aria-pressed="false" title="Borracha (B)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>
                <span>Borracha</span>
              </button>
              <button type="button" class="bp-tool-btn" data-tool="select" aria-pressed="false" title="Área (R)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="4 3"/></svg>
                <span>Área</span>
              </button>
              <button type="button" class="bp-tool-btn" data-tool="pan" aria-pressed="false" title="Mover (M)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>
                <span>Mover</span>
              </button>
            </div>
            <div class="bp-stroke-row">
              <span id="bp-stroke-label" class="bp-muted-text">Tamanho do traço</span>
              <div class="bp-stroke-group" role="group" aria-labelledby="bp-stroke-label">
                <button type="button" class="bp-stroke-btn" data-size="1" aria-pressed="true">1</button>
                <button type="button" class="bp-stroke-btn" data-size="3" aria-pressed="false">3 × 3</button>
                <button type="button" class="bp-stroke-btn" data-size="5" aria-pressed="false">5 × 5</button>
              </div>
            </div>
          </div>

          <!-- 04 · Preenchimento rápido e Modelos prontos -->
          <div class="bp-card">
            <div class="bp-card-head">
              <h4>Preenchimento e modelos</h4>
              <span class="bp-step">04</span>
            </div>
            <label for="bp-fill-mode" class="visually-hidden">Modo de preenchimento rápido</label>
            <select id="bp-fill-mode" class="bp-select">
              <option value="empty" selected>Só peças vazias</option>
              <option value="all">Grade inteira · sobrescrever</option>
              <option value="border">Borda externa (1 fileira)</option>
            </select>
            <button type="button" id="bp-btn-quick-fill" class="bp-btn bp-btn-light bp-btn-full">Preencher vazias</button>
            <p id="bp-quick-fill-hint" class="bp-muted-text">Completa o fundo sem alterar as cores já aplicadas.</p>

            <div class="bp-presets-wrap">
              <span class="bp-mini-label">Modelos prontos (1 clique)</span>
              <div class="bp-presets-grid">
                <button type="button" class="bp-preset-btn" data-preset="box">Box Estética</button>
                <button type="button" class="bp-preset-btn" data-preset="garage">Garagem</button>
                <button type="button" class="bp-preset-btn" data-preset="gym">Xadrez</button>
                <button type="button" class="bp-preset-btn" data-preset="play">Playground</button>
              </div>
            </div>
          </div>

          <!-- 05 · Rampas e acabamento -->
          <div class="bp-card">
            <div class="bp-card-head">
              <h4>Rampas de acabamento</h4>
              <span class="bp-step">05</span>
            </div>
            <label for="bp-ramp-mode" class="visually-hidden">Onde aplicar rampas chanfradas</label>
            <select id="bp-ramp-mode" class="bp-select">
              <option value="none">Sem rampas</option>
              <option value="front" selected>Entrada frontal (largura)</option>
              <option value="all">Todos os lados (+4 cantos)</option>
            </select>
            <div class="bp-ramp-color-row">
              <label for="bp-ramp-color" class="bp-muted-text">Cor da rampa</label>
              <select id="bp-ramp-color" class="bp-select bp-select-sm"></select>
            </div>
            <p id="bp-ramp-summary" class="bp-muted-text">15 rampas de 33 cm na entrada frontal.</p>
          </div>
        </aside>

        <!-- Área Principal: Desenho + Resumo -->
        <div class="bp-workspace-col">
          <div class="bp-canvas-card">
            <div class="bp-canvas-toolbar">
              <div class="bp-canvas-title-wrap">
                <svg class="bp-accent-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <rect x="1.5" y="1.5" width="5" height="5" rx="1"/>
                  <rect x="9.5" y="1.5" width="5" height="5" rx="1"/>
                  <rect x="1.5" y="9.5" width="5" height="5" rx="1"/>
                  <rect x="9.5" y="9.5" width="5" height="5" rx="1"/>
                </svg>
                <h4>Área de desenho</h4>
              </div>

              <div class="bp-toolbar-right">
                <button type="button" id="bp-btn-car" class="bp-car-toggle" aria-pressed="false" title="Exibir ou ocultar silhueta de carro em escala real">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>
                  <span>Carro em escala</span>
                </button>

                <div class="bp-btn-cluster" role="group" aria-label="Histórico e limpeza">
                  <button type="button" id="bp-btn-undo" class="bp-icon-btn" aria-label="Desfazer" title="Desfazer (Ctrl+Z)" disabled>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>
                  </button>
                  <button type="button" id="bp-btn-redo" class="bp-icon-btn" aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)" disabled>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/></svg>
                  </button>
                  <button type="button" id="bp-btn-clear" class="bp-icon-btn" aria-label="Limpar desenho" title="Limpar desenho">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                  </button>
                </div>

                <div class="bp-zoom-cluster" role="group" aria-label="Controles de zoom">
                  <button type="button" id="bp-btn-zoom-out" class="bp-icon-btn" aria-label="Reduzir zoom" title="Reduzir zoom">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </button>
                  <span id="bp-zoom-readout" class="bp-zoom-readout">100%</span>
                  <button type="button" id="bp-btn-zoom-in" class="bp-icon-btn" aria-label="Aumentar zoom" title="Aumentar zoom">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </button>
                  <button type="button" id="bp-btn-zoom-fit" class="bp-icon-btn" aria-label="Enquadrar grade" title="Enquadrar grade">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
                  </button>
                </div>
              </div>
            </div>

            <div id="bp-viewport" class="bp-canvas-viewport" tabindex="0" aria-label="Grade interativa do piso modular 33 por 33 centímetros. Clique ou arraste para pintar, ou use as setas e Espaço.">
              <canvas id="bp-canvas"></canvas>
            </div>

            <div id="bp-selection-bar" class="bp-selection-bar" hidden>
              <p class="bp-selection-text">
                <strong id="bp-selection-count">0</strong> peça(s) na seleção · Escolha uma cor e aplique somente à seleção.
              </p>
              <div class="bp-selection-actions">
                <button type="button" id="bp-btn-paint-sel" class="bp-btn bp-btn-primary bp-btn-sm">Pintar seleção</button>
                <button type="button" id="bp-btn-erase-sel" class="bp-btn bp-btn-secondary bp-btn-sm">Apagar peças</button>
                <button type="button" id="bp-btn-clear-sel" class="bp-btn bp-btn-secondary bp-btn-sm">Soltar seleção ×</button>
              </div>
            </div>

            <div class="bp-canvas-footer">
              <p class="bp-shortcut-hint">
                <span class="bp-info-dot" aria-hidden="true">i</span>
                <kbd>Ctrl</kbd> + arrastar seleciona um bloco. <kbd>Shift</kbd> + clique marca até a outra ponta.
              </p>
              <p id="bp-grid-dims" class="bp-grid-dims">15 col. × 10 lin.</p>
            </div>
          </div>

          <!-- Resumo do Projeto -->
          <div class="bp-summary-card">
            <div class="bp-summary-head">
              <h4>Resumo do projeto</h4>
              <span class="bp-spec-tag">PEÇA ${TILE_CM} × ${TILE_CM} × ${TILE_THICKNESS} CM</span>
            </div>

            <div class="bp-kpi-grid">
              <div class="bp-kpi-box">
                <p id="bp-kpi-painted" class="bp-kpi-val bp-accent">150</p>
                <p class="bp-kpi-lbl">Peças pintadas</p>
              </div>
              <div class="bp-kpi-box">
                <p id="bp-kpi-ramps" class="bp-kpi-val">15</p>
                <p id="bp-kpi-ramps-lbl" class="bp-kpi-lbl">Rampas (33 cm)</p>
              </div>
              <div class="bp-kpi-box">
                <p id="bp-kpi-area" class="bp-kpi-val">16,34 m²</p>
                <p class="bp-kpi-lbl">Área total</p>
              </div>
              <div class="bp-kpi-box">
                <p id="bp-kpi-price" class="bp-kpi-val bp-kpi-val-text">Valor sob consulta</p>
                <p class="bp-kpi-lbl">Valor estimado</p>
              </div>
            </div>

            <div class="bp-breakdown-row">
              <div id="bp-color-pills" class="bp-color-pills"></div>
              <p id="bp-breakdown-note" class="bp-muted-text"></p>
            </div>

            <div class="bp-summary-cta">
              <a id="bp-btn-whatsapp-bottom" href="${config.contacts.whatsapp1.url}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-lg btn-full" data-track-whatsapp="sim-bottom">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                <span>Enviar simulação no WhatsApp</span>
              </a>
            </div>
          </div>

          <p id="bp-status" class="bp-status-line" role="status" aria-live="polite" aria-atomic="true">
            Escolha um modelo pronto ou clique/arraste na grade para personalizar seu piso 33×33 cm.
          </p>
        </div>
      </div>
    </div>

    <!-- Modal Nativo "Como usar" -->
    <dialog id="bp-help-dialog" class="bp-help-dialog" closedby="any" aria-labelledby="bp-help-title">
      <div class="bp-dialog-inner">
        <div class="bp-dialog-head">
          <h1 id="bp-help-title">Como usar o simulador BellaPlast</h1>
          <form method="dialog">
            <button type="submit" class="bp-icon-btn" aria-label="Fechar ajuda">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </form>
        </div>
        <div class="bp-dialog-body">
          <ol class="bp-help-list">
            <li><strong>Medidas:</strong> informe largura e comprimento em metros e clique em <em>Atualizar grade</em>. Medidas não múltiplas de 33 cm são arredondadas para cima preservando o desenho.</li>
            <li><strong>Pintura livre ou modelos:</strong> use <em>Pincel</em> ou <em>Borracha</em> com traço <code>1</code>, <code>3 × 3</code> ou <code>5 × 5</code>, ou clique em um dos 4 <em>Modelos prontos</em>.</li>
            <li><strong>Carro em escala e rampas:</strong> ative <em>Carro em escala</em> para conferir o espaço do veículo e escolha se deseja <em>Rampas de acabamento</em> na entrada ou em todos os lados.</li>
            <li><strong>Seleção por bloco:</strong> use a ferramenta <em>Área</em>, <kbd>Ctrl</kbd> + arrastar ou <kbd>Shift</kbd> + clique para pintar ou apagar blocos inteiros.</li>
            <li><strong>Enviar e baixar:</strong> clique em <em>Enviar simulação no WhatsApp</em> para mandar o orçamento pronto, ou baixe a imagem <em>PNG</em> / documento <em>PDF</em> do seu projeto.</li>
          </ol>
          <div class="bp-shortcuts-box">
            <h2>Atalhos de teclado</h2>
            <div class="bp-shortcuts-grid">
              <span><kbd>P</kbd> Pincel</span>
              <span><kbd>B</kbd> Borracha</span>
              <span><kbd>R</kbd> Área</span>
              <span><kbd>M</kbd> Mover</span>
              <span><kbd>Ctrl+Z</kbd> Desfazer</span>
              <span><kbd>Ctrl+Shift+Z</kbd> Refazer</span>
              <span><kbd>Delete</kbd> Apagar seleção</span>
              <span><kbd>Esc</kbd> Soltar seleção</span>
            </div>
          </div>
        </div>
        <div class="bp-dialog-foot">
          <form method="dialog">
            <button type="submit" class="bp-btn bp-btn-primary" autofocus>Entendi, vamos montar</button>
          </form>
        </div>
      </div>
    </dialog>
  `;

  const dom = {
    dimsForm: document.getElementById('bp-dims-form'),
    inputWidth: document.getElementById('bp-input-width'),
    inputLength: document.getElementById('bp-input-length'),
    dimsReadout: document.getElementById('bp-dims-readout'),
    swatches: document.getElementById('bp-swatches'),
    activeColorName: document.getElementById('bp-active-color-name'),
    toolButtons: Array.from(root.querySelectorAll('.bp-tool-btn')),
    strokeButtons: Array.from(root.querySelectorAll('.bp-stroke-btn')),
    fillMode: document.getElementById('bp-fill-mode'),
    btnQuickFill: document.getElementById('bp-btn-quick-fill'),
    quickFillHint: document.getElementById('bp-quick-fill-hint'),
    presetButtons: Array.from(root.querySelectorAll('.bp-preset-btn')),
    rampMode: document.getElementById('bp-ramp-mode'),
    rampColor: document.getElementById('bp-ramp-color'),
    rampSummary: document.getElementById('bp-ramp-summary'),
    btnCar: document.getElementById('bp-btn-car'),
    btnUndo: document.getElementById('bp-btn-undo'),
    btnRedo: document.getElementById('bp-btn-redo'),
    btnClear: document.getElementById('bp-btn-clear'),
    btnZoomOut: document.getElementById('bp-btn-zoom-out'),
    btnZoomIn: document.getElementById('bp-btn-zoom-in'),
    btnZoomFit: document.getElementById('bp-btn-zoom-fit'),
    zoomReadout: document.getElementById('bp-zoom-readout'),
    viewport: document.getElementById('bp-viewport'),
    canvas: document.getElementById('bp-canvas'),
    selectionBar: document.getElementById('bp-selection-bar'),
    selectionCount: document.getElementById('bp-selection-count'),
    btnPaintSel: document.getElementById('bp-btn-paint-sel'),
    btnEraseSel: document.getElementById('bp-btn-erase-sel'),
    btnClearSel: document.getElementById('bp-btn-clear-sel'),
    gridDims: document.getElementById('bp-grid-dims'),
    kpiPainted: document.getElementById('bp-kpi-painted'),
    kpiRamps: document.getElementById('bp-kpi-ramps'),
    kpiRampsLbl: document.getElementById('bp-kpi-ramps-lbl'),
    kpiArea: document.getElementById('bp-kpi-area'),
    kpiPrice: document.getElementById('bp-kpi-price'),
    colorPills: document.getElementById('bp-color-pills'),
    breakdownNote: document.getElementById('bp-breakdown-note'),
    status: document.getElementById('bp-status'),
    btnHelp: document.getElementById('bp-btn-help'),
    btnPng: document.getElementById('bp-btn-png'),
    btnPdf: document.getElementById('bp-btn-pdf'),
    btnWaBottom: document.getElementById('bp-btn-whatsapp-bottom'),
    helpDialog: document.getElementById('bp-help-dialog'),
  };

  const ctx = dom.canvas.getContext('2d');
  const cellIndex = (col, row) => row * state.cols + col;
  const inBounds = (col, row) => col >= 0 && col < state.cols && row >= 0 && row < state.rows;
  const setStatus = (msg) => { dom.status.textContent = msg; };

  // Preenche select de cor da rampa
  dom.rampColor.innerHTML = COLORS.map(
    (c) => `<option value="${c.numId}" ${c.numId === state.rampColor ? 'selected' : ''}>${c.name}</option>`
  ).join('');

  // Histórico (Undo / Redo)
  function cloneSnapshot() {
    return {
      widthM: state.widthM,
      lengthM: state.lengthM,
      cols: state.cols,
      rows: state.rows,
      cells: new Uint8Array(state.cells),
      activePreset: state.activePreset,
      presetColor: state.presetColor,
    };
  }

  function pushHistory() {
    if (state.historyIndex < state.history.length - 1) {
      state.history = state.history.slice(0, state.historyIndex + 1);
    }
    state.history.push(cloneSnapshot());
    if (state.history.length > MAX_HISTORY) state.history.shift();
    state.historyIndex = state.history.length - 1;
    updateHistoryButtons();
  }

  function restoreSnapshot(snap) {
    const dimsChanged = snap.cols !== state.cols || snap.rows !== state.rows;
    state.widthM = snap.widthM;
    state.lengthM = snap.lengthM;
    state.cols = snap.cols;
    state.rows = snap.rows;
    state.cells = new Uint8Array(snap.cells);
    state.activePreset = snap.activePreset ?? null;
    state.presetColor = snap.presetColor ?? state.activeColor;
    state.selection.clear();
    state.anchorCell = null;
    dom.inputWidth.value = state.widthM.toFixed(2);
    dom.inputLength.value = state.lengthM.toFixed(2);
    if (dimsChanged) fitGridToViewport();
    updateUI();
    renderCanvas();
  }

  function undo() {
    if (state.historyIndex <= 0) return;
    state.historyIndex -= 1;
    restoreSnapshot(state.history[state.historyIndex]);
    setStatus('Ação desfeita.');
  }

  function redo() {
    if (state.historyIndex >= state.history.length - 1) return;
    state.historyIndex += 1;
    restoreSnapshot(state.history[state.historyIndex]);
    setStatus('Ação refeita.');
  }

  function updateHistoryButtons() {
    dom.btnUndo.disabled = state.historyIndex <= 0;
    dom.btnRedo.disabled = state.historyIndex >= state.history.length - 1;
  }

  // Paleta de 7 cores
  function buildSwatches() {
    dom.swatches.innerHTML = '';
    for (const color of COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bp-swatch';
      btn.style.backgroundColor = color.hex;
      btn.dataset.numId = String(color.numId);
      btn.title = color.name;
      btn.setAttribute('aria-label', `Selecionar cor ${color.name}`);
      btn.setAttribute('aria-pressed', String(color.numId === state.activeColor));
      btn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="${color.checkColor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      `;
      btn.addEventListener('click', () => {
        state.activeColor = color.numId;
        updateColorSelectionUI();
        setStatus(`Cor ativa: ${color.name}.`);
      });
      dom.swatches.appendChild(btn);
    }
    updateColorSelectionUI();
  }

  function updateColorSelectionUI() {
    const active = COLOR_BY_NUM.get(state.activeColor);
    dom.activeColorName.textContent = active ? active.name : '';
    for (const btn of dom.swatches.querySelectorAll('.bp-swatch')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.numId) === state.activeColor));
    }
    renderCanvas();
  }

  function setTool(tool) {
    state.tool = tool;
    for (const btn of dom.toolButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.tool === tool));
    }
    updateCursor();
    renderCanvas();
  }

  function setBrushSize(size) {
    state.brushSize = size;
    for (const btn of dom.strokeButtons) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.size) === size));
    }
    renderCanvas();
  }

  function updateCursor() {
    if (state.pointerMode === 'pan') dom.viewport.dataset.cursor = 'grabbing';
    else if (state.tool === 'pan' || state.spacePressed) dom.viewport.dataset.cursor = 'grab';
    else delete dom.viewport.dataset.cursor;
  }

  // Constrói o padrão do modelo pronto respeitando a cor ativa escolhida pelo usuário
  function buildPresetCells(presetKey, selectedColorId, cols, rows) {
    const next = new Uint8Array(cols * rows);
    const preto = COLOR_BY_SLUG.get('preto')?.numId || 1;
    const amarelo = COLOR_BY_SLUG.get('amarelo')?.numId || 2;
    const verde = COLOR_BY_SLUG.get('verde')?.numId || 3;
    const cinza = COLOR_BY_SLUG.get('cinza')?.numId || 4;
    const azul = COLOR_BY_SLUG.get('azul')?.numId || 6;
    const vermelho = COLOR_BY_SLUG.get('vermelho')?.numId || 7;

    const active = selectedColorId || verde;
    const neutralDark = active === preto ? cinza : preto;
    const neutralCenter = active === cinza ? preto : cinza;
    const playfulAccents = [amarelo, azul, vermelho, verde].filter((id) => id !== active);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const bd = Math.min(r, c, rows - 1 - r, cols - 1 - c);

        if (presetKey === 'box') {
          if (bd === 0) next[idx] = neutralDark;
          else if (bd === 1 && cols >= 5 && rows >= 5) next[idx] = active;
          else next[idx] = neutralCenter;
        } else if (presetKey === 'garage') {
          next[idx] = bd === 0 ? active : neutralDark;
        } else if (presetKey === 'gym') {
          next[idx] = (r + c) % 2 === 0 ? active : neutralDark;
        } else if (presetKey === 'play') {
          const isCenterPatch =
            r >= Math.floor(rows * 0.25) &&
            r < Math.ceil(rows * 0.75) &&
            c >= Math.floor(cols * 0.25) &&
            c < Math.ceil(cols * 0.75);
          if (isCenterPatch && (r + c) % 3 === 0 && playfulAccents.length > 0) {
            next[idx] = playfulAccents[(r * 2 + c) % playfulAccents.length];
          } else {
            next[idx] = active;
          }
        }
      }
    }
    return next;
  }

  // Modelos Prontos (1 clique)
  function applyPreset(presetKey) {
    state.cells = buildPresetCells(presetKey, state.activeColor, state.cols, state.rows);
    state.activePreset = presetKey;
    state.presetColor = state.activeColor;
    state.selection.clear();

    if (presetKey === 'box' || presetKey === 'garage') {
      state.showCar = true;
      dom.btnCar.setAttribute('aria-pressed', 'true');
    } else if (presetKey === 'gym' || presetKey === 'play') {
      state.showCar = false;
      dom.btnCar.setAttribute('aria-pressed', 'false');
    }
    pushHistory();
    updateUI();
    renderCanvas();
    const colorName = COLOR_BY_NUM.get(state.activeColor)?.name || '';
    setStatus(`Modelo aplicado com a cor ativa ${colorName}. Você pode personalizar ou desfazer.`);
  }

  function getDominantPaintedColor(cells) {
    const counts = new Map();
    for (let i = 0; i < cells.length; i++) {
      const cid = cells[i];
      if (cid > 0) counts.set(cid, (counts.get(cid) || 0) + 1);
    }
    let bestId = 0;
    let bestCount = 0;
    for (const [id, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestId = id;
      }
    }
    return bestId;
  }

  function applyDimensions(widthM, lengthM) {
    const clampedW = Math.min(50, Math.max(0.33, Math.round(widthM * 100) / 100));
    const clampedL = Math.min(50, Math.max(0.33, Math.round(lengthM * 100) / 100));
    const newCols = Math.max(1, Math.ceil(clampedW / TILE_M - 1e-9));
    const newRows = Math.max(1, Math.ceil(clampedL / TILE_M - 1e-9));

    let newCells;
    if (state.activePreset) {
      // Recalcula o modelo ativo mantendo o desenho proporcional às novas medidas
      newCells = buildPresetCells(state.activePreset, state.presetColor, newCols, newRows);
    } else {
      newCells = new Uint8Array(newCols * newRows);
      const dominantColor = getDominantPaintedColor(state.cells);
      for (let r = 0; r < newRows; r++) {
        for (let c = 0; c < newCols; c++) {
          if (r < state.rows && c < state.cols) {
            newCells[r * newCols + c] = state.cells[r * state.cols + c];
          } else if (dominantColor > 0) {
            // Preenche automaticamente posições novas seguindo a cor predominante do desenho atual
            newCells[r * newCols + c] = dominantColor;
          }
        }
      }
    }

    state.widthM = clampedW;
    state.lengthM = clampedL;
    state.cols = newCols;
    state.rows = newRows;
    state.cells = newCells;
    state.selection.clear();
    state.anchorCell = null;
    state.focusCell = {
      col: Math.min(state.focusCell.col, newCols - 1),
      row: Math.min(state.focusCell.row, newRows - 1),
    };

    dom.inputWidth.value = clampedW.toFixed(2);
    dom.inputLength.value = clampedL.toFixed(2);

    pushHistory();
    fitGridToViewport();
    updateUI();
    renderCanvas();
    setStatus('Grade atualizada e desenho ajustado automaticamente às novas medidas.');
  }

  function getLayoutMetrics() {
    const rect = dom.viewport.getBoundingClientRect();
    const tilePx = BASE_TILE_PX * state.zoom;
    const gridW = state.cols * tilePx;
    const gridH = state.rows * tilePx;
    const originX = Math.round((rect.width - gridW) / 2 + 20 + state.panX);
    const originY = Math.round((rect.height - gridH) / 2 + 14 + state.panY);
    return { viewW: rect.width, viewH: rect.height, tilePx, gridW, gridH, originX, originY };
  }

  function screenToCell(clientX, clientY, clamp = false) {
    const rect = dom.viewport.getBoundingClientRect();
    const { originX, originY, tilePx } = getLayoutMetrics();
    let col = Math.floor((clientX - rect.left - originX) / tilePx);
    let row = Math.floor((clientY - rect.top - originY) / tilePx);
    if (clamp) {
      return {
        col: Math.max(0, Math.min(state.cols - 1, col)),
        row: Math.max(0, Math.min(state.rows - 1, row)),
      };
    }
    return inBounds(col, row) ? { col, row } : null;
  }

  function fitGridToViewport() {
    const rect = dom.viewport.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const availW = Math.max(120, rect.width - 96);
    const availH = Math.max(120, rect.height - 84);
    const idealZoom = Math.min(availW / state.cols, availH / state.rows) / BASE_TILE_PX;
    state.zoom = Math.max(MIN_ZOOM, Math.min(1.45, idealZoom));
    state.panX = 0;
    state.panY = 0;
    dom.zoomReadout.textContent = `${Math.round(state.zoom * 100)}%`;
    renderCanvas();
  }

  function setZoom(nextZoom) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    if (Math.abs(clamped - state.zoom) < 1e-4) return;
    state.zoom = clamped;
    dom.zoomReadout.textContent = `${Math.round(state.zoom * 100)}%`;
    renderCanvas();
  }

  function paintStamp(centerCol, centerRow, colorId) {
    const radius = Math.floor(state.brushSize / 2);
    let changed = false;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const c = centerCol + dc;
        const r = centerRow + dr;
        if (!inBounds(c, r)) continue;
        const idx = cellIndex(c, r);
        if (state.cells[idx] !== colorId) {
          state.cells[idx] = colorId;
          changed = true;
        }
      }
    }
    return changed;
  }

  function paintLine(fromCell, toCell, colorId) {
    let x0 = fromCell.col;
    let y0 = fromCell.row;
    const x1 = toCell.col;
    const y1 = toCell.row;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let changed = false;
    while (true) {
      if (paintStamp(x0, y0, colorId)) changed = true;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
    return changed;
  }

  function getRectIndices(a, b) {
    const indices = [];
    for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r++) {
      for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c++) {
        indices.push(cellIndex(c, r));
      }
    }
    return indices;
  }

  // Desenha silhueta superior de carro em escala real (~4,45 m × 1,85 m)
  function drawCarOverlay(targetCtx, originX, originY, gridW, gridH, tilePx) {
    const carLenPx = (4.45 / TILE_M) * tilePx;
    const carWidPx = (1.85 / TILE_M) * tilePx;
    const horizontal = gridW >= gridH;
    const w = horizontal ? carLenPx : carWidPx;
    const h = horizontal ? carWidPx : carLenPx;
    const cx = originX + gridW / 2;
    const cy = originY + gridH / 2;

    targetCtx.save();
    targetCtx.translate(cx, cy);
    if (!horizontal) targetCtx.rotate(-Math.PI / 2);

    const bw = carLenPx;
    const bh = carWidPx;
    const r = Math.min(bh * 0.24, 24);

    // Corpo principal do veículo
    targetCtx.beginPath();
    targetCtx.roundRect(-bw / 2, -bh / 2, bw, bh, r);
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    targetCtx.fill();
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    targetCtx.lineWidth = 1.8;
    targetCtx.setLineDash([6, 4]);
    targetCtx.stroke();
    targetCtx.setLineDash([]);

    // Para-brisa e vidro traseiro
    targetCtx.fillStyle = 'rgba(10, 14, 20, 0.42)';
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    targetCtx.lineWidth = 1.2;
    targetCtx.beginPath();
    targetCtx.roundRect(-bw * 0.22, -bh * 0.36, bw * 0.44, bh * 0.72, Math.min(12, bh * 0.14));
    targetCtx.fill();
    targetCtx.stroke();

    // Faróis (frente à direita)
    targetCtx.fillStyle = 'rgba(56, 212, 47, 0.75)';
    targetCtx.fillRect(bw / 2 - 5, -bh * 0.34, 4, bh * 0.18);
    targetCtx.fillRect(bw / 2 - 5, bh * 0.16, 4, bh * 0.18);

    // Rótulo de escala
    targetCtx.font = '700 10.5px Inter, system-ui, sans-serif';
    targetCtx.fillStyle = '#ffffff';
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText('Carro ~4,45 × 1,85 m', 0, 0);
    targetCtx.restore();
  }

  // Desenha rampas de acabamento ao redor da grade
  function drawRamps(targetCtx, originX, originY, gridW, gridH, tilePx) {
    if (state.rampMode === 'none') return;
    const rampHex = COLOR_BY_NUM.get(state.rampColor)?.hex || '#1d2025';
    const rampT = Math.max(5, Math.min(11, tilePx * 0.26));

    targetCtx.save();
    targetCtx.fillStyle = rampHex;
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    targetCtx.lineWidth = 0.8;

    // Entrada frontal (borda inferior)
    targetCtx.fillRect(originX, originY + gridH + 1, gridW, rampT);
    targetCtx.strokeRect(originX, originY + gridH + 1, gridW, rampT);

    if (state.rampMode === 'all') {
      // Topo, esquerda, direita + 4 cantos
      targetCtx.fillRect(originX, originY - rampT - 1, gridW, rampT);
      targetCtx.strokeRect(originX, originY - rampT - 1, gridW, rampT);
      targetCtx.fillRect(originX - rampT - 1, originY, rampT, gridH);
      targetCtx.strokeRect(originX - rampT - 1, originY, rampT, gridH);
      targetCtx.fillRect(originX + gridW + 1, originY, rampT, gridH);
      targetCtx.strokeRect(originX + gridW + 1, originY, rampT, gridH);

      // 4 cantos
      const corners = [
        [originX - rampT - 1, originY - rampT - 1],
        [originX + gridW + 1, originY - rampT - 1],
        [originX - rampT - 1, originY + gridH + 1],
        [originX + gridW + 1, originY + gridH + 1],
      ];
      for (const [cx, cy] of corners) {
        targetCtx.fillRect(cx, cy, rampT, rampT);
        targetCtx.strokeRect(cx, cy, rampT, rampT);
      }
    }
    targetCtx.restore();
  }

  function renderCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = dom.viewport.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (dom.canvas.width !== targetW || dom.canvas.height !== targetH) {
      dom.canvas.width = targetW;
      dom.canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const m = getLayoutMetrics();
    const { originX, originY, tilePx, gridW, gridH } = m;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(originX + 4, originY + 6, gridW, gridH);

    // Rampas de acabamento
    drawRamps(ctx, originX, originY, gridW, gridH, tilePx);

    // Base da grade
    ctx.fillStyle = '#181b21';
    ctx.fillRect(originX, originY, gridW, gridH);

    const showDetail = tilePx >= 18;
    const gap = tilePx >= 12 ? 1 : 0.5;

    for (let r = 0; r < state.rows; r++) {
      const y = originY + r * tilePx;
      if (y + tilePx < -4 || y > m.viewH + 4) continue;
      for (let c = 0; c < state.cols; c++) {
        const x = originX + c * tilePx;
        if (x + tilePx < -4 || x > m.viewW + 4) continue;

        const cid = state.cells[cellIndex(c, r)];
        if (cid > 0) {
          const color = COLOR_BY_NUM.get(cid);
          ctx.fillStyle = color.hex;
          ctx.fillRect(x + gap * 0.5, y + gap * 0.5, tilePx - gap, tilePx - gap);

          if (showDetail) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.fillRect(x + gap * 0.5, y + gap * 0.5, tilePx - gap, 1.4);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
            ctx.fillRect(x + gap * 0.5, y + tilePx - gap * 0.5 - 1.4, tilePx - gap, 1.4);
            if (tilePx >= 26) {
              ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
              ctx.lineWidth = 0.9;
              const inset = Math.max(3, Math.round(tilePx * 0.18));
              ctx.strokeRect(
                x + inset + 0.5,
                y + inset + 0.5,
                tilePx - inset * 2 - 1,
                tilePx - inset * 2 - 1
              );
            }
          }
        } else {
          ctx.fillStyle = '#20242c';
          ctx.fillRect(x + gap * 0.5, y + gap * 0.5, tilePx - gap, tilePx - gap);
        }
      }
    }

    ctx.strokeStyle = '#3c4352';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(originX - 0.5, originY - 0.5, gridW + 1, gridH + 1);

    // Silhueta de carro em escala real
    if (state.showCar) {
      drawCarOverlay(ctx, originX, originY, gridW, gridH, tilePx);
    }

    // Prévia do traço
    if (
      state.hoverCell &&
      (state.tool === 'brush' || state.tool === 'eraser') &&
      !state.pointerMode &&
      !state.spacePressed
    ) {
      const radius = Math.floor(state.brushSize / 2);
      const previewHex = state.tool === 'brush' ? COLOR_BY_NUM.get(state.activeColor)?.hex : null;
      ctx.save();
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          const c = state.hoverCell.col + dc;
          const r = state.hoverCell.row + dr;
          if (!inBounds(c, r)) continue;
          const x = originX + c * tilePx;
          const y = originY + r * tilePx;
          if (previewHex) {
            ctx.fillStyle = previewHex;
            ctx.globalAlpha = 0.45;
            ctx.fillRect(x + 1, y + 1, tilePx - 2, tilePx - 2);
            ctx.globalAlpha = 1;
          }
          ctx.strokeStyle = state.tool === 'eraser' ? '#ff5f5f' : '#38d42f';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(x + 1, y + 1, tilePx - 2, tilePx - 2);
        }
      }
      ctx.restore();
    }

    // Seleção
    const activeDragSelection =
      (state.pointerMode === 'select-new' || state.pointerMode === 'select-add') &&
      state.dragStartCell &&
      state.dragCurrentCell
        ? new Set(getRectIndices(state.dragStartCell, state.dragCurrentCell))
        : null;

    if (state.selection.size > 0 || activeDragSelection) {
      ctx.save();
      const drawSel = (idx) => {
        const r = Math.floor(idx / state.cols);
        const c = idx % state.cols;
        const x = originX + c * tilePx;
        const y = originY + r * tilePx;
        ctx.fillStyle = 'rgba(56, 212, 47, 0.25)';
        ctx.fillRect(x, y, tilePx, tilePx);
        ctx.strokeStyle = '#38d42f';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 0.75, y + 0.75, tilePx - 1.5, tilePx - 1.5);
      };

      if (state.pointerMode === 'select-new' && activeDragSelection) {
        for (const idx of activeDragSelection) drawSel(idx);
      } else {
        const combined = new Set(state.selection);
        if (activeDragSelection) for (const idx of activeDragSelection) combined.add(idx);
        for (const idx of combined) drawSel(idx);
      }
      ctx.restore();
    }

    // Foco por teclado
    if (state.viewportFocused && inBounds(state.focusCell.col, state.focusCell.row)) {
      const fx = originX + state.focusCell.col * tilePx;
      const fy = originY + state.focusCell.row * tilePx;
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(fx + 2, fy + 2, tilePx - 4, tilePx - 4);
      ctx.restore();
    }

    // Réguas métricas (afastadas quando há rampas em todos os lados)
    const rampOffset = state.rampMode === 'all' ? Math.max(8, Math.min(13, tilePx * 0.28)) : 0;
    ctx.save();
    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#38d42f';
    ctx.textAlign = 'right';
    ctx.fillText('m', originX - 8 - rampOffset, originY - 12 - rampOffset);

    const colStep = Math.max(1, Math.ceil(38 / tilePx));
    const rowStep = Math.max(1, Math.ceil(20 / tilePx));
    ctx.fillStyle = '#9ca4b3';

    ctx.textAlign = 'center';
    for (let c = 0; c < state.cols; c++) {
      if ((c + 1) % colStep !== 0 && c !== state.cols - 1) continue;
      const cx = originX + (c + 0.5) * tilePx;
      if (cx < 10 || cx > m.viewW - 10) continue;
      ctx.fillText(fmtRuler((c + 1) * TILE_M), cx, originY - 12 - rampOffset);
    }

    ctx.textAlign = 'right';
    for (let r = 0; r < state.rows; r++) {
      if ((r + 1) % rowStep !== 0 && r !== state.rows - 1) continue;
      const cy = originY + (r + 0.5) * tilePx;
      if (cy < 10 || cy > m.viewH - 10) continue;
      ctx.fillText(fmtRuler((r + 1) * TILE_M), originX - 8 - rampOffset, cy);
    }
    ctx.restore();
  }

  function getStats() {
    const counts = new Map();
    let painted = 0;
    const total = state.cols * state.rows;

    for (let i = 0; i < state.cells.length; i++) {
      const id = state.cells[i];
      if (id > 0) {
        painted += 1;
        counts.set(id, (counts.get(id) || 0) + 1);
      }
    }

    const tileArea = TILE_M * TILE_M;
    const enteredArea = state.widthM * state.lengthM;
    const gridArea = total * tileArea;
    const paintedArea = painted * tileArea;
    const gridWidthM = state.cols * TILE_M;
    const gridLengthM = state.rows * TILE_M;
    const isRounded =
      Math.abs(gridWidthM - state.widthM) > 1e-4 ||
      Math.abs(gridLengthM - state.lengthM) > 1e-4;

    const breakdown = COLORS.filter((c) => counts.has(c.numId)).map((c) => ({
      ...c,
      count: counts.get(c.numId),
      area: counts.get(c.numId) * tileArea,
    }));

    let rampCount = 0;
    let cornerCount = 0;
    if (state.rampMode === 'front') {
      rampCount = state.cols;
    } else if (state.rampMode === 'all') {
      rampCount = state.cols * 2 + state.rows * 2;
      cornerCount = 4;
    }
    const rampColorObj = COLOR_BY_NUM.get(state.rampColor) || COLORS[0];

    const pricePerSqm = config.product.pricePerSqm;
    const hasPrice = typeof pricePerSqm === 'number' && Number.isFinite(pricePerSqm) && pricePerSqm > 0;
    const billableArea = gridArea;
    const estimatedValue = hasPrice ? billableArea * pricePerSqm : null;
    const estimatedValueLabel = hasPrice ? fmtCurrency(estimatedValue) : 'Valor sob consulta';

    return {
      widthM: state.widthM,
      lengthM: state.lengthM,
      cols: state.cols,
      rows: state.rows,
      total,
      painted,
      empty: total - painted,
      enteredArea,
      gridArea,
      paintedArea,
      gridWidthM,
      gridLengthM,
      isRounded,
      breakdown,
      rampMode: state.rampMode,
      rampCount,
      cornerCount,
      rampColorHex: rampColorObj.hex,
      rampColorName: rampColorObj.name,
      hasPrice,
      estimatedValue,
      estimatedValueLabel,
    };
  }

  function updateUI() {
    const stats = getStats();

    dom.dimsReadout.textContent = `${fmtNum(stats.widthM)} × ${fmtNum(stats.lengthM)} m`;
    dom.gridDims.textContent = `${stats.cols} col. × ${stats.rows} lin. (${stats.total} pos.)`;

    dom.kpiPainted.textContent = String(stats.painted);
    dom.kpiRamps.textContent = stats.cornerCount > 0 ? `${stats.rampCount} + ${stats.cornerCount}` : String(stats.rampCount);
    dom.kpiRampsLbl.textContent = stats.cornerCount > 0 ? 'Rampas + Cantos' : 'Rampas (33 cm)';
    dom.kpiArea.textContent = `${fmtNum(stats.gridArea)} m²`;
    dom.kpiPrice.textContent = stats.hasPrice ? stats.estimatedValueLabel : 'Valor sob consulta';
    dom.kpiPrice.classList.toggle('bp-kpi-val-text', !stats.hasPrice);

    if (stats.rampMode === 'none') {
      dom.rampSummary.textContent = 'Nenhuma rampa selecionada.';
    } else if (stats.rampMode === 'front') {
      dom.rampSummary.textContent = `${stats.rampCount} rampas de 33 cm (${stats.rampColorName}) na entrada frontal.`;
    } else {
      dom.rampSummary.textContent = `${stats.rampCount} rampas + 4 cantos (${stats.rampColorName}) em todo o perímetro.`;
    }

    if (state.fillMode === 'empty') {
      dom.btnQuickFill.textContent = 'Preencher vazias';
      dom.btnQuickFill.disabled = stats.empty === 0;
      dom.quickFillHint.textContent =
        stats.empty === 0
          ? 'Todas as peças da grade já estão preenchidas.'
          : 'Completa o fundo sem alterar as cores já aplicadas.';
    } else if (state.fillMode === 'border') {
      dom.btnQuickFill.textContent = 'Aplicar borda';
      dom.btnQuickFill.disabled = false;
      dom.quickFillHint.textContent = 'Pinta toda a moldura externa (1 fileira) com a cor ativa.';
    } else {
      dom.btnQuickFill.textContent = 'Pintar grade inteira';
      dom.btnQuickFill.disabled = false;
      dom.quickFillHint.textContent = 'Substitui todas as cores pela cor ativa. Você pode desfazer.';
    }

    if (state.selection.size > 0) {
      dom.selectionBar.hidden = false;
      dom.selectionCount.textContent = String(state.selection.size);
    } else {
      dom.selectionBar.hidden = true;
    }

    dom.colorPills.innerHTML = '';
    for (const item of stats.breakdown) {
      const pill = document.createElement('span');
      pill.className = 'bp-color-pill';
      pill.innerHTML = `
        <span class="bp-pill-dot" style="background-color:${item.hex}"></span>
        <span>${item.name}</span>
        <strong>${item.count}</strong>
      `;
      dom.colorPills.appendChild(pill);
    }
    if (stats.rampCount > 0) {
      const rPill = document.createElement('span');
      rPill.className = 'bp-color-pill';
      rPill.innerHTML = `
        <span class="bp-pill-dot" style="background-color:${stats.rampColorHex}"></span>
        <span>Rampas ${stats.rampColorName}</span>
        <strong>${stats.rampCount}${stats.cornerCount ? ` + ${stats.cornerCount}c` : ''}</strong>
      `;
      dom.colorPills.appendChild(rPill);
    }

    const notes = [];
    if (stats.empty > 0) {
      notes.push(
        `Atenção: faltam ${stats.empty} peça(s) sem cor para completar a grade de ${stats.total} posições.`
      );
    } else {
      notes.push(`Grade completa (${stats.painted} placas de ${TILE_CM}×${TILE_CM} cm).`);
    }
    if (stats.isRounded) {
      notes.push(
        `Medidas ajustadas em múltiplos de 33 cm (${fmtNum(stats.gridWidthM)} × ${fmtNum(stats.gridLengthM)} m).`
      );
    }
    dom.breakdownNote.textContent = notes.join(' · ');
    dom.breakdownNote.classList.toggle('bp-warning-note', stats.empty > 0);

    const waUrl = buildWhatsAppUrl(stats);
    dom.btnWaBottom.href = waUrl;
    updateHistoryButtons();
  }

  // Ponteiro no Canvas
  dom.viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    dom.viewport.focus({ preventScroll: true });
    dom.viewport.setPointerCapture(e.pointerId);
    state.pointerId = e.pointerId;

    if (e.button === 1 || state.tool === 'pan' || state.spacePressed) {
      state.pointerMode = 'pan';
      state.panStart = { x: e.clientX, y: e.clientY, panX: state.panX, panY: state.panY };
      updateCursor();
      return;
    }

    const cell = screenToCell(e.clientX, e.clientY, false);
    if (!cell) return;

    state.focusCell = cell;
    const isCtrl = e.ctrlKey || e.metaKey;

    if (e.shiftKey && state.anchorCell) {
      const indices = getRectIndices(state.anchorCell, cell);
      if (!isCtrl) state.selection.clear();
      for (const idx of indices) state.selection.add(idx);
      updateUI();
      renderCanvas();
      setStatus(`${state.selection.size} peça(s) selecionada(s).`);
      return;
    }

    if (isCtrl || state.tool === 'select') {
      state.pointerMode = isCtrl ? 'select-add' : 'select-new';
      state.dragStartCell = cell;
      state.dragCurrentCell = cell;
      state.anchorCell = cell;
      renderCanvas();
      return;
    }

    state.anchorCell = cell;
    const isErase = state.tool === 'eraser';
    state.pointerMode = isErase ? 'erase' : 'paint';
    state.lastPaintCell = cell;
    state.strokeMutated = paintStamp(cell.col, cell.row, isErase ? 0 : state.activeColor);
    if (state.strokeMutated) updateUI();
    renderCanvas();
  });

  dom.viewport.addEventListener('pointermove', (e) => {
    if (state.pointerMode === 'pan' && state.panStart) {
      state.panX = state.panStart.panX + (e.clientX - state.panStart.x);
      state.panY = state.panStart.panY + (e.clientY - state.panStart.y);
      renderCanvas();
      return;
    }

    const cell = screenToCell(e.clientX, e.clientY, Boolean(state.pointerMode));
    state.hoverCell = screenToCell(e.clientX, e.clientY, false);

    if (state.pointerMode === 'paint' || state.pointerMode === 'erase') {
      if (cell) {
        const target = state.pointerMode === 'erase' ? 0 : state.activeColor;
        if (paintLine(state.lastPaintCell || cell, cell, target)) {
          state.strokeMutated = true;
          updateUI();
        }
        state.lastPaintCell = cell;
        state.focusCell = cell;
      }
      renderCanvas();
      return;
    }

    if (state.pointerMode === 'select-new' || state.pointerMode === 'select-add') {
      if (cell) { state.dragCurrentCell = cell; state.focusCell = cell; }
      renderCanvas();
      return;
    }
    renderCanvas();
  });

  function finishPointer(e) {
    if (state.pointerId !== null && e.pointerId === state.pointerId) {
      try { dom.viewport.releasePointerCapture(state.pointerId); } catch (_) {}
    }
    if (state.pointerMode === 'paint' || state.pointerMode === 'erase') {
      if (state.strokeMutated) {
        state.activePreset = null;
        pushHistory();
        setStatus(state.pointerMode === 'erase' ? 'Peças apagadas.' : 'Traço aplicado.');
      }
    } else if (state.pointerMode === 'select-new' || state.pointerMode === 'select-add') {
      if (state.dragStartCell && state.dragCurrentCell) {
        const same =
          state.dragStartCell.col === state.dragCurrentCell.col &&
          state.dragStartCell.row === state.dragCurrentCell.row;
        if (same && state.pointerMode === 'select-add') {
          const idx = cellIndex(state.dragStartCell.col, state.dragStartCell.row);
          if (state.selection.has(idx)) state.selection.delete(idx);
          else state.selection.add(idx);
        } else {
          const indices = getRectIndices(state.dragStartCell, state.dragCurrentCell);
          if (state.pointerMode === 'select-new') state.selection.clear();
          for (const idx of indices) state.selection.add(idx);
        }
        updateUI();
        setStatus(state.selection.size > 0 ? `${state.selection.size} peça(s) na seleção.` : 'Seleção limpa.');
      }
    }
    state.pointerMode = null;
    state.pointerId = null;
    state.lastPaintCell = null;
    state.strokeMutated = false;
    state.dragStartCell = null;
    state.dragCurrentCell = null;
    state.panStart = null;
    updateCursor();
    renderCanvas();
  }

  dom.viewport.addEventListener('pointerup', finishPointer);
  dom.viewport.addEventListener('pointercancel', finishPointer);
  dom.viewport.addEventListener('pointerleave', () => { if (!state.pointerMode) { state.hoverCell = null; renderCanvas(); } });
  dom.viewport.addEventListener('focus', () => { state.viewportFocused = true; renderCanvas(); });
  dom.viewport.addEventListener('blur', () => { state.viewportFocused = false; renderCanvas(); });

  // Eventos dos Controles
  dom.dimsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const w = parseFloat(dom.inputWidth.value.replace(',', '.'));
    const l = parseFloat(dom.inputLength.value.replace(',', '.'));
    if (!Number.isFinite(w) || !Number.isFinite(l) || w < 0.33 || l < 0.33) {
      setStatus('Informe largura e comprimento válidos (mínimo 0,33 m).');
      return;
    }
    applyDimensions(w, l);
  });

  dom.toolButtons.forEach((btn) => btn.addEventListener('click', () => { setTool(btn.dataset.tool); setStatus(`Ferramenta ativa: ${btn.textContent.trim()}.`); }));
  dom.strokeButtons.forEach((btn) => btn.addEventListener('click', () => { setBrushSize(Number(btn.dataset.size)); setStatus(`Tamanho do traço: ${btn.textContent.trim()}.`); }));
  dom.fillMode.addEventListener('change', () => { state.fillMode = dom.fillMode.value; updateUI(); });

  dom.btnQuickFill.addEventListener('click', () => {
    let changed = false;
    if (state.fillMode === 'border') {
      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
          const onEdge = r === 0 || c === 0 || r === state.rows - 1 || c === state.cols - 1;
          if (onEdge && state.cells[cellIndex(c, r)] !== state.activeColor) {
            state.cells[cellIndex(c, r)] = state.activeColor;
            changed = true;
          }
        }
      }
    } else {
      for (let i = 0; i < state.cells.length; i++) {
        if (state.fillMode === 'empty' && state.cells[i] !== 0) continue;
        if (state.cells[i] !== state.activeColor) {
          state.cells[i] = state.activeColor;
          changed = true;
        }
      }
    }
    if (changed) {
      state.activePreset = null;
      pushHistory();
      updateUI();
      renderCanvas();
      const name = COLOR_BY_NUM.get(state.activeColor)?.name || '';
      if (state.fillMode === 'border') setStatus(`Borda externa pintada de ${name}.`);
      else if (state.fillMode === 'empty') setStatus(`Peças vazias preenchidas com ${name}.`);
      else setStatus(`Grade inteira pintada com ${name}.`);
    }
  });

  dom.presetButtons.forEach((btn) => btn.addEventListener('click', () => applyPreset(btn.dataset.preset)));

  dom.rampMode.addEventListener('change', () => {
    state.rampMode = dom.rampMode.value;
    updateUI();
    renderCanvas();
    setStatus('Configuração de rampas atualizada.');
  });

  dom.rampColor.addEventListener('change', () => {
    state.rampColor = Number(dom.rampColor.value);
    updateUI();
    renderCanvas();
  });

  dom.btnCar.addEventListener('click', () => {
    state.showCar = !state.showCar;
    dom.btnCar.setAttribute('aria-pressed', String(state.showCar));
    renderCanvas();
    setStatus(state.showCar ? 'Silhueta de carro em escala real ativada.' : 'Silhueta de carro ocultada.');
  });

  dom.btnUndo.addEventListener('click', undo);
  dom.btnRedo.addEventListener('click', redo);
  dom.btnClear.addEventListener('click', () => {
    if (!state.cells.some((v) => v !== 0)) { setStatus('A grade já está vazia.'); return; }
    state.cells.fill(0);
    state.activePreset = null;
    state.selection.clear();
    pushHistory();
    updateUI();
    renderCanvas();
    setStatus('Desenho limpo.');
  });
  dom.btnZoomIn.addEventListener('click', () => setZoom(state.zoom * 1.15));
  dom.btnZoomOut.addEventListener('click', () => setZoom(state.zoom / 1.15));
  dom.btnZoomFit.addEventListener('click', () => { fitGridToViewport(); setStatus('Grade enquadrada.'); });

  dom.btnPaintSel.addEventListener('click', () => {
    if (state.selection.size === 0) return;
    let changed = false;
    for (const idx of state.selection) if (state.cells[idx] !== state.activeColor) { state.cells[idx] = state.activeColor; changed = true; }
    if (changed) { state.activePreset = null; pushHistory(); updateUI(); renderCanvas(); setStatus(`${state.selection.size} peça(s) pintada(s).`); }
  });

  dom.btnEraseSel.addEventListener('click', () => {
    if (state.selection.size === 0) return;
    let changed = false;
    for (const idx of state.selection) if (state.cells[idx] !== 0) { state.cells[idx] = 0; changed = true; }
    if (changed) { state.activePreset = null; pushHistory(); updateUI(); renderCanvas(); setStatus(`${state.selection.size} peça(s) apagada(s).`); }
  });

  dom.btnClearSel.addEventListener('click', () => { state.selection.clear(); state.anchorCell = null; updateUI(); renderCanvas(); setStatus('Seleção solta.'); });

  // Modal "Como usar" + Fallback light-dismiss
  dom.btnHelp.addEventListener('click', () => dom.helpDialog.showModal());
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, d) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    let downOut = false;
    dom.helpDialog.addEventListener('pointerdown', (e) => { downOut = outside(e, dom.helpDialog); });
    dom.helpDialog.addEventListener('pointerup', (e) => { if (downOut && outside(e, dom.helpDialog)) dom.helpDialog.close(); });
  }

  // Atalhos de teclado
  window.addEventListener('keydown', (e) => {
    if (dom.helpDialog.open) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    const k = e.key.toLowerCase();
    if (k === 'p') setTool('brush');
    else if (k === 'b') setTool('eraser');
    else if (k === 'r') setTool('select');
    else if (k === 'm') setTool('pan');
    else if (e.key === 'Escape' && state.selection.size > 0) { state.selection.clear(); updateUI(); renderCanvas(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selection.size > 0) { e.preventDefault(); dom.btnEraseSel.click(); }
  });

  // =========================================================================
  // Exportação em Imagem PNG (Pronta para enviar no WhatsApp pelo celular)
  // =========================================================================
  dom.btnPng.addEventListener('click', () => {
    const stats = getStats();
    const outW = 1200;
    const outH = 900;
    const off = document.createElement('canvas');
    off.width = outW;
    off.height = outH;
    const octx = off.getContext('2d');

    // Fundo escuro
    octx.fillStyle = '#090a0c';
    octx.fillRect(0, 0, outW, outH);

    // Banner topo
    octx.fillStyle = '#111317';
    octx.fillRect(0, 0, outW, 108);
    octx.fillStyle = '#38d42f';
    octx.fillRect(0, 108, outW, 4);

    octx.fillStyle = '#38d42f';
    octx.font = '700 16px Inter, system-ui, sans-serif';
    octx.fillText('BELLAPLAST · PISO ESTÉTICO 3D · PIRAQUARA/PR', 48, 42);
    octx.fillStyle = '#f4f6f8';
    octx.font = '800 30px Outfit, Inter, system-ui, sans-serif';
    octx.fillText(`Projeto Piso Modular ${TILE_CM}×${TILE_CM}×${TILE_THICKNESS} cm`, 48, 82);

    octx.textAlign = 'right';
    octx.fillStyle = '#a6aebc';
    octx.font = '600 17px Inter, system-ui, sans-serif';
    octx.fillText('WhatsApp: (41) 99102-0174  ·  @bella__plast', outW - 48, 68);
    octx.textAlign = 'left';

    // Área do diagrama
    const boxX = 48;
    const boxY = 136;
    const boxW = outW - 96;
    const boxH = 520;
    octx.fillStyle = '#12151a';
    octx.fillRect(boxX, boxY, boxW, boxH);
    octx.strokeStyle = '#262b35';
    octx.lineWidth = 2;
    octx.strokeRect(boxX, boxY, boxW, boxH);

    const pad = 64;
    const tilePx = Math.min((boxW - pad * 2) / stats.cols, (boxH - pad * 2) / stats.rows);
    const gridW = tilePx * stats.cols;
    const gridH = tilePx * stats.rows;
    const ox = Math.round(boxX + (boxW - gridW) / 2);
    const oy = Math.round(boxY + (boxH - gridH) / 2);

    drawRamps(octx, ox, oy, gridW, gridH, tilePx);
    const gap = tilePx >= 10 ? 1.2 : 0.5;
    for (let r = 0; r < stats.rows; r++) {
      for (let c = 0; c < stats.cols; c++) {
        const cid = state.cells[cellIndex(c, r)];
        octx.fillStyle = cid > 0 ? COLOR_BY_NUM.get(cid).hex : '#20242c';
        octx.fillRect(ox + c * tilePx + gap / 2, oy + r * tilePx + gap / 2, tilePx - gap, tilePx - gap);
      }
    }
    octx.strokeStyle = '#38d42f';
    octx.lineWidth = 1.8;
    octx.strokeRect(ox, oy, gridW, gridH);

    if (state.showCar) {
      drawCarOverlay(octx, ox, oy, gridW, gridH, tilePx);
    }

    octx.fillStyle = '#38d42f';
    octx.font = '700 16px Inter, system-ui, sans-serif';
    octx.textAlign = 'center';
    octx.fillText(`${fmtNum(stats.gridWidthM)} m (${stats.cols} placas)`, ox + gridW / 2, oy - 16);
    octx.textAlign = 'left';

    // Resumo no rodapé da imagem
    const sumY = 696;
    octx.fillStyle = '#f4f6f8';
    octx.font = '800 22px Outfit, Inter, system-ui, sans-serif';
    octx.fillText(
      `Medidas: ${fmtNum(stats.widthM)} × ${fmtNum(stats.lengthM)} m   |   Área total: ${fmtNum(stats.gridArea)} m²   |   ${stats.painted} placas`,
      48,
      sumY
    );

    let px = 48;
    let py = sumY + 42;
    octx.font = '700 16px Inter, system-ui, sans-serif';
    for (const item of stats.breakdown) {
      const label = `${item.name}: ${item.count}`;
      const w = octx.measureText(label).width + 44;
      if (px + w > outW - 48) { px = 48; py += 42; }
      octx.fillStyle = '#1b1f27';
      octx.fillRect(px, py - 22, w, 32);
      octx.fillStyle = item.hex;
      octx.fillRect(px + 10, py - 14, 16, 16);
      octx.fillStyle = '#f4f6f8';
      octx.fillText(label, px + 34, py);
      px += w + 12;
    }
    if (stats.rampCount > 0) {
      const rLabel = `Rampas (${stats.rampColorName}): ${stats.rampCount}${stats.cornerCount ? ` + ${stats.cornerCount} cantos` : ''}`;
      octx.fillStyle = '#38d42f';
      octx.fillText(rLabel, 48, outH - 42);
    }

    const a = document.createElement('a');
    a.href = off.toDataURL('image/png');
    a.download = 'projeto-piso-bellaplast.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStatus('Imagem PNG gerada — pronta para enviar no WhatsApp!');
  });

  // =========================================================================
  // Exportação em PDF Vetorial Nativo
  // =========================================================================
  function pdfEscape(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code === 40 || code === 41 || code === 92) out += '\\' + str[i];
      else if (code >= 32 && code <= 126) out += str[i];
      else if (code >= 160 && code <= 255) out += '\\' + code.toString(8).padStart(3, '0');
      else out += ' ';
    }
    return out;
  }

  function rgbPdf(hex) {
    const [r, g, b] = hexToRgb(hex);
    return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)}`;
  }

  function generatePdfBytes() {
    const stats = getStats();
    const pageW = 595.28;
    const pageH = 841.89;
    const margin = 36;
    const contentW = pageW - margin * 2;
    const ops = [];
    const yPdf = (topY) => (pageH - topY).toFixed(2);
    const rectFill = (x, topY, w, h, hex) => {
      ops.push(`${rgbPdf(hex)} rg`, `${x.toFixed(2)} ${(pageH - topY - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    };
    const rectStroke = (x, topY, w, h, hex, lw = 0.75) => {
      ops.push(`${rgbPdf(hex)} RG ${lw.toFixed(2)} w`, `${x.toFixed(2)} ${(pageH - topY - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    };
    const drawText = (text, x, topY, size, font = 'F1', hex = '#16191f') => {
      ops.push(`${rgbPdf(hex)} rg BT /${font} ${size} Tf ${x.toFixed(2)} ${yPdf(topY)} Td (${pdfEscape(text)}) Tj ET`);
    };
    const today = new Date().toLocaleDateString('pt-BR');

    rectFill(0, 0, pageW, 82, '#090a0c');
    rectFill(0, 82, pageW, 3.5, '#38d42f');
    rectFill(margin, 24, 11, 11, '#38d42f');
    rectFill(margin + 14, 24, 11, 11, '#2f3542');
    rectFill(margin, 38, 11, 11, '#2f3542');
    rectFill(margin + 14, 38, 11, 11, '#38d42f');
    drawText('BELLAPLAST - PISO ESTÉTICO 3D · PIRAQUARA/PR', margin + 36, 33, 8.2, 'F2', '#38d42f');
    drawText('Projeto de piso modular 33x33x1,4 cm', margin + 36, 54, 16.5, 'F2', '#f4f6f8');
    drawText('WhatsApp: (41) 99102-0174', pageW - margin - 118, 49, 8.5, 'F1', '#a6aebc');

    const stripY = 100;
    const stripH = stats.isRounded ? 68 : 54;
    rectFill(margin, stripY, contentW, stripH, '#f5f7f9');
    rectStroke(margin, stripY, contentW, stripH, '#dce1e8', 0.8);
    const colW = contentW / 4;
    [
      { label: 'MEDIDAS INFORMADAS', value: `${fmtNum(stats.widthM)} x ${fmtNum(stats.lengthM)} m` },
      { label: 'ÁREA TOTAL', value: `${fmtNum(stats.gridArea)} m²` },
      { label: 'GRADE 33x33 CM', value: `${stats.cols} col. x ${stats.rows} lin.` },
      { label: 'RAMPAS / CANTOS', value: stats.rampCount > 0 ? `${stats.rampCount}${stats.cornerCount ? ' + 4c' : ''}` : 'Sem rampas' },
    ].forEach((s, i) => {
      drawText(s.label, margin + 12 + i * colW, stripY + 19, 7.2, 'F2', '#646c7a');
      drawText(s.value, margin + 12 + i * colW, stripY + 38, 11, 'F2', '#0f1216');
    });
    if (stats.isRounded) {
      drawText(
        `Obs.: Grade ajustada em múltiplos de 33 cm (${fmtNum(stats.gridWidthM)} x ${fmtNum(stats.gridLengthM)} m).`,
        margin + 12,
        stripY + 56,
        8,
        'F1',
        '#555c6a'
      );
    }

    const diagBoxY = stripY + stripH + 16;
    const diagBoxH = 360;
    rectFill(margin, diagBoxY, contentW, diagBoxH, '#0d1014');
    rectStroke(margin, diagBoxY, contentW, diagBoxH, '#262b35', 1);
    const availW = contentW - 56;
    const availH = diagBoxH - 48;
    const tilePt = Math.min(availW / stats.cols, availH / stats.rows);
    const drawW = tilePt * stats.cols;
    const drawH = tilePt * stats.rows;
    const startX = margin + 36 + (availW - drawW) / 2;
    const startY = diagBoxY + 28 + (availH - drawH) / 2;

    drawText(`${fmtNum(stats.gridWidthM)} m (${stats.cols} placas)`, startX, startY - 9, 8.2, 'F2', '#38d42f');
    drawText(`${fmtNum(stats.gridLengthM)} m`, margin + 8, startY + drawH / 2 + 3, 7.5, 'F1', '#a6aebc');

    const tileGap = tilePt >= 8 ? 0.6 : 0.25;
    for (let r = 0; r < stats.rows; r++) {
      for (let c = 0; c < stats.cols; c++) {
        const cid = state.cells[cellIndex(c, r)];
        rectFill(
          startX + c * tilePt + tileGap * 0.5,
          startY + r * tilePt + tileGap * 0.5,
          tilePt - tileGap,
          tilePt - tileGap,
          cid > 0 ? COLOR_BY_NUM.get(cid).hex : '#20242c'
        );
      }
    }
    rectStroke(startX, startY, drawW, drawH, '#38d42f', 0.8);

    const breakY = diagBoxY + diagBoxH + 22;
    drawText('Placas por cor e acabamento', margin, breakY, 13, 'F2', '#0f1216');
    drawText(
      `${stats.painted} placas${stats.empty > 0 ? ` (${stats.empty} sem cor)` : ''}  |  Valor: ${stats.estimatedValueLabel}`,
      margin,
      breakY + 16,
      9,
      'F1',
      '#555c6a'
    );

    const items = [...stats.breakdown.map((b) => ({ name: b.name, hex: b.hex, detail: `${b.count} placas  |  ${fmtNum(b.area)} m²` }))];
    if (stats.rampCount > 0) {
      items.push({
        name: `Rampas (${stats.rampColorName})`,
        hex: stats.rampColorHex,
        detail: `${stats.rampCount} rampas${stats.cornerCount ? ` + ${stats.cornerCount} cantos` : ''}`,
      });
    }

    const cardGap = 10;
    const cardW = (contentW - cardGap) / 2;
    const cardH = 26;
    items.forEach((item, idx) => {
      const cx = margin + (idx % 2) * (cardW + cardGap);
      const cy = breakY + 28 + Math.floor(idx / 2) * (cardH + 7);
      if (cy + cardH > pageH - 46) return;
      rectFill(cx, cy, cardW, cardH, '#f6f8fa');
      rectStroke(cx, cy, cardW, cardH, '#dfe4ec', 0.7);
      rectFill(cx + 8, cy + 7, 12, 12, item.hex);
      rectStroke(cx + 8, cy + 7, 12, 12, '#bfc6d2', 0.5);
      drawText(item.name, cx + 27, cy + 16.5, 9, 'F2', '#16191f');
      drawText(item.detail, cx + 132, cy + 16.5, 8.6, 'F1', '#48505e');
    });

    rectFill(margin, pageH - 36, contentW, 0.7, '#dce1e8');
    drawText('BellaPlast — Piso Estético 3D · @bella__plast · (41) 99102-0174', margin, pageH - 20, 8.2, 'F1', '#646c7a');
    drawText(today, pageW - margin - 48, pageH - 20, 8.2, 'F1', '#646c7a');

    const stream = ops.join('\n');
    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
      `6 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) { offsets.push(pdf.length); pdf += obj; }
    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
    return bytes;
  }

  dom.btnPdf.addEventListener('click', () => {
    const blob = new Blob([generatePdfBytes()], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'projeto-piso-bellaplast.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatus('PDF do projeto gerado.');
  });

  window.BellaPlastSimulator = {
    getState: () => ({ ...state, stats: getStats() }),
    setMainColor(colorSlug) {
      const c = COLOR_BY_SLUG.get(colorSlug);
      if (!c) return;
      state.activeColor = c.numId;
      updateColorSelectionUI();
      setStatus(`Cor ativa selecionada: ${c.name}. Clique ou arraste na grade para pintar.`);
    },
    buildWhatsAppUrl,
  };

  new ResizeObserver(() => renderCanvas()).observe(dom.viewport);

  buildSwatches();
  pushHistory();
  updateUI();
  requestAnimationFrame(() => fitGridToViewport());
})();
