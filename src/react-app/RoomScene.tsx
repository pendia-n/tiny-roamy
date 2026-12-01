import { useEffect, useRef, useState } from "react";
import { palettes, skin, clothes, hair, type Furnishings, type Look } from "../furnishings";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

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

export function RoomScene({seed, onBoard, onPostcard, onStation, targetStation, chore, furnishings, lookStyle}: {seed:number; onBoard:()=>void; onPostcard?:(image:string)=>void; onStation?:(station:string)=>void; targetStation?:string; chore?:{label:string;action:string;item?:string;step:number;run:()=>void;busy:boolean}; furnishings?:Furnishings; lookStyle:Look}) {
  const takePhoto=useRef<(()=>string)|null>(null);
  const savedPosition=useRef({x:0,z:2.3,yaw:0});
  const panel=useRef<HTMLDivElement>(null);
  const direction=useRef<HTMLSpanElement>(null);
  const guide=useRef(false);
  const keys=useRef(new Set<string>());
  const cameraMode=useRef(false);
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
    renderer.toneMappingExposure=1.35;
    host.append(renderer.domElement);
    const scene=new T.Scene();
    scene.add(new T.HemisphereLight(0xffeed9,0x8292ae,2.4));
    const sun=new T.DirectionalLight(0xffe6be,2.6);
    sun.position.set(-5,9,5);scene.add(sun);
    const camera=new T.PerspectiveCamera(54,1,.04,65);
    const palette=[0xbb604b,0x518a77,0x7394af,0xe3aa55,0xa67daa];
    const shifted=seed>>>7;
    const W=11+(seed%3)*.65,D=9+(shifted%3)*.5;
    const orientation=(seed&1) ? 1 : -1;
    let fruitModel:T.Group|undefined, blade:T.Group|undefined, cloth:T.Group|undefined, pot:T.Group|undefined, spoon:T.Group|undefined;
    const slices:T.Object3D[][]=[];
    const marks:T.Mesh[]=[];
    const laundry:T.Group[]=[];
    const workProps=new Map<string,T.Group>();
    const cameras=new Map<string,T.Vector3>();
    const workVector=new T.Vector3();
    function staged(action:string,x:number,y:number,z:number){
      const prop=new T.Group();
      prop.position.set(x,y,z);prop.visible=false;scene.add(prop);
      prop.userData.anchor=prop.position.clone();
      workProps.set(action,prop);
      return prop;
    }
    const foods=new Map<string,T.Group>();
    const boardTarget=new T.Vector3(), cuttingCamera=new T.Vector3(), stepPosition=new T.Vector3(), potTarget=new T.Vector3(), basketTarget=new T.Vector3();
    const pieces=roomPieces.map((piece,index)=>({...piece,x:piece.x*orientation+(index===5?0:((seed>>>(index*3))%5-2)*.11),z:piece.z+(index===5?0:((seed>>>(index*2+9))%5-2)*.11)}));
    const geometry=new RoundedBoxGeometry(1,1,1,2,.075);
    const sphere=new T.SphereGeometry(1,14,9);
    const materials=new Map<number,T.MeshStandardMaterial>();
    function item(color:number,x:number,y:number,z:number,w:number,h:number,d:number,parent:T.Object3D=scene,shape:T.BufferGeometry=geometry) {
      let material=materials.get(color);
      if(!material){material=new T.MeshStandardMaterial({color,roughness:.74});materials.set(color,material);}
      const mesh=new T.Mesh(shape,material);
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
      return mesh;
    }
    function color(slot:keyof Furnishings, fallback:number){
      const style=furnishings?.[slot]??-1;
      return style<0 ? fallback : palettes[style%6]!.color;
    }
    function scalloped(slot:keyof Furnishings){return (furnishings?.[slot]??-1)>=6;}
    item(0xad8155,0,-.17,0,W,.32,D);
    for(let i=0;i<20;i++)item(i%3===0?0xd4ad79:0xe1bb87,0,-.045,(i-9.5)*D/20,W,.09,D/20-.012);
    const wall=palette[(seed>>>4)%palette.length]!;
    item(wall,0,1.35,-D/2,W,2.7,.16);
    item(wall,-W/2,1.35,0,.16,2.7,D);
    item(wall,W/2,1.35,0,.16,2.7,D);
    for(let i=-1;i<=1;i++)item(0xadccd1,i*.76,1.85,-D/2+.11,.7,1.0,.07);
    item(0xf4ddae,0,1.3,-D/2+.12,2.38,.13,.16);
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
        const dust=staged('dust',x-.72,.7,z+.23);
        item(0x926a45,0,.045,0,.36,.065,.09,dust,finish);
        for(let i=0;i<7;i++)item(0xdac99f,.105+(i%3)*.035,-.005,(i-3)*.019,.08,.08,.025,dust);
        if(scalloped('sofa')){
          item(accent,x,.32,z,w,.46,d);
          for(const side of [-1,0,1])item(accent,x+side*.85,.83,z-d*.32,1.08,.75,.49,scene,sphere);
          item(accent,x+w*.35,.43,z+.39,.85,.39,1.38);
          item(0xf3cb8b,x-.45,.55,z+.12,1.64,.18,.89);
          item(0xffdfae,x+.9,.66,z+.16,.5,.5,.23,scene,sphere);
        } else {
          item(accent,x,.32,z,w,.46,d);item(accent,x,.78,z-d*.38,w,.56,.30);
          for(const side of [-1,1]){
            item(accent,x+side*w*.43,.56,z,.36,.53,d);
            item(0xf3cb8b,x+side*.63,.58,z+.16,1.16,.19,d*.66);
          }
        }
      } else if(kind==='Bed'){
        cameras.set('Bed',new T.Vector3(x,.74,z));
        const quilt=staged('smooth',x,.736,z+.42);
        for(let i=0;i<4;i++)item(i%2?0xa9ada1:0xd9b7a3,0,.012,i*.14-.22,w*.78,.027,.12,quilt,finish);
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
        item(color("table",0x8e5e3d),x,.91,z,w,.16,d,scene,finish);
        for(const dx of [-.7,.7])for(const dz of [-.47,.47])item(0x866044,x+dx,.41,z+dz,.12,.82,.12);
        const fruit=new T.Group();fruit.position.set(x+.29,1.12,z+.13);scene.add(fruit);fruitModel=fruit;foods.set('apple',fruit);boardTarget.copy(fruit.position);
        const profile=[new T.Vector2(0,-.155),new T.Vector2(.11,-.18),new T.Vector2(.25,-.11),
          new T.Vector2(.285,.02),new T.Vector2(.264,.135),new T.Vector2(.17,.18),new T.Vector2(.07,.135),new T.Vector2(0,.122)];
        const peel=new T.LatheGeometry(profile,32);
        const points=peel.attributes.position;
        for(let i=0;i<points.count;i++){
          const a=Math.atan2(points.getZ(i),points.getX(i));
          const lobes=1+.055*Math.cos(a*5);
          points.setX(i,points.getX(i)*lobes);
          points.setZ(i,points.getZ(i)*lobes);
        }
        peel.computeVertexNormals();
        const apple=new T.Mesh(peel,new T.MeshStandardMaterial({color:0xb83327,roughness:.43}));
        apple.scale.setScalar(.68);fruit.add(apple);
        item(0x634331,.012,.126,0,.023,.12,.026,fruit).rotation.z=-.22;
        item(0x698a45,.073,.173,.013,.12,.023,.045,fruit,sphere).rotation.z=.28;
        const banana=new T.Group();banana.position.copy(fruit.position);scene.add(banana);foods.set('banana',banana);
        const curve=new T.CatmullRomCurve3([
          new T.Vector3(-.25,.04,-.04),new T.Vector3(-.13,-.03,.04),new T.Vector3(.05,-.028,.07),new T.Vector3(.2,.04,.01),new T.Vector3(.25,.095,-.08)
        ]);
        const peelShape=new T.TubeGeometry(curve,24,.059,7,false);
        const bananaSkin=new T.Mesh(peelShape,new T.MeshStandardMaterial({color:0xe9b936,roughness:.65}));banana.add(bananaSkin);
        for(const side of [0,1]){
          const tip=curve.getPoint(side);item(0x645122,tip.x,tip.y+.012,tip.z,.041,.045,.04,banana,sphere);
        }
        banana.userData.dispose=()=>{peelShape.dispose();bananaSkin.material.dispose();};
        const cake=new T.Group();cake.position.copy(fruit.position);scene.add(cake);foods.set('cake',cake);
        for(let layer=0;layer<5;layer++){
          item(layer%2?0xf9df9e:0xb76f41,0,layer*.059-.093,0,.39,.066,.31,cake,finish);
        }
        for(const dx of [-.12,0,.12])item(0xb83042,dx,.175,0,.065,.044,.067,cake,sphere);
        item(0x99654c,x+.27,1.016,z+.12,.73,.038,.49,scene,finish);
        blade=new T.Group();scene.add(blade);blade.position.set(x+.02,1.052,z+.28);
        item(0x8e9ba0,0,0,0,.23,.016,.063,blade);
        item(0x47362b,-.162,.001,0,.12,.034,.054,blade);
        for(const [crust,filling] of [[0xb83327,0xffdf9f],[0xe9b936,0xffe6aa],[0xb76f41,0xf9df9e]]){
          const pieces=[];
          for(let index=0;index<4;index++){
            const piece=new T.Group();scene.add(piece);piece.visible=false;
            piece.position.set(x+.05+index*.11,1.063,z+.31);
            const shell=crust===0xb76f41?finish:sphere;
            item(crust,0,0,0,.119,.052,.082,piece,shell);
            item(filling,0,.012,0,.103,.038,.071,piece,shell);
            pieces.push(piece);
          }
          slices.push(pieces);
        }
        cloth=new T.Group();cloth.position.set(x-.25,1.014,z-.21);scene.add(cloth);
        item(0x71a387,0,0,0,.22,.031,.18,cloth,finish);
        item(0xcbe0cb,0,.016,.028,.202,.007,.018,cloth);
        for(let index=0;index<3;index++){
          const mark=item(0x684935,x-.42+index*.42,1.004,z-.22,.21,.012,.16,scene,sphere);
          marks.push(mark);
        }
      } else if(kind==='Stove'){
        item(color("stove",0xf1daba),x,h*.5,z,w,h,d);
        cameras.set('Stove',new T.Vector3(x,h,z));
        const wipe=staged('wipe',x-.29,h+.035,z+.28);
        item(0x70a594,0,0,0,.23,.033,.17,wipe,finish);
        for(let i=0;i<4;i++)item(0x94613a,i*.095-.14,.008,.23,.036,.018,.028,wipe,sphere);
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
        const paint=staged('paint',x-.55,1.14,z+.15);
        item(0x70483b,0,0,0,.04,.22,.04,paint).rotation.z=.62;
        for(let i=0;i<4;i++)item(0xa36765,i*.14,-.095+.035*Math.sin(i),0,.085,.026,.016,paint);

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
    let keyboardCut=false, climbed=false, closeToStep=false;
    const onCutKey=(event:KeyboardEvent)=>{
      if(event.code!=='Space')return;
      if(closeToStep&&!climbed&&!event.repeat){event.preventDefault();stepIntent.current=true;return;}
      if(!choreAction.current||choreAction.current.busy)return;
      if(event.target instanceof HTMLElement&&event.target.closest('button,input,textarea,select,dialog'))return;
      event.preventDefault();
      if(event.repeat)return;
      keyboardCut=true;
    };
    const offCutKey=(event:KeyboardEvent)=>{
      if(event.code!=='Space'||!keyboardCut)return;
      keyboardCut=false;
      if(choreAction.current&&!choreAction.current.busy)choreAction.current.run();
    };
    window.addEventListener('keydown',onCutKey);
    window.addEventListener('keyup',offCutKey);
    const offKey=(event:KeyboardEvent)=>pressed.delete(event.code);
    const blur=()=>pressed.clear();
    const canvas=renderer.domElement;
    let cutPointer:number|null=null,cutStart=0,cutProgress=0,cutAt=0,strokeDistance=0,previousX=0,previousY=0;
    canvas.addEventListener('pointerdown',event=>{
      canvas.setPointerCapture(event.pointerId);
      if(choreAction.current&&!choreAction.current.busy){
        cutPointer=event.pointerId;cutStart=event.clientX;previousX=event.clientX;previousY=event.clientY;cutProgress=0;strokeDistance=0;
      }else drag=event.clientX;
    });
    canvas.addEventListener('pointermove',event=>{
      if(cutPointer===event.pointerId){
        const action=choreAction.current?.action;
        const stirring=action==='stir';
        const vertical=action==='pin'||action==='fluff'||action==='stack';
        const dx=event.clientX-previousX,dy=event.clientY-previousY;
        strokeDistance+=stirring?Math.hypot(dx,dy):Math.abs(vertical?dy:dx);
        previousX=event.clientX;previousY=event.clientY;
        const polishing=action==='polish'||action==='wipe'||action==='dust';
        const motion=action==='slice'?Math.abs(event.clientX-cutStart):strokeDistance;
        cutProgress=Math.min(1,motion/Math.max(45,canvas.clientWidth*(stirring?.46:polishing?.29:.17)));
        return;
      }
      if(drag!==null){yaw-=(event.clientX-drag)*.009;drag=event.clientX;}
    });
    canvas.addEventListener('pointerup',event=>{
      if(cutPointer===event.pointerId && cutProgress>=1 && !choreAction.current?.busy){
        cutAt=performance.now();choreAction.current?.run();
      }
      cutPointer=null;cutProgress=0;drag=null;
    });
    for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{drag=null;cutPointer=null;cutProgress=0;});

    window.addEventListener('keydown',onKey);window.addEventListener('keyup',offKey);window.addEventListener('blur',blur);
    const resize=new ResizeObserver(()=>{
      const w=host.clientWidth,h=host.clientHeight;
      if(w>0&&h>0){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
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
      if(closest!==station){station=closest;stationAction.current?.(station);}
      arms.forEach(({shoulder,elbow},i)=>{
        shoulder.rotation.x=Math.sin(now*.013+i*Math.PI)*walking*.18;
        shoulder.rotation.z=i===0?-.12:.12;
        elbow.rotation.x=-.19-walking*.035;
      });
      avatar.visible=!cameraMode.current;
      const third=!cameraMode.current;
      const distance=third?1.95:.015;
      const cameraX=position.x+sn*distance,cameraZ=position.z+cs*distance;
      eye.set(T.MathUtils.clamp(cameraX,-W/2+.16,W/2-.16),position.y+(third?1.43:.47),T.MathUtils.clamp(cameraZ,-D/2+.16,D/2-.16));
      look.set(position.x-sn*(third?.7:2),position.y+.47,position.z-cs*(third?.7:2));
      if(initial)camera.position.copy(eye);

      const slicing=choreAction.current?.action==='slice',polishing=choreAction.current?.action==='polish';
      const stirring=choreAction.current?.action==='stir';
      const laundering=['fold','sort'].includes(choreAction.current?.action??'');
      const progress=slicing?choreAction.current?.step??0:0;
      const chosen=slicing?choreAction.current?.item??'apple':'apple';
      for(const [name,food] of foods){food.visible=name===chosen;if(food.visible)food.scale.setScalar(1-progress*.13);}
      if(fruitModel&&chosen==='apple')fruitModel.scale.setScalar(1-progress*.13);
      const foodIndex=['apple','banana','cake'].indexOf(chosen);
      slices.forEach((group,kind)=>group.forEach((slice,index)=>slice.visible=slicing&&kind===foodIndex&&index<progress));
      marks.forEach((mark,index)=>mark.visible=polishing&&index>=(choreAction.current?.step??0));
      if(cloth){
        cloth.visible=polishing;
        if(polishing){
          cloth.position.x=boardTarget.x-.71+(choreAction.current?.step??0)*.42+Math.sin(cutProgress*Math.PI*4)*.12;
          cloth.position.z=boardTarget.z-.35+cutProgress*.12;
        }
      }
      laundry.forEach((garment,index)=>{
        garment.visible=laundering;
        if(!laundering)return;
        const step=choreAction.current?.step??0;
        const stroke=keyboardCut?1:cutProgress;
        const packing=index===step?stroke:index<step?1:0;
        garment.position.set(basketTarget.x+(index%2-.5)*.24,basketTarget.y+packing*.035,basketTarget.z+(1-packing)*(.48+Math.floor(index/2)*.22));
        garment.rotation.y=index*.19+packing*.52;
        garment.scale.set(1-packing*.37,1+packing*.42,1-packing*.32);
      });
      if(spoon){
        const angle=(cutProgress+(stirring?choreAction.current?.step??0:0)) * Math.PI*2;
        spoon.position.set(Math.cos(angle)*.095,0,Math.sin(angle)*.095);
        spoon.rotation.y=-angle;
      }
      const active=choreAction.current;
      const working=active&&workProps.get(active.action);
      const workFocus=working&&targetRef.current?cameras.get(targetRef.current):undefined;
      const stroke=keyboardCut?1:cutProgress;
      for(const [action,prop] of workProps){
        prop.visible=prop===working;
        if(!prop.visible)continue;
        prop.position.copy(prop.userData.anchor);
        const step=active?.step??0;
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
      if(blade)blade.visible=!polishing;
      if(blade&&(slicing||polishing)){
        const stroke=keyboardCut?1:Math.max(cutProgress,Math.max(0,1-(now-cutAt)/320));
        blade.position.set(boardTarget.x-.31+stroke*.37,boardTarget.y+.15-stroke*.2,boardTarget.z+.05);
        blade.rotation.z=-stroke*.36;
        const framing=cuttingCamera.set(boardTarget.x+.42,boardTarget.y+.67,boardTarget.z+.82);
        camera.position.lerp(framing,1-Math.exp(-7*dt));
        camera.lookAt(boardTarget);
      }else if(workFocus){
        workVector.copy(workFocus).add(cuttingCamera.set(.57,.76,1.22));
        camera.position.lerp(workVector,1-Math.exp(-7*dt));
        camera.lookAt(workFocus);
      }else if(laundering){
        camera.position.lerp(cuttingCamera.set(basketTarget.x+.43,basketTarget.y+.83,basketTarget.z+1.02),1-Math.exp(-7*dt));
        camera.lookAt(basketTarget.x,basketTarget.y,basketTarget.z+.3);
      }else if(stirring){
        camera.position.lerp(cuttingCamera.set(potTarget.x+.43,potTarget.y+.68,potTarget.z+.82),1-Math.exp(-7*dt));
        camera.lookAt(potTarget);
      }else{
        camera.position.lerp(eye,1-Math.exp(-11*dt));
        camera.lookAt(look);
      }
      renderer.render(scene,camera);
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return ()=>{
      savedPosition.current={x:position.x,z:position.z,yaw};
      takePhoto.current=null;
      cancelAnimationFrame(frame);resize.disconnect();pressed.clear();
      window.removeEventListener('keydown',onKey);window.removeEventListener('keyup',offKey);window.removeEventListener('blur',blur);
      window.removeEventListener("keydown",onCutKey);window.removeEventListener("keyup",offCutKey);
      scene.traverse(object=>object.userData.dispose?.());
      markerGeometry.dispose();markerMaterial.dispose();
      geometry.dispose();sphere.dispose();materials.forEach(material=>material.dispose());renderer.dispose();canvas.remove();
    };
  },[seed,furnishings,lookStyle]);

  return <section className="room-scene" aria-label="Playable room">
    <div className="room-navigation">
      <div ref={panel} className="room-viewport" />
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
      <button onClick={()=>{cameraMode.current=!cameraMode.current;setFirst(cameraMode.current);}}>{first?'Third person':'First person'}</button>
      {onPostcard&&!unavailable&&<button onClick={()=>{const image=takePhoto.current?.();if(image)onPostcard(image);}}>Take a postcard photo</button>}
      {(nearStep||onStep)&&<button type="button" onClick={()=>{stepIntent.current=true;}}>{onStep?'Step down':'Climb the kitchen steps'}</button>}
      {chore?.action==='slice' &&<p role="status">Drag across the cutting board, or press and release Space.</p>}
      {chore&&['fold','sort'].includes(chore.action)&&<p role="status">Drag across the clothes to pack them, or press and release Space.</p>}
      {chore?.action==='stir' &&<p role="status">Drag in a circle over the pot, or press and release Space.</p>}
      {chore?.action==='polish'&&<p role="status">Rub the tabletop left and right, or press and release Space.</p>}
      {chore&&!['slice','polish','stir','fold','sort'].includes(chore.action)&&<p role="status">{chore.label}. {['pin','stack','fluff'].includes(chore.action)?'Drag upward in the scene':'Drag across the surface'}, or press and release Space.</p>}
      {nearBoard&&<button onClick={()=>boardAction.current()}>Read letters</button>}
    </div>
    <p>Move with WASD or the arrows. Drag to look around. Press E to do a nearby chore or read the letter board.</p>
  </section>;
}
