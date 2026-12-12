import { createSeedWorld, displayName, formatSimTime } from '@institute/shared';
import { Simulation } from '@institute/sim';
import { LocalBrain } from '@institute/ai';
const brain = new LocalBrain();
let speech = 0, inc = 0;
const sim = new Simulation(createSeedWorld(), { fallback: brain, brain, onEvent: (e) => { if (e.type==='speech') speech++; if (e.type==='incident') inc++; } });
const t0 = Date.now();
let collisions = 0;
for (let i = 0; i < 14400; i++) { // 24 sim hours
  sim.tick();
  const seen = new Set<string>();
  for (const rt of sim.runtime.values()) { const k = rt.tile.x+','+rt.tile.y; if (seen.has(k)) collisions++; seen.add(k); }
  if (i % 1800 === 0) console.log(formatSimTime(sim.now), sim.activeCharacters().map(c => `${c.firstName}:${c.activity?.kind ?? (c.autonomy==='frozen'?'FROZEN':'-')}`).join(' '));
}
console.log('ms', Date.now()-t0, 'speech', speech, 'incidents', inc, 'collisions', collisions);
const cats: Record<string, number> = {};
for (const i of sim.world.incidents) cats[i.category] = (cats[i.category]??0)+1;
console.log(cats);
for (const i of sim.world.incidents.filter(i=>i.category==='conversation').slice(0,2)) console.log(i.summary, i.dialogue.map(d=>d.text));
for (const c of sim.activeCharacters()) console.log(displayName(c), JSON.stringify(c.needs), c.emotion.mood, c.decisions.filter(d=>!d.accepted).length, 'rejected', c.decisions.find(d=>!d.accepted)?.rejectionReason);
