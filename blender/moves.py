# Posen und Lern-Bewegungen. Wird von build.py ausgeführt.
# Fahrtrichtung -Y, links +X, oben +Z. Neigung ist relativ zum Hang, den kippt erst die App.
from mathutils import Quaternion
GND=.032
Rx=lambda a:M.Rotation(a,3,'X');Ry=lambda a:M.Rotation(a,3,'Y');Rz=lambda a:M.Rotation(a,3,'Z')
E=lambda e:Rz(e[2])@Ry(e[1])@Rx(e[0])
REST={b.name:b.matrix_local.copy() for b in arm_d.bones};PAR={b.name:b.parent.name if b.parent else None for b in arm_d.bones}
ORDER=[];
def walk(b): ORDER.append(b.name);[walk(c) for c in b.children]
walk(arm_d.bones['root'])
def frame(d,p): d=d.normalized();x=d.cross(p).normalized();return M((x,d,x.cross(d))).transposed()
def aim(d,p,d0,p0): return frame(d,p)@frame(d0,p0).transposed()
def ik(a,t,l1,l2,pole):
    d=t-a;L=min(max(d.length,abs(l1-l2)+.01),l1+l2-.002);u=d.normalized();q=(pole-u*pole.dot(u)).normalized()
    c=(l1*l1+L*L-l2*l2)/(2*l1*L);return a+u*(l1*c)+q*(l1*math.sqrt(max(0,1-c*c)))
def solve(P):
    """Parameter -> gewünschte Knochen-Matrizen (Rüstungsraum)"""
    D={};F=M.Translation((P['x'],0,0))@Rz(P['th']).to_4x4();F3=F.to_3x3()
    def put(n,pos,R): D[n]=M.Translation(pos)@(R@REST[n].to_3x3()).to_4x4()
    put('root',F.translation,F3)
    ank={};toe={}
    for n,s in S:
        if SB:
            ph=P['phi'];b=F@M.Translation((0,0,GND+.15*abs(math.sin(ph))))@Rx(ph).to_4x4()
            if P.get('stand'): b=P['stand']
            D['board']=b@REST['board']
            f=b@M.Translation((s*.25,0,0))@Rz(rad(15) if s>0 else rad(-9)).to_4x4()
            D['bind.'+n]=f@M.Translation((-s*.12,0,0))@REST['bind.'+n]
        else:
            k=P['ski'][n];f=F@M.Translation((k[0],-k[1],GND+.056*abs(math.sin(k[3]))+k[4]))@(Rz(k[2])@Ry(k[3])).to_4x4()
            if P.get('stand'): put('ski.'+n,V((.46+s*.062,-.02,.885)),M(((-1,0,0),(0,0,-1),(0,-1,0))))
            else: D['ski.'+n]=f@M.Translation((-s*.12,0,0))@REST['ski.'+n]
        if P.get('stand'): f=M.Translation((s*.16,0,0))@Rz(s*rad(12)).to_4x4()
        f0=f@M.Translation((-s*.12,0,0));D['foot.'+n]=f0@REST['foot.'+n];ank[n]=f0@J['foot.'+n][0];toe[n]=(f.to_3x3()@V((0,-1,0)))
    HR_=F3@E(P['hr']);H=F@V(P['hip'])
    for _ in range(12):   # Hüfte so führen, dass beide Füße am Board bleiben
        for n,s in S:
            h=H+HR_@V((s*.105,0,0));d=ank[n]-h;m=T1+T2-.004
            if d.length>m: H=H+d.normalized()*(d.length-m)*.6
    hipb=H+HR_@V((0,0,.03));put('hips',hipb,HR_)
    CR=F3@E(P['tr']);q=HR_.to_quaternion().slerp(CR.to_quaternion(),.5).to_matrix()
    sp=hipb+HR_@V((0,0,.12));put('spine',sp,q);c=sp+q@V((0,0,.18));put('chest',c,CR)
    nk_=c+CR@V((0,0,.22));HD=F3@E(P['hd']);nq=CR.to_quaternion().slerp(HD.to_quaternion(),.4).to_matrix();put('neck',nk_,nq);put('head',nk_+nq@V((0,0,.09)),HD)
    for n,s in S:
        h=H+HR_@V((s*.105,0,0));t=ank[n];pl=(toe[n]+F3@V((s*P.get('kn',.12),0,0))).normalized();k=ik(h,t,T1,T2,pl)
        d0=J['thigh.'+n];put('thigh.'+n,h,aim(k-h,pl,d0[1]-d0[0],V((0,-1,0))));d0=J['shin.'+n];put('shin.'+n,k,aim(t-k,pl,d0[1]-d0[0],V((0,-1,0))))
        a=c+CR@(SH(s)-V((0,0,1.28)));w=c+F3@V(P['ha'][n]);
        if (w-a).length>L1+L2-.004: w=a+(w-a).normalized()*(L1+L2-.004)
        pl=F3@V(P.get('el',{}).get(n,(s*.75,.45,-.55)));e=ik(a,w,L1,L2,pl)
        put('upper_arm.'+n,a,aim(e-a,pl,ad(s),V((0,1,0))));put('forearm.'+n,e,aim(w-e,pl,ad(s),V((0,1,0))))
        fd=F3@V(P.get('hdir',{}).get(n)) if P.get('hdir') else (w-e)
        th=F3@V(P.get('thumb',{}).get(n,(0,-.45,.9)));Rh=aim(fd,th,ad(s),V((0,-1,0)));put('hand.'+n,w,Rh)
        if not SB: put('pole.'+n,w+Rh@(ad(s)*.09),Rh)
    return D
