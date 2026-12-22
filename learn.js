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
const PX={value:2},INKW={value:.008};
/* Falten: Tuschestriche aus der Ruhehaltung (vR), wandern deshalb mit dem Stoff mit */
const NOISE=`
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float folds(vec3 p,float dark){vec3 a=vec3(abs(p.x),p.yz);
  float j=max(exp(-pow((p.y-.50)/.10,2.))*step(p.y,.8),max(exp(-pow((p.y-.24)/.09,2.))*step(p.y,.5),max(exp(-pow(distance(a,vec3(.386,1.233,0.))/.10,2.)),exp(-pow((p.y-1.12)/.05,2.))*.6)));
  vec3 q=p+.05*vec3(n3(p*8.),n3(p*8.+7.),n3(p*8.+13.));float k=n3(vec3(q.x*9.+q.y*6.,q.y*21.-abs(q.x)*11.,q.z*9.)+3.);
  float w=smoothstep(.48,.9,n3(p*9.+4.)+.24*j+.10*dark);return (1.-smoothstep(.12*w-.03,.12*w+.004,abs(k-.5)*2.))*step(.02,w)*smoothstep(.10,.16,p.y);}
`;
const CLOTH={main:1,dark:1,cloth:1};
function toon(src){
  if(src.name==='lens')return new THREE.MeshPhongMaterial({color:0xf0a94f,emissive:0x5a2c08,specular:0xffffff,shininess:90,side:THREE.DoubleSide});
  const m=new THREE.MeshToonMaterial({color:src.color,map:src.map||null,gradientMap:gradient,vertexColors:true,side:THREE.DoubleSide}),cl=!!CLOTH[src.name];
  m.customProgramCacheKey=()=>'toon'+cl;
  m.onBeforeCompile=s=>{s.uniforms.uP=PX;
   s.vertexShader='varying vec3 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;');
   s.fragmentShader='varying vec3 vR;uniform float uP;\n'+NOISE+s.fragmentShader.replace('#include <opaque_fragment>',`
   #if NUM_DIR_LIGHTS > 0
    float nl=dot(normal,directionalLights[0].direction);
    float hl=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/(4.6*uP))-.5)*2.,band=smoothstep(.40,.06,nl)*smoothstep(-.32,-.02,nl);
    outgoingLight*=mix(1.,.42,(1.-smoothstep(.62*band-.18,.62*band+.05,hl))*step(.03,band));
    float rim=1.-abs(dot(normal,normalize(vViewPosition)));outgoingLight+=(diffuseColor.rgb*.55+.035)*smoothstep(.60,.66,rim)*smoothstep(.25,.45,nl);
    ${cl?'outgoingLight=mix(outgoingLight,vec3(.004,.005,.012)+diffuseColor.rgb*.05,folds(vR,smoothstep(.45,-.3,nl)));':''}
   #endif
   #include <opaque_fragment>`)};return m}
