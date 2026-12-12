import { useEffect } from 'react';
import { PhaserGame } from '../game/PhaserGame';
import { useCamera } from '../store/camera';
import { useStore, type SectionId } from '../store/store';
import { NavRail, SECTIONS, Ticker, TopBar } from './Chrome';
import { ConfirmHost, Panel, Toasts } from './components/ui';
import { Inspector } from './Inspector';
import { ArchiveSection } from './sections/ArchiveSection';
import { CharactersSection } from './sections/CharactersSection';
import { DirectorSection } from './sections/DirectorSection';
import { FacilitySection } from './sections/FacilitySection';
import { ExperimentsSection } from './sections/ExperimentsSection';
import { StudioSection } from './sections/StudioSection';
import { StudioFrame } from './StudioFrame';
import { useStudio } from '../store/studio';
import { SurveillanceSection } from './sections/SurveillanceSection';
import { SurveillanceWall } from './SurveillanceWall';
import { useSurveillance } from '../store/surveillance';
import { ViewSwitch, cycleBuildingView } from './ViewSwitch';
import { StreamCamView } from './StreamCamView';
import { useStreamCam } from '../store/streamcam';
import { CloudBanners, SignInScreen } from './Account';
import { useCloud } from '../cloud/cloud';
import { SettingsSection } from './sections/SettingsSection';

const TITLES: Record<SectionId, string> = {
  facility: 'Facility',
  characters: 'Characters',
  experiments: 'Experiments',
  surveillance: 'Surveillance',
  archive: 'Incident Archive',
  studio: 'Video Studio',
  director: 'Director Control',
  settings: 'Settings',
};

function SectionBody({ id }: { id: SectionId }) {
  switch (id) {
    case 'facility':
      return <FacilitySection />;
    case 'characters':
      return <CharactersSection />;
    case 'experiments':
      return <ExperimentsSection />;
    case 'surveillance':
      return <SurveillanceSection />;
    case 'archive':
      return <ArchiveSection />;
    case 'studio':
      return <StudioSection />;
    case 'director':
      return <DirectorSection />;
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
  const inStudio = section === 'studio' || recording;
  // The wall is up in the Surveillance section, and while the Studio records a monitor.
  const wallOpen = !!world && (section === 'surveillance' || (inStudio && studioMode === 'surveillance'));
  // The Head Doctor's streaming camera: opened from his room, or chosen as the Studio's source.
  const camOpen = useStreamCam((s) => s.active);
  const needSignIn = useCloud((s) => s.enabled && !s.ready);
  const streamOpen = !!world && !wallOpen && (camOpen || (inStudio && studioMode === 'streamcam'));
  const frameOn = !!world && !wallOpen && !streamOpen && inStudio && (framing || recording);

  useEffect(() => {
    useSurveillance.getState().setOpen(wallOpen);
  }, [wallOpen]);
  useEffect(() => {
    useStudio.setState({ frameActive: frameOn });
  }, [frameOn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Typing in a field should not trigger shortcuts; a focused checkbox or button should not block them.
      const typing = (t.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'range'].includes((t as HTMLInputElement).type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
      if (typing) return;
      if (e.key === ' ') {
        e.preventDefault();
        const s = useStore.getState().world?.settings;
        if (s) void run({ type: 'setPaused', paused: !s.paused });
      } else if ((e.key === 'h' || e.key === 'H') && useCamera.getState().active) {
        const c = useCamera.getState();
        c.set({ hideUi: !c.hideUi });
      } else if (e.key === 'Escape' && useCamera.getState().hideUi) {
        useCamera.getState().set({ hideUi: false });
      } else if (e.key === 'Escape') {
        useStore.getState().select(null);
        useStore.setState({ section: null });
      } else if (e.key === 'v' || e.key === 'V') {
        cycleBuildingView();
      } else if (/^[1-8]$/.test(e.key)) {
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
          <Panel title={TITLES[section]} code={`SECTION ${SECTIONS.findIndex((s) => s.id === section) + 1} OF 8`} onClose={() => setSection(section)}>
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
        <Inspector />
        {!wallOpen && !streamOpen && !(cine && hideUi) && <ViewSwitch shifted={!!section} />}
        {!wallOpen && <div className="hint hide-sm">Drag to pan · scroll to zoom · click a person or room · space to pause</div>}
      </main>
      <Ticker />
      <CloudBanners />
      {needSignIn && <SignInScreen />}
      <Toasts />
      <ConfirmHost />
    </div>
  );
}
