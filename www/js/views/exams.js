/**
 * views/exams.js
 * Tela "Provas":
 *  - Cadastro manual livre de provas/vestibulares (nome + data), nada pré-definido
 *  - Contagem regressiva em dias a partir da data local atual
 *  - Permite fixar manualmente qual prova aparece em destaque na tela inicial
 *    (senão, a mais próxima é destacada automaticamente)
 */
(function (StudyApp) {
  'use strict';

  function renderExamCard(entry, isFeatured, isPinned) {
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const { exam, daysLeft } = entry;
    const isPast = daysLeft < 0;
    const isToday = daysLeft === 0;
    const isSoon = daysLeft >= 0 && daysLeft <= 7;

    const statusBadge = isPinned
      ? '<span class="badge badge-accent">Fixada</span>'
      : isFeatured
        ? '<span class="badge badge-success">Em destaque</span>'
        : '';

    const urgencyClass = isPast
      ? 'is-past'
      : isToday
        ? 'is-today'
        : isSoon
          ? 'is-soon'
          : '';

    const bigValue = isPast
      ? String(Math.abs(daysLeft))
      : isToday
        ? 'HOJE'
        : String(daysLeft);
    const bigUnit = isPast
      ? Math.abs(daysLeft) === 1
        ? 'dia atrás'
        : 'dias atrás'
      : isToday
        ? ''
        : daysLeft === 1
          ? 'dia restante'
          : 'dias restantes';

    return `
      <article class="exam-card ${isFeatured ? 'is-featured' : ''} ${urgencyClass}">
        <div class="exam-card-main">
          <div class="exam-countdown-box">
            <span class="exam-countdown-num tabular">${bigValue}</span>
            ${bigUnit ? `<span class="exam-countdown-unit">${bigUnit}</span>` : ''}
          </div>
          <div class="exam-info">
            <div class="exam-title-line">
              <h3 class="exam-name">${esc(exam.name)}</h3>
              ${statusBadge}
            </div>
            <div class="exam-date">
              ${StudyApp.time.formatFullDate(exam.date)} · <span class="tabular">${StudyApp.time.formatShortDate(
                exam.date
              )}</span>
            </div>
          </div>
        </div>

        <div class="exam-card-actions">
          <button
            type="button"
            class="btn btn-sm ${isPinned ? 'btn-primary' : 'btn-secondary'}"
            data-toggle-pin="${esc(exam.id)}"
            title="${isPinned ? 'Desafixar e voltar ao modo automático' : 'Fixar esta prova na tela inicial'}"
          >
            ${ICONS.pin} <span>${isPinned ? 'Fixada' : 'Fixar'}</span>
          </button>
          <button
            type="button"
            class="icon-btn"
            data-edit-exam="${esc(exam.id)}"
            title="Editar prova"
            aria-label="Editar ${esc(exam.name)}"
          >${ICONS.edit}</button>
          <button
            type="button"
            class="icon-btn danger"
            data-delete-exam="${esc(exam.id)}"
            title="Remover prova"
            aria-label="Remover ${esc(exam.name)}"
          >${ICONS.trash}</button>
        </div>
      </article>
    `;
  }

  function render(container) {
    const ICONS = StudyApp.ui.ICONS;
    const exams = StudyApp.state.exams;
    const pinnedId = StudyApp.state.settings.pinnedExamId;
    const featured = StudyApp.getFeaturedExam();

    const enriched = exams.map((exam) => ({
      exam,
      daysLeft: StudyApp.time.daysUntilDateKey(exam.date)
    }));

    const upcoming = enriched
      .filter((e) => e.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft || a.exam.name.localeCompare(b.exam.name, 'pt-BR'));

    const past = enriched
      .filter((e) => e.daysLeft < 0)
      .sort((a, b) => b.daysLeft - a.daysLeft || a.exam.name.localeCompare(b.exam.name, 'pt-BR'));

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Provas & Vestibulares</h1>
          <p class="view-subtitle">Cadastre suas provas e acompanhe quantos dias faltam. Por padrão, a mais próxima aparece em destaque na tela inicial.</p>
        </div>
        <button type="button" class="btn btn-primary" id="btn-new-exam">
          ${ICONS.plus} Nova prova
        </button>
      </div>

      ${
        pinnedId && featured && featured.pinned
          ? `
            <div class="banner banner-info" style="align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <div style="display:flex;align-items:center;gap:10px;">
                ${ICONS.pin}
                <span>
                  Você fixou manualmente <strong>${StudyApp.escapeHtml(featured.exam.name)}</strong> na tela inicial.
                </span>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-unpin-auto">Voltar para automática</button>
            </div>
          `
          : ''
      }

      ${
        exams.length === 0
          ? `
            <section class="card">
              <div class="empty-state">
                <div class="empty-icon">${ICONS.flag}</div>
                <h2 class="empty-title">Nenhuma prova cadastrada</h2>
                <p class="empty-text">Adicione seus vestibulares ou provas (ex: FUVEST 1ª fase — 01/11/2027) para acompanhar a contagem regressiva de dias.</p>
                <button type="button" class="btn btn-primary" id="btn-empty-new-exam">${ICONS.plus} Cadastrar primeira prova</button>
              </div>
            </section>
          `
          : `
            ${
              upcoming.length > 0
                ? `
                  <section style="display:flex;flex-direction:column;gap:10px;">
                    <h2 class="section-label">Próximas provas (${upcoming.length})</h2>
                    <div class="exams-list">
                      ${upcoming
                        .map((entry) =>
                          renderExamCard(
                            entry,
                            Boolean(featured && featured.exam.id === entry.exam.id),
                            pinnedId === entry.exam.id
                          )
                        )
                        .join('')}
                    </div>
                  </section>
                `
                : `
                  <section class="card card-compact">
                    <p style="margin:0;color:var(--text-secondary);font-size:13.5px;">Todas as provas cadastradas já passaram. Adicione uma nova data quando quiser.</p>
                  </section>
                `
            }

            ${
              past.length > 0
                ? `
                  <section style="display:flex;flex-direction:column;gap:10px;margin-top:6px;">
                    <h2 class="section-label">Provas anteriores (${past.length})</h2>
                    <div class="exams-list">
                      ${past
                        .map((entry) =>
                          renderExamCard(
                            entry,
                            Boolean(featured && featured.exam.id === entry.exam.id),
                            pinnedId === entry.exam.id
                          )
                        )
                        .join('')}
                    </div>
                  </section>
                `
                : ''
            }
          `
      }
    `;

    const bindNew = (btn) => {
      if (btn) btn.addEventListener('click', () => StudyApp.ui.openExamModal(null));
    };
    bindNew(container.querySelector('#btn-new-exam'));
    bindNew(container.querySelector('#btn-empty-new-exam'));

    const unpinAuto = container.querySelector('#btn-unpin-auto');
    if (unpinAuto) {
      unpinAuto.addEventListener('click', async () => {
        await StudyApp.db.setSetting('pinnedExamId', null);
        StudyApp.ui.toast('Destaque voltou para a prova mais próxima automaticamente.', 'success');
        render(container);
      });
    }

    container.querySelectorAll('[data-toggle-pin]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const examId = btn.dataset.togglePin;
        const alreadyPinned = StudyApp.state.settings.pinnedExamId === examId;
        await StudyApp.db.setSetting('pinnedExamId', alreadyPinned ? null : examId);
        StudyApp.ui.toast(
          alreadyPinned
            ? 'Prova desafixada. A tela inicial mostrará a mais próxima.'
            : 'Prova fixada em destaque na tela inicial!',
          'success'
        );
        render(container);
      });
    });

    container.querySelectorAll('[data-edit-exam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const exam = StudyApp.state.exams.find((e) => e.id === btn.dataset.editExam);
        if (exam) StudyApp.ui.openExamModal(exam);
      });
    });

    container.querySelectorAll('[data-delete-exam]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const examId = btn.dataset.deleteExam;
        const exam = StudyApp.state.exams.find((e) => e.id === examId);
        if (!exam) return;
        const ok = await StudyApp.ui.confirmDialog({
          title: 'Remover prova?',
          message: `Deseja remover "${exam.name}" da sua lista de provas?`,
          confirmLabel: 'Remover',
          danger: true
        });
        if (!ok) return;
        await StudyApp.db.deleteExam(examId);
        StudyApp.ui.toast('Prova removida.', 'success');
        render(container);
      });
    });
  }

  StudyApp.views.exams = { render };
})(window.StudyApp);
