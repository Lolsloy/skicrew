// node tests/motion.test.js – simulierte Fahrten mit 50 Hz, Handy schräg in der Tasche
const M=require('../motion.js');let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647*2-1;
const rot=(v,ax,a)=>{const l=Math.hypot(...ax),k=ax.map(x=>x/l),c=Math.cos(a),s=Math.sin(a),d=k[0]*v[0]+k[1]*v[1]+k[2]*v[2];const x=[k[1]*v[2]-k[2]*v[1],k[2]*v[0]-k[0]*v[2],k[0]*v[1]-k[1]*v[0]];return v.map((q,i)=>q*c+x[i]*s+k[i]*d*(1-c))};
function sim(parts){const falls=[],still=[],m=new M({onFall:f=>falls.push(f),onStill:f=>still.push(f)});let t=1e6,up=rot([0,0,1],[1,.4,0],1.1),lastG=0;
  for(const p of parts){const t0=t;while(t-t0<p.s*1000){const x=(t-t0)/1000,q=p.f(x)||{};const n=q.n||0,u=q.up||up,mag=9.81*(q.g||1);
      const a=u.map(v=>v*mag+rnd()*9.81*n),y=q.yaw||0,w=u.map(v=>v*y+rnd()*4);if(t-lastG>=1000){lastG=t;m.gps(q.kmh||0,t,[47,13])}m.sample(a,w,t);t+=20}
    if(p.up)up=p.up}
  return{m,falls,still}}
const lying=rot([0,0,1],[0,1,.2],-1.2);
const ride=(s,o={})=>({s,f:x=>({n:o.n??.18,kmh:o.kmh??28,yaw:(o.amp??45)*Math.sin(x*2*Math.PI/(o.T??4))})});
let ok=0,bad=0;const T=(n,c,i='')=>{c?ok++:bad++;console.log((c?'PASS ':'FAIL ')+n,i)};
let r=sim([ride(30)]);T('normale Fahrt: kein Sturz',r.falls.length===0);T('Kurven gezählt (~15)',r.m.turns.length>=13&&r.m.turns.length<=16,r.m.turns.length);
T('links/rechts wechseln',r.m.turns.every((t,i,a)=>!i||t.s!==a[i-1].s));let j=M.judge(r.m.turns);T('ruhige Fahrt: gute Note',j.score>=90,j.score);
const crash=g=>({s:.15,f:()=>({g,kmh:28,n:.3}),up:lying});
r=sim([ride(20),crash(5),{s:1.5,f:()=>({up:lying,n:.8,kmh:8})},{s:15,f:()=>({up:lying,n:.02,kmh:0})}]);T('Sturz: Markierung, nach 15 s noch kein Alarm',r.falls.length===1&&!r.still.length,JSON.stringify(r.falls));
r=sim([ride(20),crash(5),{s:3,f:()=>({up:lying,n:.8,kmh:3})},{s:30,f:()=>({n:.35,kmh:2})}]);T('Sturz, steht gleich auf: Markierung, kein Alarm',r.falls.length===1&&!r.still.length);
r=sim([ride(20),{s:.12,f:()=>({g:4.5,kmh:35})},ride(20)]);T('Sprung mit harter Landung, fährt weiter: kein Alarm',r.falls.length===0);
r=sim([ride(20),{s:.12,f:()=>({g:4.5,kmh:35})},{s:3,f:()=>({n:.3,kmh:10})},{s:20,f:()=>({n:.03,kmh:0})}]);T('Landung, dann stehen bleiben (Lage gleich): kein Alarm',r.falls.length===0);
r=sim([ride(20),{s:4,f:()=>({n:.2,kmh:9})},{s:60,f:()=>({n:.02,kmh:0})}]);T('Pause am Pistenrand: kein Alarm',r.falls.length===0);
r=sim([{s:10,f:()=>({n:.05,kmh:0})},{s:.1,f:()=>({g:7})},{s:20,f:()=>({up:lying,n:.01,kmh:0})}]);T('Handy fällt im Stehen runter: kein Alarm',r.falls.length===0);
r=sim([{s:120,f:x=>({n:.06,kmh:18,g:1+(x%20<.1?1.2:0)})}]);T('Liftfahrt mit Rumpeln: kein Alarm, keine Kurven',r.falls.length===0&&r.m.turns.length===0,r.m.turns.length);
r=sim([{s:40,f:x=>({n:.18,kmh:30,yaw:(Math.floor(x/2)%2?1:-1)*(x%2<.35?230:16)})}]);j=M.judge(r.m.turns);T('ruckartige Kurven erkannt',j.c.ruck/j.turns.length>.6&&j.tips[0][0]==='ruck',JSON.stringify(j.c)+' '+j.score);
r=sim([{s:60,f:x=>({n:.18,kmh:x%3<1?30:x%3<2?20:11,yaw:(Math.floor(x/3)%2?1:-1)*38})}]);j=M.judge(r.m.turns);T('starkes Bremsen erkannt',j.c.brems/j.turns.length>.5,JSON.stringify(j.c));
{const a=sim([ride(60)]),A=M.judge(a.m.turns);const p=M.points(A);T('perfekter Lauf: Bonus',A.perfect&&p>200,p);const B=M.judge(r.m.turns);T('gebremster Lauf: kaum Punkte',M.points(B)<40,M.points(B));T('ohne Kurven: 0 Punkte',M.points(M.judge([]))===0)}
const lie=(s,n=.004)=>({s,f:()=>({up:lying,n,kmh:0})});
r=sim([ride(20),crash(5),lie(9*60)]);T('Sturz, 8 min völlig still: Alarm',r.falls.length===1&&r.still.length===1);
r=sim([ride(20),crash(5),lie(7*60),{s:1,f:()=>({up:lying,n:.2,kmh:0})},lie(7*60)]);T('Sturz, nach 7 min eine kleine Bewegung: kein Alarm',r.falls.length===1&&!r.still.length);
r=sim([ride(20),crash(5),lie(20),ride(30),{s:10*60,f:()=>({n:.004,kmh:0})}]);T('Sturz, fährt weiter, macht 10 min Pause: kein Alarm',r.falls.length===1&&!r.still.length);
r=sim([ride(20),{s:10*60,f:()=>({n:.004,kmh:0})}]);T('10 min still ohne Sturz: kein Alarm',!r.falls.length&&!r.still.length);
r=sim([ride(21),crash(5),lie(10)]);T('Sturz weiß, in welcher Kurve',['L','R'].includes(r.falls[0]?.s),JSON.stringify(r.falls[0]));
r=sim([ride(20),{s:.6,f:()=>({n:.2,kmh:30,yaw:260})},crash(5),lie(10)]);T('Sturz nach ruckartiger Drehung: Ursache erkannt',r.falls[0]?.why==='ruck',JSON.stringify(r.falls[0]));
console.log(ok+' ok, '+bad+' fehlgeschlagen');process.exit(bad?1:0);
