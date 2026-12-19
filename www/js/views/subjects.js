/**
 * views/subjects.js
 * Tela "Matérias": gerenciamento completo (criar, editar, remover) de
 * matérias e de seus respectivos assuntos. O catálogo inicial é editável.
 */
(function (StudyApp) {
  'use strict';

  function computeTotals() {
    const bySubject = new Map();
    const byTopic = new Map();
    const segCountBySubject = new Map();
    const segCountByTopic = new Map();

    StudyApp.state.segments.forEach((seg) => {
      if (seg.endTime == null) return;
      const dur = seg.durationMs || 0;
      bySubject.set(seg.subjectId, (bySubject.get(seg.subjectId) || 0) + dur);
      byTopic.set(seg.topicId, (byTopic.get(seg.topicId) || 0) + dur);
      segCountBySubject.set(seg.subjectId, (segCountBySubject.get(seg.subjectId) || 0) + 1);
      segCountByTopic.set(seg.topicId, (segCountByTopic.get(seg.topicId) || 0) + 1);
    });

    return { bySubject, byTopic, segCountBySubject, segCountByTopic };
  }

  function render(container) {
    const esc = StudyApp.escapeHtml;
    const ICONS = StudyApp.ui.ICONS;
    const subjects = StudyApp.state.subjects;
    const totals = computeTotals();

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Matérias & Assuntos</h1>
          <p class="view-subtitle">Comece pelo catálogo-base de vestibulares e personalize suas matérias e assuntos quando quiser.</p>
        </div>
        <button type="button" class="btn btn-primary" id="btn-new-subject">
          ${ICONS.plus} Nova matéria
        </button>
      </div>

      ${
        subjects.length === 0
          ? `
            <section class="card">
              <div class="empty-state">
                <div class="empty-icon">${ICONS.book}</div>
                <h2 class="empty-title">Preparando seu catálogo de estudos</h2>
                <p class="empty-text">As matérias e os principais assuntos serão cadastrados automaticamente. Você também pode adicionar outros quando precisar.</p>
                <button type="button" class="btn btn-primary" id="btn-empty-new-subject">${ICONS.plus} Criar primeira matéria</button>
              </div>
            </section>
          `
          : `
            <div class="subjects-grid">
              ${subjects
                .map((sub) => {
                  const subTopics = StudyApp.state.topics.filter((t) => t.subjectId === sub.id);
                  const subTotalMs = totals.bySubject.get(sub.id) || 0;
                  return `
                    <article class="subject-card">
                      <div class="subject-card-head">
                        <div class="subject-card-identity">
                          <span class="color-dot" style="width:13px;height:13px;background:${esc(
                            sub.color
                          )}"></span>
                          <div style="min-width:0;">
                            <h2 class="subject-card-name">${esc(sub.name)}</h2>
                            <div class="subject-card-meta">
                              ${subTopics.length} assunto${subTopics.length === 1 ? '' : 's'} · ${StudyApp.time.formatDuration(
                                subTotalMs
                              )}
                            </div>
                          </div>
                        </div>
                        <div class="subject-card-actions">
                          <button type="button" class="icon-btn" data-edit-subject="${esc(
                            sub.id
                          )}" title="Editar matéria" aria-label="Editar ${esc(sub.name)}">${
                            ICONS.edit
                          }</button>
                          <button type="button" class="icon-btn danger" data-delete-subject="${esc(
                            sub.id
                          )}" title="Remover matéria" aria-label="Remover ${esc(sub.name)}">${
                            ICONS.trash
                          }</button>
                        </div>
                      </div>

                      <div class="topics-list">
                        ${
                          subTopics.length === 0
                            ? `<p style="margin:6px 2px;font-size:13px;color:var(--text-muted);">Nenhum assunto cadastrado ainda.</p>`
                            : subTopics
                                .map((t) => {
                                  const tMs = totals.byTopic.get(t.id) || 0;
                                  return `
                                    <div class="topic-row">
                                      <span class="topic-name">${esc(t.name)}</span>
                                      <div class="topic-right">
                                        <span class="topic-time">${StudyApp.time.formatDuration(
                                          tMs
                                        )}</span>
                                        <button type="button" class="icon-btn" data-edit-topic="${esc(
                                          t.id
                                        )}" title="Editar assunto" aria-label="Editar ${esc(
                                          t.name
                                        )}">${ICONS.edit}</button>
                                        <button type="button" class="icon-btn danger" data-delete-topic="${esc(
                                          t.id
                                        )}" title="Remover assunto" aria-label="Remover ${esc(
                                          t.name
                                        )}">${ICONS.trash}</button>
                                      </div>
                                    </div>
                                  `;
                                })
                                .join('')
                        }
                      </div>

                      <div class="subject-card-foot">
                        <button type="button" class="btn btn-secondary btn-sm btn-block" data-add-topic="${esc(
                          sub.id
                        )}">
                          ${ICONS.plus} Adicionar assunto
                        </button>
                      </div>
                    </article>
                  `;
                })
                .join('')}
            </div>
          `
      }
    `;

    const bindNew = (btn) => {
      if (btn) btn.addEventListener('click', () => StudyApp.ui.openSubjectModal(null));
    };
    bindNew(container.querySelector('#btn-new-subject'));
    bindNew(container.querySelector('#btn-empty-new-subject'));

    container.querySelectorAll('[data-edit-subject]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = StudyApp.state.subjects.find((s) => s.id === btn.dataset.editSubject);
        if (sub) StudyApp.ui.openSubjectModal(sub);
      });
    });

    container.querySelectorAll('[data-delete-subject]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const subId = btn.dataset.deleteSubject;
        const sub = StudyApp.state.subjects.find((s) => s.id === subId);
        if (!sub) return;
        if (StudyApp.state.activeSegment && StudyApp.state.activeSegment.subjectId === subId) {
          StudyApp.ui.toast(
            'Não é possível remover a matéria que está sendo estudada agora.',
            'warning'
          );
          return;
        }
        const segCount = totals.segCountBySubject.get(subId) || 0;
        const msg =
          segCount > 0
            ? `A matéria "${sub.name}" e seus assuntos serão removidos da lista de cadastro. Os ${segCount} registros históricos já salvos serão preservados no calendário e nas estatísticas.`
            : `Deseja remover a matéria "${sub.name}" e todos os seus assuntos?`;
        const ok = await StudyApp.ui.confirmDialog({
          title: 'Remover matéria?',
          message: msg,
          confirmLabel: 'Remover',
          danger: true
        });
        if (!ok) return;
        await StudyApp.db.deleteSubject(subId);
        StudyApp.ui.toast('Matéria removida.', 'success');
        render(container);
      });
    });

    container.querySelectorAll('[data-add-topic]').forEach((btn) => {
      btn.addEventListener('click', () => StudyApp.ui.openTopicModal(btn.dataset.addTopic, null));
    });

    container.querySelectorAll('[data-edit-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = StudyApp.state.topics.find((t) => t.id === btn.dataset.editTopic);
        if (topic) StudyApp.ui.openTopicModal(topic.subjectId, topic);
      });
    });

    container.querySelectorAll('[data-delete-topic]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const topicId = btn.dataset.deleteTopic;
        const topic = StudyApp.state.topics.find((t) => t.id === topicId);
        if (!topic) return;
        if (StudyApp.state.activeSegment && StudyApp.state.activeSegment.topicId === topicId) {
          StudyApp.ui.toast(
            'Não é possível remover o assunto que está sendo estudado agora.',
            'warning'
          );
          return;
        }
        const segCount = totals.segCountByTopic.get(topicId) || 0;
        const msg =
          segCount > 0
            ? `O assunto "${topic.name}" será removido da lista. Os ${segCount} registros históricos já salvos continuarão preservados.`
            : `Deseja remover o assunto "${topic.name}"?`;
        const ok = await StudyApp.ui.confirmDialog({
          title: 'Remover assunto?',
          message: msg,
          confirmLabel: 'Remover',
          danger: true
        });
        if (!ok) return;
        await StudyApp.db.deleteTopic(topicId);
        StudyApp.ui.toast('Assunto removido.', 'success');
        render(container);
      });
    });
  }

  StudyApp.views.subjects = { render };
})(window.StudyApp);
