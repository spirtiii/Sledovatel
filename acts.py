"""Movements of the whole body: walls, ceilings, grips, falls. Every one is a function f(b,t) that builds the pose b at the moment t.
Distances are in pixels from the entity: -Z forward, +X its left, Y=0 the floor. One description serves all bodies, see rig.py.

Where the others have to be, in blocks:
  crush, grab   the victim stands 1.0 in front, face to face
  neck          the victim stands 0.75 in front with its back to him
  maul          the victim stands 1.0 in front, face to face
  pull          the victim lies 1.25 behind and looks the same way as he does (victim_drag)
  victim_sleep  the entity is under the small of the back: the head is 0.7 behind it, the feet are 0.95 ahead
  rip, behead   the victim stands 1.0 in front, face to face
  gorge         what he eats lies 1.0 in front
  mount         the same point as the victim (victim_sleep), looking the opposite way
  lean          the head of the lying victim is 1.0 in front and the bed is 0.56 high
  cling, cling_stare, peek_down, ceiling   the entity is exactly 1 block below the surface he holds on to
  wall, climb   the wall begins 0.5 in front"""
import math, os
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from rig import BODIES, F, lin, move, rot, Body, Doll, E, Rig, S, bake, hit, solve, tri, unit, wob
CEIL=16.
# The hands of the small one do not reach the head of a grown up: he does other things.
BIG=[k for k in BODIES if k not in ('small','tall')]
# The highest one does not climb, does not lie down and does not fit anywhere. From the common list he has only these.
TALL={'rush','stalk','jump','leap','land','whip','smile','twitch','sway','rage'}
acts=[]
def act(name,length=None,loop=False,only=None,update=None,hz=20):
    return lambda f:acts.append((name,length,loop,only,update,hz,f)) or f
SIDE=(('r',-1),('l',1))
V=lambda *a:np.array(a,float)
mix=lambda a,b,k:np.array(a,float)+(np.array(b,float)-np.array(a,float))*k
pick=lambda r,**k:k.get(r.key,k.get('else_'))
turn=lambda v,a:V(v[0]*math.cos(math.radians(a))-v[2]*math.sin(math.radians(a)),v[1],v[0]*math.sin(math.radians(a))+v[2]*math.cos(math.radians(a)))
def step(u,A,H,stand=.6,hang=0.):
    """One foot in one cycle: how far ahead it is, how high it is. It stands still on the ground while the body goes over it."""
    u%=1
    if u<stand:return -A+2*A*u/stand,0.
    v=(u-stand)/(1-stand);k=E(v,0,1-hang);return A-2*A*k,H*math.sin(math.pi*min(1,v/(1-hang) if v<1-hang else 1.))**.8 if v<1-hang else 0.
def feet(b,x=0.,z=(0,0),wide=1.,knee=.25,y=(0,0)):
    """Both feet on the floor, knees a little outwards."""
    for i,(k,s) in enumerate(SIDE):b.foot(k,(s*b.r.stance*wide+x,y[i],z[i]),(s*knee,.1,-1))
def fists(b,at,elbows=(1,-.3,.6),lay=None):
    for (k,s),p in zip(SIDE,at):b.hand(k,p,(s*elbows[0],elbows[1],elbows[2]),None if lay is None else (s*lay[0],lay[1],lay[2]))
hang=lambda b,k,s,z=0.,out=2.,y=.97:b.at('arm_'+k,b.r.pivot['arm_'+k])+V(s*out,-b.r.arm*y,z)

# ── ceiling ──────────────────────────────────────────────────────────────
def spider(b,t,gap,pitch=90.,roll=0.,sway=0.,yaw=0.):
    """Face down, back to the ceiling: the trunk hangs on four bent limbs."""
    T=b.r.top-b.r.hip;b.pelvis((sway,CEIL-gap,T*.5),(pitch,0,0));b.a['root']['rotation'][2]+=yaw;return T
GAP=dict(human=6.5,hollow=8.,crawler=10.5,watcher=11.5,porter=13.,small=4.6)
def grip(b,T,ha,hl,fa,fl,lift=(0,0,0,0),out=(.55,.62)):
    """Palms and soles on the ceiling. ha.. are the shifts along the body."""
    a,L=b.r.arm,b.r.hip;w=b.r.wide+a*out[0];q=b.r.stance+L*out[1]
    for (k,s),z,l in zip(SIDE,(ha,hl),lift[:2]):b.hand(k,(s*w,CEIL-b.r.palm-l,-T*.5+z),(s*1,-1.1,.1),(s*.7,.12-l*.05,-.8),on='ceiling')
    for (k,s),z,l in zip(SIDE,(fa,fl),lift[2:]):b.foot(k,(s*q,CEIL-.4-l,T*.5+z),(s*1,-1.1,-.2),on='ceiling')
@act('cling',6.,True)
def cling(b,t):
    a,L=b.r.arm,b.r.hip;w=6.2832*t/6
    T=spider(b,t,GAP[b.r.key]+.5*math.sin(w),90+2*math.sin(w),sway=.5*math.sin(w+1),yaw=5)
    b.set('waist',[2*math.sin(w-.6),0,0]);b.set('neck',[7+4*math.sin(w-1),0,6]);b.set('head',[5+5*math.sin(w-1.5),0,12+8*math.sin(w-.9)]);b.mouth(.12+.06*math.sin(w))
    grip(b,T,-a*.42,a*.05,L*.42,-L*.12)
@act('cling_stare',4.6)
def cling_stare(b,t):
    """The limbs give a little, the head has to find room under the ceiling."""
    a,L=b.r.arm,b.r.hip;w=6.2832*t/6;low=E(t,.4,2.4)
    T=spider(b,t,GAP[b.r.key]+pick(b.r,human=1.6,hollow=3.,else_=1.)*low+.5*math.sin(w),90+2*math.sin(w)+11*low,sway=.5*math.sin(w+1),yaw=5)
    b.set('waist',[2*math.sin(w-.6),0,0]);b.mouth(.12+.5*E(t,2.9,3.7))
    grip(b,T,-a*(.42-.2*low),a*.05,L*.42,-L*.12,out=(.55-.2*low,.62))
PACE=dict(human=2.,hollow=1.7,crawler=1.35,watcher=1.25,porter=1.1,small=3.6)
def scuttle(b,t,A,H,order=(0,.5,.56,.06),stand=.62):
    return [step(t+o,A*(.5 if i<2 else .5),H,stand) for i,o in enumerate(order)]
@act('ceiling',1.,True,update='pace')
def ceiling(b,t):
    k=b.r.key
    if k not in room:
        # How far the head can be thrown back before it meets the ceiling.
        for room[k] in range(66,0,-3):
            top=[]
            for i in range(12):q=Body(b.r);crawl_over(q,i/12,room[k]);top.append(q.box(only=('head','jaw'))[1][1])
            if max(top)<CEIL+1.:break
    crawl_over(b,t,room[k])
room={}
def crawl_over(b,t,back):
    a,L=b.r.arm,b.r.hip;A=38.4/PACE[b.r.key]*.62;w=6.2832*t
    p=scuttle(b,t,A,min(a,L)*.34)
    T=spider(b,t,GAP[b.r.key]+.6*math.cos(2*w),90+3*math.sin(2*w),sway=.9*math.sin(w),yaw=8*math.sin(w))
    b.set('waist',[-4,0,-9*math.sin(w-.5)]);b.set('neck',[-back*.6,0,7*math.sin(w-1)]);b.set('head',[-back*.4+3*math.sin(2*w),0,14*math.sin(w-1.6)]);b.mouth(.3+.1*math.sin(2*w))
    grip(b,T,-a*.18+p[0][0],-a*.18+p[1][0],L*.18+p[2][0],L*.18+p[3][0],[x[1] for x in p])
@act('drop',hz=30)
def drop(b,t):
    a,L=b.r.arm,b.r.hip;T=b.r.top-L;k=E(t,0,.34);low=pick(b.r,human=23,hollow=27,crawler=30,watcher=40,porter=45,small=13)
    b.pelvis((0,CEIL-GAP[b.r.key]+(low-CEIL+GAP[b.r.key])*E(t,.05,.42),T*.5*(1-k)),(90+38*k+3*math.sin(t*40),0,0))
    b.set('waist',[-16*k,0,0]);b.set('neck',[7-45*k,0,6]);b.set('head',[5-48*k,0,12+16*k]);b.mouth(.12+.8*E(t,.06,.22))
    sh=b.at('body',(0,b.r.top,0))
    for i,(k_,s) in enumerate(SIDE):
        on=V(s*(b.r.wide+a*.55),CEIL-b.r.palm,-T*.5-a*(.42 if i==0 else -.05));fly=sh+V(s*(b.r.wide*.7+a*.62),-a*.2+a*.12*i,-a*.62)
        b.hand(k_,mix(on,fly,E(t,.0,.2+.05*i)),(s*1,mix(-1.1,.7,k),.4),(s*.5,mix(.1,-.5,k),-.8))
        ff=V(s*(b.r.stance+L*.62),CEIL-.4,T*.5+L*(.42 if i==0 else -.12));tail=b.at('root',(0,L,0))+V(s*(b.r.stance+L*.34),L*(.42+.22*i),L*(.72-.3*i))
        b.foot(k_,mix(ff,tail,E(t,.03+.05*i,.28)),(s*1,mix(-1.1,-.4,k),-.6))
@act('peek_down',5.2)
def peek_down(b,t):
    a,L=b.r.arm,b.r.hip;w=t*1.3;d=pick(b.r,porter=12.5,crawler=10.5,else_=min(L*.86,9.5));k=S(t,(0,0.),(.5,.12),(1.7,.93),(2.1,1.),(5.2,1.))
    over=3.5*math.sin((t-1.6)*4.2)*math.exp(-max(0,t-1.6)*1.1) if t>1.2 else 0
    h0=pick(b.r,crawler=7.5,porter=7,else_=5);b.pelvis((0,CEIL-h0-(d-h0)*k,2-2*k),(-84*(1-k)+over+1.6*math.sin(w),0,180))
    b.set('waist',[-9*k+3*math.sin(w-.7),0,3*math.sin(w*.7)]);b.set('neck',[-6*k,0,0])
    feet(b,wide=2.1,z=(-2,-4),y=(CEIL-.3,CEIL-.3),knee=.8)
    for k_,s in SIDE:b.a.pop('leg_'+k_);b.a.pop('shin_'+k_);b.foot(k_,(-s*(b.r.stance*1.6+L*.12),CEIL-.3,-1.5-3*(s>0)),(-s*.8,-.4,-1),on='ceiling')
    # The right hand holds the edge, the left one hangs and feels the air.
    b.hand('r',(b.r.wide+a*.35,CEIL-b.r.palm-(CEIL*0),-a*.12) if a>12 else b.at('arm_r',b.r.pivot['arm_r'])+V(a*.55,a*.5,-a*.3),(1,-.3,-.4),(.2,.5,-.8),on='ceiling')
    f=E(t,1.2,2.6);sh=b.at('arm_l',b.r.pivot['arm_l']);b.hand('l',sh+V(-a*(.25+.05*math.sin(w*1.7)),mix(-a*.25,-a*(.3+.1*math.sin(w)),f),-a*(.45+.42*f)),(-1,.2,.3),(-.1,-.5-.3*math.sin(w*2.3),-1),on=None)
    # Upside down first. Then the face alone turns the right way up.
    r=S(t,(0,0.),(2.6,0.),(2.72,34.),(3.3,38.),(3.42,92.),(3.9,97.),(4.1,158.),(4.6,168.),(5.2,170.))
    b.stare((0,-.1,-1),180-r,far=True);b.mouth(.1+.55*E(t,4.,4.5),smile=E(t,2.6,4.))

# ── walls ────────────────────────────────────────────────────────────────
WALL=-8.
@act('wall',1.,True,update='pace')
def wall(b,t):
    a,L=b.r.arm,b.r.hip;m=PACE[b.r.key];A=38.4/m*.62;w=6.2832*t;p=scuttle(b,t,A,min(a,L)*.3);off=pick(b.r,human=6.,hollow=7.5,crawler=9.5,watcher=11,porter=12,small=4.2)
    b.pelvis((1.1*math.sin(w),L+.6*math.cos(2*w),WALL+off),(3,0,7*math.sin(w)));b.set('waist',[3,0,-11*math.sin(w-.4)])
    for (k,s),(z,l) in zip(SIDE,p[:2]):b.hand(k,(s*(b.r.wide+a*.42),b.r.top+a*.34-z,WALL+b.r.palm+l),(s*1,-.25,1.1),(s*.35,.9,-.15),on='wall')
    for (k,s),(z,l) in zip(SIDE,p[2:]):b.foot(k,(s*(b.r.stance+L*.55),L*.42-z,WALL+.4+l),(s*1,.5,1.),on='wall')
    b.set('neck',[-14,0,6*math.sin(w-1)]);b.set('head',[-6,0,13*math.sin(w-1.7)]);b.mouth(.22+.08*math.sin(2*w))
@act('climb',1.,True,update='pace')
def climb(b,t):
    a,L=b.r.arm,b.r.hip;m=PACE[b.r.key];A=38.4/m*.56;w=6.2832*t;p=scuttle(b,t,A,min(a,L)*.34,(0,.5,.5,.0),.6);off=pick(b.r,human=5.6,hollow=7,crawler=8.5,watcher=9.5,porter=10.5,small=4.)
    b.pelvis((.9*math.sin(w),L*.97+.8*math.sin(2*w),WALL+off),(2,5*math.sin(w),4*math.sin(w)));b.set('waist',[9,-6*math.sin(w),-6*math.sin(w-.4)])
    for (k,s),(z,l) in zip(SIDE,p[:2]):b.hand(k,(s*(b.r.wide+a*.12),b.r.top+a*.5-z,WALL+b.r.palm+l),(s*.9,-.6,.8),(s*.1,1,-.2),on='wall')
    for (k,s),(z,l) in zip(SIDE,p[2:]):b.foot(k,(s*(b.r.stance+L*.14),L*.36-z,WALL+.6+l),(s*.7,.6,-.3),on='wall')
    b.set('neck',[-24,0,4*math.sin(w-1)]);b.set('head',[-22+4*math.sin(2*w),0,5*math.sin(w-1.5)])
def lies(b,t,back,y):
    a,L=b.r.arm,b.r.hip;T=b.r.top-L;A=38.4/PACE[b.r.key]*.62;w=6.2832*t;p=scuttle(b,t,A,min(1.6,a*.12))
    b.pelvis((.8*math.sin(w),y,T*.5),(90,0,0));b.a['root']['rotation'][2]+=7*math.sin(w);b.set('waist',[-b.r.rest['body'][0],0,-9*math.sin(w-.5)])
    b.set('neck',[-back*.6,0,5*math.sin(w-1)]);b.set('head',[-back*.4,0,9*math.sin(w-1.6)]);b.mouth(.2+.08*math.sin(2*w))
    q=b.r.wide+a*.36
    for (k,s),(z,l) in zip(SIDE,p[:2]):b.hand(k,(s*q,b.r.palm+l,-T*.5-a*.34+z),(s*1,pick(b.r,porter=-.12,else_=.12),.5),(s*.3,-.1,-1))
    for (k,s),(z,l) in zip(SIDE,p[2:]):b.foot(k,(s*(b.r.stance+L*.4),.4+l*.6,T*.5+L*.52+z*.7),(s*1,.1,-.2))
low_={};TRUNK=('body','head','jaw','neck','waist')
@act('belly',1.,True,update='pace')
def belly(b,t):
    """One block of height for the whole of him. The chest is on the floor, the elbows are aside, the face looks out from under the brow."""
    k=b.r.key
    if k not in low_:
        best=99
        for back in range(66,-40,-6):
            q=Body(b.r);lies(q,.0,back,9.);y=9.4-q.box(only=TRUNK)[0][1];top=0
            for i in range(8):q=Body(b.r);lies(q,i/8,back,y);top=max(top,q.box()[1][1])
            if top<best-.3:best=top;low_[k]=(back,y)
            if top<15.6:break
    lies(b,t,*low_[k])
