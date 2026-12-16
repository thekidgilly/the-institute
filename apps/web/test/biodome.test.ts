import { describe, it, expect } from 'vitest';
import { biodomeFacility } from '../src/maps/biodome';
import { packFacility, unpackFacility } from '../src/store/packing';
import { makeSim, byName } from '../../../packages/sim/test/helpers';
import { NavGrid } from '../../../packages/sim/src/grid';

describe('Biodome Research Complex', () => {
  it('reopens with every district and operating position accessible from the main entrance', () => {
    const original = biodomeFacility();
    const f = unpackFacility(packFacility(original));
    expect(f).toEqual(original);
    const grid = new NavGrid(f.floors[0],f);
    const start = { x:48,y:91 };
    const path = (p:{x:number;y:number}) => grid.findPath(start,p,{clearance:0,maxExpand:6000});
    for(const o of f.objects) for(const spot of o.spots) expect(path(spot.tile),o.label).not.toBeNull();
    for(const room of f.rooms.filter(r=>!r.outdoor)){
      const {x,y,w,h}=room.bounds;
      let count=0;
      for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++) if(grid.isWalkable(xx,yy)){
        expect(path({x:xx,y:yy}),room.name).not.toBeNull();count++;
      }
      expect(count).toBeGreaterThan(0);
    }
    for(const door of f.doors)for(const tile of door.tiles)expect(path(tile)).not.toBeNull();
    expect(grid.isWalkable(49,42)).toBe(false);
  });
  it('moves two actual characters through the crossing and on to workstations', () => {
    const {sim}=makeSim();
    expect(sim.apply({type:'editFacility',edit:{op:'replace',label:'Biodome',facility:biodomeFacility()}}).ok).toBe(true);
    const people=[byName(sim,'Walter'),byName(sim,'June')];
    const start=[{x:42,y:44},{x:55,y:45}];
    const goals=[{x:55,y:44},{x:42,y:45}];
    people.forEach((c,i)=>{
      sim.apply({type:'setAutonomy',id:c.id,mode:'controlled'});
      expect(sim.apply({type:'teleport',id:c.id,tile:start[i]}).ok).toBe(true);
    });
    for(const targets of [goals,[{x:76,y:75},{x:20,y:75}]]){
      people.forEach((c,i)=>expect(sim.apply({type:'moveTo',id:c.id,tile:targets[i]}).ok).toBe(true));
      for(let i=0;i<1600;i++){
        sim.tick();
        const pos=people.map(c=>sim.runtime.get(c.id)!.tile);
        expect(pos[0]).not.toEqual(pos[1]);
        if(pos.every((p,j)=>p.x===targets[j].x&&p.y===targets[j].y))break;
      }
      people.forEach((c,i)=>expect(sim.runtime.get(c.id)!.tile).toEqual(targets[i]));
    }
  });
});
