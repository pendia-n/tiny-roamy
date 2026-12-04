import * as THREE from 'three';
import {activeCampaigns,campaignImage,drawCampaigns} from './world-campaigns.js';

export function sponsorPanel({scene,canvas,camera,position,duration,storageKey,active=()=>true}) {
 const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
 const panel=new THREE.Mesh(new THREE.PlaneGeometry(1,1),material);
 panel.position.set(...position);
 panel.visible=false;
 scene.add(panel);
 let stopped=false, busy=false, selected=null, until=0;
 if(storageKey){
  try{const saved=JSON.parse(localStorage.getItem(storageKey));selected=saved?.id??null;until=saved?.until??0;}catch{}
 }
 let link=null,expires=0,displayed=null;
 function clear(){panel.visible=false;link=null;displayed=null;material.map?.dispose();material.map=null;material.needsUpdate=true;}
 async function refresh(){
  if(stopped||busy)return;
  if(!active()){clear();return;}
  if(expires&&expires<=Date.now())clear();
  busy=true;
  try{
   const rows=await activeCampaigns();
   if(stopped||!active())return;
   const now=Date.now();
   let campaign=rows.find(row=>row.id===selected);
   if(!campaign||now>=until){
    campaign=drawCampaigns(rows,1)[0];
    selected=campaign?.id??null;
    until=now+duration;
    if(storageKey){try{localStorage.setItem(storageKey,JSON.stringify({id:selected,until}));}catch{}}
   }
   if(!campaign){clear();return;}
   if(displayed===campaign.id)return;
   const image=await campaignImage(campaign);
   if(stopped||!active()||!image)return;
   clear();
   const map=new THREE.Texture(image);map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;
   material.map=map;material.needsUpdate=true;
   panel.scale.set(1.75,1.75*image.height/image.width,1);
   expires=campaign.ends?campaign.ends*1000:0;
   link=campaign.link;displayed=campaign.id;panel.visible=true;
  }finally{busy=false;}
 }
 function click(event){
  if(!panel.visible||!link||!active())return;
  const rect=canvas.getBoundingClientRect();
  const ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera());
  if(!ray.intersectObject(panel).length)return;
  event.stopImmediatePropagation();
  window.open(link,'_blank','noopener,noreferrer');
 }
 canvas.addEventListener('pointerdown',click,true);
 const interval=setInterval(refresh,30_000);
 void refresh();
 return {refresh,clear,dispose(){stopped=true;clearInterval(interval);canvas.removeEventListener('pointerdown',click,true);scene.remove(panel);clear();panel.geometry.dispose();material.dispose();}};
}
