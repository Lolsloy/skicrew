/* SkiCrew Lernmodell: 3D-Figuren (blender/build.py) mit Comic-Look, richtig/falsch, Zeitlupe. */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as skClone} from 'three/addons/utils/SkeletonUtils.js';

const $=id=>document.getElementById(id),SLOPE=.27;
/* Marker: [Knochen, Text]. r = so geht es, f = typischer Fehler */
export const LESSONS={
 board:{
  stance:{n:'Grundposition',
   r:['Locker über dem Board',['Knie und Knöchel leicht gebeugt','Schultern parallel zum Board, Blick zur Nose','Arme entspannt über Nose und Tail'],[['shinL','Knie weich'],['chest','Schultern über dem Board'],['head','Blick voraus']]],
   f:['Steif und hinten',['Beine durchgestreckt, jeder Buckel wirft dich','Gewicht auf dem hinteren Bein, Board lenkt nicht','Blick auf den Boden'],[['shinL','Knie steif'],['hips','Gewicht zu weit hinten'],['head','Blick nach unten']]]},
  heel:{n:'Fersenkante',
   r:['Bremsen auf der Fersenkante',['Zehen hochziehen, Board quer zum Hang','Knie beugen, als würdest du dich hinsetzen','Oberkörper aufrecht, Blick ins Tal'],[['footL','Zehen hochziehen'],['shinR','Knie tief'],['chest','Brust aufrecht']]],
   f:['Hüfte knickt ein',['Oberkörper klappt nach vorne, die Beine sind steif','Zu wenig Kante: das Board flattert','Arme rudern'],[['chest','Oberkörper klappt vor'],['shinL','Beine steif'],['handR','Arme rudern']]]},
  toe:{n:'Zehenkante',
   r:['Bremsen auf der Zehenkante',['Schienbeine gegen den Schuh drücken','Hüfte nach vorne über die Kante','Blick über die Schulter'],[['shinL','Schienbein drückt'],['hips','Hüfte nach vorne'],['head','Blick über die Schulter']]],
   f:['Po raus, Blick runter',['Hüfte bleibt hinten, die Kante hält nicht','Knick in der Taille statt in den Knien','Du siehst nicht, wohin du rutschst'],[['hips','Po hängt hinten'],['chest','Knick in der Taille'],['head','Blick nach unten']]]},
  turn:{n:'Kurven',
   r:['Kurven mit Kantenwechsel',['Blick und vordere Schulter zeigen in die Kurve','Zwischen den Kurven hoch, in der Kurve tief','Kante sanft aufbauen, Kurve zu Ende fahren'],[['head','Blick in die Kurve'],['shinL','Vorderes Knie lenkt'],['hips','Tief in der Kurve']]],
   f:['Mit den Armen gerissen',['Oberkörper reißt herum, das Board kommt zu spät','Gewicht hinten, das hintere Bein schiebt','Steife Beine, kaum Kante'],[['chest','Oberkörper reißt'],['hips','Gewicht hinten'],['shinR','Hinteres Bein schiebt']]]}},
 ski:{
  stance:{n:'Grundposition',
   r:['Mittig über den Ski',['Schienbeine spüren die Schuhzunge','Knöchel, Knie und Hüfte gleich gebeugt','Hände vorne und sichtbar'],[['shinL','Druck auf die Schuhzunge'],['handL','Hände vorne'],['hips','Hüfte über den Füßen']]],
   f:['Rücklage',['Du sitzt hinten, die Oberschenkel brennen','Die Skispitzen verlieren Druck und lenken nicht','Hände hängen neben dem Körper'],[['hips','Hüfte zu weit hinten'],['thighL','Oberschenkel brennt'],['handR','Hände zu tief']]]},
  plow:{n:'Schneepflug',
   r:['Bremsen im Pflug',['Spitzen eng, Enden weit auseinander','Innenkanten greifen, Druck auf beide Ski gleich','Weiter auseinander heißt langsamer'],[['footL','Ferse nach außen'],['footR','Ferse nach außen'],['chest','Oberkörper ruhig']]],
   f:['Spitzen überkreuzt',['Die Ski liegen flach und überkreuzen sich','Steife Beine, Gewicht hinten','Blick auf die Spitzen statt voraus'],[['footL','Ski überkreuzen'],['shinR','Beine steif'],['head','Blick nach unten']]]},
  turn:{n:'Parallelschwung',
   r:['Druck auf den Außenski',['Der Außenski trägt fast das ganze Gewicht','Beine drehen, der Oberkörper schaut ins Tal','Hüfte nach innen, Schultern bleiben gerade'],[['hips','Hüfte nach innen'],['chest','Oberkörper zum Tal'],['shinL','Knie kippen mit']]],
   f:['Innenlage',['Der ganze Körper kippt nach innen','Gewicht auf dem Innenski, der Außenski rutscht weg','Der Oberkörper dreht mit'],[['chest','Kippt nach innen'],['footL','Außenski ohne Druck'],['handR','Hand schleift']]]},
  stop:{n:'Hockey-Stopp',
   r:['Schnell stehen bleiben',['Kurz hoch, dann beide Ski gemeinsam quer','Tief gehen und die Bergkanten setzen','Oberkörper schaut weiter ins Tal'],[['hips','Tief gehen'],['footL','Kanten setzen'],['chest','Oberkörper zum Tal']]],
   f:['Halb quer, kein Griff',['Der Oberkörper dreht mit, die Ski nur halb','Gewicht hinten und am Innenski','Du rutschst weiter, statt zu stehen'],[['chest','Dreht mit'],['hips','Gewicht hinten'],['footR','Ski nicht parallel']]]}}};
