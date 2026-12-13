import { useEffect } from 'react';
import { PhaserGame } from '../game/PhaserGame';
import { useCamera } from '../store/camera';
import { useStore, type SectionId } from '../store/store';
import { NavRail, SECTIONS, Ticker, TopBar } from './Chrome';
import { ConfirmHost, Panel, Toasts } from './components/ui';
import { Inspector } from './Inspector';
import { LogSection } from './sections/LogSection';
import { CharactersSection } from './sections/CharactersSection';
import { FacilitySection } from './sections/FacilitySection';
import { ExperimentsSection } from './sections/ExperimentsSection';
import { CommandCenterSection } from './sections/CommandCenterSection';
import { useCommand } from '../store/command';
import { LibrarySection, useEditorKeys } from './sections/LibrarySection';
import { DoorPanel, ItemPanel, PlaceBar } from './ItemPanel';
import { useEditor } from '../store/editor';
import { StudioFrame } from './StudioFrame';
import { useStudio } from '../store/studio';
import { SurveillanceWall } from './SurveillanceWall';
import { useSurveillance } from '../store/surveillance';
import { StreamCamView } from './StreamCamView';
import { useStreamCam } from '../store/streamcam';
import { CloudBanners, SignInScreen } from './Account';
import { WatchHud } from './MapOverlays';
import { BootScreen } from './BootScreen';
import { useCloud } from '../cloud/cloud';
import { SettingsSection } from './sections/SettingsSection';

const TITLES: Record<SectionId, string> = {
  facility: 'Facility',
  people: 'Character',
  experiments: 'Experiments',
  cameras: 'Command Center',
  log: 'Log',
  editor: 'Library',
  settings: 'Settings',
};

function SectionBody({ id }: { id: SectionId }) {
  switch (id) {
    case 'facility':
      return <FacilitySection />;
    case 'people':
      return <CharactersSection />;
    case 'experiments':
      return <ExperimentsSection />;
    case 'cameras':
      return <CommandCenterSection />;
    case 'log':
      return <LogSection />;
    case 'editor':
      return <LibrarySection />;
    case 'settings':
      return <SettingsSection />;
  }
}

