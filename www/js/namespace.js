/**
 * namespace.js
 * Namespace global compartilhado e utilitários genéricos do CronoEstudos.
 * Usar um namespace global evita dependências de bundler e garante compatibilidade
 * direta tanto em file:// (Electron loadFile) quanto em capacitor:// e http://.
 */
(function (global) {
  'use strict';

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  /** Paleta sugerida para matérias (alto contraste no tema escuro). */
  StudyApp.SUBJECT_COLORS = [
    '#6366f1', // Indigo
    '#3b82f6', // Azul
    '#06b6d4', // Ciano
    '#10b981', // Esmeralda
    '#84cc16', // Lima
    '#f59e0b', // Âmbar
    '#f97316', // Laranja
    '#f43f5e', // Rosa
    '#ec4899', // Magenta
    '#a855f7', // Roxo
    '#14b8a6', // Verde-água
    '#94a3b8'  // Ardósia
  ];

  /** Valor padrão da duração máxima de segmento: 15 horas em milissegundos. */
  StudyApp.DEFAULT_MAX_SEGMENT_MS = 15 * 60 * 60 * 1000;

  /** Padrões do modo Pomodoro (em minutos). */
  StudyApp.DEFAULT_POMODORO = {
    enabled: false,
    studyMinutes: 50,
    breakMinutes: 5,
    soundEnabled: true
  };

  /** Estado em memória (sincronizado com IndexedDB). */
  StudyApp.state = {
    currentView: 'study',
    subjects: [],
    topics: [],
    sessions: [],
    segments: [],
    breaks: [],
    exams: [],
    reminders: [],
    settings: {
      maxSegmentMs: StudyApp.DEFAULT_MAX_SEGMENT_MS,
      pomodoro: { ...StudyApp.DEFAULT_POMODORO },
      pinnedExamId: null,
      timerHotkey: 'Control+Alt+P'
    },
    activeSession: null,
    activeSegment: null,
    activeBreak: null
  };

  /** Registro de views (preenchido por js/views/*.js). */
  StudyApp.views = {};

  /** Gera um ID único seguro em qualquer ambiente (com fallback caso crypto.randomUUID não exista). */
  StudyApp.uid = function uid(prefix) {
    const p = prefix ? `${prefix}_` : '';
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return p + global.crypto.randomUUID();
    }
    return (
      p +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 10)
    );
  };

  /** Escapa caracteres especiais para evitar XSS ao inserir texto do usuário em HTML. */
  StudyApp.escapeHtml = function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  /** Resolve a matéria atual (ou fallback para o snapshot salvo no segmento). */
  StudyApp.resolveSubject = function resolveSubject(segment) {
    const found = StudyApp.state.subjects.find((s) => s.id === segment.subjectId);
    if (found) {
      return { id: found.id, name: found.name, color: found.color, deleted: false };
    }
    return {
      id: segment.subjectId || `deleted_${segment.subjectNameSnapshot || 'materia'}`,
      name: segment.subjectNameSnapshot || 'Matéria removida',
      color: segment.subjectColorSnapshot || '#64748b',
      deleted: true
    };
  };

  /** Resolve o assunto atual (ou fallback para o snapshot salvo no segmento). */
  StudyApp.resolveTopic = function resolveTopic(segment) {
    const found = StudyApp.state.topics.find((t) => t.id === segment.topicId);
    if (found) {
      return { id: found.id, name: found.name, deleted: false };
    }
    return {
      id: segment.topicId || `deleted_${segment.topicNameSnapshot || 'assunto'}`,
      name: segment.topicNameSnapshot || 'Assunto removido',
      deleted: true
    };
  };

  /** Ordena itens alfabeticamente respeitando acentuação em português. */
  StudyApp.sortByName = function sortByName(list) {
    return [...list].sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', {
        sensitivity: 'base'
      })
    );
  };

  /** Escolhe a próxima cor menos usada ao criar nova matéria. */
  StudyApp.pickNextColor = function pickNextColor() {
    const counts = new Map();
    StudyApp.SUBJECT_COLORS.forEach((c) => counts.set(c, 0));
    StudyApp.state.subjects.forEach((s) => {
      if (counts.has(s.color)) counts.set(s.color, counts.get(s.color) + 1);
    });
    let best = StudyApp.SUBJECT_COLORS[0];
    let min = Infinity;
    for (const [color, count] of counts.entries()) {
      if (count < min) {
        min = count;
        best = color;
      }
    }
    return best;
  };

  /**
   * Retorna a prova em destaque para a tela inicial:
   *  - Se houver uma prova fixada manualmente pelo usuário, retorna ela (`pinned: true`).
   *  - Caso contrário, retorna a próxima prova futura mais próxima (`diffDays >= 0`).
   */
  StudyApp.getFeaturedExam = function getFeaturedExam() {
    const exams = StudyApp.state.exams;
    if (!exams || exams.length === 0) return null;

    const pinnedId = StudyApp.state.settings.pinnedExamId;
    if (pinnedId) {
      const pinned = exams.find((ex) => ex.id === pinnedId);
      if (pinned) {
        return {
          exam: pinned,
          daysLeft: StudyApp.time.daysUntilDateKey(pinned.date),
          pinned: true
        };
      }
    }

    const upcoming = exams
      .map((ex) => ({
        exam: ex,
        daysLeft: StudyApp.time.daysUntilDateKey(ex.date),
        pinned: false
      }))
      .filter((entry) => entry.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft || a.exam.name.localeCompare(b.exam.name, 'pt-BR'));

    return upcoming[0] || null;
  };
})(window);