/* Fehler aus der Kurven-Auswertung -> passende Lektion */
export const FIX={board:{ruck:'turn',brems:'heel',unruhig:'stance',seite:'turn',gut:'turn',sturz:'stance'},ski:{ruck:'turn',brems:'turn',unruhig:'stance',seite:'turn',gut:'turn',sturz:'stance'}};

const v3=new THREE.Vector3();
let R=null,running=false,S={sport:'board',les:'intro',mode:'r',speed:1,play:true};
const kits={};
const gradient=(()=>{const t=new THREE.DataTexture(new Uint8Array([105,105,105,255,190,190,190,255,255,255,255,255]),3,1);t.minFilter=t.magFilter=THREE.NearestFilter;t.needsUpdate=true;return t})();
function toon(src){
  if(src.name==='lens')return new THREE.MeshPhongMaterial({color:0xf0a94f,emissive:0x5a2c08,specular:0xffffff,shininess:90,side:THREE.DoubleSide});
  const m=new THREE.MeshToonMaterial({color:src.color,map:src.map||null,gradientMap:gradient,vertexColors:true,side:THREE.DoubleSide});
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   #if NUM_DIR_LIGHTS > 0
    float nl=dot(normal,directionalLights[0].direction);vec2 hq=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/5.5;float hd=length(fract(hq)-.5);
    float band=smoothstep(.34,.0,nl)*step(-.05,nl);outgoingLight*=mix(1.,.66,step(hd,.62*band));
   #endif
   #include <opaque_fragment>`)};return m}
const inkMat=new THREE.MeshBasicMaterial({color:0x0b0d1c,side:THREE.BackSide});
inkMat.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=normalize(objectNormal)*.0062;')};
async function kit(sport){
  if(!kits[sport])kits[sport]=(async()=>{const v='?v=1';const[g,meta]=await Promise.all([new GLTFLoader().loadAsync('models/'+sport+'.glb'+v),fetch('models/'+sport+'.json'+v).then(r=>r.json())]);
    const mats={};g.scene.traverse(o=>{if(o.isMesh)o.material=mats[o.material.name]||=toon(o.material)});return{g,meta}})().catch(e=>{delete kits[sport];throw e});
  return kits[sport]}
class Figure{
  constructor(k,sport,lane){this.k=k;this.sport=sport;this.lane=lane;this.o=skClone(k.g.scene);this.bones={};const add=[];
    this.o.traverse(o=>{if(o.isBone)this.bones[o.name]=o;if(o.isSkinnedMesh){o.castShadow=true;o.frustumCulled=false;add.push(o)}});
    for(const o of add){const i=new THREE.SkinnedMesh(o.geometry,inkMat);i.bind(o.skeleton,o.bindMatrix);i.frustumCulled=false;o.parent.add(i)}
    this.o.position.x=lane;this.mx=new THREE.AnimationMixer(this.o);this.act=null;this.hist=[];this.tracks=(sport==='board'?['board']:['skiL','skiR']).map(n=>{
      const N=90,g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*6),3));const ix=[];for(let i=0;i<N-1;i++)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);g.setIndex(ix);
      const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x9fb6e0,transparent:true,opacity:.75,side:THREE.DoubleSide,depthWrite:false}));m.frustumCulled=false;return{n,N,m,h:[]}});
    this.meta=null;this.last=new THREE.Vector3()}
  play(name){const c=this.k.g.animations.find(a=>a.name===name);const a=this.mx.clipAction(c);a.reset().play();if(this.act&&this.act!==a){a.crossFadeFrom(this.act,.35,false)}this.act=a;this.meta=this.k.meta[name];this.name=name}
  speed(){const m=this.meta;if(!m||!this.act)return 0;const x=(this.act.time/m.dur%1)*20,i=Math.floor(x);return m.v[i]+(m.v[Math.min(20,i+1)]-m.v[i])*(x-i)}
}
function snowTex(){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.fillStyle='#eef3ff';x.fillRect(0,0,512,512);
  for(let i=0;i<64;i++){x.fillStyle=i%2?'#e3eafc':'#f5f8ff';x.fillRect(i*8,0,4,512)}
  for(let i=0;i<900;i++){x.fillStyle=Math.random()<.5?'#ffffffaa':'#d5e0f866';const r=Math.random()*3;x.fillRect(Math.random()*512,Math.random()*512,r,r*2)}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(16,16);t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;return t}
