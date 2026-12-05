// @ts-ignore Browser helper is shared with the other Balagan games.
import { sponsorPanel } from './sponsor-panel.js';
import { useEffect, useRef, useState } from "react";
import { palettes, skin, clothes, hair, type Furnishings, type Look } from "../furnishings";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { bevelKnife, cleaningSurface, foldedSheet, foodModel, grainTexture } from "./ChoreProps";
import { foods as foodPresets, cleanups, type Food, type Cleanup } from "../chore-presets";

type Piece = { kind: 'Sofa'|'Bed'|'Table'|'Stove'|'Letter board'|'Laundry basket'|'Bath'|'Toilet'; x: number; z: number; w: number; d: number; h: number };
const roomPieces: Piece[] = [
  {kind:'Sofa',x:-3.9,z:-2.8,w:3,d:1.55,h:1.05},
  {kind:'Bed',x:3.75,z:2.55,w:2.4,d:2.85,h:.65},
  {kind:'Stove',x:3.7,z:-3.2,w:1.4,d:1.05,h:.95},
  {kind:'Table',x:-3.9,z:2.5,w:1.8,d:1.35,h:.95},
  {kind:'Laundry basket',x:3.65,z:.1,w:.76,d:.76,h:.55},
  {kind:'Letter board',x:.2,z:-4,w:1.6,d:.48,h:1.2},
  {kind:'Bath',x:0,z:3.72,w:1.9,d:.86,h:.52},
  {kind:'Toilet',x:-1.55,z:-3.67,w:.66,d:.68,h:.68},
];
const moves = [['↑','KeyW'],['←','KeyA'],['↓','KeyS'],['→','KeyD']] as const;

