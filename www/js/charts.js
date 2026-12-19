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

  StudyApp.charts = {
    renderDonut,
    renderBars
  };
})(window.StudyApp);