const inkMat=new THREE.MeshBasicMaterial({color:0x080a16,side:THREE.BackSide});
inkMat.onBeforeCompile=s=>{s.uniforms.uW=INKW;s.vertexShader='uniform float uW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=normalize(objectNormal)*uW;')};
/* Tusche-Rand für Instanzen und Bäume: gleich dick, egal wie groß das Teil ist */
const inkInst=c=>{const m=new THREE.MeshBasicMaterial({color:c,side:THREE.BackSide});m.onBeforeCompile=s=>{s.uniforms.uW=INKW;s.vertexShader='uniform float uW;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  #ifdef USE_INSTANCING
   float sI=length(instanceMatrix[0].xyz);transformed+=normalize(position)*(sI>.0001?min(uW*.8,sI*.45)/sI:0.);
  #else
   transformed+=normalize(normal)*uW*2.2;
  #endif`)};return m};
async function kit(sport){
  if(!kits[sport])kits[sport]=(async()=>{const v='?v=3';const[g,meta]=await Promise.all([new GLTFLoader().loadAsync('models/'+sport+'.glb'+v),fetch('models/'+sport+'.json'+v).then(r=>r.json())]);
    const mats={};g.scene.traverse(o=>{if(o.isMesh)o.material=mats[o.material.name]||=toon(o.material)});return{g,meta}})().catch(e=>{delete kits[sport];throw e});
  return kits[sport]}
const trailMat=new THREE.MeshBasicMaterial({color:0xc3d3ef,side:THREE.DoubleSide,depthWrite:false});
trailMat.onBeforeCompile=s=>{s.vertexShader='attribute float e;varying float vE;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvE=e;');
  s.fragmentShader='varying float vE;\n'+s.fragmentShader.replace('#include <opaque_fragment>','float d=min(vE,1.-vE),aa=fwidth(vE);outgoingLight=mix(vec3(.10,.15,.36),outgoingLight*(vE>.72?.80:1.),smoothstep(aa*1.1,aa*2.2,d));\n#include <opaque_fragment>')};
class Figure{
  constructor(k,sport,lane){this.k=k;this.sport=sport;this.lane=lane;this.o=skClone(k.g.scene);this.bones={};const add=[];
    this.o.traverse(o=>{if(o.isBone)this.bones[o.name]=o;if(o.isSkinnedMesh){o.castShadow=true;o.frustumCulled=false;add.push(o)}});
    for(const o of add){const i=new THREE.SkinnedMesh(o.geometry,inkMat);i.bind(o.skeleton,o.bindMatrix);i.frustumCulled=false;o.parent.add(i)}
    this.o.position.x=lane;this.mx=new THREE.AnimationMixer(this.o);this.act=null;this.hist=[];this.tracks=(sport==='board'?['board']:['skiL','skiR']).map(n=>{
      const N=90,g=new THREE.BufferGeometry();const e=new Float32Array(N*2);for(let i=0;i<N;i++)e[i*2+1]=1;g.setAttribute('e',new THREE.BufferAttribute(e,1));g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*6),3));const ix=[];for(let i=0;i<N-1;i++)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);g.setIndex(ix);
      const m=new THREE.Mesh(g,trailMat);m.frustumCulled=false;m.renderOrder=.5;return{n,N,m,h:[]}});
    this.meta=null;this.last=new THREE.Vector3()}
  play(name){const c=this.k.g.animations.find(a=>a.name===name);const a=this.mx.clipAction(c);a.reset().play();if(this.act&&this.act!==a){a.crossFadeFrom(this.act,.35,false)}this.act=a;this.meta=this.k.meta[name];this.name=name}
  speed(){const m=this.meta;if(!m||!this.act)return 0;const x=(this.act.time/m.dur%1)*20,i=Math.floor(x);return m.v[i]+(m.v[Math.min(20,i+1)]-m.v[i])*(x-i)}
}
const rnd=(k=>()=>(k=Math.imul(k^k>>>15,k|1),k^=k+Math.imul(k^k>>>7,k|61),((k^k>>>14)>>>0)/4294967296))(20261222);
function snowTex(){const N=1024,c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d');x.fillStyle='#f4f7ff';x.fillRect(0,0,N,N);x.lineCap='round';
  for(let i=0;i<9;i++){const X=rnd()*N,Y=rnd()*N,w=60+rnd()*120,h=26+rnd()*36;for(const a of[-N,0,N])for(const b of[-N,0,N]){x.fillStyle='#dfe8fb';x.beginPath();x.ellipse(X+a,Y+b,w*.4,h*2.4,.12,0,7);x.fill()}}
  for(let g=0;g<24;g++){const X=rnd()*N,Y=rnd()*N,k=2+Math.floor(rnd()*5),L=50+rnd()*190;for(let i=0;i<k;i++){const a=X+i*8+rnd()*3,b=Y+rnd()*60-30,l=L*(.5+rnd()*.7);for(const q of[-N,0,N])for(const z of[-N,0]){x.fillStyle='#93a8d8';x.beginPath();x.moveTo(a+q,b+z);x.lineTo(a+q+2.6,b+z+l*.5);x.lineTo(a+q+1,b+z+l);x.lineTo(a+q-1.4,b+z+l*.5);x.fill()}}}
  for(let i=0;i<150;i++){x.fillStyle='#8ba0d0';x.beginPath();x.arc(rnd()*N,rnd()*N,.6+rnd()*1.1,0,7);x.fill()}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(8,8);t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;return t}
