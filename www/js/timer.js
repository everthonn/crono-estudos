/**
 * timer.js
 * Controla o ciclo de vida da sessão de estudo, segmentos e modo Pomodoro opcional.
 *
 * Princípios:
 *  - Uma "sessão" pode conter vários "segmentos" (e, no Pomodoro, vários "descansos").
 *  - Períodos de descanso ficam na store `breaks`, separados de `segments`:
 *    apenas o tempo de ESTUDO entra nos totais, calendário e gráficos.
 *  - Ao trocar de matéria/assunto durante o estudo, o segmento atual é fechado com o
 *    exato timestamp `switchTime` e o novo segmento começa nesse mesmo `switchTime`,
 *    mantendo o cronômetro geral da sessão (e o ciclo Pomodoro) contínuo.
 *  - A duração real é sempre `endTime - startTime`, nunca incrementos de setInterval.
 *  - Ao fechar um segmento, aplica-se o limite máximo configurado (truncamento).
 */
(function (StudyApp) {
  'use strict';

  const MAX_CATCHUP_TRANSITIONS = 24;
  let advancingPromise = null;

  function buildOpenSegment(sessionId, subject, topic, startTime, pomodoroCycle) {
    const seg = {
      id: StudyApp.uid('seg'),
      sessionId,
      subjectId: subject.id,
      topicId: topic.id,
      subjectNameSnapshot: subject.name,
      subjectColorSnapshot: subject.color,
      topicNameSnapshot: topic.name,
      startTime,
      endTime: null,
      rawDurationMs: 0,
      durationMs: 0,
      truncated: false,
      maxDurationSnapshotMs: StudyApp.state.settings.maxSegmentMs
    };
    if (typeof pomodoroCycle === 'number') {
      seg.pomodoroCycle = pomodoroCycle;
    }
    return seg;
  }

  function buildOpenBreak(sessionId, startTime, cycle) {
    return {
      id: StudyApp.uid('brk'),
      sessionId,
      startTime,
      endTime: null,
      rawDurationMs: 0,
      durationMs: 0,
      cycle: typeof cycle === 'number' ? cycle : 1,
      skipped: false,
      createdAt: startTime
    };
  }

  function resolvePair(subjectId, topicId) {
    const subject = StudyApp.state.subjects.find((s) => s.id === subjectId);
    const topic = StudyApp.state.topics.find(
      (t) => t.id === topicId && t.subjectId === subjectId
    );
    if (subject && topic) return { subject, topic };
    return null;
  }

  /** Garante um par matéria/assunto válido ao retomar um ciclo Pomodoro mesmo se excluído durante o descanso. */
  function resolveNextPairWithFallback(pomodoro) {
    const direct = resolvePair(pomodoro.nextSubjectId, pomodoro.nextTopicId);
    if (direct) return direct;

    // Fallback para snapshot salvo no estado Pomodoro
    if (pomodoro.nextSubjectSnapshot && pomodoro.nextTopicSnapshot) {
      return {
        subject: pomodoro.nextSubjectSnapshot,
        topic: pomodoro.nextTopicSnapshot
      };
    }
    return null;
  }

  /**
   * Inicia uma nova sessão com o primeiro segmento.
   * @param {string} subjectId
   * @param {string} topicId
   * @param {object} [pomodoroConfig] { enabled, studyMinutes, breakMinutes }
   */
  async function startSession(subjectId, topicId, pomodoroConfig) {
    if (StudyApp.state.activeSession) {
      throw new Error('Já existe uma sessão de estudo em andamento.');
    }
    const pair = resolvePair(subjectId, topicId);
    if (!pair) {
      throw new Error('Selecione uma matéria e um assunto válidos.');
    }
    const { subject, topic } = pair;

    const now = Date.now();
    const usePomodoro = Boolean(pomodoroConfig && pomodoroConfig.enabled);
    let pomodoro = null;

    if (usePomodoro) {
      const studyMin = Math.max(1, Math.min(240, Math.floor(Number(pomodoroConfig.studyMinutes) || 50)));
      const breakMin = Math.max(1, Math.min(120, Math.floor(Number(pomodoroConfig.breakMinutes) || 5)));
      const studyMs = studyMin * StudyApp.time.MS_MIN;
      const breakMs = breakMin * StudyApp.time.MS_MIN;
      pomodoro = {
        enabled: true,
        studyMinutes: studyMin,
        breakMinutes: breakMin,
        studyMs,
        breakMs,
        phase: 'study',
        phaseStartTime: now,
        phaseEndTime: now + studyMs,
        cycle: 1,
        nextSubjectId: subject.id,
        nextTopicId: topic.id,
        nextSubjectSnapshot: { id: subject.id, name: subject.name, color: subject.color },
        nextTopicSnapshot: { id: topic.id, name: topic.name }
      };
    }

    const session = {
      id: StudyApp.uid('ses'),
      startTime: now,
      endTime: null,
      active: true,
      createdAt: now,
      pomodoro
    };
    const segment = buildOpenSegment(
      session.id,
      subject,
      topic,
      now,
      pomodoro ? pomodoro.cycle : undefined
    );

    await StudyApp.db.withStores(['sessions', 'segments'], 'readwrite', (tx) => {
      tx.objectStore('sessions').put(session);
      tx.objectStore('segments').put(segment);
    });

    StudyApp.state.sessions.unshift(session);
    StudyApp.state.segments.push(segment);
    StudyApp.state.activeSession = session;
    StudyApp.state.activeSegment = segment;
    StudyApp.state.activeBreak = null;

    return { session, segment };
  }

  /**
   * Fecha o segmento atual e abre imediatamente outro com a nova matéria/assunto.
   * No modo Pomodoro:
   *  - Em período de ESTUDO: troca o segmento mantendo o tempo restante do ciclo intacto.
   *  - Em período de DESCANSO: apenas define a matéria/assunto do próximo ciclo de estudo.
   */
  async function switchSegment(subjectId, topicId) {
    const activeSession = StudyApp.state.activeSession;
    if (!activeSession) {
      throw new Error('Não há sessão ativa para trocar de assunto.');
    }

    const pair = resolvePair(subjectId, topicId);
    if (!pair) {
      throw new Error('Selecione uma matéria e um assunto válidos.');
    }
    const { subject, topic } = pair;

    // Se estiver em descanso no Pomodoro, agenda a próxima matéria/assunto
    if (
      activeSession.pomodoro &&
      activeSession.pomodoro.enabled &&
      activeSession.pomodoro.phase === 'break'
    ) {
      const updatedSession = {
        ...activeSession,
        pomodoro: {
          ...activeSession.pomodoro,
          nextSubjectId: subject.id,
          nextTopicId: topic.id,
          nextSubjectSnapshot: { id: subject.id, name: subject.name, color: subject.color },
          nextTopicSnapshot: { id: topic.id, name: topic.name }
        }
      };

      await StudyApp.db.put('sessions', updatedSession);

      const sesIdx = StudyApp.state.sessions.findIndex((s) => s.id === updatedSession.id);
      if (sesIdx >= 0) StudyApp.state.sessions[sesIdx] = updatedSession;
      StudyApp.state.activeSession = updatedSession;

      return { scheduledForNextCycle: true, subject, topic };
    }

    const currentSegment = StudyApp.state.activeSegment;
    if (!currentSegment) {
      throw new Error('Não há segmento de estudo ativo.');
    }

    const switchTime = Date.now();
    const calc = StudyApp.time.computeSegmentDuration(
      currentSegment.startTime,
      switchTime,
      StudyApp.state.settings.maxSegmentMs
    );

    const closedSegment = {
      ...currentSegment,
      endTime: switchTime,
      ...calc
    };
    const nextSegment = buildOpenSegment(
      activeSession.id,
      subject,
      topic,
      switchTime,
      activeSession.pomodoro ? activeSession.pomodoro.cycle : undefined
    );

    let updatedSession = activeSession;
    if (activeSession.pomodoro && activeSession.pomodoro.enabled) {
      updatedSession = {
        ...activeSession,
        pomodoro: {
          ...activeSession.pomodoro,
          nextSubjectId: subject.id,
          nextTopicId: topic.id,
          nextSubjectSnapshot: { id: subject.id, name: subject.name, color: subject.color },
          nextTopicSnapshot: { id: topic.id, name: topic.name }
        }
      };
    }

    await StudyApp.db.withStores(['sessions', 'segments'], 'readwrite', (tx) => {
      const segStore = tx.objectStore('segments');
      segStore.put(closedSegment);
      segStore.put(nextSegment);
      if (updatedSession !== activeSession) {
        tx.objectStore('sessions').put(updatedSession);
      }
    });

    const segIdx = StudyApp.state.segments.findIndex((s) => s.id === closedSegment.id);
    if (segIdx >= 0) StudyApp.state.segments[segIdx] = closedSegment;
    StudyApp.state.segments.push(nextSegment);
    StudyApp.state.activeSegment = nextSegment;

    if (updatedSession !== activeSession) {
      const sesIdx = StudyApp.state.sessions.findIndex((s) => s.id === updatedSession.id);
      if (sesIdx >= 0) StudyApp.state.sessions[sesIdx] = updatedSession;
      StudyApp.state.activeSession = updatedSession;
    }

    return { closedSegment, nextSegment };
  }

  /** Executa uma única transição de fase do Pomodoro (study → break ou break → study). */
  async function performSingleTransition(transitionTime, opts) {
    const options = opts || {};
    const activeSession = StudyApp.state.activeSession;
    if (!activeSession || activeSession.paused || !activeSession.pomodoro || !activeSession.pomodoro.enabled) {
      return null;
    }

    const pomo = activeSession.pomodoro;
    const maxSegMs = StudyApp.state.settings.maxSegmentMs;

    if (pomo.phase === 'study') {
      const currentSegment = StudyApp.state.activeSegment;
      let closedSegment = null;
      if (currentSegment) {
        const calc = StudyApp.time.computeSegmentDuration(
          currentSegment.startTime,
          transitionTime,
          maxSegMs
        );
        closedSegment = {
          ...currentSegment,
          endTime: transitionTime,
          ...calc
        };
      }

      const nextBreak = buildOpenBreak(activeSession.id, transitionTime, pomo.cycle);
      const updatedSession = {
        ...activeSession,
        pomodoro: {
          ...pomo,
          phase: 'break',
          phaseStartTime: transitionTime,
          phaseEndTime: transitionTime + pomo.breakMs,
          nextSubjectId: currentSegment ? currentSegment.subjectId : pomo.nextSubjectId,
          nextTopicId: currentSegment ? currentSegment.topicId : pomo.nextTopicId,
          nextSubjectSnapshot: currentSegment
            ? {
                id: currentSegment.subjectId,
                name: currentSegment.subjectNameSnapshot,
                color: currentSegment.subjectColorSnapshot
              }
            : pomo.nextSubjectSnapshot,
          nextTopicSnapshot: currentSegment
            ? {
                id: currentSegment.topicId,
                name: currentSegment.topicNameSnapshot
              }
            : pomo.nextTopicSnapshot
        }
      };

      await StudyApp.db.withStores(['sessions', 'segments', 'breaks'], 'readwrite', (tx) => {
        tx.objectStore('sessions').put(updatedSession);
        if (closedSegment) tx.objectStore('segments').put(closedSegment);
        tx.objectStore('breaks').put(nextBreak);
      });

      if (closedSegment) {
        const segIdx = StudyApp.state.segments.findIndex((s) => s.id === closedSegment.id);
        if (segIdx >= 0) StudyApp.state.segments[segIdx] = closedSegment;
      }
      StudyApp.state.breaks.push(nextBreak);
      const sesIdx = StudyApp.state.sessions.findIndex((s) => s.id === updatedSession.id);
      if (sesIdx >= 0) StudyApp.state.sessions[sesIdx] = updatedSession;

      StudyApp.state.activeSession = updatedSession;
      StudyApp.state.activeSegment = null;
      StudyApp.state.activeBreak = nextBreak;

      return {
        fromPhase: 'study',
        toPhase: 'break',
        cycle: pomo.cycle,
        closedSegment,
        truncated: Boolean(closedSegment && closedSegment.truncated),
        skipped: Boolean(options.skipped)
      };
    }

    // ---------- break → study ----------
    const currentBreak = StudyApp.state.activeBreak;
    let closedBreak = null;
    if (currentBreak) {
      const rawMs = Math.max(0, Math.round(transitionTime - currentBreak.startTime));
      closedBreak = {
        ...currentBreak,
        endTime: transitionTime,
        rawDurationMs: rawMs,
        durationMs: Math.min(rawMs, Math.max(pomo.breakMs, maxSegMs)),
        skipped: Boolean(options.skipped)
      };
    }

    const pair = resolveNextPairWithFallback(pomo);
    if (!pair) {
      throw new Error('Não foi possível identificar a matéria/assunto do próximo ciclo.');
    }

    const nextCycle = (pomo.cycle || 1) + 1;
    const nextSegment = buildOpenSegment(
      activeSession.id,
      pair.subject,
      pair.topic,
      transitionTime,
      nextCycle
    );
    const updatedSession = {
      ...activeSession,
      pomodoro: {
        ...pomo,
        phase: 'study',
        phaseStartTime: transitionTime,
        phaseEndTime: transitionTime + pomo.studyMs,
        cycle: nextCycle
      }
    };

    await StudyApp.db.withStores(['sessions', 'segments', 'breaks'], 'readwrite', (tx) => {
      tx.objectStore('sessions').put(updatedSession);
      if (closedBreak) tx.objectStore('breaks').put(closedBreak);
      tx.objectStore('segments').put(nextSegment);
    });

    if (closedBreak) {
      const brkIdx = StudyApp.state.breaks.findIndex((b) => b.id === closedBreak.id);
      if (brkIdx >= 0) StudyApp.state.breaks[brkIdx] = closedBreak;
    }
    StudyApp.state.segments.push(nextSegment);
    const sesIdx = StudyApp.state.sessions.findIndex((s) => s.id === updatedSession.id);
    if (sesIdx >= 0) StudyApp.state.sessions[sesIdx] = updatedSession;

    StudyApp.state.activeSession = updatedSession;
    StudyApp.state.activeSegment = nextSegment;
    StudyApp.state.activeBreak = null;

    return {
      fromPhase: 'break',
      toPhase: 'study',
      cycle: nextCycle,
      closedBreak,
      nextSegment,
      skipped: Boolean(options.skipped),
      subjectName: pair.subject.name,
      topicName: pair.topic.name
    };
  }

  /**
   * Avança automaticamente fases vencidas do Pomodoro usando os timestamps exatos.
   * Segurança: se o app ficou esquecido por tempo maior que `maxSegmentMs` (ou exigiria
   * muitos ciclos), interrompe o avanço automático para evitar fabricar horas falsas.
   */
  async function advancePomodoroIfNeeded(now) {
    if (advancingPromise) return advancingPromise;

    const activeSession = StudyApp.state.activeSession;
    if (!activeSession || !activeSession.pomodoro || !activeSession.pomodoro.enabled) {
      return null;
    }

    const currentNow = activeSession.paused ? activeSession.pausedAt : (typeof now === 'number' ? now : Date.now());
    const pomo = activeSession.pomodoro;
    if (currentNow < pomo.phaseEndTime) return null;

    const overdueFromStart = currentNow - pomo.phaseStartTime;
    const maxSegMs = StudyApp.state.settings.maxSegmentMs;
    if (overdueFromStart > maxSegMs) {
      // Esquecido aberto além do limite máximo: não fabrica ciclos falsos
      return { stalledByLimit: true };
    }

    advancingPromise = (async () => {
      let lastTransition = null;
      let count = 0;
      while (
        StudyApp.state.activeSession &&
        StudyApp.state.activeSession.pomodoro &&
        currentNow >= StudyApp.state.activeSession.pomodoro.phaseEndTime &&
        count < MAX_CATCHUP_TRANSITIONS
      ) {
        const boundary = StudyApp.state.activeSession.pomodoro.phaseEndTime;
        lastTransition = await performSingleTransition(boundary, { skipped: false });
        count += 1;
      }
      return lastTransition ? { ...lastTransition, transitionsCount: count } : null;
    })();

    try {
      return await advancingPromise;
    } finally {
      advancingPromise = null;
    }
  }

  /** Permite pular manualmente para a próxima fase do Pomodoro (descanso ↔ estudo). */
  async function skipPomodoroPhase() {
    const activeSession = StudyApp.state.activeSession;
    if (!activeSession || !activeSession.pomodoro || !activeSession.pomodoro.enabled) {
      throw new Error('O modo Pomodoro não está ativo nesta sessão.');
    }
    return performSingleTransition(Date.now(), { skipped: true });
  }

  /** Fecha o segmento ou descanso atual e encerra a sessão de estudo. */
  async function stopSession() {
    const activeSession = StudyApp.state.activeSession;
    if (!activeSession) {
      throw new Error('Não há sessão ativa para finalizar.');
    }

    const currentSegment = StudyApp.state.activeSegment;
    const currentBreak = StudyApp.state.activeBreak;
    const endTime = Date.now();

    let closedSegment = null;
    if (currentSegment) {
      const calc = StudyApp.time.computeSegmentDuration(
        currentSegment.startTime,
        endTime,
        StudyApp.state.settings.maxSegmentMs
      );
      closedSegment = {
        ...currentSegment,
        endTime,
        ...calc
      };
    }

    let closedBreak = null;
    if (currentBreak) {
      const rawMs = Math.max(0, Math.round(endTime - currentBreak.startTime));
      const cap = activeSession.pomodoro
        ? Math.max(activeSession.pomodoro.breakMs, StudyApp.state.settings.maxSegmentMs)
        : StudyApp.state.settings.maxSegmentMs;
      closedBreak = {
        ...currentBreak,
        endTime,
        rawDurationMs: rawMs,
        durationMs: Math.min(rawMs, cap),
        skipped: false
      };
    }

    const closedSession = {
      ...activeSession,
      endTime,
      active: false
    };

    await StudyApp.db.withStores(['sessions', 'segments', 'breaks'], 'readwrite', (tx) => {
      tx.objectStore('sessions').put(closedSession);
      if (closedSegment) tx.objectStore('segments').put(closedSegment);
      if (closedBreak) tx.objectStore('breaks').put(closedBreak);
    });

    if (closedSegment) {
      const segIdx = StudyApp.state.segments.findIndex((s) => s.id === closedSegment.id);
      if (segIdx >= 0) StudyApp.state.segments[segIdx] = closedSegment;
    }
    if (closedBreak) {
      const brkIdx = StudyApp.state.breaks.findIndex((b) => b.id === closedBreak.id);
      if (brkIdx >= 0) StudyApp.state.breaks[brkIdx] = closedBreak;
    }
    const sesIdx = StudyApp.state.sessions.findIndex((s) => s.id === closedSession.id);
    if (sesIdx >= 0) StudyApp.state.sessions[sesIdx] = closedSession;

    StudyApp.state.activeSession = null;
    StudyApp.state.activeSegment = null;
    StudyApp.state.activeBreak = null;

    return { closedSession, closedSegment, closedBreak };
  }

  async function pauseSession() {
    const session = StudyApp.state.activeSession;
    if (!session || session.paused) return;
    const now = Date.now();
    let seg = null;
    let brk = null;
    if (StudyApp.state.activeSegment) {
      const active = StudyApp.state.activeSegment;
      seg = { ...active, endTime: now, ...StudyApp.time.computeSegmentDuration(active.startTime, now, StudyApp.state.settings.maxSegmentMs) };
    }
    if (StudyApp.state.activeBreak) {
      const active = StudyApp.state.activeBreak;
      const raw = Math.max(0, now - active.startTime);
      const cap = session.pomodoro ? Math.max(session.pomodoro.breakMs, StudyApp.state.settings.maxSegmentMs) : StudyApp.state.settings.maxSegmentMs;
      brk = { ...active, endTime: now, rawDurationMs: raw, durationMs: Math.min(raw, cap), skipped: false };
    }
    const updated = { ...session, paused: true, pausedAt: now };
    await StudyApp.db.withStores(['sessions', 'segments', 'breaks'], 'readwrite', (tx) => {
      tx.objectStore('sessions').put(updated);
      if (seg) tx.objectStore('segments').put(seg);
      if (brk) tx.objectStore('breaks').put(brk);
    });
    if (seg) StudyApp.state.segments.push(seg);
    if (brk) StudyApp.state.breaks.push(brk);
    StudyApp.state.activeSession = updated;
    StudyApp.state.activeSegment = null;
    StudyApp.state.activeBreak = null;
  }

  async function resumeSession() {
    const session = StudyApp.state.activeSession;
    if (!session || !session.paused) return;
    const now = Date.now();
    const updated = { ...session, paused: false, pausedAt: null };
    let segment = null;
    let brk = null;
    if (updated.pomodoro && updated.pomodoro.phase === 'break') {
      updated.pomodoro = { ...updated.pomodoro, phaseStartTime: now, phaseEndTime: now + updated.pomodoro.breakMs };
      brk = buildOpenBreak(session.id, now, updated.pomodoro.cycle);
    } else {
      if (updated.pomodoro) updated.pomodoro = { ...updated.pomodoro, phaseStartTime: now, phaseEndTime: now + updated.pomodoro.studyMs };
      const last = StudyApp.state.segments.filter((s) => s.sessionId === session.id).sort((a, b) => b.startTime - a.startTime)[0];
      const pair = last && resolvePair(last.subjectId, last.topicId);
      const subject = pair ? pair.subject : { id: last.subjectId, name: last.subjectNameSnapshot, color: last.subjectColorSnapshot };
      const topic = pair ? pair.topic : { id: last.topicId, name: last.topicNameSnapshot };
      segment = buildOpenSegment(session.id, subject, topic, now, updated.pomodoro && updated.pomodoro.cycle);
    }
    await StudyApp.db.withStores(['sessions', 'segments', 'breaks'], 'readwrite', (tx) => {
      tx.objectStore('sessions').put(updated);
      if (segment) tx.objectStore('segments').put(segment);
      if (brk) tx.objectStore('breaks').put(brk);
    });
    StudyApp.state.activeSession = updated;
    StudyApp.state.activeSegment = segment;
    StudyApp.state.activeBreak = brk;
    if (segment) StudyApp.state.segments.push(segment);
    if (brk) StudyApp.state.breaks.push(brk);
  }

  /**
   * Calcula os tempos ao vivo da sessão ativa usando Date.now() menos timestamps.
   * Os totais de sessão contabilizam APENAS períodos de estudo (nunca descansos).
   */
  function getLiveMetrics(now) {
    const activeSession = StudyApp.state.activeSession;
    const activeSegment = StudyApp.state.activeSegment;
    const activeBreak = StudyApp.state.activeBreak;
    if (!activeSession || (!activeSegment && !activeBreak && !activeSession.paused)) return null;

    const currentNow = activeSession.paused ? activeSession.pausedAt : (typeof now === 'number' ? now : Date.now());
    const maxMs = StudyApp.state.settings.maxSegmentMs;

    const closedSegments = StudyApp.state.segments.filter(
      (s) => s.sessionId === activeSession.id && s.endTime != null
    );
    const closedSumMs = closedSegments.reduce((sum, s) => sum + (s.durationMs || 0), 0);

    const closedBreaks = StudyApp.state.breaks.filter(
      (b) => b.sessionId === activeSession.id && b.endTime != null
    );
    const closedBreaksMs = closedBreaks.reduce((sum, b) => sum + (b.durationMs || 0), 0);

    let segCalc = {
      rawDurationMs: 0,
      durationMs: 0,
      truncated: false,
      maxDurationSnapshotMs: maxMs
    };
    if (activeSegment) {
      segCalc = StudyApp.time.computeSegmentDuration(activeSegment.startTime, currentNow, maxMs);
    }

    const activeBreakElapsedMs = activeBreak
      ? Math.max(0, Math.round(currentNow - activeBreak.startTime))
      : 0;

    let pomodoroMetrics = null;
    if (activeSession.pomodoro && activeSession.pomodoro.enabled) {
      const p = activeSession.pomodoro;
      const phaseDurationMs = p.phase === 'break' ? p.breakMs : p.studyMs;
      const phaseElapsedMs = Math.max(0, Math.round(currentNow - p.phaseStartTime));
      const phaseRemainingMs = Math.max(0, Math.round(p.phaseEndTime - currentNow));
      const progress = phaseDurationMs > 0
        ? Math.min(1, Math.max(0, phaseElapsedMs / phaseDurationMs))
        : 0;
      const nextSub =
        StudyApp.state.subjects.find((s) => s.id === p.nextSubjectId) ||
        p.nextSubjectSnapshot ||
        null;
      const nextTop =
        StudyApp.state.topics.find((t) => t.id === p.nextTopicId) ||
        p.nextTopicSnapshot ||
        null;

      pomodoroMetrics = {
        enabled: true,
        phase: p.phase,
        cycle: p.cycle || 1,
        studyMinutes: p.studyMinutes,
        breakMinutes: p.breakMinutes,
        phaseDurationMs,
        phaseElapsedMs,
        phaseRemainingMs,
        progress,
        phaseOverdue: currentNow >= p.phaseEndTime,
        nextSubject: nextSub,
        nextTopic: nextTop
      };
    }

    return {
      closedSegments,
      closedSumMs,
      closedBreaks,
      totalBreaksMs: closedBreaksMs + activeBreakElapsedMs,
      activeBreakElapsedMs,
      segmentRawMs: segCalc.rawDurationMs,
      segmentCountedMs: segCalc.durationMs,
      segmentTruncated: segCalc.truncated,
      maxSegmentMs: segCalc.maxDurationSnapshotMs,
    sessionTotalRawMs: closedSumMs + segCalc.rawDurationMs,
      sessionTotalCountedMs: closedSumMs + segCalc.durationMs,
      pomodoro: pomodoroMetrics
    };
  }

  /** Retorna todos os segmentos de uma sessão ordenados por horário de início. */
  function getSessionSegments(sessionId) {
    return StudyApp.state.segments
      .filter((s) => s.sessionId === sessionId)
      .sort((a, b) => a.startTime - b.startTime);
  }

  /** Retorna todos os descansos de uma sessão ordenados por horário de início. */
  function getSessionBreaks(sessionId) {
    return StudyApp.state.breaks
      .filter((b) => b.sessionId === sessionId)
      .sort((a, b) => a.startTime - b.startTime);
  }

  StudyApp.timer = {
    startSession,
    switchSegment,
    stopSession,
    pauseSession,
    resumeSession,
    advancePomodoroIfNeeded,
    skipPomodoroPhase,
    getLiveMetrics,
    getSessionSegments,
    getSessionBreaks
  };
})(window.StudyApp);