@act('climb_over')
def climb_over(b,t):
    """The chest falls over the edge, then a knee, then everything else. In the first 0.8 s the entity goes one block up and one block ahead,
    so the edge travels back under him: hands and feet are nailed to it, not to the entity."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;q=min(1,t/.8);ey,ez=16*(1-q),-8+16*q
    p=S(t,(0,12.),(.3,58.),(.55,64.),(.8,46.),(1,16.));y=S(t,(0,L*.96),(.3,max(L*.92,9.)),(.55,L*.72),(.8,L*.76),(1,L*.94))
    b.pelvis((S(t,(0,0.),(.4,1.4),(.7,-1.),(1,0.)),y,S(t,(0,1.),(.35,0.),(.7,1.5),(1,0.))),(p*.42,0,S(t,(0,0.),(.35,-8.),(.65,7.),(1,0.))));b.set('waist',[p*.62-r.rest['body'][0],0,S(t,(0,0.),(.4,11.),(.7,-8.),(1,0.))])
    for i,(k,s) in enumerate(SIDE):
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);d=.08*i;edge=V(s*(r.wide+2+a*.08),ey+r.palm,ez-2-a*.12-2*i);end=sh+V(s*2.5,-a*.88,-a*.28)
        n=np.linalg.norm(edge-sh);edge=edge if n<a else sh+(edge-sh)*(a/n*.99);b.hand(k,mix(edge,end,E(t,.6+d,.88+d)),(s*1,.5,.7),(s*.25,-.2,-1))
        # On the wall, over the edge, on the roof.
        j=.2*i;w=V(s*(r.stance+1),ey-L*.8-6+5*i,ez+1);on=V(s*(r.stance+L*.2*(1-E(t,.75,1))),max(0,ey),(-2+4*i)-16*(1-q));up=E(t,.22+j,.46+j)
        f=mix(w,on,up)+V(s*L*.25,L*.35,0)*math.sin(math.pi*up);hp=b.at('leg_'+k,r.pivot['leg_'+k]);n=np.linalg.norm(f-hp);f=f if n<L else hp+(f-hp)*(L/n*.99)
        b.foot(k,f,(s*(1-.7*E(t,.6,.95)),.4,-1),on=None)
    b.set('neck',[-14-18*E(t,.1,.4)+20*E(t,.8,1),0,0]);b.stare((0,-.1,-1),S(t,(0,-10.),(.45,-26.),(.7,22.),(1,4.)).item(),far=True);b.mouth(.35*(1-E(t,.8,1)))

# ── running and stalking ─────────────────────────────────────────────────
def run(b,t,lean,arms,cad,hop,crouch=.93,drive=1.,roll=6.):
    """Two legs. t is the part of a cycle, both halves alike except for a limp."""
    r=b.r;L=r.hip;A=38.4/cad*.36/2;w=6.2832*t;bob=-hop*math.cos(2*w+.6)
    b.pelvis((.8*math.sin(w+.6),L*crouch+bob,2.2),(lean*.38,-7*math.sin(w),2.4*math.cos(w)))
    b.set('waist',[lean*.62-r.rest['body'][0]+3.*math.cos(2*w+.2),13*math.sin(w-.25),roll*math.sin(w+.2)])
    for i,(k,s) in enumerate(SIDE):
        u=(t+.5*i)%1;st=.36
        if u<st:z=-A+2*A*u/st;y=0.
        else:
            v=(u-st)/(1-st);z=S(v,(0,A),(.22,A+L*.34),(.6,-L*.18*drive),(.86,-A-L*.2),(1,-A));y=S(v,(0,0.),(.2,L*.36),(.45,L*.5),(.75,L*.27*drive),(1,0.))
        b.foot(k,(s*r.stance*.85,y,z),(s*.12,.15,-1))
RUSH=dict(human=1.05,hollow=1.2,watcher=.82,porter=.72,crawler=.85,small=2.,tall=.46)
@act('rush',2.,True,update='cadence')
def rush(b,t):
    """Straight at the player. The body runs, the face does not move: it looks. Two cycles, so the jerks of the head do not repeat with the step."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t;jerk=lambda at,s:s*(hit(t,at,.22,.04)+(hit(t,at+2,.22,.04)))
    if r.key=='crawler':return gallop(b,t)
    lean=pick(r,human=24,hollow=26,watcher=43,porter=38,small=22,tall=46);run(b,t,lean,0,RUSH[r.key],L*(.045 if r.key=='tall' else .075),.9,1.1 if not r.human else 1.)
    sh=[b.at('arm_'+k,r.pivot['arm_'+k]) for k,_ in SIDE]
    for i,(k,s) in enumerate(SIDE):
        # Each hand grabs the air and is pulled back for another try, a little behind the leg.
        q=math.sin(w-.7+math.pi*i);reach=a*(.8+.15*q);h=a*(.1+.16*math.cos(w-.7+math.pi*i))
        b.hand(k,sh[i]+V(s*a*(.14-.1*q)+jerk(.55,1.2),h,-reach),(s*1,-.55,.35),(s*-.1,-.35-.35*q,-1))
    b.set('neck',[-lean*.45,4*math.sin(w),-5*math.sin(w)])
    b.stare((.02*math.sin(w),-.06,-1),9+5*math.sin(w*.5)+jerk(.62,-34)+jerk(.74,26)+jerk(1.45,30)+jerk(1.6,-16),far=True)
    b.mouth(.62+.16*math.sin(2*w-.8),.62)
def gallop(b,t):
    """The crawling one does not get up. Hands far ahead, then the legs overtake them."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t;T=r.top-L;flex=math.sin(w)
    b.pelvis((.6*math.sin(w*.5),L*.72+1.7*math.cos(w+.4),T*.55),(66+11*math.sin(w+.6),0,4*math.sin(w*.5)));b.set('waist',[14+16*math.sin(w-.5),5*math.sin(w*.5),0])
    sh=b.at('body',(0,r.top,0));hp=b.at('root',(0,L,0));A=38.4/RUSH['crawler']*.34/2
    for i,(k,s) in enumerate(SIDE):
        u=(t+.1*i)%1;z,y=step(u,A,a*.42,.36);b.hand(k,(s*(r.wide+a*.2),r.palm+y,sh[2]-a*.2+z*1.25),(s*1,.75,.7),(s*.2,-.15+(y>0)*-.5,-1))
        u=(t+.52+.12*i)%1;z,y=step(u,A,L*.5,.36);b.foot(k,(s*(r.stance+L*.24),y,hp[2]-L*.12+z*1.2),(s*.8,.6,-1))
    b.set('neck',[-30-8*math.sin(w-.5),0,0]);b.stare((0,.02,-1),10*math.sin(w*.5)+30*(hit(t,.6,.25,.04)-hit(t,1.4,.25,.04)),far=True);b.mouth(.75+.15*math.sin(w))
@act('run',1.,True,only=['human'],update='cadence')
def run_human(b,t):
    """The run of the player, only the weight and the late hands tell that it is not him."""
    a=b.r.arm;w=6.2832*t;run(b,t,13,0,RUSH['human'],.8,.94,1.,4.)
    sh=[b.at('arm_'+k,b.r.pivot['arm_'+k]) for k,_ in SIDE]
    for i,(k,s) in enumerate(SIDE):
        q=math.sin(w-.35+math.pi*i);b.hand(k,sh[i]+V(s*(1.2-.9*max(0,q)),-a*(.72-.3*max(0,q)-.12*max(0,-q)),-a*(.12+.52*q)),(s*.4,-.3,1))
    b.set('neck',[-6,0,0]);b.stare((.03*math.sin(w-.8),-.02,-1),2.4*math.sin(w-.9),far=True)
@act('run',1.,True,only=['watcher','crawler','hollow','porter','small','tall'],update='cadence')
def run_beast(b,t):
    """Too long for a run: the trunk hangs forward, the hands fly behind."""
    r=b.r;a=r.arm;w=6.2832*t;lean=pick(r,hollow=22,small=14,else_=33);run(b,t,lean,0,RUSH[r.key],r.hip*.07,.9,1.05,8.)
    sh=[b.at('arm_'+k,r.pivot['arm_'+k]) for k,_ in SIDE]
    for i,(k,s) in enumerate(SIDE):
        q=math.sin(w-.9+math.pi*i);b.hand(k,sh[i]+V(s*a*(.26+.06*q),-a*(.72-.1*q),a*(.34-.44*q)),(s*1,.1,.6),(s*.2,-.8,.35+.4*q))
    b.set('neck',[-lean*.4,0,-5*math.sin(w)]);b.stare((.05*math.sin(w-1),-.05,-1),9*math.sin(w-1.1),far=True);b.mouth(.34+.12*math.sin(2*w-1))
STALK=dict(human=1.55,hollow=1.6,crawler=1.3,watcher=1.05,porter=.95,small=3.1,tall=.52)
@act('stalk',1.,True,update='stalk')
def stalk(b,t):
    """One leg goes up very high and hangs there. Only then does the weight move on. The head stays level like that of a bird."""
    r=b.r;a,L=r.arm,r.hip;A=38.4/STALK[r.key]*.66/2;w=6.2832*t;st=.66
    side=S(t%1,(0,-.4),(.18,-1.),(.44,-.8),(.62,.4),(.68,1.),(.94,.8),(1,-.4));y=L*(.8-.05*math.cos(2*w+.9))
    lean=pick(r,human=24,hollow=26,crawler=40,watcher=38,porter=34,small=22,tall=34);peck=S((t*2)%1,(0,0.),(.55,-4.5),(.78,5.),(1,0.))
    b.pelvis((side*r.stance*.72,y,2.),(lean*.3,side*-6,side*-3.));b.set('waist',[lean*.75-r.rest['body'][0]+peck,side*8,side*5])
    for i,(k,s) in enumerate(SIDE):
        u=(t+.5*i)%1
        if u<st:z=-A+2*A*u/st;h=0.
        else:v=(u-st)/(1-st);z=S(v,(0,A),(.3,A*.75),(.62,-A*.75),(.8,-A*1.08),(1,-A));h=L*S(v,(0,0.),(.3,.5),(.6,.62),(.8,.26),(1,0.))
        b.foot(k,(s*r.stance*1.05,h,z),(s*.35,.35,-1))
    sh=[b.at('arm_'+k,r.pivot['arm_'+k]) for k,_ in SIDE]
    for i,(k,s) in enumerate(SIDE):
        q=math.sin(w-.8+math.pi*i);b.hand(k,sh[i]+V(s*a*.12,-a*(.36+.05*q),-a*(.42+.13*q)),(s*1,.15,1),(s*-.05,-1,-.25+.2*math.sin(2*w+i)))
    b.set('neck',[-lean*.5-peck*.5,0,-side*3]);b.stare((side*-.05,-.03,-1),side*-4+7,far=True)
@act('jump',.8,hz=24)
def jump(b,t):
    """Over an obstacle: gathers himself, folds in the air, stretches the legs for the ground."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;tuck=S(t,(0,0.),(.1,-.2),(.3,1.),(.46,1.),(.66,.25),(.8,.15));c=S(t,(0,.35),(.07,.55),(.16,0.),(.8,0.))
    p=S(t,(0,20.),(.08,34.),(.22,30.),(.42,38.),(.66,6.),(.8,2.));b.pelvis((0,L*(1-.35*c),1),(p*.5,0,0));b.set('waist',[p*.6-r.rest['body'][0]+18*tuck,0,0])
    hp=b.at('root',(0,L,0))
    for i,(k,s) in enumerate(SIDE):
        off=.05*i;q=S(t-off,(0,0.),(.1,0.),(.32,1.),(.48,1.),(.66,0.));go=E(t-off,.46,.68)
        b.foot(k,mix(mix(hp+V(s*r.stance,-L*(1-.35*c)+.1,L*(.0+.5*E(t,.08,.18))),hp+V(s*(r.stance+L*.14),-L*.4,-L*.42+L*.2*i),q),hp+V(s*r.stance*1.1,-L*.86,-L*(.46-.22*i)),go),(s*.3,.5,-1))
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);b.hand(k,sh+S(t-off,(0,[s*a*.2,-a*.5,a*.6]),(.12,[s*a*.2,-a*.4,a*.66]),(.21,[s*a*.26,-a*.8,-a*.1]),(.31,[s*a*.35,a*.35,-a*.6]),(.5,[s*a*.5,a*.1,-a*.55]),(.72,[s*a*.6,-a*.25,-a*.4])),None,(s*.3,-.3,-1))
    b.set('neck',[-p*.4-10*tuck,0,0]);b.stare((0,-.12,-1),6,far=True);b.mouth(.3*tuck)

# ── leaps and falls ──────────────────────────────────────────────────────
@act('leap',hz=24)
def leap(b,t):
    """Hands go far back and come down from above."""
    r=b.r;a,L=r.arm,r.hip;p=S(t,(0,26.),(.07,40.),(.24,62.),(.42,58.),(.6,44.),(.8,34.));c=S(t,(0,.4),(.06,.5),(.15,0.),(.55,0.),(.8,.12))
    b.pelvis((0,L*(1-.4*c)+3*E(t,.1,.3),2),(p*.62,0,-6*E(t,.1,.3)));b.set('waist',[S(t,(0,10.),(.08,26.),(.24,-20.),(.36,-14.),(.5,26.),(.8,22.)),S(t,(0,0.),(.22,-16.),(.46,12.),(.8,4.)),0])
    hp=b.at('root',(0,L,0))
    for i,(k,s) in enumerate(SIDE):
        o=.035*i;back=hp+V(s*(r.stance+1.5),-L*(.55-.2*i),L*(.72-.1*i));pre=hp+V(s*(r.stance+1),-L*(1-.4*c)+.2,L*(.1+.3*i));fwd=hp+V(s*(r.stance+2),-L*.8,-L*(.1-.24*i))
        b.foot(k,mix(mix(pre,back,E(t,.06,.2+o)),fwd,E(t,.42+o,.74)),(s*.4,.2,-1))
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);W=S(t-o,(0,[s*a*.3,-a*.55,a*.5]),(.1,[s*a*.4,-a*.1,a*.75]),(.26,[s*a*.62,a*.7,a*.12]),(.36,[s*a*.5,a*.72,-a*.3]),(.47,[s*a*.24,a*.05,-a*.95]),(.8,[s*a*.2,-a*.3,-a*.88]))
        b.hand(k,sh+W,(s*1,.1,.6),(s*.1,S(t,(.2,.8),(.45,-.6)).item(),-1))
    b.set('neck',[-p*.5,0,0]);b.stare((0,-.12,-1),S(t,(0,0.),(.24,-14.),(.5,16.),(.8,10.)).item(),far=True);b.mouth(S(t,(0,.1),(.18,.35),(.36,1.),(.8,.85)).item(),.8)
