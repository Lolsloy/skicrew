POLE=1.02
# Prüft jede Bewegung Bild für Bild. Aufruf über CHECK=1 (siehe build.py). Meldet Durchdringung, Überdrehung, Sprünge.
segd=sdist
def report(names=None,N=72):
    bad=0
    for name,(dur,fn,v) in CL.items():
        W={};prev=None
        def note(k,val,t,worse=max):
            if k not in W or worse(val,W[k][0])==val:W[k]=(val,t)
        for i in range(N+1):
            t=i/N;P=fn(t);D=solve(P);pt=lambda n:D[n].translation.copy();ax=lambda n:(D[n].to_3x3()@V((0,1,0)))
            end=lambda n:pt(n)+ax(n)*(J[n][1]-J[n][0]).length
            hip,neck=pt('hips')+V((0,0,-.03)),pt('neck')
            for n,s in S:
                sh,el,wr,ha=pt('upper_arm.'+n),pt('forearm.'+n),pt('hand.'+n),end('hand.'+n)
                note('Ellbogen',math.degrees(math.pi-(el-sh).angle(wr-el)),t,min)
                note('Handknick',math.degrees((wr-el).angle(ha-wr)),t)
                # Drehung der Hand gegen den Unterarm um dessen Längsachse
                a=D['forearm.'+n].to_3x3()@REST['forearm.'+n].to_3x3().inverted();h=D['hand.'+n].to_3x3()@REST['hand.'+n].to_3x3().inverted()
                q=(a.inverted()@h).to_quaternion();x=V((q.x,q.y,q.z)).dot(ad(s));tw=abs((math.degrees(2*math.atan2(x,q.w))+180)%360-180);note('Handdrehung',tw,t)
                a=D['chest'].to_3x3()@REST['chest'].to_3x3().inverted();h=D['upper_arm.'+n].to_3x3()@REST['upper_arm.'+n].to_3x3().inverted()
                q=(a.inverted()@h).to_quaternion();x=V((q.x,q.y,q.z)).dot(ad(s));note('Oberarmdrehung',abs((math.degrees(2*math.atan2(x,q.w))+180)%360-180),t)
                note('Unterarm-Rumpf',segd(el.lerp(wr,.35),ha,hip,neck)-.15-.055,t,min)
                for m,_ in S:
                    note('Hand-Bein',min(segd(wr,ha,pt('thigh.'+m),pt('shin.'+m))-.095,segd(wr,ha,pt('shin.'+m),pt('foot.'+m))-.08)-.05,t,min)
                if not SB and not P.get('stand'):
                    R=D['pole.'+n].to_3x3();dn=R@REST['pole.'+n].to_3x3().inverted()@V((0,1,0));g=pt('pole.'+n);tip=g+dn*POLE
                    for m,_ in S:
                        note('Stock-Bein',min(segd(g,tip,pt('thigh.'+m),pt('shin.'+m))-.095,segd(g,tip,pt('shin.'+m),pt('foot.'+m))-.08),t,min)
                    note('Stock-Rumpf',segd(g,tip,hip,neck)-.17,t,min);note('Stockspitze Höhe',tip.z,t,min);note('Stockspitze hoch',tip.z,t)
            note('Bein-Bein',min(segd(pt('thigh.L').lerp(pt('shin.L'),.4),pt('shin.L'),pt('thigh.R').lerp(pt('shin.R'),.4),pt('shin.R'))-.13,segd(pt('shin.L'),pt('foot.L'),pt('shin.R'),pt('foot.R'))-.13),t,min)
            if prev:
                for n in ORDER:
                    a=math.degrees(D[n].to_quaternion().rotation_difference(prev[n].to_quaternion()).angle);a=min(a,360-a)/(dur/N);note('Tempo '+n.split('.')[0],a,t)
            prev=D
        lim={'Bein-Bein':(-.02,1),'Ellbogen':(38,1),'Handknick':(62,0),'Handdrehung':(88,0),'Oberarmdrehung':(100,0),'Unterarm-Rumpf':(-.01,1),'Hand-Bein':(-.01,1),'Stock-Bein':(.0,1),'Stock-Rumpf':(0,1),'Stockspitze Höhe':(-.03,1),'Stockspitze hoch':(.75,0)}
        o=[]
        for k,(val,t) in W.items():
            if k.startswith('Tempo'): f=val>(420 if any(z in k for z in('arm','hand','pole')) else 330)
            else: l,lo_=lim[k];f=val<l if lo_ else val>l
            if f:o.append(f'{k} {val:.2f}@{t:.2f}');bad+=1
        print('CHECK',KIND,name,'OK' if not o else ' | '.join(o))
    print('CHECK-SUMME',KIND,bad)
