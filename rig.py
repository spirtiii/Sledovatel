"""Skeletons of the Witness and the animator's tools: smooth curves, hands and feet that stay where they are put, baking.
moves.py describes a movement once, in blocks and pixels of the world. Here it is solved for every length of arm and leg.
Pixels are those of the geometry: -Z is forward, -X is the right hand, Y=0 is the floor under the entity."""
import json, math
import numpy as np
from pathlib import Path
from view import rot, move, lin
# One body for each set of proportions. The key is the name used in clips and in variable.<key>.
BODIES={'human':'double','watcher':'watcher','crawler':'crawler','hollow':'hollow','porter':'porter','small':'small','tall':'tall'}
F=np.array([-1.,1.,1.])

# ── curves ───────────────────────────────────────────────────────────────
def S(t,*keys):
    """Smooth curve through (time, value) without overshoot. Values are numbers or lists."""
    ts=[k[0] for k in keys]
    if t<=ts[0]:return np.array(keys[0][1],float)
    if t>=ts[-1]:return np.array(keys[-1][1],float)
    v=[np.array(k[1],float) for k in keys];n=len(ts)
    i=next(i for i in range(n-1) if ts[i]<=t<=ts[i+1])
    d=lambda j:(v[j+1]-v[j])/(ts[j+1]-ts[j])
    def m(j):
        if j in (0,n-1):return np.zeros_like(v[0])
        a,b=d(j-1),d(j)
        with np.errstate(all='ignore'):return np.where(a*b>0,2*a*b/np.where(a+b==0,1,a+b),0.)
    h=ts[i+1]-ts[i];k=(t-ts[i])/h;k2=k*k;k3=k2*k
    return (2*k3-3*k2+1)*v[i]+(k3-2*k2+k)*h*m(i)+(3*k2-2*k3)*v[i+1]+(k3-k2)*h*m(i+1)
def E(t,a,b):
    """0 before a, 1 after b, soft in between."""
    k=min(1,max(0,(t-a)/(b-a)));return k*k*(3-2*k)
def hit(t,at,back=.35,rise=.05):
    """A jerk: up in rise seconds, then dying away."""
    if t<at-rise:return 0.
    return (t-at+rise)/rise if t<at else math.exp(-(t-at)/back*3)
def wob(t,f,seed=0.,loop=None):
    """Living noise from -1 to 1 with about f movements a second. With loop it repeats after that many seconds."""
    f=[round(f*k*loop)/loop for k in (1,1.7,2.9)] if loop else (f,f*1.7,f*2.9)
    return sum(a*math.sin(6.2832*(x*t)+seed*(1.3+j*2.1)) for j,(x,a) in enumerate(zip(f,(.55,.3,.15))))
def tri(a):return math.sin(math.radians(a))
unit=lambda v:np.asarray(v,float)/max(1e-9,np.linalg.norm(v))

# ── skeleton ─────────────────────────────────────────────────────────────
def euler(m,near=(0,0,0)):
    """Angles for the file out of a matrix. Of the two answers take the one closer to near."""
    s=max(-1,min(1,-m[2,0]));b=math.asin(s)
    if abs(s)>.9999:a,c=math.atan2(-m[1,2],m[1,1]),0.
    else:a,c=math.atan2(m[2,1],m[2,2]),math.atan2(m[1,0],m[0,0])
    best=None
    for q in ((a,b,c),(a+math.pi,math.pi-b,c+math.pi)):
        d=np.degrees([-q[0],-q[1],q[2]]);d=d-360*np.round((d-near)/360);k=np.abs(d-near).sum()
        if best is None or k<best[0]-1e-6:best=(k,d)
    return best[1]
