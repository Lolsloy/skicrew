/* SkiCrew: Sturz- und Kurven-Erkennung aus den Bewegungssensoren des Handys.
   Reine Rechenlogik ohne Oberfläche, damit sie sich mit simulierten Fahrten testen lässt (tests/motion.test.js).
   a = Beschleunigung inkl. Schwerkraft in m/s² [x,y,z], w = Drehrate in °/s [x,y,z], t = ms */
(function(root){
const len=v=>Math.hypot(v[0],v[1],v[2]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
class SkiMotion{
  constructor(o={}){this.onFall=o.onFall||(()=>{});this.onTurn=o.onTurn||(()=>{});this.onStill=o.onStill||(()=>{});this.stillMs=o.stillMs||8*60e3;this.watch=null;this.mAvg=1;this.g=null;this.kmh=0;this.speeds=[];this.lastT=0;this.imp=null;this.turns=[];this.falls=[];this.yaw=0;this.cur=null;this.vib=0;this.hp=0;this.coolUntil=0;this.gyro=false;this.ll=null}
  gps(kmh,t,ll){this.kmh=kmh;this.ll=ll||this.ll;this.speeds.push([t,kmh]);while(this.speeds.length&&t-this.speeds[0][0]>20000)this.speeds.shift()}
  maxSpeed(t,ms){let m=0;for(const[a,k]of this.speeds)if(a>=t-ms&&a<=t)m=Math.max(m,k);return m}
  sample(a,w,t){
    if(!a||a[0]==null)return;
    let dt=(t-this.lastT)/1000;if(!(dt>0))return;const gap=dt>5;if(dt>1){this.g=null;this.cur=null;dt=.02}this.lastT=t;
    if(!this.g)this.g=a.slice();
    const m=len(a)/9.81,k=Math.min(1,dt/.6);
    // Schwerkraft träge nachführen; harte Stöße dabei kaum mitnehmen
    const kk=m>1.8||m<.4?k*.15:k;for(let i=0;i<3;i++)this.g[i]+=(a[i]-this.g[i])*kk;
    this.hp+=(Math.abs(m-1)-this.hp)*Math.min(1,dt/.5);
    this._fall(m,t);this._watch(m,w,t,dt,gap);
    if(w&&w[0]!=null){this.gyro=true;this._turn(w,t,dt)}
  }
  /* Sturz: Fahrt -> harter Schlag -> gleich danach liegt das Handy deutlich anders -> kaum noch Tempo.
     Jeder Sturz wird nur vermerkt (onFall), ein Alarm entsteht daraus erst über _watch. */
  _fall(m,t){
    if(!this.imp){(this.pre=this.pre||[]).push([t,this.g.slice()]);while(t-this.pre[0][0]>1500)this.pre.shift()}
    if(t>this.coolUntil&&m>=3&&this.maxSpeed(t,8000)>=10){
      if(!this.imp){const c=this.cur,l=this.turns[this.turns.length-1];
        this.imp={t,m,g:(this.pre?.[0]?.[1]||this.g).slice(),v:this.maxSpeed(t,8000),ll:this.ll,
          turn:c&&c.ang>12?{s:c.s>0?'L':'R',d:(t-c.t0)/1000,ang:c.ang,peak:c.peak,sh:c.sh/c.n,v0:c.v0,v1:c.vmin}:l&&t-l.t-l.d*1000<1500?l:null}}
      else if(m>this.imp.m)this.imp.m=m;
    }
    const I=this.imp;if(!I)return;const age=t-I.t;if(age<800)return;
    const c=dot(I.g,this.g)/(len(I.g)*len(this.g)||1),tilt=Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;
    if(age<4500){I.n=(I.n||0)+1;if(tilt>45)I.k=(I.k||0)+1}
    if(age<2500)return;
    const tumble=(I.k||0)/(I.n||1)>.3;
    if(this.kmh<5&&(tumble||I.m>=6)){const T=I.turn,f={t:I.t,g:Math.round(I.m*10)/10,kmh:Math.round(I.v),ll:I.ll,s:T?T.s:null,why:T?(T.peak>170?'ruck':SkiMotion.fault(T,.25)):null,eng:T?SkiMotion.tight(T,I.v):false};
      this.falls.push(f);this.imp=null;this.coolUntil=t+15000;this.watch={f,t0:t,since:t,g:this.g.slice()};this.onFall(f);return}
    if(age>12000||(this.kmh>8&&age>4500&&!tumble))this.imp=null;
  }
  /* Nach einem Sturz: erst wenn sich stillMs lang gar nichts rührt, meldet onStill. Weiterfahren beendet das Warten. */
  _watch(m,w,t,dt,gap){this.mAvg+=(m-this.mAvg)*Math.min(1,dt/2);const W=this.watch;if(!W)return;
    if(this.kmh>6&&t-W.t0>5000){this.watch=null;return}
    const c=dot(W.g,this.g)/(len(W.g)*len(this.g)||1);
    if(gap||Math.abs(m-this.mAvg)>.05||(w&&w[0]!=null&&len(w)>12)||c<.985){W.since=t;W.g=this.g.slice()}
    if(t-W.since>=this.stillMs){this.watch=null;this.onStill(W.f)}
  }
  /* Kurve: Drehung um die Senkrechte, egal wie das Handy in der Tasche steckt */
  _turn(w,t,dt){
    const G=len(this.g)||1,r=dot(w,this.g)/G;this.yaw+=(r-this.yaw)*Math.min(1,dt/.22);const y=this.yaw,C=this.cur;
    if(C&&(Math.sign(y)!==C.s||Math.abs(y)<7)){this._end(t)}
    if(!this.cur&&Math.abs(y)>12&&this.kmh>6)this.cur={s:Math.sign(y),t0:t,ang:0,peak:0,v0:this.kmh,ll:this.ll,sh:0,n:0,vmin:this.kmh};
    if(this.cur){const c=this.cur;c.ang+=Math.abs(y)*dt;c.peak=Math.max(c.peak,Math.abs(y));c.sh+=this.hp;c.n++;c.vmin=Math.min(c.vmin,this.kmh);if(t-c.t0>12000)this._end(t)}
  }
  _end(t){const c=this.cur;this.cur=null;const d=(t-c.t0)/1000;if(c.ang<25||d<.45)return;
    const T={t:c.t0,s:c.s>0?'L':'R',ang:Math.round(c.ang),d:Math.round(d*10)/10,peak:Math.round(c.peak),sh:Math.round(c.sh/c.n*100)/100,v0:Math.round(c.v0),v1:Math.round(c.vmin),ll:c.ll};this.turns.push(T);this.onTurn(T)}
  take(t0,t1){const f=x=>x.t>=t0-2000&&x.t<=t1+2000;const r={turns:this.turns.filter(f),falls:this.falls.filter(x=>x.t<=t1+2000)};this.turns=this.turns.filter(x=>x.t>t1);this.falls=this.falls.filter(x=>x.t>t1+2000);return r}
  /* Enge Kurve: kleiner Radius (Tempo durch Drehrate) oder sehr weit herum */
  static tight(T,kmh){const w=T.ang/(T.d||1)*Math.PI/180;return T.ang>=100||(T.ang>=30&&kmh/3.6/(w||.01)<9)}
  /* Wo der Sturz war. pts = Strecke [lat,lng,Höhe,...]. Gefälle aus den rund 60 m davor und danach, nur wenn die Strecke dafür reicht.
     k: eng | steil | kurve | gerade, steil: ja/nein, pct: Gefälle in % */
  static place(f,pts){let pct=null;
    if(f.ll&&pts&&pts.length>2){const kx=Math.cos(f.ll[0]*Math.PI/180)*111320,D=(a,b)=>Math.hypot((a[0]-b[0])*110540,(a[1]-b[1])*kx);let i=0,m=1e9;pts.forEach((p,j)=>{const d=D(p,f.ll);if(d<m){m=d;i=j}});
      if(m<60){let a=i,b=i,da=0,db=0;while(a>0&&da<60){da+=D(pts[a],pts[a-1]);a--}while(b<pts.length-1&&db<60){db+=D(pts[b],pts[b+1]);b++}if(da+db>=40&&da+db<400)pct=Math.max(0,Math.round((pts[a][2]-pts[b][2])/(da+db)*100))}}
    const steil=pct!=null&&pct>=38;return{k:f.eng?'eng':steil?'steil':f.s?'kurve':'gerade',steil,pct}}
  /* Was an einer Kurve nicht gepasst hat. mSh = übliche Unruhe dieser Fahrt */
  static fault(t,mSh){const mean=t.ang/t.d;if(t.peak>130&&t.peak/mean>1.9)return'ruck';if(t.v0>=14&&t.v1<t.v0*.55)return'brems';if(t.sh>.45&&t.sh>mSh*1.7)return'unruhig';return null}
  /* Bewertung einer ganzen Abfahrt */
  static judge(turns,falls=[]){
    const med=a=>{const b=a.slice().sort((x,y)=>x-y);return b.length?b[b.length>>1]:0};
    const mSh=med(turns.map(t=>t.sh));
    const out=turns.map(t=>({...t,f:SkiMotion.fault(t,mSh)}));
    const n=out.length,cnt=k=>out.filter(t=>t.f===k).length,tips=[];
    const c={ruck:cnt('ruck'),brems:cnt('brems'),unruhig:cnt('unruhig')};
    if(n<4)return{turns:out,falls,score:null,tips:n?['Zu wenige Kurven für eine Bewertung.']:[],c,abz:{}};
    const L=out.filter(t=>t.s==='L'),R=out.filter(t=>t.s==='R'),avg=(a,k)=>a.reduce((s,x)=>s+x[k],0)/(a.length||1);
    let asym=0;if(L.length>2&&R.length>2){const a=avg(L,'d'),b=avg(R,'d');asym=Math.abs(a-b)/Math.max(a,b)}
    if(c.ruck/n>.2)tips.push(['ruck','Du drehst oft ruckartig. Leite die Kurve ruhiger ein und lass die Kante arbeiten.']);
    if(c.brems/n>.25)tips.push(['brems','Du bremst in vielen Kurven stark ab. Fahr die Kurve runder zu Ende.']);
    if(c.unruhig/n>.2)tips.push(['unruhig','Einige Kurven waren unruhig. Geh tiefer in die Knie und halte den Druck gleichmäßig.']);
    if(asym>.28)tips.push(['seite',(avg(L,'d')<avg(R,'d')?'Links':'Rechts')+'kurven sind viel kürzer als die andere Seite. Üb diese Seite extra.']);
    const abz={ruck:Math.round(60*c.ruck/n),brems:Math.round(35*c.brems/n),unruhig:Math.round(40*c.unruhig/n),seite:asym>.28?12:0,sturz:Math.min(20,falls.length*10)};
    const score=Math.max(20,100-Object.values(abz).reduce((a,b)=>a+b,0));
    if(!tips.length)tips.push(['gut','Saubere, gleichmäßige Kurven. Weiter so!']);
    return{turns:out,falls,score,tips,c,abz}}
  /* Punkte-Abrechnung: saubere Kurven und Serien bringen Punkte, Fehler und Stürze kosten welche. Tempo bringt absichtlich nichts.
     Ein Lauf hat nie weniger als 0 Punkte. J.bill = Zeilen [Art, Anzahl, Punkte] */
  static points(J){J.bill=[];if(J.score==null)return 0;let run=0,ok=0,ser=0;for(const t of J.turns){if(t.f){run=0;continue}ok++;if(++run>=5)ser++}
    J.perfect=J.score>=95&&J.turns.length>=8&&!J.falls.length&&!J.turns.some(t=>t.f);
    const M=SkiMotion.MINUS,add=(k,n,p)=>{if(n)J.bill.push([k,n,p])};add('ok',ok,ok*5);add('serie',ser,ser*2);add('perfekt',J.perfect?1:0,100);
    for(const k of['ruck','brems','unruhig'])add(k,J.c[k],-J.c[k]*M[k]);add('sturz',J.falls.length,-J.falls.length*M.sturz);
    const p=J.bill.reduce((a,b)=>a+b[2],0);return Math.max(0,Math.min(p,1500))}
}
SkiMotion.MINUS={ruck:3,brems:2,unruhig:2,sturz:10};
root.SkiMotion=SkiMotion;if(typeof module!=='undefined')module.exports=SkiMotion;
})(typeof window!=='undefined'?window:globalThis);
