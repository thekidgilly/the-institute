import { blankFacility, TILE, type Facility, type FacilityObject, type RoomTheme, type RoomPurpose } from '@institute/shared';
import plan from './biodomePlan.json';

export const BIODOME_NAME = 'Biodome Research Complex';
const margin = 4;
const width = plan.walk[0].length;
const height = plan.walk.length;
type District = [string, number, number, number, number, RoomTheme, RoomPurpose[]];
const districts: District[] = [
  ['Command and observation',24,8,42,10,'command',['command','observe']],
  ['Desert biome',8,15,21,16,'garden',['observe','experiment']],
  ['Marsh wetland',62,15,17,16,'garden',['observe','experiment']],
  ['Tropical rainforest',25,19,40,33,'garden',['observe','experiment']],
  ['Hydroponics farm',5,33,17,21,'garden',['work','experiment']],
  ['Orchard garden',66,33,16,21,'garden',['work','observe']],
  ['Social common',28,54,33,14,'cafeteria',['social','eat']],
  ['Life support and utilities',4,58,23,16,'medical',['work']],
  ['Workshop and construction',62,58,20,16,'simulation-lab',['work']],
];

export function biodomeFacility(): Facility {
  const f = blankFacility(width + 2 * margin,height + 2 * margin,'void');
  const floor=f.floors[0];
  const finish=floor.finish=Array<string>(floor.tiles.length).fill('');
  const at=(x:number,y:number)=>(y+margin)*floor.width+x+margin;
  const corridor='bd-promenade';
  floor.name=BIODOME_NAME;
  f.hallways=[{id:corridor,name:'Glasshouse promenade',floorId:floor.id,rects:[],lights:[]}];
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const i=at(x,y);
    const open=plan.walk[y][x]==='1';
    floor.tiles[i]=open?TILE.FLOOR:TILE.ROCK;
    floor.areas[i]=open?corridor:'';
    finish[i]='bd-floor-'+(y*width+x);
  }
  for(const [name,x,y,w,h,theme,purposes] of districts){
    const id='bd-room-'+f.rooms.length;
    f.rooms.push({id,name,code:'BD-'+f.rooms.length,floorId:floor.id,theme,purposes,
      bounds:{x:x+margin,y:y+margin,w,h},manualWalls:true,description:name,accessLevel:0,
      capacity:Math.max(2,Math.floor(w*h/10)),lights:[{x:x+margin+w/2,y:y+margin+h/2,radius:8,color:0xffe1af,intensity:0.45}]});
    for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)if(floor.tiles[at(xx,yy)]===TILE.FLOOR)floor.areas[at(xx,yy)]=id;
  }
  for(let y=0;y<height;y++){
    let start=-1;
    for(let x=0;x<=width;x++){
      if(x<width&&floor.areas[at(x,y)]===corridor){if(start<0)start=x;}
      else if(start>=0){f.hallways[0].rects.push({x:margin+start,y:margin+y,w:x-start,h:1});start=-1;}
    }
  }
  f.objects=plan.parts.map((p):FacilityObject=>{
    const dx=p.x+margin,dy=p.y+margin;
    const room=f.rooms.find(r=>!r.outdoor && dx>=r.bounds.x && dx<r.bounds.x+r.bounds.w && dy>=r.bounds.y && dy<r.bounds.y+r.bounds.h);
    return {id:p.sprite,sprite:p.sprite,label:p.label,type:'prop',floorId:floor.id,roomId:room?.id??corridor,x:dx,y:dy,w:p.w,h:p.h,
      blocking:p.blocking,spots:p.spot?[{tile:{x:p.spot[0]+margin,y:p.spot[1]+margin},facing:'up',activities:/bench|table/i.test(p.label)&&p.label.startsWith('Commons')?['rest','socialize']:['work','observe']}]:[]};
  });
  const gate=(id:string,x:number,y:number,w:number,areaA:string)=>{
    const tiles=Array.from({length:w},(_,i)=>({x:x+margin+i,y:y+margin}));
    for(const t of tiles){floor.tiles[t.y*floor.width+t.x]=TILE.DOOR;floor.areas[t.y*floor.width+t.x]=id;}
    f.doors.push({id,tiles,floorId:floor.id,areaA,areaB:corridor,orientation:'horizontal',accessLevel:0,locked:false,kind:'gilded'});
  };
  gate('bd-entrance',43,81,3,corridor);
  gate('bd-west-service',20,75,2,'bd-room-8');
  gate('bd-east-service',66,75,2,'bd-room-9');
  f.cameras[0]={...f.cameras[0],name:'CAM 01 · RAINFOREST',roomId:'bd-room-4',center:{x:margin+45,y:margin+41}};
  return f;
}
