"""Small software renderer for Bedrock geometry and animation. Used to check poses without the game."""
import json, math, re, functools, bisect
import numpy as np
from pathlib import Path
from PIL import Image
# Bedrock mirrors X. In the mirrored space the turns are right-handed with X and Y negated.
# The rule is checked against the vanilla cow: +90 around X must bring the top of the body to the head.
def rot(r):
    a,b,c=np.radians([-r[0],-r[1],r[2]]);ca,cb,cc=np.cos([a,b,c]);sa,sb,sc=np.sin([a,b,c])
    return np.array([[cc,-sc,0],[sc,cc,0],[0,0,1]])@np.array([[cb,0,sb],[0,1,0],[-sb,0,cb]])@np.array([[1,0,0],[0,ca,-sa],[0,sa,ca]])
def move(v):
    m=np.eye(4);m[:3,3]=v;return m
def lin(r):
    m=np.eye(4);m[:3,:3]=r;return m
class M:
    sin=staticmethod(lambda a:math.sin(math.radians(a)));cos=staticmethod(lambda a:math.cos(math.radians(a)))
    lerp=staticmethod(lambda a,b,k:a+(b-a)*k);min=min;max=max;abs=abs;pow=pow;floor=math.floor;mod=math.fmod
    clamp=staticmethod(lambda v,a,b:max(a,min(b,v)));sqrt=math.sqrt
def ternary(s):
    """a ? b : c of Molang in the words of Python."""
    if '?' not in s:return s
    i=s.index('(');d=0
    for j in range(i,len(s)):
        d+=(s[j]=='(')-(s[j]==')')
        if d==0:break
    inner,d,q,c=s[i+1:j],0,-1,-1
    for n,x in enumerate(inner):
        d+=(x=='(')-(x==')')
        if d==0 and x=='?' and q<0:q=n
        if d==0 and x==':' and c<0:c=n
    if '?' not in inner:return s[:j+1]+ternary(s[j+1:])
    inner=ternary(inner) if q<0 else f'({ternary(inner[q+1:c])}) if ({ternary(inner[:q])}) else ({ternary(inner[c+1:])})'
    return s[:i+1]+inner+')'+ternary(s[j+1:])
@functools.lru_cache(None)
def code(s):
    s=re.sub(r"query\.property\('echo:(\w+)'\)",r"P['\1']",s)
    s=ternary(s);s=re.sub(r'!(?!=)',' not ',s);s=re.sub(r"query\.(\w+)",r"Q['\1']",s);s=re.sub(r"variable\.(\w+)",r"VAR['\1']",s)
    return compile(s.replace('math.','M.').replace('&&',' and ').replace('||',' or '),s,'eval')
def value(x,env):
    return float(x) if isinstance(x,(int,float)) else float(eval(code(x),{'M':M},env))
def run(lines,env):
    """Statements of pre_animation: variable.x = expression;"""
    for l in lines:
        k,x=l.rstrip('; ').split('=',1);env['VAR'][k.strip().split('.')[1]]=value(x.strip(),env)
def vec(x,env):
    return np.array([value(x,env)]*3 if isinstance(x,(int,float,str)) else [value(v,env) for v in x])
sorts={}
def track(ch,t,env):
    if not isinstance(ch,dict):return vec(ch,env)
    if id(ch) not in sorts or sorts[id(ch)][0] is not ch:sorts[id(ch)]=(ch,sorted((float(k),v) for k,v in ch.items()))
    ks=sorts[id(ch)][1];n=len(ks)
    at=lambda i:vec(ks[i][1]['post'] if isinstance(ks[i][1],dict) else ks[i][1],env)
    if t<=ks[0][0]:return at(0)
    if t>=ks[-1][0]:return at(n-1)
    i=bisect.bisect_right(ks,t,key=lambda x:x[0])-1
    a,b=(ks[i][0],at(i)),(ks[i+1][0],at(i+1));k=(t-a[0])/(b[0]-a[0])
    if not isinstance(ks[i][1],dict):return a[1]+(b[1]-a[1])*k
    p0=at(max(0,i-1));p3=at(min(n-1,i+2))
    return .5*(2*a[1]+(b[1]-p0)*k+(2*p0-5*a[1]+4*b[1]-p3)*k*k+(3*a[1]-3*b[1]+p3-p0)*k**3)
