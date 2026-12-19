/**
 * time.js
 * Funções puras para manipulação de timestamps, chaves de data local,
 * formatação de durações e aplicação da regra de truncamento por limite máximo.
 */
(function (StudyApp) {
  'use strict';

  const MS_SEC = 1000;
  const MS_MIN = 60 * MS_SEC;
  const MS_HOUR = 60 * MS_MIN;

  /**
   * Calcula a duração real e aplica o limite máximo configurado de segmento.
   * A duração SEMPRE vem da diferença de timestamps (endTime - startTime).
   */
  function computeSegmentDuration(startTime, endTime, maxSegmentMs) {
    const rawDurationMs = Math.max(0, Math.round(endTime - startTime));
    const limitMs =
      typeof maxSegmentMs === 'number' && maxSegmentMs > 0
        ? Math.round(maxSegmentMs)
        : StudyApp.DEFAULT_MAX_SEGMENT_MS;
    const truncated = rawDurationMs > limitMs;
    const durationMs = truncated ? limitMs : rawDurationMs;
    return {
      rawDurationMs,
      durationMs,
      truncated,
      maxDurationSnapshotMs: limitMs
    };
  }

  /** Formata milissegundos como HH:MM:SS (para cronômetros ao vivo). */
  function formatClock(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / MS_SEC));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }

  /** Formata milissegundos de forma legível: "2h 15m", "45m", "30s" ou "0m". */
  function formatDuration(ms, opts) {
    const options = opts || {};
    const safeMs = Math.max(0, Math.round(ms));
    const totalMinutes = Math.floor(safeMs / MS_MIN);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const seconds = Math.floor((safeMs % MS_MIN) / MS_SEC);

    if (hours > 0) {
      if (minutes === 0 && !options.alwaysShowMinutes) {
        return `${hours}h`;
      }
      return `${hours}h ${String(minutes).padStart(options.padMinutes ? 2 : 1, '0')}m`;
    }
    if (minutes > 0) {
      return `${minutes}m`;
    }
    if (safeMs === 0) return options.zeroLabel || '0m';
    if (options.hideSeconds) return '<1m';
    return `${seconds}s`;
  }

  /** Versão compacta para células do calendário mobile (ex: "2h15", "45m", "<1m"). */
  function formatCompact(ms) {
    const safeMs = Math.max(0, Math.round(ms));
    if (safeMs === 0) return '';
    const totalMinutes = Math.floor(safeMs / MS_MIN);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0) {
      return minutes > 0 ? `${hours}h${String(minutes).padStart(2, '0')}` : `${hours}h`;
    }
    if (minutes > 0) return `${minutes}m`;
    return '<1m';
  }

  /** Formata limite configurado (ex: "15h", "12h 30m", "45m"). */
  function formatLimit(ms) {
    return formatDuration(ms, { alwaysShowMinutes: false, hideSeconds: false, zeroLabel: '0m' });
  }

  /** Converte timestamp em chave de data local "YYYY-MM-DD". */
  function toDateKey(timestamp) {
    const d = new Date(timestamp);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /** Retorna objeto Date representando meia-noite local de uma chave "YYYY-MM-DD". */
  function fromDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }

  /** Formata hora local "HH:MM". */
  function formatTimeOfDay(timestamp) {
    const d = new Date(timestamp);
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  /** Formata intervalo de horário com indicador (+1d) se cruzar a meia-noite. */
  function formatTimeRange(startTime, endTime) {
    const startStr = formatTimeOfDay(startTime);
    if (endTime == null) return `${startStr} → agora`;
    const endStr = formatTimeOfDay(endTime);
    const startDay = fromDateKey(toDateKey(startTime)).getTime();
    const endDay = fromDateKey(toDateKey(endTime)).getTime();
    const dayDiff = Math.round((endDay - startDay) / (24 * MS_HOUR));
    const suffix = dayDiff > 0 ? ` (+${dayDiff}d)` : '';
    return `${startStr} → ${endStr}${suffix}`;
  }

  /** Formata uma chave "YYYY-MM-DD" por extenso em português. */
  function formatFullDate(dateKey) {
    const d = fromDateKey(dateKey);
    const text = d.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /** Formata mês e ano (ex: "dezembro de 2026"). */
  function formatMonthYear(year, monthIndex) {
    const d = new Date(year, monthIndex, 1);
    return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }

  /** Quebra milissegundos em horas e minutos para inputs de configuração. */
  function msToHoursMinutes(ms) {
    const totalMinutes = Math.max(1, Math.round(ms / MS_MIN));
    return {
      hours: Math.floor(totalMinutes / 60),
      minutes: totalMinutes % 60
    };
  }

  /**
   * Calcula quantos dias inteiros faltam da data local de hoje até `dateKey` ("YYYY-MM-DD").
   * Usa Date.UTC sobre ano/mês/dia para evitar erros de horário de verão (±1 hora).
   */
  function daysUntilDateKey(dateKey, nowMs) {
    const todayKey = toDateKey(typeof nowMs === 'number' ? nowMs : Date.now());
    const [ty, tm, td] = todayKey.split('-').map(Number);
    const [ey, em, ed] = String(dateKey || '').split('-').map(Number);
    if (!ey || !em || !ed) return 0;
    const todayUtc = Date.UTC(ty, tm - 1, td);
    const targetUtc = Date.UTC(ey, em - 1, ed);
    return Math.round((targetUtc - todayUtc) / (24 * MS_HOUR));
  }

  /** Formata "YYYY-MM-DD" como "DD/MM/YYYY". */
  function formatShortDate(dateKey) {
    const parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return String(dateKey || '');
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  /** Formata um texto amigável para contagem regressiva de provas. */
  function formatDaysLeftText(daysLeft) {
    if (daysLeft === 0) return 'É hoje!';
    if (daysLeft === 1) return 'Falta 1 dia';
    if (daysLeft > 1) return `Faltam ${daysLeft} dias`;
    if (daysLeft === -1) return 'Foi ontem';
    return `Realizada há ${Math.abs(daysLeft)} dias`;
  }

  StudyApp.time = {
    MS_SEC,
    MS_MIN,
    MS_HOUR,
    computeSegmentDuration,
    formatClock,
    formatDuration,
    formatCompact,
    formatLimit,
    toDateKey,
    fromDateKey,
    formatTimeOfDay,
    formatTimeRange,
    formatFullDate,
    formatMonthYear,
    msToHoursMinutes,
    daysUntilDateKey,
    formatShortDate,
    formatDaysLeftText
  };
})(window.StudyApp);