def fours(b,hips,sh,z=0.,twist=0.,roll=0.,spread=.32,back=.4,hands=None,lift=((0,0,0),(0,0,0)),knees=.9):
    """Down on hands and feet: heights of the hips and of the shoulders are given."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;p=math.degrees(math.acos(max(-.99,min(1,(sh-hips)/T))));b.pelvis((0,hips,z),(p*.55,twist,0));b.set('waist',[p*.45-r.rest['body'][0],0,roll])
    s0=b.at('body',(0,r.top,0))
    for i,(k,s) in enumerate(SIDE):
        g=V(s*(r.wide+a*spread),r.palm,s0[2]-a*(.16+.14*i)) if hands is None else V(*hands[i]);b.hand(k,g+V(*lift[i]),(s*1,.8,.8),(s*.35,-.12,-1))
        b.foot(k,(s*(r.stance+L*.4),0,z+L*(-.18+back*i)),(s*knees,.5,-1))
LOW=dict(human=(.5,8.4),hollow=(.52,11.),crawler=(.55,15.),watcher=(.5,16.),porter=(.46,20.),small=(.55,5.6),tall=(.36,27.))
@act('land',hz=24)
def land(b,t):
    """All the weight comes down at once. The face goes up last of all."""
    r=b.r;h,s=LOW[r.key];L=r.hip;hips=L*S(t,(0,1.05),(.07,.8),(.13,h-.12),(.24,h+.05),(.36,h),(1.3,h+.04));sh=S(t,(0,r.top*.86),(.07,s*1.25),(.13,s*.72),(.25,s*1.08),(.4,s*.98),(1.3,s*1.12))
    k=1-E(t,0,.07);fours(b,hips,sh,z=3.,twist=S(t,(0,8.),(.13,-7.),(.4,-3.),(1.3,2.)),roll=S(t,(0,0.),(.14,7.),(.35,0.),(1.3,-3.)),lift=((-2*k,7*k,2*k),(2*k,10*k,-2*k)))
    up=S(t,(0,.4),(.12,-.1),(.2,-.18),(.5,0.),(1.02,1.),(1.3,1.));b.set('neck',[S(t,(0,-10.),(.14,34.),(.5,26.),(1.05,-24.),(1.3,-24.)),0,0]);b.stare((0,mix(-1.1,-.02,up),-1),S(t,(0,0.),(.14,16.),(.55,20.),(.8,-24.),(1.3,-30.)).item(),far=True)
    b.mouth(S(t,(0,.8),(.14,.15),(.7,.1),(1.05,.6),(1.3,.45)).item())

# ── hands on the player ──────────────────────────────────────────────────
# Height of the shoulders over a head that is 26 pixels above the floor, and how far they are.
OVER=dict(human=(21.6,-7.3,.95),hollow=(20.4,-4.2,.95),crawler=(25,-1.5,.92),watcher=(29,1.5,.9),porter=(31.5,4.5,.9),small=(11.2,-5.,.95))
HEAD=V(0,26.25,-16)
def loom(b,y,z,hips,x=0.,twist=0.,roll=0.,step_=(-3,3)):
    b.shoulders(y,z,b.r.hip*hips,x,twist,roll);p=b.at('root',(0,b.r.hip,0))[2];feet(b,z=(p+step_[0]*b.r.hip/12,p+step_[1]*b.r.hip/12),wide=1.15)
def clamp(b,at,squeeze=1.,angle=0.,tilt=0.):
    """Palms on both sides of a head. squeeze 1 — touching, 0 — crushed. angle turns the grip around the neck."""
    for k,s in SIDE:
        w=(4.1*squeeze+.5+(0 if b.r.human else 1.4)+(1.7 if b.r.human else 0));p=turn(V(s*w,s*tilt,(.8 if b.r.human else 3.4)),angle);b.hand(k,at+p,(s*1,.25,.5),turn(V(s*-.32,.14*s*tilt,-1),angle))
def face(b,to,roll=0.):b.stare(to,roll)
def over(b,to,roll=0.):
    """Looks down at a face that lies right under him. Without this the head would turn over when it passes the vertical."""
    d=V(0,-1,-.14)
    for _ in range(3):b.stare(d,roll,(0,1,-1),True);d=V(*to)-b.at('head',b.r.skull);d[2]=min(d[2],-.12*abs(d[1]))
    b.stare(d,roll,(0,1,-1),True)
@act('grab',hz=24,only=BIG)
def grab(b,t):
    """The end of a run: the hands get there first, the body arrives after them."""
    r=b.r;y,z,h=OVER[r.key];k=E(t,.0,.3);loom(b,mix(y-1.5,y,k)+1.2*hit(t,.31,.3),mix(z+3,z,k)-1.5*hit(t,.26,.2,.12),h-.05*hit(t,.31,.4),twist=S(t,(0,-12.),(.24,7.),(.5,0.)),roll=S(t,(0,5.),(.3,-3.),(.55,0.)),step_=S(t,(0,[-7,6]),(.3,[-3,3])))
    o=1-E(t,.03,.2);q=1-E(t,.12,.27)
    for i,(k_,s) in enumerate(SIDE):
        w=(4.6+(1.7 if r.human else 1.4));p=HEAD+V(s*w,0,.8 if r.human else 3.4);open_=V(s*(5.5*q+2*o),2.5*q-(1.5*o if i else -2*o),2.5*o);b.hand(k_,p+open_-V(s*1.0,0,0)*hit(t,.28,.25),(s*1,.25,.5),(s*(-.32+.9*q),.2*q,-1))
    b.set('neck',[-14,0,0]);face(b,HEAD,S(t,(0,-14.),(.27,10.),(.7,4.)).item());b.mouth(S(t,(0,.75),(.22,.95),(.7,.25)).item(),.7)
JERKS=(.5,1.05,1.55)
@act('crush',hz=24,only=BIG)
def crush(b,t):
    """Three jerks, each stronger. Before the last one he stops and looks. Then it is over, and he is surprised how small it became."""
    r=b.r;y,z,h=OVER[r.key];j=sum(hit(t,a,.34,.05)*(.55+.25*i) for i,a in enumerate(JERKS));last=hit(t,2.2,.5,.05);pre=E(t,1.75,2.1)*(1-E(t,2.12,2.2));rest=E(t,2.45,2.95)
    tr=(.5*math.sin(t*83)+.4*math.sin(t*61))*(.35*j+pre*.9+last*.8)
    loom(b,y+.8*pre-1.4*last-.6*j+rest*1.,z-.7*j+1.*pre-1.6*last+2.5*rest,h-.03*j-.06*last,x=.25*tr,twist=3*tr+4*j,roll=2.5*tr)
    q=S(t,(0,1.),(.46,1.),(.52,.9),(1.01,.92),(1.07,.8),(1.51,.83),(1.57,.7),(2.12,.74),(2.2,.36),(2.4,.34),(2.6,.42),(3,.9));down=S(t,(0,0.),(2.12,0.),(2.2,-1.6),(2.6,-1.8),(3,-4.))
    clamp(b,HEAD+V(.25*tr,.4*pre+down-.25*j,0),q,tilt=1.6*pre-1.2*last)
    b.set('neck',[-14+7*pre-9*last,0,0]);face(b,HEAD+V(0,0,0),(4+9*E(t,.6,.75)-20*E(t,1.7,2.05)+16*last+34*rest+6*tr))
    b.mouth(.25+.2*j+.3*pre+.6*last-.2*rest,.5+.4*last)
BACK=V(0,26.25,-12)
@act('neck',hz=24,only=BIG)
def neck(b,t):
    """From behind. First almost gently."""
    r=b.r;y,z,h=OVER[r.key];z+=pick(r,human=2.2,else_=4.);y+=pick(r,human=.4,else_=1.5);a=S(t,(0,0.),(.5,0.),(1.1,-17.),(1.44,-24.),(1.5,96.),(1.6,88.),(2.4,80.)).item();rel=E(t,1.66,2.2);tr=math.sin(t*70)*E(t,1.15,1.4)*(1-E(t,1.44,1.5))
    loom(b,y+.6*rel+.4*hit(t,1.5,.3),z+2*rel,h,twist=-a*.16+tr,roll=S(t,(0,0.),(1.1,-4.),(1.5,7.),(2.4,2.)),step_=(-2,4))
    on=E(t,.05,.38);c=BACK+V(0,S(t,(0,0.),(1.44,0.),(1.5,.6),(1.7,0.)),0)
    # One palm under the chin, the other on the crown.
    chin=c+turn(V(-3.2,-3.2,-3.4 if not r.human else -2.4),a);top=c+turn(V(3.6,3.2,1.8),a);free=[V(-r.wide-3,y-3,-10),V(r.wide+3,y+2,-10)]
    for i,((k,s),g) in enumerate(zip(SIDE,(chin,top))):
        w=mix(mix(free[i],g,on),g+V(s*(4+2*i),3-5*i,5),rel);b.hand(k,w,(s*1,.1 if i==0 else .6,.3),turn(V(.9 if i==0 else -.5,.3 if i==0 else -.2,-.7),a*(1-rel)))
    b.set('neck',[-8,0,0]);b.stare(c+V(0,1,0) if r.key!='human' else c+V(4,2,-2),S(t,(0,0.),(1.1,17.),(1.42,24.),(1.52,-22.),(2.4,-30.)).item());b.mouth(S(t,(0,.05),(1.4,.1),(1.52,.55),(2.4,.2)).item(),.7,smile=E(t,.6,1.3))
@act('maul',hz=24)
def maul(b,t):
    """Knocks down, sits on top and beats with both hands in turn."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;h,s0=LOW[r.key];blows=[(.62,0),(.86,1),(1.08,0),(1.28,1),(1.5,0),(1.62,1)];j=sum(hit(t,x,.2,.05) for x,_ in blows)
    on=S(t,(0,0.),(.1,-.1),(.34,1.),(2.6,1.));calm=E(t,1.85,2.3)
    hips=mix(L*.92,pick(r,porter=12.,watcher=9.7,crawler=9.7,else_=8.2),on)+2.6*math.sin(math.pi*E(t,.08,.34));sh=mix(OVER[r.key][0],min(r.arm*1.02+3,hips+T*.86),on)-1.8*j-3.*calm
    ax=sum((1 if i else -1)*(hit(t,x,.22,.05)-.9*(math.sin(math.pi*E(t,x-.2,x-.05)) if x-.2<t<x-.05 else 0)) for x,i in blows)
    zz=mix(OVER[r.key][1],-19,on);b.shoulders(sh,zz,hips);b.set('neck',[8,0,0]);zz+=(-26-b.at('head',r.skull)[2])*on;b.shoulders(sh,zz,hips,twist=11*ax,roll=5*ax)
    p=b.at('root',(0,L,0))
    for i,(k,s) in enumerate(SIDE):
        b.foot(k,mix(V(s*r.stance,0,p[2]-3+6*i),V(s*(r.stance+4+L*.12),0,p[2]+(1.5 if L<14 else -2)+3*i),on)+V(0,4*math.sin(math.pi*E(t,.1,.34)),0),(s*1,.5,-1))
        shp=b.at('arm_'+k,r.pivot['arm_'+k]);mine=[x for x,q in blows if q==i];up=max([E(t,x-.22,x-.07)*(1-E(t,x-.055,x)) for x in mine]+[0]);down=max([E(t,x-.055,x)*(1-E(t,x+.06,x+.2)) for x in mine]+[0])
        chest=V(s*2.4,6.2 if r.human else 7.2,-26.5);ready=shp+V(s*a*.42,a*.05,-a*.5);high=shp+V(s*a*.36,a*.78,a*.22);reach=mix(HEAD+V(s*5,-3,2),V(s*4,9,-22),E(t,.12,.34))
        g=mix(mix(ready,high,up),chest,down);g=mix(mix(reach,g,E(t,.36,.46)),V(s*6.5,r.palm,-27),calm);b.hand(k,g,(s*1,.3,.7),mix(V(s*-.1,.2-1.2*down,-1),V(s*.4,-.1,-1),calm))
    b.a.pop('neck',None);b.set('neck',[mix(-14,8,on),0,0]);over(b,mix(HEAD,V(0,4,-28),on),S(t,(0,0.),(.3,10.),(1.8,-6.),(2.2,26.),(2.6,30.)).item()+9*ax);b.mouth(min(1,.45+.5*j)*(1-.5*calm),.7)
HOLD=V(-3,11,5)
@act('pull',1.,True,update='stalk',only=BIG)
def pull(b,t):
    """Goes away and does not look back. The hand behind him holds an ankle."""
    r=b.r;a,L=r.arm,r.hip;A=38.4/STALK[r.key]*.62/2;w=6.2832*t;lean=pick(r,human=21,hollow=20,crawler=32,watcher=40,porter=42);tug=math.sin(2*w-.6)
    b.pelvis((.9*math.sin(w),L*(.86-.03*math.cos(2*w)),0),(lean*.4,9+4*math.sin(w),0));b.set('waist',[lean*.7-r.rest['body'][0]+2.5*tug,20+3*math.sin(w),9])
    for i,(k,s) in enumerate(SIDE):z,y=step(t+.5*i,A,L*.17,.62);b.foot(k,(s*r.stance*1.1,y,z+(1.5 if i else 0)),(s*.3,.1,-1))
    b.hand('r',HOLD+V(0,.6*tug,.3*tug),(-1,.1,.4),(.2,-.6,.9));sh=b.at('arm_l',r.pivot['arm_l']);b.hand('l',sh+V(a*.22,-a*.8,-a*(.28+.16*math.sin(w))),(1,0,.7),(.1,-1,-.3))
    b.set('neck',[-lean*.2,-14,0]);b.stare((-.2+.05*math.sin(w),-.22,-1),13+3*math.sin(w-1),far=True)
@act('reach_up',8.)
def reach_up(b,t):
    """The floor lets a hand through, then the rest as far as the waist."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;out=S(t,(0,-T-a-14),(.35,-T-a*.55),(.62,-T-a*.4),(1.05,-T*.45),(1.25,-T*.3),(8,-T*.24));w=6.2832*t/2.3
    g=E(t,1.3,1.8);lunge=max(0,math.sin(w))**3*g;b.pelvis((0,out+1.6*lunge,1),(0,0,0));b.set('waist',[S(t,(0,0.),(.9,8.),(1.3,26.))-r.rest['body'][0]+13*lunge,-9*math.sin(w)*g,6*math.sin(w-.8)*g])
    for k,s in SIDE:b.set('leg_'+k,[14*s,0,3*s]);b.set('shin_'+k,[24,0,0])
    sh=[b.at('arm_'+k,r.pivot['arm_'+k]) for k,_ in SIDE]
    for i,(k,s) in enumerate(SIDE):
        up=sh[i]+V(s*1.,a*.97,-a*.1);pl=V(s*(r.wide+a*.3),r.palm,-a*.42);o=.18*i;g0=mix(up,pl,E(t,.5+o,.66+o))
        # The left hand holds the edge, the right one feels for an ankle and closes.
        if i==0:q=math.sin(w-.5);g0=mix(g0,V(-3+a*.42*math.sin(w*.5+.6),r.palm+2.5+a*.12*(1-lunge),-a*(.55+.38*lunge)-2),g)
        b.hand(k,g0,(s*1,.9,.6),(s*.2,mix(1,-.2,E(t,.5+o,.66+o)),-1))
    b.set('neck',[S(t,(0,20.),(.9,24.),(1.35,-20.)),0,0]);b.stare((0,S(t,(0,-1.),(.95,-.9),(1.4,.62)),-1),(16*math.sin(w*.5)*g+20*hit(t,3.4,.4)-24*hit(t,6.1,.4)),far=True);b.mouth(S(t,(0,0.),(1.1,.1),(1.5,.8)).item()*(.7+.3*lunge))

# ── three more ways ──────────────────────────────────────────────────────
# Out of the ceiling, head first. The script lifts both to the ceiling, then the pose takes the whole body into it.
def swallow(t):return 34*E(t,2.5,2.92)
YANK=(.3,1.05,1.7,2.5)
@act('hoist',hz=24,only=BIG)
def hoist(b,t):
    """The victim stands right under him, face to face, only his face is upside down. Later it is not."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;up=swallow(t);c=V(0,26.25+up,0);j=sum(hit(t,x,.3,.05) for x in YANK);tr=math.sin(t*79)*(.25+.6*j)*E(t,.3,.4)
    d=r.skull[1]-r.top;ys=c[1]+min(d+pick(r,human=3.4,else_=4.),a*.75+3)+1.2*j-3.*(1-E(t,0,.26));zs=pick(r,human=7.4,hollow=9.5,else_=8.4)
    b.pelvis((.4*tr,ys+T,zs),(0,0,180+4*math.sin(t*2.6)));b.set('waist',[-r.rest['body'][0]+3*j,0,2*tr])
    o=1-E(t,.04,.25)
    for i,(k,s) in enumerate(SIDE):
        w=4.6+(1.7 if r.human else 1.4);p=c+V(-s*(w+5*o),(3.4 if r.human else 4.6)+(1.5+i)*o,(1. if r.human else 2.6));b.hand(k,p,(-s*1,.35,.3),(s*(.3-.8*o),-1,-.35),on=None)
        q=.5*math.sin(t*3.1+2*i);b.foot(k,(-s*(r.stance+1.5+q),ys+T+L*(.95-.06*i),zs+2+2*q*(1 if i else -1)),(-s*.4,0,-1),on=None)
    b.set('neck',[10,0,0]);way=S(t,(0,0.),(1.2,0.),(1.32,48.),(1.62,52.),(1.76,120.),(2.1,126.),(2.24,178.),(3.4,180.)).item()
    b.stare(c+V(0,1.5,-2),180-way+5*tr,up=(0,1,0));b.mouth(S(t,(0,.1),(.3,.55),(.7,.15),(2.1,.2),(2.45,1.),(3.4,.8)).item(),.7,smile=E(t,.7,1.4))
BEHIND=V(0,26.25,-6)
@act('drown',hz=24,only=BIG)
def drown(b,t):
    """On the back of somebody who is looking for the surface. No hurry at all: he does not need air."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;on=E(t,.05,.42);w=t*2.4;j=hit(t,.45,.4,.06)+.7*hit(t,1.5,.5,.06)+.8*hit(t,2.4,.5,.06);p=34+4*math.sin(w)-9*(1-on)
    ys=25.4+pick(r,human=1.6,else_=1.)-1.3*j+5*(1-on);zs=pick(r,human=4.2,else_=5.5)+7*(1-on)
    b.pelvis((.6*math.sin(w*.7),ys-T*math.cos(math.radians(p)),zs+T*tri(p)),(p,3*math.sin(w*.6),3*math.sin(w*.8)));b.set('waist',[-r.rest['body'][0],0,2*math.sin(w)])
    if r.human:clamp(b,BEHIND+V(0,1.6-.8*j+3*(1-on),1.2),1+.8*(1-on),tilt=.6)
    else:
        # One palm over the face, the other arm round the chest.
        b.hand('r',mix(V(-r.wide-6,30,-6),V(-.4,25.4-.5*j,-12.2),on),(-1,.1,-.4),(1,.1,.12),on=None);b.hand('l',mix(V(r.wide+6,24,-6),V(2.6,17.6-.4*j,-10.),on),(1,-.4,-.3),(-1,.15,.1),on=None)
    hp=b.at('root',(0,L,0))
    for i,(k,s) in enumerate(SIDE):q=math.sin(w*1.4+math.pi*i);b.foot(k,hp+V(s*(r.stance+1),-L*(.72+.1*q),L*(.52+.24*q)),(s*.4,-.3,-1),on=None)
    b.set('neck',[-p*.4,0,0]);b.stare(BEHIND+V(3.4 if not r.human else 1.5,1,-4),S(t,(0,0.),(1.2,10.),(2.1,24.),(2.24,-28.),(3.6,-34.)).item());b.mouth(S(t,(0,.2),(.45,.7),(1.,.1),(2.2,.12),(2.75,.9),(3.6,.7)).item(),.8,smile=E(t,1.,2.))
# How far a body lying on its face has been pulled, and where its ankles are then: over the floor, later down behind the edge of the bed.
EDGE=V(0,2.2,11.)
def swallowed(t):
    s=S(t,(0,0.),(1.28,0.),(1.42,9.),(2.02,10.),(2.18,24.),(2.62,26.),(2.86,27.),(3.,48.),(3.6,50.)).item();d=max(0,s-11);th=42*E(s,11,34);return s,V(0,2.2-d*tri(th),min(s,11)+d*math.cos(math.radians(th))),th
@act('under',hz=24,only=['human','watcher','crawler'])
def under(b,t):
    """Lies under a bed. The ankles of the victim are 20 pixels ahead and it is looking the other way."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;s,q,th=swallowed(t);o=E(t,.02,.3);at=V(0,1.8,-20)+q*[0,1,1]-V(0,2.2,0);j=hit(t,.36,.3,.05)+hit(t,.7,.3)+hit(t,1.42,.35)+hit(t,2.16,.35)+hit(t,3.,.3)
    zs=mix(max(16,at[2]+a*1.6),at[2]+a*(.86 if r.human else .96),o)-1.5*j;ys=max(-14,4.6-1.6*(1-o)+min(0,q[1]-2.2)*.8);b.pelvis((0,ys-1.,zs+T),(86,0,5*math.sin(t*3)));b.set('waist',[-r.rest['body'][0],0,3*math.sin(t*2.1)])
    sh=b.at('body',(0,r.top,0))
    for i,(k,s_) in enumerate(SIDE):
        g=at+V(s_*(2.2+3*(1-E(t,.26,.36))),1.4,-1.+(0 if r.human else 2.4));p=mix(V(s_*(r.wide+1),r.palm,sh[2]-a*.8),g,o);b.hand(k,p+V(0,3.5*math.sin(math.pi*o)*(1 if i else .6),0),(s_*1,.9,.2),(s_*-.3,-.12,-1),on=None)
        b.set('leg_'+k,[6*math.sin(t*2+i),0,-5*s_])
    b.set('neck',[-40,0,0]);b.stare((0,.16,-1),S(t,(0,0.),(.5,14.),(1.42,20.),(1.6,-24.),(2.6,-30.),(3,10.)).item(),far=True);b.mouth(S(t,(0,.1),(.36,.9),(.9,.3),(2.1,.35),(2.9,1.),(3.6,.8)).item(),.8)