class Rig:
    def __init__(self,key):
        self.key=key;self.name=BODIES[key]
        geo=json.loads(Path(f'RP/models/entity/{self.name}.geo.json').read_text())['minecraft:geometry'][0]
        self.geo=geo;self.bones={b['name']:b for b in geo['bones']}
        self.pivot={k:np.array(b['pivot'],float) for k,b in self.bones.items()}
        self.rest={k:np.array(b.get('rotation',[0,0,0]),float) for k,b in self.bones.items()}
        self.parent={k:b.get('parent') for k,b in self.bones.items()}
        p=self.pivot;self.human=key=='human'
        self.hip=p['leg_l'][1];self.top=p['arm_l'][1];self.wide=p['arm_l'][0];self.stance=p['leg_l'][0]
        self.wrist={k:p['hand_'+k].copy() if 'hand_'+k in p else np.array([(-6 if k=='r' else 6),12.,0.]) for k in 'rl'}
        self.sole={k:np.array([p['shin_'+k][0],0.,0.]) for k in 'rl'}
        self.arm=self.top-self.wrist['l'][1];self.neck=p['neck'][1];self.face=p['head'].copy()
        # The middle of the head, for grips and stares.
        self.skull=np.array([0,{'human':28,'watcher':46.5,'crawler':37,'hollow':30,'porter':51,'small':17.4,'tall':74.5}[key],-.5 if self.human else -.7 if key=='small' else -2.])
        self.half={'human':4,'watcher':5.5,'crawler':4,'hollow':6.5,'porter':5.5,'small':4.,'tall':3.6}[key]
        self.palm=0. if self.human else 1.4 if key=='small' else 1.6
    def corners(self):
        """Every cube as eight points, by bones."""
        if hasattr(self,'_c'):return self._c
        self._c={}
        for b in self.geo['bones']:
            # Hair goes wherever it falls.
            if b['name']=='hair':continue
            pts=[]
            for c in b['cubes']:
                i=c.get('inflate',0);o=np.array(c['origin'],float)-i;s=np.array(c['size'],float)+2*i;q=(np.array([[x,y,z] for x in (0,1) for y in (0,1) for z in (0,1)])*s+o)*F
                if 'rotation' in c:p=np.array(c['pivot'],float)*F;q=(q-p)@rot(c['rotation']).T+p
                pts.append(q)
            if pts:self._c[b['name']]=np.concatenate(pts)
        return self._c
def player():
    """Bones of the vanilla geometry.humanoid.custom. Only pivots matter for the animations of the victim."""
    b=lambda n,p,q=None:{'name':n,'pivot':p,'cubes':[],**({'parent':q} if q else {})}
    return {'bones':[b('root',[0,0,0]),b('waist',[0,12,0],'root'),b('body',[0,24,0],'waist'),b('head',[0,24,0],'body'),b('leftarm',[5,22,0],'body'),b('rightarm',[-5,22,0],'body'),b('leftleg',[1.9,12,0],'root'),b('rightleg',[-1.9,12,0],'root')]}
class Doll(Rig):
    def __init__(self):
        self.key=self.name='player';self.geo=player();self.bones={b['name']:b for b in self.geo['bones']}
        self.pivot={k:np.array(b['pivot'],float) for k,b in self.bones.items()};self.rest={k:np.zeros(3) for k in self.bones};self.parent={k:b.get('parent') for k,b in self.bones.items()};self.hip=12;self.human=True
