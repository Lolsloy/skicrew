/* SkiCrew: Sturz- und Kurven-Erkennung aus den Bewegungssensoren des Handys.
   Reine Rechenlogik ohne Oberfläche, damit sie sich mit simulierten Fahrten testen lässt (tests/motion.test.js).
   a = Beschleunigung inkl. Schwerkraft in m/s² [x,y,z], w = Drehrate in °/s [x,y,z], t = ms */
(function(root){
const len=v=>Math.hypot(v[0],v[1],v[2]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
class SkiMotion{
  constructor(o={}){this.onFall=o.onFall||(()=>{});this.onTurn=o.onTurn||(()=>{});this.g=null;this.kmh=0;this.speeds=[];this.lastT=0;this.imp=null;this.win=[];this.turns=[];this.falls=[];this.yaw=0;this.cur=null;this.vib=0;this.hp=0;this.coolUntil=0;this.gyro=false;this.ll=null}
  gps(kmh,t,ll){this.kmh=kmh;this.ll=ll||this.ll;this.speeds.push([t,kmh]);while(this.speeds.length&&t-this.speeds[0][0]>20000)this.speeds.shift()}
  maxSpeed(t,ms){let m=0;for(const[a,k]of this.speeds)if(a>=t-ms&&a<=t)m=Math.max(m,k);return m}
  sample(a,w,t){
    if(!a||a[0]==null)return;
    let dt=(t-this.lastT)/1000;if(!(dt>0))return;if(dt>1){this.g=null;this.cur=null;dt=.02}this.lastT=t;
    if(!this.g)this.g=a.slice();
    const m=len(a)/9.81,k=Math.min(1,dt/.6);
    // Schwerkraft träge nachführen; harte Stöße dabei kaum mitnehmen
    const kk=m>1.8||m<.4?k*.15:k;for(let i=0;i<3;i++)this.g[i]+=(a[i]-this.g[i])*kk;
    this.hp+=(Math.abs(m-1)-this.hp)*Math.min(1,dt/.5);
    this._fall(m,t);
    if(w&&w[0]!=null){this.gyro=true;this._turn(w,t,dt)}
  }
  /* Sturz: Fahrt -> harter Schlag -> Lage des Handys deutlich anders -> längere Zeit völlig still */
  _fall(m,t){
    this.win.push([t,m]);while(t-this.win[0][0]>8000)this.win.shift();
    if(!this.imp){(this.pre=this.pre||[]).push([t,this.g.slice()]);while(t-this.pre[0][0]>1500)this.pre.shift()}
    if(t>this.coolUntil&&m>=3&&this.maxSpeed(t,8000)>=10){
      if(!this.imp||m>this.imp.m)this.imp={t:this.imp?this.imp.t:t,m,g:this.imp?this.imp.g:(this.pre?.[0]?.[1]||this.g).slice(),v:this.maxSpeed(t,8000),ll:this.ll};
    }
    const I=this.imp;if(!I)return;const age=t-I.t;
    if(age<2500)return;
    const c=dot(I.g,this.g)/(len(I.g)*len(this.g)||1),tilt=Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;
    if(this.kmh>8&&age>3000){this.imp=null;return}                       // fährt normal weiter
    const w=this.win.filter(x=>x[0]>Math.max(I.t+1500,t-6000));let mean=0,sd=0;for(const x of w)mean+=x[1];mean/=w.length;for(const x of w)sd+=(x[1]-mean)**2;sd=Math.sqrt(sd/w.length);
    const span=t-w[0][0];
    if(!I.tumble&&tilt>45)I.tumble=true;
    if(span>=5900&&sd<.10&&this.kmh<3&&(tilt>45||(I.tumble&&I.m>4)||I.m>=6)){const f={t:I.t,g:Math.round(I.m*10)/10,kmh:Math.round(I.v),ll:I.ll,still:true};this.falls.push(f);this.imp=null;this.coolUntil=t+60000;this.onFall(f);return}
    if(age>25000){if(I.tumble&&I.m>=4&&this.kmh<5){this.falls.push({t:I.t,g:Math.round(I.m*10)/10,kmh:Math.round(I.v),ll:I.ll,still:false})}this.imp=null}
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
  take(t0,t1){const f=x=>x.t>=t0-2000&&x.t<=t1+2000;const r={turns:this.turns.filter(f),falls:this.falls.filter(f)};this.turns=this.turns.filter(x=>x.t>t1);this.falls=this.falls.filter(x=>x.t>t1);return r}
  /* Bewertung einer ganzen Abfahrt */
  static judge(turns,falls=[]){
    const med=a=>{const b=a.slice().sort((x,y)=>x-y);return b.length?b[b.length>>1]:0};
    const mSh=med(turns.map(t=>t.sh));
    const out=turns.map(t=>{const mean=t.ang/t.d;let f=null;
      if(t.peak>130&&t.peak/mean>1.9)f='ruck';
      else if(t.v0>=14&&t.v1<t.v0*.55)f='brems';
      else if(t.sh>.45&&t.sh>mSh*1.7)f='unruhig';
      return{...t,f}});
    const n=out.length,cnt=k=>out.filter(t=>t.f===k).length,tips=[];
    const c={ruck:cnt('ruck'),brems:cnt('brems'),unruhig:cnt('unruhig')};
    if(n<4)return{turns:out,falls,score:null,tips:n?['Zu wenige Kurven für eine Bewertung.']:[],c};
    const L=out.filter(t=>t.s==='L'),R=out.filter(t=>t.s==='R'),avg=(a,k)=>a.reduce((s,x)=>s+x[k],0)/(a.length||1);
    let asym=0;if(L.length>2&&R.length>2){const a=avg(L,'d'),b=avg(R,'d');asym=Math.abs(a-b)/Math.max(a,b)}
    if(c.ruck/n>.2)tips.push(['ruck','Du drehst oft ruckartig. Leite die Kurve ruhiger ein und lass die Kante arbeiten.']);
    if(c.brems/n>.25)tips.push(['brems','Du bremst in vielen Kurven stark ab. Fahr die Kurve runder zu Ende.']);
    if(c.unruhig/n>.2)tips.push(['unruhig','Einige Kurven waren unruhig. Geh tiefer in die Knie und halte den Druck gleichmäßig.']);
    if(asym>.28)tips.push(['seite',(avg(L,'d')<avg(R,'d')?'Links':'Rechts')+'kurven sind viel kürzer als die andere Seite. Üb diese Seite extra.']);
    const score=Math.max(20,Math.round(100-60*(c.ruck/n)-35*(c.brems/n)-40*(c.unruhig/n)-(asym>.28?12:0)-Math.min(20,falls.length*10)));
    if(!tips.length)tips.push(['gut','Saubere, gleichmäßige Kurven. Weiter so!']);
    return{turns:out,falls,score,tips,c}}
  /* Punkte: jede saubere Kurve zählt, Serien und perfekte Läufe extra. Tempo bringt absichtlich nichts. */
  static points(J){if(J.score==null)return 0;let p=0,run=0;for(const t of J.turns){if(t.f){run=0;continue}run++;p+=run>=5?7:5}
    J.perfect=J.score>=95&&J.turns.length>=8&&!J.falls.length&&!J.turns.some(t=>t.f);if(J.perfect)p+=100;return Math.min(p,1500)}
}
root.SkiMotion=SkiMotion;if(typeof module!=='undefined')module.exports=SkiMotion;
})(typeof window!=='undefined'?window:globalThis);
