/**
 * charts.js
 * Renderização de gráficos SVG nativos (zero dependências externas, 100% offline).
 *  - Gráfico de rosca (Donut) interativo com legenda central
 *  - Gráfico de barras horizontais clicáveis para navegação em 2 níveis
 */
(function (StudyApp) {
  'use strict';

  /**
   * Gera um gráfico de rosca (donut) em SVG.
   * @param {Array} items [{ id, label, value, color }]
   * @param {object} opts { centerLabel, centerValue, interactive }
   */
  function renderDonut(items, opts) {
    const options = opts || {};
    const total = items.reduce((sum, i) => sum + i.value, 0);
    const size = 220;
    const strokeWidth = 28;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const cx = size / 2;
    const cy = size / 2;

    if (total <= 0 || items.length === 0) {
      return `
        <svg class="donut-svg" viewBox="0 0 ${size} ${size}" aria-hidden="true">
          <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="${strokeWidth}" />
        </svg>
      `;
    }

    let offset = 0;
    const gap = items.length > 1 ? 2.5 : 0;
    const slices = items
      .map((item) => {
        const fraction = item.value / total;
        const dash = Math.max(0.5, fraction * circumference - gap);
        const pct = Math.round(fraction * 1000) / 10;
        const title = `${StudyApp.escapeHtml(item.label)}: ${StudyApp.time.formatDuration(
          item.value
        )} (${pct.toFixed(1).replace('.', ',')}%)`;
        const slice = `
          <circle
            class="donut-slice"
            cx="${cx}"
            cy="${cy}"
            r="${radius}"
            fill="none"
            stroke="${StudyApp.escapeHtml(item.color)}"
            stroke-width="${strokeWidth}"
            stroke-dasharray="${dash.toFixed(2)} ${circumference.toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}"
            transform="rotate(-90 ${cx} ${cy})"
            ${options.interactive ? `data-slice-id="${StudyApp.escapeHtml(item.id)}" role="button" tabindex="0"` : ''}
          >
            <title>${title}</title>
          </circle>
        `;
        offset += fraction * circumference;
        return slice;
      })
      .join('');

    const centerLabel = StudyApp.escapeHtml(options.centerLabel || 'Total');
    const centerValue = StudyApp.escapeHtml(
      options.centerValue || StudyApp.time.formatDuration(total)
    );

    return `
      <div class="donut-wrap">
        <svg class="donut-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Gráfico de distribuição de tempo">
          <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="${strokeWidth}" />
          ${slices}
          <text x="${cx}" y="${cy - 8}" text-anchor="middle" fill="#94a3b8" font-size="12" font-weight="600">${centerLabel}</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#f1f5f9" font-size="22" font-weight="800" style="font-variant-numeric:tabular-nums;">${centerValue}</text>
        </svg>
      </div>
    `;
  }

  /**
   * Gera um gráfico de barras horizontais detalhado.
   * @param {Array} items [{ id, label, value, color, count, truncatedCount, deleted }]
   * @param {object} opts { clickable, actionHint }
   */
  function renderBars(items, opts) {
    const options = opts || {};
    const total = items.reduce((sum, i) => sum + i.value, 0);
    const maxVal = items.reduce((max, i) => Math.max(max, i.value), 0) || 1;
    const esc = StudyApp.escapeHtml;

    return `
      <div class="bar-chart">
        ${items
          .map((item) => {
            const pctTotal = total > 0 ? (item.value / total) * 100 : 0;
            const widthPct = Math.max(2, (item.value / maxVal) * 100);
            const segLabel = item.count === 1 ? '1 segmento' : `${item.count} segmentos`;
            const truncBadge =
              item.truncatedCount > 0
                ? `<span class="badge badge-warning">${item.truncatedCount} truncado${
                    item.truncatedCount > 1 ? 's' : ''
                  }</span>`
                : '';
            const deletedTag = item.deleted
              ? `<span class="badge badge-neutral">removida</span>`
              : '';
            const tag = options.clickable ? 'button' : 'div';
            const attrs = options.clickable
              ? `type="button" data-bar-id="${esc(item.id)}"`
              : '';

            return `
              <${tag} class="bar-item ${options.clickable ? 'clickable' : ''}" ${attrs}>
                <div class="bar-item-top">
                  <div class="bar-item-label">
                    <span class="color-dot" style="background:${esc(item.color)}"></span>
                    <span>${esc(item.label)}</span>
                    ${deletedTag}
                  </div>
                  <div class="bar-item-values">
                    <span class="bar-item-time">${StudyApp.time.formatDuration(item.value)}</span>
                    <span class="bar-item-pct">${pctTotal.toFixed(1).replace('.', ',')}%</span>
                  </div>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${widthPct.toFixed(1)}%;background:${esc(
                    item.color
                  )};"></div>
                </div>
                <div class="bar-item-foot">
                  <span>${segLabel}</span>
                  <div style="display:flex;align-items:center;gap:6px;">
                    ${truncBadge}
                    ${
                      options.clickable
                        ? `<span style="color:var(--accent-text);font-weight:600;">${esc(
                            options.actionHint || 'Ver assuntos →'
                          )}</span>`
                        : ''
                    }
                  </div>
                </div>
              </${tag}>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderDailyTrend(days) {
    const width = 640;
    const height = 220;
    const pad = { top: 18, right: 16, bottom: 36, left: 16 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const max = Math.max(1, ...days.map((d) => d.value));
    const points = days.map((day, index) => ({
      ...day,
      x: pad.left + (days.length <= 1 ? plotW / 2 : (index / (days.length - 1)) * plotW),
      y: pad.top + plotH - (day.value / max) * plotH
    }));
    const path = points.map((p, i) => `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const esc = StudyApp.escapeHtml;
    return `<div class="analysis-chart-wrap"><svg class="analysis-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolução diária do tempo de estudo">
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" class="analysis-axis" />
      <path d="${path}" class="trend-line" />
      ${points.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="4" class="trend-point"><title>${esc(p.label)}: ${StudyApp.time.formatDuration(p.value)}</title></circle>`).join('')}
      ${points.map((p, i) => (i % Math.max(1, Math.ceil(points.length / 7)) === 0 || i === points.length - 1 ? `<text x="${p.x}" y="${height - 10}" text-anchor="middle" class="analysis-label">${esc(p.shortLabel)}</text>` : '')).join('')}
    </svg></div>`;
  }

  function renderPie(items, opts) {
    const options = opts || {};
    const total = items.reduce((sum, item) => sum + item.value, 0);
    const size = 240;
    const center = size / 2;
    const radius = 108;
    if (!total || !items.length) return '';
    let angle = -Math.PI / 2;
    const esc = StudyApp.escapeHtml;
    const slices = items.map((item) => {
      const next = angle + (item.value / total) * Math.PI * 2;
      const x1 = center + radius * Math.cos(angle);
      const y1 = center + radius * Math.sin(angle);
      const x2 = center + radius * Math.cos(next);
      const y2 = center + radius * Math.sin(next);
      const largeArc = next - angle > Math.PI ? 1 : 0;
      const d = items.length === 1
        ? `M ${center} ${center - radius} A ${radius} ${radius} 0 1 1 ${center - 0.01} ${center - radius} Z`
        : `M ${center} ${center} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
      const pct = (item.value / total * 100).toFixed(1).replace('.', ',');
      const title = `${esc(item.label)}: ${StudyApp.time.formatDuration(item.value)} (${pct}%)`;
      const path = `<path d="${d}" fill="${esc(item.color)}" stroke="var(--bg-surface)" stroke-width="2" ${options.interactive ? `class="pie-slice" data-slice-id="${esc(item.id)}" role="button" tabindex="0"` : ''}><title>${title}</title></path>`;
      angle = next;
      return path;
    }).join('');
    return `<div class="pie-wrap"><svg class="pie-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Gráfico de pizza da distribuição do tempo">${slices}</svg></div>`;
  }

  function renderWeekdayBars(items) {
    const max = Math.max(1, ...items.map((item) => item.value));
    return `<div class="weekday-chart">${items.map((item) => `<div class="weekday-row"><span class="weekday-label">${StudyApp.escapeHtml(item.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(item.value ? 3 : 0, item.value / max * 100).toFixed(1)}%;background:var(--accent);"></div></div><span class="weekday-value">${item.value ? StudyApp.time.formatDuration(item.value) : '—'}</span></div>`).join('')}</div>`;
  }

  StudyApp.charts = {
    renderDonut,
    renderBars,
    renderPie,
    renderDailyTrend,
    renderWeekdayBars
  };
})(window.StudyApp);