/* Panorama: gezeichnete Berge und Wald, nahtlos rundherum */
function skyTex(){const W=2048,H=512,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,H*.72);g.addColorStop(0,'#2a62ba');g.addColorStop(.55,'#4c8bdc');g.addColorStop(1,'#a9cdf5');x.fillStyle=g;x.fillRect(0,0,W,H);
  const ink='#0b1026',base=H*.74;
  const mount=(X,w,h,far)=>{const top=[X,base-h],n=7,L=[],Rr=[],M=[];for(let i=1;i<=n;i++){const k=i/n,j=()=>(rnd()-.5)*w*.055;L.push([X-w*k*(.82+.18*k)+j(),base-h*(1-k)+j()]);Rr.push([X+w*k*(.82+.18*k)+j(),base-h*(1-k)+j()]);M.push([X+w*.10*Math.sin(i*2.1+X)+w*.12*k+(i%2?1:-1)*w*.05,base-h*(1-k)])}
    const st=[];for(let i=0;i<26;i++){const k=.12+rnd()*.8,u=rnd();st.push([X+w*.06+w*k*.8*u,base-h*(1-k)+4,(.03+rnd()*.07)*h,u])}
    for(const o of[-W,0,W]){const pl=(a,f)=>{x.beginPath();a.forEach((p,i)=>i?x.lineTo(p[0]+o,p[1]):x.moveTo(p[0]+o,p[1]));f&&x.closePath()};
      pl([top,...L,[X+w,base],...Rr.slice().reverse()],1);x.fillStyle=far?'#d5e4fa':'#fbfdff';x.fill();pl([top,...M,[X+w,base],...Rr.slice().reverse()],1);x.fillStyle=far?'#93b1e0':'#7f9ad0';x.fill();
      x.fillStyle=far?'#6d8cc4':ink;for(const[a,b,l]of st){x.beginPath();x.moveTo(a+o,b);x.lineTo(a+o+l*.55,b+l);x.lineTo(a+o+l*.28,b+l*.9);x.fill()}
      x.strokeStyle=far?'#4a69a8':ink;x.lineWidth=far?1.5:3;x.lineJoin='round';pl([...L.slice().reverse(),top,...Rr]);x.stroke()}};
  for(let i=0;i<9;i++)mount(i*228+rnd()*90,190+rnd()*70,130+rnd()*70,1);for(let i=0;i<6;i++)mount(i*341+60+rnd()*120,200+rnd()*90,170+rnd()*110,0);
  for(let row=0;row<3;row++)for(let i=0;i<150;i++){const X=i*W/150+rnd()*10,h=(24+rnd()*26)*(1+row*.25),b=base+10+row*14,w=h*.26;for(const o of[-W,0,W]){x.fillStyle=['#2d4a86','#182a57','#0c1530'][row];x.beginPath();x.moveTo(X+o,b-h);for(let k=1;k<=4;k++){x.lineTo(X+o+w*k/4,b-h+h*k/4);x.lineTo(X+o+w*k/4*.55,b-h+h*k/4)}for(let k=4;k>=1;k--){x.lineTo(X+o-w*k/4*.55,b-h+h*k/4);x.lineTo(X+o-w*k/4,b-h+h*k/4)}x.fill();if(row&&i%3===0){x.fillStyle='#dbe7fb';x.beginPath();x.moveTo(X+o,b-h);x.lineTo(X+o+w*.3,b-h*.68);x.lineTo(X+o-w*.3,b-h*.62);x.fill()}}}
  x.fillStyle='#e6eefc';x.fillRect(0,base+38,W,H);
  const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.repeat.set(3,1);t.colorSpace=THREE.SRGBColorSpace;return t}