class Body:
    """A pose being built. Order matters: the trunk first, then hands and feet."""
    def __init__(self,rig,last=None):
        self.r=rig;self.a={};self.last=last or {}
    def set(self,bone,rotation=None,position=None,scale=None):
        o=self.a.setdefault(bone,{'rotation':np.zeros(3),'position':np.zeros(3),'scale':np.ones(3)})
        if rotation is not None:o['rotation']=o['rotation']+np.array(rotation,float)
        if position is not None:o['position']=o['position']+np.array(position,float)
        if scale is not None:o['scale']=o['scale']*np.array([scale]*3 if np.isscalar(scale) else scale,float)
        return self
    def world(self,n):
        if n is None:return np.eye(4)
        o=self.a.get(n);p=self.r.pivot[n]*F;r=self.r.rest[n]
        if o is None:return self.world(self.r.parent[n])@move(p)@lin(rot(r))@move(-p)
        return self.world(self.r.parent[n])@move(p+o['position']*F)@lin(rot(r+o['rotation']))@lin(np.diag(o['scale']))@move(-p)
    def at(self,n,point):
        """Where a point of the model is now."""
        return (self.world(n)@np.r_[np.asarray(point,float)*F,1])[:3]*F
    def limb(self,a,b,tip,goal,pole,flex):
        """Two bones to a point. pole is where the elbow looks, flex is the sign of its bending."""
        r=self.r;W=self.world(r.parent[a]);I=np.linalg.inv(W)
        A,B=r.pivot[a]*F,r.pivot[b]*F;C=np.asarray(tip,float)*F
        v=(I@np.r_[np.asarray(goal,float)*F,1])[:3]-A;q=I[:3,:3]@(np.asarray(pole,float)*F)
        d1,d2=B-A,C-B;full=np.linalg.norm(d1+d2);D=np.linalg.norm(v)
        lo,hi=0.,165.
        if D<full-.02:
            for _ in range(26):
                m=(lo+hi)/2
                if np.linalg.norm(d1+rot([flex*m,0,0])@d2)>D:lo=m
                else:hi=m
        th=flex*lo;e=unit(d1+rot([th,0,0])@d2);vh=unit(v);q=q-(q@vh)*vh
        if np.linalg.norm(q)<1e-4:q=np.array([0,.01,1.])
        ax=unit(np.array([1.,0,0])-e[0]*e);to=unit(np.cross(vh,unit(q)))*(1 if flex>0 else -1)
        R=np.stack([vh,to,np.cross(vh,to)],1)@np.stack([e,ax,np.cross(e,ax)],1).T
        self.a.pop(a,None);self.a.pop(b,None)
        self.set(a,euler(R,self.last.get(a,np.zeros(3))));self.set(b,[th,0,0])
        self.last[a]=self.a[a]['rotation'].copy()
        return self
    def press(self,bones,on):
        """How far these bones have gone into the surface: a push back to it. on: floor, ceiling (16) or wall (-8)."""
        if not on:return None
        i,lim,way={'floor':(1,-.3,1),'ceiling':(1,16.2,-1),'wall':(2,-8.5,1)}[on];x=[]
        for n in bones:
            if n in self.r.corners():m=self.world(n);x.append((self.r.corners()[n]@m[:3,:3].T+m[:3,3])[:,i])
        x=np.concatenate(x);d=(lim-x.min()) if way>0 else (lim-x.max())
        if d*way<.05:return None
        v=np.zeros(3);v[i]=d;return v
    def hand(self,k,goal,pole=(0,-.3,1),lay=None,flex=-1,on='floor'):
        """The wrist (or the fist of a human) goes to goal. lay is where the fingers point. on is the surface it must not enter."""
        g=np.asarray(goal,float)
        if pole is None:
            # A hinge like that of a real elbow: behind a hanging arm, under a stretched one, in front of a raised one. It never swings round.
            v=unit(g-self.at('arm_'+k,self.r.pivot['arm_'+k]));pole=-np.cross([1.,0,0],v)+[(-.3 if k=='r' else .3),0,0]
        for i in range(4):
            self.limb('arm_'+k,'fore_'+k,self.r.wrist[k],g,pole,flex)
            if lay is not None and not self.r.human:self.point('hand_'+k,lay)
            v=self.press(('fore_'+k,'hand_'+k),on) if i<3 else None
            if v is None:break
            g=g+v
        return self
    def foot(self,k,goal,pole=(0,.2,-1),flex=1,on='floor'):
        g=np.asarray(goal,float)
        for i in range(3):
            self.limb('leg_'+k,'shin_'+k,self.r.sole[k],g,pole,flex);v=self.press(('shin_'+k,),on) if i<2 else None
            if v is None:break
            g=g+v
        return self
    def point(self,bone,d):
        """Turn a bone that hangs down so that it points along d. No twist."""
        W=self.world(self.r.parent[bone]);d=unit(W[:3,:3].T@(np.asarray(d,float)*F));a=np.array([0,-1.,0]);c=a@d;x=np.cross(a,d)
        K=np.array([[0,-x[2],x[1]],[x[2],0,-x[0]],[-x[1],x[0],0]])
        R=np.eye(3)+K+K@K/(1+c) if c>-.999 else np.diag([1.,-1,-1])
        self.a.pop(bone,None);self.set(bone,euler(R,self.last.get(bone,np.zeros(3))));self.last[bone]=self.a[bone]['rotation'].copy()
        return self
    def box(self,skip=(),only=None):
        """Bounds of the whole body or of some bones: two corners."""
        P=[]
        for n,q in self.r.corners().items():
            if n in skip or only and n not in only:continue
            m=self.world(n);P.append(q@m[:3,:3].T+m[:3,3])
        P=np.concatenate(P)*F;return P.min(0),P.max(0)
    def carry(self,bone,m):
        """Put a bone into a given place of the world: m is its full matrix, as world() gives it."""
        P=self.world(self.r.parent[bone]);p=self.r.pivot[bone]*F;L=np.linalg.inv(P)@m
        q=(L@np.r_[p,1])[:3]-p;self.a.pop(bone,None)
        self.set(bone,euler(L[:3,:3],self.last.get(bone,np.zeros(3)))-self.r.rest[bone],q*F);self.last[bone]=self.a[bone]['rotation']+self.r.rest[bone]
        return self
    def pelvis(self,at,rot_=(0,0,0)):
        """The middle of the hips goes to at, the whole body turns around it."""
        self.a.pop('root',None);h=(rot(rot_)@np.array([0,self.r.hip,0]))*F
        return self.set('root',rot_,np.asarray(at,float)-h)
    def shoulders(self,y,z,hips,x=0.,twist=0.,roll=0.,bend=0.):
        """Bow until the shoulders are at the height y and the distance z. The hips stay at the height hips."""
        T=self.r.top-self.r.hip;a=math.degrees(math.acos(max(-.99,min(1,(y-hips)/T))))
        self.pelvis((x,hips,z+T*tri(a)));self.a.pop('waist',None);self.set('waist',[a-self.r.rest['body'][0]+bend,twist,roll]);return self
    def stare(self,to,roll=0.,up=(0,1,0),far=False):
        """The face looks at the point to (or along the direction to, when far). Set the neck before."""
        P=self.world(self.r.parent['head']);d=np.asarray(to,float)
        if not far:d=d-(P@np.r_[self.r.skull*F,1])[:3]*F
        z=-unit(d*F);y=np.asarray(up,float)*F;y=y-(y@z)*z
        if np.linalg.norm(y)<.05:y=np.array([0,.01,-1.])-0*z;y=y-(y@z)*z
        y=unit(y);x=np.cross(y,z);c,s=math.cos(math.radians(roll)),math.sin(math.radians(roll))
        M=np.stack([x*c+y*s,y*c-x*s,z],1);o=self.a.pop('head',None);rest=self.r.rest['head']
        a=euler(P[:3,:3].T@M,self.last.get('head',np.zeros(3)));self.last['head']=a;self.set('head',a-rest)
        if o:self.set('head',None,o['position'],o['scale'])
        return self
    def mouth(self,open_,wide=1.,smile=0.):
        """Jaw of a beast, leaf of the porter, a black slit on a human face. open_ is 0..1."""
        if self.r.human:
            if open_>.02 or smile>.02:self.set('maw',None,[0,-.1,-.55],[max(.05,wide*(.6+.45*smile)),max(.05,min(1.15,1.3*open_)),1])
        elif self.r.key=='porter':self.set('leaf',[0,-122*min(1,open_*1.4),0])
        if not self.r.human:self.set('jaw',[62*open_,0,0])
        return self
