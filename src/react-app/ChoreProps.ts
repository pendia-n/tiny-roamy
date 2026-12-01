import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Cleanup, Food } from '../chore-presets';

type Swatch = [string,string,string];
type Shape = { length:number; radius:number[]; colors:Swatch; face:string; core:string; bend?:number };
const shapes: Record<Food,Shape> = {
 apple:{length:.37,radius:[.006,.082,.141,.174,.192,.204,.188,.169,.107,.005],colors:['#bc322b','#860e22','#ef7444'],face:'#ffe4b2',core:'#b57b4a'},
 pear:{length:.48,radius:[.002,.079,.157,.181,.172,.143,.105,.061,.045,.004],colors:['#b8ba55','#6c8139','#e4d27c'],face:'#fff1bc',core:'#9a7656'},
 peach:{length:.34,radius:[.001,.115,.159,.178,.185,.189,.174,.148,.104,.001],colors:['#e27647','#a93c4d','#f6af65'],face:'#f9ba6b',core:'#a35842'},
 banana:{length:.48,radius:[.009,.028,.052,.059,.067,.068,.061,.047,.03,.008], colors:['#efc646','#bf8d27','#fbe683'],face:'#fff4bb',core:'#bd8c53',bend:.13},
 cake:{length:.40,radius:[.135,.139,.142,.144,.146,.146,.146,.145,.143,.14],colors:['#e4b773','#c48652','#fff1d2'],face:'#f2c184',core:'#a95d39'},
 cucumber:{length:.48,radius:[.016,.047,.073,.081,.082,.084,.085,.081,.076,.031],colors:['#51723b','#26492b','#91ac42'],face:'#cfe29a',core:'#f5edbd'},
 cheese:{length:.38,radius:[.122,.132,.138,.141,.143,.144,.147,.147,.149,.143],colors:['#e9ad45','#b97431','#ffcf69'],face:'#ffdc80',core:'#c89540'},
 kiwi:{length:.31,radius:[.004,.068,.109,.137,.151,.149,.143,.123,.093,.003],colors:['#866041','#5d3c25','#c28e63'],face:'#83b743',core:'#e2da9b'},
 tomato:{length:.30,radius:[.002,.11,.16,.18,.194,.194,.186,.166,.11,.002],colors:['#d9432c','#a72d27','#ef7644'],face:'#e95b42',core:'#f0b374'},
 carrot:{length:.49,radius:[.005,.014,.026,.037,.057,.068,.078,.096,.107,.06],colors:['#e98b32','#b85b28','#f7a543'],face:'#f0a343',core:'#e07a31'},
};
const cuts=[0,.17,.34,.51,.68,1];
const seedValue=(seed:number)=>((Math.imul(seed+105,0x45d9f3b)>>>0)%10001)/10001;
function palette(color:T.ColorRepresentation,roughness=.65,metalness=0) {
 return new T.MeshStandardMaterial({color,roughness,metalness});
}
function mapPaint(size:number,painter:(ctx:CanvasRenderingContext2D)=>void) {
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 const context=canvas.getContext('2d')!;
 painter(context);
 const texture=new T.CanvasTexture(canvas);
 texture.colorSpace=T.SRGBColorSpace;
 return texture;
}
function ellipse(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,c:string,turn=0) {
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,turn,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
}

