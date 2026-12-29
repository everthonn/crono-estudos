/**
 * db.js
 * Camada de persistência usando IndexedDB (armazenamento local estruturado).
 * Compatível com navegadores modernos, Electron e Capacitor WebView (Android/iOS).
 *
 * Schema v4:
 *  - subjects: { id, name, color, createdAt, updatedAt }
 *  - topics:   { id, subjectId, name, createdAt, updatedAt }  (índice: by_subject)
 *  - sessions: {
 *      id, startTime, endTime, active, createdAt,
 *      pomodoro?: {
 *        enabled, studyMs, breakMs, phase ('study'|'break'),
 *        phaseStartTime, phaseEndTime, cycle,
 *        nextSubjectId, nextTopicId
 *      }
 *    } (índice: by_start)
 *  - segments: {
 *      id, sessionId, subjectId, topicId,
 *      subjectNameSnapshot, subjectColorSnapshot, topicNameSnapshot,
 *      startTime, endTime, rawDurationMs, durationMs,
 *      truncated, maxDurationSnapshotMs, pomodoroCycle?, note?, noteUpdatedAt?
 *    } (índices: by_session, by_subject, by_topic, by_start)
 *  - breaks:   {
 *      id, sessionId, startTime, endTime, rawDurationMs, durationMs,
 *      cycle, skipped?, createdAt
 *    } (índices: by_session, by_start) — NÃO entra em totais/gráficos de estudo!
 *  - exams:    { id, name, date ('YYYY-MM-DD'), createdAt, updatedAt } (índice: by_date)
 *  - reminders: { id, text, subjectId?, topicId?, done, createdAt, updatedAt } (índice: by_created)
 *  - settings: { key, value } (maxSegmentMs, pomodoro, pinnedExamId)
 */
