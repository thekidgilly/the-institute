import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import './styles/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { LocalHost, setFocusSource } from './host/LocalHost';
import { RemoteHost } from './host/RemoteHost';
import { connectHost, useStore } from './store/store';
import { useCamera } from './store/camera';
import { getScene } from './game/PhaserGame';
import { useStudio } from './store/studio';
import * as studio from './studio/controller';
import * as cloud from './cloud/cloud';
import { useCloud } from './cloud/cloud';
import * as updates from './cloud/updates';
import { GuestJoin } from './app/MeetingRoom';
import { GuestHost, setGuestHost } from './share/GuestHost';
import { resumeSharing } from './share/host';
import { useShare } from './share/store';
import { primeAudio } from './share/voice';
import { newCode, roomFromUrl } from './share/wire';

// The app's code is running: index.html's start-up watchdog stands down.
(window as unknown as { __AK_STARTED?: boolean }).__AK_STARTED = true;

// Standalone builds (the preview) run the simulation in the browser; normal builds talk to the server.
// "?local" forces browser mode in a normal build too.
const browserMode = __STANDALONE__ || new URLSearchParams(location.search).has('local');

/** A meeting-room link (?room=…): a one-time guest, no account, the host's map live. */
const room = roomFromUrl();

function guestBoot(code: string) {
  const join = (name: string, preset: string) => {
    let gid = '';
    try {
      gid = sessionStorage.getItem('institute.guest.' + code) ?? '';
    } catch {
      /* private mode */
    }
    if (!gid) {
      gid = newCode();
      try {
        sessionStorage.setItem('institute.guest.' + code, gid);
      } catch {
        /* private mode */
      }
    }
    primeAudio();
    useShare.setState({ role: 'guest', code, me: { gid, name } });
    useCloud.setState({ enabled: false, ready: true });
    const host = new GuestHost(code, gid, name, preset);
    setGuestHost(host);
    connectHost(host);
    joinRoot.unmount();
    mount();
  };
  const el = document.getElementById('root')!;
  document.getElementById('boot-static')?.remove();
  const joinRoot = createRoot(el);
  joinRoot.render(<GuestJoin onJoin={join} />);
}

async function boot() {
  // Browser-run builds (phone app, desktop site) restore the account first, so the engine starts
  // from the newest saved facility on any device.
  if (browserMode) await cloud.prepare();
  const host = browserMode ? new LocalHost() : new RemoteHost();
  connectHost(host);
  if (host instanceof LocalHost) {
    cloud.attach({ world: () => host.sim?.world ?? null, version: () => host.sim?.version ?? 0, saveLocal: () => host.save() });
    window.addEventListener('institute-save-failed', () => useStore.getState().toast('Could not save on this device: its storage is full. Save your map, then delete old saved maps.', 'error'));
    // Switching to another version reloads the app: save first.
    updates.setBeforeSwitch(() => {
      host.save();
      return cloud.syncNow(true);
    });
    useCloud.setState({ enabled: true });
  } else useCloud.setState({ enabled: false, ready: true });
  studio.watchExperiments();
  void updates.init();
  // A meeting room this device was sharing stays open until "Stop sharing".
  resumeSharing();
}
if (room) guestBoot(room);
else {
  void boot();
  mount();
}

// Read-only handles for debugging and the end-to-end checks (renderer state only, never keys).
(window as unknown as { __INSTITUTE__: unknown }).__INSTITUTE__ = { store: useStore, camera: useCamera, studio: useStudio, studioCtl: studio, scene: getScene };

function mount() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// The stronger Kimi model goes to whoever the Director is working with: the selected person,
// anyone the cinematic camera is filming, and anyone in a scene with them.
setFocusSource((id) => {
  const sel = useStore.getState().selection;
  if (sel?.kind === 'character' && sel.id === id) return true;
  const track = useCamera.getState().track;
  return !!track?.ids.includes(id);
});
