/**
 * views/stats.js
 * Tela "Estatísticas" em dois níveis:
 *  - Nível 1: Gráfico de tempo total por matéria (rosca + barras clicáveis)
 *  - Nível 2: Ao clicar em uma matéria, exibe a distribuição entre os assuntos dela
 * Inclui filtros por período e sinalização de segmentos truncados.
 */
(function (StudyApp) {
  'use strict';

  const PERIODS = [
    { id: 'all', label: 'Todo período' },
    { id: 'month', label: 'Este mês' },
    { id: '30d', label: 'Últimos 30 dias' },
    { id: '7d', label: 'Últimos 7 dias' },
    { id: 'today', label: 'Hoje' }
  ];

  let activePeriod = 'all';
  let drillSubjectId = null;
  let activeChartType = 'donut';

  function renderChartPanel(items, interactive) {
    const types = [
      { id: 'donut', label: 'Rosca' },
      { id: 'pie', label: 'Pizza' },
      { id: 'bars', label: 'Barras' }
    ];
    let chart;
    if (activeChartType === 'pie') {
      chart = StudyApp.charts.renderPie(items, { interactive });
    } else if (activeChartType === 'bars') {
      chart = StudyApp.charts.renderBars(items, {
        clickable: interactive,
        actionHint: 'Ver assuntos →'
      });
    } else {
      const total = items.reduce((sum, item) => sum + item.value, 0);
      chart = `<div class="stats-charts-grid">${StudyApp.charts.renderDonut(items, {
        centerLabel: 'Total',
        centerValue: StudyApp.time.formatDuration(total),
        interactive
      })}${StudyApp.charts.renderBars(items, { clickable: interactive, actionHint: 'Ver assuntos →' })}</div>`;
    }
    return `<div class="chart-switcher" role="group" aria-label="Tipo de gráfico">
      ${types.map((type) => `<button type="button" class="chart-type-btn ${activeChartType === type.id ? 'active' : ''}" data-chart-mode="${type.id}" aria-pressed="${activeChartType === type.id}">${type.label}</button>`).join('')}
    </div><div class="chart-display ${activeChartType === 'pie' ? 'pie-display' : ''}">${chart}</div>`;
  }

  function bindChartSwitcher(container) {
    container.querySelectorAll('[data-chart-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        activeChartType = button.dataset.chartMode;
        render(container);
      });
    });
  }

  /** Filtra segmentos fechados de acordo com o período selecionado. */
  function getFilteredSegments() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 24 * StudyApp.time.MS_HOUR;

    let minStart = 0;
    if (activePeriod === 'today') {
      minStart = todayStart;
    } else if (activePeriod === '7d') {
      minStart = todayStart - 6 * dayMs;
    } else if (activePeriod === '30d') {
      minStart = todayStart - 29 * dayMs;
    } else if (activePeriod === 'month') {
      minStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    }

    return StudyApp.state.segments.filter(
      (seg) => seg.endTime != null && seg.startTime >= minStart
    );
  }

  /** Agrega segmentos por matéria. */
  function aggregateBySubject(segments) {
    const map = new Map();
    for (const seg of segments) {
      const sub = StudyApp.resolveSubject(seg);
      let entry = map.get(sub.id);
      if (!entry) {
        entry = {
          id: sub.id,
          label: sub.name,
          color: sub.color,
          deleted: sub.deleted,
          value: 0,
          count: 0,
          truncatedCount: 0
        };
        map.set(sub.id, entry);
      }
      entry.value += seg.durationMs || 0;
      entry.count += 1;
      if (seg.truncated) entry.truncatedCount += 1;
    }
    return [...map.values()].sort((a, b) => b.value - a.value);
  }

  /** Agrega segmentos de uma matéria específica por assunto, com cores distintas. */
  function aggregateByTopic(segments, subjectColor) {
    const map = new Map();
    for (const seg of segments) {
      const top = StudyApp.resolveTopic(seg);
      let entry = map.get(top.id);
      if (!entry) {
        entry = {
          id: top.id,
          label: top.name,
          deleted: top.deleted,
          value: 0,
          count: 0,
          truncatedCount: 0
        };
        map.set(top.id, entry);
      }
      entry.value += seg.durationMs || 0;
      entry.count += 1;
      if (seg.truncated) entry.truncatedCount += 1;
    }

    const palette = [
      subjectColor,
      ...StudyApp.SUBJECT_COLORS.filter(
        (c) => c.toLowerCase() !== String(subjectColor || '').toLowerCase()
      )
    ];

    return [...map.values()]
      .sort((a, b) => b.value - a.value)
      .map((item, idx) => ({
        ...item,
        color: palette[idx % palette.length]
      }));
  }

  function buildAnalysis(segments) {
    const daily = new Map();
    const weekdays = Array.from({ length: 7 }, (_, day) => ({
      label: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][day], value: 0
    }));
    segments.forEach((seg) => {
      const date = new Date(seg.startTime);
      const key = StudyApp.time.toDateKey(seg.startTime);
      const item = daily.get(key) || { key, date, value: 0 };
      item.value += seg.durationMs || 0;
      daily.set(key, item);
      weekdays[date.getDay()].value += seg.durationMs || 0;
    });
    const days = [...daily.values()].sort((a, b) => a.date - b.date).slice(-14).map((item) => ({
      ...item,
      label: item.date.toLocaleDateString('pt-BR'),
      shortLabel: item.date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    }));
    return { days, weekdays };
  }

  function renderPeriodFilters() {
    const esc = StudyApp.escapeHtml;
    return `
      <div class="filter-pills" role="group" aria-label="Filtrar período">
        ${PERIODS.map(
          (p) => `
            <button
              type="button"
              class="filter-pill ${activePeriod === p.id ? 'active' : ''}"
              data-period="${p.id}"
            >${esc(p.label)}</button>
          `
        ).join('')}
      </div>
    `;
  }

  function bindPeriodFilters(container) {
    container.querySelectorAll('[data-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePeriod = btn.dataset.period;
        render(container);
      });
    });
  }

  function render(container) {
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const segments = getFilteredSegments();

    // ---------- Nível 2: Detalhamento por assuntos da matéria ----------
    if (drillSubjectId) {
      const subjectSegments = segments.filter(
        (seg) => StudyApp.resolveSubject(seg).id === drillSubjectId
      );

      // Descobre metadados da matéria (mesmo se removida ou sem registros neste período)
      const registeredSubject = StudyApp.state.subjects.find((s) => s.id === drillSubjectId);
      const anyHistoricalSeg = StudyApp.state.segments.find(
        (seg) => StudyApp.resolveSubject(seg).id === drillSubjectId
      );
      const subjectInfo = registeredSubject
        ? {
            id: registeredSubject.id,
            name: registeredSubject.name,
            color: registeredSubject.color,
            deleted: false
          }
        : anyHistoricalSeg
          ? StudyApp.resolveSubject(anyHistoricalSeg)
          : null;

      if (!subjectInfo) {
        drillSubjectId = null;
      } else {
        const topicItems = aggregateByTopic(subjectSegments, subjectInfo.color);
        const totalMs = topicItems.reduce((sum, i) => sum + i.value, 0);
        const totalSegs = subjectSegments.length;
        const truncCount = subjectSegments.filter((s) => s.truncated).length;

        container.innerHTML = `
          <div class="view-header">
            <div>
              <div class="breadcrumb" style="margin-bottom:6px;">
                <button type="button" class="breadcrumb-btn" id="btn-stats-back">
                  ${ICONS.chevronLeft} Todas as matérias
                </button>
                <span aria-hidden="true">/</span>
                <span style="display:inline-flex;align-items:center;gap:7px;color:var(--text-primary);font-weight:600;">
                  <span class="color-dot" style="background:${esc(subjectInfo.color)}"></span>
                  ${esc(subjectInfo.name)}
                </span>
              </div>
              <h1 class="view-title">${esc(subjectInfo.name)}</h1>
              <p class="view-subtitle">Distribuição do tempo estudado entre os assuntos desta matéria.</p>
            </div>
          </div>

          ${renderPeriodFilters()}

          <div class="kpi-grid">
            <div class="kpi-card">
              <span class="kpi-label">Total na matéria</span>
              <span class="kpi-value">${StudyApp.time.formatDuration(totalMs)}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Assuntos estudados</span>
              <span class="kpi-value">${topicItems.length}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Segmentos</span>
              <span class="kpi-value">${totalSegs}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Truncados</span>
              <span class="kpi-value" style="${
                truncCount > 0 ? 'color:var(--warning-text);' : ''
              }">${truncCount}</span>
            </div>
          </div>

          <section class="card">
            ${
              topicItems.length === 0
                ? `
                  <div class="empty-state">
                    <div class="empty-icon">${ICONS.chart}</div>
                    <h2 class="empty-title">Sem registros neste período</h2>
                    <p class="empty-text">Não há segmentos salvos para ${esc(
                      subjectInfo.name
                    )} no período selecionado.</p>
                  </div>
                `
                : `
                  <div class="card-header">
                    <h2 class="card-title">Tempo por assunto</h2>
                    <span class="badge badge-neutral">Nível 2 · Detalhamento</span>
                  </div>
                  ${renderChartPanel(topicItems, false)}
                `
            }
          </section>
        `;

        container.querySelector('#btn-stats-back').addEventListener('click', () => {
          drillSubjectId = null;
          render(container);
        });
        bindPeriodFilters(container);
        bindChartSwitcher(container);
        return;
      }
    }

    // ---------- Nível 1: Visão geral por matéria ----------
    const subjectItems = aggregateBySubject(segments);
    const totalMs = subjectItems.reduce((sum, i) => sum + i.value, 0);
    const activeDays = new Set(segments.map((s) => StudyApp.time.toDateKey(s.startTime))).size;
    const truncCount = segments.filter((s) => s.truncated).length;
    const analysis = buildAnalysis(segments);

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Estatísticas</h1>
          <p class="view-subtitle">Clique em uma matéria no gráfico ou na lista para ver a distribuição entre seus assuntos.</p>
        </div>
      </div>

      ${renderPeriodFilters()}

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Tempo contabilizado</span>
          <span class="kpi-value">${StudyApp.time.formatDuration(totalMs)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Matérias estudadas</span>
          <span class="kpi-value">${subjectItems.length}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Dias ativos</span>
          <span class="kpi-value">${activeDays}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Truncados</span>
          <span class="kpi-value" style="${
            truncCount > 0 ? 'color:var(--warning-text);' : ''
          }">${truncCount}</span>
        </div>
      </div>

      <section class="card">
        ${
          subjectItems.length === 0
            ? `
              <div class="empty-state">
                <div class="empty-icon">${ICONS.chart}</div>
                <h2 class="empty-title">Ainda não há dados para exibir</h2>
                <p class="empty-text">Finalize pelo menos um segmento de estudo no período selecionado para gerar os gráficos.</p>
                <button type="button" class="btn btn-primary" id="btn-stats-go-study">${ICONS.play} Ir para Estudar</button>
              </div>
            `
            : `
              <div class="card-header">
                <h2 class="card-title">Tempo total por matéria</h2>
                <span class="badge badge-neutral">Nível 1 · Clique para detalhar</span>
              </div>
              ${renderChartPanel(subjectItems, true)}
            `
        }
      </section>
      ${subjectItems.length ? `
        <section class="stats-analysis-grid" aria-label="Análises de estudo">
          <article class="card analysis-card">
            <div class="card-header"><div><h2 class="card-title">Evolução diária</h2><p class="analysis-subtitle">Tempo estudado por dia, até os últimos 14 dias com registros.</p></div></div>
            ${analysis.days.length ? StudyApp.charts.renderDailyTrend(analysis.days) : '<p class="empty-text">Sem dados diários no período.</p>'}
          </article>
          <article class="card analysis-card">
            <div class="card-header"><div><h2 class="card-title">Estudo por dia da semana</h2><p class="analysis-subtitle">Total de tempo em cada dia da semana.</p></div></div>
            ${StudyApp.charts.renderWeekdayBars(analysis.weekdays)}
          </article>
        </section>
      ` : ''}
    `;

    bindPeriodFilters(container);
    bindChartSwitcher(container);

    const goStudyBtn = container.querySelector('#btn-stats-go-study');
    if (goStudyBtn) {
      goStudyBtn.addEventListener('click', () => StudyApp.navigate('study'));
    }

    const openSubject = (subjectId) => {
      drillSubjectId = subjectId;
      render(container);
    };

    container.querySelectorAll('[data-bar-id]').forEach((el) => {
      el.addEventListener('click', () => openSubject(el.dataset.barId));
    });

    container.querySelectorAll('[data-slice-id]').forEach((el) => {
      el.addEventListener('click', () => openSubject(el.dataset.sliceId));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openSubject(el.dataset.sliceId);
        }
      });
    });
  }

  StudyApp.views.stats = { render };
})(window.StudyApp);