def solve(f,x,steps=14,h=.02):
    """Small Newton: numbers x which bring the list f(x) to zero."""
    x=np.array(x,float)
    for _ in range(steps):
        y=np.array(f(x),float)
        if np.abs(y).max()<.05:break
        J=np.stack([(np.array(f(x+np.eye(len(x))[i]*h),float)-y)/h for i in range(len(x))],1)
        x=x-np.clip(np.linalg.lstsq(J,y,rcond=None)[0],-12,12)
    return x

# ── baking ───────────────────────────────────────────────────────────────
TOL={'rotation':.5,'position':.06,'scale':.006}
def thin(ts,vs,tol):
    """Drop the keys a straight line gives anyway."""
    keep={0,len(ts)-1};todo=[(0,len(ts)-1)]
    while todo:
        a,b=todo.pop()
        if b-a<2:continue
        k=(ts[a+1:b]-ts[a])/(ts[b]-ts[a]);e=np.abs(vs[a]+(vs[b]-vs[a])*k[:,None]-vs[a+1:b]).max(1);i=int(e.argmax())
        if e[i]>tol:keep.add(a+1+i);todo+=[(a,a+1+i),(a+1+i,b)]
    return sorted(keep)
num=lambda x,n:(lambda v:int(v) if v==int(v) else v)(round(float(x),n))
def apart(A,B):
    """Angle in degrees between rotations, in bulk."""
    return np.degrees(np.arccos(np.clip((np.einsum('...ij,...ij->...',A,B)-1)/2,-1,1)))
def rots(v):
    """rot() for many triples at once."""
    a,b,c=np.radians(np.asarray(v,float)*[-1,-1,1]).T;ca,cb,cc,sa,sb,sc=np.cos(a),np.cos(b),np.cos(c),np.sin(a),np.sin(b),np.sin(c)
    return np.stack([np.stack([cc*cb,cc*sb*sa-sc*ca,cc*sb*ca+sc*sa],-1),np.stack([sc*cb,sc*sb*sa+cc*ca,sc*sb*ca-cc*sa],-1),np.stack([-sb,cb*sa,cb*ca],-1)],-2)
