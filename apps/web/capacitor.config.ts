import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android app wraps the browser build (dist-standalone). Updates arrive as web bundles from
 * GitHub Pages: the app downloads the zip, stores it with the Filesystem plugin and switches the web
 * view to it (Capacitor's built-in WebView.setServerBasePath). See src/cloud/updates.ts.
 */
const config: CapacitorConfig = {
  appId: 'com.thekidgilly.institute',
  appName: 'Artificial Kontrol',
  webDir: 'dist-standalone',
  backgroundColor: '#141414',
  android: { allowMixedContent: false },
};

export default config;
