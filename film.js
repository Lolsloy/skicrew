/* SkiCrew: Abfahrt als 3D-Film. Wird erst geladen, wenn jemand einen Film öffnet. */
const EX=1.3,INTRO=6,OUT=7.5,R=Math.PI/180,LATM=110540;
const DEM='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/',IMG='server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const cl=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,k)=>a+(b-a)*k,ez=x=>{x=cl(x,0,1);return x*x*x*(x*(6*x-15)+10)};
const de=(x,n=0)=>x.toLocaleString('de-AT',{minimumFractionDigits:n,maximumFractionDigits:n}),wait=ms=>new Promise(r=>setTimeout(r,ms));
const smooth=(a,n)=>n<1?a.slice():a.map((_,i)=>{let s=0,g=0;for(let j=-n;j<=n;j++){const w=1+Math.cos(Math.PI*j/(n+1));s+=a[cl(i+j,0,a.length-1)]*w;g+=w}return s/g});
const canvas=(w,h)=>{if(self.OffscreenCanvas)return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const col=q=>q<15?'#4dabf7':q<30?'#2f9e54':q<45?'#f5b301':q<60?'#f08c00':'#d92d20';
const CSS=`#film{position:fixed;inset:0;z-index:1400;background:#03202f;color:#fff;font:15px/1.4 "Open Sans",system-ui,sans-serif;--ft:env(safe-area-inset-top,0px);--fb:env(safe-area-inset-bottom,0px)}
#film .sg{position:relative;height:100%;max-width:62dvh;margin:auto;overflow:hidden}#film .mp{position:absolute;inset:0}
#film .sh{position:absolute;left:0;right:0;pointer-events:none;z-index:3}#film .sh.t{top:0;height:26%;background:linear-gradient(#03202fd0,#03202f00)}#film .sh.b{bottom:0;height:38%;background:linear-gradient(#03202f00,#03202fe6 75%)}
#film .ol{position:absolute;z-index:5;pointer-events:none;left:22px;right:22px;opacity:0}#film .ti{top:calc(var(--ft) + 74px)}#film .ti h1{font:700 40px/1.04 Jost;margin:4px 0 8px;overflow-wrap:anywhere}#film .ti p{margin:0;font-size:16px}
#film .hu,#film .en{bottom:calc(var(--fb) + 28px)}#film .rw{display:flex;align-items:flex-end;justify-content:space-between}#film .sp{font:700 74px/.85 Jost;font-variant-numeric:tabular-nums;letter-spacing:-.03em}#film .sp small{font:600 18px Jost;letter-spacing:0;margin-left:6px}
#film .va{text-align:right;font:600 21px/1.35 Jost;font-variant-numeric:tabular-nums}#film svg{display:block;width:100%;height:56px;margin-top:14px;overflow:visible}
#film .ch{top:calc(var(--ft) + 84px);text-align:center}#film .cb{display:inline-flex;align-items:center;gap:11px;text-align:left;background:#fff;color:#03344e;border-radius:12px;padding:9px 16px}#film .cb i{flex:none;width:14px;height:14px;border-radius:50%}#film .cb b{display:block;font:700 19px/1.15 Jost}#film .cb small{display:block;font-size:14px}#film .cb small:empty,#film .nt:empty{display:none}#film .nt{margin:14px 0 0;font-size:15px;font-weight:600}#film .fl.st{background:#d92d20;color:#fff}
#film .en h2{font:700 32px/1.05 Jost;margin:0 0 14px;color:#fff}#film .gr{display:grid;grid-template-columns:1fr 1fr;gap:12px 20px}#film .gr b{display:block;font:700 34px/1 Jost;font-variant-numeric:tabular-nums}#film .gr span{font-size:14px}
#film .pn{width:38px;height:38px;border-radius:50%;border:3px solid #fff;color:#fff;font:700 14px "Open Sans";display:grid;place-items:center;box-shadow:0 3px 12px #0009}#film .fl{background:#fff;color:#03344e;font:700 14px Jost;border-radius:9px;padding:4px 9px;box-shadow:0 3px 10px #0007;white-space:nowrap}
#film .ct{position:absolute;z-index:9;top:calc(var(--ft) + 12px);left:14px;right:14px;display:flex;gap:8px}#film .ct button{border:0;border-radius:12px;min-height:46px;min-width:46px;padding:0 15px;font:600 15px Jost;background:#fff;color:#03344e;box-shadow:none}#film .ct .x{margin-left:auto}
#film .lo{position:absolute;inset:0;z-index:8;background:#03344e;display:grid;place-content:center;justify-items:center;text-align:center;font:600 22px Jost;gap:14px;padding:24px}#film .lo i{display:block;width:200px;height:6px;border-radius:9px;background:#ffffff33;overflow:hidden}#film .lo i i{width:0;background:#fff;transition:width .3s}
#film .maplibregl-ctrl-attrib{font-size:9px!important;line-height:1.3;color:#111;background:#ffffff88!important}`;
/* Winter: Wiesen im Luftbild werden Schnee, Wald bleibt dunkel */
const LUT=new Uint8ClampedArray(768);for(let i=0;i<256;i++){const l=i/255,k=cl((l-.2)/.2,0,1),q=k*k*(3-2*k),a=[l*.95+.03,l*1.02+.07,l*1.05+.12],b=[.84+l*.17,.89+l*.13,.94+l*.09];for(let j=0;j<3;j++)LUT[i*3+j]=255*mix(a[j],b[j],q)}
let proto=false;
async function snow(q,ab){const r=await fetch('https://'+q.url.slice(7),{signal:ab.signal});if(!r.ok)throw Error('Bild '+r.status);const b=await createImageBitmap(await r.blob()),o=canvas(b.width,b.height),c=o.getContext('2d',{willReadFrequently:true});c.drawImage(b,0,0);
  const im=c.getImageData(0,0,b.width,b.height),d=im.data;for(let i=0;i<d.length;i+=4){const l=(d[i]*.36+d[i+1]*.5+d[i+2]*.14|0)*3;d[i]=LUT[l];d[i+1]=LUT[l+1];d[i+2]=LUT[l+2]}c.putImageData(im,0,0);return{data:await createImageBitmap(o)}}
/* Höhe aus denselben Geländedaten wie die Karte */
function heights(){const T={};const g=async(px,py)=>{const k=(px>>8)+'/'+(py>>8);T[k]??=(async()=>{const r=await fetch(DEM+'14/'+k+'.png');if(!r.ok)throw Error('Höhe');const b=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none'}),c=canvas(256,256).getContext('2d',{willReadFrequently:true});c.drawImage(b,0,0);return c.getImageData(0,0,256,256).data})();const d=await T[k],i=((py&255)*256+(px&255))*4;return d[i]*256+d[i+1]+d[i+2]/256-32768};
  return async(lng,lat)=>{const n=2**22,x=(lng+180)/360*n-.5,y=(1-Math.asinh(Math.tan(lat*R))/Math.PI)/2*n-.5,X=Math.floor(x),Y=Math.floor(y);return mix(mix(await g(X,Y),await g(X+1,Y),x-X),mix(await g(X,Y+1),await g(X+1,Y+1),x-X),y-Y)}}

/* Aus der gespeicherten Spur [Breite, Länge, Höhe, Sekunde, km/h] gleichmäßige Punkte machen */
export function prepare(track){
  const K=111320*Math.cos(track[0][0]*R),D=(a,b)=>Math.hypot((b[1]-a[1])*K,(b[0]-a[0])*LATM);
  const P=[track[0]];for(const p of track.slice(1)){const l=P[P.length-1],d=D(l,p),s=p[3]-l[3];if(d<1||(d>40&&d/Math.max(1,s)>42))continue;P.push(p)}   // GPS-Sprünge weg
  const cum=[0];for(let i=1;i<P.length;i++)cum.push(cum[i-1]+D(P[i-1],P[i]));const L=cum[cum.length-1];if(P.length<4||L<120)return null;
  const N=Math.round(cl(L/4,30,1400)),ST=L/N,X=[],Y=[],A=[],V=[],Z=[];let j=1;
  for(let n=0;n<=N;n++){const m=n*ST;while(j<P.length-1&&cum[j]<m)j++;const a=P[j-1],b=P[j],k=cl((m-cum[j-1])/((cum[j]-cum[j-1])||1),0,1);X.push(mix(a[1],b[1],k));Y.push(mix(a[0],b[0],k));A.push(mix(a[2],b[2],k));V.push(mix(a[4],b[4],k));Z.push(mix(a[3],b[3],k))}
  return{K,L,N,ST,W:m=>Math.max(1,Math.round(m/ST)),X:smooth(X,1),Y:smooth(Y,1),A,Z,v:smooth(V,1)}}

/* o: track, name, sub, ini, color, pistes[], vert, dist, max, secs, marks[{t,fall,col,title,sub}], judged, onClose, rec */
export function open(o){
  const G=prepare(o.track);if(!G)return null;
  if(!document.getElementById('filmCss')){const s=document.createElement('style');s.id='filmCss';s.textContent=CSS;document.head.appendChild(s)}
  const box=document.createElement('div');box.id='film';box.setAttribute('role','dialog');box.setAttribute('aria-label','Abfahrt als 3D-Film');
  box.innerHTML='<div class="sg"><div class="mp"></div><div class="sh t"></div><div class="sh b"></div><div class="ol ti"><h1></h1><p></p></div><div class="ol ch"><div class="cb"><i></i><div><b></b><small></small></div></div></div><div class="ol hu"><div class="rw"><div class="sp"><span>0</span><small>km/h</small></div><div class="va"><div class="hm"></div><div class="km"></div></div></div><svg viewBox="0 0 300 62" preserveAspectRatio="none" aria-hidden="true"><path class="pA" fill="#ffffff2e"/><path class="pL" fill="none" stroke="#fff" stroke-width="2.5" vector-effect="non-scaling-stroke"/><line y1="0" y2="62" stroke="#ff5a4d" stroke-width="3" vector-effect="non-scaling-stroke"/></svg></div><div class="ol en"><h2>Geschafft!</h2><div class="gr"></div><p class="nt"></p></div><div class="ct"><button class="pp" hidden>Pause</button><button class="rs" hidden>Von vorne</button><button class="x" aria-label="Film schließen">✕</button></div><div class="lo"><div class="lt" aria-live="polite">Film wird vorbereitet</div><i><i class="lb"></i></i></div></div>';
  document.body.appendChild(box);const q=s=>box.querySelector(s);let map=null,dead=false,raf=0,lock=null,play=true,t=0;
  const close=()=>{if(dead)return;dead=true;cancelAnimationFrame(raf);removeEventListener('keydown',key);lock?.release?.().catch(()=>{});try{map?.remove()}catch{}box.remove();o.onClose?.()},key=e=>{if(e.key==='Escape')close()};
  addEventListener('keydown',key);q('.x').onclick=close;q('.x').focus();
  const fail=m=>{if(dead)return;q('.lt').textContent=m;q('.lo>i').style.display='none'},F={box,close,ready:null};
  navigator.wakeLock?.request('screen').then(l=>dead?l.release():lock=l).catch(()=>{});
  F.ready=(async()=>{
    const{K,L,N,ST,W,X,Y,Z,v}=G,M=(o.marks||[]).map(m=>{let i=Z.findIndex(z=>z>=m.t);return{...m,i:i<0?N:i}}).sort((a,b)=>a.i-b.i),falls=M.filter(m=>m.fall),RIDE=cl(9+L/105,12,28)+Math.min(6,falls.length*2),DUR=F.DUR=INTRO+RIDE+OUT;
    const cx=smooth(X,W(90)),cy=smooth(Y,W(90));let E;try{const h=heights();E=await Promise.all(X.map((x,i)=>h(x,Y[i])))}catch{return fail('Der Film braucht gutes Internet. Versuch es später nochmal.')}if(dead)return;
    E=smooth(E,W(24));const cE=smooth(E,W(90)),fall=E[0]-E[N],vert=o.vert??Math.max(0,fall),dist=o.dist??L,mx=o.max??Math.max(...v),secs=o.secs??o.track[o.track.length-1][3];
    const tm=[0];{let sum=0;const sl=i=>falls.some(m=>Math.abs(m.i-i)*ST<30);for(let i=1;i<=N;i++)sum+=ST/(Math.max(12,(v[i]+v[i-1])/2)/3.6);const add=falls.length?sum*.09/(60/ST):0;for(let i=1;i<=N;i++)tm.push(tm[i-1]+ST/(Math.max(12,(v[i]+v[i-1])/2)/3.6)+(sl(i)?add:0))}   // Stehenbleiben wird übersprungen, beim Sturz läuft der Film langsamer
    let br=[];for(let i=0;i<=N;i++){const a=Math.max(0,i-W(80)),b=Math.min(N,i+W(180));br.push(Math.atan2((cx[b]-cx[a])*K,(cy[b]-cy[a])*LATM)/R)}for(let i=1;i<=N;i++)while(Math.abs(br[i]-br[i-1])>180)br[i]+=br[i]<br[i-1]?360:-360;br=smooth(br,W(120));
    let pt=[];for(let i=0;i<=N;i++){let m=0;for(const[a,b]of[[-180,0],[-80,40],[-40,100]]){const u=cl(i+Math.round(a/ST),0,N),w=cl(i+Math.round(b/ST),0,N);if((w-u)*ST>32)m=Math.max(m,Math.atan(EX*(cE[u]-cE[w])/((w-u)*ST))/R)}pt.push(cl(66-m*.95,38,64))}pt=smooth(pt,W(180));
    const top=v.indexOf(Math.max(...v)),mid=((br[0]+br[N])/2+br[N>>1])/2,far=Math.hypot((X[N]-X[0])*K,(Y[N]-Y[0])*LATM);let ob=far>L*.35?Math.atan2((X[N]-X[0])*K,(Y[N]-Y[0])*LATM)/R:mid;while(ob-mid>180)ob-=360;while(ob-mid<-180)ob+=360;
    q('.ti h1').textContent=o.name;q('.ti p').innerHTML='<span></span><br>Von '+de(E[0])+' m auf '+de(E[N])+' m';q('.ti p span').textContent=o.sub;
    q('.gr').innerHTML=[[de(dist/1000,2),'Kilometer'],[de(vert),'Höhenmeter bergab'],[de(mx),'km/h Top-Speed'],[Math.floor(secs/60)+':'+String(Math.floor(secs%60)).padStart(2,'0'),'Minuten']].map(a=>'<div><b>'+a[0]+'</b><span>'+a[1]+'</span></div>').join('');
    {const lo=Math.min(...E),hi=Math.max(...E),s=Math.max(1,N/90|0),pp=[];for(let i=0;i<=N;i++)if(i%s===0||i===N)pp.push((i/N*300).toFixed(1)+' '+(6+(hi-E[i])/((hi-lo)||1)*50).toFixed(1));q('.pL').setAttribute('d','M'+pp.join('L'));q('.pA').setAttribute('d','M'+pp.join('L')+'L300 62L0 62Z')}
    if(!proto){proto=true;maplibregl.addProtocol('snow',snow)}
    const dem=()=>({type:'raster-dem',tiles:[DEM+'{z}/{x}/{y}.png'],encoding:'terrarium',tileSize:256,maxzoom:14}),none={type:'FeatureCollection',features:[]},near=o.pistes.filter(f=>{const c=f.geometry.coordinates[0];return Math.hypot((c[0]-X[0])*K,(c[1]-Y[0])*LATM)<9000});
    map=new maplibregl.Map({container:q('.mp'),fadeDuration:0,interactive:false,maxPitch:80,maxTileCacheSize:600,centerClampedToGround:false,canvasContextAttributes:{antialias:true},attributionControl:{compact:false},pixelRatio:Math.min(devicePixelRatio||1,o.rec?2:1.75),center:[cx[0],cy[0]],zoom:14,
      style:{version:8,sources:{s:{type:'raster',tiles:['snow://'+IMG],tileSize:256,maxzoom:18,attribution:'Luftbild © Esri, Maxar · Höhen © Mapzen/AWS · Pisten © OpenStreetMap'},dem:{...dem(),...o.dem},dem2:dem(),p:{type:'geojson',data:{type:'FeatureCollection',features:near}},r:{type:'geojson',tolerance:0,data:none},m:{type:'geojson',data:{type:'FeatureCollection',features:M.filter(m=>!m.fall).map(m=>({type:'Feature',properties:{i:m.i,c:m.col},geometry:{type:'Point',coordinates:[X[m.i],Y[m.i]]}}))}}},
       layers:[{id:'bg',type:'background',paint:{'background-color':'#e9f1f6'}},{id:'s',type:'raster',source:'s'},
        {id:'h',type:'hillshade',source:'dem2',paint:{'hillshade-exaggeration':.36,'hillshade-shadow-color':'#2b5a7d','hillshade-highlight-color':'#ffffff','hillshade-accent-color':'#7fa6c0'}},
        {id:'pc',type:'line',source:'p',filter:['==',['get','kind'],'piste'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':['interpolate',['exponential',2],['zoom'],13,5,17,52],'line-opacity':.55,'line-blur':['interpolate',['linear'],['zoom'],13,1,17,10]}},
        {id:'li',type:'line',source:'p',filter:['==',['get','kind'],'lift'],paint:{'line-color':'#20303c','line-width':2,'line-dasharray':[2,2]}},
        {id:'rc',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],13,6,16.5,11]}},
        {id:'rl',type:'line',source:'r',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','c'],'line-width':['interpolate',['linear'],['zoom'],13,3.6,16.5,7]}},{id:'mk',type:'circle',source:'m',filter:['<=',['get','i'],-1],paint:{'circle-color':['get','c'],'circle-radius':['interpolate',['linear'],['zoom'],13,5,16.5,9],'circle-stroke-color':'#fff','circle-stroke-width':2.5,'circle-pitch-alignment':'viewport'}}],
       terrain:{source:'dem',exaggeration:EX},sky:{'sky-color':'#4f9fd0','horizon-color':'#dcebf4','fog-color':'#dfeaf2','fog-ground-blend':.55,'horizon-fog-blend':.7,'sky-horizon-blend':.75,'atmosphere-blend':0}}});
    F.map=map;map.on('error',()=>{});
    const ok=await Promise.race([new Promise(r=>map.once('load',()=>r(true))),wait(20000)]);if(dead)return;if(!ok)return fail('Das Internet ist gerade zu langsam für den Film. Versuch es später nochmal.');
    const T=X.map((x,i)=>[x,Y[i]]),pin=document.createElement('div'),fe=document.createElement('div');pin.className='pn';pin.textContent=o.ini;pin.style.background=o.color;fe.innerHTML='<div class="fl">'+de(mx)+' km/h</div>';
    const mk=new maplibregl.Marker({element:pin}).setLngLat(T[0]).addTo(map);new maplibregl.Marker({element:fe,anchor:'bottom',offset:[0,-8]}).setLngLat(T[top]).addTo(map);
    const fm=falls.map(m=>{const e=document.createElement('div');e.innerHTML='<div class="fl st">Sturz</div>';e.firstChild.style.opacity=0;new maplibregl.Marker({element:e,anchor:'bottom',offset:[0,-6]}).setLngLat(T[m.i]).addTo(map);return[m.i,e.firstChild]});
    const H=()=>map.getContainer().clientHeight/720,b=new maplibregl.LngLatBounds();T.forEach(p=>b.extend(p));const cam=map.cameraForBounds(b,{padding:{top:90*H(),bottom:90*H(),left:40,right:40},bearing:ob}),bc=b.getCenter();
    const C={x:bc.lng,y:bc.lat,e:(Math.min(...E)+Math.max(...E))/2*EX,z:cl(cam.zoom-.1,11.5,15)},RZ=16.45-cl(Math.log2(L/RIDE/75),0,1.1);
    const segs=[];{let s=0;for(let i=1;i<=N;i++)if(col(v[i])!==col(v[s])||i===N){segs.push([s,i,col(v[s])]);s=i}}
    const at=(a,f)=>{const i=Math.min(N-1,Math.floor(f));return mix(a[i],a[i+1],f-i)},tl=x=>mix(x,ez(x),.25)*tm[N];const when=i=>{let x=0;while(x<1&&tl(x)<tm[i])x+=.002;return INTRO+x*RIDE};
    /* Texte im Vorbeifliegen: Stürze zuerst, der Rest nur, wenn Platz ist */
    const says=[];const say=(m,i,d)=>{for(const w of[0,.5,1,1.5,2]){const a=when(i)-.15+w,b=a+d;if(!says.some(s=>a<s.b+.15&&b>s.a-.15)){says.push({a,b,...m});return}}};
    falls.forEach(m=>say(m,m.i,2.8));const fast=()=>mx>0&&say({title:'Schnellste Stelle: '+de(mx)+' km/h',col:'#1b77a1'},top,1.9),many=M.length-falls.length>5;if(many)fast();M.filter(m=>!m.fall).forEach(m=>say(m,m.i,1.8));if(!many)fast();let said=null;
    if(o.judged){const n=M.length-falls.length;q('.nt').textContent=!M.length?'Kein Sturz und kein Fehler erkannt.':[falls.length&&(falls.length===1?'1 Sturz':falls.length+' Stürze'),n&&(n===1?'1 Stelle zum Üben':n+' Stellen zum Üben')].filter(Boolean).join(' · ')}
    let last=-9,shown=-1;const src=map.getSource('r'),els=Object.fromEntries(['ti','ch','hu','en'].map(k=>[k,q('.'+k)])),op=(e,x,y=0)=>{x=cl(x,0,1);els[e].style.opacity=x;els[e].style.transform='translateY('+(1-x)*y+'px)'},sp=q('.sp span'),hm=q('.hm'),km=q('.km'),ln=q('line');
    F.frame=(t,force)=>{
      const rs=cl((t-INTRO)/RIDE,0,1),sec=tl(rs);let lo=0,hi=N;while(hi-lo>1){const m=(lo+hi)>>1;tm[m]<=sec?lo=m:hi=m}const f=rs>=1?N:lo+cl((sec-tm[lo])/((tm[hi]-tm[lo])||1),0,1),fa=Math.min(N,f+36/ST),out=t>INTRO+RIDE/2,h=H();
      const k=cl(1-ez((t-1.6)/(INTRO-1.6))+ez((t-INTRO-RIDE+.1)/3.4),0,1),kp=out?ez((t-INTRO-RIDE-.5)/3.3):1-ez((t-1.2)/2.7),b0=at(br,f)+7*Math.sin(rs*9),ov=out?ob+158+(t-INTRO-RIDE)*4+360*Math.round((br[N]-ob)/360):ob-156-t*4+360*Math.round((br[0]-ob)/360);
      map.jumpTo({center:[mix(at(cx,fa),C.x,kp),mix(at(cy,fa),C.y,kp)],elevation:mix(at(cE,fa)*EX,C.e,kp),zoom:mix(RZ,C.z+(out?0:.15),k),pitch:mix(at(pt,f),out?58:62,k),bearing:mix(b0,ov,k),padding:{top:h*mix(0,out?20:130,k),bottom:h*(out?mix(60,230,k):mix(60,40,k)),left:0,right:0}});
      const pos=[at(X,f),at(Y,f)];mk.setLngLat(pos);
      if(force||Math.abs(f-last)>1||(f===N&&last!==N)){last=f;const g=[];for(const[a,z,c]of segs){if(a>=f)break;const s=T.slice(a,Math.min(z,Math.floor(f))+1);if(z>f)s.push(pos);if(s.length>1)g.push({type:'Feature',properties:{c},geometry:{type:'LineString',coordinates:s}})}src.setData({type:'FeatureCollection',features:g})}
      op('ti',Math.min(t/.7,(3.4-t)/.7),-14);op('hu',Math.min((t-INTRO+.5)/.6,(INTRO+RIDE+.3-t)/.6),18);op('en',(t-INTRO-RIDE-1.4)/.8,22);const S=says.find(s=>t>=s.a&&t<=s.b);if(S&&S!==said){said=S;q('.ch b').textContent=S.title;q('.ch small').textContent=S.sub||'';q('.ch i').style.background=S.col}op('ch',S?Math.min((t-S.a)/.25,(S.b-t)/.3):0,-10);
      const seen=M.reduce((n,m)=>n+(m.i<=f),0);if(seen!==shown){shown=seen;map.setFilter('mk',['<=',['get','i'],f])}fm.forEach(([i,e])=>e.style.opacity=i<=f?1:0);fe.firstChild.style.opacity=cl((t-INTRO-RIDE-1.8)/.6,0,1);
      sp.textContent=t<INTRO?0:Math.round(Math.min(mx,at(v,f)));hm.textContent=de(vert*(fall>5?cl((E[0]-at(E,f))/fall,0,1):f/N))+' Hm bergab';km.textContent=de(dist*f/N/1000,2)+' km';ln.setAttribute('x1',f/N*300);ln.setAttribute('x2',f/N*300)};
    F.idle=async(max=4000)=>{const t0=performance.now();await wait(20);while(!dead&&!(map.loaded()&&map.areTilesLoaded())&&performance.now()-t0<max){map.triggerRepaint();await wait(16)}};
    /* Karte vorladen, höchstens 14 Sekunden */
    const n=o.rec?0:Math.round(DUR/1.4),t0=performance.now();for(let i=0;i<=n&&performance.now()-t0<14000;i++){F.frame(n?i/n*DUR:0,true);await F.idle(2500);if(dead)return;q('.lb').style.width=i/(n||1)*100+'%'}
    F.frame(0,true);await F.idle(1500);if(dead)return;q('.lo').remove();F.prep=Math.round(performance.now()-t0);if(o.rec)return true;
    const pp=q('.pp'),rs=q('.rs');pp.hidden=rs.hidden=false;let lt=performance.now(),slow=0,cnt=0;
    const go=x=>{if(dead)return;const real=x-lt,d=Math.min(.06,real/1000);lt=x;if(play){if(real<500){slow+=real;if(++cnt===40){if(slow/cnt>42&&map.getPixelRatio()>1)map.setPixelRatio(Math.max(1,map.getPixelRatio()*.7));slow=cnt=0}}
      t=Math.min(DUR,t+d);F.t=t;F.frame(t);if(t>=DUR){play=false;pp.textContent='Nochmal';rs.hidden=true}}raf=requestAnimationFrame(go)};raf=requestAnimationFrame(go);
    pp.onclick=()=>{if(t>=DUR){t=0;rs.hidden=false}play=!play;pp.textContent=play?'Pause':'Weiter'};rs.onclick=()=>{t=0;play=true;pp.textContent='Pause'};return true
  })().catch(e=>{console.error(e);fail('Der Film konnte nicht geladen werden. Versuch es später nochmal.')});
  return F}