# ── where he should not be ───────────────────────────────────────────────
# The others are longer than a bed.
BED=['human','hollow','small']
def supine(b,h,tilt=0.):
    """On the back in a bed two blocks long, the pillow is behind (+Z). The entity is on the top of the bed in the middle of it."""
    r=b.r;all_=r.skull[1]+r.half;z=15.5-(all_-r.hip);b.pelvis((0,h,z),(-90+tilt,0,0));b.set('waist',[-r.rest['body'][0],0,0]);return z
@act('tucked',8.,True,hz=10,only=BED)
def tucked(b,t):
    """Under the blanket: only what is higher than the blanket can be seen. The chest goes up and down much too slowly."""
    r=b.r;w=6.2832*t/8;z=supine(b,-1.5);b.set('waist',[.8*math.sin(w),0,0]);sh=b.at('body',(0,r.top,0))
    for i,(k,s) in enumerate(SIDE):b.hand(k,(s*(1.6 if r.human else 2.4),1.6+.35*math.sin(w)+.3*i,sh[2]-r.arm*.62),(s*1,.25,.3),(-s*.9,-.05,-.5),on=None)
    b.set('neck',[-6-r.rest['neck'][0],0,0]);b.set('head',[14+.8*math.sin(w-.5)-r.rest['head'][0],0,5-r.rest['head'][2]])
@act('sit_up',hz=24,only=BED)
def sit_up(b,t):
    """First the hands stop. Then the trunk comes up by itself, without any help of the hands, and the head stays behind."""
    r=b.r;a=r.arm;up=S(t,(0,0.),(.35,0.),(.55,9.),(.8,10.),(1.5,46.),(1.62,45.),(2.2,84.),(2.3,88.),(2.45,86.),(3.6,87.)).item();z=supine(b,-1.5);b.a['waist']['rotation'][0]+=up;sh=b.at('body',(0,r.top,0))
    for i,(k,s) in enumerate(SIDE):
        lie=V(s*(1.6 if r.human else 2.4),1.6+.3*i,sh[2]-a*.62);lap=sh+V(s*1.6,-a*.8,-a*.42);lap[1]=max(lap[1],.6+r.palm)
        g=mix(lie,lap,E(t,.5,1.9));d=np.linalg.norm(g-sh);b.hand(k,g if d<a*1.2 else sh+(g-sh)*(a*1.2/d),(s*1,.1,.5),(-s*.2,-.4,-1),on=None)
    # The neck does not hold, then it does. The last turn to the player is counted in the game, see aim_ups().
    b.set('neck',[S(t,(0,-6.),(.4,-6.),(1.5,-40.),(2.2,-34.),(2.32,30.),(3.6,16.)).item()-r.rest['neck'][0],0,S(t,(0,0.),(1.5,12.),(2.3,20.),(2.7,0.)).item()]);b.set('head',[S(t,(0,14.),(1.5,-26.),(2.2,-24.),(2.34,34.),(2.6,26.),(3.6,4.)).item()-r.rest['head'][0],0,5-r.rest['head'][2]]);b.mouth(S(t,(0,0.),(2.6,0.),(3.3,.35),(3.6,.4)).item(),.8)
@act('hunch',9.)
def hunch(b,t):
    """The second seat of a boat. Sits straight. Then not so straight. In the end his chin is on somebody's shoulder."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;k=S(t,(0,0.),(1.5,.04),(4.,.5),(5.2,.55),(7.,1.),(9,1.)).item();w=t*1.5;h=2.4
    b.pelvis((0,h,3),(0,0,0));b.set('waist',[4-r.rest['body'][0]+38*k+1.2*math.sin(w),0,2*math.sin(w*.6)]);sh=b.at('body',(0,r.top,0))
    for i,(kk,s) in enumerate(SIDE):
        b.foot(kk,(s*(r.stance+1.2),.4,3-min(L*.72,9.)),(s*.35,1,-.4),on=None)
        knee=V(s*(r.stance+2),min(L*.5+3,sh[1]-3),-min(L*.4,5.));d=np.linalg.norm(knee-sh);knee=knee if d<a*1.15 else sh+(knee-sh)*(a*1.15/d);b.hand(kk,knee,(s*1,.2,.6),(-s*.2,-.8,-.7),on=None)
    b.set('neck',[-18*k-r.rest['neck'][0],0,0]);b.set('head',[-16*k-r.rest['head'][0],0,S(t,(0,0.),(4.,0.),(7.,16.),(7.1,30.),(9,32.)).item()-r.rest['head'][2]]);b.mouth(.35*E(t,6.8,8.6),.8,smile=E(t,5,8))
@act('collapse',hz=24)
def collapse(b,t):
    """As if somebody has cut the strings. Lands on the face and does not put the hands out."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;flat=pick(r,human=2.2,small=2.,else_=3.4);k1=E(t,.08,.4);k2=S(t,(0,0.),(.34,0.),(.72,1.),(.82,.93),(.94,1.),(1.6,1.)).item();bob=1.2*math.sin(math.pi*E(t,.72,.94))
    hips=mix(L*.98,L*.52+.5,k1);hips=mix(hips,flat,E(t,.42,.78))+bob;b.pelvis((0,hips,mix(0,2.5,k1)-3*k2),(86*k2+10*k1*(1-k2),0,5*k1*(1-k2)));b.set('waist',[(16*k1*(1-k2))-r.rest['body'][0]*k2,0,S(t,(0,0.),(.4,9.),(.8,-3.),(1.6,-3.)).item()])
    hp=b.at('root',(0,L,0))
    for i,(k,s) in enumerate(SIDE):
        stand=V(s*r.stance,0,-1.+2*i);kneel=V(s*(r.stance+1),1.2,hp[2]+L*.52);lie=V(s*(r.stance+1.6+i),1.4,hp[2]+L*(.97-.1*i));b.foot(k,mix(mix(stand,kneel,E(t,.1,.4)),lie,E(t,.42,.8)),(s*.4,mix(.4,-.2,k2),-1))
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);dn=sh+V(s*2,-a*.95,-1+3*k1);out=V(sh[0]+s*a*(.62-.3*i),r.palm+.3,sh[2]+a*(-.5+1.1*i));g=mix(dn,out,E(t,.45,.86));d=np.linalg.norm(g-sh);b.hand(k,g if d<a else sh+(g-sh)*(a/d*.99),None if k2<.3 else (s*.3,1,.2),(s*.3,mix(-1,-.1,k2),-.3))
    b.set('neck',[S(t,(0,0.),(.16,34.),(.5,30.),(.78,-22.),(.9,-4.),(1.6,-6.)).item()-r.rest['neck'][0]*k2,0,0]);b.set('head',[S(t,(0,0.),(.16,30.),(.5,26.),(.78,-10.),(1.6,2.)).item()-r.rest['head'][0]*k2,58*E(t,.72,.95),0])
@act('skip',1.,True,update='cadence')
def skip(b,t):
    """The way children run when they want to be followed."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t;run(b,t,-3,0,RUSH[r.key],L*.13,.95,.7,9.)
    for i,(k,s) in enumerate(SIDE):q=math.sin(w-.5+math.pi*i);sh=b.at('arm_'+k,r.pivot['arm_'+k]);b.hand(k,sh+V(s*a*(.34+.12*abs(q)),-a*(.78-.22*abs(q)),-a*.62*q),(s*.6,-.1,1),(s*.4,-1,-.3))
    b.set('neck',[2,0,10*math.sin(w-.6)]);b.set('head',[-6+5*math.cos(2*w),0,15*math.sin(w-1.1)]);b.mouth(.3+.12*math.sin(2*w),smile=1.)

# ── the bed ──────────────────────────────────────────────────────────────
def aim(r,build,skull,x0,cache={}):
    """Shoulders (y,z) which put the middle of the head at skull (y,z). build(b,y,z) makes the trunk and the neck."""
    key=(r.key,build.__name__,tuple(np.round(skull,2)))
    if key not in cache:
        def f(x):
            b=Body(r);build(b,x[0],x[1]);p=b.at('head',r.skull);return p[1]-skull[0],p[2]-skull[1]
        cache[key]=solve(f,x0)
    return cache[key]
seat=lambda r:pick(r,porter=12.4,else_=8.6)
def sit_trunk(b,y,z):b.shoulders(y,z,seat(b.r));b.set('neck',[10,0,0]);b.stare((0,-1,-.16),far=True)
@act('mount',9.,hz=12)
def mount(b,t):
    """Squats on the chest. Comes closer whenever you stop breathing."""
    r=b.r;a,L=r.arm,r.hip;near=S(t,(0,0.),(1.,.1),(2.6,.74),(3.6,.68),(5,1.),(6.2,.9),(7.4,1.),(9,1.));w=t*2.1
    up=r.half+pick(r,human=1.,hollow=0.,else_=2.);close=(6+up+1.6,-10.8);B=aim(r,sit_trunk,close,(14,-4));T=r.top-L;y,z=mix((seat(r)+T*.95,1.5),B,near)
    sit_trunk(b,y+.35*math.sin(w),z);hp=b.at('root',(0,L,0))
    b.a['waist']['rotation'][2]+=2.5*math.sin(w*.4)
    for i,(k,s) in enumerate(SIDE):
        b.foot(k,(s*(5.2+L*.1),0,hp[2]-min(L*.25,4)),(s*.7,.9,-.5));tap=max(0,math.sin(t*2.6+i*2.2))**6
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);knee=sh+V(s*3.5,-a*.62,-a*.5);b.hand(k,mix(knee,(s*(6.6+a*.06),r.palm+1.2*tap,-12.5-1.2*i),E(t,1.1+.5*i,1.9+.5*i)),(s*1,.9,.5),(s*-.25,-.1+.2*tap,-1))
    roll=S(t,(0,0.),(1.6,8.),(2.8,22.),(3.6,22.),(3.75,-26.),(6,-34.),(7.2,-34.),(7.3,-8.),(9,-6.)).item();over(b,(.5*math.sin(w*.7),6,-11.25),roll);b.mouth(.06+.5*E(t,5.2,7.6),.7,smile=E(t,2,5))
def bow_trunk(b,y,z):b.shoulders(y,z,b.r.hip*.93);b.set('neck',[12,0,0]);b.stare((0,-1,-.1),far=True)
@act('lean',8.,hz=12,only=BIG)
def lean(b,t):
    """Stands by the bed and bows until the faces almost touch."""
    r=b.r;a,L=r.arm,r.hip;k=S(t,(0,0.),(.5,.08),(2.6,.86),(3.3,.84),(4.6,1.),(8,1.));w=t*1.7;up=r.half+pick(r,human=2.,hollow=1.,else_=2.5)
    F_=aim(r,bow_trunk,(15+up,-16),(r.top*.75,-4));start=(r.top*.985,-1.)
    y,z=mix(start,F_,k);b.shoulders(y+.3*math.sin(w),z,mix(L*.99,L*.93,k),roll=2*math.sin(w*.5)*k);b.set('neck',[12*k+20*(1-k)*E(t,0,.6),0,0]);p=b.at('root',(0,L,0))[2];feet(b,z=(p*.75-2,p*.75+2),wide=1.1)
    for i,(k_,s) in enumerate(SIDE):
        sh=b.at('arm_'+k_,r.pivot['arm_'+k_]);bed=V(s*(8.5+a*.05),9+r.palm,-13-2*i);dn=sh+V(s*1.5,-a*.95,1);b.hand(k_,mix(dn,bed,E(t,1.5+.4*i,2.6+.4*i)) if np.linalg.norm(bed-sh)<a*1.05 else sh+V(s*2,-a*.8,-a*.3*k),(s*1,.5,.8),(s*-.1,-.25,-1))
    over(b,mix(V(0,15,-18),V(0,15,-16.4),k),S(t,(0,0.),(2.6,6.),(3.4,8.),(3.55,30.),(5.4,36.),(5.5,14.),(8,10.)).item());b.mouth(.05+.45*E(t,4.4,6.6),.8,smile=E(t,2.4,4.6))

# ── doors, corners, small spaces ─────────────────────────────────────────
@act('burst',hz=24)
def burst(b,t):
    """Leans back, then goes through the door with the shoulder. Contact at 0.3 s."""
    r=b.r;a,L=r.arm,r.hip;k=hit(t,.3,.32,.07);p=S(t,(0,0.),(.18,-13.),(.3,34.),(.42,27.),(.62,33.),(.86,12.),(1.2,7.));tw=S(t,(0,0.),(.18,-24.),(.3,48.),(.45,42.),(.7,14.),(.95,-8.),(1.2,0.));z=S(t,(0,0.),(.18,4.5),(.3,-7.),(.42,-5.),(.65,-6.5),(1.2,0.))
    sk=.5*math.sin(t*95)*k;b.pelvis((sk,L*S(t,(0,1.),(.18,.93),(.3,.9),(.5,.84),(.8,.9),(1.2,.97)),z),(p*.4,tw*.4,-4*k));b.set('waist',[p*.75-r.rest['body'][0]*0,tw*.65,S(t,(0,0.),(.3,-11.),(.6,-5.),(1.2,0.))+3*sk])
    zf=[S(t,(0,-1.),(.16,-1.),(.28,-L*.62),(.62,-L*.55),(.9,-4.),(1.2,-2.)),S(t,(0,1.),(.3,L*.42),(.46,L*.38),(.68,-L*.3),(1.2,1.5))];h=[L*.2*math.sin(math.pi*E(t,.14,.28)),L*.22*math.sin(math.pi*E(t,.44,.68))]
    feet(b,z=zf,y=h,wide=1.25)
    sh=[b.at('arm_'+q,r.pivot['arm_'+q]) for q,_ in SIDE];o=E(t,.5,.78);w=1-E(t,1.,1.2)*.5
    b.hand('r',sh[0]+mix(V(a*.32,-a*.62,-a*.25),V(-a*.62,-a*.35,-a*.52)*w+V(0,-a*.45,0)*(1-w),o),(-1,-.2,.5),(-.2,-.4,-1));b.hand('l',sh[1]+mix(S(t,(0,[a*.2,-a*.85,0]),(.18,[a*.3,-a*.6,a*.45]),(.3,[a*.4,-a*.25,a*.6])),V(a*.62,-a*.28,-a*.5)*w+V(0,-a*.45,0)*(1-w),E(t,.42,.72)),(1,-.1,.6),(.2,-.4,-1))
    up=E(t,.62,.74);b.set('neck',[S(t,(0,0.),(.3,20.),(.6,24.),(.74,-14.),(1.2,-6.)),-tw*.3,0]);b.stare((mix(.35,0,up)*k,mix(-.55,-.03,up),-1),S(t,(0,0.),(.3,-18.),(.62,-26.),(.74,22.),(.9,15.),(1.2,8.)).item(),far=True);b.mouth(S(t,(0,0.),(.3,.3),(.62,.2),(.76,1.),(1.2,.4)).item(),.8)
@act('crawl_out',hz=24)
def crawl_out(b,t):
    """A ball in a dark place; then a hand, a second hand, the head. The legs come last, and each bone clicks into its place."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;h,s0=LOW[r.key];rise=S(t,(0,0.),(1.42,0.),(1.6,.38),(1.72,.36),(1.96,.82),(2.06,.78),(2.4,1.));o=E(t,.35,1.2)
    hips=mix(mix(L*.32,L*.52,o),L*.985,rise);sh=mix(mix(min(s0*.62,hips+T*.55),s0*.92,o),r.top*.99,rise);zz=mix(mix(13,4,o),0,rise)
    q=max(-.99,min(1,(sh-hips)/T));p=math.degrees(math.acos(q));b.pelvis((0,hips,zz),(p*.5,S(t,(0,14.),(.6,-9.),(1.2,8.),(1.7,-6.),(2.4,0.)),0));b.set('waist',[p*.5-r.rest['body'][0]*(1-rise),0,S(t,(0,-10.),(.6,12.),(1.2,-9.),(1.66,16.),(1.9,-10.),(2.4,0.))])
    for i,(k,s) in enumerate(SIDE):
        shp=b.at('arm_'+k,r.pivot['arm_'+k]);t0=.12+.42*i;tuck=V(s*2.5,r.palm+2,zz-T*.5-3);out=V(s*(r.wide+a*.28),r.palm,-a*.5-5+4*i-4.5*o*(1 if r.human else 0));g=mix(tuck,out,E(t,t0,t0+.2))+V(0,a*.3*math.sin(math.pi*E(t,t0,t0+.2)),0)
        d=np.linalg.norm(g-shp);g=g if d<a else shp+(g-shp)*(a/d*.99);side=shp+V(s*(2.4+3*(1-rise)),-a*.95,-1.5)
        b.hand(k,mix(g,side,E(t,1.46+.2*i,1.72+.22*i)),None,(s*.2,mix(-.1,-1,E(t,1.5+.2*i,1.8+.2*i)),-1))
        b.foot(k,mix(mix(V(s*(r.stance+2),0,zz-1),V(s*(r.stance+L*.32),0,zz-L*.2+L*.42*i),E(t,.75+.3*i,1.05+.3*i)),V(s*r.stance,0,0),E(t,1.6+.22*i,1.85+.24*i)),(s*(1-.8*rise),.5,-1))
    b.set('neck',[S(t,(0,40.),(.6,30.),(.95,-26.),(1.5,-22.),(1.7,26.),(1.98,-12.),(2.4,0.)),0,S(t,(0,0.),(1.7,0.),(1.76,24.),(2.1,24.),(2.16,0.))])
    b.stare((0,S(t,(0,-1.6),(.6,-1.1),(1.,-.05),(1.5,-.05),(1.72,-.7),(1.95,-.05)),-1),S(t,(0,0.),(1.,-28.),(1.5,-34.),(1.95,20.),(2.12,24.),(2.2,0.)).item(),far=True);b.mouth(S(t,(0,0.),(.8,.05),(1.1,.5),(2.,.3),(2.4,0.)).item())