function pineGeo(){const pos=[],col=[],nor=[],a=new THREE.Vector3(),b=new THREE.Vector3(),n=new THREE.Vector3(),tri=(p,q,s,c)=>{a.subVectors(q,p);b.subVectors(s,p);n.crossVectors(a,b).normalize();for(const v of[p,q,s]){pos.push(v.x,v.y,v.z);nor.push(n.x,n.y,n.z);col.push(...c)}},D=[.035,.075,.17],D2=[.02,.045,.11],W=[.93,.96,1],V=(r,t,y)=>new THREE.Vector3(Math.cos(t)*r,y,Math.sin(t)*r);
  for(let i=0;i<6;i++){const t=i/6*6.283,u=(i+1)/6*6.283;tri(V(.13,t,0),V(.13,t,.6),V(.13,u,.6),[.10,.06,.05]);tri(V(.13,t,0),V(.13,u,.6),V(.13,u,0),[.10,.06,.05])}
  for(let l=0;l<5;l++){const y=.45+l*.52,h=1.0-l*.07,ra=1.02-l*.18,N=14,top=new THREE.Vector3(0,y+h,0),ctr=new THREE.Vector3(0,y+.14,0);for(let i=0;i<N;i++){const t=(i+l*.5)/N*6.283,u=(i+1+l*.5)/N*6.283,r1=ra*(i%2?1:.74),r2=ra*(i%2?.74:1),y1=y-(i%2?.10:-.05),y2=y-(i%2?-.05:.10),p=V(r1,t,y1),q=V(r2,u,y2),m1=p.clone().lerp(top,i%2?.42:.60),m2=q.clone().lerp(top,i%2?.60:.42);
      tri(p,m1,q,D);tri(q,m1,m2,D);const o=1.05;m1.x*=o;m1.z*=o;m2.x*=o;m2.z*=o;tri(m1,top,m2,W);tri(q,ctr,p,D2)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const h=g.clone(),hn=h.attributes.normal;for(let i=0;i<hn.count;i++){n.set(pos[i*3],0,pos[i*3+2]).normalize();n.y=.35;n.normalize();hn.setXYZ(i,n.x,n.y,n.z)}return[g,h]}
function init(){
  const cv=$('lCv'),r=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});PX.value=Math.min(devicePixelRatio||1,2);r.setPixelRatio(PX.value);r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
  const sc=new THREE.Scene();sc.background=new THREE.Color(0x2a62ba);sc.fog=new THREE.Fog(0xe2ebfc,20,58);
  const cam=new THREE.PerspectiveCamera(36,1,.1,220),ctl=new OrbitControls(cam,cv);ctl.enablePan=false;ctl.enableDamping=true;ctl.minDistance=2.2;ctl.maxDistance=11;ctl.maxPolarAngle=1.62;
  sc.add(new THREE.HemisphereLight(0xdfe8ff,0x8796d8,1.5));const sun=new THREE.DirectionalLight(0xfff6e6,2.6);sun.position.set(-3.5,6,4.5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:1,far:16});sun.shadow.bias=-.0008;sun.shadow.normalBias=.02;sc.add(sun);
  const hill=new THREE.Group();sc.add(hill);const tex=snowTex(),gr=new THREE.Mesh(new THREE.PlaneGeometry(96,96),new THREE.MeshToonMaterial({map:tex,gradientMap:gradient}));gr.rotation.x=-Math.PI/2;gr.receiveShadow=true;hill.add(gr);
  const sky=new THREE.Mesh(new THREE.CylinderGeometry(95,95,50,64,1,true),new THREE.MeshBasicMaterial({map:skyTex(),side:THREE.BackSide,fog:false,depthWrite:false}));sky.renderOrder=-1;sky.position.y=50*.24;const dome=new THREE.Group();dome.add(sky);sc.add(dome);
  const[pg,ph]=pineGeo(),pm=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:gradient}),pi=inkInst(0x080a16),trees=[];
  for(let i=0;i<30;i++){const t=new THREE.Group();t.add(new THREE.Mesh(pg,pm),new THREE.Mesh(ph,pi));const s=(i%2?1:-1);t.position.set(s*(7.5+(i*2.7)%12),0,-36+(i*2.41)%72);t.scale.setScalar(.95+(i*.37)%.9);t.rotation.y=i;hill.add(t);trees.push(t)}
  /* Pulverschnee: Kugelwolken mit Tuscherand. Überlappende Kugeln verdecken den Rand der anderen, so entsteht eine Wolke */
  const P=420,sgeo=new THREE.IcosahedronGeometry(1,2),puffG=new THREE.DataTexture(new Uint8Array([70,70,70,255,170,170,170,255,255,255,255,255]),3,1);puffG.minFilter=puffG.magFilter=THREE.NearestFilter;puffG.needsUpdate=true;
  const sg=new THREE.InstancedMesh(sgeo,new THREE.MeshToonMaterial({color:0xffffff,emissive:0x3d4f80,emissiveIntensity:.8,gradientMap:puffG}),P),si=new THREE.InstancedMesh(sgeo,inkInst(0x18213f),P);si.instanceMatrix=sg.instanceMatrix;sg.frustumCulled=si.frustumCulled=false;si.material.depthWrite=false;si.renderOrder=1;sg.renderOrder=2;hill.add(sg,si);
  R={r,sc,cam,ctl,hill,tex,dome,trees,figs:[],spray:{m:sg,P,i:0,p:Array.from({length:P},()=>({l:0,m:1,x:0,y:-9,z:0,vx:0,vy:0,vz:0,s:0,d:0}))},dist:0,fn:0,clock:new THREE.Clock(),tilt:0};
  new ResizeObserver(size).observe($('lStage'));size();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&running)R.clock.getDelta()})}