def apply(P,prev={}):
    D=solve(P)
    for n in ORDER:
        p=PAR[n];base=(D[p]@REST[p].inverted()@REST[n]) if p else REST[n]
        b=base.inverted()@D[n];pb=rig.pose.bones[n];pb.rotation_mode='QUATERNION';l,q,_=b.decompose()
        if n in prev and prev[n].dot(q)<0:q=-q
        prev[n]=q.copy();pb.location=l;pb.rotation_quaternion=q
        if n.startswith('pole'):pb.scale=(.001,)*3 if P.get('stand') else (1,1,1)
sn=math.sin;cs_=math.cos;TAU=2*pi
def ease(a,b,t): return smooth(a,b,t)
CL={}
def clip(name,dur,fn,v): CL[name]=(dur,fn,v if callable(v) else (lambda t,v=v:v))
# ---------- Snowboard ----------
if SB:
    def ride(x=0,th=0,phi=0,h=.80,by=0,cx=0,pitch=.16,roll=0,yaw=.35,look=1.15,lk=.05,lean=None,L=None,R=None,arm=0.,kn=.18,lo=0):
        F=Rz(th-pi/2);a=phi if lean is None else lean
        return dict(x=x,th=th-pi/2,phi=phi,hip=(cx,-sn(a)*h+by,GND+cs_(a)*h),hr=(pitch*.45+a*.35,roll*.5,yaw*.35),tr=(pitch+a*.25,roll,yaw),hd=(lk,0,look),
          ha=dict(L=L or(.46,-.10+arm*.10,-.06+arm*.14),R=R or(-.44,-.12-arm*.10,-.04-arm*.14)),kn=kn)
    A1,LL_=1.15,9.
    def turn(t,**k):
        s=sn(TAU*t);th=math.atan(A1*TAU*cs_(TAU*t)/LL_);return s,th,A1*s
    def stance_r(t): b=sn(TAU*t);b2=sn(2*TAU*t);return ride(phi=.05*b,h=.745+.025*b2,by=.02,pitch=.30,arm=.3*b)
    def stance_f(t): b=sn(TAU*t);b2=sn(2*TAU*t+.6);return ride(phi=.09*b2,h=.90,by=.05+.05*b2,cx=-.16,pitch=-.10+.10*b,roll=-.18+.08*b2,yaw=.1,look=.4,lk=.35,L=(.36,.10+.1*b,.02+.16*b2),R=(-.42,.12,.12-.18*b))
    def heel_r(t): b=sn(TAU*t);p=-.36-.05*b;return ride(x=.0,th=pi/2,phi=p,h=.70+.02*b,by=.02,pitch=.42,yaw=.12,look=.25+.35*b,lk=.12,lean=-.30-.04*b,L=(.44,-.24,.02),R=(-.44,-.24,.02),kn=.22)
    def heel_f(t): b=sn(TAU*t);b2=sn(2*TAU*t+.5);return ride(th=pi/2+.10*b,phi=-.16-.10*b2,h=.88,by=.16,pitch=1.02+.08*b2,roll=.12*b,yaw=.1,look=.05,lk=.85,lean=-.10,L=(.42,-.05+.2*b2,.22+.15*b),R=(-.44,.02-.2*b2,.20-.2*b),kn=0)
    def toe_r(t): b=sn(TAU*t);p=.36+.05*b;return ride(th=-pi/2,phi=p,h=.74+.02*b,by=-.02,pitch=.04,yaw=.25,look=.75+.35*b,lk=-.02,lean=.27+.04*b,L=(.46,-.16,-.04),R=(-.46,-.12,-.04),kn=.22)
    def toe_f(t): b=sn(TAU*t);b2=sn(2*TAU*t+.5);return ride(th=-pi/2+.10*b,phi=.14+.10*b2,h=.88,by=.22,pitch=.98+.06*b2,yaw=.0,look=0,lk=1.0,lean=.05,L=(.34,-.30,-.18+.12*b),R=(-.34,-.30,-.18-.12*b),kn=0)
    def turn_r(t): s,th,x=turn(t);up=cs_(TAU*t)**2;return ride(x=x,th=th,phi=.52*s,h=.765+.045*up,by=.03,pitch=.30-.16*s,yaw=.32+.16*s,look=1.15+.22*s,lk=.08,lean=.42*s,kn=.34,arm=.35*s)
    def turn_f(t): s,th,x=turn(t);b=sn(2*TAU*t);return ride(x=x*.8,th=th*.9+.12*b,phi=.26*s,h=.89,by=.10,cx=-.13,pitch=.42-.10*s,roll=-.15,yaw=-.15-.95*cs_(TAU*t),look=.35-.6*cs_(TAU*t),lk=.55,lean=.16*s,L=(.38,-.20-.25*cs_(TAU*t),.20*s),R=(-.42,.05+.30*cs_(TAU*t),.10-.2*s),kn=0)
    clip('stance_r',3.2,stance_r,5.);clip('stance_f',3.2,stance_f,5.);clip('heel_r',3.2,heel_r,1.4);clip('heel_f',3.,heel_f,1.8)
    clip('toe_r',3.2,toe_r,1.4);clip('toe_f',3.,toe_f,1.8);clip('turn_r',3.6,turn_r,LL_/3.6);clip('turn_f',3.6,turn_f,LL_/3.6)
    STAND=M.Translation((-.50,-.02,.815))@M(((0,-1,0),(0,0,-1),(1,0,0))).to_4x4()
    def fist(t):
        k=ease(.10,.30,t)*(1-ease(.68,.92,t));b=.01*sn(TAU*t);hit=math.exp(-((t-.32)/.035)**2)
        l=V((.36,-.22,-.22)).lerp(V((.70-.03*hit,-.06,.10)),k)
        return dict(x=0,th=0,phi=0,stand=STAND,hip=(0,.0,.945+b*.4),hr=(0,0,.05),tr=(.03+b,.05*k,.05-.14*k),hd=(.02,0,.12+.5*k),ha=dict(L=tuple(l),R=(-.485,-.06,.275)),hdir=dict(L=tuple(V((.6,-.6,.2)).lerp(V((1,0,0)),k)),R=(-.35,-.35,-.75)),thumb=dict(L=(0,-.2,1),R=(.6,-.7,0)),el=dict(L=(.2,.5,-.8),R=(-.8,.3,-.3)),kn=.1)
    clip('fist',3.6,fist,0.)