SILL=(24.,-16.4)
def crouch_trunk(b,y,z):b.shoulders(y,z,mix(b.r.hip,b.r.hip*.6,1. if not b.r.human else .8));b.set('neck',[14,0,0]);b.stare((0,0,-1),far=True)
@act('peep',6.,True,hz=12,only=BIG)
def peep(b,t):
    """At a low window one block in front of him: the face is level with the glass, the palms lie on it, one slides down."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t/6;y,z=aim(r,crouch_trunk,(SILL[0],SILL[1]+r.half+pick(r,human=.4,hollow=3.,else_=2.6)),(min(r.top*.6,20),-4));crouch_trunk(b,y+.25*math.sin(w),z+.2*math.sin(w+1));hz=b.at('root',(0,L,0))[2]
    b.set('head',[0,0,0]);b.stare((.1*math.sin(w),-.02,-1),13*math.sin(w-.6)+5*math.sin(2*w),far=True);b.mouth(.16+.12*math.sin(w*2-1),smile=.6)
    feet(b,z=(hz-L*.22,hz+L*.16),wide=1.4,knee=.8);slide=S(t,(0,0.),(1.2,0.),(4.2,1.),(4.8,.9),(5.6,0.),(6,0.)).item()
    for i,(k,s) in enumerate(SIDE):g=V(s*(r.wide+a*.12+2),SILL[0]+4-(9*slide if i else 0)+(0 if i else .8*math.sin(w)),SILL[1]+r.palm+.4);b.hand(k,g,(s*1,-.5,.7),(-s*.15,1,-.12),on=None)

# ── wrong in themselves ──────────────────────────────────────────────────
@act('whip',hz=30)
def whip(b,t):
    """Stands with his back to you. The head is already looking. The body should be turned by the script at 0.35 s, the head gives the turn back."""
    k=S(t,(0,0.),(.06,1.1),(.1,.97),(.14,1.01),(.33,1.),(.5,0.),(.7,0.));r=b.r;L=r.hip
    b.pelvis((0,L*(.98-.03*hit(t,.06,.2)),0));b.set('waist',[6*E(t,.0,.06),22*k,0]);b.set('neck',[0,62*k-r.rest['neck'][1],0]);b.set('head',[4*k,96*k,9*k*math.exp(-t*2)]);feet(b,z=(-1.5,1.5))
    for i,(kk,s) in enumerate(SIDE):b.hand(kk,hang(b,kk,s,-2+3*k*(1-2*i)*S(t,(0,0.),(.1,1.),(.3,.4),(.7,0.)),2.4,.95),(s*.6,0,1),(0,-1,-.1))
@act('smile',5.)
def smile(b,t):
    """Added to whatever he does: only the face moves, and very slowly."""
    r=b.r;k=S(t,(0,0.),(.6,.06),(3.,.78),(3.5,.8),(3.62,1.),(5,1.));late=E(t,3.45,3.6)
    b.set('neck',[8*E(t,.4,3),0,0]);b.set('head',[6*E(t,.4,3)-7*late,0,7*E(t,1,3)+11*late])
    if r.human:b.set('maw',None,[0,-.1,-.55],[max(.05,1.1*k),.1+.24*k+.5*late,1])
    elif r.key=='porter':b.set('leaf',[0,-30*k-34*late,0]);b.set('jaw',[14*k,0,0])
    else:b.set('jaw',[25*k+17*late,0,0])
@act('twitch',7.,True,hz=30)
def twitch(b,t):
    """Does not move at all. Then a jerk that nobody ordered. Then again nothing."""
    r=b.r;L=r.hip;a=r.arm;h=lambda *x:sum(hit(t,v,.16,.03)*(1 if i%2 else -1) for i,v in enumerate(x));full=(E(t,5.2,5.25)-E(t,5.62,5.8))*math.sin(t*88);b1,b2,b3=h(.9,1.0),h(2.9,3.04,3.12),h(6.3)
    b.pelvis((.5*full,L*(.955-.02*abs(full)),1),(4,5*b2,0));b.set('waist',[13-r.rest['body'][0]+7*full-9*abs(b2),-14*b2+6*full,9*b2+5*full]);feet(b,z=(-2,2),wide=1.15)
    for i,(k,s) in enumerate(SIDE):
        e=(b2 if i==0 else -b3)+.4*full;b.hand(k,hang(b,k,s,-2-a*.3*abs(e),2.2+a*.16*abs(e),.96-.42*min(1,abs(e))),(s*.7,.1,1),(s*.1*e,-1,-.15-.8*abs(e)))
    b.set('neck',[9,0,7]);b.set('head',[8*full,-46*b1+13*b3,15+34*b1-22*b3+16*full]);b.mouth(.05+.4*abs(b1)+.35*abs(full)*1.)
@act('sway',5.,True)
def sway(b,t):
    """Rocks from foot to foot like someone who has been standing for a very long time."""
    r=b.r;L=r.hip;a=r.arm;w=6.2832*t/5;q=math.sin(w)
    b.pelvis((q*r.stance*1.15,L*(.965-.02*math.cos(2*w)),0),(0,3*math.sin(w-.4),5*q));b.set('waist',[7-r.rest['body'][0]*0+2*math.cos(2*w),4*math.sin(w-.7),-3*q+7*math.sin(w-.5)]);feet(b,wide=1.25,z=(-1,1))
    for i,(k,s) in enumerate(SIDE):l=math.sin(w-1.25-.2*i);b.hand(k,hang(b,k,s,-1.5+a*.05*math.cos(w-1),2.2,.97)+V(a*.2*l,0,0),(s*.2,0,1),(-.32*l,-1,-.1))
    b.set('neck',[14,0,7*math.sin(w-1.)]);b.set('head',[7,0,15*math.sin(w-1.55)])
@act('headless')
def headless(b,t):
    """Takes the head off, looks at you from his own hands, puts it back."""
    r=b.r;a,L=r.arm,r.hip;off=S(t,(0,0.),(1.32,0.),(1.75,.36),(2.25,1.),(3.2,1.),(3.62,.36),(3.86,0.),(4,0.));crack=S(t,(0,0.),(.78,0.),(.85,-28.),(1.,-26.),(1.12,34.),(1.32,30.),(1.8,0.),(4,0.));on=E(t,.1,.55)*(1-E(t,3.86,4.));up=math.sin(math.pi*min(1,off/.72)) if off<.72 else 0
    b.pelvis((0,L*.98,0));b.set('waist',[S(t,(0,0.),(.8,6.),(1.7,-7.),(2.3,9.),(3.2,9.),(3.7,-5.),(4,0.)),0,0]);feet(b,z=(-1.5,2),wide=1.1);b.set('neck',[4*on*(1-off),crack*.4,0])
    sh=b.at('body',(0,r.top,0));W0=b.world('head');base=(W0@np.r_[r.skull*[-1,1,1],1])[:3]*[-1,1,1]
    hold=V(0,sh[1]-a*pick(r,human=.42,hollow=.2,else_=.36),sh[2]-r.half-pick(r,human=3.2,hollow=5.5,else_=5.))
    c=mix(base,hold,off)+V(0,pick(r,human=5.5,else_=6.)*up,-1.5*up);look=S(t,(2.2,0.),(2.6,-26.),(2.95,22.),(3.2,0.));tip=S(t,(0,0.),(1.3,0.),(2.2,1.),(3.2,1.),(3.7,0.),(4,0.))
    # Orientation of the head in the hands: straight at the player, a little cocked.
    b.stare((mix(0,.01,off),-.02*off,-1),(look+10)*tip,far=True) if off>.02 else b.set('head',[0,crack*.8,0])
    if off>.0:
        M=b.world('head');sk=(M@np.r_[r.skull*[-1,1,1],1])[:3]*[-1,1,1];Q=M.copy();Q[:3,3]+=(c-sk)*[-1,1,1];b.carry('head',Q)
    M=b.world('head')
    for k,s in SIDE:
        g=(M@np.r_[(r.skull+V(s*(r.half+(1.9 if r.human else 1.5)),-1.,(.5 if r.human else 2.5)))*[-1,1,1],1])[:3]*[-1,1,1];b.hand(k,mix(hang(b,k,s,-1,2.2,.96),g,on),(s*1,.1-.5*off,.35),mix((0,-1,-.1),V(s*-.25,.15,-1),on))
    b.mouth(S(t,(0,0.),(1.6,.1),(2.4,.4),(2.8,.15),(3.2,.6),(3.8,0.)).item(),.7,smile=E(t,2.2,2.7)*(1-E(t,3.3,3.6)))
@act('rage',hz=24)
def rage(b,t):
    """Opens up like a cross, then both fists into the ground."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;h,s0=LOW[r.key];sh_=(math.sin(t*71)+.6*math.sin(t*113))*(E(t,.2,.3)-E(t,.78,.86));dn=S(t,(0,0.),(.8,0.),(.93,1.),(1.18,.97),(1.6,.42));wide=E(t,.1,.3);k=hit(t,.93,.3,.04)
    p=S(t,(0,24.),(.12,38.),(.3,-20.),(.76,-26.),(.93,64.),(1.2,56.),(1.6,24.))
    b.pelvis((.35*sh_,L*(mix(S(t,(0,.95),(.12,.8),(.3,1.),(.78,1.02)),h+.16,dn)-.05*k),2-5*dn+3*wide*(1-dn)),(p*.4,0,1.5*sh_));b.set('waist',[p*.62-r.rest['body'][0]*dn+2*sh_,3*sh_,2*sh_]);feet(b,z=(-L*.28,L*.3),wide=1.9,knee=.6)
    for i,(kk,s) in enumerate(SIDE):
        shp=b.at('arm_'+kk,r.pivot['arm_'+kk]);op=shp+V(s*a*.82,a*(.32+.03*sh_),a*.22);top=shp+V(s*a*.2,a*.92,-a*.12);fl=V(s*(r.wide*.8+2),r.palm+.4,shp[2]-a*.45);d=np.linalg.norm(fl-shp);fl=fl if d<a else shp+(fl-shp)*(a/d*.99)
        g=mix(mix(shp+V(s*a*.2,-a*.35,-a*.45),op,E(t,.12,.28)),top,E(t,.7,.82));g=mix(g,fl,E(t,.84,.93));g=mix(g,shp+V(s*a*.3,-a*.72,-a*.3),E(t,1.2,1.6));b.hand(kk,g,(s*1,.3,.5),mix(V(s*.8,.5,-.2),V(s*.1,-.5,-1),E(t,.7,.9)))
    b.set('neck',[S(t,(0,20.),(.3,-28.),(.78,-30.),(.93,10.),(1.6,-10.)),0,0]);b.stare((0,S(t,(0,-.5),(.28,.55),(.76,.6),(.93,-.4),(1.2,-.05)),-1),(9*sh_+S(t,(0,0.),(.93,0.),(1.25,24.),(1.6,8.))).item(),far=True);b.mouth(S(t,(0,.2),(.24,1.),(.8,1.),(.95,.4),(1.2,.7),(1.6,.3)).item(),.8)

# ── the one who is higher than the roof ──────────────────────────────────
HERON=dict(tall=.5)
@act('heron',1.,True,only=['tall'],update='heron')
def heron(b,t):
    """The knee goes up to the chest and waits there. The hands do not take part in it: they are dragged over the grass behind him."""
    r=b.r;a,L=r.arm,r.hip;st=.7;A=38.4/HERON[r.key]*st/2;w=6.2832*t
    side=S(t%1,(0,-.5),(.16,-1.),(.44,-.8),(.6,.3),(.66,1.),(.94,.8),(1,-.5));y=L*(.86-.035*math.cos(2*w+.9));dip=S((t*2)%1,(0,0.),(.5,-3.),(.8,4.),(1,0.))
    b.pelvis((side*r.stance*1.1,y,0),(6,side*-7,side*-4));b.set('waist',[15+dip,side*9,side*6])
    for i,(k,s) in enumerate(SIDE):
        u=(t+.5*i)%1
        if u<st:z=-A+2*A*u/st;h=0.
        else:v=(u-st)/(1-st);z=S(v,(0,A),(.28,A*.7),(.6,-A*.5),(.8,-A*1.05),(1,-A));h=L*S(v,(0,0.),(.3,.42),(.6,.46),(.8,.2),(1,0.))
        b.foot(k,(s*r.stance*1.15,h,z),(s*.25,.3,-1))
    for i,(k,s) in enumerate(SIDE):
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);q=math.sin(w-1.1+math.pi*i);z=sh[2]+a*(.5-.13*q);b.hand(k,(s*(r.wide+4+2*q),r.palm+2+1.6*max(0,q),z),(s*1,.1,.7),(s*.1,-.5,1.))
    b.set('neck',[-10-dip*.6,0,-side*5]);b.stare((side*-.06,-.16,-1),side*-7+5,far=True);b.mouth(.1+.05*math.sin(2*w))
# He kneels one and a half blocks from the outer side of a wall. The window is one block high, its middle is at PANE.
PANE=24.;OUT=-24.
def on_knees(b,sh,hips=20.,x=0.,z=2.):
    """Kneeling: height and distance of the shoulders are given, the shins lie on the ground."""
    r=b.r;T=r.top-r.hip;d=V(0,sh[1]-hips,sh[2]-z);n=np.linalg.norm(d);c=min(T,n);p=math.degrees(math.atan2(-d[2],d[1]))
    b.pelvis((x,hips,z),(p*.5,0,0));b.set('waist',[p*.5-r.rest['body'][0],0,0])
    for k,s in SIDE:b.foot(k,(x+s*r.stance*2.2,.4,z+15),(s*.35,-.3,-1))
    return T-c
def mast(b,to,roll=0.,up=70.):
    """The neck bends back until the head is over the shoulders, then the face turns along to."""
    b.set('neck',[-up-b.r.rest['neck'][0],0,0]);b.stare(to,roll,far=True)
@act('kneel',7.,True,only=['tall'],hz=12)
def kneel(b,t):
    """The face takes the whole window. There is nothing in it that could see, so it smells."""
    r=b.r;a=r.arm;w=6.2832*t/7;sn=max(0,math.sin(w*5))**3*(1 if math.sin(w)>-.2 else 0);q=.5*math.sin(w)
    on_knees(b,V(0,26.2+q,-8.6),21.,z=11.);b.set('neck',[44-r.rest['neck'][0]+2*sn,0,3*math.sin(w)]);b.stare((.16*math.sin(w),-.02+.07*sn,-1),12*math.sin(w-.8)+4*math.sin(3*w),far=True);b.mouth(.2+.14*math.sin(2*w)+.2*sn)
    for i,(k,s) in enumerate(SIDE):
        crawl=S((t+3.5*i)%7,(0,0.),(2,0.),(2.6,1.),(5.5,1.),(6.2,0.),(7,0.)).item();b.hand(k,V(s*(17+5*crawl),PANE+14-9*crawl,OUT+r.palm+.5),(s*1,-.2,.8),(-s*(.25+.3*crawl),1,-.1),on=None)