export function grainTexture(seed:number,fabric=false) {
 return mapPaint(256,ctx=>{
  ctx.fillStyle=fabric?'#ffedd5':'#eec78f';ctx.fillRect(0,0,256,256);
  if(fabric){
   for(let i=0;i<256;i+=4){
    ctx.fillStyle=i%12?'#fff9ec70':'#b38b7370';
    ctx.fillRect(i,0,1.3,256);ctx.fillRect(0,i,256,1);
   }
  }else{
   for(let i=0;i<122;i++){
    const v=seedValue(i+seed), y=i*2.15;
    ctx.strokeStyle=i%9===0?'#97633955':'#a6744826';
    ctx.lineWidth=.2+v*1.6;ctx.beginPath();ctx.moveTo(0,y);
    ctx.bezierCurveTo(63,y-v*15,135,y+v*20,256,y);ctx.stroke();
   }
  }
  for(let i=0;i<1400;i++){
   ctx.fillStyle=i%3?'#61452d14':'#ffffff41';
   ctx.fillRect(seedValue(seed+i*11)*256,seedValue(seed+i*37)*256,1,1);
  }
 });
}
function cutPaint(food: Food,shape:Shape) {
 return mapPaint(160,ctx=>{
  ctx.fillStyle=shape.face;ctx.fillRect(0,0,160,160);
  const scatter=(n:number,c:string)=>{
   for(let i=0;i<n;i++)ellipse(ctx,seedValue(i*13)*160,seedValue(i*29)*160,1+i%3,.9,c);
  };
  if(food==='cake'){
   ctx.fillStyle='#fff4cc';ctx.fillRect(0,48,160,13);ctx.fillRect(0,93,160,17);
   ctx.fillStyle='#b86650';ctx.fillRect(0,66,160,5);
   scatter(180,'#a273444e');
  }else if(food==='cheese'){
   scatter(120,'#deb04255');
  }else if(food==='tomato'){
   for(let i=0;i<5;i++){
    const a=i*1.256;
    ellipse(ctx,80+Math.cos(a)*39,80+Math.sin(a)*39,19,14,'#dc503b',a);
    for(let j=0;j<7;j++){
     ellipse(ctx,80+Math.cos(a)*39+(seedValue(j*34+i)-.5)*24,80+Math.sin(a)*39+(seedValue(j*8)-.5)*20,3.8,1.8,'#fbd575',a+j*.24);
    }
   }
  }else{
   ellipse(ctx,80,80,food==='carrot'?38:24,food==='carrot'?38:24,shape.core);
   for(let i=0;i<(food==='kiwi'?44:food==='cucumber'?27:8);i++){
    const a=i*2.399,r=(food==='kiwi'?28:9)+seedValue(i*18)*(food==='carrot'?21:28);
    ellipse(ctx,80+Math.cos(a)*r,80+Math.sin(a)*r,food==='kiwi'?3.1:4.7,1.25,food==='kiwi'?'#27211b':'#f9edb7',a);
   }
  }
 });
}
export function foodModel(name:Food,seed:number) {
 const spec=shapes[name];
 const root=new T.Group();
 const skinTexture = mapPaint(128,ctx=>{
  const [main,dark,bright]=spec.colors;
  const wash=ctx.createLinearGradient(0,0,128,64);
  wash.addColorStop(0,dark);wash.addColorStop(.28,main);wash.addColorStop(.66,bright);wash.addColorStop(1,dark);
  ctx.fillStyle=wash;ctx.fillRect(0,0,128,128);
  for(let i=0;i<2200;i++){
   ctx.fillStyle=i%7?'#fff4c229':'#53291e61';
   const x=seedValue(i*29+seed)*128,y=seedValue(i*113)*128;
   ctx.fillRect(x,y,name==='kiwi'?1.5:1,name==='kiwi'?2.4:1);
  }
 });
 const peel=new T.MeshStandardMaterial({map:skinTexture,roughness:name==='apple'||name==='tomato'?.29:.71,metalness:.03});
 const faceMap=cutPaint(name,spec);
 const flesh=new T.MeshStandardMaterial({map:faceMap, roughness:.47, side:T.DoubleSide});
 const sections:T.Group[]=[];
 function radius(t:number){
  const pos=t*(spec.radius.length-1), i=Math.min(spec.radius.length-2,Math.floor(pos));
  return T.MathUtils.lerp(spec.radius[i]!,spec.radius[i+1]!,pos-i);
 }
 function center(t:number){return spec.bend ? Math.sin(Math.PI*t)*spec.bend : 0;}
 for(let i=0;i<cuts.length-1;i++){
  const section=new T.Group(), start=cuts[i]!, end=cuts[i+1]!;
  const skin=new T.LatheGeometry(Array.from({length:11},(_,j)=>{
   const t=start+(end-start)*j/10;
   return new T.Vector2(radius(t),(t-.5)*spec.length);
  }),28);
  const vertices=skin.attributes.position;
  for(let v=0;v<vertices.count;v++){
   const angle=Math.atan2(vertices.getX(v),vertices.getZ(v)), t=vertices.getY(v)/spec.length+.5;
   const lobes=1+Math.cos(angle*(name==='banana'?5:7)+t*5)*(name==='tomato'?.12:.042);
   vertices.setX(v,vertices.getX(v)*lobes+center(t));
   vertices.setZ(v,vertices.getZ(v)*lobes*(name==='cake'?.75:1));
  }
  skin.computeVertexNormals();
  const mesh=new T.Mesh(skin,peel);mesh.castShadow=true;section.add(mesh);
  for(const t of [start,end]){
   if((t===0||t===1)&&radius(t)<.04)continue;
   const r=radius(t);
   let geometry:T.BufferGeometry=new T.CircleGeometry(r,33);
   if(name==='cheese'){
    geometry.dispose();
    const profile=new T.Shape();profile.absarc(0,0,r,0,Math.PI*2,false);
    for(let hole=0;hole<5;hole++){
     const a=hole*2.4+t*8,d=r*(.25+(hole%3)*.14);
     const bubble=new T.Path();bubble.absarc(Math.cos(a)*d,Math.sin(a)*d,.011+hole*.002,0,Math.PI*2,true);
     profile.holes.push(bubble);
    }
    geometry=new T.ShapeGeometry(profile,24);
    const uv=geometry.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,.5+uv.getX(j)/(.30),.5+uv.getY(j)/(.30));
   }
   const cap=new T.Mesh(geometry,flesh);cap.rotation.x=-Math.PI/2;
   cap.position.set(center(t),(t-.5)*spec.length,0);cap.scale.y=name==='cake'?.75:1;
   section.add(cap);
  }
  if(i===4&&['apple','pear','tomato','peach','carrot','banana'].includes(name)){
   const stem=new T.Mesh(new T.CylinderGeometry(.010,.016,.079,7),palette('#664530'));
   stem.position.set(0,.5*spec.length+.025,0);stem.rotation.z=.28;section.add(stem);
   const leaf=new T.Mesh(new T.SphereGeometry(1,12,8),palette(name==='banana'?'#8f762e':'#749044'));
   leaf.position.set(.03,.5*spec.length+.065,0);leaf.scale.set(.055,.016,.026);leaf.rotation.z=-.42;section.add(leaf);
  }
  section.rotation.z=-Math.PI/2;
  sections.push(section);root.add(section);
 }
 root.userData.dispose=()=>{skinTexture.dispose();faceMap.dispose();};
 return {
  root, length:spec.length,
  present(completed:number,animation:number){
   sections.forEach((section,i)=>{
    const detached=i<completed;
    const shift=detached?(completed-i):0;
    section.position.set(-shift*.036,detached ? -.015 : 0, detached ? .105 + shift*.058 : 0);
    if(i===completed-1&&animation>0)section.position.z*=1-animation*.75;
    section.rotation.y=detached?-.07*shift:0;
   });
  },
 };
}

