# SkiCrew: baut Snowboarder und Skifahrer samt Skelett und Lern-Bewegungen.
# blender -b --factory-startup -P blender/build.py -- <board|ski> <out.glb> [previewdir]
import bpy, sys, math, json, os
import numpy as np
from mathutils import Vector as V, Matrix as M
A=sys.argv[sys.argv.index('--')+1:]
KIND=A[0]; OUT=os.path.abspath(A[1]); PREV=os.path.abspath(A[2]) if len(A)>2 else None
SB=KIND=='board'; pi=math.pi; rad=math.radians
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.fps=30

# ---------- Materialien ----------
def srgb(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
COL=dict(main='#c283d6' if SB else '#1fa6bd', dark='#2c3266', cloth='#303038', black='#1d1d22', strap='#141418',
  metal='#c9ced8', white='#eef1f6', lens='#f0b35a', sole='#f4f4f4', shell='#22232b', accent='#d9a6ef' if SB else '#6fd9e6', gear='#ffffff', base='#20264d')
MATS=list(COL); mats=[]
def graphic(w,h):
    # eigenes Blitz-Muster mit Halbton-Punkten
    y,x=np.mgrid[0:h,0:w].astype(float); u=x/w; v=y/h*(h/w)
    zig=.42*((u*2.3+.15)%1)+.10*((u*5.1)%1)
    k=(v*.62+u*.95+zig)%1.75
    base=np.array(srgb(COL['dark'])[:3]); c1=np.array(srgb(COL['main'])[:3])
    img=np.ones((h,w,3))*base
    band=(k>.35)&(k<.98); img[band]=c1
    cell=w/26; dx=(x%cell)/cell-.5; dy=(y%cell)/cell-.5; r=np.sqrt(dx*dx+dy*dy)
    fade=np.clip((k-.98)/.35,0,1); dots=(k>=.98)&(k<1.33)&(r<.62*(1-fade)); img[dots]=c1
    fade2=np.clip((.35-k)/.2,0,1); d2=(k<=.35)&(k>.15)&(r<.55*(1-fade2)); img[d2]=c1*.6+base*.4
    s=np.where(img<=.0031308,img*12.92,1.055*np.power(np.maximum(img,1e-6),1/2.4)-.055)
    im=bpy.data.images.new('graphic',w,h); im.pixels.foreach_set(np.dstack([s,np.ones((h,w))]).astype(np.float32).ravel()); im.pack(); return im
for n in MATS:
    m=bpy.data.materials.new(n); m.use_nodes=True; b=next(q for q in m.node_tree.nodes if q.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=srgb(COL[n]); b.inputs['Roughness'].default_value=.15 if n=='lens' else .4 if n in('shell','metal','gear') else .85
    m.use_backface_culling=False
    if n=='gear':
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=graphic(256,1024 if SB else 2048); m.node_tree.links.new(t.outputs['Color'],b.inputs['Base Color'])
    mats.append(m)
MI={n:i for i,n in enumerate(MATS)}

# ---------- Netz-Sammler ----------
vs=[];fs=[];fm=[];ws=[];cs=[];uvs=[]
def addv(p,w,c=1.,uv=(0,0)): vs.append(tuple(p)); ws.append(w); cs.append(c); uvs.append(uv); return len(vs)-1
def addf(ix,m): fs.append(tuple(ix)); fm.append(MI[m])
def tw(x): return .72*math.asin(math.sin(x))/(pi/2)+.28*math.sin(x)   # kantige Stofffalte
BAG=.013 if SB else .007
def smooth(a,b,x): t=min(1,max(0,(x-a)/(b-a))); return t*t*(3-2*t)
def curve(keys):
    ks=[k[0] for k in keys]; vals=np.array([k[1:] for k in keys],float)
    def f(t):
        i=max(0,min(len(ks)-2,int(np.searchsorted(ks,t)-1))); h=ks[i+1]-ks[i]; s=min(1,max(0,(t-ks[i])/h))
        d=lambda j:(vals[min(j+1,len(ks)-1)]-vals[max(j-1,0)])/(ks[min(j+1,len(ks)-1)]-ks[max(j-1,0)])*h
        return vals[i]*(2*s**3-3*s**2+1)+d(i)*(s**3-2*s**2+s)+vals[i+1]*(-2*s**3+3*s**2)+d(i+1)*(s**3-s**2)
    return f
class Tube:
    """Rohr mit Querschnitt je Parameter t; Taschen, Gurte usw. liegen exakt auf der Oberfläche."""
    def __init__(s,keys,axis,weight,fold=None,front=V((0,-1,0)),pw=2.3):
        s.c=curve(keys);s.axis=axis;s.w=weight;s.fold=fold or(lambda u,t:0.);s.pw=pw
        d=axis.normalized();s.f=(front-d*front.dot(d)).normalized();s.r=s.f.cross(d).normalized()
        if s.r.x<0 and abs(d.x)<.6:s.r=-s.r
    def raw(s,u,t,o=0):
        cx,cy,cz,a,b=s.c(t);n=2/s.pw;su,cu=math.sin(u),math.cos(u)
        k=lambda q:math.copysign(abs(q)**n,q); fo=s.fold(u,t)
        return V((cx,cy,cz))+s.r*(k(su)*(a+fo+o))+s.f*(k(cu)*(b+fo+o))
    def shade(s,u,t): return min(1.,max(.5,1+s.fold(u,t)*30)) if s.fold else 1
    def mesh(s,t0,t1,nt,nu,mat,cap0=False,cap1=False,o=0):
        R=[]
        for j in range(nt+1):
            t=t0+(t1-t0)*j/nt;R.append([addv(p:=s.raw(2*pi*i/nu,t,o),s.w(p,t),s.shade(2*pi*i/nu,t)) for i in range(nu)])
        for j in range(nt):
            m=mat if isinstance(mat,str) else mat(t0+(t1-t0)*(j+.5)/nt)
            for i in range(nu): addf((R[j][i],R[j][(i+1)%nu],R[j+1][(i+1)%nu],R[j+1][i]),m)
        for on,r,t in((cap0,R[0],t0),(cap1,R[-1],t1)):
            if on:
                c=sum((V(vs[i]) for i in r),V())/nu;k=addv(c,s.w(c,t))
                for i in range(nu): addf((r[i],r[(i+1)%nu],k),mat if isinstance(mat,str) else mat(t))
    def patch(s,u0,u1,t0,t1,th,mat,rnd=.35,nu=10,nt=10,skew=0,bulge=0,c=1.):
        G=[]
        def g(i,n): return -1 if i<=1 else 1 if i>=n+1 else -1+2*(i-1)/n
        for j in range(nt+3):
            row=[]
            for i in range(nu+3):
                a,b=g(i,nu),g(j,nt);x=a*math.sqrt(1-rnd*b*b/2);y=b*math.sqrt(1-rnd*a*a/2)
                t=(t0+t1)/2+(t1-t0)/2*y;u=(u0+u1)/2+(u1-u0)/2*x+skew*y
                edge=i in(0,nu+2) or j in(0,nt+2)
                o=-.006 if edge else th*(.8 if abs(a)==1 or abs(b)==1 else 1)+bulge*(1-a*a)*(1-b*b)
                p=s.raw(u,t,o);row.append(addv(p,s.w(p,t),c*(.62 if edge else 1)))
            G.append(row)
        for j in range(nt+2):
            for i in range(nu+2): addf((G[j][i],G[j][i+1],G[j+1][i+1],G[j+1][i]),mat)
def sweep(pts,r,w,mat,n=10,flat=1.,closed=False,up=V((0,0,1)),cap=True):
    R=[];N=len(pts)
    for j,p in enumerate(pts):
        a=pts[(j-1)%N] if closed or j else p;b=pts[(j+1)%N] if closed or j<N-1 else p
        d=(b-a).normalized();x=d.cross(up);x=(x if x.length>1e-3 else d.cross(V((1,0,0)))).normalized();y=x.cross(d)
        rr=r(j/(N-1)) if callable(r) else r
        R.append([addv(q:=p+x*math.cos(2*pi*i/n)*rr+y*math.sin(2*pi*i/n)*rr*flat,w(q) if callable(w) else w) for i in range(n)])
    for j in range(N if closed else N-1):
        for i in range(n): addf((R[j][i],R[j][(i+1)%n],R[(j+1)%N][(i+1)%n],R[(j+1)%N][i]),mat)
    if cap and not closed:
        for r_ in(R[0],R[-1]): addf(r_,mat)
def box(c,size,w,mat,rot=M(),pw=5,n=16,taper=0):
    # abgerundeter Quader
    nv=n//2;R=[];k=lambda q:math.copysign(abs(q)**(2/pw),q)
    for j in range(nv+1):
        ph=-pi/2+pi*j/nv;row=[]
        for i in range(n):
            th=2*pi*(i+.5)/n;z=k(math.sin(ph));f=1-taper*(z+1)/2
            q=V((k(math.cos(ph))*k(math.cos(th))*size[0]*f,k(math.cos(ph))*k(math.sin(th))*size[1]*f,z*size[2]))
            q=V(c)+rot.to_3x3()@q;row.append(addv(q,w(q) if callable(w) else w))
        R.append(row)
    for j in range(nv):
        for i in range(n): addf((R[j][i],R[j][(i+1)%n],R[j+1][(i+1)%n],R[j+1][i]),mat)

# ---------- Skelett ----------
S=[('L',1),('R',-1)]
J={'root':((0,0,0),(0,0,.12),None),'hips':((0,0,.98),(0,0,1.10),'root'),'spine':((0,0,1.10),(0,0,1.28),'hips'),'chest':((0,0,1.28),(0,0,1.50),'spine'),
   'neck':((0,0,1.50),(0,0,1.59),'chest'),'head':((0,0,1.59),(0,0,1.84),'neck')}
ad=lambda s:V((s*math.cos(rad(48)),0,-math.sin(rad(48))))
SH=lambda s:V((s*.195,.005,1.445)); L1,L2=.285,.265
for n,s in S:
    a=SH(s);e=a+ad(s)*L1;w=e+ad(s)*L2
    J['upper_arm.'+n]=(a,e,'chest');J['forearm.'+n]=(e,w,'upper_arm.'+n);J['hand.'+n]=(w,w+ad(s)*.12,'forearm.'+n)
    h,k,f=V((s*.105,0,.95)),V((s*.115,-.012,.53)),V((s*.12,.025,.12))
    J['thigh.'+n]=(h,k,'hips');J['shin.'+n]=(k,f,'thigh.'+n);J['foot.'+n]=(f,f+V((0,-.14,-.06)),'shin.'+n)
    if not SB:
        J['ski.'+n]=(V((s*.12,0,0)),V((s*.12,-.2,0)),'root');J['pole.'+n]=(w+ad(s)*.06,w+ad(s)*.06+V((0,.15,0)),'hand.'+n)
if SB:
    J['board']=(V((0,0,0)),V((.2,0,0)),'root')
    for n,s in S: J['bind.'+n]=(V((s*.12,0,0)),V((s*.12,-.1,0)),'root')
T1=(J['thigh.L'][1]-J['thigh.L'][0]).length;T2=(J['shin.L'][1]-J['shin.L'][0]).length

# ---------- Gewichte ----------
def wt(p,t=0):
    z=p.z;a=smooth(1.02,1.16,z);b=smooth(1.2,1.36,z);w={'hips':1-a,'spine':a*(1-b),'chest':a*b}
    q=smooth(1.02,.84,z)*.55
    if q>0:
        l=smooth(-.09,.09,p.x);w['hips']*=1-q;w['thigh.L']=q*l;w['thigh.R']=q*(1-l)
    return w
# ---------- Jacke ----------
def tf(u,t):
    z=t;f=.0075*tw(z*40+2.4*math.sin(u*2+.5))*math.sin(u*2+z*7)
    f+=.011*math.exp(-((z-1.13)/.08)**2)*tw(z*78+3.2*math.sin(u+.7));f-=.004*math.exp(-((z-1.02)/.012)**2);return f
torso=Tube([(.835,0,.005,.835,.206,.156),(.865,0,.005,.865,.232,.180),(.93,0,.004,.93,.240,.188),(1.02,0,.002,1.02,.234,.182),(1.14,0,0,1.14,.224,.170),(1.28,0,0,1.28,.226,.166),
  (1.39,0,.004,1.39,.226,.160),(1.455,0,.008,1.455,.185,.135),(1.50,0,.010,1.50,.125,.110),(1.55,0,.006,1.55,.105,.105)],V((0,0,1)),wt,tf)
torso.mesh(.835,1.55,64,54,lambda z:'main' if z>1.10 else 'dark' if z>.872 else 'accent' if z<.868 and z>.85 else 'dark',cap0=True)
torso.patch(-.035,.035,.86,1.50,.004,'strap',.1,2,34);torso.patch(-.012,.012,.86,1.50,.009,'metal',.1,1,34)
torso.patch(-.05,.05,.848,.872,.016,'metal',.6,3,3)
for s in(1,-1):
    a,b=sorted((s*.42,s*1.18));torso.patch(a,b,.895,1.045,.013,'dark',.18,12,12,bulge=.008);torso.patch(a-.03,b+.03,1.015,1.068,.022,'dark',.3,12,5,c=.82)
    a,b=sorted((s*.36,s*.42));torso.patch(a,b,1.16,1.33,.006,'strap',.5,2,10);a,b=sorted((s*.378,s*.402));torso.patch(a,b,1.165,1.325,.009,'metal',.3,1,10)
    a,b=sorted((s*.60,s*.83));torso.patch(a,b,1.06,1.49,.014,'strap',.05,4,26,skew=-s*.10)       # Rucksackgurt vorne
    a,b=sorted((s*.60,s*.82));torso.patch(a,b,1.325,1.36,.022,'black',.4,4,3)
torso.patch(-.66,.66,1.33,1.352,.017,'strap',.1,26,3);torso.patch(-.10,.10,1.322,1.36,.026,'black',.5,5,4)
ch={'chest':1.}
box((0,.225,1.25),(.150,.085,.215),ch,'black',M.Rotation(rad(-4),4,'X'),4,24);box((0,.312,1.17),(.112,.034,.105),ch,'strap',pw=4,n=18)
box((0,.318,1.17),(.085,.036,.006),ch,'main',n=10);box((0,.295,1.36),(.085,.02,.045),ch,'main',pw=4,n=12)
# Kapuze als dicker Kragen
N=40;pts=[V((math.sin(2*pi*i/N)*.128,-math.cos(2*pi*i/N)*.112+.022,1.515+.035*(1-math.cos(2*pi*i/N))/2+.012*math.sin(6*pi*i/N))) for i in range(N)]
sweep(pts,lambda k:.036+.034*(1-math.cos(2*pi*k*(N-1)/N))/2,ch,'main',14,1.15,True)
pts=[V((math.sin(2*pi*i/N)*.105,-math.cos(2*pi*i/N)*.10+.012,1.548+.03*(1-math.cos(2*pi*i/N))/2)) for i in range(N)];sweep(pts,.026,ch,'accent',10,1.2,True)
for s in(1,-1): sweep([V((s*.055,-.122-.012*i,1.50-.024*i)) for i in range(5)],.005,ch,'strap',6);box((s*.055,-.175,1.392),(.008,.008,.014),ch,'metal',n=8)
# ---------- Ärmel und Handschuhe ----------
for n,s in S:
    d=ad(s);a=SH(s)-d*.055;L=.055+L1+L2
    def wa(p,t,n=n):
        x=smooth(0,.13,t);y=smooth(.055+L1-.06,.055+L1+.06,t);return{'chest':1-x,'upper_arm.'+n:x*(1-y),'forearm.'+n:x*y}
    def af(u,t,s=s):
        e=.055+L1;f=.014*math.exp(-((t-e)/.085)**2)*tw(t*82+2.6*math.sin(u+s));f+=.010*smooth(e+.05,L-.05,t)*tw(t*105+1.9*math.sin(u+1))
        return f+.006*tw(t*34+2*math.sin(u+2))
    pt=lambda t:tuple(a+d*t)
    arm=Tube([(t,*pt(t),x,y) for t,x,y in((0,.078,.085),(.07,.089,.092),(.16,.086,.089),(.34,.083,.085),(.45,.079,.079),(.535,.074,.072),(.58,.055,.053),(.605,.056,.054))],d,wa,af)
    arm.mesh(0,.605,60,30,lambda t:'dark' if t>.572 else 'main',True,True)
    arm.patch(-pi/2-.5,-pi/2+.5,.17,.24,.007,'dark',.4,6,6) if s*arm.r.x<0 else arm.patch(pi/2-.5,pi/2+.5,.17,.24,.007,'dark',.4,6,6)
    # Faust: Daumenseite zeigt in Ruhe nach vorne (-Y)
    w={'hand.'+n:1.};o=SH(s)+d*(L1+L2);side=d.cross(V((0,-1,0))).normalized()
    R=M((side,V((0,-1,0)),d)).transposed().to_4x4()
    P=lambda x,y,z:o+side*x+V((0,-y,0))+d*z
    cuff=Tube([(0,*P(0,0,-.005),.060,.062),(.05,*P(0,0,.035),.052,.058),(.07,*P(0,0,.055),.05,.056)],d,lambda p,t:w);cuff.mesh(0,.07,5,18,'black',True,True)
    box(P(0,0,.082),(.036,.050,.046),w,'black',R,3.2,16)
    inn=1 if (side.x*s)<0 else -1
    for i in range(4):
        y=.036-.024*i;c=[P(-.012*inn,y,.105),P(.004*inn,y,.137),P(.034*inn,y,.132),P(.046*inn,y,.105),P(.036*inn,y,.084)];sweep(c,.0145,w,'cloth',8,1.)
    sweep([P(.0,.05,.062),P(.022*inn,.064,.085),P(.044*inn,.052,.108)],.0155,w,'cloth',8);box(P(-.034*inn,0,.085),(.008,.036,.028),w,'strap',R,4,12)
# ---------- Hose ----------
def wp(p,t,n):
    z=p.z;x=smooth(.97,.82,z);k=smooth(.60,.46,z);return{'hips':1-x,'thigh.'+n:x*(1-k),'shin.'+n:x*k}
hip=Tube([(.80,0,.004,.80,.12,.10),(.86,0,-.004,.86,.18,.125),(.95,0,-.004,.95,.19,.130),(1.02,0,0,1.02,.18,.125)],V((0,0,1)),lambda p,t:{'hips':1.});hip.mesh(.80,1.02,8,28,'cloth',True)
for n,s in S:
    def lf(u,t,s=s):
        z=.97-t;f=.015*math.exp(-((z-.50)/.10)**2)*tw(z*62+2.8*math.sin(u+s*.6));f+=.018*smooth(.38,.24,z)*smooth(.17,.22,z)*tw(z*80+2.2*math.sin(u+s));return f+.008*tw(z*27+2.5*math.sin(u+s))*smooth(.95,.85,z)
    ks=[]
    for t,rx,ry in((0,.10,.125),(.10,.112+BAG*.4,.130),(.25,.108+BAG,.116+BAG),(.42,.098+BAG*1.2,.104+BAG*1.2),(.55,.096+BAG*1.3,.104+BAG*1.3),(.68,.100+BAG*1.3,.112+BAG*1.2),(.745,.104+BAG,.118+BAG),(.758,.110+BAG,.124+BAG),(.80,.108+BAG,.122+BAG)):
        z=.97-t;x=s*(.105+.012*smooth(.95,.3,z));y=-.012*math.exp(-((z-.53)/.15)**2)+.012*smooth(.4,.15,z);ks.append((t,x,y,z,rx,ry))
    leg=Tube(ks,V((0,0,-1)),lambda p,t,n=n:wp(p,t,n),lf)
    leg.mesh(0,.80,72,34,'cloth',True,True)
    o=pi/2*(1 if leg.r.x*s>0 else -1)
    leg.patch(o-.62,o+.62,.27,.43,.016,'cloth',.15,12,10,bulge=.008);leg.patch(o-.68,o+.68,.245,.30,.026,'cloth',.25,12,5,c=.7);leg.patch(o-.05,o+.05,.285,.315,.032,'metal',.6,3,3)
    leg.patch(o-.10,o-.04,.47,.70,.006,'strap',.3,2,12);leg.patch(o-.08,o-.06,.475,.695,.009,'metal',.3,1,12)
    # Schuh
    f={'foot.'+n:1.}
    def wb(p,t=0,n=n): k=smooth(.15,.29,p.z);return{'foot.'+n:1-k,'shin.'+n:k}
    x=s*.12;m='shell' if SB else 'white'
    foot=Tube([(-.115,x,.100,.052,.030,.026),(-.09,x,.09,.062,.044,.044),(0,x,0,.070,.048,.052),(.09,x,-.09,.062,.053,.044),(.155,x,-.155,.054,.045,.034),(.18,x,-.18,.050,.026,.022)],V((0,-1,0)),lambda p,t:f,front=V((0,0,1)),pw=2.8)
    foot.mesh(-.115,.18,18,18,m,True,True)
    shaft=Tube([(0,x,.030,.06,.052,.062),(.1,x,.030,.16,.056,.064),(.2,x,.022,.26,.062,.070),(.24,x,.018,.30,.060,.068)],V((0,0,1)),wb,pw=2.6);shaft.mesh(0,.24,12,20,m,True,True)
    box((x,-.032,.016),(.056,.152,.016),f,'sole' if SB else 'black',pw=5,n=20)
    if SB:
        for i in range(4): box((x,-.105+.028*i,.098+.015*i),(.034,.006,.005),f,'white',n=8)
        # Bindung (eigener Knochen, damit sie beim Stehen am Board bleibt)
        bw={'bind.'+n:1.}
        box((x,-.02,-.006),(.064,.135,.012),bw,'black',pw=6,n=16)
        for y,z,r in((-.095,.075,.060),(.0,.128,.066)):
            sweep([V((x+math.cos(pi*i/12)*r*1.12,y+.02*math.sin(pi*i/12),(z+.012)*math.sin(pi*i/12)**.6)) for i in range(13)],.013,bw,'strap',8,1.,up=V((0,1,0)));box((x+s*r*1.08,y,z*.62),(.010,.020,.013),bw,'metal',n=10)
        hb=Tube([(0,x,.075,.03,.062,.050),(.12,x,.082,.15,.066,.052),(.24,x,.095,.27,.060,.045)],V((0,0,1)),lambda p,t:bw,pw=2.6);hb.patch(pi-1.05,pi+1.05,.0,.235,.012,'shell',.4,12,12)
    else:
        for z,y in((.095,-.075),(.13,-.045),(.185,-.045),(.235,-.048)): box((x+s*.012,y,z),(.044,.012,.009),wb,'black',n=10);box((x+s*.054,y+.02,z),(.006,.018,.009),wb,'metal',n=8)
        shaft.patch(-.8,.8,.12,.23,.007,'main',.4,10,8);foot.patch(-.7,.7,.02,.13,.005,'main',.4,8,8)
# ---------- Kopf ----------
hd={'head':1.}
def wn(p,t=0): k=smooth(1.52,1.62,p.z);return{'chest':1-k,'head':k}
nk=Tube([(1.46,0,.01,1.46,.085,.085),(1.54,0,.0,1.54,.082,.088),(1.60,0,-.012,1.60,.084,.096),(1.64,0,-.018,1.64,.092,.112)],V((0,0,1)),wn,lambda u,z:.004*math.sin(z*95+2*math.sin(u*2)));nk.mesh(1.46,1.64,16,26,'black')
face=Tube([(1.585,0,-.022,1.585,.050,.066),(1.61,0,-.022,1.61,.078,.098),(1.66,0,-.018,1.66,.098,.122),(1.72,0,-.010,1.72,.106,.126),(1.78,0,0,1.78,.10,.115)],V((0,0,1)),lambda p,t:hd,lambda u,z:.0035*math.sin(z*110+3*math.cos(u))*smooth(1.66,1.60,z));face.mesh(1.585,1.78,18,28,'black',True)
HC=V((0,.008,1.735));HR=V((.134,.158,.142))
hel=Tube([(HC.z+HR.z*math.sin(a),HC.x,HC.y,HC.z+HR.z*math.sin(a),HR.x*math.cos(a),HR.y*math.cos(a)) for a in[rad(q) for q in range(-45,91,9)]],V((0,0,1)),lambda p,t:hd,pw=2.15)
nu,nv=48,20;R=[]
def rim(u): c=(1+math.cos(u))/2;return 1.660+.105*smooth(.62,.86,c)-.012*math.sin(u)**2
for j in range(nv+3):
    row=[]
    for i in range(nu):
        u=2*pi*i/nu;zr=rim(u)
        if j<=nv:
            k=j/nv;ph0=math.asin((zr-HC.z)/HR.z);ph=pi/2+(ph0-pi/2)*k;z=HC.z+HR.z*math.sin(ph);o=.006*smooth(.86,1,k)+.022*smooth(.8,1,k)*smooth(.72,.95,(1+math.cos(u))/2)-.004*math.exp(-((k-.55)/.035)**2)
        else: z=zr+.002;o=-.004 if j==nv+1 else -.022
        p=hel.raw(u,min(z,HC.z+HR.z*.9999),o);row.append(addv(p,hd))
    R.append(row)
for j in range(nv+2):
    for i in range(nu): addf((R[j][i],R[j][(i+1)%nu],R[j+1][(i+1)%nu],R[j+1][i]),'shell')
for u in(-.62,-.22,.22,.62,pi-.5,pi,pi+.5): hel.patch(u-.055,u+.055,1.818,1.848,.004,'strap',.5,4,5,c=.35)
hel.patch(-.05,.05,1.782,1.80,.03,'main',.6,3,3)
for s in(1,-1): hel.patch(s*pi/2-.36,s*pi/2+.36,1.652,1.715,.012,'black',.6,10,8)
hel.patch(1.0,2*pi-1.0,1.712,1.748,.013,'main',.05,40,5);hel.patch(pi-.22,pi+.22,1.705,1.755,.02,'strap',.4,6,5)
gog=Tube([(1.63,0,-.022,1.63,.104,.128),(1.70,0,-.020,1.70,.118,.142),(1.77,0,-.012,1.77,.118,.140)],V((0,0,1)),lambda p,t:hd,pw=2.3)
gog.patch(-1.22,1.22,1.655,1.768,.014,'shell',.55,24,10);gog.patch(-1.08,1.08,1.668,1.757,.021,'lens',.6,26,10,bulge=.006)
gog.patch(-.42,-.20,1.70,1.745,.0275,'white',.5,4,4,skew=.10);gog.patch(-.14,-.08,1.70,1.745,.0275,'white',.5,2,4,skew=.10)
for s in(1,-1): sweep([V((s*(.128-.0*i),.0-.012*i,1.66-.02*i)) if i<2 else V((s*(.118-.026*(i-2)),-.03-.012*i,1.62-.012*(i-2))) for i in range(6)],.0065,hd,'strap',6)
# ---------- Board / Ski ----------
def plank(L,W,side,tip,kick,th,ax,o,w,taper=.0):
    d=V(ax);r=V((0,0,1)).cross(d);nl,nw=64,8;top=[];bot=[]
    for i in range(nl+1):
        q=-1+2*i/nl;q=.45*q+.55*math.sin(q*pi/2);y=q*L/2;e=max(0,(abs(q)-(1-tip))/tip);wd=W/2*(1-side*(1-q*q))*math.sqrt(max(0,1-e**2.1))+.0008;z=kick*(e**1.7)*(1 if q>0 or SB else .35)
        a=[];b=[]
        for j in range(nw+1):
            k=-1+2*j/nw;p=V(o)+d*y+r*(k*wd)+V((0,0,z));rim_=.93 if j in(0,nw) else 1
            uv=((k*wd/W+.5),(q+1)/2);a.append(addv(p,w,1,uv));b.append(addv(p-V((0,0,th)),w,.9,uv))
        top.append(a);bot.append(b)
    for i in range(nl):
        for j in range(nw): addf((top[i][j],top[i][j+1],top[i+1][j+1],top[i+1][j]),'gear');addf((bot[i][j],bot[i+1][j],bot[i+1][j+1],bot[i][j+1]),'main' if (i//5+j//4)%3 else 'base')
        for j in(0,nw):
            q=[addv(vs[k],w) for k in(top[i][j],top[i+1][j],bot[i+1][j],bot[i][j])];addf(q,'white')
TOP=-.018
if SB: plank(1.56,.30,.13,.17,.075,.014,(1,0,0),(0,0,TOP),{'board':1.})
else:
    for n,s in S:
        w={'ski.'+n:1.};x=s*.12;plank(1.74,.112,.16,.13,.10,.013,(0,-1,0),(x,0,TOP),w)
        box((x,-.205,.012),(.036,.045,.030),w,'white',n=14);box((x,-.185,.035),(.043,.018,.012),w,'black',n=12);box((x,.155,.020),(.035,.055,.036),w,'white',n=14);box((x,.128,.052),(.030,.022,.016),w,'main',n=12);box((x,-.02,-.008),(.034,.21,.010),w,'black',n=12)
        # Stock
        g=J['pole.'+n][0];w={'pole.'+n:1.};D=V((0,1,0))
        sweep([g+D*(-.085),g+D*(-.06),g+D*.06,g+D*.075],lambda k:.017 if k<.9 else .012,w,'main',10);sweep([g+D*(.07+.96*i/6) for i in range(7)],lambda k:.0078-.0028*k,w,'metal',8)
        sweep([g+D*.955,g+D*.965],.034,w,'black',14);sweep([g+D*.30,g+D*.52],.0092,w,'main',8)

# ---------- Objekt ----------
arm_d=bpy.data.armatures.new('rig');rig=bpy.data.objects.new('rig',arm_d);sc.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for n,(h,t,p) in J.items():
    b=arm_d.edit_bones.new(n);b.head=h;b.tail=t;b.parent=arm_d.edit_bones[p] if p else None
bpy.ops.object.mode_set(mode='OBJECT')
me=bpy.data.meshes.new('figur');me.from_pydata(vs,[],fs)
for m in mats: me.materials.append(m)
me.polygons.foreach_set('material_index',fm);me.polygons.foreach_set('use_smooth',[True]*len(fs))
ul=me.uv_layers.new(name='UV');li=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',li);ul.data.foreach_set('uv',np.array(uvs,np.float32)[li].ravel())
ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT');c=np.array(cs,np.float32);ca.data.foreach_set('color',np.column_stack([c,c,c,np.ones_like(c)]).ravel());me.color_attributes.active_color=ca
ob=bpy.data.objects.new('figur',me);sc.collection.objects.link(ob)
gr={n:ob.vertex_groups.new(name=n) for n in J}
for i,w in enumerate(ws):
    for n,x in w.items():
        if x>.004: gr[n].add([i],x,'REPLACE')
# Normalen je Teil nach außen
import bmesh
bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free();me.validate()
ob.parent=rig;md=ob.modifiers.new('rig','ARMATURE');md.object=rig

exec(open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P')+1])),'moves.py'),encoding='utf-8').read())
