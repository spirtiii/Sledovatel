"""Generate original pixel atlases, jointed Bedrock models, entity files and manifests. Animations live in moves.py."""
import json, random, re
from pathlib import Path
from PIL import Image,ImageDraw
import moves, view

rng=random.Random(44)
def save(file, data):
    p=Path(file);p.parent.mkdir(parents=True,exist_ok=True)
    s=json.dumps(data,ensure_ascii=False,indent=2)
    # Thousands of keyframes: a list or a key on one line, not on five.
    if 'animations' in str(file):s=re.sub(r'\[\s+([^\[\]{}]*?)\s+\]',lambda m:'['+re.sub(r'\s*\n\s*',' ',m[1])+']',s);s=re.sub(r'\n +',lambda m:'\n'+' '*((len(m[0])-1)//2),s)
    p.write_text(s)
V=[0,6,0]
rp='5d2f6ce4-19bc-4670-90cb-1126f717b35b'
bp='fcae049d-bd29-4cb7-b7cb-a665d93f1219'
for b in (True,False):
    name='BP' if b else 'RP'
    m={'format_version':2,'header':{'name':'Следователь • Чужой дом | '+('Поведение' if b else 'Ресурсы'),'description':'0.6 • Не открывай на четыре','uuid':bp if b else rp,'version':V,'min_engine_version':[1,21,110]},'modules':[{'type':'data' if b else 'resources','uuid':'2273166f-eb74-44c8-ac8f-b7f47163f6ca' if b else '00eadfd3-a24b-4256-98a5-c16d164844b0','version':V}]}
    if b:
        m['modules'].append({'type':'script','language':'javascript','entry':'scripts/main.js','uuid':'c3e4ef63-d83a-4633-bae8-b0c152ea8522','version':V})
        m['dependencies']=[{'uuid':rp,'version':V},{'module_name':'@minecraft/server','version':'2.2.0'},{'module_name':'@minecraft/server-ui','version':'2.0.0'}]
    save(name+'/manifest.json',m)

names=['watcher','crawler','fracture','double','hollow','porter','faceless']
human=('double','fracture','faceless')
# Slots 4-10 belong to vanilla animals in stalking.ts and never reach the client model.
slots=names[:4]+['double']*7+names[4:]
props={'echo:form':len(slots)-1,'echo:pose':len(moves.poses)-1,'echo:gait':len(moves.gaits)-1,'echo:pace':80,'echo:look':120,'echo:turn':180,'echo:duck':1,'echo:hit':1}
default={'echo:look':60,'echo:turn':90}
save('BP/entities/witness.json',{'format_version':'1.21.100','minecraft:entity':{'description':{'identifier':'echo:witness','is_spawnable':False,'is_summonable':True,'properties':{k:{'type':'int','range':[0,v],'default':default.get(k,0),'client_sync':True} for k,v in props.items()}},'components':{'minecraft:type_family':{'family':['echo_witness']},'minecraft:collision_box':{'height':1.65,'width':.53},'minecraft:physics':{'has_gravity':False,'has_collision':False},'minecraft:pushable':{'is_pushable':False,'is_pushable_by_piston':False},'minecraft:damage_sensor':{'triggers':[{'cause':'all','deals_damage':'no'}]},'minecraft:fire_immune':{},'minecraft:persistent':{},'minecraft:knockback_resistance':{'value':1}}}})
q="query.property('echo:form')"
def render(material):
    return {'arrays':{'geometries':{'Array.forms':['Geometry.'+k for k in slots]},'textures':{'Array.skins':['Texture.'+k for k in slots]}},'geometry':f'Array.forms[{q}]','textures':[f'Array.skins[{q}]'],'materials':[{'*':'Material.'+material}]}
save('RP/render_controllers/echo.render_controllers.json',{'format_version':'1.8.0','render_controllers':{'controller.render.echo':render('default'),'controller.render.echo_glow':render('glow')}})

Path('RP/textures/entity/echo').mkdir(exist_ok=True,parents=True)
colors={'bark':'cdbfa6','coat':'2d2b32','timber':'3f3230','black':'0c0b11','boot':'5b3a26','metal':'8d6b43','window':'ffbf4a','moss':'2f4a40','grey':'8d8a93','snow':'e6e2d6','dark':'464350','eyes':'ffe3a0','pale':'b9b0a8','skin':'9b9088','nail':'d9cdb4','door':'8a5f38','rail':'5f3f28','blood':'5a2024','cloth':'3a3440','lining':'541f26'}
glow={'window':40,'eyes':20}
def color(h):return tuple(bytes.fromhex(h))
def shade(c,n):return tuple(max(0,min(255,int(v+n))) for v in c)
def patch(x,y,w,h,t,dark=0):
    """One face: vertical gradient, soft noise, then marks of the material."""
    c=color(colors.get(t,t));A=glow.get(t,255);soft=3 if t in ('black','eyes','window') else 7
    for i in range(w):
        l=rng.randint(-soft,soft)*.7
        for j in range(h):
            n=l+rng.randint(-soft,soft)-dark-(0 if A<255 else 16*j/max(h,6))
            if A==255 and (i in (0,w-1)) and w>3:n-=5
            im.putpixel((x+i,y+j),(*shade(c,n),A))
    dot=lambda a,b,col:im.putpixel((x+a,y+b),(*color(col),255)) if 0<=a<w and 0<=b<h else None
    if t in ('bark','mask'):
        for _ in range(max(1,w*h//16)):
            a,b=rng.randrange(w),rng.randrange(h)
            for k in range(rng.randrange(1,4)):dot(a+k,b,rng.choice(['5e5148','7d6e60','463c38']))
    if t in ('coat','cloth') and h>4:
        for _ in range(w*h//22):
            a,b=rng.randrange(w),rng.randrange(h-1)
            for k in range(rng.randrange(2,5)):dot(a,b+k,rng.choice(['201e25','3c3841','1a191f','44404a']))
        if h>8:
            for a in range(0,w,2):dot(a,h-1,'17161b')
    if t in ('door','timber','rail') and h>3:
        for a in range(1,w,3):
            for b in range(h):
                if rng.random()<.8:dot(a,b,'33231a' if t=='timber' else '43290f' if t=='door' else '3a2413')
    if t in ('pale','skin'):
        for _ in range(w*h//26):dot(rng.randrange(w),rng.randrange(h),rng.choice(['8b7f7b','a59a92','7d6f72']))
def bone(name,point,parent='root',rot=(0,0,0)):
    b={'name':name,'pivot':list(point),'cubes':[]}
    if any(rot):b['rotation']=list(rot)
    if parent:b['parent']=parent
    bones.append(b)
def paint(w,h,t,dark=0):
    global u,v,row
    if u+w>128:u=0;v+=row;row=0
    if v+h>128:raise ValueError(name+': atlas is full')
    at=(u,v);u+=w;row=max(row,h)
    patch(*at,w,h,t,dark)
    return at
def box(x,y,z,w,h,l,t,front=None,r=None,inflate=0,at=None):
    """t is a material, or (U, V, cut) for a classic skin limb starting cut pixels below its top."""
    faces={}
    size={'north':(w,h),'east':(l,h),'south':(w,h),'west':(l,h),'up':(w,l),'down':(w,l)}
    for side,(a,c) in size.items():
        # Pixels of the atlas are whole even where a detail is thinner than one.
        a=max(1,round(a));c=max(1,round(c))
        if isinstance(t,tuple):
            U,VV,cut=t
            xx,yy={'north':(l,l+cut),'east':(0,l+cut),'south':(2*l+w,l+cut),'west':(w+l,l+cut),'up':(l,0),'down':(l+w,0)}[side]
            xx+=U;yy+=VV
        else:
            face=front if side=='north' and front else t
            key=(face,a,c,side in ('south','up'))
            # Same small faces share pixels, so the atlas of a detailed model still fits.
            if a*c<=40 and key in shared:xx,yy=shared[key]
            else:
                xx,yy=paint(a,c,face,8 if side in ('east','west') else 14 if side=='down' else 0)
                if a*c<=40:shared[key]=(xx,yy)
        faces[side]={'uv':[xx,yy],'uv_size':[a,c]}
    cube={'origin':[x,y,z],'size':[w,h,l],'uv':faces}
    if inflate:cube['inflate']=inflate
    if r:cube.update(rotation=r,pivot=at or [x+w/2,y+h,z+l/2])
    bones[-1]['cubes'].append(cube)
    return faces
def put(face,pixels,alpha=255):
    U,VV=face['uv']
    for x,y,c in pixels:im.putpixel((U+x,VV+y),(*color(colors.get(c,c)),glow.get(c,alpha)))
SIDES=[(-1,'r'),(1,'l')]  # Bedrock keeps the right hand on negative X.

def skin(kind):
    for x,y,w,h,t in [(0,0,32,16,'3d2a27'),(16,16,24,16,'4c6172'),(40,16,16,16,'4c6172'),(32,48,16,16,'4c6172'),(0,16,16,16,'34363b'),(16,48,16,16,'34363b')]:patch(x,y,w,h,t)
    patch(8,10,8,6,'b57c5c')
    for i in [8,9,13,15]:d.line((i,9,i,10+i%3),'#3b2523')
    for i in [9,13]:
        d.line((i,12,i+1,12),'#e6ddc8');d.point((i+(i==9),12),'#26343a')
    d.line((11,14,12,14),'#774235')
    for x,y in [(40,16),(32,48)]:patch(x,y+12,16,4,'b57c5c');patch(x+8,y,4,4,'b57c5c')
    for x,y in [(0,16),(16,48)]:patch(x,y+14,16,2,'332a26')
    d.line((26,20,29,20),'#a5705a');d.line((27,21,28,21),'#a5705a')
    if kind=='fracture':
        d.rectangle((8,11,15,12),'#120c12')
        for x in [10,13]:d.point((x,12),'#ffce58')
        for x,y in [(14,13),(14,14),(13,14),(13,15),(12,13),(11,14)]:d.point((x,y),'#2c1c21')
        for i in range(9):d.line((29+i%3,20+i,31+i%2,20+i),'#352b2a')
    if kind=='faceless':
        patch(8,10,8,6,'b08e7c')
        for a,b,c in [(9,12,'9c7a6a'),(10,12,'a37f6e'),(13,12,'9c7a6a'),(14,12,'a37f6e'),(11,14,'9d7868'),(12,14,'9d7868'),(10,13,'b99886'),(13,13,'b99886')]:d.point((a,b),'#'+c)
def person(kind):
    skin(kind)
    # A mouth nobody has seen yet: it waits inside the head. The corner of the classic skin it lives in is never shown.
    d.rectangle((24,0,31,7),'#0b0709')
    for x in range(25,31):d.point((x,1+(x%3==0)),'#cfc3a4' if x%2 else '#a99c7f');d.point((x,6-(x%3==1)),'#b8ab8b' if x%2 else '#8f8468')
    bone('waist',(0,12,0));bone('body',(0,12,0),'waist');box(-4,12,-2,8,12,4,(16,16,0))
    bone('neck',(0,24,0),'body');bone('head',(0,24,0),'neck',(0,0,-17) if kind=='fracture' else (0,0,0));box(-4,24,-4,8,8,8,(0,0,0))
    bone('maw',(0,25.6,-3.4),'head');bones[-1]['cubes'].append({'origin':[-3.5,24.1,-3.6],'size':[7,3,.3],'uv':{'north':{'uv':[25,1],'uv_size':[6,6]},**{k:{'uv':[27,3],'uv_size':[1,1]} for k in ('south','east','west','up','down')}}})
    for i,k in SIDES:
        arm=(40,16) if i<0 else (32,48);leg=(0,16) if i<0 else (16,48)
        bone('arm_'+k,(i*5,22,0),'body');box(i*6-2,18,-2,4,6,4,(*arm,0))
        bone('fore_'+k,(i*6,18,0),'arm_'+k);box(i*6-2,12,-2,4,6,4,(*arm,6),inflate=-.02)
        bone('leg_'+k,(i*2,12,0));box(i*2-2,6,-2,4,6,4,(*leg,0),inflate=-.01)
        bone('shin_'+k,(i*2,6,0),'leg_'+k);box(i*2-2,0,-2,4,6,4,(*leg,6),inflate=-.03)
def limb(i,k,x,top,upper,lower,thick,cloth,flesh,claws=4,reach=4):
    """Arm with an elbow and long fingers."""
    t=thick;bone('arm_'+k,(i*x,top,0),'body')
    box(i*(x+t/2)-t/2,top-upper+1,-t/2,t,upper,t,cloth)
    y=top-upper+1;bone('fore_'+k,(i*(x+t/2),y,0),'arm_'+k);s=t-1
    box(i*(x+t/2)-s/2,y-lower,-s/2,s,lower,s,flesh,inflate=.05)
    box(i*(x+t/2)-s/2-.3,y-2.4,-s/2-.3,s+.6,3,s+.6,cloth)
    y-=lower;bone('hand_'+k,(i*(x+t/2),y,0),'fore_'+k)
    box(i*(x+t/2)-1.5,y-2,-1.5,3,2,3,flesh)
    for j in range(claws):
        a=(j-(claws-1)/2)*.95
        box(i*(x+t/2)-.4,y-2-reach-(j in (1,2))*1.2,a-.4,.8,reach+(j in (1,2))*1.2,.8,'nail' if j%2 else flesh,r=[0,0,i*(3+j)])
def legs(x,hip,thigh,thick,cloth,flesh,foot='boot'):
    for i,k in SIDES:
        t=thick;bone('leg_'+k,(i*x,hip,0));box(i*x-t/2,hip-thigh,-t/2,t,thigh+1,t,cloth)
        y=hip-thigh;bone('shin_'+k,(i*x,y,0),'leg_'+k);s=t-.8
        box(i*x-s/2,1,-s/2,s,y-.5,s,flesh)
        box(i*x-2,0,-3.5,4,2,5.5,foot)
def ribs(y,n,w,z,t='pale'):
    for j in range(n):box(-w/2,y+j*2.4,z,w,1,1,t,r=[0,0,3 if j%2 else -4])
def watcher():
    bone('waist',(0,20,0));bone('body',(0,20,0),'waist',(6,0,0))
    box(-4,19,-2.5,8,18,5,'coat');box(-6,33,-3,12,5,6,'coat')
    for i in range(7):box(-5+i*1.5,14-i%3,-2.8 if i%2 else 1.6,1.6,8+i%3*2,1.2,'coat' if i!=3 else 'lining')
    box(-1.2,21,-2.9,2.4,14,.6,'black');ribs(23,5,5,-3.1)
    # The lit window he carries on his back.
    box(-3.5,24,2.4,7,8,1,'rail')
    for a in (-2.8,.3):
        for b in (25,28.3):box(a,b,3.1,2.5,2.6,.6,'window')
    bone('neck',(0,37,-1),'body',(14,0,0));box(-1.5,36,-2,3,6,3,'black')
    bone('head',(0,41,-2),'neck',(-16,0,-11))
    f=box(-5,42,-6.5,10,9,8,'black','bark');box(-5.5,50,-7,11,3,9,'bark');box(-5.5,41,-7,1.4,11,2,'bark');box(4.1,41,-7,1.4,11,2,'bark')
    put(f['north'],[(x,3,'black') for x in range(1,9)]+[(x,4,'black') for x in range(1,9)]+[(2,4,'eyes'),(7,4,'eyes'),(5,5,'black'),(5,6,'463c38'),(4,7,'463c38')])
    for a,b,c,r in [(-5,52,6,-28),(-1,53,8,-6),(3,52,7,24),(5,51,4,48)]:box(a,b,-3,1,c,1,'timber',r=[0,0,r],at=[a,b,-3])
    bone('jaw',(0,42.4,0),'head');f=box(-4,39.6,-6.4,8,3,7,'black','bark')
    for a in range(-3,4,2):box(a-.35,42.2,-6.2,.7,1.6,.7,'nail')
    for i,k in SIDES:limb(i,k,5,36,11,11,3.4,'coat','skin')
    legs(2.4,20,10,3.2,'cloth','timber')
def crawler():
    bone('waist',(0,15,0));bone('body',(0,15,0),'waist')
    box(-3.5,14,-2,7,8,4,'skin');box(-5,21,-2.5,10,10,5,'skin');ribs(16,6,8,-2.8,'pale')
    for j in range(7):box(-.8,14.5+j*2.3,2-.2*(j%2),1.6,1.5,1.6+j%2*.6,'nail')
    for i in range(5):box(-4.6+i*2,9-i%2*2,1.4 if i%2 else -2.2,1.8,7+i%3*2,.8,'cloth')
    bone('neck',(0,30.5,0),'body');box(-1.5,29.5,-1.5,3,5,3,'skin')
    bone('head',(0,34,0),'neck');f=box(-4,33,-5,8,8,7,'black','pale');box(-4.4,38.6,-5.4,8.8,3,7.8,'black')
    put(f['north'],[(x,2,'black') for x in (1,2,5,6)]+[(x,3,'black') for x in (1,2,5,6)]+[(1,3,'eyes'),(6,3,'eyes'),(1,4,'blood'),(6,4,'blood'),(1,5,'blood')])
    for a in range(-4,5,2):box(a-.6,31-abs(a)%3,-5.6+abs(a)*.3,1.2,9,.6,'black',r=[0,0,a*1.5],at=[a,40,-5])
    for i in range(5):box(-4+i*1.8,28-i%2*3,1.6,1.4,12+i%2*3,.7,'black')
    bone('jaw',(0,34.2,-.5),'head');box(-3.4,31.2,-5.2,6.8,3,5.4,'black','pale')
    for a in range(-3,4):box(a-.3,33.4,-5.1,.6,1.5,.6,'nail');
    for i,k in SIDES:limb(i,k,4.4,29.5,11,10,2.8,'skin','skin',4,4.4)
    legs(2.4,15,8,2.8,'skin','skin','skin')
def hollow():
    bone('waist',(0,12,0));bone('body',(0,12,0),'waist')
    box(-3.5,11,-2,7,11,4,'coat');box(-5.5,19,-2.4,11,3,5,'timber');box(-1,20,-1,2,6,2,'black')
    for i in range(6):box(-3.8+i*1.4,6+i%3,-2.3 if i%2 else 1.4,1.3,7,.9,'coat')
    bone('neck',(0,24,-1),'body');bone('head',(0,25,-1),'neck',(0,0,10))
    box(-6,24,-3,12,11,6,'black');box(-6.5,32,-6,13,6,10,'bark');box(-6.5,24,-6,2,9,10,'bark');box(4.5,24,-6,2,9,10,'bark')
    for a,_ in SIDES:
        box(a*2.6-1.2,29.2,-4,2.4,2,1,'window')
        for j in (1,3,4.2):box(a*j-.5,30.6-j*.2,-5.8,1,2,1,'nail')
    for a,b,c,r in [(-6,37,7,-30),(5,37,8,34),(0,38,5,8)]:box(a,b,-1,1.2,c,1.2,'timber',r=[0,0,r],at=[a,b,-1])
    bone('jaw',(0,25,1),'head');box(-6.5,20.5,-6,13,4,10,'bark')
    for j in (-4.6,-3,-1,1,3,4.6):box(j-.5,24,-5.8,1,2.4-abs(j)*.2,1,'nail')
    for i,k in SIDES:limb(i,k,4.6,21,8,7,2.8,'coat','timber',3,3)
    legs(2,12,6,2.8,'cloth','black')
def porter():
    """A tall caretaker with a door instead of a face. The leaf really opens."""
    bone('waist',(0,23,0));bone('body',(0,23,0),'waist',(9,0,0))
    box(-4.5,22,-2.5,9,14,5,'coat');box(-6.5,34,-3,13,7,6,'coat')
    for i in range(6):box(-4.6+i*1.6,13-i%2*2,-2.7 if i%2 else 1.8,1.7,11,1,'coat')
    for j in range(5):box(-.5,24+j*3,-3,1,1,.6,'metal')
    bone('keys',(4.6,24,-2),'body');box(3.6,20,-3,2,4,.5,'metal');box(4.8,18.5,-3.1,1,5,.5,'metal');box(3,19.4,-2.9,1,4,.5,'metal')
    bone('neck',(0,40,-1),'body',(22,0,0));box(-1.6,39,-2.4,3.2,7,3.2,'skin')
    bone('head',(0,45,-2),'neck',(-26,0,0))
    box(-4.5,44,-3,9,15,4,'black');box(-5.5,43,-4.4,1.4,17,5,'rail');box(4.1,43,-4.4,1.4,17,5,'rail');box(-5.5,59,-4.4,11,1.6,5,'rail')
    # What waits behind the door.
    box(-2.6,53,-3.2,1.4,1.4,.5,'eyes');box(1.2,53,-3.2,1.4,1.4,.5,'eyes')
    for a in range(-3,4):box(a-.35,49-abs(a)*.3,-3.4,.7,1.8,.6,'nail');box(a-.35,46.4+abs(a)*.3,-3.4,.7,1.8,.6,'nail')
    bone('leaf',(4.1,44,-4.4),'head');f=box(-4.1,43.6,-4.6,8.2,15.4,1,'door')
    put(f['north'],[(x,y,'43290f') for y in (2,6,8,13) for x in range(1,7)]+[(x,y,'43290f') for x in (1,6) for y in list(range(2,7))+list(range(8,14))]+[(6,7,'metal')])
    box(-3.4,50.6,-5.3,1.1,1.1,1,'metal')
    bone('jaw',(0,46,-1),'head')
    for i,k in SIDES:limb(i,k,6,39,14,14,3.2,'coat','skin',4,5)
    legs(2.6,23,11,3.4,'cloth','cloth')
for name in names:
    u=v=row=0;bones=[];shared={};s=64 if name in human else 128
    im=Image.new('RGBA',(s,s));d=ImageDraw.Draw(im)
    bone('root',(0,0,0),parent=None)
    person(name) if name in human else {'watcher':watcher,'crawler':crawler,'hollow':hollow,'porter':porter}[name]()
    save('RP/models/entity/'+name+'.geo.json',{'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':'geometry.echo.'+name,'texture_width':s,'texture_height':s,'visible_bounds_width':7,'visible_bounds_height':7,'visible_bounds_offset':[0,1.7,0]},'bones':bones}]})
    im.save('RP/textures/entity/echo/'+name+'.png')
# Hands and feet need finished skeletons, the list of clips needs finished movements.
moves.perform()
P=lambda k:f"query.property('echo:{k}')"
ease=lambda k,to,speed:f"variable.{k} = math.lerp(variable.{k}, {to}, math.min(1.0, query.delta_time * {speed}));"
save('RP/entity/witness.entity.json',{'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':'echo:witness',
    'materials':{'default':'entity_alphatest','glow':'entity_emissive_alpha'},
    'textures':{k:'textures/entity/echo/'+k for k in names},'geometry':{k:'geometry.echo.'+k for k in names},
    'animations':{**{k:'animation.echo.'+k for k in moves.clips if not k.startswith('victim_')},**{k:'controller.animation.echo.'+k for k in ('gait','pose','quick')}},
    'scripts':{
        'initialize':[f'variable.{k} = 0.0;' for k in ('look','turn','duck','hit','go','phase')]+['variable.free = 1.0;','variable.gaze = 1.0;','variable.aloft = 0.0;','variable.seed = math.random(0.0, 100.0);','variable.human = 1.0;','variable.beast = 0.0;','variable.watcher = 0.0;','variable.crawler = 0.0;','variable.hollow = 0.0;','variable.porter = 0.0;','variable.hip = 12.0;'],
        'pre_animation':[ease('look',P('look')+' - 60.0','9.0'),ease('turn',P('turn')+' - 90.0','5.0'),ease('duck',P('duck'),'10.0'),ease('hit',P('hit'),'16.0'),
            ease('go',f"math.min(1.0, {P('pace')} / 9.0)",'6.0'),
            # The step is counted from the real speed, so feet do not slide after a teleport.
            f"variable.phase = variable.phase + query.delta_time * {P('pace')} * 15.0;",
            f"variable.human = ({P('form')} == 2) || ({P('form')} == 3) || ({P('form')} == 13);",'variable.beast = 1.0 - variable.human;',*moves.which,*moves.moods,
            # Height of the hips in pixels: crouching and sitting depend on the length of the legs.
            f"variable.hip = 12.0 + 8.0 * ({P('form')} == 0) + 3.0 * ({P('form')} == 1) + 11.0 * ({P('form')} == 12);"],
        'animate':['gait','pose','quick',{'head':'variable.gaze'},'extra']},
    'render_controllers':[{'controller.render.echo':'variable.human > 0.5'},{'controller.render.echo_glow':'variable.human < 0.5'}]}}})
form_of={k:slots.index(k) for k in names}
moves.ground(lambda f,clip,t:view.lowest(names[list(form_of.values()).index(f)],clip,t),list(form_of.values()))
moves.write(save)
icon=Image.new('RGB',(16,16),'#132125');d=ImageDraw.Draw(icon)
for i in range(2,14):d.line((2,i,13,i),rng.choice(['#b9a489','#c5b39a','#d3c3a9']))
for x,y in [(2,4),(12,5),(10,12),(3,11)]:d.line((x,y,x+2,y),'#624b3c')
d.rectangle((2,7,13,9),'#120e15')
for x in [6,9]:d.line((x,7,x,8),'#ffc454')
for p in ['BP','RP']:icon.resize((128,128),0).save(p+'/pack_icon.png')
