package com.thekidgilly.institute;

import android.content.SharedPreferences;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.plugin.WebView;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.FileInputStream;

public class MainActivity extends BridgeActivity {
    private static final Pattern ENTRY_SCRIPT = Pattern.compile("<script\\b[^>]*\\bsrc=[\"'](?:\\./)?(assets/[^\"']+\\.js)[\"']", Pattern.CASE_INSENSITIVE);

    @Override
    public void onCreate(Bundle state) {
        SharedPreferences prefs = getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, MODE_PRIVATE);
        String path = prefs.getString(WebView.CAP_SERVER_PATH, "");
        if (path != null && !path.isEmpty() && !hasStartupScript(new File(path))) {
            prefs.edit().remove(WebView.CAP_SERVER_PATH).apply();
        }
        super.onCreate(state);
    }

    static boolean hasStartupScript(File directory) {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                new FileInputStream(new File(directory, "index.html")), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                Matcher script = ENTRY_SCRIPT.matcher(line);
                if (script.find()) {
                    File entry = new File(directory, script.group(1));
                    return entry.isFile() && entry.length() > 0;
                }
            }
        } catch (IOException ignored) {
            // Capacitor will launch the bundled APK assets.
        }
        return false;
    }
}