def sample(layers,env):
    """layers: (animation, time, weight). Additive like in the game."""
    out={}
    for an,t,w in layers:
        L=an.get('animation_length');e=dict(env);tt=t
        if 'anim_time_update' in an:tt=t=value(an['anim_time_update'],env)
        if L:tt=t%L if an.get('loop') is True else min(t,L)
        e['Q']=dict(env['Q'],anim_time=tt)
        for b,ch in an['bones'].items():
            o=out.setdefault(b,{'rotation':np.zeros(3),'position':np.zeros(3),'scale':np.ones(3)})
            for k,v in ch.items():
                x=track(v,tt,e);o[k]=o[k]*(1+(x-1)*w) if k=='scale' else o[k]+x*w
    return out
def skeleton(geo,pose):
    """Matrix of every bone in the mirrored space."""
    bones={b['name']:b for b in geo['bones']}
    @functools.lru_cache(None)
    def world(n):
        b=bones[n];par=world(b['parent']) if b.get('parent') else np.eye(4)
        p=np.array(b.get('pivot',[0,0,0]),float)*[-1,1,1];o=pose.get(n,{})
        r=np.array(b.get('rotation',[0,0,0]),float)+o.get('rotation',0);off=np.array(o.get('position',[0,0,0]))*[-1,1,1]
        return par@move(p+off)@lin(rot(r))@lin(np.diag(o.get('scale',np.ones(3))))@move(-p)
    return {n:world(n) for n in bones}
def mesh(geo,tex,pose,visible=None):
    tex=np.array(tex.convert('RGBA'));matrix=skeleton(geo,pose);faces=[]
    for b in geo['bones']:
        w=matrix[b['name']]
        for c in b.get('cubes',[]):
            org=np.array(c['origin'],float);s=np.array(c['size'],float);inf=c.get('inflate',0)
            org=org-inf;s=s+2*inf
            for side,face in c['uv'].items():
                pt,a,h={'north':([0,1,0],[1,0,0],[0,-1,0]),'south':([1,1,1],[-1,0,0],[0,-1,0]),'east':([0,1,1],[0,0,-1],[0,-1,0]),'west':([1,1,0],[0,0,1],[0,-1,0]),'up':([0,1,1],[1,0,0],[0,0,-1]),'down':([0,0,0],[1,0,0],[0,0,1])}[side]
                q=(np.array([pt,np.add(pt,a),np.add(pt,h)])*s+org)*[-1,1,1]
                if 'rotation' in c:
                    cp=np.array(c['pivot'],float)*[-1,1,1];q=(q-cp)@rot(c['rotation']).T+cp
                q=(np.c_[q,np.ones(3)]@w.T)[:,:3]
                u,v=(int(round(q)) for q in face['uv']);W,H=(int(math.ceil(q)) for q in face['uv_size']);faces.append((q,tex[v:v+H,u:u+W]))
    return faces