(function (StudyApp) {
  'use strict';

  const DB_NAME = 'crono_estudos_db';
  const DB_VERSION = 4;

  let dbInstance = null;

  /** Abre (ou cria/migra) o banco IndexedDB. */
  function openDB() {
    if (dbInstance) return Promise.resolve(dbInstance);

    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB não está disponível neste ambiente.'));
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = function (event) {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('subjects')) {
          db.createObjectStore('subjects', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('topics')) {
          const topicStore = db.createObjectStore('topics', { keyPath: 'id' });
          topicStore.createIndex('by_subject', 'subjectId', { unique: false });
        }

        if (!db.objectStoreNames.contains('sessions')) {
          const sessionStore = db.createObjectStore('sessions', { keyPath: 'id' });
          sessionStore.createIndex('by_start', 'startTime', { unique: false });
        }

        if (!db.objectStoreNames.contains('segments')) {
          const segmentStore = db.createObjectStore('segments', { keyPath: 'id' });
          segmentStore.createIndex('by_session', 'sessionId', { unique: false });
          segmentStore.createIndex('by_subject', 'subjectId', { unique: false });
          segmentStore.createIndex('by_topic', 'topicId', { unique: false });
          segmentStore.createIndex('by_start', 'startTime', { unique: false });
        }

        if (!db.objectStoreNames.contains('breaks')) {
          const breakStore = db.createObjectStore('breaks', { keyPath: 'id' });
          breakStore.createIndex('by_session', 'sessionId', { unique: false });
          breakStore.createIndex('by_start', 'startTime', { unique: false });
        }

        if (!db.objectStoreNames.contains('exams')) {
          const examStore = db.createObjectStore('exams', { keyPath: 'id' });
          examStore.createIndex('by_date', 'date', { unique: false });
        }

        if (!db.objectStoreNames.contains('reminders')) {
          const reminderStore = db.createObjectStore('reminders', { keyPath: 'id' });
          reminderStore.createIndex('by_created', 'createdAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };

      request.onsuccess = function (event) {
        dbInstance = event.target.result;
        dbInstance.onversionchange = function () {
          dbInstance.close();
          dbInstance = null;
        };
        resolve(dbInstance);
      };

      request.onerror = function () {
        reject(request.error || new Error('Erro ao abrir IndexedDB.'));
      };
    });
  }

  /** Helper para executar transações IndexedDB com Promises. */
  function withStore(storeName, mode, executor) {
    return openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          let result;
          try {
            const req = executor(store, tx);
            if (req && typeof req === 'object' && 'onsuccess' in req) {
              req.onsuccess = () => {
                result = req.result;
              };
            } else {
              result = req;
            }
          } catch (err) {
            reject(err);
            return;
          }
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => reject(tx.error || new Error('Falha na transação IndexedDB.'));
          tx.onabort = () => reject(tx.error || new Error('Transação IndexedDB abortada.'));
        })
    );
  }

  function getAll(storeName) {
    return withStore(storeName, 'readonly', (store) => store.getAll());
  }

  function getByKey(storeName, key) {
    return withStore(storeName, 'readonly', (store) => store.get(key));
  }

  function put(storeName, value) {
    return withStore(storeName, 'readwrite', (store) => store.put(value));
  }

  function remove(storeName, key) {
    return withStore(storeName, 'readwrite', (store) => store.delete(key));
  }

  /** Executa operações em múltiplas stores dentro de uma única transação atômica. */
  function withStores(storeNames, mode, executor) {
    return openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(storeNames, mode);
          let result;
          try {
            result = executor(tx);
          } catch (err) {
            reject(err);
            return;
          }
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => reject(tx.error || new Error('Falha na transação IndexedDB.'));
          tx.onabort = () => reject(tx.error || new Error('Transação IndexedDB abortada.'));
        })
    );
  }

  /** Carrega todos os dados para o estado em memória. */
  async function loadAllIntoState() {
    const [subjects, topics, sessions, segments, breaks, exams, reminders, settingsRows] = await Promise.all([
      getAll('subjects'),
      getAll('topics'),
      getAll('sessions'),
      getAll('segments'),
      getAll('breaks'),
      getAll('exams'),
      getAll('reminders'),
      getAll('settings')
    ]);

    StudyApp.state.subjects = StudyApp.sortByName(subjects);
    StudyApp.state.topics = StudyApp.sortByName(topics);
    StudyApp.state.sessions = sessions.sort((a, b) => b.startTime - a.startTime);
    StudyApp.state.segments = segments.sort((a, b) => a.startTime - b.startTime);
    StudyApp.state.breaks = breaks.sort((a, b) => a.startTime - b.startTime);
    StudyApp.state.exams = [...exams].sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || ''))
    );
    StudyApp.state.reminders = [...reminders].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const settingsMap = new Map(settingsRows.map((row) => [row.key, row.value]));
    const savedMax = Number(settingsMap.get('maxSegmentMs'));
    StudyApp.state.settings.maxSegmentMs =
      savedMax > 0 ? savedMax : StudyApp.DEFAULT_MAX_SEGMENT_MS;

    const savedPinned = settingsMap.get('pinnedExamId');
    StudyApp.state.settings.pinnedExamId =
      typeof savedPinned === 'string' && exams.some((e) => e.id === savedPinned)
        ? savedPinned
        : null;
    const savedHotkey = settingsMap.get('timerHotkey');
    StudyApp.state.settings.timerHotkey = typeof savedHotkey === 'string' ? savedHotkey : 'Control+Alt+P';

    const savedPomodoro = settingsMap.get('pomodoro');
    if (savedPomodoro && typeof savedPomodoro === 'object') {
      StudyApp.state.settings.pomodoro = {
        enabled: Boolean(savedPomodoro.enabled),
        studyMinutes: clampMinutes(savedPomodoro.studyMinutes, StudyApp.DEFAULT_POMODORO.studyMinutes),
        breakMinutes: clampMinutes(savedPomodoro.breakMinutes, StudyApp.DEFAULT_POMODORO.breakMinutes),
        soundEnabled:
          typeof savedPomodoro.soundEnabled === 'boolean'
            ? savedPomodoro.soundEnabled
            : StudyApp.DEFAULT_POMODORO.soundEnabled
      };
    } else {
      StudyApp.state.settings.pomodoro = { ...StudyApp.DEFAULT_POMODORO };
    }

    // Restaura sessão/segmento/descanso ativo caso o app tenha sido fechado com o cronômetro rodando
    const activeSession = sessions.find((s) => s.active === true) || null;
    let activeSegment = null;
    let activeBreak = null;
    if (activeSession) {
      activeSegment =
        segments.find((seg) => seg.sessionId === activeSession.id && seg.endTime == null) ||
        null;
      activeBreak =
        breaks.find((brk) => brk.sessionId === activeSession.id && brk.endTime == null) ||
        null;

      // Recuperação segura: se a sessão estava marcada como ativa mas não há nem segmento nem descanso aberto
      if (!activeSegment && !activeBreak) {
        const closedOfSession = segments.filter((seg) => seg.sessionId === activeSession.id);
        const closedBreaks = breaks.filter((brk) => brk.sessionId === activeSession.id);
        const lastSegEnd = closedOfSession.reduce(
          (max, seg) => Math.max(max, seg.endTime || seg.startTime),
          activeSession.startTime
        );
        const lastEnd = closedBreaks.reduce(
          (max, brk) => Math.max(max, brk.endTime || brk.startTime),
          lastSegEnd
        );
        activeSession.active = false;
        activeSession.endTime = lastEnd;
        await put('sessions', activeSession);
        StudyApp.state.activeSession = null;
        StudyApp.state.activeSegment = null;
        StudyApp.state.activeBreak = null;
        return;
      }
    }

    StudyApp.state.activeSession = activeSession;
    StudyApp.state.activeSegment = activeSegment;
    StudyApp.state.activeBreak = activeBreak;
  }

  /** Instala o catálogo-base uma única vez por item, preservando cadastros personalizados. */
  async function seedDefaultCurriculum() {
    const catalog = StudyApp.DEFAULT_CURRICULUM || [];
    if (await getByKey('settings', 'defaultCurriculumSeededV1')) return;
    const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
    const slug = (value) => normalize(value).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    for (const [index, entry] of catalog.entries()) {
      let subject = StudyApp.state.subjects.find((item) => normalize(item.name) === normalize(entry.name));
      if (!subject) {
        const now = Date.now();
        subject = {
          id: `base_${slug(entry.name)}`,
          name: entry.name,
          color: StudyApp.SUBJECT_COLORS[index % StudyApp.SUBJECT_COLORS.length],
          createdAt: now,
          updatedAt: now
        };
        await saveSubject(subject);
      }
      for (const [topicIndex, topicName] of entry.topics.entries()) {
        const exists = StudyApp.state.topics.some((topic) =>
          topic.subjectId === subject.id && normalize(topic.name) === normalize(topicName)
        );
        if (exists) continue;
        const now = Date.now();
        await saveTopic({
          id: `${subject.id}_base_${String(topicIndex + 1).padStart(2, '0')}_${slug(topicName)}`,
          subjectId: subject.id,
          name: topicName,
          createdAt: now,
          updatedAt: now
        });
      }
    }
    await setSetting('defaultCurriculumSeededV1', true);
  }

  function clampMinutes(val, fallback) {
    const n = Math.floor(Number(val));
    if (!Number.isFinite(n) || n < 1) return fallback;
    return Math.min(n, 240);
  }

  // ---------- Operações de Matérias ----------
  async function saveSubject(subject) {
    await put('subjects', subject);
    const idx = StudyApp.state.subjects.findIndex((s) => s.id === subject.id);
    if (idx >= 0) StudyApp.state.subjects[idx] = subject;
    else StudyApp.state.subjects.push(subject);
    StudyApp.state.subjects = StudyApp.sortByName(StudyApp.state.subjects);
    return subject;
  }

  /**
   * Remove uma matéria e seus assuntos cadastrados.
   * Os segmentos históricos permanecem salvos graças aos snapshots de nome/cor.
   */
  async function deleteSubject(subjectId) {
    const relatedTopics = StudyApp.state.topics.filter((t) => t.subjectId === subjectId);
    await withStores(['subjects', 'topics'], 'readwrite', (tx) => {
      tx.objectStore('subjects').delete(subjectId);
      const topicStore = tx.objectStore('topics');
      relatedTopics.forEach((t) => topicStore.delete(t.id));
    });
    StudyApp.state.subjects = StudyApp.state.subjects.filter((s) => s.id !== subjectId);
    StudyApp.state.topics = StudyApp.state.topics.filter((t) => t.subjectId !== subjectId);
  }

  // ---------- Operações de Assuntos ----------
  async function saveTopic(topic) {
    await put('topics', topic);
    const idx = StudyApp.state.topics.findIndex((t) => t.id === topic.id);
    if (idx >= 0) StudyApp.state.topics[idx] = topic;
    else StudyApp.state.topics.push(topic);
    StudyApp.state.topics = StudyApp.sortByName(StudyApp.state.topics);
    return topic;
  }

  async function deleteTopic(topicId) {
    await remove('topics', topicId);
    StudyApp.state.topics = StudyApp.state.topics.filter((t) => t.id !== topicId);
  }

  // ---------- Operações de Segmentos ----------
  async function deleteSegment(segmentId) {
    const seg = StudyApp.state.segments.find((s) => s.id === segmentId);
    if (!seg) return;
    if (StudyApp.state.activeSegment && StudyApp.state.activeSegment.id === segmentId) {
      throw new Error('Finalize a sessão ou troque de assunto antes de excluir o segmento ativo.');
    }

    const siblingSegments = StudyApp.state.segments.filter(
      (s) => s.sessionId === seg.sessionId && s.id !== segmentId
    );
    const siblingBreaks = StudyApp.state.breaks.filter((b) => b.sessionId === seg.sessionId);
    const parentSession = StudyApp.state.sessions.find((s) => s.id === seg.sessionId);
    const shouldRemoveSession =
      parentSession && !parentSession.active && siblingSegments.length === 0 && siblingBreaks.length === 0;

    await withStores(['segments', 'sessions'], 'readwrite', (tx) => {
      tx.objectStore('segments').delete(segmentId);
      if (shouldRemoveSession) {
        tx.objectStore('sessions').delete(parentSession.id);
      }
    });

    StudyApp.state.segments = StudyApp.state.segments.filter((s) => s.id !== segmentId);
    if (shouldRemoveSession) {
      StudyApp.state.sessions = StudyApp.state.sessions.filter((s) => s.id !== parentSession.id);
    }
  }

  // ---------- Operações de Provas / Vestibulares ----------
  async function saveExam(exam) {
    await put('exams', exam);
    const idx = StudyApp.state.exams.findIndex((e) => e.id === exam.id);
    if (idx >= 0) StudyApp.state.exams[idx] = exam;
    else StudyApp.state.exams.push(exam);
    StudyApp.state.exams.sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || ''))
    );
    return exam;
  }

  async function deleteExam(examId) {
    const wasPinned = StudyApp.state.settings.pinnedExamId === examId;
    await withStores(wasPinned ? ['exams', 'settings'] : ['exams'], 'readwrite', (tx) => {
      tx.objectStore('exams').delete(examId);
      if (wasPinned) {
        tx.objectStore('settings').put({ key: 'pinnedExamId', value: null });
      }
    });
    StudyApp.state.exams = StudyApp.state.exams.filter((e) => e.id !== examId);
    if (wasPinned) {
      StudyApp.state.settings.pinnedExamId = null;
    }
  }

  async function saveReminder(reminder) {
    await put('reminders', reminder);
    const idx = StudyApp.state.reminders.findIndex((item) => item.id === reminder.id);
    if (idx >= 0) StudyApp.state.reminders[idx] = reminder;
    else StudyApp.state.reminders.push(reminder);
    StudyApp.state.reminders.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return reminder;
  }

  async function deleteReminder(reminderId) {
    await remove('reminders', reminderId);
    StudyApp.state.reminders = StudyApp.state.reminders.filter((item) => item.id !== reminderId);
  }

  async function saveSegmentNote(segmentId, note) {
    const segment = StudyApp.state.segments.find((item) => item.id === segmentId);
    if (!segment) return null;
    const updated = { ...segment, note: String(note || '').trim(), noteUpdatedAt: Date.now() };
    await put('segments', updated);
    const idx = StudyApp.state.segments.findIndex((item) => item.id === segmentId);
    if (idx >= 0) StudyApp.state.segments[idx] = updated;
    if (StudyApp.state.activeSegment && StudyApp.state.activeSegment.id === segmentId) StudyApp.state.activeSegment = updated;
    return updated;
  }

  // ---------- Configurações ----------
  async function setSetting(key, value) {
    await put('settings', { key, value });
    if (key === 'maxSegmentMs') {
      StudyApp.state.settings.maxSegmentMs = value;
    } else if (key === 'pomodoro' && value && typeof value === 'object') {
      StudyApp.state.settings.pomodoro = {
        ...StudyApp.state.settings.pomodoro,
        ...value
      };
    } else if (key === 'pinnedExamId') {
      StudyApp.state.settings.pinnedExamId = value || null;
    } else if (key === 'timerHotkey') {
      StudyApp.state.settings.timerHotkey = value || 'Control+Alt+P';
    }
  }

  // ---------- Backup JSON (Exportar / Importar / Limpar) ----------
  async function exportBackup() {
    const [subjects, topics, sessions, segments, breaks, exams, reminders, settings] = await Promise.all([
      getAll('subjects'),
      getAll('topics'),
      getAll('sessions'),
      getAll('segments'),
      getAll('breaks'),
      getAll('exams'),
      getAll('reminders'),
      getAll('settings')
    ]);
    return {
      app: 'CronoEstudos',
      schemaVersion: DB_VERSION,
      exportedAt: new Date().toISOString(),
      data: { subjects, topics, sessions, segments, breaks, exams, reminders, settings }
    };
  }

  async function importBackup(payload) {
    if (!payload || typeof payload !== 'object' || !payload.data) {
      throw new Error('Arquivo de backup inválido.');
    }
    const { subjects, topics, sessions, segments, breaks, exams, reminders, settings } = payload.data;
    if (
      !Array.isArray(subjects) ||
      !Array.isArray(topics) ||
      !Array.isArray(sessions) ||
      !Array.isArray(segments)
    ) {
      throw new Error('Estrutura de dados do backup incompleta.');
    }

    const stores = ['subjects', 'topics', 'sessions', 'segments', 'breaks', 'exams', 'reminders', 'settings'];
    await withStores(stores, 'readwrite', (tx) => {
      stores.forEach((name) => {
        tx.objectStore(name).clear();
      });
      subjects.forEach((item) => item && item.id && tx.objectStore('subjects').put(item));
      topics.forEach((item) => item && item.id && tx.objectStore('topics').put(item));
      sessions.forEach((item) => item && item.id && tx.objectStore('sessions').put(item));
      segments.forEach((item) => item && item.id && tx.objectStore('segments').put(item));
      if (Array.isArray(breaks)) {
        breaks.forEach((item) => item && item.id && tx.objectStore('breaks').put(item));
      }
      if (Array.isArray(exams)) {
        exams.forEach((item) => item && item.id && tx.objectStore('exams').put(item));
      }
      if (Array.isArray(reminders)) {
        reminders.forEach((item) => item && item.id && tx.objectStore('reminders').put(item));
      }
      if (Array.isArray(settings)) {
        settings.forEach((item) => item && item.key && tx.objectStore('settings').put(item));
      }
    });

    await loadAllIntoState();
  }

  async function clearAllData() {
    const stores = ['subjects', 'topics', 'sessions', 'segments', 'breaks', 'exams', 'reminders', 'settings'];
    await withStores(stores, 'readwrite', (tx) => {
      stores.forEach((name) => {
        tx.objectStore(name).clear();
      });
    });
    StudyApp.state.subjects = [];
    StudyApp.state.topics = [];
    StudyApp.state.sessions = [];
    StudyApp.state.segments = [];
    StudyApp.state.breaks = [];
    StudyApp.state.exams = [];
    StudyApp.state.reminders = [];
    StudyApp.state.settings.maxSegmentMs = StudyApp.DEFAULT_MAX_SEGMENT_MS;
    StudyApp.state.settings.pomodoro = { ...StudyApp.DEFAULT_POMODORO };
    StudyApp.state.settings.pinnedExamId = null;
    StudyApp.state.activeSession = null;
    StudyApp.state.activeSegment = null;
    StudyApp.state.activeBreak = null;
  }

  StudyApp.db = {
    DB_NAME,
    DB_VERSION,
    openDB,
    getAll,
    getByKey,
    put,
    remove,
    withStores,
    loadAllIntoState,
    seedDefaultCurriculum,
    saveSubject,
    deleteSubject,
    saveTopic,
    deleteTopic,
    deleteSegment,
    saveExam,
    deleteExam,
    saveReminder,
    deleteReminder,
    saveSegmentNote,
    setSetting,
    exportBackup,
    importBackup,
    clearAllData
  };
})(window.StudyApp);
