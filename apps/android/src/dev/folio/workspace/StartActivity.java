package dev.folio.workspace;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;
import android.widget.Toast;

import java.util.List;

/**
 * Opens Folio full screen in the phone's own browser engine (a Trusted Web Activity). The site confirms this app in
 * /.well-known/assetlinks.json; without that confirmation the browser shows its address bar, and everything still works.
 */
public class StartActivity extends Activity {
    private static final Uri HOME = Uri.parse("https://foliospace.pages.dev/workspace/");
    private static final String SERVICE = "android.support.customtabs.action.CustomTabsService";
    private static final String TRUSTED = "androidx.browser.trusted.category.TrustedWebActivities";
    // Numbers of the public Custom Tabs interface: ICustomTabsService.aidl, warmup = 1 and newSession = 2.
    private static final int WARMUP = IBinder.FIRST_CALL_TRANSACTION + 1;
    private static final int NEW_SESSION = IBinder.FIRST_CALL_TRANSACTION + 2;

    /** Receives the browser's events, none of which this app needs. */
    private static class Session extends Binder {
        @Override
        protected boolean onTransact(int code, Parcel data, Parcel reply, int flags) throws RemoteException {
            if (code < FIRST_CALL_TRANSACTION || code > LAST_CALL_TRANSACTION) return super.onTransact(code, data, reply, flags);
            if (reply != null) {
                reply.writeNoException();
                reply.writeInt(0);
            }
            return true;
        }
    }

    private final Session session = new Session();
    private ServiceConnection connection;
    private boolean opened;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        opened = state != null && state.getBoolean("opened");
        if (opened) return;
        final String browser = trustedBrowser();
        if (browser == null) {
            open(null, false);
            return;
        }
        connection = new ServiceConnection() {
            @Override
            public void onServiceConnected(ComponentName name, IBinder service) {
                open(browser, startSession(service));
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
            }
        };
        boolean bound = false;
        try {
            bound = bindService(new Intent(SERVICE).setPackage(browser), connection, Context.BIND_AUTO_CREATE);
        } catch (SecurityException ignored) {
        }
        if (!bound) open(browser, false);
    }

    /** A browser that can show a site as an app; Chrome if there are several. */
    private String trustedBrowser() {
        List<ResolveInfo> found = getPackageManager().queryIntentServices(new Intent(SERVICE).addCategory(TRUSTED), 0);
        String first = null;
        for (ResolveInfo info : found) {
            if (info.serviceInfo == null) continue;
            if ("com.android.chrome".equals(info.serviceInfo.packageName)) return info.serviceInfo.packageName;
            if (first == null) first = info.serviceInfo.packageName;
        }
        return first;
    }

    private boolean startSession(IBinder service) {
        try {
            Parcel warm = Parcel.obtain();
            warm.writeInterfaceToken("android.support.customtabs.ICustomTabsService");
            warm.writeLong(0);
            call(service, WARMUP, warm);
            Parcel ask = Parcel.obtain();
            ask.writeInterfaceToken("android.support.customtabs.ICustomTabsService");
            ask.writeStrongBinder(session);
            return call(service, NEW_SESSION, ask);
        } catch (RemoteException | RuntimeException e) {
            return false;
        }
    }

    private static boolean call(IBinder service, int code, Parcel data) throws RemoteException {
        Parcel reply = Parcel.obtain();
        try {
            service.transact(code, data, reply, 0);
            reply.readException();
            return reply.readInt() != 0;
        } finally {
            data.recycle();
            reply.recycle();
        }
    }

    private void open(String browser, boolean trusted) {
        if (opened) return;
        opened = true;
        Uri asked = getIntent().getData();
        Intent view = new Intent(Intent.ACTION_VIEW, asked != null && HOME.getHost().equals(asked.getHost()) ? asked : HOME);
        if (browser != null) {
            view.setPackage(browser);
            Bundle extras = new Bundle();
            extras.putBinder("android.support.customtabs.extra.SESSION", trusted ? session : null);
            extras.putInt("android.support.customtabs.extra.TOOLBAR_COLOR", getResources().getColor(R.color.ground));
            if (trusted) extras.putBoolean("android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY", true);
            view.putExtras(extras);
        } else {
            // Without a package the link could come back to this app, so name the usual browsers' chooser instead.
            view.addCategory(Intent.CATEGORY_BROWSABLE);
            view = Intent.createChooser(view, "Folio");
            view.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new ComponentName[]{getComponentName()});
        }
        try {
            startActivity(view);
        } catch (RuntimeException e) {
            Toast.makeText(this, "Folio needs a web browser, for example Chrome.", Toast.LENGTH_LONG).show();
            finish();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    /** Coming back here means the Folio window was closed. */
    @Override
    protected void onRestart() {
        super.onRestart();
        if (opened) finish();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean("opened", opened);
    }

    @Override
    protected void onDestroy() {
        if (connection != null) {
            try {
                unbindService(connection);
            } catch (IllegalArgumentException ignored) {
            }
        }
        super.onDestroy();
    }
}
