/** Lembretes pessoais para retomar um assunto na próxima sessão. */
(function (StudyApp) {
  'use strict';

  function render(container) {
    const esc = StudyApp.escapeHtml;
    const subjects = StudyApp.state.subjects;
    const reminders = StudyApp.state.reminders || [];
    const open = reminders.filter((item) => !item.done);
    const done = reminders.filter((item) => item.done);

    container.innerHTML = `
      <div class="view-header"><div><h1 class="view-title">Lembretes</h1><p class="view-subtitle">Anote o que você quer lembrar quando voltar a estudar.</p></div></div>
      <section class="card">
        <h2 class="card-title" style="margin-bottom:16px">Novo lembrete</h2>
        <form id="reminder-form" class="reminder-form">
          <div class="field"><label class="field-label" for="reminder-text">O que você quer lembrar?</label><textarea id="reminder-text" class="input reminder-textarea" maxlength="1200" required placeholder="Ex.: Retomar princípio multiplicativo e fazer exercícios de arranjo."></textarea></div>
          <div class="reminder-form-bottom">
            <div class="field"><label class="field-label" for="reminder-subject">Matéria (opcional)</label><select id="reminder-subject" class="select"><option value="">Sem matéria específica</option>${subjects.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></div>
            <div class="field"><label class="field-label" for="reminder-topic">Assunto (opcional)</label><select id="reminder-topic" class="select" disabled><option value="">Escolha uma matéria primeiro</option></select></div>
            <button type="submit" class="btn btn-primary">${StudyApp.ui.ICONS.plus} Salvar lembrete</button>
          </div>
        </form>
      </section>
      <section class="reminder-section"><h2 class="section-label">Para lembrar (${open.length})</h2>${open.length ? `<div class="reminder-list">${open.map((item) => renderCard(item)).join('')}</div>` : '<div class="card card-compact"><p class="empty-text">Nenhum lembrete pendente. Adicione um acima quando quiser deixar uma pista para sua próxima sessão.</p></div>'}</section>
      ${done.length ? `<section class="reminder-section"><h2 class="section-label">Concluídos (${done.length})</h2><div class="reminder-list">${done.map((item) => renderCard(item)).join('')}</div></section>` : ''}
    `;

    const subjectSelect = container.querySelector('#reminder-subject');
    const topicSelect = container.querySelector('#reminder-topic');
    function updateTopics() {
      const topics = StudyApp.state.topics.filter((item) => item.subjectId === subjectSelect.value);
      topicSelect.innerHTML = `<option value="">Sem assunto específico</option>${topics.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}`;
      topicSelect.disabled = !subjectSelect.value || topics.length === 0;
    }
    subjectSelect.addEventListener('change', updateTopics);

    container.querySelector('#reminder-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const subject = subjects.find((item) => item.id === subjectSelect.value);
      const topic = StudyApp.state.topics.find((item) => item.id === topicSelect.value);
      await StudyApp.db.saveReminder({
        id: StudyApp.uid('reminder'),
        text: container.querySelector('#reminder-text').value.trim(),
        subjectId: subject ? subject.id : null,
        subjectNameSnapshot: subject ? subject.name : '',
        topicId: topic ? topic.id : null,
        topicNameSnapshot: topic ? topic.name : '',
        done: false,
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
      StudyApp.ui.toast('Lembrete salvo.', 'success');
      render(container);
    });

    container.querySelectorAll('[data-reminder-done]').forEach((button) => button.addEventListener('click', async () => {
      const item = reminders.find((entry) => entry.id === button.dataset.reminderDone);
      if (!item) return;
      await StudyApp.db.saveReminder({ ...item, done: !item.done, updatedAt: Date.now() });
      render(container);
    }));
    container.querySelectorAll('[data-reminder-delete]').forEach((button) => button.addEventListener('click', async () => {
      await StudyApp.db.deleteReminder(button.dataset.reminderDelete);
      render(container);
    }));
  }

  function renderCard(item) {
    const esc = StudyApp.escapeHtml;
    const subject = StudyApp.state.subjects.find((entry) => entry.id === item.subjectId);
    const topic = StudyApp.state.topics.find((entry) => entry.id === item.topicId);
    const context = [subject ? subject.name : item.subjectNameSnapshot, topic ? topic.name : item.topicNameSnapshot].filter(Boolean).join(' · ');
    return `<article class="reminder-card ${item.done ? 'is-done' : ''}"><div class="reminder-copy"><p>${esc(item.text)}</p>${context ? `<span>${esc(context)}</span>` : ''}<small>Criado em ${new Date(item.createdAt).toLocaleDateString('pt-BR')}</small></div><div class="reminder-actions"><button type="button" class="btn btn-sm ${item.done ? 'btn-secondary' : 'btn-primary'}" data-reminder-done="${esc(item.id)}">${item.done ? 'Reabrir' : 'Concluir'}</button><button type="button" class="icon-btn danger" data-reminder-delete="${esc(item.id)}" aria-label="Excluir lembrete">${StudyApp.ui.ICONS.trash}</button></div></article>`;
  }

  StudyApp.views.reminders = { render };
})(window.StudyApp);
