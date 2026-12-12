/**
 * Character creator and editor, with a live sprite preview (turning through every facing, then
 * walking, sitting and sleeping) and the security-file portrait. Used for new characters, for
 * editing anyone, and for customising the Head Doctor.
 */
import {
  ACCESSORIES,
  BODY_BUILDS,
  CHARACTER_PRESETS,
  CLOTHING_STYLES,
  MASK_STYLES,
  FOOTWEAR,
  displayName,
  FACE_STYLES,
  FACIAL_HAIR,
  HAIR_STYLES,
  PERSONALITY_TRAITS,
  type Character,
  type CharacterAppearance,
  type CharacterDraft,
  type CharacterKind,
} from '@institute/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bodyFrame, CH, CW, characterPreview, drawIsoCharacterSheet, ISO_FACINGS, POSE } from '../game/iso/isoCharacters';
import { makeCustomSprite, readFile } from '../game/art/customSprite';
import { portraitDataUrl } from '../game/art/characterArt';
import { useStore } from '../store/store';
import { ModelPicker } from './components/ModelPicker';
import { SectionTitle } from './components/ui';

const SKINS = ['#f2d3b8', '#e8b98f', '#d19a6c', '#b07a52', '#8a5a3a', '#6a4028', '#4a2c1c'];
const HAIRS = ['#1c1814', '#3a2a1c', '#6a4a2a', '#9a6a3a', '#c8a060', '#e0d0a0', '#a8a8a0', '#e8e4dc', '#8a3a24'];
const CLOTHES = ['#5b6347', '#3a4a5a', '#6a2a24', '#2e3a2e', '#8a8070', '#3a3a3e', '#a8b8c0', '#4a5a7a', '#7a6a3a'];

const DEFAULT_APPEARANCE: CharacterAppearance = {
  skinTone: '#d19a6c',
  hairStyle: 'short',
  hairColor: '#3a2a1c',
  face: 'neutral',
  facialHair: 'none',
  clothing: 'jumpsuit',
  clothingColor: '#5b6347',
  accentColor: '#c8a24a',
  accessories: [],
};

type Form = Required<Pick<CharacterDraft, 'kind' | 'firstName' | 'lastName' | 'age' | 'occupation' | 'background' | 'appearance' | 'personality' | 'ai' | 'autonomy' | 'clearance'>> &
  Pick<CharacterDraft, 'title' | 'subjectNumber' | 'residenceRoomId' | 'workRoomId' | 'genderPresentation'>;

function fromCharacter(c?: Character, preset?: CharacterDraft): Form {
  if (!c && preset) {
    const base = fromCharacter();
    return {
      ...base,
      ...preset,
      appearance: { ...base.appearance, ...preset.appearance, accessories: [...(preset.appearance?.accessories ?? [])] },
      personality: { ...base.personality, ...preset.personality },
      ai: { ...base.ai, ...preset.ai },
      residenceRoomId: preset.kind === 'staff' ? 'res-b' : 'res-a',
    } as Form;
  }
  if (c)
    return {
      kind: c.kind,
      firstName: c.firstName,
      lastName: c.lastName,
      title: c.title,
      subjectNumber: c.subjectNumber,
      age: c.age,
      genderPresentation: c.genderPresentation,
      occupation: c.occupation,
      background: c.background,
      appearance: { ...c.appearance, accessories: [...c.appearance.accessories] },
      personality: { ...c.personality },
      ai: { ...c.ai },
      autonomy: c.autonomy,
      clearance: c.clearance,
      residenceRoomId: c.residenceRoomId,
      workRoomId: c.workRoomId,
    };
  return {
    kind: 'subject',
    firstName: '',
    lastName: '',
    age: 30,
    occupation: 'Test subject',
    background: '',
    appearance: { ...DEFAULT_APPEARANCE },
    personality: { confidence: 50, curiosity: 50, introversion: 50, sociability: 50, empathy: 50, humor: 50, competitiveness: 50, riskTolerance: 50, decisionTendencies: '' },
    ai: { providerId: 'local', modelId: 'local', customInstructions: '', memoryDepth: 8, responseStyle: 'conversational', decisionFrequency: 'normal' },
    autonomy: 'autonomous',
    clearance: 0,
    residenceRoomId: 'res-a',
    workRoomId: undefined,
  };
}