def inside_arm(b,goal,lay,sh,far=None):
    """The arm goes through the opening, so it is almost straight and the elbow is as close to its axis as it can be. far is the length from the shoulder to the wrist."""
    g=np.asarray(goal,float)
    if far:g=sh+unit(g-sh)*far
    axis=V(sh[0],PANE,sh[2]-28);b.hand('r',g,axis-(sh+g)/2,lay)
def at_wall(b,t,deep=0.,push=0.,turned=0.):
    """The shoulder in the window, the cheek on the wall above it. deep is how far the shoulder has gone into the opening."""
    r=b.r;w=t*.9;z=OUT+4.5-deep;x=r.wide+1.4;on_knees(b,V(x,PANE+.4,z),20.,x=x,z=z+20.5);b.a['waist']['rotation'][1]+=4+push
    mast(b,mix((1,.1*math.sin(w),-.12),(-.35,-.25,-1),turned),9*math.sin(w*.7)+12*turned,up=84+4.2*max(0,deep)-26*turned);b.mouth(.12+.05*math.sin(w))
    b.hand('l',V(43,PANE+22+.6*math.sin(w),OUT+r.palm+.5),(.3,-.5,1),(-.2,1,-.1),on=None);return b.at('arm_r',r.pivot['arm_r'])
MID=V(-2,15.5,-74)
@act('grope',9.,True,only=['tall'],hz=16)
def grope(b,t):
    """Everything a hand can find: the floor, the leg of a table, the edge of a bed, nothing, the air at the height of a face."""
    w=6.2832*t/9;deep=9+2.5*math.sin(w-1.2);sh=at_wall(b,t,deep)
    g=S(t,(0,MID),(.9,[-6,3.,-70]),(1.5,[-14,3.,-68]),(2.3,[-19,3.,-65]),(2.9,[-15,9,-70]),(3.7,[3,3.,-72]),(4.4,[15,3.,-68]),(4.9,[20,7,-66]),(5.6,[17,25,-68]),(6.3,[7,36,-72]),(7.1,[-9,35,-72]),(7.8,[-17,24,-68]),(8.4,[-9,14,-72]),(9,MID))
    pat=max(0,math.sin(t*11))*(1.2 if g[1]<7 else .3);low=E(12-g[1],0,6);side=S(t,(0,0.),(1.5,-.5),(3,.1),(4.4,.6),(6.3,.1),(7.1,-.5),(9,0.)).item()
    far=S(t,(0,50.),(1.5,48.),(2.9,46.),(3.7,51.),(4.9,48.),(6.3,51.),(7.8,47.),(9,50.)).item();inside_arm(b,g+V(0,pat*1.4,0),(side,mix(.1+.35*math.sin(t*4.3),-.35-.2*pat,low),-1),sh,far+.8*math.sin(t*7))
@act('hark',4.,True,only=['tall'],hz=16)
def hark(b,t):
    """The hand has stopped in the air. Only the fingers move, one after another. It listens with them."""
    w=6.2832*t/4;sh=at_wall(b,0,6.7);inside_arm(b,MID+V(.4*math.sin(w),1.2*math.sin(w)+.25*math.sin(w*9),0),(.12*math.sin(w),.55+.2*math.sin(w*2)+.05*math.sin(w*11),-1),sh,50.);b.set('head',[0,0,4*math.sin(w)])
# In whom and when: the body of the victim is 2.4 blocks behind the inner side of the wall.
PREY=-78.4;TUG=(.96,1.62,2.3)
def tugged(t):return 11.*S(t,(TUG[0]-.02,0.),(TUG[0]+.16,1.),(9,1.)).item()+10.*S(t,(TUG[1]-.02,0.),(TUG[1]+.16,1.),(9,1.)).item()+9.*S(t,(TUG[2]-.02,0.),(TUG[2]+.14,1.),(9,1.)).item()
def through(t):return S(t,(2.5,0.),(2.72,1.),(9,1.)).item()
@act('snatch',only=['tall'],hz=24)
def snatch(b,t):
    """The fingers close, and then he simply takes his hand back. All of him goes back with it, one knee after another."""
    r=b.r;k=tugged(t);gone=S(t,(2.66,0.),(3.1,1.),(9,1.)).item();on=S(t,(0,0.),(.16,-.12),(.34,1.),(9,1.)).item();lift=3.4*E(t,.42,.6);turned=E(t,.7,1.3)
    # Every tug begins in the shoulder.
    lead=tugged(t+.07);deep=S(t,(0,6.7),(.18,2.),(.34,-1.5),(9,-1.5)).item()-lead-32*gone;sh=at_wall(b,t,deep,-5*sum(hit(t,x+.1,.3,.08) for x in TUG),turned)
    hold=V(-1.2,18.+lift+5.5*through(t),PREY+9.4+k+32*gone);start=sh+unit(MID-sh)*50;inside_arm(b,mix(start,hold,on)+V(0,.6*math.sin(t*31)*E(t,.4,.6)*(1-gone),0),mix((0,.6,-1),(.42,.05,-1),E(t,.2,.36)),sh)
    if t>TUG[0]:b.mouth(.2+.5*hit(t,TUG[0]+.1,.5)+.6*E(t,TUG[1],TUG[2]+.2))
@act('loom',8.,True,only=['tall'],hz=12)
def loom_over(b,t):
    """Folds in half over somebody who stands two blocks in front of him. The hands are already on the ground on both sides."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t/8;b.shoulders(46+1.2*math.sin(w),-12,L*.86,.8*math.sin(w*2),4*math.sin(w));b.set('neck',[26-r.rest['neck'][0]+3*math.sin(w-1),6*math.sin(w),0]);b.stare((.12*math.sin(w*2),-.42,-1),16*math.sin(w-.7),far=True);b.mouth(.28+.2*max(0,math.sin(w*2)))
    hz=b.at('root',(0,L,0))[2];feet(b,z=(hz-6,hz+9),wide=1.7,knee=.7)
    for i,(k,s) in enumerate(SIDE):q=max(0,math.sin(w*2+2.4*i))**4;b.hand(k,V(s*21,r.palm+3.5*q,-22-5*i),(s*1,.4,.6),(-s*.25,-.25,-1))

# ── in two, without a head, over the prey, at the water ──────────────────
# Both sides of these two are counted from one function: what the hands hold is where the hands are.
PX=.9375
theirs=lambda q:V(-q[0]*PX,q[1]*PX,-16-q[2]*PX)
PULL=(1.2,1.62)
def torn(b,t):
    """The body of the player: up, on the side, and then there are two halves of it. Returns the places for the hands."""
    up=E(t,.3,.62);side=E(t,.45,1.);gone=E(t,2.02,2.14);drop=E(t,2.86,3.2)**2;j=sum(hit(t,x,.32,.06) for x in PULL);tr=math.sin(t*74)*(E(t,1.15,2.)*(1-gone))
    gap=.35*j+1.*E(t,1.62,2.02)+12.5*gone-1.5*E(t,2.14,2.4);h=12+(13.5+1.2*j)*up;fall=lambda low:h+(low-h)*drop
    b.pelvis((-1.*side+gap*.5+1.5*drop,fall(2.2),-1.5*up),(-14*up*(1-side)+8*drop,0,90*side+3*tr));b.set('waist',[4*tr*(1-gone),0,0],[0,gap,0])
    alive=1-E(t,2.02,2.1)
    b.set('head',[-16*up*alive+22*(1-alive)+5*tr,9*math.sin(t*9)*alive,4*tr])
    for i,(k,s) in enumerate((('rightarm',-1),('leftarm',1))):q=math.sin(t*(13+2*i)+i*1.7);b.set(k,[-(70+38*q)*up*alive-(96+14*i)*(1-alive),0,s*-(16+12*q)*up*alive-s*8*(1-alive)])
    for i,(k,s) in enumerate((('rightleg',-1),('leftleg',1))):q=math.sin(t*(14+i)+i*2.6);b.set(k,[(30*q)*up*alive+(9-20*i)*(1-alive),0,s*-(4+3*q)])
    return theirs(b.at('body',(0,19.5,0))),theirs(b.at('root',(0,7.5,0))),drop
@act('rip',hz=24,only=BIG)
def rip(b,t):
    """Lifts him, turns him like a branch and tries where it is thinner. Then there is one half in every hand."""
    r=b.r;y,z,h=OVER[r.key];top,low,drop=torn(Body(DOLL),t);gone=E(t,2.02,2.14);j=sum(hit(t,x,.32,.06) for x in PULL);on=E(t,.02,.3);up=E(t,.3,.62);tr=math.sin(t*74)*(E(t,1.15,2.)*(1-gone))
    loom(b,y+pick(r,human=1.6,else_=0.)*up+1.6*hit(t,2.06,.5)-.7*j,z+1.2*j+2.6*E(t,1.62,2.)-1.*gone,h,x=.3*tr,twist=2*tr,roll=3*math.sin(t*2)*up,step_=(-4,4))
    palm=1.5 if r.human else 2.6
    for i,((k,s),g) in enumerate(zip(SIDE,(top,low))):
        far=V(s*(r.wide+6),y-6,-9);p=V(g[0],max(g[1]+palm,r.palm+1),g[2]+(1. if r.human else 2.6));p=mix(p,V(s*(r.wide+7),y-7,-11),E(t,2.9,3.12))
        # A half that lies on the floor is not held any more.
        b.hand(k,mix(far,p,on),(s*1,.35,.6),(s*(.15-.5*gone),-.55,-.8))
    b.set('neck',[-10,0,0]);who=S(t,(0,0.),(2.2,0.),(2.42,1.),(2.62,1.),(2.8,-1.),(3.05,-1.),(3.3,0.),(3.6,0.)).item();mid=(top+low)/2 if t<2.02 else mix(HEAD+V(0,-3,0),top if who>0 else low,abs(who))
    b.stare(mid+V(0,2,-1),9*tr+12*who+20*E(t,1.62,2.)*(1-gone));b.mouth(S(t,(0,.3),(1.2,.35),(1.62,.6),(2.04,1.),(2.6,.35),(3.6,.2)).item(),.8,smile=E(t,2.3,2.8))
OFF=2.06
def loosed(t):
    """Where the head is, for him: its middle, turn around the neck, nod."""
    j=hit(t,.8,.4,.06)+1.3*hit(t,1.42,.4,.06);off=E(t,OFF,OFF+.14);see=E(t,2.4,2.8)
    return HEAD+V(-1.2*see,.8*j+2.2*E(t,1.5,2.04)*(1-off)+6.5*off-1.5*see,1.*off+2.2*see),S(t,(0,0.),(.5,0.),(.86,-24.),(1.1,-18.),(1.46,34.),(1.8,30.),(2.05,52.),(2.2,38.),(2.9,0.),(3.4,-6.)).item(),off
@act('behead',hz=24,only=BIG)
def behead(b,t):
    """Turns it one way, then the other, as a lid. Then looks into it as if something was written there."""
    r=b.r;y,z,h=OVER[r.key];c,a,off=loosed(t);j=hit(t,.8,.4,.06)+1.3*hit(t,1.42,.4,.06);tr=math.sin(t*78)*E(t,1.5,2.)*(1-off);see=E(t,2.4,2.8)
    loom(b,y+3.2*off+.6*E(t,1.5,2.),z+1.4*E(t,1.5,2.)+1.8*off,h,x=.25*tr,twist=-.16*a+2*tr,roll=.1*a,step_=(-3,4))
    on=E(t,.03,.3);clamp(b,c+V(0,2.2*(1-on),3*(1-on)),1.+1.1*(1-on),angle=a*(1-.5*see))
    b.set('neck',[-12+10*off,0,0]);b.stare(c+V(0,1.,0),S(t,(0,0.),(.86,12.),(1.46,-18.),(2.05,-24.),(2.4,0.),(2.9,26.),(3.4,30.)).item()+4*tr);b.mouth(S(t,(0,.3),(1.4,.3),(2.04,.9),(2.5,.25),(3.4,.12)).item(),.7,smile=E(t,2.6,3.1))
def over_meal(b,down,x=0.,tw=0.,roll=0.):
    """On the haunches, hands on what lies one block ahead."""
    r=b.r;L=r.hip;s0=LOW[r.key][1];y=s0+pick(r,human=7.5,small=4.,crawler=6.,else_=5.);hips=L*pick(r,human=.52,small=.55,else_=.5);b.shoulders(y-pick(r,human=2.6,else_=3.)*down,OVER[r.key][1]-pick(r,human=1.5,else_=2.),hips,x,tw,roll)
    p=b.at('root',(0,L,0))[2];feet(b,z=(p-2-L*.1,p+2+L*.12),wide=1.5,knee=.8);b.set('neck',[14*down-6*(1-down),0,0])
def bite(t):
    """Three seconds: tears, throws the head up, chews."""
    return S(t,(0,1.),(.95,1.),(1.18,-.25),(1.5,0.),(2.5,.1),(3.,1.)).item(),E(t,0,.15)*(1-E(t,.8,1.))
@act('gorge',3.,True)
def gorge(b,t):
    r=b.r;d,tear=bite(t);sh=math.sin(t*6.2832*5)*tear;chew=math.sin(t*6.2832*4)*(E(t,1.3,1.5)*(1-E(t,2.5,2.7)));over_meal(b,d,.5*sh,9*sh,4*sh)
    for i,(k,s) in enumerate(SIDE):
        # The right one brings a piece to the mouth, the left one keeps hold.
        m=(E(t,1.1,1.35)*(1-E(t,2.2,2.6))) if i==0 else 0.;hold=V(s*3.6+.5*sh,7.5 if not r.key=='small' else 6.5,-15);mouth=b.at('head',r.skull)+V(s*2.2,-3.5,-4.5 if r.human else -7);b.hand(k,mix(hold,mouth,m),(s*1,.2,.6),(-s*.3,mix(-.8,.3,m),-.7))
    b.stare(mix(V(0,17,-40),V(1.2*sh,6.,-18.5),max(0,d)),9*sh+8*chew);b.mouth(.35+.35*tear*abs(sh)+.3*max(0,chew)+.35*hit(t,1.1,.3))
@act('gorge_look',1.4)
def gorge_look(b,t):
    """The chewing stops first. Then the face comes up."""
    r=b.r;d=S(t,(0,1.),(.35,1.),(1.05,0.),(1.4,0.)).item();over_meal(b,d)
    for i,(k,s) in enumerate(SIDE):b.hand(k,V(s*3.6,7.5 if not r.key=='small' else 6.5,-15),(s*1,.2,.6),(-s*.3,-.8,-.7))
    b.stare(V(0,mix(24,6.,d)+(4 if not r.human else 0)*(1-d),mix(-70,-18.5,d)),S(t,(0,0.),(.35,0.),(1.05,14.),(1.4,17.)).item());b.mouth(S(t,(0,.4),(.35,.1),(1.1,.1),(1.4,.45)).item())
@act('lap',2.4,True)
def lap(b,t):
    """The water is one step lower than the feet. One palm in it, the face after it."""
    r=b.r;w=6.2832*t/2.4;L=r.hip;s0=LOW[r.key][1];q=.5-.5*math.cos(w);sip=math.sin(3*w)*(1-q);b.shoulders(s0+pick(r,human=3.,small=1.5,else_=2.)+2.2*q,OVER[r.key][1]-2.,L*.55,0,3*math.sin(w),0);p=b.at('root',(0,L,0))[2];feet(b,z=(p-2,p+2+L*.12),wide=1.5,knee=.8)
    b.set('neck',[10-8*q,0,0]);b.stare(V(0,mix(-1.,9.,q),-24-6*q),4*math.sin(w));head=b.at('head',r.skull)
    for i,(k,s) in enumerate(SIDE):
        if i:b.hand(k,V(s*(r.wide+2.5),r.palm,-12),(s*1,.3,.7),(s*.2,-.2,-1));continue
        b.hand(k,mix(V(s*3,r.palm+.4,-19),head+V(s*1.5,-4,-4.5 if r.human else -7),q),(s*1,.3,.6),(-s*.3,mix(-.5,.2,q),-.8))
    b.mouth(.2+.22*max(0,sip)+.25*q)
# ── a side of a bed, a cupboard, a fire ──────────────────────────────────
def way(b,v):
    """Direction of the hips in the world."""
    return (b.world('root')[:3,:3]@(V(*v)*[-1,1,1]))*[-1,1,1]
@act('asleep',7.,True,hz=10,only=BED)
def asleep(b,t):
    """On the side, back to the room, knees drawn up. The shoulder goes up and down."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t/7;z=15.5-(r.skull[1]+r.half-L);b.pelvis((3.,r.stance+pick(r,human=1.7,hollow=2.,small=1.3)+.2*math.sin(w),z),(-90,0,90));b.set('waist',[10-r.rest['body'][0]+1.1*math.sin(w),0,2.2*math.sin(w-.3)])
    f,d=way(b,(0,0,-1)),way(b,(0,-1,0))
    for i,(k,s) in enumerate(SIDE):
        h=b.at('leg_'+k,r.pivot['leg_'+k]);b.foot(k,h+d*L*(.62-.08*i)+f*L*(-.02+.12*i),f+.2*d,on=None)
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);b.hand(k,sh+d*a*(.18+.3*i)+f*a*(.5-.1*i)+V(0,.25*math.sin(w)*i,0),d-.3*f,-d+.6*f,on=None)
    b.set('neck',[16-r.rest['neck'][0],0,0]);b.set('head',[12-r.rest['head'][0],0,-8+.7*math.sin(w-.5)-r.rest['head'][2]])
