(()=>{'use strict';
const $=s=>document.querySelector(s), loading=$('#loading'), progress=$('#progress'), msg=$('#loadmsg');
let scene,camera,renderer,car,roads=[],keys={},paused=false,last=0,vel=0,heading=0,steer=0;
const origin={lat:47.635,lon:19.138}, SCALE=111000, mapKey='dd_osm_dunakeszi_v1';
let joystickSide=localStorage.getItem('dd_joystick_side')||'right';
let joy={active:false,id:null,x:0,y:0};
function say(t,p){msg.textContent=t;progress.style.width=p+'%'}
function local(lat,lon){return {x:(lon-origin.lon)*Math.cos(origin.lat*Math.PI/180)*SCALE,z:-(lat-origin.lat)*SCALE}}
async function loadMap(){
 let data;try{const cached=localStorage.getItem(mapKey);if(cached)data=JSON.parse(cached)}catch(e){}
 if(!data){say('OpenStreetMap-adatok letöltése…',12);
  const box=[47.616,19.112,47.655,19.164];
  const query=`[out:json][timeout:35];(way["highway"](${box.join(',')});way["building"](${box.join(',')});way["natural"="water"](${box.join(',')});way["waterway"](${box.join(',')});way["landuse"~"park|grass|forest"](${box.join(',')}););out body;>;out skel qt;`;
  let err;for(const ep of ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']){try{const r=await fetch(ep,{method:'POST',body:query});if(!r.ok)throw Error('HTTP '+r.status);data=await r.json();break}catch(e){err=e}}
  if(!data)throw err||Error('A térképadat nem érhető el.');
  try{localStorage.setItem(mapKey,JSON.stringify(data))}catch(e){}
 }
 say('Térképhálózat feldolgozása…',40);
 const nodes=new Map(data.elements.filter(e=>e.type==='node').map(n=>[n.id,local(n.lat,n.lon)]));
 roads=data.elements.filter(e=>e.type==='way'&&e.tags?.highway&&e.nodes?.length>1).map(w=>({name:w.tags.name||'Névtelen utca',type:w.tags.highway,pts:w.nodes.map(id=>nodes.get(id)).filter(Boolean)})).filter(w=>w.pts.length>1);
 const buildings=data.elements.filter(e=>e.type==='way'&&e.tags?.building&&e.nodes?.length>3).map(w=>({pts:w.nodes.map(id=>nodes.get(id)).filter(Boolean),tags:w.tags||{}})).filter(w=>w.pts.length>3);
 const waters=data.elements.filter(e=>e.type==='way'&&(e.tags?.natural==='water'||e.tags?.waterway)).map(w=>w.nodes.map(id=>nodes.get(id)).filter(Boolean)).filter(p=>p.length>2);
 return {roads,buildings,waters};
}
function mat(color,rough=1){return new THREE.MeshStandardMaterial({color,roughness:rough})}
function roadWidth(type){
 return ({motorway:15,trunk:13,primary:12,secondary:10,tertiary:9,'tertiary_link':8,residential:8,unclassified:7.5,living_street:6,service:5.5,track:4.5,footway:2.2,path:1.8,cycleway:2.2,pedestrian:4})[type]||6.5;
}
function box(parent,w,h,l,material,x,y,z,rot=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,l),material);m.position.set(x,y,z);m.rotation.y=rot;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
function buildRoads(){
 const asphalt=mat(0x55595a,.96),concrete=mat(0xbab8ad,.9),edge=mat(0xe4dfcf,.8),white=mat(0xe9e5d8,.75),yellow=mat(0xd7b64f,.8);
 const dashMat=white;
 roads.forEach(r=>{
  const w=roadWidth(r.type);
  for(let i=1;i<r.pts.length;i++){
   const a=r.pts[i-1],b=r.pts[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<1.2)continue;
   const ang=Math.atan2(dx,dz),cx=(a.x+b.x)/2,cz=(a.z+b.z)/2;
   // continuous asphalt slab
   box(scene,w,.16,len+.12,asphalt,cx,.015,cz,ang);
   // raised pedestrian sidewalks on both sides, kept separate from carriageway
   if(!['motorway','trunk','track','path','footway','cycleway'].includes(r.type)){
    for(const side of [-1,1]){
     const ox=Math.cos(ang)*side*(w/2+0.9),oz=-Math.sin(ang)*side*(w/2+0.9);
     box(scene,1.65,.24,len+.1,concrete,cx+ox,-.035,cz+oz,ang);
     box(scene,.13,.22,len+.1,edge,cx+Math.cos(ang)*side*(w/2+.12),.035,cz-Math.sin(ang)*side*(w/2+.12),ang);
    }
   }
   // road edge lines and a broken centre line on wider two-way roads
   if(w>=7){
    for(const side of [-1,1]){
     const ox=Math.cos(ang)*side*(w/2-.42),oz=-Math.sin(ang)*side*(w/2-.42);
     box(scene,.12,.018,len,white,cx+ox,.105,cz+oz,ang);
    }
    if(w>=8.5){
     const count=Math.floor(len/9);
     for(let d=0;d<count;d++){
      const along=-len/2+4+d*9;
      const px=cx+Math.sin(ang)*along,pz=cz+Math.cos(ang)*along;
      box(scene,.13,.02,4.2,dashMat,px,.11,pz,ang);
     }
    }
   }
   // subtle patched asphalt plates, occasional manhole covers
   if(i%7===0&&len>14){
    const along=(i%2?1:-1)*Math.min(3,len*.18);
    const px=cx+Math.sin(ang)*along,pz=cz+Math.cos(ang)*along;
    const patch=mat(0x4c5051,.98);box(scene,Math.min(w*.55,4),.012,2.4,patch,px,.103,pz,ang);
   }
   if(i%11===0&&len>12){
    const px=cx+Math.sin(ang)*2,pz=cz+Math.cos(ang)*2;
    const cover=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.025,16),mat(0x777b79,.8));cover.rotation.x=Math.PI/2;cover.position.set(px,.12,pz);scene.add(cover);
   }
  }
 });
}
function buildBuildings(items){
 const palettes=[0xd9c7a6,0xc8b6a2,0xb7c5c7,0xd4d0c3,0xc6b4a4,0xb9b0a1,0xe0d5c2];
 const roofMats=[0x754b3c,0x55595c,0x8a6250,0x6a5550];
 items.forEach((b,i)=>{
  const p=b.pts;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  p.forEach(v=>{minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minZ=Math.min(minZ,v.z);maxZ=Math.max(maxZ,v.z)});
  let w=maxX-minX,d=maxZ-minZ;if(w<3||d<3||w>85||d>85)return;
  const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;const h=(b.tags.building==='apartments'||b.tags.building==='commercial')?12+(i%4)*2.5:5.5+(i%3)*.8;
  const g=new THREE.Group();g.position.set(cx,0,cz);scene.add(g);
  const wall=mat(palettes[i%palettes.length],.92),roof=mat(roofMats[i%roofMats.length],.9);
  box(g,w,h,d,wall,0,h/2,0);
  // roof silhouette: detached homes get a simple pitched roof, larger blocks a flat roof cap
  if(h<8){
   const roofGeo=new THREE.ConeGeometry(Math.max(w,d)*.72,Math.min(3.2,Math.max(1.3,Math.min(w,d)*.35)),4);
   const rm=new THREE.Mesh(roofGeo,roof);rm.position.set(0,h+Math.min(1.3,Math.max(w,d)*.08),0);rm.rotation.y=Math.PI/4;g.add(rm);
  }else box(g,w+.15,.25,d+.15,roof,0,h+.12,0);
  const glass=mat(0x536d78,.35),frame=mat(0xe5dfd2,.8),door=mat(0x55483e,.9);
  // Repeated windows on the four visible facades. Geometry is deliberately instanced only per building.
  const floors=Math.max(1,Math.floor((h-1.4)/2.5)), colsX=Math.max(1,Math.floor(w/3.2)), colsZ=Math.max(1,Math.floor(d/3.2));
  for(let f=0;f<floors;f++){
   const yy=1.35+f*2.35;if(yy>h-0.7)continue;
   for(let c=0;c<colsX;c++){
    const xx=-w/2+(c+.5)*w/colsX;
    box(g,.82,1.05,.075,glass,xx,yy,d/2+.04);box(g,.9,.09,.09,frame,xx,yy-.55,d/2+.08);
    box(g,.82,1.05,.075,glass,xx,yy,-d/2-.04);
   }
   for(let c=0;c<colsZ;c++){
    const zz=-d/2+(c+.5)*d/colsZ;
    box(g,.075,1.05,.82,glass,w/2+.04,yy,zz);box(g,.075,1.05,.82,glass,-w/2-.04,yy,zz);
   }
  }
  box(g,.9,1.8,.1,door,Math.min(w*.2,w/2-.6),.9,d/2+.07);
 });
}
function buildCity(data){
 scene=new THREE.Scene();scene.background=new THREE.Color(0xa8c6d1);scene.fog=new THREE.Fog(0xa8c6d1,520,1650);
 camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,2400);
 renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;$('#game').appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xe8f4ff,0x667454,2.1));const sun=new THREE.DirectionalLight(0xffedcf,2.3);sun.position.set(-180,300,120);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(2600,2600),mat(0x91aa78));ground.rotation.x=-Math.PI/2;ground.position.y=-.2;ground.receiveShadow=true;scene.add(ground);
 const waterMat=new THREE.MeshStandardMaterial({color:0x438fa9,roughness:.24,metalness:.1});
 data.waters.forEach(poly=>{const shape=new THREE.Shape();poly.forEach((p,i)=>i?shape.lineTo(p.x,p.z):shape.moveTo(p.x,p.z));const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape),waterMat);mesh.rotation.x=-Math.PI/2;mesh.position.y=-.05;scene.add(mesh)});
 buildRoads();buildBuildings(data.buildings);
 // Trees are distributed along roadsides, not directly on the driving surface.
 const trunkM=mat(0x72533a),leafM=[mat(0x47784b),mat(0x5d8951),mat(0x78975c)];
 for(let i=0;i<Math.min(260,roads.length*3);i++){
  const r=roads[(i*7)%roads.length];if(!r||['motorway','trunk','footway','path'].includes(r.type))continue;
  const p=r.pts[(i*11)%r.pts.length],side=i%2?1:-1,off=roadWidth(r.type)/2+4.2;
  const t=new THREE.Group();const tr=new THREE.Mesh(new THREE.CylinderGeometry(.16,.23,2,6),trunkM);tr.position.y=1;t.add(tr);
  const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(1.55,1),leafM[i%3]);crown.position.y=3;t.add(crown);t.position.set(p.x+side*off,0,p.z+off*.45);scene.add(t);
 }
 // Generic compact hatchback with its nose facing +Z.
 car=new THREE.Group();const body=mat(0xd66a3c,.55),glass=mat(0x263e49,.28),rubber=mat(0x202426,.95),lamp=mat(0xf4e5b3,.25);
 box(car,2.02,.68,4.15,body,0,.78,0);
 box(car,1.65,.78,2.05,glass,0,1.48,-.12);
 for(const x of [-.72,.72]){box(car,.36,.18,.12,lamp,x,.88,2.09);box(car,.32,.16,.12,mat(0x9b3730),x,.78,-2.09)}
 const wheelGeo=new THREE.CylinderGeometry(.39,.39,.25,14);
 for(const x of [-1.04,1.04])for(const z of [-1.35,1.35]){const wh=new THREE.Mesh(wheelGeo,rubber);wh.rotation.z=Math.PI/2;wh.position.set(x,.4,z);car.add(wh)}
 car.position.set(0,0,0);scene.add(car);
}
function setJoystickSide(side){
 joystickSide=side;localStorage.setItem('dd_joystick_side',side);
 $('#joystick').classList.toggle('left',side==='left');$('#joystick').classList.toggle('right',side==='right');
 $('#sideRight').classList.toggle('selected',side==='right');$('#sideLeft').classList.toggle('selected',side==='left');
}
function update(dt){
 const forward=keys.ArrowUp||keys.KeyW,back=keys.ArrowDown||keys.KeyS,left=keys.ArrowLeft||keys.KeyA,right=keys.ArrowRight||keys.KeyD,hand=keys.Space;
 const accel=forward?27:back?-38:0;vel+=accel*dt;vel*=Math.pow(forward||back?.996:.972,dt*60);vel=Math.max(-11,Math.min(42,vel));
 const steerInput=(left?-1:0)+(right?1:0);steer+=(steerInput-steer)*Math.min(1,dt*7.5);
 // Negative input is left; reversing naturally changes the steering response.
 heading+=steer*(.72+Math.min(1,Math.abs(vel)/15)*1.45)*Math.sign(vel||1)*dt*(hand?1.55:1);
 car.rotation.y=heading;car.rotation.z=-steer*Math.min(.10,Math.abs(vel)/180);
 car.position.x+=Math.sin(heading)*vel*dt;car.position.z+=Math.cos(heading)*vel*dt;
 const limit=1150;if(Math.abs(car.position.x)>limit||Math.abs(car.position.z)>limit){car.position.x=Math.max(-limit,Math.min(limit,car.position.x));car.position.z=Math.max(-limit,Math.min(limit,car.position.z));vel*=.35}
 $('#speed').textContent=Math.round(Math.abs(vel)*3.6);
 const desired=new THREE.Vector3(car.position.x-Math.sin(heading)*11,7,car.position.z-Math.cos(heading)*11);
 camera.position.lerp(desired,1-Math.pow(.001,dt));camera.lookAt(car.position.x,1.1,car.position.z);
}
function drawMap(){
 const c=$('#minimap'),ctx=c.getContext('2d'),s=180;ctx.clearRect(0,0,s,s);ctx.fillStyle='#344a43';ctx.fillRect(0,0,s,s);
 const scale=.075;ctx.save();ctx.translate(90-car.position.x*scale,90-car.position.z*scale);
 roads.forEach(r=>{ctx.beginPath();r.pts.forEach((p,i)=>i?ctx.lineTo(p.x*scale,p.z*scale):ctx.moveTo(p.x*scale,p.z*scale));ctx.strokeStyle='#c8c6b8';ctx.lineWidth=Math.max(1,roadWidth(r.type)*scale);ctx.stroke()});
 ctx.restore();ctx.fillStyle='#ffb14d';ctx.beginPath();ctx.arc(90,90,5,0,7);ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(90,90);ctx.lineTo(90+Math.sin(heading)*12,90+Math.cos(heading)*12);ctx.stroke();
}
function updateJoyVisual(){const knob=$('#joyKnob');knob.style.transform=`translate(${joy.x*34}px,${joy.y*34}px)`;}
function bindJoystick(){
 const base=$('#joystick'),knob=$('#joyKnob');
 function move(e){const r=base.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let x=(e.clientX-cx)/(r.width*.34),y=(e.clientY-cy)/(r.height*.34);const mag=Math.hypot(x,y);if(mag>1){x/=mag;y/=mag}joy.x=x;joy.y=y;updateJoyVisual();keys.ArrowLeft=x<-.22;keys.ArrowRight=x>.22;keys.ArrowUp=y<-.22;keys.ArrowDown=y>.22}
 base.addEventListener('pointerdown',e=>{e.preventDefault();joy.active=true;joy.id=e.pointerId;base.setPointerCapture(e.pointerId);move(e)});
 base.addEventListener('pointermove',e=>{if(joy.active&&e.pointerId===joy.id)move(e)});
 const release=e=>{if(e.pointerId!==joy.id)return;joy.active=false;joy.x=joy.y=0;keys.ArrowLeft=keys.ArrowRight=keys.ArrowUp=keys.ArrowDown=false;updateJoyVisual()};
 base.addEventListener('pointerup',release);base.addEventListener('pointercancel',release);base.addEventListener('lostpointercapture',release);
}
function bindControls(){
 addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault()});
 addEventListener('keyup',e=>keys[e.code]=false);bindJoystick();
 $('#pause').onclick=()=>{paused=true;$('#pausepanel').classList.remove('hidden')};
 $('#resume').onclick=()=>{paused=false;$('#pausepanel').classList.add('hidden')};
 $('#reset').onclick=()=>{car.position.set(0,0,0);vel=0;heading=0;paused=false;$('#pausepanel').classList.add('hidden')};
 $('#sideRight').onclick=()=>setJoystickSide('right');$('#sideLeft').onclick=()=>setJoystickSide('left');setJoystickSide(joystickSide);
 addEventListener('resize',()=>{if(!camera)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
}
function loop(t){requestAnimationFrame(loop);const dt=Math.min(.04,(t-last)/1000||.016);last=t;if(!paused){update(dt);drawMap();renderer.render(scene,camera)}}
async function start(){try{say('OpenStreetMap-adatok előkészítése…',5);const data=await loadMap();say('Város és úthálózat építése…',65);buildCity(data);bindControls();say('Indítás…',100);if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});setTimeout(()=>loading.remove(),350);requestAnimationFrame(loop)}catch(e){say('A térkép most nem tölthető be. Ellenőrizd az internetkapcsolatot, majd frissíts.',100);console.error(e)}}
start();
})();