export function bevelKnife() {
 const group=new T.Group();
 const shape=new T.Shape();
 shape.moveTo(-.035,-.028);shape.lineTo(.149,-.038);shape.quadraticCurveTo(.214,-.036,.27,.005);
 shape.quadraticCurveTo(.211,.038,.15,.043);shape.lineTo(-.035,.035);shape.closePath();
 const geo=new T.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:2,steps:1});
 geo.rotateX(-Math.PI/2);
 const blade=new T.Mesh(geo,palette('#cad9da',.23,.86));group.add(blade);
 const handle=new T.Mesh(new RoundedBoxGeometry(.17,.032,.063,3,.009),palette('#553622',.56));
 handle.position.x=-.114;group.add(handle);
 const brass=palette('#bf9566',.3,.52);
 for(const x of [-.167,-.077]){
  const pin=new T.Mesh(new T.CylinderGeometry(.007,.007,.034,12),brass);pin.position.x=x;group.add(pin);
 }
 const mitten=new T.Mesh(new T.CapsuleGeometry(.036,.065,5,11),palette('#e4aa78'));
 mitten.rotation.z=Math.PI/2;mitten.position.set(-.158,.032,.006);group.add(mitten);
 return group;
}

export function foldedSheet(width:number,depth:number,seed:number) {
 const cloth=grainTexture(seed,true);
 const geometry=new T.PlaneGeometry(width,depth,40,38);
 geometry.rotateX(-Math.PI/2);
 const main=new T.MeshStandardMaterial({ color:0xdfa698,map:cloth,roughness:.94,side:T.DoubleSide });
 const sheet=new T.Mesh(geometry,main);sheet.castShadow=true;sheet.receiveShadow=true;
 const points=geometry.attributes.position;
 const hems=new T.Group();sheet.add(hems);
 const trim=new T.LineBasicMaterial({ color:0xf9dfc2 });
 const rim=new Float32Array(41*4*3);
 const rimGeometry=new T.BufferGeometry();
 rimGeometry.setAttribute('position',new T.BufferAttribute(rim,3));
 hems.add(new T.LineLoop(rimGeometry,trim));
 sheet.userData.dispose=()=>cloth.dispose();
 return { sheet, update(value:number,pullX:number,pullZ:number) {
  const shape=(u:number,v:number)=>{
   const ripple=(Math.sin(u*19+v*9+seed)*.042+Math.cos(v*20+u*5)*.033)*(1-value);
   return [
    (u-.5)*width*(.83+value*.17)+(1-u)*pullX*.15,
    Math.max(-.024,ripple)+.018,
    (v-.5)*depth*(.83+value*.17)+(1-v)*pullZ*.19
   ] as const;
  };
  for(let i=0;i<points.count;i++){
   const x=(i%41)/40,z=Math.floor(i/41)/38;
   points.setXYZ(i,...shape(x,z));
  }
  points.needsUpdate=true;geometry.computeVertexNormals();
  for(let i=0;i<41;i++){
   const s=i/40;
   for(const [j,[u,v]] of [[0,[s,.015]],[1,[.985,s]],[2,[1-s,.985]],[3,[.015,1-s]]] as const){
    const p=shape(u,v);
    rim.set([p[0],p[1]+.011,p[2]],(j*41+i)*3);
   }
  }
  rimGeometry.attributes.position.needsUpdate=true;
 }};
}