@act('wedged',8.,True,hz=12,only=['human','small'])
def wedged(b,t):
    """Inside of one block. Knees at the ears, fingers on the edge. Leans out a little when he thinks nobody is there."""
    r=b.r;a,L=r.arm,r.hip;T=r.top-L;w=6.2832*t/8;out=S(t,(0,0.),(2.,0.),(3.4,1.),(5.6,1.),(6.6,0.),(8,0.)).item();q=pick(r,human=2.4,small=1.6);bend=pick(r,human=8,small=4)
    b.pelvis((0,q,pick(r,human=3.6,small=3.)),(-6,0,0));b.set('waist',[bend+6-r.rest['body'][0]+7*out+.8*math.sin(w*2),0,5*out])
    hp=b.at('root',(0,L,0));sh=b.at('body',(0,r.top,0))
    for i,(k,s) in enumerate(SIDE):b.foot(k,(s*(r.stance+.6),0,max(-6.6,hp[2]-L*.8)+i*1.2),(s*.5,1,-.7))
    b.hand('r',V(-6.6,min(sh[1]+3,15.)-1.5*out,-8.6),(-.6,-1,.6),(.35,-.1,-.7),on=None);b.hand('l',V(1.2,min(sh[1]-5,8.+q),-6.4),(1,-.4,.4),(-1,-.2,-.2),on=None)
    b.set('neck',[14-r.rest['neck'][0]-6*out,0,-10*out]);b.stare((-.12*out,-.04,-1),26-9*out+3*math.sin(w),far=True);b.mouth(.05+.12*out,.8,smile=.5*out)
@act('pound',1.6,True,only=BIG,hz=24)
def pound(b,t):
    """A door one block ahead. Both fists from above, then the shoulder."""
    r=b.r;a,L=r.arm,r.hip;up=S(t,(0,.2),(.34,1.),(.42,1.),(.54,0.),(1.6,.2)).item();fist=hit(t,.54,.25,.06);ram=S(t,(0,0.),(.78,0.),(1.,-.55),(1.16,1.),(1.24,.9),(1.6,0.)).item();lean=14-22*up+16*fist+24*max(0,ram)
    b.pelvis((0,L*(.93-.04*max(0,ram)),3-4.5*ram-1.5*fist),(lean*.4,-20*ram,0));b.set('waist',[lean*.6-r.rest['body'][0],-34*ram,4*ram]);feet(b,z=(L*.42,-L*.12),wide=1.3)
    sh=[b.at('arm_'+k,r.pivot['arm_'+k]) for k,_ in SIDE]
    for i,(k,s) in enumerate(SIDE):
        top=sh[i]+V(s*a*.16,a*.8,-a*.05);door=V(s*4.2,min(sh[i][1]+2,34),-12.6);d=np.linalg.norm(door-sh[i]);door=door if d<a else sh[i]+(door-sh[i])*(a/d*.98);side=sh[i]+V(s*a*.05,-a*.5,-a*.42)
        b.hand(k,mix(mix(door,top,up),side,E(t,.72,.92)*(1-E(t,1.36,1.6))),(s*1,-.2,.6),(0,.4,-1),on=None)
    b.set('neck',[-lean*.4-r.rest['neck'][0]*.4,0,0]);b.stare((0,-.03,-1),18*ram-9*fist,far=True);b.mouth(.35+.5*max(fist,max(0,ram)),.8)
def by_fire(b,t,w,bow=0.):
    """On the floor, knees up, back round."""
    r=b.r;b.pelvis((0,2.3,4),(-4,0,0));b.set('waist',[24+bow+.9*math.sin(w),0,0])
    for i,(k,s) in enumerate(SIDE):b.foot(k,(s*2.9,0,-3.6-i*1.6),(s*.35,1,-.6))
@act('warm',6.,True,only=['human'],hz=14)
def warm(b,t):
    """Hands to the fire. Rubs them, looks at the door, rubs them again."""
    w=6.2832*t/6;by_fire(b,t,w*2);rub=S(t,(0,1.),(2.4,1.),(2.9,0.),(5.2,0.),(5.8,1.),(6,1.)).item();q=math.sin(t*15)*rub;look=S(t,(0,0.),(2.6,0.),(3.1,1.),(4.6,1.),(5.2,0.),(6,0.)).item()
    for i,(k,s) in enumerate(SIDE):b.hand(k,V(s*(1.1+2.4*(1-rub)),11.5+.4*math.sin(w+i),-10.5+1.1*q*s),(s*1,-.5,.3),None,on=None)
    b.set('neck',[-8,34*look,0]);b.set('head',[-10+4*look,40*look,-3*look])
@act('doze',8.,True,only=['human'],hz=14)
def doze(b,t):
    """The head gets heavier. He is afraid to fall asleep, so it jerks up. It is heard how he breathes."""
    w=6.2832*t/8;k=S(t,(0,0.),(4.6,1.),(5.4,1.05),(5.56,-.18),(6.4,-.1),(8,0.)).item();by_fire(b,t,w*2,8*k)
    for i,(kk,s) in enumerate(SIDE):b.hand(kk,V(s*3.4,8.4-.6*k,-3.8-i),(s*1,-.3,.4),None,on=None)
    b.set('neck',[4+14*k,0,3*k]);b.set('head',[-2+30*k,0,7*k])

# ── in company ───────────────────────────────────────────────────────────
@act('stride',5.,True,hz=16)
def stride(b,t):
    """Caught in the middle of a run by somebody's eyes. Stands on what he stood on. Only the fingers have not understood yet."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t/5;tr=math.sin(6.2832*t*9)*max(0.,wob(t,.6,4,5))**2
    b.pelvis((0,L*.86,-L*.12),(9,0,2));b.set('waist',[pick(r,human=17,small=15,else_=10)+.5*math.sin(w),-9,0])
    b.foot('l',(r.stance*1.05,0,-L*.56),(.25,.1,-1));b.foot('r',(-r.stance*1.05,L*.16,L*.52),(-.25,.1,-1))
    for i,(k,s) in enumerate(SIDE):
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);b.hand(k,sh+V(s*a*(.2+.06*i),a*(-.02+.17*i)+.25*tr,-a*(.9-.12*i)),(s*1,-.5,.35),(s*-.1+.08*tr*s,.1,-1))
    b.set('neck',[-8,0,5]);b.stare((0,-.03,-1),13+1.6*tr,far=True);b.mouth(.5+.05*math.sin(w))
@act('tiptoe',6.,True,hz=16)
def tiptoe(b,t):
    """One knee up, a finger at the mouth: he has not been here at all."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t/6;q=.35*math.sin(w)+.25*math.sin(2*w+1)
    b.pelvis((r.stance*.8+q,L*.955,0),(2,0,-3-.6*q));b.set('waist',[13+.8*math.sin(w),8,3+1.2*q])
    b.foot('l',(r.stance*1.1,0,0),(.25,.1,-1));b.foot('r',(-r.stance*1.1,L*.42,-L*.3),(-.3,.4,-1),on=None)
    b.set('neck',[6,0,-6]);b.set('head',[4,-6,-19-1.5*q]);face_=b.at('head',r.skull+V(0,-r.half*.55,-r.half-pick(r,human=1.2,else_=3.)))
    b.hand('l',face_+V(1.1,-1.,-.4),(1,-.6,.2),(-.15,1,.2),on=None);sh=b.at('arm_r',r.pivot['arm_r']);b.hand('r',sh+V(-a*(.52+.03*q),-a*.42,a*.34),(-1,.2,.7),(-.6,-.3,.5))
@act('tally',6.,True,hz=20)
def tally(b,t):
    """Points at one, at the next one, at the next one. Then at somebody who is not there."""
    r=b.r;a,L=r.arm,r.hip;ang=S(t,(0,-34.),(.9,-34.),(1.2,-6.),(2.1,-6.),(2.4,24.),(3.3,24.),(3.9,62.),(5.2,62.),(5.8,-34.),(6,-34.)).item();p=sum(hit(t,x,.4,.1) for x in (.45,1.65,2.85,4.4));late=E(t,3.7,4.2)*(1-E(t,5.1,5.7))
    b.pelvis((0,L*.975,0),(1,0,0));b.set('waist',[8+3*p,-ang*.22,0]);feet(b,z=(-1.5,1.5),wide=1.15);sh=b.at('arm_r',r.pivot['arm_r']);d=turn((0,.04,-1),-ang)
    b.hand('r',sh+d*a*(.8+.15*p)+V(0,a*(.05+.07*p),0),(-1,-.5,.3),d,on=None);sl=b.at('arm_l',r.pivot['arm_l'])
    # The other hand bends its fingers.
    b.hand('l',sl+V(-a*.18,-a*(.42-.05*p),-a*.5),(1,-.4,.4),(-.4,.55,-.7),on=None)
    b.set('neck',[4,-ang*.3,0]);b.set('head',[3+9*p,-ang*.42,8+15*late]);b.mouth(.12+.3*p,.7)
@act('warden',8.,True,hz=16)
def warden(b,t):
    """Stands over somebody who may not go. The head goes round slowly, and from time to time everything stops."""
    r=b.r;a,L=r.arm,r.hip;w=6.2832*t/8;look=S(t,(0,0.),(1.6,46.),(2.6,46.),(4.4,-42.),(5.6,-42.),(5.72,-8.),(7.,-4.),(8,0.)).item();q=math.sin(w*2)
    b.pelvis((q*r.stance*.3,L*.9,L*.06),(6,look*.08,0));b.set('waist',[pick(r,human=26,small=22,else_=16)+1.6*math.sin(w*2-.6),look*.2,2*q]);feet(b,wide=1.7,z=(-L*.13,L*.13),knee=.5)
    for i,(k,s) in enumerate(SIDE):
        sh=b.at('arm_'+k,r.pivot['arm_'+k]);l=math.sin(w*2-1.1-.4*i);b.hand(k,sh+V(s*a*(.36+.03*l),-a*(.8-.02*l),-a*(.24+.05*l)),(s*1,.1,.7),(s*-.35,-.8,-.5))
    b.set('neck',[-10,look*.4,0]);b.set('head',[-9,look*.7,7*math.sin(w-.8)]);b.mouth(.16+.08*q)
@act('recoil',hz=30)
def recoil(b,t):
    """Hit from the side by somebody he did not count. Lets go, covers the face, looks out from behind the hand."""
    r=b.r;a,L=r.arm,r.hip;k=S(t,(0,0.),(.17,1.),(.4,.86),(.9,.55),(1.4,.18)).item();j=hit(t,.08,.5,.06);sh_=math.sin(t*54)*j;up=E(t,.12,.34)*(1-E(t,1.1,1.4)*.6)
    b.pelvis((2.2*k,L*(.98-.11*k),L*.16*k),(-13*k+sh_,14*k,-7*k));b.set('waist',[-16*k+20*E(t,.3,.7)*(1-E(t,1.,1.4)),24*k+2*sh_,-9*k])
    b.foot('l',(r.stance*1.35,0,L*.34*E(t,.02,.2)),(.4,.1,-1));b.foot('r',(-r.stance*1.35,0,-L*.1),(-.4,.1,-1))
    b.set('neck',[-10*j+6*k,18*k,0]);b.set('head',[-12*j+8*k,26*k,16*k+3*sh_]);b.mouth(.85*j+.12)
    cover=b.at('head',r.skull+V(-1.5,0,-r.half-pick(r,human=2.,else_=3.5)));b.hand('r',mix(hang(b,'r',-1,-1,2.2,.96),cover,up),(-1,-.3,.3),mix((0,-1,-.1),(.5,.7,-.2),up))
    sl=b.at('arm_l',r.pivot['arm_l']);b.hand('l',mix(hang(b,'l',1,-1,2.2,.96),sl+V(a*.62,a*(.1-.25*E(t,.4,1.2)),a*.35),E(t,0,.3)*(1-.8*E(t,.6,1.4))),(1,-.2,.6),(.6,-.3,.4))

# ── the body of the player ───────────────────────────────────────────────
dolls=[]
def doll(name,length,loop=False,hz=20):return lambda f:dolls.append((name,length,loop,hz,f)) or f
def down(b,k,at,y=2.3,side=0.):
    """Falling on the back: k from 0 to 1, at is where the hips end, along Z."""
    b.set('root',[-90*k,0,side],[0,y*k+2.5*math.sin(math.pi*k),(at-12)*k])
@doll('crush','crush',hz=24)
def v_crush(b,t):
    j=sum(hit(t,a,.34,.05)*(.55+.25*i) for i,a in enumerate(JERKS));last=hit(t,2.2,.4,.05);pre=E(t,1.75,2.1)*(1-E(t,2.12,2.2));dead=E(t,2.2,2.26);tr=math.sin(t*77)*(.4+j)*(1-dead);on=E(t,0,.12);fall=S(t,(0,0.),(2.36,0.),(2.72,.7),(2.86,1.),(3,.97))
    # Knees give way, the arms pull at his wrists until there is nobody to pull.
    b.set('root',[2.5*j*(1-dead),0,0],[.2*tr,0,0]);b.set('waist',[4*pre-4*j,2*tr,0])
    x=S(t,(0,1.),(.46,1.),(.52,.9),(1.01,.92),(1.07,.8),(1.51,.83),(1.57,.7),(2.12,.74),(2.2,.42),(3,.44));y=S(t,(0,1.),(.46,1.),(.52,1.05),(1.07,1.1),(1.57,1.13),(2.12,1.12),(2.2,.36),(2.3,.44),(2.45,.4),(3,.4));z=S(t,(0,1.),(1.07,1.05),(1.57,1.1),(2.12,1.1),(2.2,1.3),(3,1.24))
    b.set('head',[-8*on+4*tr+18*dead,3*tr,3*tr+9*dead],[0,.6*pre,0],[x,y,z])
    g=mix(1,0,dead)
    for i,(k,s) in enumerate((('rightarm',-1),('leftarm',1))):q=math.sin(t*(11+2*i)+i)*(1-dead);b.set(k,[-(128+16*q)*on*g-S(t,(2.2,0.),(2.4,-22.),(2.7,6.),(3,0.)),-(-20)*s*on*g,s*-(16+6*q)*on*g-s*6*dead])
    for i,(k,s) in enumerate((('rightleg',-1),('leftleg',1))):q=math.sin(t*(9+i)+i*2)*(1-dead);b.set(k,[(7*q+12*j)*on*(1 if i else -1),0,s*-(4+3*pre)])
    # Falls away from him, so that everything stays in sight.
    if fall>0:b.set('root',[-89*fall,0,5*fall],[0,2.2*fall,-5*fall])
@doll('neck','neck',hz=24)
def v_neck(b,t):
    a=S(t,(0,0.),(.5,0.),(1.1,-17.),(1.44,-24.),(1.5,118.),(1.6,108.),(2.4,104.));dead=E(t,1.5,1.54);on=E(t,.2,.5);tr=math.sin(t*66)*E(t,.4,1.4)*(1-dead);f=S(t,(0,0.),(1.72,0.),(2.,.34),(2.22,1.),(2.3,.97),(2.4,1.))
    b.set('head',[-10*on*(1-dead)+16*dead,a,-9*on*(1-dead)+22*dead+tr]);b.set('waist',[-5*on*(1-dead)+tr,a*.1,0]);buck=E(t,1.56,1.9)*(1-f)
    for i,(k,s) in enumerate((('rightarm',-1),('leftarm',1))):q=math.sin(t*(13+3*i)+i)*(1-dead);b.set(k,[-(134+14*q)*on*(1-dead)-S(t,(1.5,0.),(1.62,-20.),(1.8,8.),(2.4,16.+30*i)),18*s*on*(1-dead),s*-(20+5*q)*on*(1-dead)-s*(8+26*f)*dead])
    b.set('rightleg',[7*tr-20*buck,0,3+4*f]);b.set('leftleg',[-7*tr+14*buck,0,-3-6*f]);b.set('root',[88*f+7*buck,0,-4*f],[0,2.1*f-1.2*buck*0,5*f])
