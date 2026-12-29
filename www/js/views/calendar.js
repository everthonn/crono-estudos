/**
 * views/calendar.js
 * Tela "Calendário / Histórico":
 *  - Grade mensal estilo mapa de calor mostrando dias estudados e tempo total por dia
 *  - Indicador visual (ponto âmbar) em dias que possuem segmentos truncados
 *  - Painel lateral/inferior com as sessões e segmentos do dia selecionado
 *  - Opção para excluir segmentos já encerrados
 */
(function (StudyApp) {
  'use strict';

  const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth(); // 0..11
  let selectedDateKey = StudyApp.time.toDateKey(Date.now());

  /** Agrupa todos os segmentos finalizados por chave de data local (YYYY-MM-DD). */
  function groupClosedSegmentsByDay() {
    const map = new Map();
    for (const seg of StudyApp.state.segments) {
      if (seg.endTime == null) continue;
      const key = StudyApp.time.toDateKey(seg.startTime);
      let entry = map.get(key);
      if (!entry) {
        entry = { totalMs: 0, truncatedCount: 0, segments: [], sessionIds: new Set() };
        map.set(key, entry);
      }
      entry.totalMs += seg.durationMs || 0;
      if (seg.truncated) entry.truncatedCount += 1;
      entry.segments.push(seg);
      entry.sessionIds.add(seg.sessionId);
    }
    return map;
  }

  /** Define nível de intensidade visual (0..4) para colorir a célula do dia. */
  function getIntensityLevel(totalMs, maxMonthMs) {
    if (!totalMs || totalMs <= 0) return 0;
    const ratio = maxMonthMs > 0 ? totalMs / maxMonthMs : 0;
    if (ratio >= 0.75) return 4;
    if (ratio >= 0.5) return 3;
    if (ratio >= 0.25) return 2;
    return 1;
  }

  /** Constrói o resumo das sessões de um único dia para o painel de detalhes. */
  function renderDayDetails(dayData, dateKey) {
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const fullDate = StudyApp.time.formatFullDate(dateKey);

    if (!dayData || dayData.segments.length === 0) {
      return `
        <div class="card-header" style="margin-bottom:8px;">
          <div>
            <h2 class="card-title">${esc(fullDate)}</h2>
            <p class="view-subtitle" style="margin-top:2px;">Nenhum estudo registrado nesta data.</p>
          </div>
        </div>
        <div class="empty-state" style="padding:26px 12px;">
          <div class="empty-icon">${ICONS.calendar}</div>
          <p class="empty-text">Selecione um dia destacado no calendário para ver os segmentos estudados.</p>
        </div>
      `;
    }

    // Agrupa os segmentos e descansos do dia por sessionId
    // (descansos NÃO entram em dayData.totalMs nem em gráficos!)
    const bySession = new Map();
    for (const seg of dayData.segments) {
      let group = bySession.get(seg.sessionId);
      if (!group) {
        group = { segs: [], breaks: [] };
        bySession.set(seg.sessionId, group);
      }
      group.segs.push(seg);
    }

    const dayBreaks = StudyApp.state.breaks.filter(
      (b) => b.endTime != null && StudyApp.time.toDateKey(b.startTime) === dateKey
    );
    for (const brk of dayBreaks) {
      let group = bySession.get(brk.sessionId);
      if (!group) {
        group = { segs: [], breaks: [] };
        bySession.set(brk.sessionId, group);
      }
      group.breaks.push(brk);
    }

    const sessionGroups = [...bySession.entries()]
      .map(([sessionId, group]) => {
        const segs = group.segs.sort((a, b) => a.startTime - b.startTime);
        const breaks = group.breaks.sort((a, b) => a.startTime - b.startTime);
        const timeline = [
          ...segs.map((item) => ({ kind: 'segment', item, sortTime: item.startTime })),
          ...breaks.map((item) => ({ kind: 'break', item, sortTime: item.startTime }))
        ].sort((a, b) => a.sortTime - b.sortTime);
        const start = timeline[0].item.startTime;
        const end = timeline.reduce((max, t) => Math.max(max, t.item.endTime || t.item.startTime), start);
        const countedSum = segs.reduce((sum, s) => sum + (s.durationMs || 0), 0);
        const breaksSum = breaks.reduce((sum, b) => sum + (b.durationMs || 0), 0);
        return { sessionId, segs, breaks, timeline, start, end, countedSum, breaksSum };
      })
      .sort((a, b) => b.start - a.start);

    const sessionsCount = sessionGroups.length;
    const segCount = dayData.segments.length;
    const totalBreaksMs = dayBreaks.reduce((sum, b) => sum + (b.durationMs || 0), 0);
    const truncNote =
      dayData.truncatedCount > 0
        ? ` · <span style="color:var(--warning-text);font-weight:600;">${dayData.truncatedCount} truncado${
            dayData.truncatedCount > 1 ? 's' : ''
          }</span>`
        : '';
    const breaksNote =
      totalBreaksMs > 0
        ? ` · <span style="color:#67e8f9;">Descansos: ${StudyApp.time.formatDuration(totalBreaksMs)} (fora do total)</span>`
        : '';

    return `
      <div class="card-header" style="align-items:flex-start;">
        <div style="min-width:0;">
          <h2 class="card-title">${esc(fullDate)}</h2>
          <p class="view-subtitle" style="margin-top:3px;">
            ${sessionsCount} sessão${sessionsCount === 1 ? '' : 'ões'} · ${segCount} segmento${
              segCount === 1 ? '' : 's'
            }${truncNote}${breaksNote}
          </p>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Total</div>
          <div class="tabular" style="font-size:20px;font-weight:800;color:var(--text-primary);">
            ${StudyApp.time.formatDuration(dayData.totalMs)}
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;">
        ${sessionGroups
          .map(
            (group) => `
              <div class="session-group">
                <div class="session-group-head">
                  <span>Sessão · ${StudyApp.time.formatTimeRange(group.start, group.end)}</span>
                  <span class="tabular" style="color:var(--text-primary);">
                    ${StudyApp.time.formatDuration(group.countedSum)}${
                      group.breaksSum > 0
                        ? ` <span style="color:#67e8f9;font-weight:500;">(+${StudyApp.time.formatDuration(
                            group.breaksSum
                          )} pausa)</span>`
                        : ''
                    }
                  </span>
                </div>
                <div class="segment-list">
                  ${group.timeline
                    .map((entry) => {
                      if (entry.kind === 'break') {
                        const brk = entry.item;
                        return `
                          <div class="segment-row is-break">
                            <div class="segment-left">
                              <div class="segment-color-bar" style="background:#06b6d4"></div>
                              <div class="segment-info">
                                <div class="segment-title-line">
                                  <span class="segment-topic" style="display:inline-flex;align-items:center;gap:6px;color:#67e8f9;">
                                    <span style="width:14px;height:14px;display:inline-flex;">${ICONS.coffee}</span>
                                    Descanso
                                  </span>
                                  <span class="badge badge-break">Não contabilizado</span>
                                  ${brk.skipped ? '<span class="badge badge-neutral">Pulado</span>' : ''}
                                </div>
                                <div class="segment-meta">
                                  Pausa Pomodoro · Ciclo ${brk.cycle || 1} · ${StudyApp.time.formatTimeRange(
                                    brk.startTime,
                                    brk.endTime
                                  )}
                                </div>
                              </div>
                            </div>
                            <div class="segment-right">
                              <div class="segment-duration" style="color:#a5f3fc;">
                                ${StudyApp.time.formatDuration(brk.durationMs)}
                              </div>
                            </div>
                          </div>
                        `;
                      }

                      const seg = entry.item;
                      const sub = StudyApp.resolveSubject(seg);
                      const top = StudyApp.resolveTopic(seg);
                      const limitLabel = seg.maxDurationSnapshotMs
                        ? StudyApp.time.formatLimit(seg.maxDurationSnapshotMs)
                        : StudyApp.time.formatLimit(StudyApp.state.settings.maxSegmentMs);
                      return `
                        <div class="segment-row ${seg.truncated ? 'is-truncated' : ''}">
                          <div class="segment-left">
                            <div class="segment-color-bar" style="background:${esc(sub.color)}"></div>
                            <div class="segment-info">
                              <div class="segment-title-line">
                                <span class="segment-topic">${esc(top.name)}</span>
                                ${
                                  typeof seg.pomodoroCycle === 'number'
                                    ? `<span class="badge badge-neutral">Ciclo ${seg.pomodoroCycle}</span>`
                                    : ''
                                }
                                ${
                                  seg.truncated
                                    ? `<span class="badge badge-warning" title="Excedeu o limite de ${esc(
                                        limitLabel
                                      )}">Truncado</span>`
                                    : ''
                                }
                              </div>
                              <div class="segment-meta">
                                ${esc(sub.name)} · ${StudyApp.time.formatTimeRange(
                                  seg.startTime,
                                  seg.endTime
                                )}
                              </div>
                              ${seg.note ? `<p class="calendar-segment-note">${esc(seg.note)}</p>` : ''}
                            </div>
                          </div>
                          <div class="segment-right">
                            <div class="segment-duration">
                              ${StudyApp.time.formatDuration(seg.durationMs)}
                              ${
                                seg.truncated
                                  ? `<span class="segment-duration-sub" title="Tempo real decorrido antes de aplicar o limite de ${esc(
                                      limitLabel
                                    )}">Bruto: ${StudyApp.time.formatDuration(
                                      seg.rawDurationMs
                                    )}</span>`
                                  : ''
                              }
                            </div>
                            <button
                              type="button"
                              class="icon-btn danger"
                              data-delete-segment="${esc(seg.id)}"
                              title="Excluir registro"
                              aria-label="Excluir segmento de ${esc(top.name)}"
                            >${ICONS.trash}</button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `
          )
          .join('')}
      </div>
    `;
  }

  function render(container) {
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const todayKey = StudyApp.time.toDateKey(Date.now());
    const byDay = groupClosedSegmentsByDay();

    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startWeekday = firstDayOfMonth.getDay(); // 0 = Dom
    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;

    // KPIs do mês exibido
    let monthTotalMs = 0;
    let monthDaysCount = 0;
    let monthTruncated = 0;
    let maxMonthMs = 0;

    for (const [key, data] of byDay.entries()) {
      if (!key.startsWith(monthPrefix)) continue;
      monthTotalMs += data.totalMs;
      monthDaysCount += 1;
      monthTruncated += data.truncatedCount;
      if (data.totalMs > maxMonthMs) maxMonthMs = data.totalMs;
    }

    const avgPerStudiedDay = monthDaysCount > 0 ? monthTotalMs / monthDaysCount : 0;

    // Células vazias antes do dia 1
    const cells = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push('<div class="cal-day cal-empty" aria-hidden="true"></div>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${monthPrefix}${String(day).padStart(2, '0')}`;
      const data = byDay.get(dateKey);
      const totalMs = data ? data.totalMs : 0;
      const level = getIntensityLevel(totalMs, maxMonthMs);
      const isToday = dateKey === todayKey;
      const isSelected = dateKey === selectedDateKey;
      const hasTrunc = data && data.truncatedCount > 0;
      const compactTime = StudyApp.time.formatCompact(totalMs);

      const ariaLabel = totalMs > 0
        ? `${day}: ${StudyApp.time.formatDuration(totalMs)}${hasTrunc ? ' (contém registro truncado)' : ''}`
        : `${day}: sem estudo`;

      cells.push(`
        <button
          type="button"
          class="cal-day ${level > 0 ? 'level-' + level : ''} ${isToday ? 'is-today' : ''} ${
            isSelected ? 'is-selected' : ''
          }"
          data-date-key="${dateKey}"
          aria-label="${esc(ariaLabel)}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
        >
          ${hasTrunc ? '<span class="cal-trunc-dot" title="Contém segmento truncado"></span>' : ''}
          <span class="cal-day-num">${day}</span>
          <span class="cal-day-time">${esc(compactTime)}</span>
        </button>
      `);
    }

    const selectedDayData = byDay.get(selectedDateKey) || null;

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Calendário & Histórico</h1>
          <p class="view-subtitle">Veja os dias estudados, o tempo total por dia e os detalhes de cada sessão.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-today">Ir para hoje</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Total no mês</span>
          <span class="kpi-value">${StudyApp.time.formatDuration(monthTotalMs)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Dias estudados</span>
          <span class="kpi-value">${monthDaysCount}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Média por dia ativo</span>
          <span class="kpi-value">${StudyApp.time.formatDuration(avgPerStudiedDay)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Truncados no mês</span>
          <span class="kpi-value" style="${
            monthTruncated > 0 ? 'color:var(--warning-text);' : ''
          }">${monthTruncated}</span>
        </div>
      </div>

      <div class="calendar-layout">
        <section class="card">
          <div class="calendar-nav">
            <button type="button" class="icon-btn" id="btn-cal-prev" aria-label="Mês anterior">
              ${ICONS.chevronLeft}
            </button>
            <div class="calendar-month-label">${esc(
              StudyApp.time.formatMonthYear(viewYear, viewMonth)
            )}</div>
            <button type="button" class="icon-btn" id="btn-cal-next" aria-label="Próximo mês">
              ${ICONS.chevronRight}
            </button>
          </div>

          <div class="calendar-weekdays" aria-hidden="true">
            ${WEEKDAYS.map((w) => `<div>${w}</div>`).join('')}
          </div>

          <div class="calendar-grid">
            ${cells.join('')}
          </div>

          <div class="calendar-legend">
            <span>Menos</span>
            <div class="legend-swatches" aria-hidden="true">
              <span class="legend-box" style="background:var(--bg-app);"></span>
              <span class="legend-box" style="background:rgba(99,102,241,0.16);"></span>
              <span class="legend-box" style="background:rgba(99,102,241,0.28);"></span>
              <span class="legend-box" style="background:rgba(99,102,241,0.42);"></span>
              <span class="legend-box" style="background:rgba(99,102,241,0.58);"></span>
            </div>
            <span>Mais</span>
            <span style="display:inline-flex;align-items:center;gap:5px;margin-left:8px;">
              <span style="width:7px;height:7px;border-radius:50%;background:var(--warning);display:inline-block;"></span>
              Registro truncado
            </span>
          </div>
        </section>

        <section class="card" id="cal-day-detail">
          ${renderDayDetails(selectedDayData, selectedDateKey)}
        </section>
      </div>
    `;

    // Navegação mensal
    container.querySelector('#btn-cal-prev').addEventListener('click', () => {
      viewMonth -= 1;
      if (viewMonth < 0) {
        viewMonth = 11;
        viewYear -= 1;
      }
      render(container);
    });

    container.querySelector('#btn-cal-next').addEventListener('click', () => {
      viewMonth += 1;
      if (viewMonth > 11) {
        viewMonth = 0;
        viewYear += 1;
      }
      render(container);
    });

    container.querySelector('#btn-cal-today').addEventListener('click', () => {
      const now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();
      selectedDateKey = StudyApp.time.toDateKey(now.getTime());
      render(container);
    });

    // Seleção de dia
    container.querySelectorAll('.cal-day[data-date-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDateKey = btn.dataset.dateKey;
        render(container);
      });
    });

    // Exclusão de segmento individual
    container.querySelectorAll('[data-delete-segment]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const segId = btn.dataset.deleteSegment;
        const ok = await StudyApp.ui.confirmDialog({
          title: 'Excluir registro de estudo?',
          message:
            'Esse segmento será removido permanentemente do histórico e deixará de contar nas estatísticas.',
          confirmLabel: 'Excluir',
          danger: true
        });
        if (!ok) return;
        try {
          await StudyApp.db.deleteSegment(segId);
          StudyApp.ui.toast('Registro removido.', 'success');
          render(container);
        } catch (err) {
          StudyApp.ui.toast(err.message || 'Não foi possível excluir o registro.', 'error');
        }
      });
    });
  }

  StudyApp.views.calendar = { render };
})(window.StudyApp);