wrap=lambda d:d-360*np.round(d/360)
def smooth(vs,rest,first=None):
    """Every rotation has two names in angles, and the game walks between keys along a straight line in angles, not in turns.
    Choose the names so that this line strays from the real way as little as possible. rest is the turn of the bone itself, added in the game.
    first is the pose played before: the start takes the same names, so that the game can dissolve one into the other."""
    near=rest if first is None else rest+first;q=vs+rest;two=np.stack([q,np.stack([q[:,0]+180,180-q[:,1],q[:,2]+180],1)],1);n=len(q)
    R=rots(q);rel=np.einsum('nij,njk->nik',R[1:],R[:-1].transpose(0,2,1));way=apart(R[1:],R[:-1])
    cost=np.abs(wrap(two[0]-near)).sum(1)*(.02 if first is None else .3);back=[]
    for i in range(n-1):
        d=wrap(two[i+1][None,:,:]-two[i][:,None,:]);mid=rots((two[i][:,None,:]+d/2).reshape(-1,3)).reshape(2,2,3,3)
        # The middle of the line should be half way from both ends.
        e=np.maximum(apart(mid,R[i]),apart(mid,R[i+1]))-way[i]/2+np.abs(d).sum(2)*.01;t=cost[:,None]+e;back.append(t.argmin(0));cost=t.min(0)
    if first is None:cost=cost+np.abs(wrap(two[-1]-rest)).sum(1)*.02
    k=int(cost.argmin());pick=[k]
    for b in back[::-1]:k=int(b[k]);pick.append(k)
    o=two[np.arange(n),pick[::-1]]-rest
    for i in range(1,n):o[i]=o[i-1]+wrap(o[i]-o[i-1])
    # Around zero, so that a half dissolved pose does not go the long way.
    return o-360*np.round((o[0]+o[-1])/720 if first is None else (o[0]-first)/360)
def stray(a,b,m,rest):
    """How far the middle of a straight line in angles is from the real middle."""
    d=wrap(b-a);return float(apart(rot(a+d/2+rest),rot(m+rest)))
def bake(rig,f,length,loop=False,hz=20,update=None,after=None):
    """f(b,t) builds the pose b at the moment t. Result is an ordinary Bedrock clip.
    after is (function, moment): the pose from which this one is usually entered."""
    first={}
    if after:
        b=Body(rig);after[0](b,after[1])
        for k,o in b.a.items():first[k]=smooth(o['rotation'][None],rig.rest[k])[0]
    def at(t):
        b=Body(rig);f(b,float(0. if loop and abs(t-length)<1e-9 else t));return b.a
    n=max(2,round(length*hz));ts=[i*length/n for i in range(n+1)];rows=[at(t) for t in ts];none=np.zeros(3);rest={k:rig.rest[k] for k in rig.bones}
    get=lambda r,b:r[b]['rotation'] if b in r else none
    # Denser where a limb passes its dead point and the angles run round it.
    for depth in range(4):
        path={b:smooth(np.array([get(r,b) for r in rows]),rest[b],first.get(b)) for b in rig.bones if any(b in r for r in rows)};more=[]
        for i in range(len(ts)-1):
            if ts[i+1]-ts[i]<.004 or (depth and i not in hot and i+1 not in hot):continue
            if max(np.abs(p[i+1]-p[i]).max() for p in path.values())<9:continue
            t=(ts[i]+ts[i+1])/2;r=at(t)
            if max(stray(p[i],p[i+1],get(r,b),rest[b]) for b,p in path.items())>2.5:more.append((i,t,r))
        if not more:break
        for i,t,r in more[::-1]:ts.insert(i+1,t);rows.insert(i+1,r)
        new={t for _,t,_ in more};hot={i+j for i,t in enumerate(ts) if t in new for j in (-1,0,1)}
    ts=np.array(ts)
    bones={}
    for name in rig.bones:
        ch={}
        for k,d in (('rotation',0.),('position',0.),('scale',1.)):
            vs=np.array([r[name][k] if name in r else np.full(3,d) for r in rows])
            if k=='rotation' and name in path:vs=smooth(vs,rest[name],first.get(name))
            if np.abs(vs-d).max()<TOL[k]*.4:continue
            nd=1 if k=='rotation' else 2 if k=='position' else 3
            if (vs.max(0)-vs.min(0)).max()<TOL[k]:ch[k]=[num(x,nd) for x in vs.mean(0)]
            else:ch[k]={f'{ts[i]:.3f}'.rstrip('0').rstrip('.') if ts[i] else '0.0':[num(x,nd) for x in vs[i]] for i in thin(ts,vs,TOL[k])}
        if ch:bones[name]=ch
    c={'loop':True if loop else 'hold_on_last_frame','animation_length':round(length,3)}
    if update:c['anim_time_update']=update
    c['bones']=bones
    return c