@doll('maul','maul',hz=24)
def v_maul(b,t):
    k=S(t,(0,0.),(.08,.04),(.36,1.),(.42,.96),(.5,1.));blows=(.62,.86,1.08,1.28,1.5,1.62);j=sum(hit(t,x,.2,.05) for x in blows);side=sum(hit(t,x,.25,.05)*(1 if i%2 else -1) for i,x in enumerate(blows));out=E(t,1.7,2.1);fight=(1-out)
    # The hips end so that the body lies under him, not in front of him.
    b.set('root',[-90*k,0,2.5*side],[0,2.4*k+3*math.sin(math.pi*min(1,k)),-17*k]);b.set('waist',[-14*E(t,.0,.14)*(1-k)+9*j*k,0,3*side])
    b.set('head',[-22*(1-E(t,.36,.5))*E(t,0,.12)+10*k*fight-6*j,24*side+34*out,8*side])
    for i,(n,s) in enumerate((('rightarm',-1),('leftarm',1))):
        q=math.sin(t*(17+2*i)+i*1.7);b.set(n,mix(mix([-60,0,s*-46],[-(142+7*q)-9*j,s*24,s*-34],E(t,.3,.5)),[-12+20*i,0,s*-(52+18*i)],out)*E(t,0,.16))
    for i,(n,s) in enumerate((('rightleg',-1),('leftleg',1))):q=math.sin(t*(10+i)+i*2.4);b.set(n,[(-36-26*q)*k*fight*(1 if t>.3 else .6)-4*out*(1+i),0,s*-(6+7*out)])
@doll('drag',30.,True,hz=8)
def v_drag(b,t):
    """On the back, one leg in his hand. The head knocks on every bump."""
    w=6.2832*t*1.2;n=math.sin(w);m=math.sin(w*2-.5);j=wob(t,.5,2,30);b.set('root',[-90+2*n,3*j,2*n],[.3*n,2.4+.3*abs(m),-21.4]);b.set('waist',[2*m,2*n,0]);b.set('head',[14+8*abs(m),26*j,10*n])
    b.set('rightleg',[-54+2*m,0,-4]);b.set('leftleg',[-6+4*n,0,-15-4*j]);b.set('rightarm',[-158+8*n,0,-20-5*j]);b.set('leftarm',[-148-8*n,0,26+6*j])
@doll('held',30.,True,hz=10)
def v_held(b,t):
    """Off the ground. The legs look for it."""
    c=min(1,t/1.) if t<29 else 1;w=6.2832*t;kick=E(math.sin(w/3.),-.2,.8);j=wob(t,.7,1,30);b.set('root',[3+3*j,4*math.sin(w/6),3*math.sin(w/3)],[0,9+.4*math.sin(w/2),0]);b.set('head',[-24+4*j,6*wob(t,1.2,4,30),4*j]);b.set('waist',[-4,0,2*j])
    b.set('rightleg',[(8+30*kick)*math.sin(w*1.5)+4,0,3]);b.set('leftleg',[-(8+30*kick)*math.sin(w*1.5+.5)+4,0,-3]);b.set('rightarm',[-136+7*math.sin(w*1.1),18*-1,18]);b.set('leftarm',[-132-7*math.sin(w*1.3),18,-18])
@doll('sleep',30.,True,hz=10)
def v_sleep(b,t):
    """Awake, on the back, and only the fingers obey."""
    w=6.2832*t/5;f=max(0,wob(t,.35,3,30))**2;s=math.sin(t*6.2832*9)*f;g=math.sin(t*6.2832*8+1)*max(0,wob(t,.3,7,30))**2
    b.set('root',[-90,0,0],[0,2.3,-16]);b.set('waist',[.9*math.sin(w),0,0]);b.set('head',[13+.8*math.sin(w-.6),0,1.5]);b.set('rightarm',[-3+2.6*s,0,7+1.6*s]);b.set('leftarm',[-3+2.6*g,0,-7-1.6*g]);b.set('rightleg',[0,0,3.5]);b.set('leftleg',[0,0,-3.5])
@doll('fall',1.6,hz=24)
def v_fall(b,t):
    """The knees go first, then everything to the side."""
    k=S(t,(0,0.),(.3,.1),(.62,.45),(.86,1.),(.95,.96),(1.05,1.),(1.6,1.));b.set('root',[-26*S(t,(0,0.),(.4,.4),(.9,0.)),0,88*k],[-9*k,3.9*k,0]);b.set('waist',[14*E(t,.1,.5),0,-8*math.sin(math.pi*k)]);b.set('head',[20*E(t,0,.35),0,S(t,(0,0.),(.5,-18.),(.86,-14.),(.95,12.),(1.2,6.))])
    b.set('rightarm',[S(t,(0,0.),(.4,-24.),(.95,-46.),(1.6,-40.)),0,S(t,(0,0.),(.5,24.),(1,8.))]);b.set('leftarm',[S(t,(0,0.),(.5,14.),(1,-58.),(1.6,-62.)),0,S(t,(0,0.),(.5,-30.),(.92,-8.),(1.2,14.))]);b.set('rightleg',[-20*k,0,3*k]);b.set('leftleg',[S(t,(0,0.),(.35,-24.),(1,-38.)),0,-4*(1-k)])

DOLL=Doll()
@doll('rip','rip',hz=24)
def v_rip(b,t):torn(b,t)
@doll('behead','behead',hz=24)
def v_behead(b,t):
    """The hands hold his wrists, then nothing. The knees understand it last."""
    c,a,off=loosed(t);live=1-E(t,OFF,OFF+.08);on=E(t,.15,.4);q=math.sin(t*15)*on*live;f=S(t,(0,0.),(2.34,0.),(2.62,.3),(2.9,1.),(2.98,.96),(3.06,1.),(3.4,1.)).item();lift=2.6*E(t,1.5,2.02)*live
    b.set('root',[10*q*.25,0,0],[0,lift,0]);down(b,f,9.);b.set('waist',[4*q*.4-5*(1-live)*(1-f),0,0])
    for i,(k,s) in enumerate((('rightarm',-1),('leftarm',1))):p=math.sin(t*(12+2*i)+i*2);b.set(k,[-(136+13*p)*on*live-(1-live)*S(t,(0,60.),(2.2,60.),(2.7,18.),(3.4,14.)).item(),18*s*on*live,s*-(17+5*p)*on*live-s*(8+22*f)*(1-live)])
    for i,(k,s) in enumerate((('rightleg',-1),('leftleg',1))):b.set(k,[(22*math.sin(t*14+math.pi*i))*on*live*(.4+E(t,1.5,1.7))+(-16+22*i)*(1-live)*(1-f*.5),0,-s*(3+4*f)])
    # The head stays between his palms, whatever happens to the rest.
    m=V(-c[0],c[1],-16-c[2])/np.array([PX,PX,PX]);p=np.array([0,24.,0])*F;R=rot([6*(1-off),a,0]);mid_=np.array([0,28.,0])*F-p;b.carry('head',move(m*F-R[:3,:3]@mid_)@lin(R)@move(-p))
@doll('bound',24.,True,hz=10)
def v_bound(b,t):
    """On the knees, hands behind the head: may not get up. Shakes, looks up from time to time."""
    w=6.2832*t/6;c=max(0.,wob(t,.4,2,24))**2;q=math.sin(6.2832*t*5)*(.35+.9*c);up=max(0.,math.sin(6.2832*t/12-1.))**3
    # The knee is where the sole was: the shins of the player do not bend, so the legs go back along the floor.
    b.set('root',[0,0,0],[.12*q,-9.7,0]);b.set('rightleg',[86,0,3]);b.set('leftleg',[86,0,-3]);b.set('waist',[17+1.2*math.sin(w)-9*up,1.2*q,.8*math.sin(w-.5)])
    b.set('head',[24-46*up+1.5*q,14*math.sin(w/2)*(1-up),2*q])
    for i,(k,s) in enumerate((('rightarm',-1),('leftarm',1))):b.set(k,[-(152-5*math.sin(w-.4*i))+3*q,s*34,s*-28])

@doll('hoist','hoist',hz=24)
def v_hoist(b,t):
    """By the head, up. The legs do not understand it at first."""
    on=E(t,.2,.34);air=E(t,.95,1.15);dead=E(t,2.93,3.02);j=sum(hit(t,x,.3,.05) for x in YANK);q=math.sin(t*15)*(on*.35+air)*(1-dead);tr=math.sin(t*71)*on*(1-dead)
    b.set('root',[5*q*air-3*j,3*tr,2*tr],[.3*tr,1.4*on+swallow(t),-.6*q*air]);b.set('waist',[-5*air+2*q,0,2*tr]);b.set('head',[-9*on+2*tr,0,3*tr],[0,.5*on+.5*j,0],[1-.04*j,1+.06*j,1])
    for i,(k,s) in enumerate((('rightarm',-1),('leftarm',1))):p=math.sin(t*(12+2*i)+i*2)*(1-dead);b.set(k,[-(166+9*p)*on*(1-.86*dead),0,s*(13+5*p)*on*(1-dead)-s*7*dead])
    for i,(k,s) in enumerate((('rightleg',-1),('leftleg',1))):b.set(k,[((44 if air>.5 else 12)*air+7*on)*math.sin(t*15+math.pi*i)*(1-dead)+3*dead,0,-s*(4+7*air*abs(q))*(1-dead)])
@doll('drown','drown',hz=24)
def v_drown(b,t):
    """The surface is right there. Every kick is smaller than the one before."""
    on=E(t,.1,.45);life=S(t,(0,0.),(.4,1.),(1.3,1.),(2.2,.55),(2.85,.12),(3.05,0.),(3.6,0.)).item();gone=E(t,2.8,3.4);j=hit(t,.45,.4,.06)+.7*hit(t,1.5,.5,.06)+.8*hit(t,2.4,.5,.06);q=math.sin(t*11)*life
    b.set('root',[-9*on+3*q,4*math.sin(t*2.3)*on,3*math.sin(t*1.7)*on],[0,-1.3*j,0]);b.set('waist',[-8*on+4*q+13*gone,0,3*q]);b.set('head',[-34*on*(1-gone)+24*gone+4*q,9*math.sin(t*6)*life,5*q+10*gone])
    for i,(k,s) in enumerate((('rightarm',-1),('leftarm',1))):
        p=math.sin(t*(8.5+i)+i*2.1);b.set(k,mix([-(158+22*p*life),0,s*(10+14*p*life)],[-(66+6*math.sin(t*1.6+i)),0,-s*(38+4*math.sin(t*1.3+i))],gone)*on)
    for i,(k,s) in enumerate((('rightleg',-1),('leftleg',1))):b.set(k,[(34*math.sin(t*11+math.pi*i)*life+9*gone*(1 if i else -.4))*on,0,-s*(4+6*gone)])
@doll('under','under',hz=24)
def v_under(b,t):
    """Falls on the face. Then everything the fingers find goes with them."""
    s,q,th=swallowed(t);k=S(t,(0,0.),(.36,0.),(.7,1.),(.78,.95),(.88,1.),(3.6,1.)).item();live=E(t,.85,1.)*(1-E(t,2.98,3.04));o=E(s,12,30);scr=math.sin(t*9.5)
    b.set('root',[k*(90-th),0,3*math.sin(t*5)*live],[0,(q[1])*k,q[2]*k]);b.set('waist',[-12*live*(1-o)+(th*.55)*o-14*hit(t,.36,.3),4*scr*live,0]);b.set('head',[-34*live-8*(1-live)*k,14*scr*live,6*scr*live])
    for i,(n,x) in enumerate((('rightarm',-1),('leftarm',1))):
        p=math.sin(t*9.5+math.pi*i);fall=S(t,(0,0.),(.36,0.),(.55,-70.),(.78,-128.),(1.,-164.),(3.6,-172.)).item();b.set(n,[fall+13*p*live*(1-o*.6),0,x*(4+9*p)*live])
    for i,(n,x) in enumerate((('rightleg',-1),('leftleg',1))):b.set(n,[(9*math.sin(t*12+math.pi*i)*live*(1-o)),0,-x*1.5])

@doll('snatch','snatch',hz=24)
def v_snatch(b,t):
    """Faces the window. The hand is as wide as the chest. The feet look for something to hold on to, then for the floor."""
    k=tugged(t);on=E(t,.32,.42);lift=3.4*E(t,.42,.6);th=through(t);gone=S(t,(2.66,0.),(3.1,1.),(9,1.)).item();j=sum(hit(t,x+.08,.35,.08) for x in TUG);q=math.sin(t*14)*on*(1-gone);tr=math.sin(t*63)*on*(1-th)
    # Forward is where the window is. In the end the head goes first.
    b.set('root',[-7*on*(1-th)-13*j*(1-th)+86*th,3*q*(1-th),2*tr],[.3*tr,(lift+.6*q)*(1-th)+22*th,-k-32*gone-6*th]);b.set('waist',[10*on+16*j*(1-th),0,2*q]);b.set('head',[-22*on*(1-th)-20*th+20*j,9*q,4*tr])
    for i,(n,s) in enumerate((('rightarm',-1),('leftarm',1))):p=math.sin(t*(13+2*i)+i*2);b.set(n,mix([(-74-14*p)*on-20*j,s*20*on,s*-(8+8*p)*on],[-164+8*p,0,s*-(12+4*p)],th))
    for i,(n,s) in enumerate((('rightleg',-1),('leftleg',1))):p=math.sin(t*12+math.pi*i);b.set(n,[(-26*j+(24*p+8)*on)*(1-th)+(10+16*p*(1-gone))*th,0,-s*(3+3*abs(p))])

# ── baking ───────────────────────────────────────────────────────────────
speed=lambda k:f'variable.phase * {k/360:.6f}'
# What is on the screen just before. The angles of both have to be written in the same way.
AFTER={'cling_stare':('cling',0),'ceiling':('cling',0),'drop':('cling',0),'crush':('grab',.7),'maul':('grab',.7),'neck':('grab',.7),'rip':('grab',.7),'behead':('grab',.7),'grab':('rush',.25),'sit_up':('tucked',0),'snatch':('hark',0)}
def one(job):
    """One movement on one body."""
    i,key,once=job
    if i<0:
        name,length,loop,hz,f=dolls[-1-i];return 'victim_'+name,bake(Doll(),f,once[length] if isinstance(length,str) else length,loop,hz)
    name,length,loop,only,update,hz,f=acts[i];u={'pace':PACE,'cadence':RUSH,'stalk':STALK,'heron':HERON}.get(update)
    x=AFTER.get(name);return f'{name}_{key}',bake(Rig(key),f,once.get(name,length),loop,hz,None if u is None else speed(u[key]),x and (next(a[6] for a in acts if a[0]==x[0]),x[1]))
def build(once):
    jobs=[(i,key,once) for i,a in enumerate(acts) for key in a[3] or [k for k in BODIES if k!='tall' or a[0] in TALL]]+[(-1-i,'',once) for i in range(len(dolls))]
    with ProcessPoolExecutor(min(4,os.cpu_count() or 1)) as pool:out=dict(pool.map(one,jobs))
    aim_ups(out)
    for n in [n for n in out if n.startswith('victim_')]:
        # Every bone is named, otherwise it goes on walking or looking where the camera looks.
        c=out[n];c['bones']={b:{'rotation':[0,0,0],**c['bones'].get(b,{})} for b in Doll().bones};out[n]={**{k:v for k,v in c.items() if k!='bones'},'override_previous_animation':True,'bones':c['bones']}
    return out
def aim_ups(out):
    """The head on a wall and on a ceiling follows the player, so these angles are not baked but counted in the game."""
    # He never looks higher than this: the ceiling is right behind his head.
    look='math.max(variable.look, 28.0)'
    for key in BODIES:
        if key=='tall':continue
        c=out['cling_stare_'+key]['bones'];K=lambda *k:{f'{t:.2f}':v for t,v in k}
        c['neck']={'rotation':K((0,[7,0,6]),(.5,[6,0,6]),(1.4,[f'0.45 * {look} - 34.0',0,'-0.4 * variable.turn']),(2.3,[f'0.9 * {look} - 80.0',0,'-0.85 * variable.turn']),(2.6,[f'{look} - 88.0',0,'-variable.turn']),(4.6,[f'{look} - 88.0',0,'-variable.turn']))}
        # Three clicks in the neck.
        c['head']={'rotation':K((0,[5,0,12]),(1.4,[0,0,20]),(2.5,[-6,0,26]),(2.57,[-8,0,58]),(3.1,[-8,0,62]),(3.17,[-10,0,104]),(4.6,[-10,0,110]))}
        if key in BED:
            c=out['sit_up_'+key]['bones'];rest=Rig(key).rest['head'];turns={t:v for t,v in c['head']['rotation'].items() if float(t)<2.6}
            # Three clicks to the side where the player is.
            for t,k in ((2.62,0),(2.68,.4),(2.94,.4),(3.,.75),(3.24,.75),(3.3,1.02),(3.6,1.)):turns[f'{t:.2f}']=[18-14*k-rest[0],f'{k} * variable.turn',(12*k if k<1 else 14)-rest[2]]
            c['head']['rotation']=turns
        c=out['wall_'+key]['bones'];side=lambda n:f'math.clamp(2.2 * variable.turn, -{n}.0, {n}.0)'
        for bone,n in (('neck',70),('head',88)):
            ch=c.setdefault(bone,{}).get('rotation',[0,0,0]);ch=ch if isinstance(ch,dict) else {'0.0':ch};c[bone]['rotation']={t:[v[0],side(n),v[2]] for t,v in ch.items()}
