package br.pessoal.cronoestudos;

import android.Manifest;
import android.content.*;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name = "StudyNotification", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class StudyNotificationPlugin extends Plugin {
    private BroadcastReceiver actionReceiver;

    @Override public void load() {
        actionReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                JSObject data = new JSObject(); data.put("action", "toggle"); notifyListeners("action", data);
            }
        };
        IntentFilter filter = new IntentFilter(StudyTimerService.ACTION_EVENT);
        if (Build.VERSION.SDK_INT >= 33) getContext().registerReceiver(actionReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else getContext().registerReceiver(actionReceiver, filter);
    }

    @PluginMethod public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "startAfterPermission");
            return;
        }
        startAfterPermission(call);
    }

    @PermissionCallback private void startAfterPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            call.reject("Permissão de notificações não concedida."); return;
        }
        Intent intent = timerIntent(call, StudyTimerService.ACTION_UPDATE);
        ContextCompat.startForegroundService(getContext(), intent);
        call.resolve();
    }

    @PluginMethod public void update(PluginCall call) {
        ContextCompat.startForegroundService(getContext(), timerIntent(call, StudyTimerService.ACTION_UPDATE));
        call.resolve();
    }

    @PluginMethod public void stop(PluginCall call) {
        getContext().startService(new Intent(getContext(), StudyTimerService.class).setAction(StudyTimerService.ACTION_STOP));
        call.resolve();
    }

    private Intent timerIntent(PluginCall call, String action) {
        Intent intent = new Intent(getContext(), StudyTimerService.class).setAction(action);
        intent.putExtra(StudyTimerService.EXTRA_TOTAL, call.getString("total", "00:00:00"));
        intent.putExtra(StudyTimerService.EXTRA_PARTIAL, call.getString("partial", "00:00:00"));
        intent.putExtra(StudyTimerService.EXTRA_PAUSED, call.getBoolean("paused", false));
        intent.putExtra(StudyTimerService.EXTRA_BREAK, call.getBoolean("isBreak", false));
        return intent;
    }
}