function size(){const b=$('lStage').getBoundingClientRect();if(!b.width||!b.height)return;R.r.setSize(b.width,b.height,false);R.cam.aspect=b.width/b.height;R.cam.updateProjectionMatrix()}
const VIEW={front:[.92,.13,1],side:[1,.10,.12],back:[-.5,.34,-1]};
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
    R.hill.rotation.x=intro?0:SLOPE;R.dome.rotation.x=intro?0:SLOPE*.55;if(!keepCam||!same)camTo(S.view||'front');labels();$('lLoad').classList.add('hidden')
  }catch(e){console.error(e);$('lLoad').textContent='Die 3D-Figuren konnten nicht geladen werden. Prüf dein Netz und öffne den Tab noch einmal.'}}
function labels(){
  const box=$('lPins');box.innerHTML='';R.pins=[];
  const L=S.les!=='intro'&&LESSONS[S.sport][S.les];if(!L)return;
  R.figs.forEach(f=>{const k=f.name.endsWith('_f')?'f':'r';
    if(R.figs.length>1){const d=document.createElement('div');d.className='lp big '+k;d.textContent=k==='r'?'Richtig':'Falsch';box.append(d);R.pins.push({d,f,b:'head',up:.42});return}
    L[k][2].forEach(([b,t],i)=>{const d=document.createElement('div');d.className='lp '+k;d.innerHTML='<i></i><span></span>';d.lastChild.textContent=t;box.append(d);R.pins.push({d,f,b,up:0,w:d.lastChild.offsetWidth})})})}
