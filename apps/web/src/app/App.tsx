import { EditDock } from './EditDock';
import { ChatBox, MeetingEnded } from './MeetingRoom';
import { useShare } from '../share/store';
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
import { ProctorSection } from './sections/ProctorSection';
import { CommandCenterSection } from './sections/CommandCenterSection';
import { useCommand } from '../store/command';
import { LibrarySection, useEditorKeys } from './sections/LibrarySection';
import { DoorPanel, ItemPanel, PlaceBar, WindowPanel } from './ItemPanel';
import { useEditor } from '../store/editor';
import { StudioFrame } from './StudioFrame';
import { useStudio } from '../store/studio';
import { CloudBanners, SignInScreen } from './Account';
import { WatchHud } from './MapOverlays';
import { BootScreen } from './BootScreen';
import { RunDocumentView } from './RunDocumentView';
import { startReportWriter } from '../proctor/report';
import { useCloud } from '../cloud/cloud';
import { SettingsSection } from './sections/SettingsSection';

const TITLES: Record<SectionId, string> = {
  facility: 'Facility',
  people: 'Character',
  proctor: 'Proctor',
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
    case 'proctor':
      return <ProctorSection />;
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
  const guest = useShare((s) => s.role === 'guest');
  const studioStatus = useStudio((s) => s.status);
  const framing = useStudio((s) => s.settings.framing);
  const recording = studioStatus !== 'idle';
  const commandTab = useCommand((s) => s.tab);
  // The cameras live in the Command Center's Cameras tab.
  const camerasOpen = section === 'cameras' && commandTab === 'cameras';
  const inStudio = camerasOpen || recording;
  const wallOpen = false;
  // The Head Doctor's streaming camera: opened from his room, or chosen as the Studio's source.
  const needSignIn = useCloud((s) => s.enabled && !s.ready);
  const streamOpen = false;
  const frameOn = !!world && !wallOpen && !streamOpen && inStudio && (framing || recording);

  const itemSelected = useEditor((s) => !!s.selectedId);
  const itemSheet = useEditor((s) => s.itemSheet);
  const doorSelected = useEditor((s) => !!s.doorId && s.tool === 'select' && s.doorSheet);
  const windowSelected = useEditor((s) => !!s.windowId && s.tool === 'select' && s.windowSheet);
  const replacing = useEditor((s) => s.replacing);
  useEditorKeys();
  // Every run that finishes from now on gets its report document written.
  useEffect(() => {
    if (!guest) startReportWriter();
  }, [guest]);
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
    <div className={`app ${cine && hideUi ? 'ui-hidden' : ''} ${guest ? 'guest' : ''}`}>
      {!guest && <TopBar />}
      {!guest && <NavRail />}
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
        {!guest && section && (
          <Panel title={TITLES[section]} code={section === 'people' ? 'NEW OR EDITED CHARACTER' : section === 'experiments' ? 'FROM PROCTOR' : `SECTION ${SECTIONS.findIndex((s) => s.id === section) + 1} OF ${SECTIONS.length}`} onClose={() => setSection(section)}>
            <SectionBody id={section} />
          </Panel>
        )}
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
        {!wallOpen && !streamOpen && !cine && <EditDock />}
        {!guest && (doorSelected && !selection ? <DoorPanel /> : windowSelected && !selection ? <WindowPanel /> : itemSelected && !selection ? itemSheet && !(replacing && section === 'editor') && <ItemPanel /> : <Inspector />)}
        {!guest && !wallOpen && !streamOpen && <PlaceBar />}
        <ChatBox />
        {!wallOpen && <div className="hint hide-sm">Drag to pan · scroll to zoom · click a person or room · space to pause</div>}
      </main>
      {!guest && <Ticker />}
      {!guest && <CloudBanners />}
      <MeetingEnded />
      {needSignIn && <SignInScreen />}
      <BootScreen />
      {!guest && <RunDocumentView />}
      <Toasts />
      <ConfirmHost />
    </div>
  );
}