else:
    def ski(x=0,th=0,phi=0,h=.80,lat=0,by=0,pitch=.5,hipp=None,roll=0,yaw=0,look=None,lk=.05,L=None,R=None,sk=None,gap=.14,lead=0,kn=.03,lift=0,lean=None,thumb=None):
        a=phi if lean is None else lean
        k=sk or dict(L=(gap,-lead,0,phi,0),R=(-gap,lead,0,phi,0))
        return dict(x=x,th=th,ski=k,hip=(sn(a)*h+lat,by,GND+cs_(a)*h),hr=(pitch*.55 if hipp is None else hipp,a*.45+roll*.3,yaw*.4),tr=(pitch,roll,yaw),hd=(lk,0,yaw if look is None else look),
           ha=dict(L=L or(.34,-.40,-.08),R=R or(-.34,-.40,-.08)),hdir=dict(L=(-.12,-.95,-.10),R=(.12,-.95,-.10)),thumb=thumb or dict(L=(.10,-.50,.85),R=(-.10,-.50,.85)),kn=kn)
    A1,LL_=1.25,10.5
    def stance_r(t): b=sn(TAU*t);b2=sn(2*TAU*t);return ski(h=.765+.03*b2,by=.07,pitch=.56+.03*b2,phi=.04*b)
    def stance_f(t): b=sn(TAU*t);b2=sn(2*TAU*t+.4);return ski(h=.80+.02*b2,by=.40+.03*b2,pitch=-.16+.08*b2,hipp=-.12,lk=.05,phi=.05*b,L=(.36,-.12+.1*b,-.22+.08*b2),R=(-.36,-.12-.1*b,-.20-.08*b2),thumb=dict(L=(.3,-.9,.4),R=(-.3,-.9,.4)))
    def plow_r(t):
        b=sn(TAU*t);w=.5+.5*b;g=.27+.06*w;y=.24+.10*w;p=.22+.12*w
        return ski(h=.76-.02*w,by=.07,pitch=.52,sk=dict(L=(g,0,-y,-p,0),R=(-g,0,y,p,0)),kn=-.10)
    def plow_f(t):
        b=sn(TAU*t);b2=sn(2*TAU*t);return ski(h=.87,by=.26,pitch=.05+.06*b2,roll=.10*b,lat=.05*b,sk=dict(L=(.16,.0,-.27,-.03,.0),R=(-.16,.05,.27,.03,.034)),lk=.55,L=(.44,-.10,.06+.12*b),R=(-.44,-.10,.06-.12*b),kn=.05,thumb=dict(L=(.4,-.9,.3),R=(-.4,-.9,.3)))
    def turn(t): s=sn(TAU*t);return s,math.atan(A1*TAU*cs_(TAU*t)/LL_),A1*s
    def turn_r(t):
        s,th,x=turn(t);up=cs_(TAU*t)**2;pl=lambda c:math.exp(-(((t-c+.5)%1-.5)/.05)**2);a,b_=pl(.02),pl(.52)
        return ski(x=x,th=th,phi=-.62*s,lean=-.48*s,h=.70+.11*up,by=.06,pitch=.52,roll=-.10*s,yaw=-.62*th,look=-.75*th,gap=.15,lead=-.07*s,L=(.35,-.40-.06*b_,-.08+.05*b_),R=(-.35,-.40-.06*a,-.08+.05*a))
    def turn_f(t):
        s,th,x=turn(t);x*=.85;w=.5+.5*s
        return ski(x=x,th=th,sk=dict(L=(.17,0,-.10*max(0,-s)-.02,-.22*s,0),R=(-.17,0,.10*max(0,s)+.02,-.22*s,0)),lean=-.40*s,h=.82,by=.24,pitch=.10,hipp=.02,roll=-.62*s,yaw=.45*s*-1,look=-.2*s,lk=.35,L=(.44,-.16,-.18-.22*s),R=(-.44,-.16,-.18+.22*s),thumb=dict(L=(.3,-.95,.2),R=(-.3,-.95,.2)))
    def stop_v(t): return 5.2*(1-ease(.34,.62,t))+5.2*ease(.88,1,t) if t<1 else 5.2
    def stop_r(t):
        k=ease(.28,.44,t)*(1-ease(.86,.99,t));e=ease(.36,.54,t)*(1-ease(.84,.96,t));up=math.exp(-((t-.27)/.05)**2)
        return ski(th=1.42*k,phi=.55*e,lean=.42*e*(1-.45*ease(.62,.74,t)),h=.77+.08*up-.08*e,by=.06,pitch=.50,roll=-.12*e,yaw=-.8*k,look=-1.2*k,gap=.14,lead=.06*e)
    def stop_f(t):
        k=ease(.28,.52,t)*(1-ease(.86,.99,t));e=ease(.4,.6,t)*(1-ease(.84,.96,t));b=sn(5*TAU*t)*e
        return ski(th=.95*k,sk=dict(L=(.20,0,-.05,.10*e,0),R=(-.20,-.05*e,.28*e,.02,0)),lean=.10*e,h=.88,by=.26,pitch=.02+.10*b,hipp=0,roll=.38*e+.06*b,yaw=.35*k,look=0,lk=.4,L=(.46,-.10,.10*e+.08*b),R=(-.44,-.12,-.20-.08*b),thumb=dict(L=(.4,-.9,.3),R=(-.4,-.9,.3)))
    clip('stance_r',3.2,stance_r,5.);clip('stance_f',3.2,stance_f,5.);clip('plow_r',3.2,plow_r,lambda t:2.6-.9*sn(TAU*t));clip('plow_f',3.,plow_f,3.2)
    clip('turn_r',3.4,turn_r,LL_/3.4);clip('turn_f',3.4,turn_f,LL_/3.4);clip('stop_r',4.2,stop_r,stop_v);clip('stop_f',4.2,stop_f,lambda t:5.2*(1-.55*ease(.34,.8,t))+2.86*ease(.88,1,t))
    def fist(t):
        k=ease(.10,.30,t)*(1-ease(.68,.92,t));b=.01*sn(TAU*t);hit=math.exp(-((t-.32)/.035)**2)
        r=V((-.36,-.22,-.22)).lerp(V((-.70+.03*hit,-.06,.10)),k)
        return dict(x=0,th=0,ski=dict(L=(.14,0,0,0,0),R=(-.14,0,0,0,0)),stand=1,hip=(0,0,.945+b*.4),hr=(0,0,-.05),tr=(.03+b,-.05*k,-.05+.14*k),hd=(.02,0,-.12-.5*k),ha=dict(R=tuple(r),L=(.40,-.15,.0)),hdir=dict(R=tuple(V((-.6,-.6,.2)).lerp(V((-1,0,0)),k)),L=(.75,-.1,.1)),thumb=dict(R=(0,-.2,1),L=(0,-.2,1)),el=dict(R=(-.2,.5,-.8),L=(.6,.5,-.7)),kn=.1)
    clip('fist',3.6,fist,0.)

