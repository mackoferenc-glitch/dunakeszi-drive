(()=>{'use strict';
const $=s=>document.querySelector(s), loading=$('#loading'), progress=$('#progress'), msg=$('#loadmsg');
let scene,camera,renderer,car,roadGroup,cityData=[],roads=[],keys={},paused=false,damage=0,wanted=0,last=0,speed=0,vel=0,heading=0,steer=0;
const origin={lat:47.635,lon:19.138}, SCALE=111000;
const mapKey='dd_osm_dunakeszi_v1';
function say(t,p){msg.textContent=t;progress.style.width=p+'%'}
function local(lat,lon){return {x:(lon-origin.lon)*Math.cos(origin.lat*Math.PI/180)*SCALE,z:-(lat-origin.lat)*SCALE}}
async function loadMap(){
 let data;try{const cached=localStorage.getItem(mapKey);if(cached)data=JSON.parse(cached)}catch(e){}
 if(!data){say('OpenStreetMap-adatok letöltése…',12);
  const box=[47.616,19.112,47.655,19.164];
  const query=`[out:json][timeout:25];(way["highway"](${box.join(',')});way["building"](${box.join(',')});way["natural"="water"](${box.join(',')});way["landuse"~"park|grass|forest"](${box.join(',')});way["railway"](${box.join(',')}););out body;>;out skel qt;`;
  const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
  let err;for(const ep of endpoints){try{const r=await fetch(ep,{method:'POST',body:query});if(!r.ok)throw Error(r.status);data=await r.json();break}catch(e){err=e}}
  if(!data)throw err||Error('A térképadat nem érhető el.');
  try{localStorage.setItem(mapKey,JSON.stringify(data))}catch(e){}
 }
 say('Térképhálózat feldolgozása…',40);
 const nodes=new Map(data.elements.filter(e=>e.type==='node').map(n=>[n.id,local(n.lat,n.lon)]));
 roads=data.elements.filter(e=>e.type==='way'&&e.tags?.highway&&e.nodes?.length>1).map(w=>({name:w.tags.name||'Névtelen utca',type:w.tags.highway,pts:w.nodes.map(id=>nodes.get(id)).filter(Boolean)})).filter(w=>w.pts.length>1);
 const buildings=data.elements.filter(e=>e.type==='way'&&e.tags?.building&&e.nodes?.length>2).map(w=>w.nodes.map(id=>nodes.get(id)).filter(Boolean)).filter(p=>p.length>2);
 const waters=data.elements.filter(e=>e.type==='way'&&(e.tags?.natural==='water'||e.tags?.waterway)).map(w=>w.nodes.map(id=>nodes.get(id)).filter(Boolean)).filter(p=>p.length>2);
 return {roads,buildings,waters};
}
function mat(color,rough=1){return new THREE.MeshStandardMaterial({color,roughness:rough})}
function line(points,y,color,width){const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p.x,y,p.z)));const m=new THREE.LineBasicMaterial({color});const l=new THREE.Line(g,m);scene.add(l);return l}
function buildCity(data){
 scene=new THREE.Scene();scene.background=new THREE.Color(0x9fc1d0);scene.fog=new THREE.Fog(0x9fc1d0,420,1500);
 camera=new THREE.PerspectiveCamera( sixty(),innerWidth/innerHeight,.1,2200);
 renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;$('#game').appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xdceeff,0x71805e,2));const sun=new THREE.DirectionalLight(0xffedcf,2.1);sun.position.set(-180,300,120);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(2600,2600),mat(0x91aa78));ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;scene.add(ground);
 const roadMat=mat(0x41484b),sideMat=mat(0xb9b7a9),waterMat=new THREE.MeshStandardMaterial({color:0x438fa9,roughness:.24,metalness:.1});
 data.waters.forEach(poly=>{const shape=new THREE.Shape();poly.forEach((p,i)=>i?shape.lineTo(p.x,p.z):shape.moveTo(p.x,p.z));const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape),waterMat);mesh.rotation.x=-Math.PI/2;mesh.position.y=.02;scene.add(mesh)});
 data.roads.forEach(r=>{const w=['motorway','trunk','primary','secondary','tertiary'].includes(r.type)?10:['residential','unclassified','living_street'].includes(r.type)?6:3.5;for(let i=1;i<r.pts.length;i++){const a=r.pts[i-1],b=r.pts[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<1)continue;const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,.12,len),roadMat);mesh.position.set((a.x+b.x)/2,.01,(a.z+b.z)/2);mesh.rotation.y=Math.atan2(dx,dz);mesh.receiveShadow=true;scene.add(mesh);const curb=new THREE.Mesh(new THREE.BoxGeometry(w+.5,.16,len),sideMat);curb.position.copy(mesh.position);curb.position.y=-.035;curb.rotation.y=mesh.rotation.y;scene.add(curb)}});
 const bmat=[mat(0xd9c7a6),mat(0xb8c3c4),mat(0xc9b7a4),mat(0x999d9b)];
 data.buildings.forEach((poly,i)=>{const c=poly.reduce((a,p)=>({x:a.x+p.x/poly.length,z:a.z+p.z/poly.length}),{x:0,z:0});let radius=Math.min(22,Math.max(4,Math.sqrt(Math.abs(poly.reduce((s,p,j)=>{const q=poly[(j+1)%poly.length];return s+p.x*q.z-q.x*p.z},0))/2)*.7));const h=5+(i%6)*2.1;const m=new THREE.Mesh(new THREE.BoxGeometry(radius*1.5,h,radius*1.25),bmat[i%4]);m.position.set(c.x,h/2,c.z);m.castShadow=true;m.receiveShadow=true;scene.add(m)});
 // Simplified roadside vegetation, deliberately sparse for mobile performance.
 for(let i=0;i<180;i++){const r=data.roads[i%Math.max(1,data.roads.length)];if(!r)break;const p=r.pts[(i*7)%r.pts.length];const tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,2,5),mat(0x72533a));trunk.position.y=1;tree.add(trunk);for(let j=0;j<3;j++){const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(1.35-j*.2,1),mat([0x4c8051,0x638d54,0x789b5b][j]));crown.position.set((j-1)*.35,2.4+j*.65,0);tree.add(crown)}tree.position.set(p.x+8,0,p.z+6);scene.add(tree)}
 // Player vehicle: generic compact hatchback, no real-world brand cues.
 car=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.72,4.1),mat(0xc85b36));body.position.y=.78;body.castShadow=true;car.add(body);const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.65,.78,2.05),mat(0x263e49,.35));cabin.position.set(0,1.48,-.18);car.add(cabin);
 const wheelMat=mat(0x202426),wheelGeo=new THREE.CylinderGeometry(.38,.38,.24,12);for(const x of [-1.05,1.05])for(const z of [-1.35,1.35]){const wh=new THREE.Mesh(wheelGeo,wheelMat);wh.rotation.z=Math.PI/2;wh.position.set(x,.4,z);car.add(wh)}
 car.position.set(0,0,0);scene.add(car);
 roadGroup=new THREE.Group();scene.add(roadGroup);
}
function sixty(){return 62}
function update(dt){
 const forward=keys.ArrowUp||keys.KeyW,back=keys.ArrowDown||keys.KeyS,left=keys.ArrowLeft||keys.KeyA,right=keys.ArrowRight||keys.KeyD,hand=keys.Space;
 const accel=forward?24:back?-34:0;vel+=accel*dt;vel*=Math.pow(forward||back?.995:.965,dt*60);vel=Math.max(-9,Math.min(38,vel));
 const steerInput=(left?-1:0)+(right?1:0);steer+=(steerInput-steer)*Math.min(1,dt*8);
 heading+=steer*(.9+Math.min(1,Math.abs(vel)/16)*1.25)*Math.sign(vel||1)*dt*(hand?1.5:1);
 car.rotation.y=heading;car.rotation.z=-steer*Math.min(.12,Math.abs(vel)/150);
 car.position.x+=Math.sin(heading)*vel*dt;car.position.z+=Math.cos(heading)*vel*dt;
 // Keep the car inside the mapped playable area.
 const limit=1150;if(Math.abs(car.position.x)>limit||Math.abs(car.position.z)>limit){car.position.x=Math.max(-limit,Math.min(limit,car.position.x));car.position.z=Math.max(-limit,Math.min(limit,car.position.z));vel*=.4}
 speed=Math.round(Math.abs(vel)*3.6);$('#speed').textContent=speed;
 const desired=new THREE.Vector3(car.position.x-Math.sin(heading)*10,6.2,car.position.z-Math.cos(heading)*10);camera.position.lerp(desired,1-Math.pow(.001,dt));camera.lookAt(car.position.x,1.2,car.position.z);
}
function drawMap(){const c=$('#minimap'),ctx=c.getContext('2d'),s=180;ctx.clearRect(0,0,s,s);ctx.fillStyle='#263a3c';ctx.fillRect(0,0,s,s);const scale=.075;ctx.save();ctx.translate(90-car.position.x*scale,90-car.position.z*scale);roads.forEach(r=>{ctx.beginPath();r.pts.forEach((p,i)=>i?ctx.lineTo(p.x*scale,p.z*scale):ctx.moveTo(p.x*scale,p.z*scale));ctx.strokeStyle='#b8b8a7';ctx.lineWidth=2;ctx.stroke()});ctx.restore();ctx.fillStyle='#ffb14d';ctx.beginPath();ctx.arc(90,90,5,0,7);ctx.fill();ctx.strokeStyle='white';ctx.beginPath();ctx.moveTo(90,90);ctx.lineTo(90+Math.sin(heading)*12,90+Math.cos(heading)*12);ctx.stroke()}
function loop(t){requestAnimationFrame(loop);const dt=Math.min(.04,(t-last)/1000||.016);last=t;if(!paused){update(dt);drawMap();renderer.render(scene,camera)}}
function bindControls(){addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault()});addEventListener('keyup',e=>keys[e.code]=false);document.querySelectorAll('[data-key]').forEach(b=>{const k=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true;b.setPointerCapture(e.pointerId)});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,()=>keys[k]=false))});$('#pause').onclick=()=>{paused=true;$('#pausepanel').classList.remove('hidden')};$('#resume').onclick=()=>{paused=false;$('#pausepanel').classList.add('hidden')};$('#reset').onclick=()=>{car.position.set(0,0,0);vel=0;heading=0;paused=false;$('#pausepanel').classList.add('hidden')};addEventListener('resize',()=>{if(!camera)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)})}
async function start(){try{say('OpenStreetMap-adatok előkészítése…',5);const data=await loadMap();say('Város és úthálózat építése…',65);buildCity(data);bindControls();say('Indítás…',100);if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});setTimeout(()=>loading.remove(),350);requestAnimationFrame(loop)}catch(e){say('A térkép most nem tölthető be. Ellenőrizd az internetkapcsolatot, majd frissíts.',100);console.error(e)}}
start();
})();