export function App() {
  const section = useStore((s) => s.section);
  const setSection = useStore((s) => s.setSection);
  const world = useStore((s) => s.world);
  const connection = useStore((s) => s.connection);
  const detail = useStore((s) => s.connectionDetail);
  const run = useStore((s) => s.run);
  const cine = useCamera((s) => s.active);
  const hideUi = useCamera((s) => s.hideUi);
  const letterbox = useCamera((s) => s.letterbox);
  const selection = useStore((s) => s.selection);
  const studioMode = useStudio((s) => s.settings.mode);
  const studioStatus = useStudio((s) => s.status);
  const framing = useStudio((s) => s.settings.framing);
  const recording = studioStatus !== 'idle';
  const studioTab = useStudio((s) => s.tab);
  const commandTab = useCommand((s) => s.tab);
  // The cameras live in the Command Center's Cameras tab.
  const camerasOpen = section === 'cameras' && commandTab === 'cameras';
  const inStudio = (camerasOpen && studioTab !== 'monitors') || recording;
  // The wall is up in the Surveillance section, and while the Studio records a monitor.
  // The monitor wall is up on the Monitors tab, and while the Studio records (or is set to record) a monitor.
  const wallOpen = !!world && ((camerasOpen && (studioTab === 'monitors' || studioMode === 'surveillance')) || (recording && studioMode === 'surveillance'));
  // The Head Doctor's streaming camera: opened from his room, or chosen as the Studio's source.
  const camOpen = useStreamCam((s) => s.active);
  const needSignIn = useCloud((s) => s.enabled && !s.ready);
  const streamOpen = !!world && !wallOpen && (camOpen || (inStudio && studioMode === 'streamcam'));
  const frameOn = !!world && !wallOpen && !streamOpen && inStudio && (framing || recording);

  const itemSelected = useEditor((s) => !!s.selectedId);
  const doorSelected = useEditor((s) => !!s.doorId && s.tool === 'select');
  const replacing = useEditor((s) => s.replacing);
  useEditorKeys();
  // Map editing (tap a piece, place from the Library) pauses while a camera view owns the screen.
  const editable = !wallOpen && !streamOpen && !cine;
  useEffect(() => {
    useEditor.getState().setActive(editable);
  }, [editable]);
  // Tapping a person or room closes a piece's settings; leaving the Library ends a replace.
  useEffect(() => {
    if (selection) useEditor.getState().select(null);
  }, [selection]);
  useEffect(() => {
    if (section !== 'editor') useEditor.getState().setReplacing(false);
  }, [section]);
  useEffect(() => {
    useSurveillance.getState().setOpen(wallOpen);
  }, [wallOpen]);
  useEffect(() => {
    useStudio.setState({ frameActive: frameOn });
  }, [frameOn]);

  // Time always runs at normal speed (the speed and pause controls are gone): settle older saves.
  useEffect(() => {
    const settle = () => {
      const s = useStore.getState().world?.settings;
      if (!s) return false;
      if (s.paused) void run({ type: 'setPaused', paused: false });
      if (s.speed !== 1) void run({ type: 'setSpeed', speed: 1 });
      return true;
    };
    if (settle()) return;
    const stop = useStore.subscribe((st) => {
      if (st.world && settle()) stop();
    });
    return stop;
  }, [run]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Typing in a field should not trigger shortcuts; a focused checkbox or button should not block them.
      const typing = (t.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'range'].includes((t as HTMLInputElement).type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
      if (typing) return;
      if ((e.key === 'h' || e.key === 'H') && useCamera.getState().active) {
        const c = useCamera.getState();
        c.set({ hideUi: !c.hideUi });
      } else if (e.key === 'Escape' && useCamera.getState().hideUi) {
        useCamera.getState().set({ hideUi: false });
      } else if (e.key === 'Escape') {
        useStore.getState().select(null);
        useStore.setState({ section: null });
      } else if (new RegExp(`^[1-${SECTIONS.length}]$`).test(e.key)) {
        setSection(SECTIONS[Number(e.key) - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run, setSection]);

  return (
    <div className={`app ${cine && hideUi ? 'ui-hidden' : ''}`}>
      <TopBar />
      <NavRail />
      <main className="stage">
        <PhaserGame />
        <div className="hud" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <span className="feed">
            <b>●</b>Level B-3 · Live feed
          </span>
        </div>
        {!world && <div className="loading">{connection === 'offline' ? 'Waiting for the Institute server…' : 'Establishing link to Level B-3…'}</div>}
        {connection === 'offline' && <div className="banner">{detail ?? 'Connection lost.'}</div>}
        {section && (
          <Panel title={TITLES[section]} code={section === 'people' ? 'NEW OR EDITED CHARACTER' : `SECTION ${SECTIONS.findIndex((s) => s.id === section) + 1} OF ${SECTIONS.length}`} onClose={() => setSection(section)}>
            <SectionBody id={section} />
          </Panel>
        )}
        {wallOpen && <SurveillanceWall withInspector={!!selection} />}
        {streamOpen && <StreamCamView left={!!section && !(cine && hideUi)} right={!!selection && !(cine && hideUi)} />}
        {frameOn && <StudioFrame left={!!section && !(cine && hideUi)} right={!!selection && !(cine && hideUi)} />}
        {cine && letterbox && !wallOpen && !frameOn && <div className="letterbox" aria-hidden="true" />}
        {cine && !wallOpen && (
          <div className="cine-tag" aria-hidden="true">
            <b>●</b>CINEMATIC CAMERA
          </div>
        )}
        {cine && hideUi && (
          <button className="btn ui-restore" onClick={() => useCamera.getState().set({ hideUi: false })}>
            Show interface
          </button>
        )}
        {!wallOpen && !streamOpen && !(cine && hideUi) && <WatchHud />}
        {doorSelected && !selection ? <DoorPanel /> : itemSelected && !selection ? !(replacing && section === 'editor') && <ItemPanel /> : <Inspector />}
        {!wallOpen && !streamOpen && <PlaceBar />}
        {!wallOpen && <div className="hint hide-sm">Drag to pan · scroll to zoom · click a person or room · space to pause</div>}
      </main>
      <Ticker />
      <CloudBanners />
      {needSignIn && <SignInScreen />}
      <BootScreen />
      <Toasts />
      <ConfirmHost />
    </div>
  );
}