export function cleaningSurface(kind:Cleanup,seed:number){
 const group=new T.Group();
 const add=(geometry:T.BufferGeometry,mat:T.Material,y=0)=>{
  const mesh=new T.Mesh(geometry,mat);
  mesh.position.y=y;mesh.receiveShadow=true;mesh.castShadow=true;group.add(mesh);return mesh;
 };
 if(kind==='scarf'||kind==='napkin'){
  const textile=grainTexture(seed,true);
  const dye=palette(kind==='scarf'?'#52928a':'#d99d6d',.94);
  dye.map=textile;
  add(new RoundedBoxGeometry(.64,.026,kind==='scarf'?.26:.48,4,.012),dye,.018);
  for(let i=0;i<12;i++){
   const thread=add(new T.CylinderGeometry(.003,.003,.045,5),dye,.028);
   thread.position.set((i/11-.5)*.61,.032,i%2?-.15:.15);thread.rotation.x=Math.PI/2;
  }
  group.userData.dispose=()=>textile.dispose();
 }else if(kind==='plate'||kind==='tray'){
  const ceramic=palette(kind==='tray'?'#ba7746':'#abb9c5',.34,kind==='tray'?.49:.04);
  const profile=[[0,0],[.26,0],[.34,.035],[.355,.075],[.344,.083],[.315,.054],[.28,.028],[0,.025]];
  add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),40),ceramic);
  const edge=add(new T.TorusGeometry(.315,.006,6,44),palette('#f1d8a9',.34,.15),.053);edge.rotation.x=-Math.PI/2;
 }else if(kind!=='table'){
  const mat=palette(kind==='glass'?'#6d9d9a':kind==='tile'?'#aabbb5':'#ad7345',kind==='glass'?.24:.56,kind==='glass'?.32:.08);
  add(new RoundedBoxGeometry(.69,.055,.49,4,.022),mat,.026);
  if(kind==='tile')for(const x of [-.23,0,.23]){
   const seam=add(new T.BoxGeometry(.012,.009,.42),palette('#70877d'),.056);seam.position.x=x;
  }
 }
 return group;
}
