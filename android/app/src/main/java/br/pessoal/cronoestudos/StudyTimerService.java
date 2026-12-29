package br.pessoal.cronoestudos;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

public class StudyTimerService extends Service {
    static final String CHANNEL = "study_timer";
    static final String ACTION_UPDATE = "br.pessoal.cronoestudos.TIMER_UPDATE";
    static final String ACTION_STOP = "br.pessoal.cronoestudos.TIMER_STOP";
    static final String ACTION_TOGGLE = "br.pessoal.cronoestudos.TIMER_TOGGLE";
    static final String ACTION_EVENT = "br.pessoal.cronoestudos.TIMER_EVENT";
    static final String EXTRA_TOTAL = "total";
    static final String EXTRA_PARTIAL = "partial";
    static final String EXTRA_PAUSED = "paused";
    static final String EXTRA_BREAK = "isBreak";
    private String total = "00:00:00", partial = "00:00:00";
    private boolean paused, isBreak;

    @Override public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Cronômetro de estudo", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Tempo da sessão de estudo em andamento");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); return START_NOT_STICKY; }
        if (intent != null) {
            total = intent.getStringExtra(EXTRA_TOTAL) == null ? total : intent.getStringExtra(EXTRA_TOTAL);
            partial = intent.getStringExtra(EXTRA_PARTIAL) == null ? partial : intent.getStringExtra(EXTRA_PARTIAL);
            paused = intent.getBooleanExtra(EXTRA_PAUSED, paused);
            isBreak = intent.getBooleanExtra(EXTRA_BREAK, isBreak);
        }
        startForeground(41, buildNotification());
        return START_STICKY;
    }

    private Notification buildNotification() {
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent openPending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent toggleIntent = new Intent(this, StudyTimerActionReceiver.class).setAction(ACTION_TOGGLE);
        PendingIntent togglePending = PendingIntent.getBroadcast(this, 1, toggleIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String title = isBreak ? "Descanso do Pomodoro" : "Sessão de estudo";
        String text = "Total " + total + "  ·  Parcial " + partial;
        return new NotificationCompat.Builder(this, CHANNEL).setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(title).setContentText(text).setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(openPending).setOngoing(true).setOnlyAlertOnce(true).setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .addAction(0, paused ? "Retomar" : "Pausar", togglePending).build();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}

class StudyTimerActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        Intent event = new Intent(StudyTimerService.ACTION_EVENT).setPackage(context.getPackageName()).putExtra("action", "toggle");
        context.sendBroadcast(event);
    }
}
