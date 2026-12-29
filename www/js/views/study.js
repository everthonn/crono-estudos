/**
 * views/study.js
 * Tela principal "Estudar":
 *  - Seleção de matéria e assunto para iniciar uma sessão
 *  - Modo Pomodoro opcional (padrão 50m estudo / 5m descanso, configurável)
 *  - Cronômetro geral da sessão (contínuo ao trocar assunto/matéria; exclui descansos)
 *  - Anel de progresso animado no modo Pomodoro com alternância automática
 *  - Botão "Trocar assunto / matéria", pular fase (no Pomodoro) e "Finalizar sessão"
 *  - Alerta visual caso o segmento atual ultrapasse o limite máximo configurado
 *  - Lista cronológica dos segmentos (e descansos, claramente separados)
 */
(function (StudyApp) {
  'use strict';

  const POMO_RING_RADIUS = 100;
  const POMO_RING_CIRCUMFERENCE = 2 * Math.PI * POMO_RING_RADIUS;
  const POMO_PRESETS = [
    { study: 25, brk: 5, label: '25 / 5' },
    { study: 50, brk: 5, label: '50 / 5 (padrão)' },
    { study: 50, brk: 10, label: '50 / 10' },
    { study: 90, brk: 15, label: '90 / 15' }
  ];

  let lastSelectedSubjectId = '';
  let lastSelectedTopicId = '';
  let pendingPhaseFlash = false;

  /** Formata contagem regressiva MM:SS (ou HH:MM:SS se >= 1 hora). */
  function formatCountdown(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / StudyApp.time.MS_SEC));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (hours > 0) return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    return `${pad(minutes)}:${pad(seconds)}`;
  }

  function renderSegmentRow(segment, isLive, liveMetrics) {
    const sub = StudyApp.resolveSubject(segment);
    const top = StudyApp.resolveTopic(segment);
    const esc = StudyApp.escapeHtml;

    const isTrunc = isLive ? liveMetrics.segmentTruncated : Boolean(segment.truncated);
    const durationMs = isLive ? liveMetrics.segmentCountedMs : segment.durationMs;
    const rawMs = isLive ? liveMetrics.segmentRawMs : segment.rawDurationMs;
    const rangeText = StudyApp.time.formatTimeRange(segment.startTime, isLive ? null : segment.endTime);
    const cycleBadge =
      typeof segment.pomodoroCycle === 'number'
        ? `<span class="badge badge-neutral">Ciclo ${segment.pomodoroCycle}</span>`
        : '';

    return `
      <div class="segment-note-wrap">
      <div class="segment-row ${isLive ? 'is-live' : ''} ${isTrunc ? 'is-truncated' : ''}">
        <div class="segment-left">
          <div class="segment-color-bar" style="background:${esc(sub.color)}"></div>
          <div class="segment-info">
            <div class="segment-title-line">
              <span class="segment-topic">${esc(top.name)}</span>
              ${cycleBadge}
              ${isLive ? '<span class="badge badge-success">Em andamento</span>' : ''}
              ${isTrunc ? '<span class="badge badge-warning">Truncado</span>' : ''}
            </div>
            <div class="segment-meta">${esc(sub.name)} · ${rangeText}</div>
          </div>
        </div>
        <div class="segment-right">
          <div class="segment-duration" ${isLive ? 'data-live-seg-row' : ''}>
            ${StudyApp.time.formatDuration(durationMs)}
            ${
              isTrunc
                ? `<span class="segment-duration-sub" title="Tempo corrido bruto antes do truncamento">Bruto: ${StudyApp.time.formatDuration(
                    rawMs
                  )}</span>`
                : ''
            }
          </div>
        </div>
      </div>
      <details class="segment-note-editor" ${segment.note ? 'open' : ''}>
        <summary>${segment.note ? 'Ver / editar anotação' : 'Adicionar anotação do estudo'}</summary>
        <textarea class="input segment-note-input" data-segment-note="${StudyApp.escapeHtml(segment.id)}" maxlength="2000" placeholder="O que você estudou? O que ficou em dúvida?">${StudyApp.escapeHtml(segment.note || '')}</textarea>
        <div class="segment-note-actions"><button type="button" class="btn btn-secondary btn-sm" data-save-segment-note="${StudyApp.escapeHtml(segment.id)}">Salvar anotação</button></div>
      </details>
      </div>
    `;
  }

  function bindSegmentNoteEditors(container) {
    container.querySelectorAll('[data-save-segment-note]').forEach((button) => {
      button.addEventListener('click', async () => {
        const id = button.dataset.saveSegmentNote;
        const input = container.querySelector(`[data-segment-note="${id}"]`);
        if (!input) return;
        await StudyApp.db.saveSegmentNote(id, input.value);
        StudyApp.ui.toast('Anotação salva no histórico do assunto.', 'success');
        const summary = input.closest('details')?.querySelector('summary');
        if (summary) summary.textContent = input.value.trim() ? 'Ver / editar anotação' : 'Adicionar anotação do estudo';
      });
    });
  }

  function renderBreakRow(brk, isLive, liveMetrics) {
    const ICONS = StudyApp.ui.ICONS;
    const durationMs = isLive ? liveMetrics.activeBreakElapsedMs : brk.durationMs;
    const rangeText = StudyApp.time.formatTimeRange(brk.startTime, isLive ? null : brk.endTime);
    const cycleBadge =
      typeof brk.cycle === 'number'
        ? `<span class="badge badge-neutral">Ciclo ${brk.cycle}</span>`
        : '';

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
              ${cycleBadge}
              ${isLive ? '<span class="badge badge-break">Agora</span>' : '<span class="badge badge-break">Não contabilizado</span>'}
              ${brk.skipped ? '<span class="badge badge-neutral">Pulado</span>' : ''}
            </div>
            <div class="segment-meta">Pausa Pomodoro · ${rangeText}</div>
          </div>
        </div>
        <div class="segment-right">
          <div class="segment-duration" style="color:#a5f3fc;" ${isLive ? 'data-live-break-row' : ''}>
            ${StudyApp.time.formatDuration(durationMs)}
          </div>
        </div>
      </div>
    `;
  }

  function renderTodaySummary() {
    const todayKey = StudyApp.time.toDateKey(Date.now());
    const closedToday = StudyApp.state.segments.filter(
      (s) => s.endTime != null && StudyApp.time.toDateKey(s.startTime) === todayKey
    );
    const totalMs = closedToday.reduce((sum, s) => sum + (s.durationMs || 0), 0);
    const truncatedCount = closedToday.filter((s) => s.truncated).length;
    const sessionIds = new Set(closedToday.map((s) => s.sessionId));
    if (StudyApp.state.activeSession) sessionIds.add(StudyApp.state.activeSession.id);

    return { totalMs, count: closedToday.length, sessions: sessionIds.size, truncatedCount };
  }

  /** Monta a timeline mista da sessão ativa (estudo + descansos) em ordem reversa (mais recente em cima). */
  function renderSessionTimeline(sessionId, live) {
    const segs = StudyApp.timer.getSessionSegments(sessionId).map((item) => ({
      kind: 'segment',
      item,
      isLive: item.endTime == null,
      sortTime: item.startTime
    }));
    const brks = StudyApp.timer.getSessionBreaks(sessionId).map((item) => ({
      kind: 'break',
      item,
      isLive: item.endTime == null,
      sortTime: item.startTime
    }));

    const combined = [...segs, ...brks].sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      return b.sortTime - a.sortTime;
    });

    return combined
      .map((entry) =>
        entry.kind === 'segment'
          ? renderSegmentRow(entry.item, entry.isLive, live)
          : renderBreakRow(entry.item, entry.isLive, live)
      )
      .join('');
  }

  /** Card compacto da prova em destaque (mais próxima ou fixada manualmente). */
  function renderFeaturedExamBanner() {
    const featured = StudyApp.getFeaturedExam();
    if (!featured) return '';
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const { exam, daysLeft, pinned } = featured;
    const isToday = daysLeft === 0;
    const isSoon = daysLeft > 0 && daysLeft <= 7;
    const isPast = daysLeft < 0;
    const stateClass = isToday ? 'is-today' : isSoon ? 'is-soon' : '';
    const kicker = pinned ? 'Prova fixada' : 'Próxima prova';
    const numText = isToday ? 'HOJE' : isPast ? String(Math.abs(daysLeft)) : String(daysLeft);
    const unitText = isToday
      ? 'Boa prova!'
      : isPast
        ? Math.abs(daysLeft) === 1
          ? 'dia atrás'
          : 'dias atrás'
        : daysLeft === 1
          ? 'dia restante'
          : 'dias restantes';

    return `
      <button type="button" class="featured-exam-banner ${stateClass}" id="btn-featured-exam" title="Ver e gerenciar provas">
        <div class="featured-exam-left">
          <div class="featured-exam-icon">${pinned ? ICONS.pin : ICONS.flag}</div>
          <div class="featured-exam-text">
            <span class="featured-exam-kicker">${kicker}</span>
            <span class="featured-exam-title">${esc(exam.name)}</span>
            <span class="featured-exam-sub">${StudyApp.time.formatShortDate(exam.date)}</span>
          </div>
        </div>
        <div class="featured-exam-right">
          <div class="featured-exam-days">${numText}</div>
          <div class="featured-exam-unit">${unitText}</div>
        </div>
      </button>
    `;
  }

  function render(container) {
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const activeSession = StudyApp.state.activeSession;
    const activeSegment = StudyApp.state.activeSegment;
    const activeBreak = StudyApp.state.activeBreak;
    const today = renderTodaySummary();
    const maxLimitLabel = StudyApp.time.formatLimit(StudyApp.state.settings.maxSegmentMs);

    // ---------- Estado com sessão ativa ----------
    if (activeSession) {
      const live = StudyApp.timer.getLiveMetrics();
      const pomo = live.pomodoro;
      const isBreak = Boolean(pomo && pomo.phase === 'break');
      const flashClass = pendingPhaseFlash ? 'phase-flash' : '';
      pendingPhaseFlash = false;

      // Matéria/assunto exibidos (no descanso, mostra o próximo agendado)
      const displaySub = activeSegment
        ? StudyApp.resolveSubject(activeSegment)
        : pomo && pomo.nextSubject
          ? pomo.nextSubject
          : { name: 'Próximo ciclo', color: '#06b6d4' };
      const displayTop = activeSegment
        ? StudyApp.resolveTopic(activeSegment)
        : pomo && pomo.nextTopic
          ? pomo.nextTopic
          : { name: 'Assunto selecionado' };

      const sessionSegments = StudyApp.timer.getSessionSegments(activeSession.id);
      const sessionBreaks = StudyApp.timer.getSessionBreaks(activeSession.id);

      const heroClasses = [
        'card',
        'timer-hero',
        isBreak ? 'is-break' : 'is-running',
        !isBreak && live.segmentTruncated ? 'is-truncated' : '',
        flashClass
      ]
        .filter(Boolean)
        .join(' ');

      const badgeText = live.segmentTruncated && !isBreak
        ? 'Limite máximo atingido'
        : isBreak
          ? `Descanso · Ciclo ${pomo.cycle}`
          : pomo
            ? `Estudando · Ciclo ${pomo.cycle}`
            : 'Estudando agora';

      const dashOffset = pomo
        ? (POMO_RING_CIRCUMFERENCE * (1 - pomo.progress)).toFixed(2)
        : '0';

      container.innerHTML = `
        <div class="view-header">
          <div>
            <h1 class="view-title">${isBreak ? 'Pausa Pomodoro' : 'Sessão em andamento'}</h1>
            <p class="view-subtitle">
              Iniciada às ${StudyApp.time.formatTimeOfDay(activeSession.startTime)}
              ${
                pomo
                  ? ` · Pomodoro ${pomo.studyMinutes}m / ${pomo.breakMinutes}m`
                  : ` · Limite máximo por segmento: ${maxLimitLabel}`
              }
            </p>
          </div>
        </div>

        <section class="${heroClasses}" id="timer-hero">
          <div class="timer-active-badge" id="timer-status-badge">
            <span class="pulse-dot"></span>
            <span id="timer-status-text">${badgeText}</span>
          </div>

          ${
            pomo
              ? `
                <div class="pomo-stage">
                  <div class="pomo-ring-wrap">
                    <svg class="pomo-ring-svg" viewBox="0 0 228 228" aria-hidden="true">
                      <circle class="pomo-ring-bg" cx="114" cy="114" r="${POMO_RING_RADIUS}" />
                      <circle
                        class="pomo-ring-progress"
                        id="pomo-ring-progress"
                        cx="114"
                        cy="114"
                        r="${POMO_RING_RADIUS}"
                        stroke-dasharray="${POMO_RING_CIRCUMFERENCE.toFixed(2)}"
                        stroke-dashoffset="${dashOffset}"
                      />
                    </svg>
                    <div class="pomo-ring-center">
                      <span class="pomo-phase-label" id="pomo-phase-label">${
                        isBreak ? 'Descanso' : 'Estudo'
                      }</span>
                      <div class="pomo-countdown" id="pomo-countdown">${formatCountdown(
                        pomo.phaseRemainingMs
                      )}</div>
                      <span class="pomo-cycle-sub" id="pomo-cycle-sub">
                        Ciclo #${pomo.cycle} · ${
                          isBreak ? `${pomo.breakMinutes}m pausa` : `${pomo.studyMinutes}m foco`
                        }
                      </span>
                    </div>
                  </div>

                  <div class="pomo-side-info">
                    <div class="timer-sub-block">
                      <div class="current-selection-pill">
                        <span class="color-dot" style="width:12px;height:12px;background:${esc(
                          displaySub.color
                        )}"></span>
                        <div class="current-selection-text">
                          <span class="current-subject-name">${
                            isBreak ? 'Próximo: ' : ''
                          }${esc(displaySub.name)}</span>
                          <span class="current-topic-name">${esc(displayTop.name)}</span>
                        </div>
                      </div>
                      <div style="text-align:right;flex-shrink:0;">
                        <span class="timer-label" style="display:block;">${
                          isBreak ? 'Descanso atual' : 'Segmento atual'
                        }</span>
                        <span class="timer-sub-digits" id="live-segment-clock">${StudyApp.time.formatClock(
                          isBreak ? live.activeBreakElapsedMs : live.segmentCountedMs
                        )}</span>
                      </div>
                    </div>

                    <div class="pomo-mini-stats">
                      <div class="pomo-mini-stat">
                        <div class="pomo-mini-stat-label">Estudo na sessão</div>
                        <div class="pomo-mini-stat-value" id="live-session-clock">${StudyApp.time.formatClock(
                          live.sessionTotalCountedMs
                        )}</div>
                      </div>
                      <div class="pomo-mini-stat">
                        <div class="pomo-mini-stat-label">Descanso (fora do total)</div>
                        <div class="pomo-mini-stat-value" style="color:#67e8f9;" id="live-breaks-clock">${StudyApp.time.formatClock(
                          live.totalBreaksMs
                        )}</div>
                      </div>
                    </div>
                  </div>
                </div>
              `
              : `
                <div class="timer-displays">
                  <div class="timer-main-block">
                    <span class="timer-label">Cronômetro geral da sessão</span>
                    <div class="timer-digits" id="live-session-clock">${StudyApp.time.formatClock(
                      live.sessionTotalCountedMs
                    )}</div>
                  </div>

                  <div class="timer-sub-block">
                    <div class="current-selection-pill">
                      <span class="color-dot" style="width:12px;height:12px;background:${esc(
                        displaySub.color
                      )}"></span>
                      <div class="current-selection-text">
                        <span class="current-subject-name">${esc(displaySub.name)}</span>
                        <span class="current-topic-name">${esc(displayTop.name)}</span>
                      </div>
                    </div>
                    <div style="text-align:right;flex-shrink:0;">
                      <span class="timer-label" style="display:block;">Segmento atual</span>
                      <span class="timer-sub-digits" id="live-segment-clock">${StudyApp.time.formatClock(
                        live.segmentCountedMs
                      )}</span>
                    </div>
                  </div>
                </div>
              `
          }

          <div class="banner banner-warning" id="live-trunc-banner" style="display:${
            !isBreak && live.segmentTruncated ? 'flex' : 'none'
          };">
            ${ICONS.alert}
            <div>
              <strong>Tempo excedente detectado.</strong>
              Este segmento já ultrapassou o limite configurado de ${maxLimitLabel} (tempo corrido real: <span class="tabular" id="live-raw-elapsed">${StudyApp.time.formatClock(
                live.segmentRawMs
              )}</span>). Ao trocar de assunto ou finalizar a sessão, apenas ${maxLimitLabel} será contabilizado e o registro ficará marcado como <strong>Truncado</strong>.
            </div>
          </div>

          <div class="timer-actions">
            ${(window.cronoDesktop || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) ? '<button type="button" class="btn btn-secondary btn-lg" id="btn-floating-timer">▣ Janela flutuante</button>' : ''}
            <button type="button" class="btn btn-secondary btn-lg" id="btn-pause-session">${activeSession.paused ? '▶ Retomar' : '⏸ Pausar'}</button>
            <button type="button" class="btn btn-primary btn-lg" id="btn-switch-segment" ${activeSession.paused ? 'disabled' : ''}>
              ${ICONS.swap} ${isBreak ? 'Próximo assunto' : 'Trocar assunto / matéria'}
            </button>
            ${
              pomo
                ? `
                  <button type="button" class="btn btn-secondary btn-lg" id="btn-skip-phase">
                    ${ICONS.skip} ${isBreak ? 'Pular descanso' : 'Ir para descanso'}
                  </button>
                `
                : ''
            }
            <button type="button" class="btn btn-danger-soft btn-lg" id="btn-stop-session">
              ${ICONS.stop} Finalizar sessão
            </button>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">
              Segmentos desta sessão (${sessionSegments.length})${
                sessionBreaks.length > 0
                  ? ` · <span style="color:#67e8f9;font-weight:500;">${sessionBreaks.length} descanso${
                      sessionBreaks.length === 1 ? '' : 's'
                    }</span>`
                  : ''
              }
            </h2>
            <span class="badge badge-neutral">${
              pomo ? 'Descansos separados' : 'Início exato via timestamp'
            }</span>
          </div>
          <div class="segment-list">
            ${renderSessionTimeline(activeSession.id, live)}
          </div>
        </section>
      `;

      bindSegmentNoteEditors(container);

      const floatingBtn = container.querySelector('#btn-floating-timer');
      if (floatingBtn) floatingBtn.addEventListener('click', () => {
        if (window.cronoDesktop && window.cronoDesktop.floatingTimer) {
          window.cronoDesktop.floatingTimer.open();
          tick();
        } else {
          openMobileFloatingPanel();
        }
      });

      container.querySelector('#btn-pause-session').addEventListener('click', async () => {
        if (activeSession.paused) await StudyApp.timer.resumeSession();
        else await StudyApp.timer.pauseSession();
        StudyApp.updateGlobalLiveIndicators();
        render(container);
      });

      container.querySelector('#btn-switch-segment').addEventListener('click', () => {
        StudyApp.ui.openSwitchSegmentModal(
          async (subjectId, topicId) => {
            const res = await StudyApp.timer.switchSegment(subjectId, topicId);
            if (res.scheduledForNextCycle) {
              StudyApp.ui.toast(
                `Próximo ciclo definido para ${res.subject.name} · ${res.topic.name}.`,
                'success'
              );
            } else if (res.closedSegment && res.closedSegment.truncated) {
              StudyApp.ui.toast(
                `Segmento anterior truncado para ${StudyApp.time.formatLimit(
                  res.closedSegment.maxDurationSnapshotMs
                )} (bruto: ${StudyApp.time.formatDuration(res.closedSegment.rawDurationMs)}).`,
                'warning',
                5200
              );
            } else {
              StudyApp.ui.toast('Assunto trocado! Novo segmento iniciado.', 'success');
            }
            StudyApp.updateGlobalLiveIndicators();
            render(container);
          },
          { isBreak }
        );
      });

      const skipBtn = container.querySelector('#btn-skip-phase');
      if (skipBtn) {
        skipBtn.addEventListener('click', async () => {
          if (StudyApp.sound) StudyApp.sound.unlock();
          try {
            const transition = await StudyApp.timer.skipPomodoroPhase();
            if (transition) {
              StudyApp.handlePomodoroTransition(transition, { fromManualSkip: true });
            }
          } catch (err) {
            StudyApp.ui.toast(err.message || 'Erro ao alternar fase.', 'error');
          }
        });
      }

      container.querySelector('#btn-stop-session').addEventListener('click', async () => {
        const currentLive = StudyApp.timer.getLiveMetrics();
        const extraMsg =
          currentLive && !isBreak && currentLive.segmentTruncated
            ? ` O segmento atual ultrapassou o limite e será truncado para ${StudyApp.time.formatLimit(
                currentLive.maxSegmentMs
              )}.`
            : '';
        const ok = await StudyApp.ui.confirmDialog({
          title: 'Finalizar sessão de estudo?',
          message: `Todos os segmentos de estudo serão salvos no histórico${
            pomo ? ' (descansos ficam registrados separadamente, fora do total estudado)' : ''
          }.${extraMsg}`,
          confirmLabel: 'Finalizar',
          danger: false
        });
        if (!ok) return;

        const { closedSegment } = await StudyApp.timer.stopSession();
        if (closedSegment && closedSegment.truncated) {
          StudyApp.ui.toast(
            `Sessão salva! Último segmento truncado em ${StudyApp.time.formatLimit(
              closedSegment.maxDurationSnapshotMs
            )}.`,
            'warning',
            5200
          );
        } else {
          StudyApp.ui.toast('Sessão finalizada e salva com sucesso!', 'success');
        }
        StudyApp.updateGlobalLiveIndicators();
        render(container);
      });

      return;
    }

    // ---------- Estado sem sessão ativa ----------
    const subjects = StudyApp.state.subjects;
    const topics = StudyApp.state.topics;
    const hasSubjects = subjects.length > 0;
    const hasAnyTopic = topics.length > 0;
    const pomoSettings = StudyApp.state.settings.pomodoro || { ...StudyApp.DEFAULT_POMODORO };

    if (hasSubjects && !subjects.some((s) => s.id === lastSelectedSubjectId)) {
      const firstWithTopic = subjects.find((s) => topics.some((t) => t.subjectId === s.id));
      lastSelectedSubjectId = firstWithTopic ? firstWithTopic.id : subjects[0].id;
    }

    const recentSegments = [...StudyApp.state.segments]
      .filter((s) => s.endTime != null)
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, 6);
    const pendingReminders = (StudyApp.state.reminders || []).filter((item) => !item.done).slice(0, 3);

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Estudar</h1>
          <p class="view-subtitle">Selecione matéria e assunto para iniciar uma sessão com precisão por timestamp.</p>
        </div>
      </div>

      ${renderFeaturedExamBanner()}

      ${pendingReminders.length ? `
        <section class="card study-reminders-card">
          <div class="card-header"><h2 class="card-title">Para lembrar na próxima sessão</h2><button type="button" class="btn btn-ghost btn-sm" id="btn-go-reminders">Ver todos</button></div>
          <div class="study-reminder-list">${pendingReminders.map((item) => {
            const subject = StudyApp.state.subjects.find((entry) => entry.id === item.subjectId);
            const topic = StudyApp.state.topics.find((entry) => entry.id === item.topicId);
            const context = [subject ? subject.name : item.subjectNameSnapshot, topic ? topic.name : item.topicNameSnapshot].filter(Boolean).join(' · ');
            return `<div class="study-reminder-item"><span>${esc(item.text)}</span>${context ? `<small>${esc(context)}</small>` : ''}</div>`;
          }).join('')}</div>
        </section>
      ` : ''}

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Hoje (contabilizado)</span>
          <span class="kpi-value">${StudyApp.time.formatDuration(today.totalMs)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Sessões hoje</span>
          <span class="kpi-value">${today.sessions}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Segmentos hoje</span>
          <span class="kpi-value">${today.count}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Limite por segmento</span>
          <span class="kpi-value">${maxLimitLabel}</span>
        </div>
      </div>

      <section class="card timer-hero">
        ${
          !hasSubjects
            ? `
              <div class="empty-state">
                <div class="empty-icon">${ICONS.book}</div>
                <h2 class="empty-title">Cadastre sua primeira matéria</h2>
                <p class="empty-text">Nada vem pré-definido: você cria suas próprias matérias e assuntos antes de iniciar seu cronômetro.</p>
                <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:6px;">
                  <button type="button" class="btn btn-primary" id="btn-empty-create-subject">${ICONS.plus} Criar matéria</button>
                  <button type="button" class="btn btn-secondary" id="btn-go-subjects">Abrir Matérias</button>
                </div>
              </div>
            `
            : `
              <div class="timer-form-grid">
                <div class="field">
                  <label class="field-label" for="start-subject-select">Matéria</label>
                  <select id="start-subject-select" class="select">
                    ${subjects
                      .map(
                        (s) =>
                          `<option value="${esc(s.id)}" ${
                            s.id === lastSelectedSubjectId ? 'selected' : ''
                          }>${esc(s.name)}</option>`
                      )
                      .join('')}
                  </select>
                </div>

                <div class="field">
                  <label class="field-label" for="start-topic-select">Assunto</label>
                  <select id="start-topic-select" class="select"></select>
                </div>
              </div>

              <!-- Modo Pomodoro opcional -->
              <div class="pomo-setup-card ${pomoSettings.enabled ? 'is-enabled' : ''}" id="pomo-setup-card">
                <label class="pomo-toggle-row" for="pomo-enable-toggle">
                  <div class="pomo-toggle-text">
                    <span class="pomo-toggle-title">Modo Pomodoro</span>
                    <span class="pomo-toggle-sub">Alterna automaticamente entre foco e descanso (só o estudo conta nos gráficos)</span>
                  </div>
                  <span class="switch">
                    <input type="checkbox" id="pomo-enable-toggle" ${pomoSettings.enabled ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </span>
                </label>

                <div class="pomo-config-body" id="pomo-config-body" style="display:${
                  pomoSettings.enabled ? 'flex' : 'none'
                };">
                  <div class="pomo-inputs-grid">
                    <div class="field">
                      <label class="field-label" for="pomo-study-min">Estudo (min)</label>
                      <input id="pomo-study-min" class="input tabular" type="number" min="1" max="240" step="1" value="${pomoSettings.studyMinutes}" />
                    </div>
                    <div class="field">
                      <label class="field-label" for="pomo-break-min">Descanso (min)</label>
                      <input id="pomo-break-min" class="input tabular" type="number" min="1" max="120" step="1" value="${pomoSettings.breakMinutes}" />
                    </div>
                  </div>
                  <div class="preset-row">
                    ${POMO_PRESETS.map(
                      (pr) => `
                        <button
                          type="button"
                          class="filter-pill ${
                            pomoSettings.studyMinutes === pr.study &&
                            pomoSettings.breakMinutes === pr.brk
                              ? 'active'
                              : ''
                          }"
                          data-pomo-preset="${pr.study}:${pr.brk}"
                        >${pr.label}</button>
                      `
                    ).join('')}
                  </div>
                </div>
              </div>

              <div id="no-topic-hint" class="banner banner-info" style="display:none;">
                ${ICONS.info}
                <div style="flex:1;">
                  Esta matéria ainda não possui assuntos cadastrados.
                  <button type="button" class="breadcrumb-btn" id="btn-quick-add-topic" style="margin-left:6px;">+ Adicionar assunto agora</button>
                </div>
              </div>

              <button type="button" class="btn btn-success btn-lg btn-block" id="btn-start-session" ${
                hasAnyTopic ? '' : 'disabled'
              }>
                ${ICONS.play} <span id="btn-start-label">${
                  pomoSettings.enabled
                    ? `Iniciar Pomodoro (${pomoSettings.studyMinutes}m / ${pomoSettings.breakMinutes}m)`
                    : 'Iniciar sessão de estudo'
                }</span>
              </button>
            `
        }
      </section>

      ${
        recentSegments.length > 0
          ? `
            <section class="card">
              <div class="card-header">
                <h2 class="card-title">Últimos registros</h2>
                <button type="button" class="btn btn-ghost btn-sm" id="btn-go-calendar">Ver calendário →</button>
              </div>
              <div class="segment-list">
                ${recentSegments.map((s) => renderSegmentRow(s, false)).join('')}
              </div>
            </section>
          `
          : ''
      }
    `;

    bindSegmentNoteEditors(container);

    const emptyCreate = container.querySelector('#btn-empty-create-subject');
    if (emptyCreate) {
      emptyCreate.addEventListener('click', () => {
        StudyApp.ui.openSubjectModal(null, (newSub) => {
          lastSelectedSubjectId = newSub.id;
          StudyApp.ui.openTopicModal(newSub.id, null, (newTopic) => {
            lastSelectedTopicId = newTopic.id;
          });
        });
      });
    }

    const goSubjects = container.querySelector('#btn-go-subjects');
    if (goSubjects) goSubjects.addEventListener('click', () => StudyApp.navigate('subjects'));

    const goCalendar = container.querySelector('#btn-go-calendar');
    if (goCalendar) goCalendar.addEventListener('click', () => StudyApp.navigate('calendar'));

    const goReminders = container.querySelector('#btn-go-reminders');
    if (goReminders) goReminders.addEventListener('click', () => StudyApp.navigate('reminders'));

    const featuredExamBtn = container.querySelector('#btn-featured-exam');
    if (featuredExamBtn) featuredExamBtn.addEventListener('click', () => StudyApp.navigate('exams'));

    const subSel = container.querySelector('#start-subject-select');
    const topSel = container.querySelector('#start-topic-select');
    const startBtn = container.querySelector('#btn-start-session');
    const startLabel = container.querySelector('#btn-start-label');
    const noTopicHint = container.querySelector('#no-topic-hint');
    const quickAddTopic = container.querySelector('#btn-quick-add-topic');

    // Controles Pomodoro pré-sessão
    const pomoToggle = container.querySelector('#pomo-enable-toggle');
    const pomoCard = container.querySelector('#pomo-setup-card');
    const pomoBody = container.querySelector('#pomo-config-body');
    const pomoStudyInput = container.querySelector('#pomo-study-min');
    const pomoBreakInput = container.querySelector('#pomo-break-min');

    const syncPomodoroUI = async (persist) => {
      if (!pomoToggle || !pomoStudyInput || !pomoBreakInput) return;
      const enabled = pomoToggle.checked;
      const studyMinutes = Math.max(1, Math.min(240, Math.floor(Number(pomoStudyInput.value) || 50)));
      const breakMinutes = Math.max(1, Math.min(120, Math.floor(Number(pomoBreakInput.value) || 5)));

      if (pomoCard) pomoCard.classList.toggle('is-enabled', enabled);
      if (pomoBody) pomoBody.style.display = enabled ? 'flex' : 'none';
      if (startLabel) {
        startLabel.textContent = enabled
          ? `Iniciar Pomodoro (${studyMinutes}m / ${breakMinutes}m)`
          : 'Iniciar sessão de estudo';
      }

      container.querySelectorAll('[data-pomo-preset]').forEach((btn) => {
        const [ps, pb] = btn.dataset.pomoPreset.split(':').map(Number);
        btn.classList.toggle('active', ps === studyMinutes && pb === breakMinutes);
      });

      if (persist) {
        await StudyApp.db.setSetting('pomodoro', {
          ...StudyApp.state.settings.pomodoro,
          enabled,
          studyMinutes,
          breakMinutes
        });
      }
    };

    if (pomoToggle) {
      pomoToggle.addEventListener('change', () => syncPomodoroUI(true));
    }
    if (pomoStudyInput) {
      pomoStudyInput.addEventListener('change', () => {
        pomoStudyInput.value = String(Math.max(1, Math.min(240, Math.floor(Number(pomoStudyInput.value) || 50))));
        syncPomodoroUI(true);
      });
    }
    if (pomoBreakInput) {
      pomoBreakInput.addEventListener('change', () => {
        pomoBreakInput.value = String(Math.max(1, Math.min(120, Math.floor(Number(pomoBreakInput.value) || 5))));
        syncPomodoroUI(true);
      });
    }
    container.querySelectorAll('[data-pomo-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [ps, pb] = btn.dataset.pomoPreset.split(':').map(Number);
        if (pomoStudyInput) pomoStudyInput.value = String(ps);
        if (pomoBreakInput) pomoBreakInput.value = String(pb);
        syncPomodoroUI(true);
      });
    });

    if (subSel && topSel && startBtn) {
      const updateTopics = () => {
        lastSelectedSubjectId = subSel.value;
        const list = StudyApp.state.topics.filter((t) => t.subjectId === subSel.value);
        if (list.length === 0) {
          topSel.innerHTML = '<option value="">Nenhum assunto</option>';
          topSel.disabled = true;
          startBtn.disabled = true;
          noTopicHint.style.display = 'flex';
          return;
        }
        topSel.disabled = false;
        startBtn.disabled = false;
        noTopicHint.style.display = 'none';
        const prefer = list.some((t) => t.id === lastSelectedTopicId)
          ? lastSelectedTopicId
          : list[0].id;
        topSel.innerHTML = list
          .map(
            (t) =>
              `<option value="${esc(t.id)}" ${t.id === prefer ? 'selected' : ''}>${esc(
                t.name
              )}</option>`
          )
          .join('');
        lastSelectedTopicId = topSel.value;
      };

      subSel.addEventListener('change', updateTopics);
      topSel.addEventListener('change', () => {
        lastSelectedTopicId = topSel.value;
      });
      if (quickAddTopic) {
        quickAddTopic.addEventListener('click', () => {
          StudyApp.ui.openTopicModal(subSel.value, null, (newTopic) => {
            lastSelectedTopicId = newTopic.id;
          });
        });
      }

      startBtn.addEventListener('click', async () => {
        try {
          let pomoConfig = null;
          if (pomoToggle && pomoToggle.checked) {
            const studyMinutes = Math.max(1, Math.min(240, Math.floor(Number(pomoStudyInput.value) || 50)));
            const breakMinutes = Math.max(1, Math.min(120, Math.floor(Number(pomoBreakInput.value) || 5)));
            pomoConfig = { enabled: true, studyMinutes, breakMinutes };
            await StudyApp.db.setSetting('pomodoro', {
              ...StudyApp.state.settings.pomodoro,
              ...pomoConfig
            });
            // Desbloqueia áudio na interação do usuário e solicita permissão de notificação
            if (StudyApp.sound) {
              StudyApp.sound.unlock();
              StudyApp.sound.requestNotificationPermission();
            }
          }

          await StudyApp.timer.startSession(subSel.value, topSel.value, pomoConfig);
          StudyApp.ui.toast(
            pomoConfig
              ? `Pomodoro iniciado (${pomoConfig.studyMinutes}m foco / ${pomoConfig.breakMinutes}m descanso)!`
              : 'Sessão iniciada! Bons estudos.',
            'success'
          );
          StudyApp.updateGlobalLiveIndicators();
          render(container);
        } catch (err) {
          StudyApp.ui.toast(err.message || 'Erro ao iniciar sessão.', 'error');
        }
      });

      updateTopics();
    }
  }

  /** Atualização leve dos dígitos e do anel Pomodoro a cada tick (sem re-renderizar a tela inteira). */
  function tick() {
    if (!StudyApp.state.activeSession || (!StudyApp.state.activeSegment && !StudyApp.state.activeBreak && !StudyApp.state.activeSession.paused)) {
      return;
    }
    const live = StudyApp.timer.getLiveMetrics();
    if (!live) return;

    const pomo = live.pomodoro;
    const isBreak = Boolean(pomo && pomo.phase === 'break');
    const pausedPartial = StudyApp.state.activeSession.paused
      ? isBreak
        ? (StudyApp.timer.getSessionBreaks(StudyApp.state.activeSession.id).slice(-1)[0]?.durationMs || 0)
        : (StudyApp.timer.getSessionSegments(StudyApp.state.activeSession.id).slice(-1)[0]?.durationMs || 0)
      : null;
    const partialMs = pausedPartial == null ? (isBreak ? live.activeBreakElapsedMs : live.segmentCountedMs) : pausedPartial;

    const sessionEl = document.getElementById('live-session-clock');
    const segEl = document.getElementById('live-segment-clock');
    const breaksEl = document.getElementById('live-breaks-clock');
    const heroEl = document.getElementById('timer-hero');
    const statusTextEl = document.getElementById('timer-status-text');
    const bannerEl = document.getElementById('live-trunc-banner');
    const rawEl = document.getElementById('live-raw-elapsed');
    const segRowEl = document.querySelector('[data-live-seg-row]');
    const breakRowEl = document.querySelector('[data-live-break-row]');

    if (sessionEl) sessionEl.textContent = StudyApp.time.formatClock(live.sessionTotalCountedMs);
    if (segEl) {
      segEl.textContent = StudyApp.time.formatClock(
        isBreak ? live.activeBreakElapsedMs : live.segmentCountedMs
      );
    }
    if (breaksEl) breaksEl.textContent = StudyApp.time.formatClock(live.totalBreaksMs);
    if (heroEl) heroEl.classList.toggle('is-truncated', !isBreak && live.segmentTruncated);
    if (statusTextEl && !isBreak) {
      statusTextEl.textContent = live.segmentTruncated
        ? 'Limite máximo atingido'
        : pomo
          ? `Estudando · Ciclo ${pomo.cycle}`
          : 'Estudando agora';
    }
    if (bannerEl) bannerEl.style.display = !isBreak && live.segmentTruncated ? 'flex' : 'none';
    if (rawEl) rawEl.textContent = StudyApp.time.formatClock(live.segmentRawMs);

    if (segRowEl && !isBreak) {
      segRowEl.innerHTML =
        StudyApp.time.formatDuration(live.segmentCountedMs) +
        (live.segmentTruncated
          ? `<span class="segment-duration-sub">Bruto: ${StudyApp.time.formatDuration(
              live.segmentRawMs
            )}</span>`
          : '');
    }
    if (breakRowEl && isBreak) {
      breakRowEl.textContent = StudyApp.time.formatDuration(live.activeBreakElapsedMs);
    }

    // Atualiza anel de progresso animado do Pomodoro
    if (pomo) {
      const ringEl = document.getElementById('pomo-ring-progress');
      const countEl = document.getElementById('pomo-countdown');
      if (ringEl) {
        const dashOffset = POMO_RING_CIRCUMFERENCE * (1 - pomo.progress);
        ringEl.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
      }
      if (countEl) {
        countEl.textContent = formatCountdown(pomo.phaseRemainingMs);
      }
    }

    if (window.cronoDesktop && window.cronoDesktop.floatingTimer) {
      window.cronoDesktop.floatingTimer.update({
        total: StudyApp.time.formatClock(live.sessionTotalCountedMs),
        partial: StudyApp.time.formatClock(partialMs),
        paused: Boolean(StudyApp.state.activeSession.paused),
        break: isBreak
      });
    }
    updateMobileFloatingPanel(live);
  }

  function openMobileFloatingPanel() {
    let panel = document.getElementById('mobile-floating-timer');
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = 'mobile-floating-timer';
      panel.style.cssText = 'position:fixed;z-index:9999;right:16px;bottom:88px;width:min(290px,calc(100vw - 32px));padding:16px;border:1px solid #394357;border-radius:16px;background:#111722;color:#f5f7fb;box-shadow:0 12px 40px #0009;font-family:system-ui,sans-serif';
      panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;color:#aab5c7;font-size:11px"><strong>CRONOESTUDOS · TIMER</strong><button type="button" data-close style="border:0;background:none;color:inherit;font-size:22px">×</button></div><div data-label style="margin-top:10px;color:#9aa7ba;font-size:11px;text-transform:uppercase">Tempo total</div><div data-time style="font-size:34px;font-weight:700;font-variant-numeric:tabular-nums">00:00:00</div><div data-other style="font-size:12px;color:#adb8c9"></div><div style="display:flex;gap:8px;margin-top:12px"><button type="button" data-toggle class="btn btn-secondary btn-sm">Mostrar parcial</button><button type="button" data-pause class="btn btn-primary btn-sm">Pausar</button></div>';
      document.body.appendChild(panel);
      panel.querySelector('[data-close]').addEventListener('click', () => panel.remove());
      panel.querySelector('[data-toggle]').addEventListener('click', (event) => {
        panel.dataset.partial = panel.dataset.partial === 'true' ? 'false' : 'true';
        event.currentTarget.textContent = panel.dataset.partial === 'true' ? 'Mostrar total' : 'Mostrar parcial';
        tick();
      });
      panel.querySelector('[data-pause]').addEventListener('click', async () => {
        if (StudyApp.state.activeSession.paused) await StudyApp.timer.resumeSession();
        else await StudyApp.timer.pauseSession();
        const root = document.getElementById('view-root');
        if (StudyApp.state.currentView === 'study' && root) render(root);
        tick();
      });
    }
    tick();
  }

  function updateMobileFloatingPanel(live) {
    const panel = document.getElementById('mobile-floating-timer');
    if (!panel || !live) return;
    const isBreak = Boolean(live.pomodoro && live.pomodoro.phase === 'break');
    const entries = isBreak ? StudyApp.timer.getSessionBreaks(StudyApp.state.activeSession.id) : StudyApp.timer.getSessionSegments(StudyApp.state.activeSession.id);
    const last = entries[entries.length - 1];
    const partial = StudyApp.state.activeSession.paused && last
      ? last.durationMs || 0
      : isBreak ? live.activeBreakElapsedMs : live.segmentCountedMs;
    const showingPartial = panel.dataset.partial === 'true';
    panel.querySelector('[data-label]').textContent = showingPartial ? (isBreak ? 'Tempo parcial · descanso' : 'Tempo parcial · segmento') : 'Tempo total da sessão';
    panel.querySelector('[data-time]').textContent = StudyApp.time.formatClock(showingPartial ? partial : live.sessionTotalCountedMs);
    panel.querySelector('[data-other]').textContent = showingPartial ? `Total da sessão: ${StudyApp.time.formatClock(live.sessionTotalCountedMs)}` : `Parcial: ${StudyApp.time.formatClock(partial)}`;
    panel.querySelector('[data-pause]').textContent = StudyApp.state.activeSession.paused ? 'Retomar' : 'Pausar';
  }

  /** Ativa o brilho sutil na próxima renderização após uma troca automática de fase. */
  function markPhaseTransition() {
    pendingPhaseFlash = true;
  }

  StudyApp.views.study = { render, tick, markPhaseTransition };
  StudyApp.updateMobileFloatingPanel = updateMobileFloatingPanel;

  if (window.cronoDesktop && window.cronoDesktop.floatingTimer) {
    window.cronoDesktop.floatingTimer.onAction(async (action) => {
      try {
        if (action === 'pause') await StudyApp.timer.pauseSession();
        if (action === 'resume') await StudyApp.timer.resumeSession();
        const root = document.getElementById('view-root');
        if (root && StudyApp.state.currentView === 'study') render(root);
      } catch (err) {
        console.error('Falha ao controlar o cronômetro flutuante:', err);
      }
    });
  }
})(window.StudyApp);