/** A sprite turning and moving through its poses. */

/** The Head Doctor's outfits: MK-Ultra-era institute director, secret-society undertones. */
export const DOCTOR_LOOKS: { name: string; look: Partial<CharacterAppearance> }[] = [
  { name: 'Ceremonial robe', look: { clothing: 'robe', clothingColor: '#1c1a26', accentColor: '#d8b44a', mask: 'eye' } },
  { name: 'Crimson robe', look: { clothing: 'robe', clothingColor: '#4a1418', accentColor: '#d8b44a', mask: 'porcelain' } },
  { name: 'Plague doctor', look: { clothing: 'robe', clothingColor: '#141216', accentColor: '#8a7a5a', mask: 'plague' } },
  { name: 'Lab director', look: { clothing: 'lab-coat', clothingColor: '#e9e4d6', accentColor: '#7a2e2e', mask: 'none' } },
  { name: 'Black suit', look: { clothing: 'suit', clothingColor: '#16161c', accentColor: '#8a1a1a', mask: 'none' } },
  { name: 'Containment', look: { clothing: 'jumpsuit', clothingColor: '#3a4030', accentColor: '#d8b44a', mask: 'gas' } },
];
export function SpritePreview({ a, kind }: { a: CharacterAppearance; kind: CharacterKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawn = useMemo(() => drawIsoCharacterSheet(a, kind), [a, kind]);
  const [custom, setCustom] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!a.spriteUrl) return setCustom(null);
    const img = new Image();
    img.onload = () => setCustom(img);
    img.src = a.spriteUrl;
  }, [a.spriteUrl]);
  const sheet: CanvasImageSource = custom ?? drawn;
  useEffect(() => {
    let t = 0;
    const draw = () => {
      const c = ref.current;
      if (!c) return;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      // Four facings side by side, walking; then sit and sleep.
      const step = Math.floor(t / 4) % 2 ? POSE.stepA : POSE.stepB;
      const scene = Math.floor(t / 24) % 3;
      ISO_FACINGS.forEach((f, i) => {
        const pose = scene === 0 ? step : scene === 1 ? (i % 2 ? POSE.breathe : POSE.stand) : i === 0 ? POSE.sit : i === 1 ? POSE.lie : POSE.stand;
        ctx.drawImage(sheet, pose * CW, ISO_FACINGS.indexOf(f) * CH, CW, CH, i * CW * 2, 0, CW * 2, CH * 2);
      });
      t++;
    };
    draw();
    const id = setInterval(draw, 160);
    return () => clearInterval(id);
  }, [sheet]);
  return <canvas ref={ref} width={CW * 2 * 4} height={CH * 2} className="sprite-preview" aria-label="Sprite preview" />;
}

function Swatches({ list, value, onPick }: { list: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {list.map((c) => (
        <button key={c} className={value === c ? 'on' : ''} style={{ background: c }} onClick={() => onPick(c)} aria-label={c} />
      ))}
      <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label="Custom colour" />
    </div>
  );
}