def draw(faces,size,angle=-26,tilt=-8,scale=8.,ground=None,center=0.,light=1.):
    """Look at the front (-Z). size is (w,h), the feet stand at ground px from the bottom."""
    W,H=size;cam=rot([tilt,0,0])@rot([0,180+angle,0]);buf=np.full((H,W),1e9);im=np.zeros((H,W,4),np.uint8)
    ground=H*.1 if ground is None else ground
    for q,tx in faces:
        q=q@cam.T;q=q*[1,1,-1]
        n=np.cross(q[1]-q[0],q[2]-q[0]);l=np.linalg.norm(n)
        if l<1e-9:continue
        n=n/l
        if n[2]>0:n=-n
        lum=(.62+.42*max(0,float(n@np.array([-.45,.68,-.58]))))*light
        a,b,c=q*[scale,scale,1]+[W/2-center*scale,ground,0]
        pts=np.array([a,b,c,b+c-a]);x0,y0=np.maximum(0,np.floor(pts.min(0)[:2])).astype(int);x1,y1=np.ceil(pts.max(0)[:2]).astype(int);x1=min(W,x1);y1=min(H,y1)
        if x1<=x0 or y1<=y0:continue
        J=np.array([b-a,c-a])[:,:2].T;det=np.linalg.det(J)
        if abs(det)<1e-9:continue
        yy,xx=np.mgrid[y0:y1,x0:x1];s,t=np.linalg.inv(J)@np.stack((xx.ravel()+.5-a[0],yy.ravel()+.5-a[1]))
        z=a[2]+s*(b[2]-a[2])+t*(c[2]-a[2]);h,w=tx.shape[:2]
        ok=(s>=0)&(s<1)&(t>=0)&(t<1)&(z<buf[yy,xx].ravel())
        if not ok.any():continue
        px=tx[(t[ok]*h).astype(int),(s[ok]*w).astype(int)];keep=px[:,3]>0
        r=yy.ravel()[ok][keep];j=xx.ravel()[ok][keep];px=px[keep];buf[r,j]=z[ok][keep]
        glow=(px[:,3]<250)[:,None]
        im[r,j,:3]=np.where(glow,px[:,:3],np.clip(px[:,:3]*lum,0,255));im[r,j,3]=255
    return Image.fromarray(im[::-1])
def load(name):
    geo=json.loads(Path(f'RP/models/entity/{name}.geo.json').read_text())['minecraft:geometry'][0]
    return geo,Image.open(f'RP/textures/entity/echo/{name}.png')
SLOT={'watcher':0,'crawler':1,'fracture':2,'double':3,'hollow':11,'porter':12,'faceless':13,'small':14,'tall':15,'guest':16}
NAME={v:k for k,v in SLOT.items()}
@functools.lru_cache(None)
def entity():
    return json.loads(Path('RP/entity/witness.entity.json').read_text())['minecraft:client_entity']['description']
REST={'form':0,'pose':0,'gait':0,'pace':0,'look':60,'turn':90,'duck':0,'hit':0}
def env(t=0.,**props):
    """Variables as they are when everything has settled."""
    P={**REST,**props};e={'P':P,'Q':{'life_time':t,'delta_time':1.,'anim_time':0.},'VAR':{}};s=entity()['scripts']
    e['VAR'].update({k:0. for k in ('look','turn','duck','hit','go','phase','aloft')},seed=3.,gaze=1.,free=1.)
    run(s['pre_animation'],e);e['VAR']['phase']=t*P['pace']*15;e['Q']['delta_time']=.05
    return e
@functools.lru_cache(None)
def built():
    """Clips as they go into the pack, with feet already placed on the floor."""
    d=json.loads(Path('RP/animations/echo.animation.json').read_text())['animations']
    return {k.split('.')[-1]:v for k,v in d.items()}
@functools.lru_cache(None)
def controllers():
    return json.loads(Path('RP/animation_controllers/echo.animation_controllers.json').read_text())['animation_controllers']
def playing(state,e):
    """Clips of a state with their weights: a name or {name: condition}."""
    for a in state.get('animations',[]):
        k,w=(a,1.) if isinstance(a,str) else next(iter(a.items()))
        w=value(w,e)
        if w>0:yield k,w
def moves_():
    import moves
    return moves
