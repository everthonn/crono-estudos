/**
 * views/settings.js
 * Tela "Ajustes":
 *  - Configuração da duração máxima de segmento (padrão: 15 horas)
 *  - Backup local (Exportar / Importar JSON) útil ao migrar entre desktop e mobile
 *  - Resumo do armazenamento IndexedDB e opção de limpar todos os dados
 */
(function (StudyApp) {
  'use strict';

  const PRESETS_HOURS = [2, 4, 8, 12, 15, 24];

  function render(container) {
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const currentMs = StudyApp.state.settings.maxSegmentMs;
    const { hours, minutes } = StudyApp.time.msToHoursMinutes(currentMs);
    const pomoSettings = StudyApp.state.settings.pomodoro || { ...StudyApp.DEFAULT_POMODORO };
    const totalSegments = StudyApp.state.segments.length;
    const totalBreaks = StudyApp.state.breaks.length;
    const truncatedSegments = StudyApp.state.segments.filter((s) => s.truncated).length;

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Ajustes</h1>
          <p class="view-subtitle">Configure o limite de duração dos segmentos e gerencie seus dados locais.</p>
        </div>
      </div>

      <div class="settings-stack">
        ${(window.cronoDesktop || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) ? `
        <section class="card">
          <div class="card-header"><h2 class="card-title">Atalho para pausar e retomar</h2><span class="badge badge-neutral">Funciona em segundo plano</span></div>
          <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);line-height:1.55;">Use a combinação abaixo para pausar ou retomar. No computador funciona mesmo com o app minimizado; no Android, quando o app estiver aberto e em foco. Padrão: <strong>Ctrl + Alt + P</strong>.</p>
          <div class="settings-actions"><button type="button" class="btn btn-secondary" id="btn-capture-hotkey">Alterar atalho</button><span id="timer-hotkey-label" class="badge badge-success">${esc((StudyApp.state.settings.timerHotkey || 'Control+Alt+P').replace('Control', 'Ctrl').replaceAll('+', ' + '))}</span></div>
          <p id="timer-hotkey-hint" style="margin:10px 0 0;font-size:12px;color:var(--text-muted);">É necessário usar Ctrl, Alt ou Shift junto com outra tecla.</p>
        </section>` : ''}
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Sincronização entre dispositivos</h2>
            <span class="badge ${StudyApp.state.user ? 'badge-success' : 'badge-neutral'}">${StudyApp.state.user ? 'Conectado' : 'Opcional'}</span>
          </div>
          <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);line-height:1.55;">
            ${StudyApp.state.user ? `Conta: <strong>${esc(StudyApp.state.user.email || '')}</strong>. Os registros são enviados quando há conexão.` : 'Entre ou crie uma conta para sincronizar matérias, assuntos, sessões, segmentos e pausas. O cache local mantém o app funcionando offline.'}
          </p>
          ${StudyApp.state.user ? `
            <div class="settings-actions"><button type="button" class="btn btn-secondary" id="btn-cloud-sync">Sincronizar agora</button><button type="button" class="btn btn-secondary" id="btn-cloud-logout">Sair da conta</button></div>` : `
            <form id="cloud-auth-form" style="display:flex;flex-direction:column;gap:12px;max-width:420px;">
              <input id="cloud-email" class="input" type="email" autocomplete="email" placeholder="E-mail" required />
              <input id="cloud-password" class="input" type="password" autocomplete="new-password" placeholder="Senha (mínimo 6 caracteres)" minlength="6" required />
              <div class="settings-actions"><button type="submit" class="btn btn-primary">Entrar</button><button type="button" class="btn btn-secondary" id="btn-cloud-register">Criar conta</button></div>
            </form>`}
        </section>
        <!-- Modo Pomodoro padrão -->
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Modo Pomodoro</h2>
            <span class="badge badge-neutral">Padrão: ${pomoSettings.studyMinutes}m / ${pomoSettings.breakMinutes}m</span>
          </div>
          <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);line-height:1.55;">
            Define os intervalos padrão ao ativar o modo Pomodoro na tela <strong>Estudar</strong>. Apenas os períodos de estudo entram nos gráficos e no calendário — descansos ficam salvos separadamente.
          </p>

          <form id="pomodoro-settings-form" style="display:flex;flex-direction:column;gap:14px;">
            <div class="max-dur-row">
              <div class="field">
                <label class="field-label" for="settings-pomo-study">Estudo (minutos)</label>
                <input id="settings-pomo-study" class="input tabular" type="number" min="1" max="240" step="1" value="${pomoSettings.studyMinutes}" />
              </div>
              <div class="field">
                <label class="field-label" for="settings-pomo-break">Descanso (minutos)</label>
                <input id="settings-pomo-break" class="input tabular" type="number" min="1" max="120" step="1" value="${pomoSettings.breakMinutes}" />
              </div>
            </div>

            <label class="pomo-toggle-row" for="settings-pomo-sound" style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-app);border:1px solid var(--border-subtle);">
              <div class="pomo-toggle-text">
                <span class="pomo-toggle-title">Alerta sonoro na troca de período</span>
                <span class="pomo-toggle-sub">Som suave sintetizado localmente (funciona offline)</span>
              </div>
              <span class="switch">
                <input type="checkbox" id="settings-pomo-sound" ${pomoSettings.soundEnabled ? 'checked' : ''} />
                <span class="switch-track"></span>
              </span>
            </label>

            <div class="settings-actions">
              <button type="submit" class="btn btn-primary">Salvar Pomodoro</button>
              <button type="button" class="btn btn-secondary" id="btn-test-pomo-sound">${ICONS.volume} Testar som</button>
              <button type="button" class="btn btn-secondary" id="btn-reset-pomo">Restaurar 50 / 5</button>
            </div>
          </form>
        </section>

        <!-- Duração máxima de segmento -->
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Duração máxima de segmento</h2>
            <span class="badge badge-neutral">Atual: ${StudyApp.time.formatLimit(currentMs)}</span>
          </div>
          <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);line-height:1.55;">
            Se um segmento ultrapassar esse limite (por exemplo, se você esqueceu o cronômetro rodando), o tempo excedente será descartado ao fechar o segmento. O registro é salvo com a duração limitada e marcado como <strong>Truncado</strong>.
          </p>

          <form id="max-duration-form" style="display:flex;flex-direction:column;gap:14px;">
            <div class="max-dur-row">
              <div class="field">
                <label class="field-label" for="max-hours-input">Horas</label>
                <input id="max-hours-input" class="input tabular" type="number" min="0" max="72" step="1" value="${hours}" />
              </div>
              <div class="field">
                <label class="field-label" for="max-minutes-input">Minutos</label>
                <input id="max-minutes-input" class="input tabular" type="number" min="0" max="59" step="1" value="${minutes}" />
              </div>
            </div>

            <div class="field">
              <span class="field-label">Atalhos rápidos</span>
              <div class="preset-row">
                ${PRESETS_HOURS.map(
                  (h) => `
                    <button
                      type="button"
                      class="filter-pill ${hours === h && minutes === 0 ? 'active' : ''}"
                      data-preset-hours="${h}"
                    >${h}h${h === 15 ? ' (padrão)' : ''}</button>
                  `
                ).join('')}
              </div>
            </div>

            <div class="settings-actions">
              <button type="submit" class="btn btn-primary">Salvar limite</button>
              <button type="button" class="btn btn-secondary" id="btn-reset-limit">Restaurar 15h</button>
            </div>
          </form>

          ${
            StudyApp.state.activeSession
              ? `
                <div class="banner banner-info" style="margin-top:14px;">
                  ${ICONS.info}
                  <span>Há uma sessão em andamento. O novo limite será aplicado imediatamente ao segmento ativo.</span>
                </div>
              `
              : ''
          }
        </section>

        <!-- Armazenamento & Backup -->
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Armazenamento local (IndexedDB)</h2>
            <span class="badge badge-success">Offline-first</span>
          </div>

          <div class="info-grid" style="margin-bottom:16px;">
            <div class="info-item">
              <div class="info-item-label">Matérias</div>
              <div class="info-item-value">${StudyApp.state.subjects.length}</div>
            </div>
            <div class="info-item">
              <div class="info-item-label">Assuntos</div>
              <div class="info-item-value">${StudyApp.state.topics.length}</div>
            </div>
            <div class="info-item">
              <div class="info-item-label">Segmentos</div>
              <div class="info-item-value">${totalSegments}</div>
            </div>
            <div class="info-item">
              <div class="info-item-label">Descansos</div>
              <div class="info-item-value" style="color:#67e8f9;">${totalBreaks}</div>
            </div>
          </div>
          ${
            truncatedSegments > 0 || StudyApp.state.exams.length > 0
              ? `<p style="margin:-6px 0 14px;font-size:12.5px;color:var(--text-secondary);">
                  ${
                    StudyApp.state.exams.length > 0
                      ? `Provas cadastradas: <strong style="color:var(--text-primary);">${StudyApp.state.exams.length}</strong>`
                      : ''
                  }${
                    StudyApp.state.exams.length > 0 && truncatedSegments > 0 ? ' · ' : ''
                  }${
                    truncatedSegments > 0
                      ? `<span style="color:var(--warning-text);">Segmentos truncados: <strong>${truncatedSegments}</strong></span>`
                      : ''
                  }
                </p>`
              : ''
          }

          <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);line-height:1.55;">
            Todos os dados ficam salvos no banco local <code>${esc(StudyApp.db.DB_NAME)}</code> (IndexedDB). Exporte um arquivo JSON para fazer backup ou transferir entre computador (Electron) e celular (Capacitor).
          </p>

          <div class="settings-actions">
            <button type="button" class="btn btn-secondary" id="btn-export-json">
              ${ICONS.download} Exportar backup (.json)
            </button>
            <button type="button" class="btn btn-secondary" id="btn-import-json">
              ${ICONS.upload} Importar backup (.json)
            </button>
            <input type="file" id="import-file-input" accept=".json,application/json" style="display:none;" />
          </div>
        </section>

        <!-- Zona de perigo -->
        <section class="card" style="border-color:rgba(244,63,94,0.28);">
          <div class="card-header">
            <h2 class="card-title" style="color:var(--danger-text);">Limpar todos os dados</h2>
          </div>
          <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);line-height:1.5;">
            Remove permanentemente todas as matérias, assuntos, sessões, segmentos e restaura as configurações para o padrão.
          </p>
          <button type="button" class="btn btn-danger-soft" id="btn-clear-all">
            ${ICONS.trash} Apagar tudo
          </button>
        </section>
      </div>
    `;

    try { StudyApp.cloud.initialize(); } catch (err) { console.warn(err.message); }
    const authForm = container.querySelector('#cloud-auth-form');
    if (authForm) {
      const email = container.querySelector('#cloud-email');
      const password = container.querySelector('#cloud-password');
      const authenticate = async (create) => {
        try {
          if (create) await StudyApp.cloud.signUp(email.value.trim(), password.value);
          else await StudyApp.cloud.signIn(email.value.trim(), password.value);
          StudyApp.ui.toast(create ? 'Conta criada e conectada.' : 'Login realizado.', 'success');
        } catch (err) { StudyApp.ui.toast(err.message || 'Falha no login Firebase.', 'error', 6000); }
      };
      authForm.addEventListener('submit', (event) => { event.preventDefault(); authenticate(false); });
      container.querySelector('#btn-cloud-register').addEventListener('click', () => authenticate(true));
    }
    const syncButton = container.querySelector('#btn-cloud-sync');
    if (syncButton) syncButton.addEventListener('click', async () => {
      try { await StudyApp.cloud.syncNow(); StudyApp.ui.toast('Dados sincronizados.', 'success'); }
      catch (err) { StudyApp.ui.toast(err.message || 'Falha na sincronização.', 'error'); }
    });
    const logoutButton = container.querySelector('#btn-cloud-logout');
    if (logoutButton) logoutButton.addEventListener('click', async () => { await StudyApp.cloud.signOut(); StudyApp.ui.toast('Você saiu da conta.', 'info'); });

    const captureHotkey = container.querySelector('#btn-capture-hotkey');
    if (captureHotkey) captureHotkey.addEventListener('click', () => {
      const hint = container.querySelector('#timer-hotkey-hint');
      captureHotkey.textContent = 'Pressione a combinação…';
      hint.textContent = 'Pressione Ctrl, Alt ou Shift junto com a tecla desejada. Esc cancela.';
      const capture = async (event) => {
        event.preventDefault(); event.stopPropagation();
        if (event.key === 'Escape') { window.removeEventListener('keydown', capture, true); captureHotkey.textContent = 'Alterar atalho'; return; }
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
        const parts = [];
        if (event.ctrlKey) parts.push('Control');
        if (event.altKey) parts.push('Alt');
        if (event.shiftKey) parts.push('Shift');
        if (event.metaKey) parts.push('Super');
        if (!parts.length) { hint.textContent = 'Adicione Ctrl, Alt ou Shift à combinação.'; return; }
        const keyMap = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ',': 'Comma', '.': 'Period' };
        let key = keyMap[event.key] || event.key;
        if (key.length === 1) key = key.toUpperCase();
        const accelerator = [...parts, key].join('+');
        window.removeEventListener('keydown', capture, true);
        try {
          const ok = window.cronoDesktop ? await window.cronoDesktop.hotkey.set(accelerator) : true;
          if (!ok) throw new Error('Esse atalho já está em uso ou não é válido.');
          await StudyApp.db.setSetting('timerHotkey', accelerator);
          StudyApp.ui.toast('Atalho atualizado.', 'success');
          render(container);
        } catch (error) {
          captureHotkey.textContent = 'Alterar atalho';
          hint.textContent = error.message || 'Não foi possível registrar esse atalho.';
        }
      };
      window.addEventListener('keydown', capture, true);
    });

    const hoursInput = container.querySelector('#max-hours-input');
    const minutesInput = container.querySelector('#max-minutes-input');

    // Salvar intervalos Pomodoro
    const pomoForm = container.querySelector('#pomodoro-settings-form');
    const pomoStudyEl = container.querySelector('#settings-pomo-study');
    const pomoBreakEl = container.querySelector('#settings-pomo-break');
    const pomoSoundEl = container.querySelector('#settings-pomo-sound');

    pomoForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const studyMinutes = Math.max(1, Math.min(240, Math.floor(Number(pomoStudyEl.value) || 50)));
      const breakMinutes = Math.max(1, Math.min(120, Math.floor(Number(pomoBreakEl.value) || 5)));
      const soundEnabled = Boolean(pomoSoundEl.checked);
      await StudyApp.db.setSetting('pomodoro', {
        ...StudyApp.state.settings.pomodoro,
        studyMinutes,
        breakMinutes,
        soundEnabled
      });
      StudyApp.ui.toast(`Pomodoro salvo (${studyMinutes}m / ${breakMinutes}m).`, 'success');
      render(container);
    });

    container.querySelector('#btn-test-pomo-sound').addEventListener('click', () => {
      if (!StudyApp.sound) return;
      const wasEnabled = StudyApp.state.settings.pomodoro.soundEnabled;
      StudyApp.state.settings.pomodoro.soundEnabled = true;
      StudyApp.sound.unlock();
      StudyApp.sound.playStudyStart();
      StudyApp.state.settings.pomodoro.soundEnabled = wasEnabled;
      StudyApp.ui.toast('Som de alerta reproduzido.', 'info', 2200);
    });

    container.querySelector('#btn-reset-pomo').addEventListener('click', async () => {
      await StudyApp.db.setSetting('pomodoro', {
        ...StudyApp.state.settings.pomodoro,
        studyMinutes: StudyApp.DEFAULT_POMODORO.studyMinutes,
        breakMinutes: StudyApp.DEFAULT_POMODORO.breakMinutes,
        soundEnabled: StudyApp.DEFAULT_POMODORO.soundEnabled
      });
      StudyApp.ui.toast('Pomodoro restaurado para 50m / 5m.', 'success');
      render(container);
    });

    // Salvar limite personalizado
    container.querySelector('#max-duration-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const h = Math.max(0, Math.floor(Number(hoursInput.value) || 0));
      const m = Math.max(0, Math.min(59, Math.floor(Number(minutesInput.value) || 0)));
      const totalMs = (h * 60 + m) * StudyApp.time.MS_MIN;

      if (totalMs <= 0) {
        StudyApp.ui.toast('Informe uma duração máxima maior que zero.', 'warning');
        return;
      }
      if (totalMs > 72 * StudyApp.time.MS_HOUR) {
        StudyApp.ui.toast('O limite máximo permitido é 72 horas.', 'warning');
        return;
      }

      await StudyApp.db.setSetting('maxSegmentMs', totalMs);
      StudyApp.updateGlobalLiveIndicators();
      StudyApp.ui.toast(
        `Limite atualizado para ${StudyApp.time.formatLimit(totalMs)}.`,
        'success'
      );
      render(container);
    });

    // Atalhos rápidos
    container.querySelectorAll('[data-preset-hours]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hoursInput.value = btn.dataset.presetHours;
        minutesInput.value = '0';
      });
    });

    // Restaurar 15h
    container.querySelector('#btn-reset-limit').addEventListener('click', async () => {
      await StudyApp.db.setSetting('maxSegmentMs', StudyApp.DEFAULT_MAX_SEGMENT_MS);
      StudyApp.updateGlobalLiveIndicators();
      StudyApp.ui.toast('Limite restaurado para o padrão (15h).', 'success');
      render(container);
    });

    // Exportar backup JSON
    container.querySelector('#btn-export-json').addEventListener('click', async () => {
      try {
        const backup = await StudyApp.db.exportBackup();
        const json = JSON.stringify(backup, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const dateStamp = StudyApp.time.toDateKey(Date.now());
        const a = document.createElement('a');
        a.href = url;
        a.download = `crono-estudos-backup-${dateStamp}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        StudyApp.ui.toast('Backup exportado!', 'success');
      } catch (err) {
        StudyApp.ui.toast(err.message || 'Falha ao exportar backup.', 'error');
      }
    });

    // Importar backup JSON
    const fileInput = container.querySelector('#import-file-input');
    container.querySelector('#btn-import-json').addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;

      const ok = await StudyApp.ui.confirmDialog({
        title: 'Importar backup?',
        message:
          'Os dados atuais serão substituídos pelo conteúdo do arquivo JSON selecionado. Deseja continuar?',
        confirmLabel: 'Importar e substituir',
        danger: true
      });
      if (!ok) return;

      try {
        const text = await file.text();
        const payload = JSON.parse(text);
        await StudyApp.db.importBackup(payload);
        StudyApp.updateGlobalLiveIndicators();
        StudyApp.ui.toast('Backup importado com sucesso!', 'success');
        render(container);
      } catch (err) {
        StudyApp.ui.toast(err.message || 'Arquivo JSON inválido.', 'error');
      }
    });

    // Apagar todos os dados
    container.querySelector('#btn-clear-all').addEventListener('click', async () => {
      const ok = await StudyApp.ui.confirmDialog({
        title: 'Apagar todos os dados?',
        message:
          'Essa ação não pode ser desfeita. Recomendamos exportar um backup antes de continuar.',
        confirmLabel: 'Apagar tudo',
        danger: true
      });
      if (!ok) return;

      await StudyApp.db.clearAllData();
      StudyApp.updateGlobalLiveIndicators();
      StudyApp.ui.toast('Todos os dados locais foram apagados.', 'success');
      render(container);
    });
  }

  StudyApp.views.settings = { render };
})(window.StudyApp);