export function CharacterEditor({ character, preset, onDone }: { character?: Character; preset?: CharacterDraft; onDone: (id?: string) => void }) {
  const world = useStore((s) => s.world)!;
  const run = useStore((s) => s.run);
  const [f, setF] = useState<Form>(() => fromCharacter(character, preset));
  const [picking, setPicking] = useState(false);
  const [spawn, setSpawn] = useState('res-a');
  const isHead = character?.kind === 'director';
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const look = <K extends keyof CharacterAppearance>(k: K, v: CharacterAppearance[K]) => setF((x) => ({ ...x, appearance: { ...x.appearance, [k]: v } }));
  const key = JSON.stringify(f.appearance) + f.kind;
  const rooms = world.facility.rooms;
  const save = async () => {
    const draft: CharacterDraft = { ...f };
    if (character) {
      const r = await run({ type: 'updateCharacter', id: character.id, patch: draft }, `Saved ${f.firstName || 'character'}`);
      if (r.ok) onDone(character.id);
    } else {
      const r = await run({ type: 'createCharacter', draft, roomId: spawn }, `${f.firstName} ${f.lastName} enters the facility`);
      if (r.ok) onDone(r.createdId);
    }
  };
  return (
    <div className="editor">
      <div className="preview-row">
        <img className="portrait lg" src={portraitDataUrl(f.appearance, f.kind, key)} alt="" />
        <SpritePreview a={f.appearance} kind={f.kind} />
      </div>

      <div className="btn-row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={() => setPicking((p) => !p)}>
          {picking ? 'Close the gallery' : 'Pick a look from the gallery'}
        </button>
      </div>
      {picking && (
        <LookGallery
          onPick={(d) => {
            setF((x) => ({ ...x, appearance: { ...x.appearance, ...d.appearance!, accessories: [...(d.appearance?.accessories ?? [])], spriteUrl: undefined, portraitUrl: undefined } }));
            setPicking(false);
          }}
        />
      )}

      <SectionTitle>Identity</SectionTitle>
      {!isHead && (
        <div className="btn-row" style={{ marginBottom: 6 }}>
          {(['subject', 'staff'] as const).map((k) => (
            <button key={k} className={`btn ${f.kind === k ? 'on' : ''}`} onClick={() => set('kind', k)}>
              {k === 'subject' ? 'Subject' : 'Staff'}
            </button>
          ))}
        </div>
      )}
      <div className="grid2">
        <label className="field">
          <span>First name</span>
          <input className="text" value={f.firstName} onChange={(e) => set('firstName', e.target.value)} />
        </label>
        <label className="field">
          <span>Last name</span>
          <input className="text" value={f.lastName} onChange={(e) => set('lastName', e.target.value)} />
        </label>
        {f.kind !== 'subject' && (
          <label className="field">
            <span>Title</span>
            <input className="text" value={f.title ?? ''} placeholder="Dr." onChange={(e) => set('title', e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>Age</span>
          <input type="number" min={16} max={95} value={f.age} onChange={(e) => set('age', Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Occupation</span>
          <input className="text" value={f.occupation} onChange={(e) => set('occupation', e.target.value)} />
        </label>
        <label className="field">
          <span>Clearance</span>
          <select value={f.clearance} onChange={(e) => set('clearance', Number(e.target.value) as Form['clearance'])}>
            {[0, 1, 2, 3].map((n) => (
              <option key={n} value={n}>
                L{n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Bio</span>
        <textarea rows={3} value={f.background} placeholder="Who they are, what they remember, what they hide." onChange={(e) => set('background', e.target.value)} />
      </label>

      <SectionTitle>Appearance</SectionTitle>
      {(isHead || f.kind === 'director') && (
        <>
          <p className="muted small">The Head Doctor's looks. Pick one, then fine-tune below.</p>
          <div className="btn-row">
            {DOCTOR_LOOKS.map((l) => (
              <button key={l.name} className="btn" onClick={() => setF((x) => ({ ...x, appearance: { ...x.appearance, ...l.look } }))}>
                {l.name}
              </button>
            ))}
          </div>
        </>
      )}
      <CustomImages a={f.appearance} onChange={(patch) => setF((x) => ({ ...x, appearance: { ...x.appearance, ...patch } }))} />
      <div className="grid2">
        <label className="field">
          <span>Body</span>
          <select value={f.appearance.frame ?? bodyFrame(f.appearance)} onChange={(e) => look('frame', e.target.value as CharacterAppearance['frame'])}>
            <option value="masculine">Masculine</option>
            <option value="feminine">Feminine</option>
          </select>
        </label>
        <label className="field">
          <span>Build</span>
          <select value={f.appearance.build ?? 'average'} onChange={(e) => look('build', e.target.value as CharacterAppearance['build'])}>
            {BODY_BUILDS.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Footwear</span>
          <select value={f.appearance.shoes ?? ''} onChange={(e) => look('shoes', (e.target.value || undefined) as CharacterAppearance['shoes'])}>
            <option value="">Goes with the outfit</option>
            {FOOTWEAR.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Skin</span>
        <Swatches list={SKINS} value={f.appearance.skinTone} onPick={(c) => look('skinTone', c)} />
      </label>
      <div className="grid2">
        <label className="field">
          <span>Hair</span>
          <select value={f.appearance.hairStyle} onChange={(e) => look('hairStyle', e.target.value as CharacterAppearance['hairStyle'])}>
            {HAIR_STYLES.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Face</span>
          <select value={f.appearance.face} onChange={(e) => look('face', e.target.value as CharacterAppearance['face'])}>
            {FACE_STYLES.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Facial hair</span>
          <select value={f.appearance.facialHair} onChange={(e) => look('facialHair', e.target.value as CharacterAppearance['facialHair'])}>
            {FACIAL_HAIR.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Mask</span>
          <select value={f.appearance.mask ?? 'none'} onChange={(e) => look('mask', e.target.value as CharacterAppearance['mask'])}>
            {MASK_STYLES.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Clothing</span>
          <select value={f.appearance.clothing} onChange={(e) => look('clothing', e.target.value as CharacterAppearance['clothing'])}>
            {CLOTHING_STYLES.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Hair colour</span>
        <Swatches list={HAIRS} value={f.appearance.hairColor} onPick={(c) => look('hairColor', c)} />
      </label>
      <label className="field">
        <span>Clothing colour</span>
        <Swatches list={CLOTHES} value={f.appearance.clothingColor} onPick={(c) => look('clothingColor', c)} />
      </label>
      <label className="field">
        <span>Shirt colour (under a coat or overalls)</span>
        <Swatches list={['#3a3d44', '#e8e6e0', '#b9c9d8', '#c8b89a', '#5a2a2a', '#2a2a2a']} value={f.appearance.shirtColor ?? '#3a3d44'} onPick={(c) => look('shirtColor', c)} />
      </label>
      <label className="field">
        <span>Trousers colour</span>
        <Swatches list={['#2f3034', '#3a4a6a', '#4a4238', '#56603f', '#1e1e22', '#8a8070']} value={f.appearance.pantsColor ?? '#2f3034'} onPick={(c) => look('pantsColor', c)} />
      </label>
      <label className="field">
        <span>Accent colour</span>
        <Swatches list={['#c8a24a', '#7a2e24', '#3a6a8a', '#5a8a3a', '#e8e4d8', '#2a2a2a']} value={f.appearance.accentColor} onPick={(c) => look('accentColor', c)} />
      </label>
      <div className="btn-row">
        {ACCESSORIES.map((x) => {
          const on = f.appearance.accessories.includes(x);
          return (
            <button key={x} className={`btn ${on ? 'on' : ''}`} onClick={() => look('accessories', on ? f.appearance.accessories.filter((y) => y !== x) : [...f.appearance.accessories, x])}>
              {x}
            </button>
          );
        })}
      </div>

      <SectionTitle>Personality</SectionTitle>
      <div className="sliders">
        {PERSONALITY_TRAITS.map((t) => (
          <label key={t} className="slider">
            <span>{t.replace(/([A-Z])/g, ' $1').toLowerCase()}</span>
            <input type="range" min={0} max={100} value={(f.personality as unknown as Record<string, number>)[t]} onChange={(e) => set('personality', { ...f.personality, [t]: Number(e.target.value) })} />
            <b className="mono">{(f.personality as unknown as Record<string, number>)[t]}</b>
          </label>
        ))}
      </div>
      <label className="field">
        <span>How they make decisions</span>
        <textarea rows={2} value={f.personality.decisionTendencies} onChange={(e) => set('personality', { ...f.personality, decisionTendencies: e.target.value })} />
      </label>

      <SectionTitle>Mind and life</SectionTitle>
      <ModelPicker providerId={f.ai.providerId} modelId={f.ai.modelId} onChange={(providerId, modelId) => set('ai', { ...f.ai, providerId, modelId })} />
      <label className="field">
        <span>Director's notes for the AI</span>
        <textarea rows={2} value={f.ai.customInstructions} placeholder="e.g. Secretly distrusts the Head Doctor." onChange={(e) => set('ai', { ...f.ai, customInstructions: e.target.value })} />
      </label>
      <div className="grid2">
        <label className="field">
          <span>Sleeps in</span>
          <select value={f.residenceRoomId ?? ''} onChange={(e) => set('residenceRoomId', e.target.value || undefined)}>
            <option value="">Nowhere set</option>
            {rooms
              .filter((r) => r.purposes.includes('sleep'))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>Works in</span>
          <select value={f.workRoomId ?? ''} onChange={(e) => set('workRoomId', e.target.value || undefined)}>
            <option value="">Nowhere set</option>
            {rooms
              .filter((r) => !r.outdoor)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </label>
        {!character && (
          <label className="field">
            <span>Enters in</span>
            <select value={spawn} onChange={(e) => setSpawn(e.target.value)}>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn primary" disabled={!f.firstName.trim() || !f.lastName.trim()} onClick={() => void save()}>
          {character ? `Save ${isHead ? 'the Head Doctor' : displayName(character)}` : 'Create and place in the facility'}
        </button>
        <button className="btn" onClick={() => onDone()}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The character gallery: one doctor and twenty-five others. */
export function LookGallery({ onPick, withNames }: { onPick: (d: CharacterDraft, id: string) => void; withNames?: boolean }) {
  return (
    <div className="look-gallery">
      {CHARACTER_PRESETS.map((p) => (
        <button key={p.id} onClick={() => onPick(p.draft, p.id)} title={p.label}>
          <img src={characterPreview(p.draft.appearance!, p.draft.kind ?? 'subject', 'down', 0, 2)} alt="" />
          <span className="name">{withNames ? `${p.draft.title ? p.draft.title + ' ' : ''}${p.draft.firstName} ${p.draft.lastName}` : p.label}</span>
          {withNames && <span className="sub">{p.draft.occupation}</span>}
        </button>
      ))}
    </div>
  );
}

/** Upload your own sprite (any picture of a character) and, optionally, a portrait. */
function CustomImages({ a, onChange }: { a: CharacterAppearance; onChange: (patch: Partial<CharacterAppearance>) => void }) {
  const [removeBg, setRemoveBg] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const upload = async (file: File | undefined, kind: 'sprite' | 'portrait') => {
    if (!file) return;
    setErr('');
    setBusy(true);
    try {
      const src = await readFile(file);
      const made = await makeCustomSprite(src, { removeBg });
      if (kind === 'sprite') onChange({ spriteUrl: made.sheet, portraitUrl: a.portraitUrl && !a.spriteUrl ? a.portraitUrl : made.portrait });
      else onChange({ portraitUrl: made.portrait });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="custom-images">
      <div className="btn-row" style={{ alignItems: 'center' }}>
        <label className="btn">
          {a.spriteUrl ? 'Replace custom sprite' : 'Upload a custom sprite'}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void upload(e.target.files?.[0], 'sprite')} />
        </label>
        <label className="btn">
          {a.portraitUrl ? 'Replace portrait' : 'Upload a portrait'}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void upload(e.target.files?.[0], 'portrait')} />
        </label>
        {(a.spriteUrl || a.portraitUrl) && (
          <button className="btn" onClick={() => onChange({ spriteUrl: undefined, portraitUrl: undefined })}>
            Use the drawn sprite
          </button>
        )}
      </div>
      <label className="toggle" style={{ marginTop: 6 }}>
        <span className="grow">
          Remove a plain background
          <span className="sub">For pictures on a solid colour. A transparent PNG of a full figure (head to feet) works best.</span>
        </span>
        <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} />
      </label>
      {busy && <p className="small muted">Making the sprite…</p>}
      {err && <p className="small warn">{err}</p>}
      {a.spriteUrl && <p className="small muted">Custom sprite in use. The options below still set the colours of the drawn sprite if you go back to it.</p>}
    </div>
  );
}