function init(){
  const cv=$('lCv'),r=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});r.setPixelRatio(Math.min(devicePixelRatio||1,2));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
  const sc=new THREE.Scene();sc.background=new THREE.Color(0x3e53a4);sc.fog=new THREE.Fog(0x3e53a4,16,44);
  const cam=new THREE.PerspectiveCamera(36,1,.1,90),ctl=new OrbitControls(cam,cv);ctl.enablePan=false;ctl.enableDamping=true;ctl.minDistance=2.2;ctl.maxDistance=11;ctl.maxPolarAngle=1.62;
  sc.add(new THREE.HemisphereLight(0xdfe8ff,0x8796d8,1.5));const sun=new THREE.DirectionalLight(0xfff6e6,2.6);sun.position.set(-3.5,6,4.5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:1,far:16});sun.shadow.bias=-.0008;sun.shadow.normalBias=.02;sc.add(sun);
  const hill=new THREE.Group();sc.add(hill);const tex=snowTex(),gr=new THREE.Mesh(new THREE.PlaneGeometry(96,96),new THREE.MeshToonMaterial({map:tex,gradientMap:gradient}));gr.rotation.x=-Math.PI/2;gr.receiveShadow=true;hill.add(gr);
  const tm=new THREE.MeshToonMaterial({color:0x27408a,gradientMap:gradient}),sm=new THREE.MeshToonMaterial({color:0xf3f6ff,gradientMap:gradient}),trees=[];
  for(let i=0;i<26;i++){const t=new THREE.Group();for(let j=0;j<3;j++){const h=1.5-j*.25,ra=.95-j*.24;const a=new THREE.Mesh(new THREE.ConeGeometry(ra,h,7),tm);a.position.y=.9+j*.72;t.add(a);const b=new THREE.Mesh(new THREE.ConeGeometry(ra*.62,h*.55,7),sm);b.position.y=a.position.y+h*.24;b.scale.set(1.05,1,1.05);t.add(b)}
    const s=(i%2?1:-1);t.position.set(s*(8+(i*2.7)%9),0,-36+(i*2.77)%72);t.scale.setScalar(.9+(i*.37)%.9);t.rotation.y=i;hill.add(t);trees.push(t)}
  const P=200,sg=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.019,0),new THREE.MeshBasicMaterial({color:0xffffff}),P);sg.frustumCulled=false;hill.add(sg);
  R={r,sc,cam,ctl,hill,tex,trees,figs:[],spray:{m:sg,P,i:0,p:Array.from({length:P},()=>({l:0,x:0,y:-9,z:0,vx:0,vy:0,vz:0,s:0}))},dist:0,clock:new THREE.Clock(),tilt:0};
  new ResizeObserver(size).observe($('lStage'));size();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&running)R.clock.getDelta()})}
