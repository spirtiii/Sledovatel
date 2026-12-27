"""Generate original pixel atlases, jointed Bedrock models, entity files and manifests. Animations live in moves.py."""
import json, random, re
from pathlib import Path
from PIL import Image,ImageDraw
import gore, moves, view

rng=random.Random(44)
def save(file, data):
    p=Path(file);p.parent.mkdir(parents=True,exist_ok=True)
    s=json.dumps(data,ensure_ascii=False,indent=2)
    # Thousands of keyframes: a list or a key on one line, not on five.
    if 'animations' in str(file):s=re.sub(r'\[\s+([^\[\]{}]*?)\s+\]',lambda m:'['+re.sub(r'\s*\n\s*',' ',m[1])+']',s);s=re.sub(r'\n +',lambda m:'\n'+' '*((len(m[0])-1)//2),s)
    p.write_text(s)
V=[1,1,0]
rp='5d2f6ce4-19bc-4670-90cb-1126f717b35b'
bp='fcae049d-bd29-4cb7-b7cb-a665d93f1219'
for b in (True,False):
    name='BP' if b else 'RP'
    m={'format_version':2,'header':{'name':'Следователь • Чужой дом | '+('Поведение' if b else 'Ресурсы'),'description':'1.1 • Он выучил тебя','uuid':bp if b else rp,'version':V,'min_engine_version':[1,21,110]},'modules':[{'type':'data' if b else 'resources','uuid':'2273166f-eb74-44c8-ac8f-b7f47163f6ca' if b else '00eadfd3-a24b-4256-98a5-c16d164844b0','version':V}]}
    if b:
        m['modules'].append({'type':'script','language':'javascript','entry':'scripts/main.js','uuid':'c3e4ef63-d83a-4633-bae8-b0c152ea8522','version':V})
        m['dependencies']=[{'uuid':rp,'version':V},{'module_name':'@minecraft/server','version':'2.2.0'},{'module_name':'@minecraft/server-ui','version':'2.0.0'}]
    save(name+'/manifest.json',m)

names=['watcher','crawler','fracture','double','hollow','porter','faceless','small','tall','guest']
human=('double','fracture','faceless','guest')
# Slots 4-10 belong to vanilla animals in stalking.ts and never reach the client model.
slots=names[:4]+['double']*7+names[4:]
props={'echo:form':len(slots)-1,'echo:pose':len(moves.poses)-1,'echo:gait':len(moves.gaits)-1,'echo:pace':80,'echo:look':120,'echo:turn':180,'echo:duck':1,'echo:hit':1}
default={'echo:look':60,'echo:turn':90}
save('BP/entities/witness.json',{'format_version':'1.21.100','minecraft:entity':{'description':{'identifier':'echo:witness','is_spawnable':False,'is_summonable':True,'properties':{k:{'type':'int','range':[0,v],'default':default.get(k,0),'client_sync':True} for k,v in props.items()}},'components':{'minecraft:type_family':{'family':['echo_witness']},'minecraft:collision_box':{'height':1.65,'width':.53},'minecraft:physics':{'has_gravity':False,'has_collision':False},'minecraft:pushable':{'is_pushable':False,'is_pushable_by_piston':False},'minecraft:health':{'value':4000,'max':4000},'minecraft:damage_sensor':{'triggers':[{'cause':c,'deals_damage':'no'} for c in ('lava','fire','fire_tick','magma','fall','drowning','suffocation','contact','freezing','campfire','soul_campfire','block_explosion','entity_explosion','lightning')]},'minecraft:fire_immune':{},'minecraft:persistent':{},'minecraft:nameable':{'always_show':True,'allow_name_tag_renaming':False},'minecraft:knockback_resistance':{'value':1}}}})
q="query.property('echo:form')"
def render(material):
    return {'arrays':{'geometries':{'Array.forms':['Geometry.'+k for k in slots]},'textures':{'Array.skins':['Texture.'+k for k in slots]}},'geometry':f'Array.forms[{q}]','textures':[f'Array.skins[{q}]'],'materials':[{'*':'Material.'+material}]}
save('RP/render_controllers/echo.render_controllers.json',{'format_version':'1.8.0','render_controllers':{'controller.render.echo':render('default'),'controller.render.echo_glow':render('glow')}})

Path('RP/textures/entity/echo').mkdir(exist_ok=True,parents=True)
colors={'bark':'cdbfa6','coat':'2d2b32','timber':'3f3230','black':'0c0b11','boot':'5b3a26','metal':'8d6b43','window':'ffbf4a','moss':'2f4a40','grey':'8d8a93','snow':'e6e2d6','dark':'464350','eyes':'f7f3e8','pale':'b9b0a8','skin':'9b9088','nail':'d9cdb4','door':'8a5f38','rail':'5f3f28','blood':'5a2024','cloth':'3a3440','lining':'541f26','dead':'aba299','rot':'2a2326','gum':'6b1f26','hair':'2c6e2c','gown':'8f8676','tooth':'cfc199','ball':'d8d0bf'}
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
    if t=='gown':
        # A shirt somebody was buried in: folds, and earth from below.
        for a in range(0,w,3):
            for b in range(h):
                if rng.random()<.6:dot(a,b,rng.choice(['7b7364','857c6c']))
        for _ in range(w*h//9):
            b=h-1-int(rng.random()**2*h);dot(rng.randrange(w),b,rng.choice(['4b4035','5c5042','3a312a']))
    if t in ('door','timber','rail') and h>3:
        for a in range(1,w,3):
            for b in range(h):
                if rng.random()<.8:dot(a,b,'33231a' if t=='timber' else '43290f' if t=='door' else '3a2413')
    if t=='dead':
        # Veins, bruises and dirt under a skin which has been wet for a long time.
        for _ in range(max(1,w*h//34)):
            a,b=rng.randrange(w),rng.randrange(h);c=rng.choice(['8d8790','877b7d','94807e'])
            for _ in range(rng.randrange(2,6)):dot(a,b,c);b+=1;a+=rng.choice((-1,0,0,1))
        for _ in range(w*h//30):dot(rng.randrange(w),rng.randrange(h),rng.choice(['7a6b68','93857d','6d5b5a','bdb4a8']))
    if t=='rot':
        for _ in range(w*h//9):dot(rng.randrange(w),rng.randrange(h),rng.choice(['171215','3d3033','4a3536','120e10']))
    if t in ('gum','hair') and h>2:
        for a in range(w):
            if rng.random()<.6:
                b=rng.randrange(h)
                for k in range(rng.randrange(1,6)):dot(a,b+k,rng.choice(['8a2f35','4a1218','3a0d12'] if t=='gum' else ['17451b','0e2c12','5a9440']))
    if t in ('pale','skin'):
        for _ in range(w*h//26):dot(rng.randrange(w),rng.randrange(h),rng.choice(['8b7f7b','a59a92','7d6f72']))
# Faces drawn by hand, two pixels to one: letters are colours, o shines in the dark.
INK={'.':'b9b0a5',',':'9f958c',';':'72665f',':':'51464a','#':'060407','o':'eyes','w':'d8d0bf','v':'a9635f','r':'5c1218','R':'3a090e','t':'d2c49c','T':'9c8d68','g':'6b1f26','h':'205a22'}
ART={
# Skin of a man, pulled over something longer. The smile goes up to the ears.
'watcher':'''hhhhhhhhhhhhhhhh hh;hh;,,,h;hhhhh h;,,.,..,,.;,hhh h,,.,....,.,,,hh h,.,;,..,,;,.,,h h,,;:;,,,;::;,,h ,,:####;:####:,, ,:######;######: ,:##o###;###o##: ,:######;######:
,;:####:,:####:, ,,:r##;,.,;##:,, ,.,r#;,.,,;#:,.. .,,r;,.;;.,:;,,. #,.r,.:##:.,;.,# R#,;,,,##,,,,,## g##:,,;,,;,;:##g :g##g:;;;;:g##g: ,:g#t#tt#t#t#g:, ,,:#ttTttTtt#:,,''',
'watcher_jaw':''':#tTttTttTt##: ,:#tt#tt#tt#:, .,:gg#gg#gg:,. .,,::rr::::,,. ..,,,r,,,;,,.. ;..,,r,..,..,; ;;,..,,..,,,;; ;::;;,;;;,;::;''',
# One eye has come out too far, the other one has gone in.
'crawler':'''hhhhhhhhhhhhhhhh hhhhhhhhhhhhhhhh hhhhhhhhhhhhhhhh hhhhhhhhhhhhhhhh h;:::::;;,,;;,hh ;:######:;::::,h :##wwvw##;####:, :#wwwwww#:####:; :#vww#ow#,##o#:, :#wwwwvw#:####:; :##wwww##,:##:,, ,::r##:;,,;r;,,, #,;r;;,,#,,r,,,# ##,r,,,:#,,r,,## R##::,;,,;,::##R g##tTtt#tTtt##gg''',
'crawler_jaw':''':#tt#tTt#tt##: ,:##g##g##g#:, .,:gggggggg:,. ,.,:rr;:::,,., ;,,,r,,,;,,,,; ;:;;,;;;,;::;;''',
# The one inside the mouth. He looks out.
'swallowed':'''RRR##########RRR RR##:;;,,;:###RR R##;,,....,,;##R ##;,.,,..,,.,;## #:,;::;,,;::;,:# #;:####;:####:;# #;##o###,##o##;# #;:####;:####:;# #:;:rr;,;:r::;:# #:,;r;,;;,r;,,:# ##,,r,:##:r,,,## ##:,;,,,,,,;,:## ###;:######:;### R###:tTttTt:###R RR##:######:##RR RRR##::;;::##RRR''',
# Somebody he has carried in his chest since the first circle.
'chest':'''###::::### #:;,,,,;:# :;,,..,,;: :,::,,::,: :,##;;##,: :;;r,,;;;: #:,,::,,:# #:;####;:# ##:####:## ###::::###''',
'behind':'''################ ####:;;;;;;:#### ##:;,,,..,,,;:## #:;,,......,,;:# #;,;:::;,;:::;;# #;:#####:#####:# #:##www##www##:# #:#ww#ow#wo#w#:# #:##www##www##:# #;:#####:#####:# #;;:##r;,;##::;# #:;,;r;,,,;r;,:# ##;,,r,;;,,r,;## ##:,,,:##:,,,:## #R#;,,;;;;,,;#R# #gR#:;;,,;;:#Rg# :g##tTttTttT##g: :;g#tt#tt#tt#g;: #:g##########g:# #:;gT#tT#tT#g;:# ##:;gttTttTg;:## ###:;;gggg;;:### ####:;;,,;;:#### ################''',
'leaf':'''dDDDDDDDDDDDDDDd DdddddddddddddpD Dd#####dd#####pD Dd#####dd#####pD Dd##o##dd##o##pD Dd#####dd#####pD Dd#####dd#####pD DdddddddddddddpD DppdddDpddddpdDD DdDpdDpdDddpDddD DdpDdpdDpdpDddpD DdddDdddpDdDdddD Ddddddddddddd##D DdpddDdddpddd#MD Dddddddddddddd#D DdDDDDDddDDDDDdD DdDppppddDpppppD DdDpdddddDpddddD DdDpddRddDpdddpD DdDprdRddDpdddpD DdDprdRrdDpRddpD DdDprdRrdDpRdrpD DdDrrrRrddrRrrdD Ddddrdrrdddrdrd#''',
}
# A child. The eyes were bigger than the holes for them, the milk teeth have never fallen out.
ART['small']='''hhhhhhhhhhhhhhhh hhhhhhhhhhhhhhhh hhhhhhhhhhhhhhhh h;hh;hhh;hh;hh;h ,,;h;,h,,;,h,;,, ,:###:,..,:###:, :#####:..:#####: :##o##:..:##o##: :#####:..:#####: ,:###;,;;,;###:, ,,:r;,,::,,;r:,, #,,r,;,..,;,r,,# #:,;,,,;;,,,;,:# g#:;;;;::;;;;:#g :g#tTtTttTtTt#g: ,:g#t#t##t#t#g:,'''
ART['small_jaw']=''':gtTt#tTTt#tTtg: ,:g#tt#tt#tt#g:, ,,:gg#gggg#gg:,, .,,;::rr:::;,,. ;,,..,,r,,..,,; ;;;,,,;;;;,,,;;;'''
# The one who has never needed eyes. Somebody has sewn them up, neatly, a very long time ago.
ART['tall']='''hhhhhhhhhhhhhh hhh;hh;hhh;hhh ;h;,,h,,;h,;h; ,,;.,,..,,.;,, ,;;:;,..,;:;;, ;:RRR:;;:RRR:; :R#R#R::R#R#R: ;:#R#:;;:#R#:; :R#R#R::R#R#R: ,;:r::,,::r:;, ,,;r;,;;,;r;,, ,.,r,:##:,r,., ,,,,;:##:;,,,, :;,,,;;;;,,,;: #:;,,,,,,,,;:# g#:;;::::;;:#g #tg#:rrrr:#gt# :#TtgTtTtgtT#:'''
ART['tall_jaw']=''':#tTgtTtTgTt#: ,:#gt#gg#tg#:, ,,:#gggggg#:,, ,.,;:rRRr:;,., ;,,.,,rr,,.,,; ;;,,.,,r,.,,;; :;;,,,,,,,,;;: ;::;;;,,;;;::;'''
INK.update({'d':'7a4c2e','D':'43290f','p':'94603b','M':'8d6b43'})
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
    if t in ART:
        for y,line in enumerate(ART[t].split()):
            for x,k in enumerate(line):
                c=INK[k];n=0 if k in '#o' else rng.randint(-6,6);im.putpixel((at[0]+x,at[1]+y),(*shade(color(colors.get(c,c)),n),glow.get(c,255)))
    else:patch(*at,w,h,t,dark)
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
            if face in ART:q=ART[face].split();a,c=len(q[0]),len(q)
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
    for x,y,w,h,t in [(0,0,32,16,'2c1f1e'),(16,16,24,16,'42545f'),(40,16,16,16,'42545f'),(32,48,16,16,'42545f'),(0,16,16,16,'2c2d33'),(16,48,16,16,'2c2d33')]:patch(x,y,w,h,t)
    patch(8,10,8,6,'a98a78')
    for i in [8,9,13,15]:d.line((i,9,i,10+i%3),'#2a1b1a')
    # Almost a man. Only there is nothing in his eyes, and he does not close his mouth quite the way people do.
    for i in [9,13]:
        d.line((i,12,i+1,12),'#0c090c');d.line((i,13,i+1,13),'#93766a');d.point((i,11),'#9a7d6f')
    d.line((10,14,13,14),'#7a564b');d.point((9,14),'#96786a')
    for x,y in [(40,16),(32,48)]:patch(x,y+12,16,4,'a98a78');patch(x+8,y,4,4,'8f7365');d.line((x,y+15,x+15,y+15),'#8f7365')
    for x,y in [(0,16),(16,48)]:patch(x,y+14,16,2,'231d1b')
    d.line((26,20,29,20),'#94786a');d.line((27,21,28,21),'#94786a')
    # Dirt of the place he came out of.
    for _ in range(70):
        x,y=rng.choice([(rng.randrange(20,28),rng.randrange(26,32)),(rng.randrange(0,16),rng.randrange(24,30)),(rng.randrange(16,32),rng.randrange(56,62))]);d.point((x,y),'#'+rng.choice(['231f1d','332a24','1b1a1e']))
    if kind=='fracture':
        # The edges of the split and two eyes which look past each other.
        for y in range(8,16):
            for x,c in [(11,'4a1218'),(12,'5c1218')]:
                if y%3:d.point((x,y),'#'+c)
        for x,y in [(10,13),(13,14),(10,10)]:d.point((x,y),'#6b2a2a')
        d.line((9,12,10,12),'#0a070b');d.line((13,11,14,11),'#0a070b');d.line((13,12,14,12),'#7f6457');d.point((9,12),'#f7f3e8');d.point((14,11),'#f7f3e8')
        for i in range(9):d.line((29+i%3,20+i,31+i%2,20+i),'#241719')
    if kind=='guest':
        # A living man: tired, unshaven, with whites in his eyes. That is how he differs from the others.
        patch(0,0,32,16,'3f2f22');patch(8,9,8,7,'b08c78');patch(0,8,8,8,'3f2f22')
        for x in (2,3,4,5,6,17,18,19,20,21):d.line((x,11,x,14),'#a98573')
        for x,n in zip(range(8,16),(2,1,2,1,1,3,1,2)):d.line((x,8,x,8+n-1),'#3a2a1e')
        for x,y,q in [(9,12,'d9d4ca'),(10,12,'39503a'),(13,12,'39503a'),(14,12,'d9d4ca'),(9,11,'3a2a1e'),(10,11,'4a3728'),(13,11,'4a3728'),(14,11,'3a2a1e'),(9,13,'8d6a5e'),(10,13,'93705f'),(13,13,'93705f'),(14,13,'8d6a5e'),(11,13,'9c7866'),(12,13,'94705f'),(14,9,'8c3a34'),(14,10,'97483e')]:d.point((x,y),'#'+q)
        # The beard of three weeks.
        for x in range(8,16):
            for y in (13,14,15):
                if y>13 or x in (8,15):d.point((x,y),'#'+rng.choice(['4a3626','5a4431','6b513d','3f2d20']))
        d.line((11,14,12,14),'#7a4a40')
        for x,y in [(16,16)]:patch(x,y,24,16,'6a5238')
        for x,y in [(40,16),(32,48)]:
            patch(x,y,16,12,'6a5238');patch(x,y+12,16,4,'a98573');patch(x+8,y,4,4,'9a7768')
            for q in range(y+4,y+12,2):d.line((x,q,x+15,q),'#5b4530')
            d.line((x,y+11,x+15,y+11),'#4a3827')
        # A knitted jersey, somebody else's scarf and a patch sewn on by a man.
        for y in range(20,32,2):d.line((16,y,39,y),'#5b4530')
        d.rectangle((16,20,39,21),'#7c2c2b');d.line((16,22,39,22),'#5e2022');d.rectangle((25,22,26,26),'#7c2c2b');d.line((25,24,26,24),'#94403a')
        d.rectangle((21,26,23,28),'#7d7a5c')
        for x,y in [(20,26),(24,27),(21,29),(23,25)]:d.point((x,y),'#cfc8ae')
        for x,y in [(0,16),(16,48)]:
            patch(x,y,16,14,'39424f');patch(x,y+11,16,5,'3a2a1f');d.line((x,y+11,x+15,y+11),'#5a4433')
        d.rectangle((4,24,6,25),'#59503f')
    if kind=='faceless':
        patch(8,8,8,8,'ab9284')
        # Something is pressed against the skin from inside and shouts.
        for a,b,c in [(9,11,'7a6156'),(10,11,'695148'),(13,11,'695148'),(14,11,'7a6156'),(9,12,'8b7165'),(10,12,'7a6156'),(13,12,'7a6156'),(14,12,'8b7165'),(9,10,'b9a193'),(10,10,'b9a193'),(13,10,'b9a193'),(14,10,'b9a193'),(10,13,'b9a193'),(13,13,'b9a193'),(11,13,'7a6156'),(12,13,'7a6156'),(11,14,'5a433c'),(12,14,'5a433c'),(11,15,'695148'),(12,15,'695148'),(10,14,'8b7165'),(13,14,'8b7165'),(10,15,'927a6d'),(13,15,'927a6d')]:d.point((a,b),'#'+c)
def person(kind):
    skin(kind)
    # A mouth nobody has seen yet: it waits inside the head. The corner of the classic skin it lives in is never shown.
    d.rectangle((24,0,31,7),'#0b0709')
    for x in range(25,31):d.point((x,1+(x%3==0)),'#cfc3a4' if x%2 else '#a99c7f');d.point((x,6-(x%3==1)),'#b8ab8b' if x%2 else '#8f8468')
    d.line((24,0,31,0),'#4a1218');d.line((24,7,31,7),'#4a1218')
    bone('waist',(0,12,0));bone('body',(0,12,0),'waist');box(-4,12,-2,8,12,4,(16,16,0))
    bone('neck',(0,24,0),'body');bone('head',(0,24,0),'neck',(0,0,-17) if kind=='fracture' else (0,0,0))
    corner=lambda x,y,w,h:{k:{'uv':[x,y],'uv_size':[w,h]} for k in ('north','south','east','west','up','down')}
    def raw(o,s,uv,r=None,at=None):bones[-1]['cubes'].append({'origin':o,'size':s,'uv':uv,**({'pivot':at,'rotation':r} if r else {})})
    if kind=='fracture':
        # The skull has come apart along the nose. There are teeth where nobody has teeth.
        for i,_ in SIDES:
            j=0 if i<0 else 4;inner='west' if i<0 else 'east'
            uv={'north':{'uv':[8+j,8],'uv_size':[4,8]},'south':{'uv':[28-j,8],'uv_size':[4,8]},'east':{'uv':[0,8],'uv_size':[8,8]},'west':{'uv':[16,8],'uv_size':[8,8]},'up':{'uv':[8+j,0],'uv_size':[4,8]},'down':{'uv':[16+j,0],'uv_size':[4,8]}}
            uv['west' if i<0 else 'east']={'uv':[24,0],'uv_size':[8,8]}
            turn=[-2*i,0,i*(8 if i<0 else 15)];pin=[0,24,0];raw([min(0,i*4),24,-4],[4,8,8],uv,turn,pin)
            for q in range(6):raw([min(0,-i*(1+q%2*.35)),25.1+q*1.1,-3.9+q%3*.3],[1+q%2*.35,.6,.7],corner(25,1,1,1),turn,pin)
        raw([-1.6,24.2,-1.6],[3.2,6.2,4.6],corner(26,3,3,2))
    else:box(-4,24,-4,8,8,8,(0,0,0))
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
        # Two joints: the second one is black and bent inwards.
        a=(j-(claws-1)/2)*.95;l=reach+(j in (1,2))*1.2;m=l*.52;q=i*(3+j);X=i*(x+t/2)
        box(X-.45,y-2-m,a-.45,.9,m,.9,flesh,r=[0,0,q],at=[X,y-2,a])
        box(X-.35+q*.018*m,y-2-l,a-.35,.7,l-m+.2,.7,'rot',r=[8,0,-q*.5],at=[X+q*.018*m,y-2-m,a])
def legs(x,hip,thigh,thick,cloth,flesh,foot='boot'):
    for i,k in SIDES:
        t=thick;bone('leg_'+k,(i*x,hip,0));box(i*x-t/2,hip-thigh,-t/2,t,thigh+1,t,cloth)
        y=hip-thigh;bone('shin_'+k,(i*x,y,0),'leg_'+k);s=t-.8
        box(i*x-s/2,1,-s/2,s,y-.5,s,flesh)
        if foot!='bare':box(i*x-2,0,-3.5,4,2,5.5,foot);continue
        box(i*x-1.5,0,-2.1,3,1.7,4,'dead')
        for j in range(3):box(i*x-1.5+j*1.05,0,-3.3-(j==1)*.3,.85,1,1.6,'rot' if j%2 else 'dead')
def ribs(y,n,w,z,t='pale'):
    for j in range(n):box(-w/2,y+j*2.4,z,w,1,1,t,r=[0,0,3 if j%2 else -4])
def cage(y,n,w,z,gap,t='tooth'):
    """Ribs which stand out of the body, open in the middle."""
    for j in range(n):
        k=w/2-abs(j-n*.4)*.28
        for i,_ in SIDES:
            box(min(i*gap,i*k),y+j*2.1,z-.5,k-gap,.9,.9,t,r=[0,0,i*(9-j)],at=[i*k,y+j*2.1,z])
            box(i*k-.45,y+j*2.1,z-.5,.9,.9,2.6,t,r=[-8,0,0],at=[i*k,y+j*2.1,z])
def hair(strands,z,t='hair'):
    for x,y,l,w,q in strands:
        box(x,y-l,z,w,l,.6,t,r=[0,0,q],at=[x+w/2,y,z])
        # Long hair may go through a floor, a face may not: it gets a bone of its own.
        if t=='hair':wig.append(bones[-1]['cubes'].pop())
def watcher():
    """Somebody very tall has put on the face of a man. It is too small for him."""
    bone('waist',(0,20,0));bone('body',(0,20,0),'waist',(6,0,0))
    box(-3,19,-1.6,6,8,3.6,'dead');box(-4.6,26,-1,9.2,11,3.6,'coat');box(-6,34,-3,12,4,6,'coat');box(-5.4,19,-1.4,1.6,16,4.4,'coat');box(3.8,19,-1.4,1.6,16,4.4,'coat')
    box(-3.8,25.6,-1.6,7.6,9,.8,'gum');box(-2.3,28.2,-2.2,4.6,5,.8,'black','chest');cage(24.6,5,9.2,-2.3,1.1)
    for i in range(8):box(-5+i*1.35,14.6-i%3*1.2,-2.2 if i%2 else 1.4,1.5,7+i%3*1.4,.9,'coat' if i!=3 else 'lining')
    # The lit window he carries on his back.
    box(-3.5,24,2.4,7,8,1,'rail')
    for a in (-2.8,.3):
        for b in (25,28.3):box(a,b,3.1,2.5,2.6,.6,'window')
    for j in range(3):box(-.7,32.6+j*1.7,2.6,1.4,1.2,1.9-j*.3,'tooth')
    bone('neck',(0,37,-1),'body',(14,0,0));box(-1.3,36,-2,2.6,7,2.6,'dead')
    for i,_ in SIDES:box(i*1.4-.3,36,-2.6,.6,6,.6,'gum')
    bone('head',(0,41,-2),'neck',(-16,0,-11))
    box(-4,43,-6.5,8,10,7.5,'dead','watcher');box(-3.4,41.4,-5.8,6.8,2,6,'gum');box(-4.3,51,-6.1,8.6,2.8,8,'hair');box(-4.2,42,-1,8.4,10,2.6,'hair')
    # The edge of the face: it is held by threads.
    for i,_ in SIDES:
        box(i*4.05-.25,43,-6.7,.5,8.5,1.2,'gum')
        for j in range(3):box(i*(3.7-j*.5)-.15,40.6,-6.45+j*.2,.3,3,.3,'gum',r=[0,0,i*(6-j*5)])
        box(i*4.3-.25,38.5,-4.9,.5,13,1.7,'hair',r=[2,0,0],at=[i*4.3,51,-4]);box(i*4.35-.25,41,-2.6,.5,10.5,1.9,'hair')
    for j in range(8):box(-3.1+j*.8,41.9+.35*(j in (0,3,7))-.3*(j in (2,5)),-6.45,.66,1.5,.6,'tooth')
    hair([(-4.5,52.5,15,1.1,4),(3.5,52.5,13,1,-4),(-3.4,53,6.5,.8,9),(2.5,53,9,.7,-7),(-4.8,51,19,.9,1)],-6.95);hair([(-4,50,17,2.2,3),(-1.2,50,21,2.4,-2),(1.8,50,16,2.2,-4)],1.7)
    for a,b,c,r in [(-3,53,6,-30),(-1,53.5,9,-7),(2.4,53,8,22),(3.6,52,4,50)]:box(a,b,-3,.8,c,.8,'timber',r=[0,0,r],at=[a,b,-3])
    box(-3.4,58.6,-3,.6,3.4,.6,'timber',r=[0,0,30],at=[-3,58.6,-3]);box(4.6,57,-3,.6,3,.6,'timber',r=[0,0,-22],at=[4.6,57,-3])
    bone('jaw',(0,42.4,0),'head');box(-3.5,38.4,-6.4,7,4,6.4,'dead','watcher_jaw')
    for j in range(7):box(-2.75+j*.8,41.8-.3*(j in (1,4)),-6.1,.62,1.5,.6,'tooth')
    hair([(-2.6,38.6,3.4,.5,3),(1.7,38.6,4.6,.5,-3)],-5.6,'gum')
    for i,k in SIDES:limb(i,k,5,36,11,11,3,'coat','dead',4,5)
    legs(2.4,20,10,3,'cloth','dead','bare')
def crawler():
    """Drowned. Everything between the ribs and the hips has fallen in."""
    bone('waist',(0,15,0));bone('body',(0,15,0),'waist')
    box(-3.6,13.4,-1.8,7.2,2.6,3.8,'dead');box(-1.7,15.5,-.4,3.4,6.5,2.4,'dead');box(-1.3,16,-.9,2.6,5.6,.7,'gum');box(-4.6,21,-1.6,9.2,8,4,'dead');box(-5,27.6,-2.4,10,3.4,4.8,'dead')
    cage(19.6,5,9.4,-2,.9,'dead')
    for j in range(8):box(-.6,14+j*2.1,1.8,1.2,1.3,1.8+j%2*.9,'tooth',r=[-18,0,0])
    for i in range(5):box(-4.2+i*1.8,8-i%2*2,1.4 if i%2 else -2,1.6,7+i%3*2,.7,'cloth')
    bone('neck',(0,30.5,0),'body');box(-1.3,29.5,-1.3,2.6,5,2.6,'dead')
    for i,_ in SIDES:box(i*1.3-.25,29.6,-1.7,.5,4.6,.5,'gum')
    bone('head',(0,34,0),'neck');box(-4,33,-5,8,8,7,'dead','crawler');box(-4.4,39,-5.4,8.8,2.6,7.8,'hair');box(-4.4,31,-.5,8.8,9,2.9,'hair')
    # The eye itself.
    box(-3,35.9,-5.7,2.9,2.5,1.2,'ball');box(-1.9,36.6,-5.9,1.1,1.1,.4,'black');box(-1.55,36.95,-6,.4,.4,.3,'eyes')
    for j in range(8):box(-3.2+j*.84,32.2-.35*(j%3==1),-5,.66,1.5,.6,'tooth')
    hair([(-4.7,40.5,15,1,2),(-.2,40.8,9,.7,-3),(1.1,40.8,17,1.1,3),(2.6,40.6,13,1.2,-2),(3.8,40.2,19,.9,-3)],-5.75);hair([(-4.2,38,15,1.9,2),(-2,38,20,2,-1),(.4,38,17,1.8,2),(2.4,38,21,1.8,-3)],2)
    bone('jaw',(0,34.2,-.5),'head');box(-3.4,30.6,-5.1,6.8,3,5.2,'dead','crawler_jaw')
    for j in range(7):box(-2.75+j*.8,32.9-.4*(j in (2,5)),-4.9,.62,1.6,.6,'tooth')
    for i,k in SIDES:limb(i,k,4.4,29.5,11,10,2.6,'dead','dead',4,4.4)
    legs(2.4,15,8,2.6,'dead','dead','bare')
def hollow():
    """The head is a mouth. The one who was the first is still looking out of it."""
    bone('waist',(0,12,0));bone('body',(0,12,0),'waist')
    box(-3.5,11,-2,7,11,4,'coat');box(-5.5,19,-2.4,11,3,5,'dead');box(-1,20,-1,2,6,2,'gum');cage(12.6,3,6.6,-2.2,.7)
    for i in range(6):box(-3.8+i*1.4,6+i%3,-2.3 if i%2 else 1.4,1.3,7,.9,'coat')
    bone('neck',(0,24,-1),'body');bone('head',(0,25,-1),'neck',(0,0,10))
    box(-5,23.2,-2.2,10,9,5,'gum','swallowed');box(-6.5,32.6,-6,13,5.4,10,'dead');box(-6.5,24,-6,1.8,9,10,'dead');box(4.7,24,-6,1.8,9,10,'dead')
    box(-5,32,-6.2,10,1.3,8,'gum');box(-5.1,24,-6.2,.9,9,7,'gum');box(4.2,24,-6.2,.9,9,7,'gum')
    # Where the eyes should be there is only skin with two seams.
    for i,_ in SIDES:
        box(i*3-1.4,34.9,-6.2,2.8,.6,.5,'rot',r=[0,0,i*-8])
        for j in range(3):box(i*3-1+j*.9,34.5,-6.3,.3,1.5,.4,'black')
    for j in range(10):box(-4.5+j,30.3+(j*7%4)*.3-abs(j-4.5)*.12,-6,.8,2.6,.8,'tooth')
    for j in range(8):box(-3.9+j,30.7,-4.6,.7,1.8,.7,'tooth')
    hair([(-6.8,37,14,1.1,4),(5.6,37,17,1.1,-4),(-6.9,36,9,.9,9)],-6.3);hair([(-6,37,16,2.6,2),(-3,37,20,3,-1),(.4,37,17,3,1),(3.2,37,21,2.6,-3)],4)
    for a,b,c,r in [(-5.4,37,6,-30),(4.6,37,8,34),(0,37.6,4,8)]:box(a,b,-1,1,c,1,'timber',r=[0,0,r],at=[a,b,-1])
    bone('jaw',(0,25,1),'head');box(-6.5,20.5,-6,13,3.6,10,'dead');box(-5.4,23.6,-6.2,10.8,1,9,'gum')
    for j in range(10):box(-4.5+j,24,-5.9,.8,2.2-(j*5%3)*.4,.8,'tooth')
    box(-1.6,24.2,-7.4,3.2,.9,7,'lining',r=[9,0,4]);hair([(-3.4,20.8,1.6,.5,0),(-.8,20.8,2.4,.6,0),(2.6,20.8,1.2,.5,0)],-5.8,'gum')
    for i,k in SIDES:limb(i,k,4.6,21,8,7,2.8,'coat','dead',3,3)
    legs(2,12,6,2.8,'cloth','dead','bare')
def small():
    """As tall as a child. Everything on him is the right size except the hands, the head and the smile."""
    bone('waist',(0,6,0));bone('body',(0,6,0),'waist')
    box(-2.6,5.4,-1.5,5.2,7,3,'gown');box(-3.3,3.4,-1.9,6.6,3.6,3.8,'gown');box(-3,10.4,-1.7,6,1.8,3.4,'gown')
    for i in range(6):box(-3.2+i*1.1,2.2+i%3*.5,-1.8 if i%2 else 1.1,1,1.8,.6,'gown')
    # A row of buttons done up one hole wrong.
    for j in range(3):box(-.35+j%2*.5,6.6+j*1.7,-1.75,.7,.7,.3,'black')
    bone('neck',(0,12,0),'body');box(-.8,11.6,-.8,1.6,1.8,1.6,'dead')
    bone('head',(0,13,0),'neck',(0,0,9))
    box(-4,13.6,-4.4,8,7.6,7.4,'dead','small');box(-4.35,20,-4.8,8.7,2.2,8.2,'hair');box(-4.3,14.6,.2,8.6,6.4,3.2,'hair')
    for i,_ in SIDES:box(i*4.1-.25,16.4,-3.4,.5,4.4,3,'hair')
    for j in range(7):box(-2.75+j*.8,13.5-.3*(j in (1,4)),-4.55,.6,1.1,.5,'tooth')
    hair([(-4.3,21.4,7.6,.9,3),(-2.7,21.6,3.6,.7,-4),(-.6,21.6,4.4,.6,2),(1.5,21.6,3.2,.8,-3),(3.4,21.4,8.4,.8,-3)],-5.05);hair([(-3.9,18,8.2,2,2),(-1.7,18,10,1.8,-1),(.4,18,8.8,1.8,1),(2.2,18,9.6,1.7,-2)],3)
    # Two tails of hair somebody has tied for him, one higher than the other.
    for i,_ in SIDES:
        y=19.4+(i>0)*1.2;box(i*4.6-.6,y-.5,-1.3,1.2,1.2,1.2,'lining');hair([(i*5.2-.7,y+.6,6.4,1.4,i*42),(i*5.2-.4,y+.3,7.6,.8,i*30)],-1.1)
    bone('jaw',(0,14.2,-.4),'head');box(-3.5,11.6,-4.2,7,2.4,4.6,'dead','small_jaw')
    for j in range(7):box(-2.75+j*.8,13.6-.3*(j in (2,5)),-4.1,.6,1.1,.5,'tooth')
    for i,k in SIDES:limb(i,k,2.7,11.6,4.2,3.6,1.9,'gown','dead',4,1.9)
    legs(1.6,6,3,2,'dead','dead','bare')
def porter():
    """A tall caretaker with a door instead of a face. The leaf really opens."""
    bone('waist',(0,23,0));bone('body',(0,23,0),'waist',(9,0,0))
    box(-4.5,22,-2.5,9,14,5,'coat');box(-6.5,34,-3,13,7,6,'coat')
    for i in range(6):box(-4.6+i*1.6,13-i%2*2,-2.7 if i%2 else 1.8,1.7,11,1,'coat')
    for j in range(5):box(-.5,24+j*3,-3,1,1,.6,'metal')
    bone('keys',(4.6,24,-2),'body');box(3.6,20,-3,2,4,.5,'metal');box(4.8,18.5,-3.1,1,5,.5,'metal');box(3,19.4,-2.9,1,4,.5,'metal')
    bone('neck',(0,40,-1),'body',(22,0,0));box(-1.6,39,-2.4,3.2,7,3.2,'dead')
    for i,_ in SIDES:box(i*1.5-.3,39,-2.9,.6,6,.6,'gum')
    bone('head',(0,45,-2),'neck',(-26,0,0))
    box(-4.5,44,-3,9,15,4,'black');box(-5.5,43,-4.4,1.4,17,5,'rail');box(4.1,43,-4.4,1.4,17,5,'rail');box(-5.5,59,-4.4,11,1.6,5,'rail')
    # What waits behind the door.
    box(-4,45,-3.3,8,13,.4,'black','behind')
    for a in range(-3,4):box(a-.35,49.6-abs(a)*.15,-3.9,.7,1.6,.7,'tooth');box(a-.35,46.9+abs(a)*.2,-3.9,.7,1.5,.7,'tooth')
    # Somebody holds the door from the other side. What runs from under it is not water.
    for j in range(4):
        y=50.4+j*1.15;box(-5.1,y,-5.6-j%2*.1,2.9+(j in (1,2))*.7,.85,.8,'dead',r=[0,0,j*4-6]);box(-2.4+(j in (1,2))*.7,y-.02+(j*4-6)*.045,-5.75-j%2*.1,1,.6,.6,'rot',r=[0,0,j*4-6])
    hair([(-3.6,44,3.4,.7,0),(-1.9,44,6,.6,0),(.4,44,2.6,.8,0),(1.6,44,7.4,.5,0),(3.1,44,4,.6,0)],-4.5,'lining')
    bone('leaf',(4.1,44,-4.4),'head');box(-4.1,43.6,-4.6,8.2,15.4,1,'door','leaf');box(-3.4,50.6,-5.1,1.1,1.1,.8,'metal')
    bone('jaw',(0,46,-1),'head')
    for i,k in SIDES:limb(i,k,6,39,14,14,3,'coat','dead',4,5)
    legs(2.6,23,11,3.2,'cloth','cloth','rot')
def tall():
    """Higher than the roof. Blind: he feels the world with his hands, and there is a lot of hand."""
    bone('waist',(0,40,0));bone('body',(0,40,0),'waist',(9,0,0))
    box(-3.4,38.6,-1.8,6.8,3.4,3.8,'dead');box(-2.1,41.6,-.6,4.2,9,2.6,'dead');box(-1.6,42,-1.1,3.2,8,.7,'gum')
    box(-4.8,49.6,-2,9.6,9,4.4,'dead');box(-6,57.6,-2.6,12,4.6,5.2,'dead');cage(47.6,6,9.8,-2.4,.9,'dead')
    for j in range(11):box(-.6,41+j*1.95,2.1,1.2,1.2,2+j%3*.8,'tooth',r=[-20,0,0])
    # What is left of a shirt he has grown out of.
    for i in range(7):box(-4.6+i*1.4,34.6-i%3*2.2,-2.1 if i%2 else 1.5,1.5,6+i%3*2.4,.8,'gown')
    for i,_ in SIDES:box(i*5.2-.9,52,-2.4,1.8,9,5,'gown')
    bone('neck',(0,61,-1),'body',(38,0,0));box(-1.4,60,-2.4,2.8,10.5,2.8,'dead')
    for i,_ in SIDES:box(i*1.4-.3,60,-2.9,.6,9.6,.6,'gum')
    for j in range(4):box(-.45,61.4+j*2.3,.2,.9,1,1.4,'tooth')
    bone('head',(0,69.6,-1.4),'neck',(-44,0,6))
    box(-3.5,70.6,-6.4,7,9,6.6,'dead','tall');box(-3,69.2,-5.8,6,1.8,5.4,'gum');box(-3.8,78.6,-6.6,7.6,2,7.4,'hair');box(-3.7,70.4,-.4,7.4,9.4,1.6,'hair')
    for i,_ in SIDES:box(i*3.55-.2,71.6,-5.4,.4,8,2,'hair')
    # The threads stick out.
    for i,_ in SIDES:
        for j in range(4):box(i*1.95-1.2+j*.75,74.2-j%2*.5,-6.75,.22,2.3+j%2*.7,.4,'black',r=[0,0,14-j*9])
    for j in range(9):box(-2.95+j*.68,69.6+.3*(j%4==1)-.35*(j%3==0),-6.4,.5,1.8,.5,'tooth')
    hair([(-3.9,80,15,.8,3),(-2.8,80.2,5,.6,8),(1.2,80.2,7,.6,-6),(2.9,80,19,.9,-3)],-6.9);hair([(-3.4,78,20,1.7,2),(-1.2,78,25,1.9,-1),(1.4,78,18,1.8,-3)],1.3)
    bone('jaw',(0,70.6,-.8),'head');box(-3.2,66.6,-6.1,6.4,3.8,5.8,'dead','tall_jaw')
    for j in range(8):box(-2.6+j*.68,69.8-.35*(j%3==1),-5.9,.5,1.7,.5,'tooth')
    for i,k in SIDES:
        limb(i,k,5.4,61.4,28,26,2.9,'dead','dead',5,5.2)
        # Knuckles are worn down to the bone.
        for j in range(5):box(i*6.85-.3,6.9,(j-2)*.95-.3,.6,.7,.6,'tooth')
    legs(2.8,40,20,3.1,'dead','dead','bare')
    for i,k in SIDES:box(i*2.8-1.75,29,-1.8,3.5,10,3.6,'cloth');next(b for b in bones if b['name']=='leg_'+k)['cubes'].append(bones[-1]['cubes'].pop())
for name in names:
    # Whoever has joined later has dice of his own: the skins of the others stay as they were.
    dice=rng.getstate()
    if name in ('small','tall','guest'):rng.seed(45+('small','tall','guest').index(name))
    u=v=row=0;bones=[];wig=[];shared={};s=64 if name in human else 128
    im=Image.new('RGBA',(s,s));d=ImageDraw.Draw(im)
    bone('root',(0,0,0),parent=None)
    person(name) if name in human else {'watcher':watcher,'crawler':crawler,'hollow':hollow,'porter':porter,'small':small,'tall':tall}[name]()
    if wig:bone('hair',next(b['pivot'] for b in bones if b['name']=='head'),'head');bones[-1]['cubes']=wig
    save('RP/models/entity/'+name+'.geo.json',{'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':'geometry.echo.'+name,'texture_width':s,'texture_height':s,'visible_bounds_width':15 if name=='tall' else 10,'visible_bounds_height':14,'visible_bounds_offset':[0,1.2,0]},'bones':bones}]})
    im.save('RP/textures/entity/echo/'+name+'.png')
    if name in ('small','tall','guest'):rng.setstate(dice)
# Hands and feet need finished skeletons, the list of clips needs finished movements.
moves.perform()
P=lambda k:f"query.property('echo:{k}')"
ease=lambda k,to,speed:f"variable.{k} = math.lerp(variable.{k}, {to}, math.min(1.0, query.delta_time * {speed}));"
save('RP/entity/witness.entity.json',{'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':'echo:witness',
    'materials':{'default':'entity_alphatest','glow':'entity_emissive_alpha'},
    'textures':{k:'textures/entity/echo/'+k for k in names},'geometry':{k:'geometry.echo.'+k for k in names},
    'animations':{**{k:'animation.echo.'+k for k in moves.clips if not k.startswith('victim_')},**{k:'controller.animation.echo.'+k for k in ('gait','pose','quick')}},
    'scripts':{
        'initialize':[f'variable.{k} = 0.0;' for k in ('look','turn','duck','hit','go','phase')]+['variable.free = 1.0;','variable.gaze = 1.0;','variable.aloft = 0.0;','variable.seed = math.random(0.0, 100.0);','variable.human = 1.0;','variable.beast = 0.0;','variable.watcher = 0.0;','variable.crawler = 0.0;','variable.hollow = 0.0;','variable.porter = 0.0;','variable.small = 0.0;','variable.tall = 0.0;','variable.step = 1.0;','variable.hip = 12.0;'],
        'pre_animation':[ease('look',P('look')+' - 60.0','9.0'),ease('turn',P('turn')+' - 90.0','5.0'),ease('duck',P('duck'),'10.0'),ease('hit',P('hit'),'16.0'),
            ease('go',f"math.min(1.0, {P('pace')} / 9.0)",'6.0'),
            # The step is counted from the real speed, so feet do not slide after a teleport.
            f"variable.phase = variable.phase + query.delta_time * {P('pace')} * 15.0;",
            f"variable.human = ({P('form')} == 2) || ({P('form')} == 3) || ({P('form')} == 13) || ({P('form')} == 16);",'variable.beast = 1.0 - variable.human;',*moves.which,*moves.moods,
            # Height of the hips in pixels: crouching and sitting depend on the length of the legs.
            f"variable.hip = 12.0 + 8.0 * ({P('form')} == 0) + 3.0 * ({P('form')} == 1) + 11.0 * ({P('form')} == 12) - 6.0 * ({P('form')} == 14) + 28.0 * ({P('form')} == 15);"],
        'animate':['gait','pose','quick',{'head':'variable.gaze'},'extra']},
    'render_controllers':[{'controller.render.echo':'variable.human > 0.5'},{'controller.render.echo_glow':'variable.human < 0.5'}]}}})
form_of={k:slots.index(k) for k in names}
moves.ground(lambda f,clip,t:view.lowest(names[list(form_of.values()).index(f)],clip,t),list(form_of.values()))
moves.write(save)
gore.write(save)
icon=Image.new('RGB',(16,16),'#132125');d=ImageDraw.Draw(icon)
for i in range(2,14):d.line((2,i,13,i),rng.choice(['#b9a489','#c5b39a','#d3c3a9']))
for x,y in [(2,4),(12,5),(10,12),(3,11)]:d.line((x,y,x+2,y),'#624b3c')
d.rectangle((2,7,13,9),'#120e15')
for x in [6,9]:d.line((x,7,x,8),'#ffc454')
for p in ['BP','RP']:icon.resize((128,128),0).save(p+'/pack_icon.png')
