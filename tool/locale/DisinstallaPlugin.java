package com.turni.app;

import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Solo nell'app «Turni Locale» (copiato dal workflow build-apk-locale.yml): apre la disinstallazione di Android,
// usata dal pulsante «Disinstalla» dell'avviso privacy.
@CapacitorPlugin(name = "Disinstalla")
public class DisinstallaPlugin extends Plugin {
    @PluginMethod
    public void disinstalla(PluginCall call) {
        try {
            Intent i = new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("Impossibile aprire la disinstallazione");
        }
    }
}