export function RoomScene({seed, onBoard, onPostcard, onStation, targetStation, chore, furnishings, lookStyle}: {seed:number; onBoard:()=>void; onPostcard?:(image:string)=>void; onStation?:(station:string)=>void; targetStation?:string; chore?:{label:string;title:string;steps:number;action:string;item?:string;step:number;run:()=>void;busy:boolean}; furnishings?:Furnishings; lookStyle:Look}) {
  const takePhoto=useRef<(()=>string)|null>(null);
  const savedPosition=useRef({x:0,z:2.3,yaw:0});
  const panel=useRef<HTMLDivElement>(null);
  const direction=useRef<HTMLSpanElement>(null);
  const controlPad=useRef<HTMLDivElement>(null);
  const guide=useRef(false);
  const keys=useRef(new Set<string>());
  const cameraMode=useRef(false);
  const overview=useRef(true);
  const [isOverview,setOverview]=useState(true);
  const choreAction=useRef(chore);
  const stationAction=useRef(onStation);
  const targetRef=useRef(targetStation);
  useEffect(()=>{targetRef.current=targetStation},[targetStation]);
  const boardAction=useRef(onBoard);
  const [first,setFirst]=useState(false);
  const [nearBoard,setNearBoard]=useState(false);
  const [onStep,setOnStep]=useState(false);
  const [nearStep,setNearStep]=useState(false);
  const stepIntent=useRef(false);
  const [unavailable,setUnavailable]=useState(false);
  useEffect(()=>{boardAction.current=onBoard;stationAction.current=onStation;choreAction.current=chore;},[onBoard,onStation,chore]);
  useEffect(()=>{
    const host=panel.current!;
    let renderer:T.WebGLRenderer;
    try{renderer=new T.WebGLRenderer({antialias:true});}catch{setUnavailable(true);return;}
    renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio || 1));
    renderer.setClearColor(0xa3c9c1);
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.13;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    host.append(renderer.domElement);
    const scene=new T.Scene();
    const environment=new RoomEnvironment();
    const pmrem=new T.PMREMGenerator(renderer);
    const reflection=pmrem.fromScene(environment,.03);
    pmrem.dispose();environment.dispose();
    scene.environment=reflection.texture;scene.environmentIntensity=.38;
    scene.add(new T.HemisphereLight(0xffead2,0x6d7f9b,1.55));
    const sun=new T.DirectionalLight(0xffe3b2,2.7);
    sun.position.set(-4.3,6.6,2.3);sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.026;sun.shadow.bias=-.0002;
    sun.shadow.camera.left=-8;sun.shadow.camera.right=8;sun.shadow.camera.top=8;sun.shadow.camera.bottom=-8;
    scene.add(sun);
    const rim=new T.DirectionalLight(0xa6cce2,.53);rim.position.set(6,4,-3);scene.add(rim);
    const perspective=new T.PerspectiveCamera(48,1,.04,65);
    const diorama=new T.OrthographicCamera(-8,8,6,-6,.04,80);
    const closeup=new T.OrthographicCamera(-1.3,1.3,.85,-.85,.02,65);
    let camera:T.PerspectiveCamera|T.OrthographicCamera=perspective;
    const palette=[0xbb604b,0x518a77,0x7394af,0xe3aa55,0xa67daa];
    const shifted=seed>>>7;
    const W=11+(seed%3)*.65,D=9+(shifted%3)*.5;
    const orientation=(seed&1) ? 1 : -1;
    let blade:T.Group|undefined, cloth:T.Group|undefined, pot:T.Group|undefined, spoon:T.Group|undefined;
    let sheet:ReturnType<typeof foldedSheet>|undefined;
    const naturalWood=grainTexture(seed);
    const upholstery=grainTexture(seed ^ 461, true);
    const marks:T.Mesh[]=[];
    const stoveMarks:{root:T.Group;grease:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>}[]=[];
    const laundry:T.Group[]=[];
    const workProps=new Map<string,T.Group>();
    const cameras=new Map<string,T.Vector3>();
    const workVector=new T.Vector3();
    const artworkAnchor=new T.Vector3();
    const paper=document.createElement('canvas');
    paper.width=paper.height=512;
    const paintContext=paper.getContext('2d')!;
    const artTexture=new T.CanvasTexture(paper);
    artTexture.colorSpace=T.SRGBColorSpace;
    const artGeometry=new T.PlaneGeometry(.66,.62);
    const artMaterial=new T.MeshBasicMaterial({map:artTexture});
    const artwork=new T.Mesh(artGeometry,artMaterial);
    artwork.visible=false;scene.add(artwork);
    const frameMaterial=new T.MeshStandardMaterial({color:0x916547,map:naturalWood,roughness:.65});
    for(const [x,y,w,h] of [[-.36,0,.065,.75],[.36,0,.065,.75],[0,-.345,.78,.06],[0,.345,.78,.06]]){const trim=new T.Mesh(new RoundedBoxGeometry(w,h,.04,4,.015),frameMaterial);trim.position.set(x,y,-.014);artwork.add(trim);}

    const star=Array.from({length:11},(_,i)=>{
      const a=i*Math.PI/5-Math.PI/2,r=i%2?.19:.39;
      return [.5+Math.cos(a)*r,.5+Math.sin(a)*r];
    });
    function motif(title:string){
      if(/stripe/i.test(title)) return [[.17,.23],[.34,.40],[.5,.57],[.67,.74],[.82,.9]];
      if(/crescent/i.test(title))return Array.from({length:31},(_,i)=>{
        const inner=i>15,a=(-.41+1.53*(inner?30-i:i)/15)*Math.PI*2;
        return [.52+Math.cos(a)*(inner?.21:.35),.5+Math.sin(a)*.37];
      });
      if(/sun/i.test(title))return Array.from({length:25},(_,i)=>{
        const a=i*Math.PI/12,r=i%2?.28:.36;
        return [.5+Math.cos(a)*r,.5+Math.sin(a)*r];
      });
      if(/comet/i.test(title))return [[.12,.15],[.64,.42],[.79,.44],[.88,.57],[.82,.68],[.68,.74],[.57,.65],[.56,.54],[.15,.42]];
      return star;
    }
    function drawMotif(points:number[][],length:number){
      paintContext.beginPath();
      paintContext.moveTo(points[0]![0]!*512,points[0]![1]!*512);
      for(let i=1;i<=length;i++)paintContext.lineTo(points[i]![0]!*512,points[i]![1]!*512);
      paintContext.stroke();
    }

    function staged(action:string,x:number,y:number,z:number){
      const prop=new T.Group();
      prop.position.set(x,y,z);prop.visible=false;scene.add(prop);
      prop.userData.anchor=prop.position.clone();
      workProps.set(action,prop);
      return prop;
    }
    const foods=new Map<Food,ReturnType<typeof foodModel>>();
    function brightnessBrush(color:number){
      const grip=new T.Group();
      const mesh=item(color,0,.028,0,.21,.045,.089,grip,geometry);
      mesh.material.map=upholstery;
      for(let j=0;j<20;j++){
        const bristle=item(0xe4cf99,(j%10-4.5)*.020,-.006,j<10?-.022:.022,.005,.044,.008,grip);
        bristle.rotation.z=(j%3-.9)*.13;
      }
      return grip;
    }
    const surfaces=new Map<Cleanup,T.Group>();
    const boardTarget=new T.Vector3(), cuttingCamera=new T.Vector3(), stepPosition=new T.Vector3(), potTarget=new T.Vector3(), basketTarget=new T.Vector3();
    const pieces=roomPieces.map((piece,index)=>({...piece,x:piece.x*orientation+(index===5?0:((seed>>>(index*3))%5-2)*.11),z:piece.z+(index===5?0:((seed>>>(index*2+9))%5-2)*.11)}));
    const geometry=new RoundedBoxGeometry(1,1,1,6,.12);
    const ink=new T.MeshBasicMaterial({color:0x49382f,side:T.BackSide});
    const ramp=new T.DataTexture(new Uint8Array([75,145,208,255]),4,1,T.RedFormat);ramp.magFilter=T.NearestFilter;ramp.minFilter=T.NearestFilter;ramp.needsUpdate=true;
    const sphere=new T.SphereGeometry(1,24,16);
    const materials=new Map<number,T.MeshStandardMaterial|T.MeshToonMaterial>();
    function item(color:number,x:number,y:number,z:number,w:number,h:number,d:number,parent:T.Object3D=scene,shape:T.BufferGeometry=geometry) {
      let material=materials.get(color);
      if(!material){material=new T.MeshStandardMaterial({color,roughness:.82});materials.set(color,material);}
      const mesh=new T.Mesh(shape,material);
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
      mesh.castShadow=y>.1&&h>.045;mesh.receiveShadow=true;
      if(false&&w>.15&&h>.12&&d>.12){const edge=new T.Mesh(shape,ink);edge.scale.setScalar(1.018);mesh.add(edge);}
      return mesh;
    }
    function color(slot:keyof Furnishings, fallback:number){
      const style=furnishings?.[slot]??-1;
      return style<0 ? fallback : palettes[style%6]!.color;
    }
    function scalloped(slot:keyof Furnishings){return (furnishings?.[slot]??-1)>=6;}
    item(0xad8155,0,-.17,0,W,.32,D);
    for(let i=0;i<20;i++){
      const board=item(i%3===0?0xd4ad79:0xe1bb87,0,-.045,(i-9.5)*D/20,W,.09,D/20-.012);
      board.material.map=naturalWood;
    }
    const plasterCanvas=document.createElement('canvas');plasterCanvas.width=plasterCanvas.height=256;
    const plasterPaint=plasterCanvas.getContext('2d')!;plasterPaint.fillStyle='#eee9dd';plasterPaint.fillRect(0,0,256,256);
    for(let i=0;i<8000;i++){const x=((i*71+seed)%257),y=((i*139+seed)%251);plasterPaint.fillStyle=i%2?'#8a847b18':'#ffffff65';plasterPaint.fillRect(x,y,1+(i%3),1);}
    const plaster=new T.CanvasTexture(plasterCanvas);plaster.colorSpace=T.SRGBColorSpace;plaster.wrapS=plaster.wrapT=T.RepeatWrapping;plaster.repeat.set(3,2);
    const wall=palette[(seed>>>4)%palette.length]!;
    item(wall,0,1.35,-D/2,W,2.7,.16);
    item(wall,-W/2,1.35,0,.16,2.7,D);
    const rightWall=item(wall,W/2,1.35,0,.16,2.7,D);
    const wallMaterial=materials.get(wall)!;wallMaterial.map=plaster;wallMaterial.needsUpdate=true;
    for(const y of [.12,2.58]){
      item(0xe4d6bb,0,y,-D/2+.11,W,.13,.11);
      item(0xe4d6bb,-W/2+.11,y,0,.11,.13,D);
    }
    for(let i=-1;i<=1;i++)item(0xadccd1,i*.76,1.85,-D/2+.11,.7,1.0,.07);
    item(0xf4ddae,0,1.3,-D/2+.12,2.38,.13,.26);
    for(const x of [-1.15,-.38,.38,1.15])item(0xe8dbc4,x,1.85,-D/2+.17,.055,1.14,.11);
    for(const y of [1.32,1.88,2.4])item(0xe8dbc4,0,y,-D/2+.17,2.38,.055,.11);
    const lamplight=new T.PointLight(0xffcd86,3.8,7,2);lamplight.position.set(-W/2+.63,1.8,-D/2+.73);scene.add(lamplight);
    const sillLight=new T.PointLight(0xc9e7ed,2.2,6,2);sillLight.position.set(0,2.1,-D/2+.6);scene.add(sillLight);
    const rugColor=color('rug',0x86a688);
    item(rugColor,0,.01,1.2,4.2,.03,3.8,scene,scalloped('rug')?sphere:geometry);
    if((furnishings?.rug??-1)>=0)for(const z of [-.13,2.52])item(0xffe1ae,0,.029,z,3.0,.013,.10);
    const lampX=-W/2+.63, lampZ=-D/2+.73;
    item(0x5e493f,lampX,.06,lampZ,.6,.11,.6,scene,sphere);
    item(0x694e3e,lampX,.82,lampZ,.09,1.6,.09);
    item(color('lamp',0xe8c684),lampX,1.62,lampZ,scalloped('lamp')?.8:.59,.55,.57,scene,scalloped('lamp')?sphere:geometry);
    const plantX=W/2-.68,plantZ=-.96;
    item(color('plant',0xad624b),plantX,.23,plantZ,.54,.49,.54,scene,scalloped('plant')?sphere:geometry);
    for(let i=0;i<6;i++)item(i%2?0x5c965f:0x729454,plantX+Math.cos(i)*.19,.47+i*.059,plantZ+Math.sin(i)*.22,.13,.39,.19,scene,sphere).rotation.z=Math.sin(i)*.75;
    const tvX=-2.2,tvZ=-D/2-.01;
    const tvStyle=furnishings?.tv??-1;
    const tvMount=.36;
    item(color('tv',0x70514e),tvX,1.78,tvZ+tvMount,1.46,.86,.27,scene,scalloped('tv')?sphere:geometry);
    const screenWidth=scalloped('tv')?.91:1.21;
    item(0x284450,tvX,1.78,tvZ+tvMount+.13,screenWidth,.61,.06);
    if(tvStyle>=0)item(0x91b6b5,tvX-.23,1.9,tvZ+tvMount+.17,.21,.115,.013);

    if((furnishings?.painting??-1)>=0){
      const x=2,z=-D/2+.19;
      item(color('painting',0x936748),x,1.66,z,1.42,.94,.13,scene,scalloped('painting')?sphere:geometry);
      item(0xa6c8bc,x,1.66,z+.08,1.08,.64,.04);
      for(let i=0;i<3;i++)item([0x689183,0xd4ac74,0x557c70][i]!,x+(i-1)*.21,1.57+i*.065,z+.11,.47,.23,.034,scene,sphere);
    }
    if((furnishings?.vase??-1)>=0){
      const x=-1.05,z=-D/2+.69;
      item(color('vase',0xb75948),x,.29,z,.37,.53,.37,scene,sphere);
      item(color('vase',0xb75948),x,.51,z,scalloped('vase')?.24:.16,.17,.18,scene,sphere);
      for(let i=0;i<4;i++)item(0x719557,x+(i-1.5)*.084,.65+i*.023,z,.075,.28,.078,scene,sphere).rotation.z=(i-1.5)*.31;
    }
    if((furnishings?.david??-1)>=0){
      const x=W/2-.63,z=-D/2+.64, stone=color('david',0xc4b099);
      item(0x6e625b,x,.25,z,.58,.5,.5);
      item(stone,x,.77,z,.23,.62,.20,scene,sphere);
      item(stone,x,1.12,z,.17,.23,.17,scene,sphere);
      item(stone,x,1.225,z,.19,.075,.165);
      if(scalloped('david'))item(stone,x+.18,.79,z,.085,.38,.085,scene,sphere);
      else item(stone,x-.14,.75,z,.095,.34,.085,scene,sphere);
    }
    const marker=new T.Group();
    for(const piece of pieces){
      const {x,z,w,d,h,kind}=piece;
      if(kind==='Bath'){
        item(0xfaf1da,x,.27,z,w,.53,d);
        item(0x9abdc5,x,.527,z,w*.79,.025,d*.59);
        item(0xa48661,x+.79,.57,z,.065,.22,.07);
        item(0xa48661,x+.72,.67,z,.18,.06,.07);
        continue;
      }
      if(kind==='Toilet'){
        item(0xf8eed7,x,.37,z-.21,.56,.67,.29);
        item(0xf8eed7,x,.24,z+.08,.53,.45,.58,scene,sphere);
        item(0x819ca6,x,.45,z+.12,.35,.035,.37,scene,sphere);
        item(0xddcdac,x,.06,z+.05,.37,.11,.43);
        continue;
      }
      const slot=({Sofa:'sofa',Bed:'bed',Table:'table',Stove:'stove','Letter board':'board','Laundry basket':'basket'} as const)[kind];
      const accent=color(slot,palette[(seed+Math.round(Math.abs(z)*4))%palette.length]!);
      const finish=scalloped(slot)?sphere:geometry;
      if(kind==='Sofa'){
        cameras.set('Sofa',new T.Vector3(x,.79,z));
        const stack=staged('stack',x-.75,.7,z+.23);
        for(let i=0;i<3;i++)item([0xdd855d,0xf4d49b,0x829e8c][i]!,i*.21,i*.04,0,.24,.085,.24,stack,finish);
        const dust=staged('dust',x-.52,.72,z+.22);
        const brush=brightnessBrush(0xa2694c);
        dust.add(brush);
        for(let i=0;i<9;i++){
          const flake=item(0xcfc1a6,(i-4)*.068,.011,Math.sin(i*3)*.08,.035,.01,.028,dust,sphere);
          flake.name='dust';
        }
        const fabric=new T.MeshStandardMaterial({color:accent,map:upholstery,roughness:.91,bumpMap:upholstery,bumpScale:.036});
        if(scalloped('sofa')){
          item(accent,x,.32,z,w,.46,d);
          for(const side of [-1,0,1])item(accent,x+side*.85,.83,z-d*.32,1.08,.75,.49,scene,sphere);
          item(accent,x+w*.35,.43,z+.39,.85,.39,1.38);
          item(0xf3cb8b,x-.45,.55,z+.12,1.64,.18,.89);
          item(0xffdfae,x+.9,.66,z+.16,.5,.5,.23,scene,sphere);
        } else {
          item(accent,x,.32,z,w,.46,d).material=fabric;
          item(accent,x,.78,z-d*.38,w,.56,.30).material=fabric;
          for(const side of [-1,1]){
            item(accent,x+side*w*.43,.56,z,.36,.53,d);
            item(0xf3cb8b,x+side*.63,.58,z+.16,1.16,.19,d*.66);
          }
        }
      } else if(kind==='Bed'){
        cameras.set('Bed',new T.Vector3(x,.74,z));
        const quilt=staged('smooth',x,.742,z+.35);
        sheet=foldedSheet(w*.86,d*.72,seed);
        quilt.add(sheet.sheet);
        for(const [px,pz] of [[-.45,-.58],[.45,-.58],[-.45,.58],[.45,.58]]){
          const tack=item(0xf6d9aa,px*w,.09,pz*d*.72,.055,.022,.055,quilt,sphere);
          tack.name='sheet-corner';
        }
        const cushion=staged('fluff',x-.47,.745,z-.87);
        item(0xffe9bd,0,.03,0,.68,.078,.43,cushion,sphere);
        item(0x8c644c,x,.21,z,w,.4,d);
        item(0xf4dfb8,x,.49,z,w,.22,d);
        item(accent,x,.63,z+.43,w,.16,d*.66,scene,finish);
        for(const side of [-1,1])item(0xffedcd,x+side*.49,.66,z-.88,.8,.18,.55);
      } else if(kind==='Table'){
        const side=x<0?1:-1;
        stepPosition.set(x+side*(w*.5+.42),.72,z);
        const wood=0xb47c48;
        for(const [offset,height] of [[.62,.24],[.31,.48],[0,.72]]){
          const sx=stepPosition.x+side*offset;
          item(wood,sx,height-.06,z,.37,.11,.63,scene,finish);
          for(const foot of [-1,1])item(0x805733,sx,height*.45,z+foot*.25,.27,height*.9,.066);
        }
        item(color("table",0x8e5e3d),x,.91,z,w,.16,d,scene,finish).material.map=naturalWood;
        for(const dx of [-.7,.7])for(const dz of [-.47,.47])item(0x866044,x+dx,.41,z+dz,.12,.82,.12);
        boardTarget.set(x+.22,1.061,z+.11);
        cameras.set('Table',boardTarget);
        const boardMesh=item(0xc19260,boardTarget.x,1.018,boardTarget.z,.76,.038,.66,scene,geometry);
        boardMesh.material.map=naturalWood;
        boardMesh.name='cutting-board';
        blade=bevelKnife();blade.position.set(boardTarget.x-.29,1.08,boardTarget.z-.24);scene.add(blade);
        cloth=brightnessBrush(0x6da286);
        cloth.visible=false;scene.add(cloth);
        for(let index=0;index<3;index++){
          const mark=item(0x76513a,boardTarget.x+(index-1)*.172,1.078,boardTarget.z+(index%2-.5)*.24,.105,.006,.079,scene,sphere);
          marks.push(mark);
        }
      } else if(kind==='Stove'){
        item(color("stove",0xf1daba),x,h*.5,z,w,h,d);
        cameras.set('Stove',new T.Vector3(x,h,z));
        const wipe=staged('wipe',x,h+.019,z);
        const rag=item(0x70a594,0,.05,0,.24,.033,.18,wipe,finish);
        rag.material.map=upholstery;
        const clothCrease=item(0xb9dbbd,.047,.069,-.01,.04,.008,.15,rag);
        clothCrease.rotation.y=.18;
        const grimeCanvas=document.createElement('canvas');
        grimeCanvas.width=grimeCanvas.height=128;
        const wash=grimeCanvas.getContext('2d')!;
        for(let i=0;i<32;i++){
          const a=i*2.399,spread=9+(i%7)*4;
          const px=64+Math.cos(a)*spread,py=64+Math.sin(a)*spread;
          const stain=wash.createRadialGradient(px,py,0,px,py,17+i%8);
          stain.addColorStop(0,i%5?'#7b3714b9':'#b97626bd');stain.addColorStop(.65,'#95532255');stain.addColorStop(1,'#aa791600');
          wash.fillStyle=stain;
          wash.fillRect(px-30,py-30,60,60);
        }
        const greaseMap=new T.CanvasTexture(grimeCanvas);greaseMap.colorSpace=T.SRGBColorSpace;
        wipe.userData.dispose=()=>greaseMap.dispose();
        for(const [i,[ox,oz]] of [[-.35,-.087],[.35,-.067],[-.28,.27],[.26,.28]].entries()){
          const spot=new T.Group();
          spot.position.set(x+ox,h+.037,z+oz);scene.add(spot);
          const grease=new T.Mesh(new T.PlaneGeometry(.4,.26),new T.MeshBasicMaterial({
            map:greaseMap,transparent:true,opacity:.94,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
          }));
          grease.rotation.x=-Math.PI/2;grease.rotation.z=i*.51;spot.add(grease);
          for(let crumb=0;crumb<7;crumb++){
            const cx=Math.cos(crumb*2.4+i)*(.023+(crumb%3)*.033);
            const cz=Math.sin(crumb*2.4+i)*(.023+(crumb%4)*.016);
            item(crumb%2?0xa35b30:0x684433,cx,.012,cz,.021+crumb%3*.008,.012,.016,spot,sphere);
          }
          spot.visible=false;
          stoveMarks.push({root:spot,grease});
        }
        potTarget.set(x+.32,h+.14,z);
        pot=new T.Group();pot.position.copy(potTarget);scene.add(pot);
        const bowl=new T.LatheGeometry([
          new T.Vector2(0,-.12),new T.Vector2(.16,-.12),new T.Vector2(.207,.04),
          new T.Vector2(.191,.048),new T.Vector2(.147,-.092),new T.Vector2(0,-.092)
        ],32);
        const potBody=new T.Mesh(bowl,new T.MeshStandardMaterial({color:0x426b70,metalness:.22,roughness:.48}));pot.add(potBody);
        pot.userData.dispose=()=>{bowl.dispose();potBody.material.dispose();};
        item(0xbb653b,0,-.01,0,.341,.035,.341,pot,sphere);
        for(const side of [-1,1])item(0x314f53,side*.226,.012,0,.118,.049,.105,pot,finish);
        spoon=new T.Group();pot.add(spoon);
        item(0x93603c,0,.115,0,.025,.264,.029,spoon).rotation.z=-.18;
        item(0x93603c,.019,.005,0,.081,.026,.057,spoon,sphere);

        if(scalloped("stove"))item(0xf5c986,x,h*.92,z+d*.52,w*.82,.10,.08,scene,sphere);
        item(0x34454b,x,.48,z+d*.52,w*.74,.48,.07);
        for(const i of [-1,1]){
          item(0x34454b,x+i*.32,h,z,.22,.025,.22,scene,sphere);
          item(0x5c5350,x+i*.32,.8,z+d*.55,.08,.08,.08,scene,sphere);
        }
      } else if(kind==='Letter board'){
        cameras.set('Letter board',new T.Vector3(x,.94,z+.15));
        const pin=staged('pin',x-.32,.91,z+.14);
        item(0xead8a3,0,0,0,.14,.18,.014,pin);
        item(0xbc6154,0,.072,.014,.026,.026,.022,pin,sphere);
        artworkAnchor.set(x,.85,z+.19);artwork.position.copy(artworkAnchor);
        cameras.set('Letter board',artworkAnchor);

        marker.position.set(x,0,z);scene.add(marker);
        item(color("board",0x754d38),0,.73,0,w,.86,.15,marker,finish);
        for(const side of [-1,1])item(0x754d38,side*.6,.43,0,.11,.86,.12,marker);
        for(let i=-1;i<=1;i++)item(0xffe5a9,i*.39,.79+i*.06,.09,.26,.25,.025,marker).rotation.z=i*.13;
      } else {
        item(color("basket",0xd19c61),x,.25,z,.79,.5,.75,scene,finish);
        for(let i=0;i<5;i++)item(0xf0c487,x,.13+i*.08,z+.39,.77,.024,.016);
        item(accent,x,.48,z,.32,.11,.35);
        basketTarget.set(x,.51,z);
        const fabric=[0x88a8ac,0xe29d87,0xdec493,0x879a73];
        for(let i=0;i<fabric.length;i++){
          const garment=new T.Group();scene.add(garment);garment.visible=false;
          item(fabric[i]!,-.06,0,0,.115,.024,.20,garment,finish);
          item(fabric[i]!, .06,0,0,.115,.024,.20,garment,finish);
          item(0xf4e4bc,0,.013,.047,.21,.006,.02,garment);
          laundry.push(garment);
        }
      }
    }
    const avatar=new T.Group();
    scene.add(avatar);
    const body=item(clothes[lookStyle.clothes]!,0,.22,0,.22,.28,.13,avatar);
    item(skin[lookStyle.skin]!,0,.43,0,.105,.108,.103,avatar,sphere);
    item(hair[lookStyle.hair]!,0,.50,-.018,.109,.05,.101,avatar,sphere);
    if(lookStyle.hat){
      item(0xe3aa55,0,.516,0,lookStyle.hat===1?.167:.12,.021,.146,avatar,sphere);
      item(lookStyle.hat===1?0x906449:0xb75948,0,.55,-.012,.108,.073,.106,avatar,sphere);
    }
    const arms=[-1,1].map(side=>{
      const shoulder=new T.Group();shoulder.position.set(side*.13,.32,0);avatar.add(shoulder);
      const elbow=new T.Group();elbow.position.y=-.095;shoulder.add(elbow);
      item(clothes[lookStyle.clothes]!,0,-.045,0,.071,.11,.07,shoulder,sphere);
      item(skin[lookStyle.skin]!,0,-.039,0,.053,.092,.057,elbow,sphere);
      item(skin[lookStyle.skin]!,0,-.087,.012,.057,.058,.061,elbow,sphere);
      return {shoulder,elbow};
    });
    const legs=[-1,1].map(side=>item(0x333851,side*.056,.071,0,.069,.17,.073,avatar));
    const position=new T.Vector3(savedPosition.current.x,0,savedPosition.current.z), speed=new T.Vector2();
    const look=new T.Vector3(), eye=new T.Vector3();
    const pressed=keys.current;
    let yaw=savedPosition.current.yaw,appliedYaw=yaw,frame=0,last=0,around=false,drag: number | null=null;
    const active=new Set<string>(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyE','KeyQ']);
    const onKey=(event:KeyboardEvent)=>{
      if(event.target instanceof HTMLElement && (event.target.closest('input,textarea,dialog,select')||document.querySelector('dialog[open]')))return;
      if(!active.has(event.code))return;
      event.preventDefault();
      pressed.add(event.code);
      if(event.code==='KeyE'&&!event.repeat){
        if(around&&!choreAction.current)boardAction.current();
      }
    };
    let climbed=false, closeToStep=false;
    const onCutKey=(event:KeyboardEvent)=>{
      if(event.code==='Space'&&closeToStep&&!climbed&&!event.repeat){
        event.preventDefault();stepIntent.current=true;
      }
    };
    window.addEventListener('keydown',onCutKey);
    const offKey=(event:KeyboardEvent)=>pressed.delete(event.code);
    const blur=()=>pressed.clear();
    const canvas=renderer.domElement;
    const ad=sponsorPanel({scene,canvas,camera:()=>camera,position:[W*.24,1.78,-D/2+.088],
      duration:3*60*60*1000,storageKey:'tiny-roamy:wall-ad:'+seed});

    const ray=new T.Raycaster(), cursor=new T.Vector2(), hit=new T.Vector3(), plane=new T.Plane();
    const normalY=new T.Vector3(0,1,0), normalZ=new T.Vector3(0,0,1);
    const lastHit=new T.Vector3(), startHit=new T.Vector3(), toolOn=new T.Vector3();
    const activeInk:T.Vector2[][]=[];
    let cutPointer:number|null=null,cutProgress=0,cutAt=0,inkDistance=0,paintVersion="",inkTask="",smoothKey="",savedSmooth=0;
    let inkRevision=0, touchedTarget=false, pullX=0,pullZ=0,lastPaint=true;
    const plantTool=new T.Vector3();
    const clothAnchor=(step:number)=>marks[Math.min(2,step)]?.position??boardTarget;
    const stoveAnchor=(step:number)=>stoveMarks[Math.min(3,step)]?.root.position??boardTarget;
    const wipeCells = [
      [0,0],[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1],
      [-2,0],[2,0],[0,-2],[0,2],
    ] as const;
    const wiped=new Set<number>();
    let wipeKey="";
    const wipeProgress=()=>Math.min(1,wiped.size/10);
    const cleaningAction=(action:string|undefined)=>action==='wipe'||action==='polish';
    function coverSurface(task:NonNullable<typeof chore>,p:T.Vector3){
      const anchor=task.action==='wipe'?stoveAnchor(task.step):clothAnchor(task.step);
      const distance=Math.hypot(p.x-lastHit.x,p.z-lastHit.z);
      if(distance<.004)return;
      const samples=Math.ceil(distance/.028);
      for(let i=1;i<=samples;i++){
        const x=lastHit.x+(p.x-lastHit.x)*i/samples-anchor.x;
        const z=lastHit.z+(p.z-lastHit.z)*i/samples-anchor.z;
        wipeCells.forEach(([col,row],index)=>{
          if(Math.hypot(x-col*.061,z-row*.061)<.047)wiped.add(index);
        });
      }
      cutProgress=wipeProgress();
    }
    const pad=controlPad.current!;
    const padProgress=pad.parentElement?.querySelector<HTMLProgressElement>('progress');
    const padCanvas=pad.querySelector<HTMLCanvasElement>('canvas')!;
    const padPen=padCanvas.getContext('2d')!;
    let padInkRev=-1,padSurfaceKey='';
    const corner=(step:number)=>sheet?.sheet.parent?.children[1+Math.min(3,step)]?.getWorldPosition(plantTool);
    function roundedPadRect(x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string){
      padPen.beginPath();padPen.moveTo(x+r,y);padPen.lineTo(x+w-r,y);padPen.quadraticCurveTo(x+w,y,x+w,y+r);padPen.lineTo(x+w,y+h-r);padPen.quadraticCurveTo(x+w,y+h,x+w-r,y+h);padPen.lineTo(x+r,y+h);padPen.quadraticCurveTo(x,y+h,x,y+h-r);padPen.lineTo(x,y+r);padPen.quadraticCurveTo(x,y,x+r,y);padPen.closePath();padPen.fillStyle=fill;padPen.fill();
      if(stroke){padPen.strokeStyle=stroke;padPen.lineWidth=4;padPen.stroke();}
    }
    function drawCleaningPad(task:NonNullable<typeof chore>){
      const wash=padPen.createLinearGradient(0,0,512,512);wash.addColorStop(0,'#f8eed8');wash.addColorStop(1,'#d9bd91');padPen.fillStyle=wash;padPen.fillRect(0,0,512,512);
      if(task.action==='wipe'){
        roundedPadRect(30,30,452,452,34,'#343b3c','#71655a');roundedPadRect(45,46,422,419,25,'#4e5858','#c7b596');
        for(const [x,y] of [[152,160],[359,160],[152,350],[359,350]]){
          padPen.beginPath();padPen.arc(x,y,71,0,Math.PI*2);padPen.fillStyle='#303638';padPen.fill();padPen.strokeStyle='#ad8862';padPen.lineWidth=8;padPen.stroke();
          padPen.beginPath();padPen.arc(x,y,51,0,Math.PI*2);padPen.strokeStyle='#788080';padPen.lineWidth=5;padPen.stroke();
          padPen.beginPath();padPen.arc(x,y,34,0,Math.PI*2);padPen.strokeStyle='#292f31';padPen.lineWidth=6;padPen.stroke();
          padPen.beginPath();padPen.arc(x,y,20,0,Math.PI*2);padPen.fillStyle='#bd7650';padPen.fill();
        }
        const cx=task.step%2?359:152,cy=task.step<2?160:350;
        wipeCells.forEach(([col,row],index)=>{
          if(wiped.has(index)||wiped.size>=10)return;
          const x=cx+col*34,y=cy+row*34,r=13+(index%4)*4;
          const grime=padPen.createRadialGradient(x-5,y-7,1,x,y,r*1.65);grime.addColorStop(0,'#51311dce');grime.addColorStop(.45,'#8e4d27b8');grime.addColorStop(1,'#a56d3810');
          padPen.fillStyle=grime;padPen.beginPath();padPen.ellipse(x,y,r*1.3,r*.72,(index%3-.8)*.48,0,Math.PI*2);padPen.fill();
          for(let crumb=0;crumb<3;crumb++){const a=index*2.39+crumb*2.1,d=r*(.55+crumb*.34);padPen.beginPath();padPen.arc(x+Math.cos(a)*d,y+Math.sin(a)*d,2+crumb%2,0,Math.PI*2);padPen.fillStyle='#49372acc';padPen.fill();}
        });
        roundedPadRect(194,426,124,18,9,'#292f31');roundedPadRect(207,430,98,10,5,'#93765c');
      }else{
        const item=task.item??'table';
        if(['plate','tray'].includes(item)){
          padPen.beginPath();padPen.ellipse(256,256,194,163,0,0,Math.PI*2);padPen.fillStyle=item==='tray'?'#ad7247':'#bdc9c4';padPen.fill();padPen.strokeStyle='#fbecd0';padPen.lineWidth=17;padPen.stroke();
          padPen.beginPath();padPen.ellipse(256,256,157,126,0,0,Math.PI*2);padPen.strokeStyle=item==='tray'?'#dfb26d':'#e5e9dd';padPen.lineWidth=7;padPen.stroke();
        }else if(['scarf','napkin'].includes(item)){
          roundedPadRect(66,108,380,296,22,item==='scarf'?'#6c9e8d':'#dfad91','#f4e3c9');
          for(let i=0;i<11;i++){padPen.strokeStyle=i%2?'#f0d7b6':'#477568';padPen.lineWidth=4;padPen.beginPath();padPen.moveTo(92+i*32,118);padPen.lineTo(92+i*32,394);padPen.stroke();}
          padPen.strokeStyle='#f7e7cf';padPen.lineWidth=5;padPen.setLineDash([9,8]);padPen.strokeRect(82,124,348,262);padPen.setLineDash([]);
        }else{
          roundedPadRect(43,45,426,423,25,item==='tile'?'#bdc9b8':'#d0a675','#fff1d2');
          for(let y=116;y<455;y+=72){padPen.strokeStyle=item==='tile'?'#728c7f':'#a37447';padPen.lineWidth=item==='tile'?5:3;padPen.beginPath();padPen.moveTo(55,y);padPen.lineTo(457,y);padPen.stroke();}
          if(item==='tile')for(let x=162;x<450;x+=144){padPen.beginPath();padPen.moveTo(x,58);padPen.lineTo(x,455);padPen.stroke();}
        }
        const centers=[[150,155],[355,155],[150,348],[355,348]],spot=centers[Math.min(2,task.step)]!;
        wipeCells.forEach(([col,row],index)=>{
          if(wiped.has(index)||wiped.size>=10)return;
          const x=spot[0]+col*18,y=spot[1]+row*18,g=padPen.createRadialGradient(x,y,1,x,y,13+index%4*3);g.addColorStop(0,'#75503dbd');g.addColorStop(1,'#92694a00');padPen.fillStyle=g;padPen.beginPath();padPen.ellipse(x,y,15,8,(index%3-.8)*.45,0,Math.PI*2);padPen.fill();
        });
      }
      padSurfaceKey=task.action+':'+task.title+':'+task.step+':'+Array.from(wiped).sort((a,b)=>a-b).join(',');
    }
    function scenePoint(event:PointerEvent,task:NonNullable<typeof chore>){
      const bounds=canvas.getBoundingClientRect();
      cursor.set((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2);
      ray.setFromCamera(cursor,camera);
      const vertical=task.action==='paint'||task.action==='pin';
      const station=targetRef.current?cameras.get(targetRef.current):undefined;
      const prop=workProps.get(task.action);
      const level=task.action==='wipe'?stoveAnchor(task.step).y:task.action==='slice'||task.action==='polish' ? boardTarget.y + .027 :
        task.action==='stir'?potTarget.y:task.action==='fold'||task.action==='sort'?basketTarget.y:prop?.position.y??station?.y??.8;
      plane.normal.copy(vertical?normalZ:normalY);
      plane.constant=vertical?-artworkAnchor.z:-level;
      return ray.ray.intersectPlane(plane,hit);
    }
    function visibleTarget(task:NonNullable<typeof chore>,p:T.Vector3){
      const action=task.action;
      if(action==='paint')return Math.abs(p.x-artworkAnchor.x)<.33&&Math.abs(p.y-artworkAnchor.y)<.31;
      if(action==='slice')return Math.abs(p.x-boardTarget.x)<.38&&Math.abs(p.z-boardTarget.z)<.35;
      if(action==='smooth'){const grip=corner(task.step);return !!grip&&Math.hypot(p.x-grip.x,p.z-grip.z)<.35;}
      if(action==='polish')return Math.hypot(p.x-clothAnchor(task.step).x,p.z-clothAnchor(task.step).z)<.26;
      if(action==='wipe')return Math.hypot(p.x-stoveAnchor(task.step).x,p.z-stoveAnchor(task.step).z)<.26;
      if(action==='stir')return Math.hypot(p.x-potTarget.x,p.z-potTarget.z)<.22;
      if(action==='sort'||action==='fold')return Math.hypot(p.x-basketTarget.x,p.z-basketTarget.z-.40)<.67;
      const anchor=workProps.get(action)?.position;
      if(!anchor)return false;
      return Math.hypot(p.x-anchor.x,(action==='pin'?p.y-anchor.y:p.z-anchor.z))<.45;
    }
    function strokePaint(p:T.Vector3){
      if(Math.abs(p.x-artworkAnchor.x)>=.33||Math.abs(p.y-artworkAnchor.y)>=.31){lastPaint=false;return;}
      if(!lastPaint){activeInk.push([]);lastPaint=true;}
      const path=activeInk[activeInk.length-1]!;
      const uv=new T.Vector2(.5+(p.x-artworkAnchor.x)/.66,.5-(p.y-artworkAnchor.y)/.62), previous=path[path.length-1];
      const distance=previous?.distanceTo(uv)??0;
      if(previous&&distance<.005)return;
      if(previous)inkDistance+=distance;
      if(path.length<550)path.push(uv);inkRevision++;
      cutProgress=Math.min(1,inkDistance/.64);
    }
    function controlPoint(event:PointerEvent,task:NonNullable<typeof chore>){
      if(event.currentTarget===canvas)return scenePoint(event,task);
      const rect=pad.getBoundingClientRect();
      const u=T.MathUtils.clamp((event.clientX-rect.left)/rect.width,.002,.998),v=T.MathUtils.clamp((event.clientY-rect.top)/rect.height,.002,.998);
      pad.style.setProperty('--pad-x',u*100+'%');pad.style.setProperty('--pad-y',v*100+'%');
      if(task.action==='paint')return hit.set(artworkAnchor.x+(u-.5)*.66,artworkAnchor.y-(v-.5)*.62,artworkAnchor.z);
      if(task.action==='slice')return hit.set(boardTarget.x-.15+task.step*.081+(u-.5)*.29,boardTarget.y+.028,boardTarget.z+(v-.5)*.62);
      if(task.action==='wipe'||task.action==='polish'||task.action==='stir'){
        const anchor=task.action==='wipe'?stoveAnchor(task.step):task.action==='polish'?clothAnchor(task.step):potTarget;
        return hit.set(anchor.x+(u-.5)*.43,anchor.y,anchor.z+(v-.5)*.37);
      }
      if(task.action==='smooth'){
        const anchor=corner(task.step);
        if(anchor)return hit.set(anchor.x+(u-.5)*.89,anchor.y,anchor.z+(v-.5)*.89);
      }
      if(task.action==='fold'||task.action==='sort')return hit.set(basketTarget.x+(u-.5)*.72,basketTarget.y,basketTarget.z+.40+(v-.5)*.72);
      const anchor=workProps.get(task.action)?.userData.anchor as T.Vector3|undefined;
      if(anchor)return hit.set(anchor.x+(u-.5)*.70,anchor.y+(task.action==='pin'?(v-.5)*-.58:0),anchor.z+(v-.5)*.70);
      return null;
    }
    const inputDown=(event:PointerEvent)=>{
      const device=event.currentTarget as HTMLElement;
      device.setPointerCapture(event.pointerId);
      const task=choreAction.current;
      if(!task){drag=event.clientX;return;}
      if(task.busy||(task.action==='slice'&&!climbed))return;
      const p=controlPoint(event,task);
      if(!p||(!visibleTarget(task,p)&&device===canvas))return;
      pad.dataset.grabbing='true';
      cutPointer=event.pointerId;startHit.copy(p);lastHit.copy(p);toolOn.copy(p);cutProgress=0;touchedTarget=true;
      if(cleaningAction(task.action)){
        const key=task.title+':'+task.step;
        if(wipeKey!==key){wipeKey=key;wiped.clear();}
        cutProgress=wipeProgress();
      }
      if(task.action==='smooth'){
        const key=task.title+':'+task.step;
        if(smoothKey!==key){smoothKey=key;savedSmooth=0;}
        cutProgress=savedSmooth;
      }
      if(task.action==='paint'){
        if(activeInk.length<100)activeInk.push([]);
        lastPaint=true;strokePaint(p);
      }
    };
    const inputMove=(event:PointerEvent)=>{
      if(cutPointer===event.pointerId){
        const task=choreAction.current;
        if(!task)return;
        const p=controlPoint(event,task);
        if(!p)return;
        const action=task.action, delta=Math.hypot(p.x-lastHit.x,p.z-lastHit.z);
        if(action==='paint'){strokePaint(p);return;}
        if(action==='smooth'){
          pullX=p.x-startHit.x;pullZ=p.z-startHit.z;
          const signX=task.step%2?1:-1,signZ=task.step>=2?1:-1;
          const along=(p.x-lastHit.x)*signX+(p.z-lastHit.z)*signZ;
          cutProgress=Math.min(1,cutProgress+Math.max(0,along)/.40);
          savedSmooth=cutProgress;toolOn.copy(p);
        }else if(action==='slice'){
          const cutX=boardTarget.x-.15+task.step*.081;
          toolOn.set(cutX,p.y,p.z);
          if(Math.abs(p.x-cutX)<.22&&Math.abs(p.z-boardTarget.z)<.34)
            cutProgress=Math.max(cutProgress,Math.min(1,Math.abs(p.z-startHit.z)/.31));
        }else if(cleaningAction(action)){
          toolOn.copy(p);
          coverSurface(task,p);
        }else if(action==='dust'||action==='stir'){
          toolOn.copy(p);
          if(visibleTarget(task,p)&&visibleTarget(task,lastHit))cutProgress=Math.min(1,cutProgress+delta/(action==='stir'?.61:.36));
        }else{
          toolOn.copy(p);
          cutProgress=Math.min(1,Math.hypot(p.x-startHit.x,p.z-startHit.z,p.y-startHit.y)/.26);
        }
        lastHit.copy(p);return;
      }
      if(drag!==null){yaw-=(event.clientX-drag)*.009;drag=event.clientX;}
    };
    const inputEnd=(event:PointerEvent)=>{
      if(event.type==='pointerup'&&cutPointer===event.pointerId&&touchedTarget&&cutProgress>=1&&!choreAction.current?.busy){
        cutAt=performance.now();inkDistance=0;choreAction.current?.run();
      }
      cutPointer=null;cutProgress=0;drag=null;touchedTarget=false;pullX=pullZ=0;
      delete pad.dataset.grabbing;
    };
    for(const device of [canvas,pad] as HTMLElement[]){
      device.addEventListener('pointerdown',inputDown);
      device.addEventListener('pointermove',inputMove);
      ['pointerup','pointercancel','lostpointercapture'].forEach(type=>device.addEventListener(type,inputEnd as EventListener));
    }

    window.addEventListener('keydown',onKey);window.addEventListener('keyup',offKey);window.addEventListener('blur',blur);
    const resize=new ResizeObserver(()=>{
      const w=host.clientWidth,h=host.clientHeight;
      if(w>0&&h>0){renderer.setSize(w,h,false);perspective.aspect=w/h;perspective.updateProjectionMatrix();diorama.left=-6.5*w/h;diorama.right=6.5*w/h;diorama.top=6.5;diorama.bottom=-6.5;diorama.updateProjectionMatrix();closeup.left=-.85*w/h;closeup.right=.85*w/h;closeup.updateProjectionMatrix();}
    });resize.observe(host);
    const blocked=(x:number,z:number)=>Math.abs(x)>W/2-.23||Math.abs(z)>D/2-.26||
      pieces.some(piece=>Math.abs(x-piece.x)<piece.w/2+.13&&Math.abs(z-piece.z)<piece.d/2+.13);
    const markerGeometry=new T.ConeGeometry(.12,.25,6);
    const markerMaterial=new T.MeshBasicMaterial({color:0xf6bd54,depthTest:false});
    const choreMarker=new T.Mesh(markerGeometry,markerMaterial);
    choreMarker.rotation.z=Math.PI;choreMarker.renderOrder=10;scene.add(choreMarker);
    const route:T.Vector2[]=[];
    const step=.24;
    function guideTo(destination:Piece){
      const start=[Math.round(position.x/step),Math.round(position.z/step)] as const;
      const queue:{x:number;z:number;previous:number}[]=[{x:start[0],z:start[1],previous:-1}];
      const seen=new Set([start.join(',')]);
      for(let i=0;i<queue.length&&i<3400;i++){
        const cell=queue[i]!;
        const x=cell.x*step,z=cell.z*step;
        if(Math.hypot(Math.max(0,Math.abs(x-destination.x)-destination.w/2),
          Math.max(0,Math.abs(z-destination.z)-destination.d/2))<.72){
          let index=i;
          while(index>0){const next=queue[index]!;route.unshift(new T.Vector2(next.x*step,next.z*step));index=next.previous;}
          return;
        }
        for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
          const nx=cell.x+dx,nz=cell.z+dz,key=nx+','+nz;
          if(!seen.has(key)&&!blocked(nx*step,nz*step)){seen.add(key);queue.push({x:nx,z:nz,previous:i});}
        }
      }
    }
    let station="";
    const board=pieces.find(piece=>piece.kind==='Letter board')!;
    takePhoto.current=()=>{
      renderer.render(scene,camera);
      const snapshot=document.createElement('canvas');
      const scale=Math.min(1,640/renderer.domElement.width,640/renderer.domElement.height);
      snapshot.width=Math.max(1,Math.round(renderer.domElement.width*scale));
      snapshot.height=Math.max(1,Math.round(renderer.domElement.height*scale));
      snapshot.getContext('2d')!.drawImage(renderer.domElement,0,0,snapshot.width,snapshot.height);
      return snapshot.toDataURL('image/jpeg',.72);
    };
    function draw(now:number){
      const initial=last===0;
      const dt=last?Math.min(.045,(now-last)/1000):.016;last=now;
      const f=Number(pressed.has('KeyW')||pressed.has('ArrowUp'))-Number(pressed.has('KeyS')||pressed.has('ArrowDown'));
      const r=Number(pressed.has('KeyD')||pressed.has('ArrowRight'))-Number(pressed.has('KeyA')||pressed.has('ArrowLeft'));
      if(pressed.has('KeyQ'))yaw+=dt*1.6;
      appliedYaw=T.MathUtils.damp(appliedYaw,yaw,12,dt);
      const sn=Math.sin(appliedYaw),cs=Math.cos(appliedYaw);
      const norm=Math.max(1,Math.hypot(f,r));
      speed.x=T.MathUtils.damp(speed.x,(r*cs-f*sn)*1.95/norm,14,dt);
      speed.y=T.MathUtils.damp(speed.y,(-f*cs-r*sn)*1.95/norm,14,dt);
      if(f||r)route.length=0;
      if(guide.current){
        guide.current=false;route.length=0;
        const destination=pieces.find(piece=>piece.kind===targetRef.current);
        if(destination)guideTo(destination);
      }
      if(route.length){
        let distance=dt*2.7;
        while(route.length&&distance>0){
          const waypoint=route[0]!;
          const dx=waypoint.x-position.x,dz=waypoint.y-position.z,remaining=Math.hypot(dx,dz);
          if(remaining<=distance){
            position.x=waypoint.x;position.z=waypoint.y;
            distance-=remaining;route.shift();
          }else{
            position.x+=dx*distance/remaining;position.z+=dz*distance/remaining;
            distance=0;
          }
        }
        speed.set(0,0);
      }else{
        if(!blocked(position.x+speed.x*dt,position.z))position.x+=speed.x*dt;
        if(!blocked(position.x,position.z+speed.y*dt))position.z+=speed.y*dt;
      }
      const near=Math.hypot(position.x-stepPosition.x,position.z-stepPosition.z)<1.17;
      if(near!==closeToStep){closeToStep=near;setNearStep(near);}
      if(stepIntent.current){
        stepIntent.current=false;
        if(near||climbed){
          climbed=!climbed;setOnStep(climbed);
          if(climbed){position.x=stepPosition.x;position.z=stepPosition.z;}
        }
      }
      if(climbed&&!near){climbed=false;setOnStep(false);}
      position.y=T.MathUtils.damp(position.y,climbed?stepPosition.y:0,9,dt);
      const walking=route.length?2.7:speed.length();
      avatar.position.copy(position);
      avatar.rotation.y=appliedYaw;
      body.position.y=.22+Math.sin(now*.016)*walking*.014;
      legs.forEach((leg,i)=>leg.rotation.x=Math.sin(now*.013+i*Math.PI)*walking*.25);
      const wanted=Math.hypot(position.x-board.x,position.z-board.z)<1.17;
      if(wanted!==around){around=wanted;setNearBoard(wanted);}
      const distanceTo=(piece:typeof pieces[number])=>Math.hypot(
        Math.max(0,Math.abs(position.x-piece.x)-piece.w*.5),
        Math.max(0,Math.abs(position.z-piece.z)-piece.d*.5),
      );
      const destination=pieces.find(piece=>piece.kind===targetRef.current);
      const target=destination&&distanceTo(destination)<.95?destination:undefined;
      choreMarker.visible=Boolean(destination&&!target);
      if(destination){
        choreMarker.position.set(destination.x,destination.h+.48+Math.sin(now*.004)*.07,destination.z);
        const angle=Math.atan2(destination.x-position.x,position.z-destination.z)-appliedYaw;
        if(direction.current)direction.current.style.transform='rotate('+angle+'rad)';
      }
      const closest=target?.kind??pieces.find(piece=>distanceTo(piece)<.48)?.kind??"";
      const reached=closest;
      if(reached!==station){station=reached;stationAction.current?.(station);}
      arms.forEach(({shoulder,elbow},i)=>{
        shoulder.rotation.x=Math.sin(now*.013+i*Math.PI)*walking*.18;
        shoulder.rotation.z=i===0?-.12:.12;
        elbow.rotation.x=-.19-walking*.035;
      });
      avatar.visible=!cameraMode.current;
      const third=!cameraMode.current;
      camera=choreAction.current?closeup:third&&overview.current?diorama:perspective;rightWall.visible=camera!==diorama;
      const distance=third?1.95:.015;
      const cameraX=position.x+sn*distance,cameraZ=position.z+cs*distance;
      eye.set(T.MathUtils.clamp(cameraX,-W/2+.16,W/2-.16),position.y+(third?1.43:.47),T.MathUtils.clamp(cameraZ,-D/2+.16,D/2-.16));
      look.set(position.x-sn*(third?.7:2),position.y+.47,position.z-cs*(third?.7:2));
      if(initial)camera.position.copy(eye);

      const active=choreAction.current, slicing=active?.action==='slice',polishing=active?.action==='polish';
      if(active?.action==='smooth'&&smoothKey!==active.title+':'+active.step){smoothKey=active.title+':'+active.step;savedSmooth=0;}
      const stirring=active?.action==='stir', progress=active?.step??0;
      const laundering=['fold','sort'].includes(active?.action??'');
      const chosen=(slicing ? active?.item??'apple' : 'apple') as Food;
      if(!foods.has(chosen)&&foodPresets.some(food=>food.item===chosen)){
        const food=foodModel(chosen,seed);food.root.position.copy(boardTarget);
        food.root.position.y+=(chosen==='banana'||chosen==='carrot'||chosen==='cucumber'?.099:.175);
        foods.set(chosen,food);scene.add(food.root);
      }
      for(const [name,food] of foods){
        food.root.visible=name===chosen&&!polishing;
        if(food.root.visible)food.present(slicing?progress:0,Math.max(0,1-(now-cutAt)/320));
      }
      const cleanKind=(active?.item??'table') as Cleanup;
      if(polishing&&!surfaces.has(cleanKind)&&cleanups.some(item=>item.item===cleanKind)){
        const surface=cleaningSurface(cleanKind,seed);surface.position.copy(boardTarget);
        surfaces.set(cleanKind,surface);scene.add(surface);
      }
      for(const [kind,surface] of surfaces)surface.visible=polishing&&kind===cleanKind;
      const cleaningCoverage=active&&wipeKey===active.title+':'+active.step?wipeProgress():0;
      const cleaning='polish'===active?.action;
      if(active&&cleaningAction(active.action)){
        const key=active.action+':'+active.title+':'+active.step+':'+Array.from(wiped).sort((a,b)=>a-b).join(',');
        if(key!==padSurfaceKey)drawCleaningPad(active);
      }else if(active?.action!=='paint')padSurfaceKey='';
      marks.forEach((mark,index)=>{
        mark.visible=cleaning&&index>=progress;
        mark.scale.y=mark.visible&&index===progress?Math.max(.001,.006*(1-cleaningCoverage)):.006;
        mark.scale.x=mark.visible&&index===progress?.105*(1-.82*cleaningCoverage):.105;
      });
      if(cloth){
        cloth.visible=polishing;
        const blemish=clothAnchor(progress);
        cloth.position.set(cutPointer!==null?toolOn.x:blemish.x-.11,boardTarget.y+.094,cutPointer!==null?toolOn.z:blemish.z-.077);
      }
      laundry.forEach((garment,index)=>{
        garment.visible=laundering;
        if(!laundering)return;
        const step=choreAction.current?.step??0;
        const stroke=cutProgress;
        const packing=index===step?stroke:index<step?1:0;
        garment.position.set(basketTarget.x+(index%2-.5)*.24,basketTarget.y+packing*.035,basketTarget.z+(1-packing)*(.48+Math.floor(index/2)*.22));
        garment.rotation.y=index*.19+packing*.52;
        garment.scale.set(1-packing*.37,1+packing*.42,1-packing*.32);
      });
      if(pot)pot.visible=stirring;
      if(spoon){
        const dx=cutPointer!==null?toolOn.x-potTarget.x:.07;
        const dz=cutPointer!==null?toolOn.z-potTarget.z:.035;
        spoon.position.set(dx,0,dz);
        spoon.rotation.y=Math.atan2(dx,dz);
      }
      if(padProgress)padProgress.value=active?.action==='smooth'?savedSmooth:cleaningAction(active?.action)?cleaningCoverage:cutProgress;
      stoveMarks.forEach(({root,grease},index)=>{
        const cleaning=active?.action==='wipe';
        root.visible=cleaning&&index>=progress;
        grease.material.opacity=index===progress ? .97*(1-cleaningCoverage) : .90;
        for(let crumb=1;crumb<root.children.length;crumb++){
          root.children[crumb].visible=index!==progress||crumb>=cleaningCoverage*root.children.length;
        }
      });
      const working=active&&workProps.get(active.action);
      const painting=active?.action==='paint';
      const workFocus=(working||painting)&&targetRef.current?cameras.get(targetRef.current):undefined;
      artwork.visible=painting;
      if(painting){
        if(inkTask!==active.title){inkTask=active.title;activeInk.length=0;inkDistance=0;inkRevision++;}
        const points=motif(active.title), version=inkTask+':'+inkRevision;
        if(paintVersion!==version){
          paintVersion=version;
          const paperWash=paintContext.createLinearGradient(0,0,512,512);paperWash.addColorStop(0,'#fff8e9');paperWash.addColorStop(1,'#f0d8af');
          paintContext.fillStyle=paperWash;paintContext.fillRect(0,0,512,512);
          for(let fleck=0;fleck<430;fleck++){const x=(fleck*173.7+seed*3)%512,y=(fleck*89.3+seed*7)%512;paintContext.fillStyle=fleck%3?'#8f694414':'#ffffff65';paintContext.fillRect(x,y,1+(fleck%3),1);}
          paintContext.strokeStyle='#b88d65';paintContext.lineWidth=12;paintContext.strokeRect(18,18,476,476);
          paintContext.strokeStyle='#fdf1da';paintContext.lineWidth=5;paintContext.strokeRect(27,27,458,458);
          if(!/stripe|crescent|comet/i.test(active.title)){
            paintContext.beginPath();points.forEach(([x,y],i)=>{if(i)paintContext.lineTo(x*512,y*512);else paintContext.moveTo(x*512,y*512);});paintContext.closePath();
            const motifWash=paintContext.createLinearGradient(160,150,360,360);motifWash.addColorStop(0,'#f7d17c8c');motifWash.addColorStop(1,'#e6906860');paintContext.fillStyle=motifWash;paintContext.fill();
          }
          paintContext.lineWidth=8;paintContext.strokeStyle='#997b65';paintContext.setLineDash([8,10]);drawMotif(points,points.length-1);
          paintContext.setLineDash([]);paintContext.lineWidth=19;paintContext.lineCap='round';paintContext.lineJoin='round';
          paintContext.strokeStyle='#a53b54';
          for(const line of activeInk){
            paintContext.beginPath();
            line.forEach((v,i)=>{if(i)paintContext.lineTo(v.x*512,v.y*512);else paintContext.moveTo(v.x*512,v.y*512);});
            paintContext.stroke();
          }
          artTexture.needsUpdate=true;
          if(padInkRev!==inkRevision){padPen.clearRect(0,0,512,512);padPen.drawImage(paper,0,0);padInkRev=inkRevision;}
        }
      }
      const stroke=active?.action==='smooth'?savedSmooth:cutProgress;
      for(const [action,prop] of workProps){
        prop.visible=prop===working;
        if(!prop.visible)continue;
        prop.position.copy(prop.userData.anchor);
        const step=active?.step??0;
        if(action==='smooth'){
          sheet?.update((step+stroke)/4,pullX,pullZ);
          prop.children.slice(1).forEach((object,i)=>{object.visible=i===step;});
          continue;
        }
        if(action==='dust'||action==='wipe'){
          const brush=prop.children[0], stain=action==='wipe'?stoveAnchor(step):prop.position;
          if(brush)brush.position.set((cutPointer!==null?toolOn.x:stain.x-.09)-prop.position.x,.047,(cutPointer!==null?toolOn.z:stain.z-.07)-prop.position.z);
          prop.children.slice(1).forEach((object,i)=>{object.visible=i>=step+(stroke>.5?1:0);});
          continue;
        }
        const across=Math.sin(stroke*Math.PI*2);
        if(['pin','stack','fluff'].includes(action)){
          prop.position.y+=stroke*.24+step*.055;
          prop.rotation.z=stroke*.14;
          if(action==='fluff')prop.scale.y=1+.8*stroke+.4*step;
        }else{
          prop.position.x+=step*.17+across*.16;
          prop.rotation.y=across*.22;
          if(action==='paint'||action==='wipe')prop.children.forEach((part,index)=>{part.visible=index===0||index<=(action==='paint'?step:4-step);});
        }
      }
      if(blade)blade.visible=slicing;
      if(blade&&(slicing||polishing)){
        const stroke=Math.max(cutProgress,Math.max(0,1-(now-cutAt)/320));
        blade.position.set(boardTarget.x-.15+progress*.081,boardTarget.y+.28-stroke*.26,cutPointer!==null?toolOn.z:boardTarget.z-.11);
        blade.rotation.y=-Math.PI*.50;
        blade.rotation.x=-stroke*.26;
        const framing=cuttingCamera.set(boardTarget.x+.42,boardTarget.y+.67,boardTarget.z+.82);
        camera.position.lerp(framing,1-Math.exp(-7*dt));
        camera.lookAt(boardTarget);
      }else if(workFocus){
        workVector.copy(workFocus).add(painting?cuttingCamera.set(0,.04,1.03):active?.action==='smooth'?cuttingCamera.set(.43,1.81,1.46):cuttingCamera.set(.57,.76,1.22));
        camera.position.lerp(workVector,1-Math.exp(-7*dt));
        camera.lookAt(workFocus);
      }else if(laundering){
        camera.position.lerp(cuttingCamera.set(basketTarget.x+.43,basketTarget.y+.83,basketTarget.z+1.02),1-Math.exp(-7*dt));
        camera.lookAt(basketTarget.x,basketTarget.y,basketTarget.z+.3);
      }else if(stirring){
        camera.position.lerp(cuttingCamera.set(potTarget.x+.43,potTarget.y+.68,potTarget.z+.82),1-Math.exp(-7*dt));
        camera.lookAt(potTarget);
      }else{
        if(camera===diorama){camera.position.lerp(cuttingCamera.set(9,11,12),1-Math.exp(-7*dt));camera.lookAt(0,.35,0);}
        else{camera.position.lerp(eye,1-Math.exp(-11*dt));camera.lookAt(look);}
      }
      renderer.render(scene,camera);
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return ()=>{
      ad.dispose();
      savedPosition.current={x:position.x,z:position.z,yaw};
      takePhoto.current=null;
      cancelAnimationFrame(frame);resize.disconnect();pressed.clear();
      window.removeEventListener('keydown',onKey);window.removeEventListener('keyup',offKey);window.removeEventListener('blur',blur);
      window.removeEventListener('keydown',onCutKey);
      for(const device of [canvas,pad] as HTMLElement[]){
        device.removeEventListener('pointerdown',inputDown);
        device.removeEventListener('pointermove',inputMove);
        ['pointerup','pointercancel','lostpointercapture'].forEach(type=>device.removeEventListener(type,inputEnd as EventListener));
      }
      scene.traverse(object=>{
        object.userData.dispose?.();
        if(object instanceof T.Mesh){
          object.geometry.dispose();
          for(const mat of Array.isArray(object.material)?object.material:[object.material])mat.dispose();
        }
      });
      naturalWood.dispose();upholstery.dispose();reflection.dispose();
      markerGeometry.dispose();markerMaterial.dispose();artTexture.dispose();artGeometry.dispose();artMaterial.dispose();
      geometry.dispose();sphere.dispose();materials.forEach(material=>material.dispose());renderer.dispose();canvas.remove();
    };
  },[seed,furnishings,lookStyle]);

  return <section className="room-scene" aria-label="Playable room">
    <div className="room-navigation">
      <div ref={panel} className="room-viewport" />
      <aside className="chore-pad-card" hidden={!chore||unavailable||chore.action==='slice'&&!onStep}>
        <strong>{chore?.title}</strong>
        <p>{chore?.action==='wipe'||chore?.action==='polish'?'Sweep the cloth across the whole dark spot. You can lift the cloth between passes.':chore?.action==='smooth'?'Pull in the arrow’s direction to flatten this corner. You can use several short drags.':chore?.action==='stir'?'Swirl the spoon around the middle.':chore?.action==='paint'?'Paint here with your finger or mouse.':'Drag here to move the tool in the room.'}</p>
        <div ref={controlPad} className="chore-pad" data-corner={chore?.step} data-action={chore?.action} aria-label="Chore control pad">
          <canvas width="512" height="512" aria-hidden="true" />
          <span className="pad-target" aria-hidden="true" />
          {chore?.action==='smooth'&&<span className="quilt-pull" aria-hidden="true">{['↖','↗','↙','↘'][Math.min(3,chore.step)]}</span>}
          <span className="pad-tool" aria-hidden="true" />
        </div>
        <progress value="0" max="1" aria-label="Current gesture progress" />
      </aside>
      {targetStation&&!chore&&!unavailable&&<div className="room-waypoint">
        <span ref={direction} aria-hidden="true">↑</span> {targetStation}
        <button type="button" onClick={()=>{guide.current=true;}}>Walk there</button>
      </div>}
    </div>
    {unavailable && <p>WebGL is unavailable. You can still open the room’s letter board.</p>}
    <div className="room-controls">
      {moves.map(([label,code])=><button key={code} aria-label={'Move '+label}
        onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);keys.current.add(code);}}
        onPointerUp={()=>keys.current.delete(code)} onLostPointerCapture={()=>keys.current.delete(code)}>{label}</button>)}
      <button aria-pressed={isOverview&&!first} onClick={()=>{overview.current=!overview.current;cameraMode.current=false;setFirst(false);setOverview(overview.current);}}>{isOverview?'Third-person follow':'Room overview'}</button>
      <button onClick={()=>{overview.current=false;setOverview(false);cameraMode.current=!cameraMode.current;setFirst(cameraMode.current);}}>{first?'Third person':'First person'}</button>
      {onPostcard&&!unavailable&&<button onClick={()=>{const image=takePhoto.current?.();if(image)onPostcard(image);}}>Take a postcard photo</button>}
      {(nearStep||onStep)&&<button type="button" onClick={()=>{stepIntent.current=true;}}>{onStep?'Step down':'Climb the kitchen steps'}</button>}
      {chore?.action==='slice' &&<p role="status">{onStep ? 'Pull the blade through the food to separate the next slice.' : 'Climb the kitchen steps to reach the cutting board.'}</p>}
      {chore&&['fold','sort'].includes(chore.action)&&<p role="status">Drag the garment itself toward the basket.</p>}
      {chore?.action==='stir' &&<p role="status">Stir inside the rim of the pot.</p>}
      {chore?.action==='polish'&&<p role="status">Rub the next dark spot with the brush until it lifts.</p>}
      {chore?.action==='paint'&&<p role="status">Paint directly on the paper with your mouse or finger. The dotted outline is a guide.</p>}
      {chore?.action==='smooth'&&<p role="status">Grab the highlighted corner and pull outward until it lies flat.</p>}
      {chore&&!['slice','polish','stir','fold','sort','paint','smooth'].includes(chore.action)&&<p role="status">{chore.label}. Drag the highlighted object.</p>}
      {nearBoard&&<button onClick={()=>boardAction.current()}>Read letters</button>}
    </div>
    <p>Move with WASD or the arrows. Drag to look around. Press E to do a nearby chore or read the letter board.</p>
  </section>;
}
