/**
 * sound.js
 * Alertas sonoros sintetizados via Web Audio API (100% offline, sem arquivos MP3)
 * e integração opcional com a API de Notificações do navegador/Electron.
 */
(function (StudyApp) {
  'use strict';

  let audioCtx = null;

  /** Cria/desbloqueia o AudioContext após uma interação do usuário. */
  function unlock() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  /** Toca uma sequência de tons suaves (envelope sem estalos). */
  function playNotes(notes) {
    if (
      !StudyApp.state.settings.pomodoro ||
      !StudyApp.state.settings.pomodoro.soundEnabled
    ) {
      return;
    }
    const ctx = unlock();
    if (!ctx) return;

    const baseTime = ctx.currentTime;
    notes.forEach(({ freq, offset, duration, volume, type }) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, baseTime + offset);

        const vol = typeof volume === 'number' ? volume : 0.14;
        gain.gain.setValueAtTime(0.0001, baseTime + offset);
        gain.gain.exponentialRampToValueAtTime(vol, baseTime + offset + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, baseTime + offset + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(baseTime + offset);
        osc.stop(baseTime + offset + duration + 0.02);
      } catch (_) {
        // Falha silenciosa se o dispositivo bloquear áudio
      }
    });
  }

  /** Acorde suave descendente: fim do estudo → hora do descanso. */
  function playBreakStart() {
    playNotes([
      { freq: 659.25, offset: 0.0, duration: 0.28, volume: 0.13 }, // E5
      { freq: 523.25, offset: 0.22, duration: 0.36, volume: 0.13 }, // C5
      { freq: 392.0, offset: 0.44, duration: 0.48, volume: 0.11 } // G4
    ]);
  }

  /** Acorde ascendente: fim do descanso → voltar a estudar. */
  function playStudyStart() {
    playNotes([
      { freq: 440.0, offset: 0.0, duration: 0.22, volume: 0.12 }, // A4
      { freq: 554.37, offset: 0.18, duration: 0.22, volume: 0.13 }, // C#5
      { freq: 659.25, offset: 0.36, duration: 0.44, volume: 0.14 } // E5
    ]);
  }

  /** Vibração curta em dispositivos móveis compatíveis (Capacitor/Android). */
  function vibrate(pattern) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern || [120, 60, 120]);
      }
    } catch (_) {
      // Ignora em navegadores sem suporte
    }
  }

  /** Notificação discreta do sistema (caso usuário tenha concedido permissão). */
  function notify(title, body) {
    try {
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        document.visibilityState !== 'visible'
      ) {
        new Notification(title, {
          body,
          icon: './icons/icon.svg',
          silent: true
        });
      }
    } catch (_) {
      // Não interrompe o fluxo em ambientes sem Notification API (ex: file:// / WebView)
    }
  }

  /** Solicita permissão de notificação sem travar a interface. */
  function requestNotificationPermission() {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        return Notification.requestPermission().catch(() => 'default');
      }
    } catch (_) {
      // Ignora
    }
    return Promise.resolve('default');
  }

  StudyApp.sound = {
    unlock,
    playBreakStart,
    playStudyStart,
    vibrate,
    notify,
    requestNotificationPermission
  };
})(window.StudyApp);
