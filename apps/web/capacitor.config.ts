import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android app wraps the browser build (dist-standalone). Updates arrive as web bundles from
 * GitHub Pages through the Capgo updater in manual mode (no Capgo cloud): the app checks
 * updates/latest.json and the player taps Update. See src/cloud/updates.ts.
 */
const config: CapacitorConfig = {
  appId: 'com.thekidgilly.institute',
  appName: 'Artificial Kontrol',
  webDir: 'dist-standalone',
  backgroundColor: '#141414',
  android: { allowMixedContent: false },
  plugins: {
    CapacitorUpdater: { autoUpdate: false, statsUrl: '', resetWhenUpdate: true, appReadyTimeout: 15000 },
  },
};

export default config;
