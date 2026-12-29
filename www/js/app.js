/**
 * app.js
 * Ponto de entrada da aplicação: inicializa o IndexedDB, monta a navegação
 * responsiva (sidebar no desktop, barra inferior no mobile), gerencia o loop
 * de atualização visual baseado em timestamps, alternância automática do Pomodoro
 * e retorno de segundo plano.
 */
(function (StudyApp) {
  'use strict';

  const NAV_ITEMS = [
    { id: 'study', label: 'Estudar', icon: 'timer' },
    { id: 'subjects', label: 'Matérias', icon: 'book' },
    { id: 'exams', label: 'Provas', icon: 'flag' },
    { id: 'calendar', label: 'Calendário', icon: 'calendar' },
    { id: 'stats', label: 'Estatísticas', shortLabel: 'Gráficos', icon: 'chart' },
    { id: 'reminders', label: 'Lembretes', icon: 'flag' },
    { id: 'settings', label: 'Ajustes', icon: 'settings' }
  ];

  let tickTimerId = null;
  let androidNotificationActive = false;
  let androidNotificationUnavailable = false;
  let lastAndroidNotificationPayload = null;

  function formatMiniCountdown(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / StudyApp.time.MS_SEC));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(minutes)}:${pad(seconds)}`;
  }

  /** Constrói os links de navegação na sidebar desktop e no menu móvel. */
  function buildNavigation() {
    const ICONS = StudyApp.ui.ICONS;
    const sidebarNav = document.getElementById('sidebar-nav');
    const mobileDrawerNav = document.getElementById('mobile-drawer-nav');

    const markup = NAV_ITEMS.map(
      (item) => `
        <button type="button" class="nav-item" data-nav="${item.id}">
          ${ICONS[item.icon]}
          <span>${item.label}</span>
        </button>
      `
    ).join('');
    if (sidebarNav) sidebarNav.innerHTML = markup;
    if (mobileDrawerNav) mobileDrawerNav.innerHTML = markup;

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(btn.dataset.nav);
        closeMobileDrawer();
      });
    });

    const menuButton = document.getElementById('mobile-menu-button');
    const closeButton = document.getElementById('mobile-menu-close');
    const drawerBackdrop = document.getElementById('mobile-drawer-backdrop');
    if (menuButton && closeButton && drawerBackdrop) {
      menuButton.addEventListener('click', openMobileDrawer);
      closeButton.addEventListener('click', closeMobileDrawer);
      drawerBackdrop.addEventListener('click', (event) => {
        if (event.target === drawerBackdrop) closeMobileDrawer();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !drawerBackdrop.hidden) closeMobileDrawer();
      });
    }
  }

  function openMobileDrawer() {
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    const menuButton = document.getElementById('mobile-menu-button');
    if (!backdrop || !menuButton) return;
    backdrop.hidden = false;
    menuButton.setAttribute('aria-expanded', 'true');
    menuButton.setAttribute('aria-label', 'Fechar menu de navegação');
    const firstItem = backdrop.querySelector('[data-nav]');
    if (firstItem) firstItem.focus();
  }

  function closeMobileDrawer() {
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    const menuButton = document.getElementById('mobile-menu-button');
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    if (menuButton) {
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-label', 'Abrir menu de navegação');
      menuButton.focus();
    }
  }

  /** Destaca o item ativo nos menus. */
  function updateActiveNav() {
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      const isActive = btn.dataset.nav === StudyApp.state.currentView;
      btn.classList.toggle('active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  /** Renderiza uma tela no container principal. */
  function navigate(viewId) {
    const target = StudyApp.views[viewId] ? viewId : 'study';
    StudyApp.state.currentView = target;
    updateActiveNav();
    refreshCurrentView();

    // Atualiza o hash sem causar erros em file:// (Electron)
    try {
      if (window.location.hash !== `#${target}`) {
        window.history.replaceState(null, '', `#${target}`);
      }
    } catch (_) {
      // Ambientes restritos podem bloquear replaceState
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /** Re-renderiza a view atualmente exibida. */
  function refreshCurrentView() {
    const root = document.getElementById('view-root');
    const view = StudyApp.views[StudyApp.state.currentView];
    if (root && view && typeof view.render === 'function') {
      view.render(root);
    }
  }

  /**
   * Trata a troca de fase do Pomodoro: som sintetizado, vibração, toast,
   * notificação de sistema (quando em segundo plano) e atualização visual.
   */
  function handlePomodoroTransition(transition, opts) {
    const options = opts || {};
    if (!transition || transition.stalledByLimit) return;

    const toBreak = transition.toPhase === 'break';
    const title = toBreak ? 'Hora do descanso!' : 'De volta aos estudos!';
    const body = toBreak
      ? `Ciclo ${transition.cycle} concluído. Descanse um pouco — a pausa não entra nas estatísticas.`
      : `Ciclo ${transition.cycle} iniciado: ${transition.subjectName} · ${transition.topicName}.`;

    if (StudyApp.sound) {
      if (toBreak) StudyApp.sound.playBreakStart();
      else StudyApp.sound.playStudyStart();
      if (!options.fromManualSkip) {
        StudyApp.sound.vibrate(toBreak ? [150, 70, 150] : [120, 50, 120, 50, 180]);
        StudyApp.sound.notify(title, body);
      }
    }

    StudyApp.ui.toast(
      options.fromManualSkip ? (toBreak ? 'Descanso iniciado.' : `Ciclo ${transition.cycle} iniciado!`) : `${title} ${body}`,
      toBreak ? 'info' : 'success',
      options.fromManualSkip ? 3000 : 5500
    );

    if (StudyApp.views.study && typeof StudyApp.views.study.markPhaseTransition === 'function') {
      StudyApp.views.study.markPhaseTransition();
    }

    updateGlobalLiveIndicators();
    if (StudyApp.state.currentView === 'study' || StudyApp.state.currentView === 'calendar') {
      refreshCurrentView();
    }
  }

  /**
   * Atualiza os indicadores globais de sessão em andamento (sidebar desktop e topbar mobile).
   * Clicar neles leva rapidamente de volta à tela "Estudar".
   */
  function updateGlobalLiveIndicators() {
    const sidebarSlot = document.getElementById('sidebar-live-slot');
    const mobileSlot = document.getElementById('mobile-live-slot');
    const live = StudyApp.timer.getLiveMetrics();
    const esc = StudyApp.escapeHtml;

    const notificationPlugin = window.Capacitor && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins
      ? window.Capacitor.Plugins.StudyNotification : null;
    if (notificationPlugin && !androidNotificationUnavailable) {
      if (live) {
        const session = StudyApp.state.activeSession;
        const isBreak = Boolean(live.pomodoro && live.pomodoro.phase === 'break');
        const entries = isBreak ? StudyApp.timer.getSessionBreaks(session.id) : StudyApp.timer.getSessionSegments(session.id);
        const last = entries[entries.length - 1];
        const partialMs = session.paused && last ? last.durationMs || 0 : (isBreak ? live.activeBreakElapsedMs : live.segmentCountedMs);
        const payload = { total: StudyApp.time.formatClock(live.sessionTotalCountedMs), partial: StudyApp.time.formatClock(partialMs), paused: Boolean(session.paused), isBreak };
        const payloadKey = JSON.stringify(payload);
        if (!androidNotificationActive || payloadKey !== lastAndroidNotificationPayload) {
          const method = androidNotificationActive ? 'update' : 'start';
          androidNotificationActive = true;
          lastAndroidNotificationPayload = payloadKey;
          notificationPlugin[method](payload).catch((error) => {
            androidNotificationActive = false;
            lastAndroidNotificationPayload = null;
            androidNotificationUnavailable = true;
          console.warn('Notificação do cronômetro indisponível:', error);
          });
        }
      } else if (androidNotificationActive) {
        notificationPlugin.stop().catch(() => {});
        androidNotificationActive = false;
        lastAndroidNotificationPayload = null;
      }
    }
    if (!live) androidNotificationUnavailable = false;

    if (live && StudyApp.updateMobileFloatingPanel) StudyApp.updateMobileFloatingPanel(live);

    if (!live || (!StudyApp.state.activeSegment && !StudyApp.state.activeBreak && !StudyApp.state.activeSession?.paused)) {
      if (sidebarSlot) sidebarSlot.innerHTML = '';
      if (mobileSlot) mobileSlot.innerHTML = '';
      return;
    }

    if (window.cronoDesktop && window.cronoDesktop.floatingTimer) {
      const session = StudyApp.state.activeSession;
      const isBreak = Boolean(live.pomodoro && live.pomodoro.phase === 'break');
      const entries = isBreak ? StudyApp.timer.getSessionBreaks(session.id) : StudyApp.timer.getSessionSegments(session.id);
      const last = entries[entries.length - 1];
      const partialMs = session.paused && last ? last.durationMs || 0 : (isBreak ? live.activeBreakElapsedMs : live.segmentCountedMs);
      window.cronoDesktop.floatingTimer.update({
        total: StudyApp.time.formatClock(live.sessionTotalCountedMs),
        partial: StudyApp.time.formatClock(partialMs),
        paused: Boolean(session.paused),
        break: isBreak
      });
    }

    const pomo = live.pomodoro;
    const isBreak = Boolean(pomo && pomo.phase === 'break');
    const isTrunc = !isBreak && live.segmentTruncated;
    const sub = StudyApp.state.activeSegment
      ? StudyApp.resolveSubject(StudyApp.state.activeSegment)
      : pomo && pomo.nextSubject
        ? pomo.nextSubject
        : { name: 'Pausa Pomodoro' };
    const top = StudyApp.state.activeSegment
      ? StudyApp.resolveTopic(StudyApp.state.activeSegment)
      : pomo && pomo.nextTopic
        ? pomo.nextTopic
        : { name: `Ciclo ${pomo ? pomo.cycle : 1}` };

    const clock = StudyApp.state.activeSession.paused
      ? StudyApp.time.formatClock(live.sessionTotalCountedMs)
      : pomo
      ? formatMiniCountdown(pomo.phaseRemainingMs)
      : StudyApp.time.formatClock(live.sessionTotalCountedMs);
    const mobileClock = isBreak ? `Pausa ${clock}` : clock;
    const stateClass = isTrunc ? 'is-truncated' : isBreak ? 'is-break' : '';
    const statusLabel = isTrunc
      ? 'Limite atingido'
      : isBreak
        ? `Descanso · C${pomo.cycle}`
        : pomo
          ? `Foco · C${pomo.cycle}`
          : 'Estudando agora';
    const metaLabel = isBreak ? `Próximo: ${sub.name} · ${top.name}` : `${sub.name} · ${top.name}`;

    if (sidebarSlot) {
      const existingCard = sidebarSlot.querySelector('.sidebar-live');
      if (!existingCard) {
        sidebarSlot.innerHTML = `
          <button type="button" class="sidebar-live ${stateClass}" id="sidebar-live-btn" title="Voltar para a sessão ativa">
            <div class="sidebar-live-row">
              <span class="pulse-dot"></span>
              <span id="sidebar-live-status">${statusLabel}</span>
            </div>
            <div class="sidebar-live-time" id="sidebar-live-clock">${clock}</div>
            <div class="sidebar-live-meta" id="sidebar-live-meta">${esc(metaLabel)}</div>
          </button>
        `;
        sidebarSlot.querySelector('#sidebar-live-btn').addEventListener('click', () => {
          navigate('study');
        });
      } else {
        existingCard.classList.toggle('is-truncated', isTrunc);
        existingCard.classList.toggle('is-break', !isTrunc && isBreak);
        const statusEl = sidebarSlot.querySelector('#sidebar-live-status');
        const clockEl = sidebarSlot.querySelector('#sidebar-live-clock');
        const metaEl = sidebarSlot.querySelector('#sidebar-live-meta');
        if (statusEl) statusEl.textContent = statusLabel;
        if (clockEl) clockEl.textContent = clock;
        if (metaEl) metaEl.textContent = metaLabel;
      }
    }

    if (mobileSlot) {
      const existingPill = mobileSlot.querySelector('.mobile-live-pill');
      if (!existingPill) {
        mobileSlot.innerHTML = `
          <button type="button" class="mobile-live-pill ${stateClass}" id="mobile-live-btn" title="Voltar para a sessão ativa">
            <span class="pulse-dot"></span>
            <span id="mobile-live-clock">${mobileClock}</span>
          </button>
        `;
        mobileSlot.querySelector('#mobile-live-btn').addEventListener('click', () => {
          navigate('study');
        });
      } else {
        existingPill.classList.toggle('is-truncated', isTrunc);
        existingPill.classList.toggle('is-break', !isTrunc && isBreak);
        const clockEl = mobileSlot.querySelector('#mobile-live-clock');
        if (clockEl) clockEl.textContent = mobileClock;
      }
    }
  }

  /** Executa checagem automática do Pomodoro + atualização visual via Date.now(). */
  async function runTick() {
    if (!StudyApp.state.activeSession) return;

    try {
      const transition = await StudyApp.timer.advancePomodoroIfNeeded();
      if (transition && !transition.stalledByLimit) {
        handlePomodoroTransition(transition);
        return;
      }
    } catch (err) {
      console.error('Erro na transição do Pomodoro:', err);
    }

    updateGlobalLiveIndicators();
    const current = StudyApp.views[StudyApp.state.currentView];
    if (current && typeof current.tick === 'function') {
      current.tick();
    }
  }

  /** Inicia o loop de atualização visual leve (500ms para transições suaves de segundo). */
  function startTickLoop() {
    if (tickTimerId) window.clearInterval(tickTimerId);
    tickTimerId = window.setInterval(runTick, 500);
  }

  /** Recalcula imediatamente ao voltar do segundo plano (essencial no mobile/Capacitor). */
  function bindResumeEvents() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        runTick();
      }
    });
    window.addEventListener('focus', runTick);
    window.addEventListener('pageshow', runTick);
  }

  async function init() {
    buildNavigation();
    bindResumeEvents();

    if (window.Capacitor && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.StudyNotification) {
      window.Capacitor.Plugins.StudyNotification.addListener('action', async () => {
        try {
          if (StudyApp.state.activeSession && StudyApp.state.activeSession.paused) await StudyApp.timer.resumeSession();
          else if (StudyApp.state.activeSession) await StudyApp.timer.pauseSession();
          updateGlobalLiveIndicators();
          if (StudyApp.state.currentView === 'study') refreshCurrentView();
        } catch (error) { console.error('Falha ao controlar cronômetro pela notificação:', error); }
      });
    }

    try {
      await StudyApp.db.loadAllIntoState();
      await StudyApp.db.seedDefaultCurriculum();
    } catch (err) {
      const root = document.getElementById('view-root');
      if (root) {
        root.innerHTML = `
          <div class="card">
            <div class="empty-state">
              <div class="empty-icon">${StudyApp.ui.ICONS.alert}</div>
              <h2 class="empty-title">Erro ao abrir banco local</h2>
              <p class="empty-text">${StudyApp.escapeHtml(
                err.message || 'IndexedDB não pôde ser inicializado neste ambiente.'
              )}</p>
            </div>
          </div>
        `;
      }
      return;
    }

    if (window.cronoDesktop && window.cronoDesktop.hotkey) {
      const accelerator = StudyApp.state.settings.timerHotkey || 'Control+Alt+P';
      if (accelerator !== 'Control+Alt+P') await window.cronoDesktop.hotkey.set(accelerator);
      window.cronoDesktop.hotkey.onToggle(async () => {
        const session = StudyApp.state.activeSession;
        if (!session) return;
        try {
          if (session.paused) await StudyApp.timer.resumeSession();
          else await StudyApp.timer.pauseSession();
          updateGlobalLiveIndicators();
          if (StudyApp.state.currentView === 'study') refreshCurrentView();
        } catch (error) { console.error('Falha ao alternar o cronômetro pelo atalho:', error); }
      });
    } else {
      window.addEventListener('keydown', async (event) => {
        const parts = [];
        if (event.ctrlKey) parts.push('Control');
        if (event.altKey) parts.push('Alt');
        if (event.shiftKey) parts.push('Shift');
        if (event.metaKey) parts.push('Super');
        let key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
        const aliases = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ' ': 'Space' };
        key = aliases[key] || key;
        if ([...parts, key].join('+') !== (StudyApp.state.settings.timerHotkey || 'Control+Alt+P')) return;
        event.preventDefault();
        if (!StudyApp.state.activeSession) return;
        try {
          if (StudyApp.state.activeSession.paused) await StudyApp.timer.resumeSession();
          else await StudyApp.timer.pauseSession();
          updateGlobalLiveIndicators();
          if (StudyApp.state.currentView === 'study') refreshCurrentView();
        } catch (error) { console.error('Falha ao alternar o cronômetro pela tecla:', error); }
      });
    }

    // Avança fases vencidas caso o app tenha sido fechado durante um Pomodoro
    if (StudyApp.state.activeSession && StudyApp.state.activeSession.pomodoro) {
      try {
        await StudyApp.timer.advancePomodoroIfNeeded();
      } catch (_) {
        // Ignora erro silenciosamente e continua restauração
      }
    }

    const hashView = window.location.hash.replace(/^#/, '');
    const initialView = StudyApp.views[hashView] ? hashView : 'study';

    navigate(initialView);
    updateGlobalLiveIndicators();
    startTickLoop();

    // Se uma sessão foi restaurada após reabrir o app, avisa o usuário
    if (StudyApp.state.activeSession && (StudyApp.state.activeSegment || StudyApp.state.activeBreak)) {
      const live = StudyApp.timer.getLiveMetrics();
      if (live && !StudyApp.state.activeBreak && live.segmentTruncated) {
        StudyApp.ui.toast(
          `Sessão retomada! O segmento atual ultrapassou o limite de ${StudyApp.time.formatLimit(
            live.maxSegmentMs
          )} e será truncado ao fechar.`,
          'warning',
          6000
        );
      } else {
        StudyApp.ui.toast('Sessão em andamento restaurada pelo timestamp salvo.', 'success', 4000);
      }
    }
  }

  // Exporta funções globais de navegação/atualização
  StudyApp.navigate = navigate;
  StudyApp.refreshCurrentView = refreshCurrentView;
  StudyApp.updateGlobalLiveIndicators = updateGlobalLiveIndicators;
  StudyApp.handlePomodoroTransition = handlePomodoroTransition;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.StudyApp);