const q4=new THREE.Quaternion(),q5=new THREE.Quaternion(),ax=new THREE.Vector3(),n1=new THREE.Vector3(),n2=new THREE.Vector3(),mt=new THREE.Matrix4();
function frame(){
  if(!running)return;requestAnimationFrame(frame);
  const raw=R.clock.getDelta(),real=Math.min(.05,raw);if(raw<.25){R.ft=(R.ft??.016)*.97+raw*.03;if(++R.fn>120&&R.ft>.030&&PX.value>1){PX.value=Math.max(1,PX.value*.75);R.r.setPixelRatio(PX.value);size();R.fn=0}}
  const dt=S.play?real*S.speed:0;let v=0;
  R.figs.forEach((f,i)=>{f.mx.update(dt);const s=f.speed();if(!i)v=s;else v=Math.min(v,s)||s});
  if(R.figs.length>1&&R.figs[0].meta&&S.les!=='intro')v=(R.figs[0].speed()+R.figs[1].speed())/2;
  R.dist+=v*dt;R.tex.offset.y=-((R.dist/12)%1);
  if(dt&&v)for(const t of R.trees){t.position.z-=v*dt;if(t.position.z<-36)t.position.z+=72}
  R.hill.updateMatrixWorld(true);
  const sp=R.spray;
  for(const f of R.figs)for(const t of f.tracks){const b=f.bones[t.n];if(!b)continue;b.getWorldPosition(v3);R.hill.worldToLocal(v3);b.getWorldQuaternion(q4);
      const w=f.sport==='board'?.13:.05;ax.set(0,1,0).applyQuaternion(q4);ax.applyQuaternion(q4.copy(R.hill.quaternion).invert()); // Längsachse
      const yaw=Math.abs(Math.atan2(ax.x,Math.abs(ax.z)||.001)),wide=w+Math.sin(yaw)*(f.sport==='board'?.55:.42);
      if(S.les==='intro'){t.h.length=0}else{const l=t.h[0];if(l&&Math.abs(v3.x-l.x)>1.2)t.h.length=0;if(!l||R.dist-l.d>.09){t.h.unshift({x:v3.x,d:R.dist,w:wide});if(t.h.length>t.N)t.h.pop()}}
      const p=t.m.geometry.attributes.position,a=p.array;for(let i=0;i<t.N;i++){const h=t.h[Math.min(i,t.h.length-1)]||{x:0,d:R.dist+99,w:0},z=v3.z+(h.d-R.dist),q=i*6;a[q]=h.x-h.w;a[q+3]=h.x+h.w;a[q+1]=a[q+4]=.006;a[q+2]=a[q+5]=z}p.needsUpdate=true;
      // Pulverschnee: kommt von der belasteten Kante und fliegt aus der Kurve hinaus
      n1.set(1,0,0).applyQuaternion(b.getWorldQuaternion(q5)).applyQuaternion(q4.copy(R.hill.quaternion).invert());n2.set(0,0,1).applyQuaternion(q5).applyQuaternion(q4);
      const nn=Math.abs(n1.y)>Math.abs(n2.y)?n1:n2;if(nn.y<0)nn.negate();const edge=Math.acos(Math.min(1,nn.y)),hl=Math.hypot(nn.x,nn.z)||1,ox=-nn.x/hl,oz=-nn.z/hl,vv=f.speed(),pw=Math.min(1.6,vv*(Math.max(0,edge-.10)*1.25+Math.sin(yaw)*.13)*(f.sport==='board'?1:.8));
      if(dt&&S.les!=='intro'&&pw>.12){t.em=(t.em||0)+dt*(f.sport==='board'?230:120)*pw/R.figs.length**.5;while(t.em>1){t.em--;const o=sp.p[sp.i=(sp.i+1)%sp.P],u=(Math.random()-.62)*(f.sport==='board'?1.15:1.3),dot=Math.random()<.16,k=.5+Math.random();
        o.d=dot;o.m=o.l=dot?.5+Math.random()*.35:.55+Math.random()*.45;o.x=v3.x+ax.x*u+ox*.10;o.z=v3.z+ax.z*u+oz*.10;o.y=.01+Math.random()*.05;o.vx=ox*k*(dot?1.9:1.05)*pw+(Math.random()-.5)*.3;o.vz=oz*k*(dot?1.9:1.05)*pw;o.vy=(dot?1.7+Math.random()*1.5:.25+Math.random()*1.2)*Math.sqrt(pw);o.s=dot?.011+Math.random()*.014:(.04+Math.random()*.06)*Math.min(1.25,.55+pw*.6)}}}
  sp.p.forEach((o,i)=>{let s=0;if(o.l>0){o.l-=dt;const g=o.d?5.2:1.1,q=Math.exp(-dt*(o.d?.6:2.2));o.vx*=q;o.vz*=q;o.vy-=g*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=(o.vz-v*.97)*dt;if(o.y<0){o.y=0;o.vy=0;if(o.d)o.l=0}const a=1-o.l/o.m;s=o.l>0?o.s*(o.d?1:Math.min(1,.35+a*3.4)*Math.min(1,(1-a)*2.1)):0}
    mt.makeScale(s,s*(o.d?1:.86),s).setPosition(o.x,o.y,o.z);sp.m.setMatrixAt(i,mt)});sp.m.instanceMatrix.needsUpdate=true;
  INKW.value=Math.min(.02,Math.max(.0045,R.cam.position.distanceTo(R.ctl.target)*.00165));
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
