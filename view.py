"""Small software renderer for Bedrock geometry and animation. Used to check poses without the game."""
import json, math, re, functools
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
@functools.lru_cache(None)
def code(s):
    s=re.sub(r"query\.property\('echo:(\w+)'\)",r"P['\1']",s)
    s=re.sub(r"query\.(\w+)",r"Q['\1']",s);s=re.sub(r"variable\.(\w+)",r"VAR['\1']",s)
    return compile(s.replace('math.','M.').replace('&&',' and ').replace('||',' or '),s,'eval')
def value(x,env):
    return float(x) if isinstance(x,(int,float)) else float(eval(code(x),{'M':M},env))
def vec(x,env):
    return np.array([value(x,env)]*3 if isinstance(x,(int,float,str)) else [value(v,env) for v in x])
def track(ch,t,env):
    if not isinstance(ch,dict):return vec(ch,env)
    ks=sorted((float(k),v) for k,v in ch.items())
    P=[(k,vec(v['post'] if isinstance(v,dict) else v,env)) for k,v in ks]
    if t<=P[0][0]:return P[0][1]
    if t>=P[-1][0]:return P[-1][1]
    i=next(i for i in range(len(P)-1) if P[i][0]<=t<=P[i+1][0])
    a,b=P[i],P[i+1];k=(t-a[0])/(b[0]-a[0])
    if not isinstance(ks[i][1],dict):return a[1]+(b[1]-a[1])*k
    p0=P[max(0,i-1)][1];p3=P[min(len(P)-1,i+2)][1]
    return .5*(2*a[1]+(b[1]-p0)*k+(2*p0-5*a[1]+4*b[1]-p3)*k*k+(3*a[1]-3*b[1]+p3-p0)*k**3)
def sample(layers,env):
    """layers: (animation, time, weight). Additive like in the game."""
    out={}
    for an,t,w in layers:
        L=an.get('animation_length');e=dict(env);tt=t
        if L:tt=t%L if an.get('loop') is True else min(t,L)
        e['Q']=dict(env['Q'],anim_time=tt)
        for b,ch in an['bones'].items():
            o=out.setdefault(b,{'rotation':np.zeros(3),'position':np.zeros(3),'scale':np.ones(3)})
            for k,v in ch.items():
                x=track(v,tt,e);o[k]=o[k]*(1+(x-1)*w) if k=='scale' else o[k]+x*w
    return out
def mesh(geo,tex,pose,visible=None):
    tex=np.array(tex.convert('RGBA'));bones={b['name']:b for b in geo['bones']}
    @functools.lru_cache(None)
    def world(n):
        b=bones[n];par=world(b['parent']) if b.get('parent') else np.eye(4)
        p=np.array(b.get('pivot',[0,0,0]),float)*[-1,1,1];o=pose.get(n,{})
        r=np.array(b.get('rotation',[0,0,0]),float)+o.get('rotation',0);off=np.array(o.get('position',[0,0,0]))*[-1,1,1]
        return par@move(p+off)@lin(rot(r))@lin(np.diag(o.get('scale',np.ones(3))))@move(-p)
    faces=[]
    for b in geo['bones']:
        w=world(b['name'])
        for c in b.get('cubes',[]):
            org=np.array(c['origin'],float);s=np.array(c['size'],float);inf=c.get('inflate',0)
            org=org-inf;s=s+2*inf
            for side,face in c['uv'].items():
                pt,a,h={'north':([0,1,0],[1,0,0],[0,-1,0]),'south':([1,1,1],[-1,0,0],[0,-1,0]),'east':([0,1,1],[0,0,-1],[0,-1,0]),'west':([1,1,0],[0,0,1],[0,-1,0]),'up':([0,1,1],[1,0,0],[0,0,-1]),'down':([0,0,0],[1,0,0],[0,0,1])}[side]
                q=(np.array([pt,np.add(pt,a),np.add(pt,h)])*s+org)*[-1,1,1]
                if 'rotation' in c:
                    cp=np.array(c['pivot'],float)*[-1,1,1];q=(q-cp)@rot(c['rotation']).T+cp
                q=(np.c_[q,np.ones(3)]@w.T)[:,:3]
                u,v=face['uv'];W,H=face['uv_size'];faces.append((q,tex[v:v+H,u:u+W]))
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
def env(t=0.,**props):
    P={'form':0,'pose':0,'gait':0,'pace':0,'look':60,'turn':90,'duck':0,'hit':0,**props};go=min(1,P['pace']/9)
    return {'P':P,'Q':{'life_time':t,'delta_time':.05,'anim_time':0.},'VAR':{'look':P['look']-60,'turn':P['turn']-90,'duck':P['duck'],'hit':P['hit'],'go':go,'phase':t*P['pace']*15,'human':float(P['form'] in (2,3,13)),'beast':float(P['form'] not in (2,3,13)),'seed':3.,'hip':{0:20.,1:15.,12:23.}.get(P['form'],12.)}}

SLOT={'watcher':0,'crawler':1,'fracture':2,'double':3,'hollow':11,'porter':12,'faceless':13}
@functools.lru_cache(None)
def built():
    """Clips as they go into the pack, with feet already placed on the floor."""
    d=json.loads(Path('RP/animations/echo.animation.json').read_text())['animations']
    return {k.split('.')[-1]:v for k,v in d.items()}
def frame(name,t=0.,pose='none',gait='idle',size=(150,190),scale=3.2,weight=1.,since=None,**kw):
    """One picture of a model in the given pose, t seconds after it started."""
    clips=built();geo,tex=load(name);pr={k:kw.pop(k) for k in ('pace','look','turn','duck','hit') if k in kw}
    e=env(t,form=SLOT[name],**pr);kind='_human' if name in ('double','fracture','faceless') else '_beast'
    g=gait+kind if gait+kind in clips else gait
    layers=[(clips[k],t,1) for k in (g,'head','extra')]+[(clips[pose],t if since is None else since,weight)]
    return draw(mesh(geo,tex,sample(layers,e)),size,scale=scale,**kw)
def lowest(name,clip,t,pace=20):
    import moves
    geo,tex=load(name);kind='_human' if name in ('double','fracture','faceless') else '_beast'
    gait=clip in moves.gaits;first=[] if gait else ['idle'+kind]
    layers=[(moves.clips[k],t,1) for k in first+['head',clip]]
    f=mesh(geo,tex,sample(layers,env(t,form=SLOT[name],pace=pace if gait else 0)))
    return float(min(min(q[0][1],q[1][1],q[2][1],(q[1]+q[2]-q[0])[1]) for q,_ in f))