function size(){const b=$('lStage').getBoundingClientRect();if(!b.width||!b.height)return;R.r.setSize(b.width,b.height,false);R.cam.aspect=b.width/b.height;R.cam.updateProjectionMatrix()}
const VIEW={front:[.75,.42,1],side:[1,.22,.12],back:[-.45,.5,-1]};
const hipX=()=>{let x=0,n=0;for(const f of R.figs){const b=f.bones.hips;if(b){b.getWorldPosition(v3);x+=v3.x;n++}}return n?x/n:0};
function camTo(v){const two=R.figs.length>1,asp=R.cam.aspect,w=S.les==='intro'?3.3:two?(S.les==='turn'?5.7:4.1):S.les==='turn'?2.9:2.5,d=Math.min(10.5,Math.max(w/(2*Math.tan(.314)*asp),two?4.6:4.3)),q=new THREE.Vector3(...(S.les==='intro'?[0,.12,1]:two&&v==='front'?[0,.34,1]:two&&v==='back'?[0,.4,-1]:VIEW[v])).normalize().multiplyScalar(d);R.ctl.target.set(S.les==='intro'?0:hipX(),.86,0);R.cam.position.copy(R.ctl.target).add(q);R.ctl.update();S.view=v;document.querySelectorAll('#lCams button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===v))}
let token=0;
async function build(keepCam){
  const tk=++token,intro=S.les==='intro',want=intro?[['board',-.86,'fist'],['ski',.86,'fist']]:S.mode==='v'?[[S.sport,S.les==='turn'?-1.75:-1.05,S.les+'_r'],[S.sport,S.les==='turn'?1.75:1.05,S.les+'_f']]:[[S.sport,0,S.les+'_'+S.mode]];
  $('lLoad').classList.remove('hidden');
  try{const ks=await Promise.all(want.map(w=>kit(w[0])));if(tk!==token)return;
    const same=R.figs.length===want.length&&R.figs.every((f,i)=>f.sport===want[i][0]&&f.lane===want[i][1]);
    if(!same){for(const f of R.figs){R.hill.remove(f.o);f.tracks.forEach(t=>{R.hill.remove(t.m);t.m.geometry.dispose()});f.mx.stopAllAction()}
      R.figs=want.map((w,i)=>{const f=new Figure(ks[i],w[0],w[1]);R.hill.add(f.o);f.tracks.forEach(t=>R.hill.add(t.m));return f})}
    R.figs.forEach((f,i)=>{if(f.name!==want[i][2])f.play(want[i][2]);if(!same)f.mx.setTime(0)});
    R.hill.rotation.x=intro?0:SLOPE;if(!keepCam||!same)camTo(S.view||'front');labels();$('lLoad').classList.add('hidden')
  }catch(e){console.error(e);$('lLoad').textContent='Die 3D-Figuren konnten nicht geladen werden. Prüf dein Netz und öffne den Tab noch einmal.'}}
function labels(){
  const box=$('lPins');box.innerHTML='';R.pins=[];
  const L=S.les!=='intro'&&LESSONS[S.sport][S.les];if(!L)return;
  R.figs.forEach(f=>{const k=f.name.endsWith('_f')?'f':'r';
    if(R.figs.length>1){const d=document.createElement('div');d.className='lp big '+k;d.textContent=k==='r'?'Richtig':'Falsch';box.append(d);R.pins.push({d,f,b:'head',up:.42});return}
    L[k][2].forEach(([b,t],i)=>{const d=document.createElement('div');d.className='lp '+k;d.innerHTML='<i></i><span></span>';d.lastChild.textContent=t;box.append(d);R.pins.push({d,f,b,up:0,w:d.lastChild.offsetWidth})})})}
const q4=new THREE.Quaternion(),ax=new THREE.Vector3();
function frame(){
  if(!running)return;requestAnimationFrame(frame);
  const real=Math.min(.05,R.clock.getDelta()),dt=S.play?real*S.speed:0;let v=0;
  R.figs.forEach((f,i)=>{f.mx.update(dt);const s=f.speed();if(!i)v=s;else v=Math.min(v,s)||s});
  if(R.figs.length>1&&R.figs[0].meta&&S.les!=='intro')v=(R.figs[0].speed()+R.figs[1].speed())/2;
  R.dist+=v*dt;R.tex.offset.y=(R.dist/6)%1;
  if(dt&&v)for(const t of R.trees){t.position.z-=v*dt;if(t.position.z<-36)t.position.z+=72}
  R.hill.updateMatrixWorld(true);
  const sp=R.spray;
  for(const f of R.figs)for(const t of f.tracks){const b=f.bones[t.n];if(!b)continue;b.getWorldPosition(v3);R.hill.worldToLocal(v3);b.getWorldQuaternion(q4);
      const w=f.sport==='board'?.13:.05;ax.set(0,1,0).applyQuaternion(q4);ax.applyQuaternion(q4.copy(R.hill.quaternion).invert()); // Längsachse
      const yaw=Math.abs(Math.atan2(ax.x,Math.abs(ax.z)||.001)),wide=w+Math.sin(yaw)*(f.sport==='board'?.55:.42);
      if(S.les==='intro'){t.h.length=0}else{const l=t.h[0];if(l&&Math.abs(v3.x-l.x)>1.2)t.h.length=0;if(!l||R.dist-l.d>.09){t.h.unshift({x:v3.x,d:R.dist,w:wide});if(t.h.length>t.N)t.h.pop()}}
      const p=t.m.geometry.attributes.position,a=p.array;for(let i=0;i<t.N;i++){const h=t.h[Math.min(i,t.h.length-1)]||{x:0,d:R.dist+99,w:0},z=v3.z+(h.d-R.dist),q=i*6;a[q]=h.x-h.w;a[q+3]=h.x+h.w;a[q+1]=a[q+4]=.006;a[q+2]=a[q+5]=z}p.needsUpdate=true;
      // Schnee spritzt, wenn quer gefahren oder stark gekantet wird
      const slip=Math.sin(yaw)*f.speed()+Math.abs(v3.x-(t.px??v3.x))/(dt||1)*.5;t.px=v3.x;
      if(dt&&S.les!=='intro'&&slip>.7)for(let n=0;n<Math.min(4,slip*.9);n++){const o=sp.p[sp.i=(sp.i+1)%sp.P],u=(Math.random()-.5)*(f.sport==='board'?1.2:1.3);o.l=.55+Math.random()*.3;o.x=v3.x+ax.x*u;o.z=v3.z+ax.z*u+.08;o.y=.04;o.vx=(Math.random()-.5)*1.1;o.vy=.7+Math.random()*1.3*Math.min(1.5,slip/2);o.vz=.5+Math.random()*1.4;o.s=.5+Math.random()*1.1}}
  const mt=new THREE.Matrix4();sp.p.forEach((o,i)=>{if(o.l>0){o.l-=dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=(o.vz-v*.5)*dt;o.vy-=5*dt;if(o.y<0)o.l=0}const s=o.l>0?o.s*Math.min(1,o.l*4):0;mt.makeScale(s,s,s).setPosition(o.x,o.y,o.z);sp.m.setMatrixAt(i,mt)});sp.m.instanceMatrix.needsUpdate=true;
  if(S.les!=='intro'){const dx=(hipX()-R.ctl.target.x)*Math.min(1,real*7);R.ctl.target.x+=dx;R.cam.position.x+=dx}
  R.ctl.update();R.r.render(R.sc,R.cam);
  const W=R.r.domElement.clientWidth,H=R.r.domElement.clientHeight,used={l:[],r:[]};let cx=0;
  for(const p of R.pins||[]){const b=p.f.bones[p.b];if(!b)continue;b.getWorldPosition(v3);v3.y+=p.up;v3.project(R.cam);p.x=(v3.x+1)/2*W;p.y=(1-v3.y)/2*H;cx+=p.x/R.pins.length}
  (R.pins||[]).forEach((p,i)=>{if(p.x==null)return;let x=p.x,y=p.y;if(p.up)x=Math.min(W-44,Math.max(44,x));else{
      const need=p.w+22,okL=x>need+6,okR=W-x>need+6;if(p.left==null||(p.left?!okL:!okR))p.left=okL&&(!okR||(i%2===1));
      const side=p.left?used.l:used.r;let off=0;while(side.some(u=>Math.abs(u-(y+off))<28))off+=6;side.push(y+off);
      const sh=p.left?Math.max(0,p.w+24-x):Math.min(0,W-x-p.w-24);p.d.lastChild.style.transform='translate('+sh+'px,'+off+'px)';p.d.classList.toggle('l',p.left)}
    p.d.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)'})}
function ui(){
  const L=LESSONS[S.sport],intro=S.les==='intro';
  document.querySelectorAll('#lSport button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===S.sport));
  $('lLes').innerHTML='<button data-l="intro" aria-pressed="'+intro+'">Start</button>'+Object.entries(L).map(([k,l])=>'<button data-l="'+k+'" aria-pressed="'+(k===S.les)+'">'+l.n+'</button>').join('');
  $('lLes').querySelectorAll('button').forEach(b=>b.onclick=()=>{S.les=b.dataset.l;ui();build()});
  const on=$('lLes').querySelector('[aria-pressed=true]');if(on)$('lLes').scrollTo({left:on.offsetLeft-$('lLes').offsetLeft-60,behavior:'smooth'});
  $('lMode').classList.toggle('hidden',intro);$('lCams').classList.toggle('hidden',intro);
  document.querySelectorAll('#lMode button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===S.mode));
  const T=$('lText');
  if(intro)T.innerHTML='<h3>Lern von den Profis</h3><p>Wähl Snowboard oder Ski und dann eine Übung. Du siehst jede Bewegung richtig und falsch, kannst die Figur mit dem Finger drehen und in Zeitlupe schauen.</p>';
  else{const l=L[S.les],one=k=>'<h3 class="'+k+'">'+l[k][0]+'</h3><ul class="'+k+'">'+l[k][1].map(t=>'<li>'+t+'</li>').join('')+'</ul>';T.innerHTML=S.mode==='v'?one('r')+one('f'):one(S.mode)}}
export function open(o={}){
  if(!R){init();
    document.querySelectorAll('#lSport button').forEach(b=>b.onclick=()=>{S.sport=b.dataset.s;localStorage.setItem('sport',JSON.stringify(S.sport));if(S.les!=='intro'&&!LESSONS[S.sport][S.les])S.les='stance';ui();if(S.les==='intro')S.les='stance',ui();build()});
    document.querySelectorAll('#lMode button').forEach(b=>b.onclick=()=>{S.mode=b.dataset.m;ui();build(true)});
    document.querySelectorAll('#lCams button').forEach(b=>b.onclick=()=>camTo(b.dataset.c));
    $('lSlow').onclick=()=>{S.speed=S.speed===1?.5:S.speed===.5?.25:1;$('lSlow').textContent=S.speed===1?'1×':S.speed===.5?'½×':'¼×'};
    $('lPlay').onclick=()=>{S.play=!S.play;$('lPlay').textContent=S.play?'❚❚':'▶';$('lPlay').setAttribute('aria-label',S.play?'Anhalten':'Abspielen')}}
  try{S.sport=JSON.parse(localStorage.getItem('sport'))==='ski'?'ski':'board'}catch{}
  if(o.sport)S.sport=o.sport;if(o.lesson){S.les=o.lesson;S.mode=o.mode||'v'}
  running||(running=true,R.clock.getDelta(),requestAnimationFrame(frame));ui();size();build()}
export function close(){running=false}
export const dbg=()=>({R,S});