# ---------- Schlüsselbilder ----------
rig.animation_data_create();meta={}
STEP=3
for name,(dur,fn,v) in CL.items():
    act=bpy.data.actions.new(name);act.use_fake_user=True;rig.animation_data.action=act;n=round(dur*30/STEP);prev={}
    for i in range(n+1):
        apply(fn(i/n),prev)
        for pb in rig.pose.bones:
            pb.keyframe_insert('location',frame=i*STEP);pb.keyframe_insert('rotation_quaternion',frame=i*STEP)
            if pb.name.startswith('pole'): pb.keyframe_insert('scale',frame=i*STEP)
    meta[name]=dict(dur=n*STEP/30,v=[round(v(i/20),3) for i in range(21)])
    try: fcs=[c for l in act.layers for st in l.strips for bg in st.channelbags for c in bg.fcurves]
    except AttributeError: fcs=act.fcurves
    for c in fcs:
        for k in c.keyframe_points:k.interpolation='LINEAR'
tris=sum(len(p.vertices)-2 for p in me.polygons);print('TRIS',tris,'VERTS',len(me.vertices))

# ---------- Vorschau ----------
if PREV:
    os.makedirs(PREV,exist_ok=True);sc.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else sc.render.engine
    try: sc.render.engine='BLENDER_EEVEE'
    except TypeError:
        try: sc.render.engine='BLENDER_EEVEE_NEXT'
        except TypeError: pass
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bgn=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND');bgn.inputs[0].default_value=(.16,.22,.55,1);bgn.inputs[1].default_value=.9
    l=bpy.data.lights.new('s','SUN');l.energy=3.6;lo=bpy.data.objects.new('s',l);lo.rotation_euler=(.75,.25,-.5);sc.collection.objects.link(lo)
    cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co;cam.lens=60
    gm=bpy.data.meshes.new('g');gm.from_pydata([(-9,-9,0),(9,-9,0),(9,9,0),(-9,9,0)],[],[(0,1,2,3)]);go=bpy.data.objects.new('g',gm);sc.collection.objects.link(go);gmat=bpy.data.materials.new('snow');gmat.use_nodes=True;gm.materials.append(gmat)
    sc.render.resolution_x=420;sc.render.resolution_y=480;sc.view_settings.view_transform='Standard'
    shots=json.loads(os.environ.get('SHOTS','null')) or [['fist',.5,0],['fist',.5,150],['fist',.5,-75]]+[[n,f,a] for n in CL if n!='fist' for f,a in((.25,-35),(.75,35))]
    tiles=[]
    for i,(n,f,a) in enumerate(shots):
        rig.animation_data.action=None;apply(CL[n][1](f),{});bpy.context.view_layer.update()
        c=rig.pose.bones['hips'].matrix.translation;tg=V((c.x,c.y,.93));dist=float(os.environ.get('DIST','4.6'));tg.z+=float(os.environ.get('TZ','0'))
        co.location=tg+V((math.sin(rad(a))*dist,-math.cos(rad(a))*dist,.55*dist/4.6));co.rotation_euler=(tg-co.location).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=os.path.join(PREV,f'{i:02d}.png');bpy.ops.render.render(write_still=True)
        im=bpy.data.images.load(sc.render.filepath);a_=np.empty(480*420*4,np.float32);im.pixels.foreach_get(a_);tiles.append(a_.reshape(480,420,4))
    cols=min(5,len(tiles));rows=-(-len(tiles)//cols);sheet=np.ones((rows*480,cols*420,4),np.float32)
    for i,t in enumerate(tiles): r=rows-1-i//cols;c=i%cols;sheet[r*480:(r+1)*480,c*420:(c+1)*420]=t
    im=bpy.data.images.new('sheet',cols*420,rows*480);im.pixels.foreach_set(sheet.ravel());im.filepath_raw=os.path.join(PREV,'sheet_'+KIND+'.png');im.file_format='PNG';im.save()
    for x in(lo,co,go): bpy.data.objects.remove(x)
# ---------- Export ----------
if not os.environ.get('NOEXPORT'):
    for pb in rig.pose.bones: pb.location=(0,0,0);pb.rotation_quaternion=(1,0,0,0);pb.scale=(1,1,1)
    rig.animation_data.action=bpy.data.actions['stance_r']
    kw=dict(filepath=OUT,export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=False,export_yup=True,export_apply=False,export_skins=True,export_morph=False,export_image_format='WEBP',export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_active_vertex_color_when_no_material=True)
    ok=bpy.ops.export_scene.gltf.get_rna_type().properties.keys();bpy.ops.export_scene.gltf(**{k:v for k,v in kw.items() if k in ok})
    json.dump(meta,open(OUT.replace('.glb','.json'),'w'));print('GLB',os.path.getsize(OUT))
