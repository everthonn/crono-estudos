/**
 * ui.js
 * Componentes reutilizáveis de UI: ícones SVG inline, toasts, modais customizados
 * (evitando alert/confirm nativos que têm má experiência em Capacitor/mobile)
 * e modal de criação/edição de matéria, assunto e troca de segmento.
 */
(function (StudyApp) {
  'use strict';

  /** Ícones SVG em linha (100% offline, sem bibliotecas externas). */
  const ICONS = {
    timer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M10 2h4"/></svg>`,
    book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
    calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>`,
    chart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    play: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>`,
    stop: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>`,
    swap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>`,
    close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
    alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
    info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`,
    chevronLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
    chevronRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>`,
    upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/></svg>`,
    skip: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`,
    coffee: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>`,
    volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
    flag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
    pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`
  };

  /** Exibe uma notificação temporária no topo da tela. */
  function toast(message, type, durationMs) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type ? 'toast-' + type : ''}`;
    el.textContent = message;
    root.appendChild(el);
    window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      window.setTimeout(() => el.remove(), 220);
    }, durationMs || 3600);
  }

  let activeModalCleanup = null;

  /** Fecha o modal atualmente aberto, se houver. */
  function closeModal() {
    if (activeModalCleanup) {
      activeModalCleanup();
      activeModalCleanup = null;
    }
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  }

  /**
   * Abre um modal customizado.
   * @param {object} opts { title, bodyHtml, footerHtml, onMount }
   */
  function openModal(opts) {
    closeModal();
    const root = document.getElementById('modal-root');
    if (!root) return;

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="modal-panel">
        <div class="modal-header">
          <h2 class="modal-title">${StudyApp.escapeHtml(opts.title || '')}</h2>
          <button type="button" class="icon-btn" data-modal-close aria-label="Fechar">${ICONS.close}</button>
        </div>
        <div class="modal-body">${opts.bodyHtml || ''}</div>
        ${opts.footerHtml ? `<div class="modal-footer">${opts.footerHtml}</div>` : ''}
      </div>
    `;

    root.appendChild(backdrop);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeModal();
    };
    document.addEventListener('keydown', onKeyDown);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-modal-close]')) {
        closeModal();
      }
    });

    activeModalCleanup = () => {
      document.removeEventListener('keydown', onKeyDown);
    };

    if (typeof opts.onMount === 'function') {
      opts.onMount(backdrop, closeModal);
    }
  }

  /** Modal de confirmação (retorna Promise<boolean>). */
  function confirmDialog(opts) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (value) => {
        if (settled) return;
        settled = true;
        closeModal();
        resolve(value);
      };

      openModal({
        title: opts.title || 'Confirmar ação',
        bodyHtml: `<p style="margin:0;color:var(--text-secondary);font-size:14px;line-height:1.55;">${StudyApp.escapeHtml(
          opts.message || ''
        )}</p>`,
        footerHtml: `
          <button type="button" class="btn btn-secondary" data-cancel>${StudyApp.escapeHtml(
            opts.cancelLabel || 'Cancelar'
          )}</button>
          <button type="button" class="btn ${
            opts.danger ? 'btn-danger' : 'btn-primary'
          }" data-confirm>${StudyApp.escapeHtml(opts.confirmLabel || 'Confirmar')}</button>
        `,
        onMount(el) {
          el.querySelector('[data-cancel]').addEventListener('click', () => done(false));
          el.querySelector('[data-confirm]').addEventListener('click', () => done(true));
          el.addEventListener('click', (e) => {
            if (e.target === el || e.target.closest('[data-modal-close]')) done(false);
          });
        }
      });
    });
  }

  /** Modal para criar ou editar uma Matéria. */
  function openSubjectModal(existing, onSaved) {
    const isEdit = Boolean(existing);
    let selectedColor = isEdit ? existing.color : StudyApp.pickNextColor();
    const esc = StudyApp.escapeHtml;

    openModal({
      title: isEdit ? 'Editar matéria' : 'Nova matéria',
      bodyHtml: `
        <form id="subject-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field">
            <label class="field-label" for="subject-name-input">Nome da matéria</label>
            <input id="subject-name-input" class="input" type="text" maxlength="60" placeholder="Ex: Matemática, Física, História…" value="${
              isEdit ? esc(existing.name) : ''
            }" required />
          </div>
          <div class="field">
            <span class="field-label">Cor de identificação</span>
            <div class="color-swatches" id="subject-color-picker">
              ${StudyApp.SUBJECT_COLORS.map(
                (color) => `
                  <button type="button" class="color-swatch ${
                    color === selectedColor ? 'selected' : ''
                  }" data-color="${color}" style="background:${color}" aria-label="Cor ${color}"></button>
                `
              ).join('')}
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
        <button type="submit" form="subject-form" class="btn btn-primary">${
          isEdit ? 'Salvar alterações' : 'Criar matéria'
        }</button>
      `,
      onMount(el, close) {
        const input = el.querySelector('#subject-name-input');
        const swatches = el.querySelectorAll('.color-swatch');
        window.setTimeout(() => input.focus(), 40);

        swatches.forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedColor = btn.dataset.color;
            swatches.forEach((b) => b.classList.toggle('selected', b === btn));
          });
        });

        el.querySelector('#subject-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = input.value.trim();
          if (!name) {
            toast('Informe o nome da matéria.', 'warning');
            return;
          }
          const now = Date.now();
          const subject = isEdit
            ? { ...existing, name, color: selectedColor, updatedAt: now }
            : { id: StudyApp.uid('sub'), name, color: selectedColor, createdAt: now, updatedAt: now };

          await StudyApp.db.saveSubject(subject);
          close();
          toast(isEdit ? 'Matéria atualizada.' : 'Matéria criada!', 'success');
          if (typeof onSaved === 'function') onSaved(subject);
          StudyApp.refreshCurrentView();
        });
      }
    });
  }

  /** Modal para criar ou editar um Assunto dentro de uma matéria. */
  function openTopicModal(subjectId, existing, onSaved) {
    const isEdit = Boolean(existing);
    const subject = StudyApp.state.subjects.find((s) => s.id === subjectId);
    if (!subject) {
      toast('Matéria não encontrada.', 'error');
      return;
    }
    const esc = StudyApp.escapeHtml;

    openModal({
      title: isEdit ? 'Editar assunto' : 'Novo assunto',
      bodyHtml: `
        <form id="topic-form" style="display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-secondary);">
            <span class="color-dot" style="background:${esc(subject.color)}"></span>
            <span>Matéria: <strong style="color:var(--text-primary);">${esc(subject.name)}</strong></span>
          </div>
          <div class="field">
            <label class="field-label" for="topic-name-input">Nome do assunto</label>
            <input id="topic-name-input" class="input" type="text" maxlength="80" placeholder="Ex: Logaritmo, Trigonometria…" value="${
              isEdit ? esc(existing.name) : ''
            }" required />
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
        <button type="submit" form="topic-form" class="btn btn-primary">${
          isEdit ? 'Salvar alterações' : 'Adicionar assunto'
        }</button>
      `,
      onMount(el, close) {
        const input = el.querySelector('#topic-name-input');
        window.setTimeout(() => input.focus(), 40);

        el.querySelector('#topic-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = input.value.trim();
          if (!name) {
            toast('Informe o nome do assunto.', 'warning');
            return;
          }
          const now = Date.now();
          const topic = isEdit
            ? { ...existing, name, updatedAt: now }
            : { id: StudyApp.uid('top'), subjectId, name, createdAt: now, updatedAt: now };

          await StudyApp.db.saveTopic(topic);
          close();
          toast(isEdit ? 'Assunto atualizado.' : 'Assunto adicionado!', 'success');
          if (typeof onSaved === 'function') onSaved(topic);
          StudyApp.refreshCurrentView();
        });
      }
    });
  }

  /**
   * Modal de "Trocar assunto / matéria" durante a sessão ativa.
   * Permite selecionar qualquer matéria/assunto existente (e oferece atalho rápido para criar assunto).
   */
  function openSwitchSegmentModal(onConfirm, opts) {
    const options = opts || {};
    const isBreakMode = Boolean(options.isBreak);
    const subjects = StudyApp.state.subjects;
    const topics = StudyApp.state.topics;
    const currentSeg = StudyApp.state.activeSegment;
    const pomo =
      StudyApp.state.activeSession &&
      StudyApp.state.activeSession.pomodoro &&
      StudyApp.state.activeSession.pomodoro.enabled
        ? StudyApp.state.activeSession.pomodoro
        : null;
    const refSubjectId = currentSeg ? currentSeg.subjectId : pomo ? pomo.nextSubjectId : null;
    const refTopicId = currentSeg ? currentSeg.topicId : pomo ? pomo.nextTopicId : null;
    const esc = StudyApp.escapeHtml;

    const selectableSubjects = subjects.filter((s) =>
      topics.some((t) => t.subjectId === s.id)
    );

    if (selectableSubjects.length === 0) {
      toast('Cadastre ao menos uma matéria com assunto antes de trocar.', 'warning');
      return;
    }

    let selectedSubjectId =
      refSubjectId && selectableSubjects.some((s) => s.id === refSubjectId)
        ? refSubjectId
        : selectableSubjects[0].id;

    openModal({
      title: isBreakMode ? 'Escolher próximo assunto / matéria' : 'Trocar assunto / matéria',
      bodyHtml: `
        <p style="margin:0;font-size:13px;color:var(--text-secondary);line-height:1.5;">
          ${
            isBreakMode
              ? 'Você está no descanso do Pomodoro. A matéria e o assunto selecionados serão usados assim que o próximo ciclo de estudo começar.'
              : 'O segmento atual será fechado e salvo agora, e o novo começa imediatamente — sem pausar o cronômetro geral da sessão.'
          }
        </p>
        <div class="field">
          <label class="field-label" for="switch-subject">Nova matéria</label>
          <select id="switch-subject" class="select">
            ${subjects
              .map(
                (s) =>
                  `<option value="${esc(s.id)}" ${
                    s.id === selectedSubjectId ? 'selected' : ''
                  }>${esc(s.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="switch-topic">Novo assunto</label>
          <select id="switch-topic" class="select"></select>
          <button type="button" id="switch-add-topic" class="btn btn-ghost btn-sm" style="align-self:flex-start;margin-top:2px;">
            ${ICONS.plus} Criar novo assunto nesta matéria
          </button>
        </div>
        <div id="switch-same-warning" class="banner banner-info" style="display:none;">
          ${ICONS.info}
          <span>Você selecionou o mesmo assunto atual; ao confirmar, o segmento será dividido em dois registros.</span>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
        <button type="button" id="switch-confirm" class="btn btn-primary">${ICONS.swap} Trocar agora</button>
      `,
      onMount(el, close) {
        const subSel = el.querySelector('#switch-subject');
        const topSel = el.querySelector('#switch-topic');
        const addTopicBtn = el.querySelector('#switch-add-topic');
        const confirmBtn = el.querySelector('#switch-confirm');
        const sameWarning = el.querySelector('#switch-same-warning');

        function populateTopics(preferTopicId) {
          const list = StudyApp.state.topics.filter((t) => t.subjectId === subSel.value);
          if (list.length === 0) {
            topSel.innerHTML = '<option value="">Nenhum assunto cadastrado</option>';
            topSel.disabled = true;
            confirmBtn.disabled = true;
            sameWarning.style.display = 'none';
            return;
          }
          topSel.disabled = false;
          confirmBtn.disabled = false;
          topSel.innerHTML = list
            .map(
              (t) =>
                `<option value="${esc(t.id)}" ${
                  preferTopicId && t.id === preferTopicId ? 'selected' : ''
                }>${esc(t.name)}</option>`
            )
            .join('');
          // Por conveniência, tenta pré-selecionar um assunto diferente do atual
          if (!preferTopicId && !isBreakMode && refSubjectId && subSel.value === refSubjectId && list.length > 1) {
            const alt = list.find((t) => t.id !== refTopicId);
            if (alt) topSel.value = alt.id;
          }
          updateWarning();
        }

        function updateWarning() {
          const isSame =
            !isBreakMode &&
            refSubjectId &&
            subSel.value === refSubjectId &&
            topSel.value === refTopicId;
          sameWarning.style.display = isSame ? 'flex' : 'none';
        }

        subSel.addEventListener('change', () => populateTopics());
        topSel.addEventListener('change', updateWarning);

        // Permite criar um assunto rápido sem perder a troca em andamento
        addTopicBtn.addEventListener('click', () => {
          const targetSubId = subSel.value;
          openTopicModal(targetSubId, null, (newTopic) => {
            openSwitchSegmentModal(onConfirm, options);
            window.setTimeout(() => {
              const sEl = document.querySelector('#switch-subject');
              const tEl = document.querySelector('#switch-topic');
              if (sEl && tEl) {
                sEl.value = targetSubId;
                sEl.dispatchEvent(new Event('change'));
                tEl.value = newTopic.id;
              }
            }, 20);
          });
        });

        confirmBtn.addEventListener('click', async () => {
          if (!subSel.value || !topSel.value) return;
          close();
          await onConfirm(subSel.value, topSel.value);
        });

        populateTopics();
      }
    });
  }

  /** Modal para criar ou editar uma Prova / Vestibular. */
  function openExamModal(existing, onSaved) {
    const isEdit = Boolean(existing);
    const isPinned = isEdit && StudyApp.state.settings.pinnedExamId === existing.id;
    const esc = StudyApp.escapeHtml;

    openModal({
      title: isEdit ? 'Editar prova' : 'Nova prova',
      bodyHtml: `
        <form id="exam-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field">
            <label class="field-label" for="exam-name-input">Nome da prova / vestibular</label>
            <input id="exam-name-input" class="input" type="text" maxlength="80" placeholder="Ex: FUVEST 1ª fase, ENEM Dia 1…" value="${
              isEdit ? esc(existing.name) : ''
            }" required />
          </div>
          <div class="field">
            <label class="field-label" for="exam-date-input">Data da prova</label>
            <input id="exam-date-input" class="input tabular" type="date" value="${
              isEdit ? esc(existing.date) : ''
            }" required />
          </div>
          <label class="pomo-toggle-row" for="exam-pin-input" style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-app);border:1px solid var(--border-subtle);">
            <div class="pomo-toggle-text">
              <span class="pomo-toggle-title">Fixar na tela inicial</span>
              <span class="pomo-toggle-sub">Mostra esta prova em destaque no lugar da mais próxima</span>
            </div>
            <span class="switch">
              <input type="checkbox" id="exam-pin-input" ${isPinned ? 'checked' : ''} />
              <span class="switch-track"></span>
            </span>
          </label>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
        <button type="submit" form="exam-form" class="btn btn-primary">${
          isEdit ? 'Salvar alterações' : 'Adicionar prova'
        }</button>
      `,
      onMount(el, close) {
        const nameInput = el.querySelector('#exam-name-input');
        const dateInput = el.querySelector('#exam-date-input');
        const pinInput = el.querySelector('#exam-pin-input');
        window.setTimeout(() => nameInput.focus(), 40);

        el.querySelector('#exam-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = nameInput.value.trim();
          const date = dateInput.value.trim();
          if (!name) {
            toast('Informe o nome da prova.', 'warning');
            return;
          }
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            toast('Selecione uma data válida.', 'warning');
            return;
          }

          const now = Date.now();
          const exam = isEdit
            ? { ...existing, name, date, updatedAt: now }
            : { id: StudyApp.uid('exm'), name, date, createdAt: now, updatedAt: now };

          await StudyApp.db.saveExam(exam);

          if (pinInput.checked) {
            await StudyApp.db.setSetting('pinnedExamId', exam.id);
          } else if (isPinned) {
            await StudyApp.db.setSetting('pinnedExamId', null);
          }

          close();
          toast(isEdit ? 'Prova atualizada.' : 'Prova adicionada!', 'success');
          if (typeof onSaved === 'function') onSaved(exam);
          StudyApp.refreshCurrentView();
        });
      }
    });
  }

  StudyApp.ui = {
    ICONS,
    toast,
    openModal,
    closeModal,
    confirmDialog,
    openSubjectModal,
    openTopicModal,
    openExamModal,
    openSwitchSegmentModal
  };
})(window.StudyApp);