class Actor:
    """One Witness as the client shows it: variables ease, controllers dissolve one state into another."""
    def __init__(self,seed=3.,**props):
        self.P={**REST,**props};self.t=0.;self.e={'P':self.P,'Q':{'life_time':0.,'delta_time':1.,'anim_time':0.},'VAR':{'seed':seed}}
        for l in entity()['scripts']['initialize']:
            if 'random' not in l:run([l],self.e)
        self.now={k:[[c['initial_state'],0.,1.]] for k,c in controllers().items()}
        self.step(1.);self.t=0.;self.now={k:[[c['initial_state'],0.,1.]] for k,c in controllers().items()}
    def settle(self):
        """As if he has been doing this for a while: no dissolving out of the empty state."""
        for k,c in controllers().items():
            what=(moves_().gaits,self.P['gait']) if k.endswith('gait') else (moves_().poses,self.P['pose']);n=what[0][int(what[1])];self.now[k]=[[n if n in c['states'] else c['initial_state'],0.,1.]]
        for _ in range(40):run(entity()['scripts']['pre_animation'],self.e)
        return self
    def step(self,dt,**props):
        self.P.update(props);self.t+=dt;self.e['Q'].update(life_time=self.t,delta_time=dt);run(entity()['scripts']['pre_animation'],self.e)
        for k,c in controllers().items():
            q=self.now[k]
            for s in q:s[1]+=dt
            top=q[-1];st=c['states'][top[0]]
            for x in st.get('transitions',[]):
                to,cond=next(iter(x.items()))
                if value(cond,self.e):
                    q.append([to,0.,0.,max(1e-6,st.get('blend_transition',0.))]);break
            else:
                if len(q)>1:
                    top[2]=min(1.,top[2]+dt/top[3])
                    if top[2]>=1:del q[:-1]
        return self
    def pose(self):
        """Every controller dissolves its states by value of each angle, then all of them add up."""
        all_=sample([(built()['head'],self.t,self.e['VAR']['gaze']),(built()['extra'],self.t,1.)],self.e)
        for k,q in self.now.items():
            sum_=None
            for s in q:
                p=sample([(built()[n],s[1],x) for n,x in playing(controllers()[k]['states'][s[0]],self.e)],self.e)
                if sum_ is None:sum_=p;continue
                w=s[2]
                for b in set(sum_)|set(p):
                    o=sum_.setdefault(b,{'rotation':np.zeros(3),'position':np.zeros(3),'scale':np.ones(3)});n=p.get(b)
                    for c in o:
                        d=(n[c] if n else (1. if c=='scale' else 0.))-o[c]
                        o[c]=o[c]+d*w
            for b,x in (sum_ or {}).items():
                o=all_.setdefault(b,{'rotation':np.zeros(3),'position':np.zeros(3),'scale':np.ones(3)});o['rotation']=o['rotation']+x['rotation'];o['position']=o['position']+x['position'];o['scale']=o['scale']*x['scale']
        return all_
def static(name,t=0.,pose='none',gait='idle',since=None,weight=1.,**props):
    """Pose of one form in a settled state."""
    import moves
    e=env(t,form=SLOT[name],pose=moves.poses.index(pose),gait=moves.gaits.index(gait),**props);c=built();out=[(c['head'],t,e['VAR']['gaze']),(c['extra'],t,1.)]
    for k,s,w in (('gait',gait,1.),('pose',pose,weight),('quick',pose,weight)):
        st=controllers()['controller.animation.echo.'+k]['states'].get(s)
        if st:out+=[(c[n],t if k=='gait' or since is None else since,x*w) for n,x in playing(st,e)]
    return sample(out,e)
def frame(name,t=0.,pose='none',gait='idle',size=(150,190),scale=3.2,weight=1.,since=None,**kw):
    """One picture of a model in the given pose, t seconds after it started."""
    geo,tex=load(name);pr={k:kw.pop(k) for k in ('pace','look','turn','duck','hit') if k in kw}
    return draw(mesh(geo,tex,static(name,t,pose,gait,since,weight,**pr)),size,scale=scale,**kw)
def lowest(name,clip,t,pace=20):
    import moves
    geo,tex=load(name);kind='_human' if name in ('double','fracture','faceless','guest') else '_beast'
    gait=clip.split('_')[0] in moves.gaits;first=[] if gait else ['idle'+kind]
    layers=[(moves.clips[k],t,1) for k in first+(['head'] if clip!='walk_beast' else [])+[clip]]
    f=mesh(geo,tex,sample(layers,env(t,form=SLOT[name],pace=pace if gait else 0)))
    return float(min(min(q[0][1],q[1][1],q[2][1],(q[1]+q[2]-q[0])[1]) for q,_ in f))
