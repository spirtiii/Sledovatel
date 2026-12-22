"""Generate original pixel atlases, Bedrock models, animation and audio."""
import json, random, math, subprocess
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
rng=random.Random(44)
def save(file, data):
 p=Path(file);p.parent.mkdir(parents=True,exist_ok=True)
 p.write_text(json.dumps(data,ensure_ascii=False,indent=2))
V=[0,2,0]
rp='5d2f6ce4-19bc-4670-90cb-1126f717b35b'
bp='fcae049d-bd29-4cb7-b7cb-a665d93f1219'
for b in (True,False):
 name='BP' if b else 'RP'
 m={'format_version':2,'header':{'name':'Следователь • Чужой дом | '+('Поведение' if b else 'Ресурсы'),'description':'0.2 • Прятки, память троп и шесть обликов','uuid':bp if b else rp,'version':V,'min_engine_version':[1,21,110]},'modules':[{'type':'data' if b else 'resources','uuid':'2273166f-eb74-44c8-ac8f-b7f47163f6ca' if b else '00eadfd3-a24b-4256-98a5-c16d164844b0','version':V}]}
 if b:
  m['modules'].append({'type':'script','language':'javascript','entry':'scripts/main.js','uuid':'c3e4ef63-d83a-4633-bae8-b0c152ea8522','version':V})
  m['dependencies']=[{'uuid':rp,'version':V},{'module_name':'@minecraft/server','version':'2.2.0'},{'module_name':'@minecraft/server-ui','version':'2.0.0'}]
 save(name+'/manifest.json',m)
names=['watcher','crawler','fracture','double','hound','pig']
props={'echo:form':5,'echo:walking':1,'echo:duck':1,'echo:look':120,'echo:hit':1}
save('BP/entities/witness.json',{'format_version':'1.21.100','minecraft:entity':{'description':{'identifier':'echo:witness','is_spawnable':False,'is_summonable':True,'properties':{k:{'type':'int','range':[0,v],'default':60 if v==120 else 0,'client_sync':True} for k,v in props.items()}},'components':{'minecraft:type_family':{'family':['echo_witness']},'minecraft:collision_box':{'height':1.65,'width':.53},'minecraft:physics':{'has_gravity':False,'has_collision':False},'minecraft:pushable':{'is_pushable':False,'is_pushable_by_piston':False},'minecraft:damage_sensor':{'triggers':[{'cause':'all','deals_damage':'no'}]},'minecraft:fire_immune':{},'minecraft:persistent':{},'minecraft:knockback_resistance':{'value':1}}}})
save('RP/entity/witness.entity.json',{'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':'echo:witness','materials':{'default':'entity_alphatest'},'textures':{k:'textures/entity/echo/'+k for k in names},'geometry':{k:'geometry.echo.'+k for k in names},'animations':{'motion':'animation.echo.motion'},'scripts':{'animate':['motion']},'render_controllers':['controller.render.echo']}}})
q="query.property('echo:form')"
save('RP/render_controllers/echo.render_controllers.json',{'format_version':'1.8.0','render_controllers':{'controller.render.echo':{'arrays':{'geometries':{'Array.forms':['Geometry.'+k for k in names]},'textures':{'Array.skins':['Texture.'+k for k in names]}},'geometry':f'Array.forms[{q}]','textures':[f'Array.skins[{q}]'],'materials':[{'*':'Material.default'}]}}})
wave="math.sin(query.life_time * 510.0) * query.property('echo:walking')"
anim={'root':{'position':[0,"-3.0 * query.property('echo:duck') + 0.18 * math.sin(query.life_time * 130.0)",0]},'head':{'rotation':["query.property('echo:look') - 60.0",0,"2.0 * math.sin(query.life_time * 48.0)"]},'body':{'rotation':["15 * query.property('echo:duck')",0,0]}}
for i,k in enumerate(['arm_r','leg_r','arm_l','leg_l']):
 anim[k]={'rotation':[str([23,-28,-23,28][i])+' * '+wave+(" - 68 * query.property('echo:hit')" if i==0 else ''),0,0]}
save('RP/animations/echo.animation.json',{'format_version':'1.8.0','animations':{'animation.echo.motion':{'loop':True,'bones':anim}}})
Path('RP/textures/entity/echo').mkdir(exist_ok=True,parents=True)
colors={'bark':'c9b99f','coat':'373439','timber':'443430','black':'16151d','boot':'68422b','metal':'91653f','window':'fbb944','moss':'305453','grey':'a9a8ae','snow':'e0dfd6','dark':'565462','collar':'9f252b','pink':'d88c8c','rose':'b16a70','red':'f7342c','eyes':'ffdf92','face':'cdbba5'}
def color(h):return tuple(bytes.fromhex(h))
def patch(x,y,w,h,t):
 c=color(colors.get(t,t))
 for i in range(w):
  l=rng.randint(-8,8)
  for j in range(h):
   v=l+rng.randint(-8,8)-(9 if j==h-1 else 0)
   im.putpixel((x+i,y+j),tuple(max(0,min(255,n+v)) for n in c))
 if t in ('bark','face'):
  for i in range(max(1,w*h//20)):
   a,b=rng.choice([0,w-2]),rng.randrange(h)
   d.line((x+a,y+b,x+min(w-1,a+rng.randrange(1,4)),y+b),fill='#75675e')
 if t=='face':
  d.rectangle((x,y+4,x+w-1,y+6),'#130f14')
  for i in (4,6):d.point((x+i,y+5),'#ffdf83')
 if t=='coat' and h>6:
  for i in range(w*h//33):
   a,b=rng.randrange(w),rng.randrange(h-2)
   d.line((x+a,y+b,x+a,y+b+2),rng.choice(['#292629','#474044','#354244']))
def bone(name,point,rot=(0,0,0),parent='root'):
 b={'name':name,'pivot':list(point),'rotation':list(rot),'cubes':[]}
 if parent:b['parent']=parent
 bones.append(b)
def box(x,y,z,w,h,l,t,front=None,r=None):
 global u,v,row
 faces={}
 for side,a,c in [('north',w,h),('east',l,h),('south',w,h),('west',l,h),('up',w,l),('down',w,l)]:
  if isinstance(t,tuple):
   U,VV=t
   xx,yy={'north':(l,l),'east':(0,l),'south':(2*l+w,l),'west':(w+l,l),'up':(l,0),'down':(l+w,0)}[side]
   xx+=U;yy+=VV
  else:
   if u+a>128:u=0;v+=row;row=0
   xx,yy=u,v;u+=a;row=max(row,c)
   patch(xx,yy,a,c,front if side=='north' and front else t)
  faces[side]={'uv':[xx,yy],'uv_size':[a,c]}
 cube={'origin':[x,y,z],'size':[w,h,l],'uv':faces}
 if r:cube.update(rotation=r,pivot=[x+w/2,y+h,z+l/2])
 bones[-1]['cubes'].append(cube)
def skin(broken):
 for x,y,w,h,t in [(0,0,32,16,'432e2a'),(16,16,24,16,'175254'),(40,16,16,16,'175254'),(32,48,16,16,'175254'),(0,16,16,16,'242631'),(16,48,16,16,'242631')]:patch(x,y,w,h,t)
 patch(8,10,8,6,'bd8261')
 for i in [8,9,13,15]:d.line((i,9,i,10+i%3),'#422827')
 for i in [9,13]:
  d.line((i,12,i+1,12),'#ebe2cc');d.point((i+(i==9),12),'#28373a')
 d.line((11,14,12,14),'#804637')
 for x,y in [(40,16),(32,48)]:
  patch(x,y+8,16,2,'d69535');patch(x,y+14,16,2,'bd8261')
 for x,y in [(0,16),(16,48)]:patch(x,y+12,16,4,'boot');patch(x,y+14,16,1,'metal')
 for x in [26,29]:d.line((x,21,x,24),'#dfc194')
 d.line((25,29,30,29),'#103d40')
 if broken:
  d.rectangle((8,11,15,12),'#180f18')
  for x in [10,13]:d.point((x,12),'#ffce58')
  for x,y in [(14,13),(14,14),(13,14),(13,15),(13,16),(14,17),(14,18)]:d.point((x,y),'#311f24')
  for i in range(7):d.line((29+i%3,20+i,31+i%2,20+i),'#3c3130')
for name in names:
 u=v=row=0;bones=[];s=64 if name in names[2:4] else 128
 im=Image.new('RGBA',(s,s));d=ImageDraw.Draw(im)
 bone('root',(0,0,0),parent=None)
 if name in names[:2]:
  low=name=='crawler'
  bone('body',(0,14 if low else 21,0),(-86 if low else -6,0,0))
  y=13 if low else 20
  box(-5,y,-3,10,17,6,'coat');box(-7,y+13,-3.5,14,4,7,'timber')
  for i in range(5):box(-5+i*2,y-2-i%3,-3.2,2,9+i%3,7,'coat' if i!=2 else 'black')
  box(-3.5,y+7,3,7,7,1,'boot')
  for a in [-2.5,.5]:
   for b in [8,11]:box(a,y+b,4,2,2,1,'window' if not low else 'red')
  box(-2,y+16,-3,4,4,4,'black')
  bone('head',(0,15,-14) if low else (0,39,-3),(0,0,-12 if low else 21))
  box(-5,12 if low else 38,-23 if low else -9,10,10,10,'bark','face')
  if low:box(-4,10,-22,8,2,8,'timber')
  for i,k in [(-1,'l'),(1,'r')]:
   yy=14 if low else 36;z=-11 if low else -2
   bone('arm_'+k,(i*6,yy,z),(51 if low else 6,0,i*(14 if low else 6)))
   box(i*6-2,yy-10,z-2,4,10,4,'coat');box(i*6-1.5,yy-18,z-1.5,3,9,3,'timber')
   box(i*6-2,yy-20,z-1.5,4,3,3,'black')
   for j in range(3):box(i*6-2+1.5*j,yy-23-j%2,z-1,1,4+j%2,2,'timber')
   z=2 if low else 0;yy=13 if low else 21
   bone('leg_'+k,(i*3,yy,z),(-52 if low else 0,0,0))
   box(i*3-1.5,yy-10,z-1.5,3,11,3,'timber');box(i*3-1,yy-18,z-1,2,9,2,'black')
   if i==1:
    box(1,yy-21,z-4,4,5,6,'boot');box(1,yy-18,z-4.1,4,1,6,'metal')
   else:box(-3.5,yy-21,z-.5,1,4,1,'timber')
 elif name in names[2:4]:
  broken=name=='fracture';skin(broken)
  bone('body',(0,12,0));box(-4,12,-2,8,12,4,(16,16))
  bone('head',(0,24,0),(0,0,19 if broken else 0));box(-4,24,-4,8,8,8,(0,0))
  for i,k in [(-1,'l'),(1,'r')]:
   bone('arm_'+k,(i*6,23,0),(0,0,i*4));box(i*6-2,12,-2,4,12,4,(40,16) if i==1 else (32,48))
   bone('leg_'+k,(i*2,12,0));box(i*2-2,0,-2,4,12,4,(0,16) if i==1 else (16,48))
 else:
  dog=name=='hound';c='grey' if dog else 'pink';a='snow' if dog else 'rose'
  bone('body',(0,8,0));box(-4,6,-6,8,7,13,c)
  if dog:box(-4.5,5,-7,9,9,5,'snow');box(-4.6,5,-8,9,9,2,'collar');box(-1,10,6,2,2,8,'grey',r=[29,0,0])
  else:box(-1,9,7,2,2,1,'rose')
  bone('head',(0,12,-7),(0,0,9 if dog else -6));box(-4,8,-14,8,7,7,c)
  for i in (-1,1):
   box(i*3-1,14 if dog else 13,-11,2,4 if dog else 3,2,a)
   box(i*2.5-1,11,-14.1,2,2,1,'black')
   box(i*2.5-.5,11.4,-14.3,1,1,1,'red' if dog or i==-1 else 'eyes')
  box(-2,8,-17,4,3,4,a)
  if dog:box(-1,10,-17.5,2,1,1,'black')
  else:
   for i in [-2,1]:box(i,9,-17.1,1,1,1,'boot')
  for i,k in [(-1,'l'),(1,'r')]:
   for j,b in [(-4,'arm_'),(5,'leg_')]:
    bone(b+k,(i*2.5,7,j));box(i*2.5-1.5,1,j-1.5,3,6,3,c);box(i*2.5-1.5,0,j-2,3,2,4,'dark' if not dog else 'snow')
 save('RP/models/entity/'+name+'.geo.json',{'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':'geometry.echo.'+name,'texture_width':s,'texture_height':s,'visible_bounds_width':5,'visible_bounds_height':5,'visible_bounds_offset':[0,1.5,0]},'bones':bones}]})
 im.save('RP/textures/entity/echo/'+name+'.png')
icon=Image.new('RGB',(16,16),'#132125');d=ImageDraw.Draw(icon)
for i in range(2,14):d.line((2,i,13,i),rng.choice(['#b9a489','#c5b39a','#d3c3a9']))
for x,y in [(2,4),(12,5),(10,12),(3,11)]:d.line((x,y,x+2,y),'#624b3c')
d.rectangle((2,7,13,9),'#120e15')
for x in [6,9]:d.line((x,7,x,8),'#ffc454')
for p in ['BP','RP']:icon.resize((128,128),0).save(p+'/pack_icon.png')
Path('RP/sounds/echo').mkdir(exist_ok=True,parents=True)
sfx={}
for n,L in [('step',.46),('tap',.23),('knock',1.65),('count',2.45),('scare',1.48)]:
 t=np.arange(int(44100*L))/44100
 def sine(ph):return np.sin(2*np.pi*ph)
 def thud(dt,f):
  u=np.clip(t-dt,0,None)
  return (1-np.exp(-u*1300))*np.exp(-u*16)*(sine(f*u+1.5*(1-np.exp(-u*50)))+.32*sine(f*2.7*u)+.2*noise*np.exp(-30*u))
 noise=np.random.default_rng(128).normal(size=len(t))
 y={'step':lambda:thud(0,83)+.42*thud(.093,144),'tap':lambda:thud(0,243),'knock':lambda:sum(thud(dt,134) for dt in [0,.38,1.05]),'count':lambda:sum(thud(i,64)+.5*thud(i+.17,70) for i in [0,1,1.8]),'scare':lambda:thud(0,57)+(.09*noise+.34*sine(570*t-130*t*t+1.8*sine(18*t))+.47*sine(112*t-17*t*t)+.25*sine(442*t+17*t*t))*np.exp(-2.8*t)*(1-np.exp(-100*t))}[n]()
 y[-400:]*=np.linspace(1,0,400)
 subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar','44100','-ac','1','-i','-','-c:a','libvorbis','-q:a','5','RP/sounds/echo/'+n+'.ogg'],input=(.68*y/max(abs(y))).astype('<f4').tobytes(),check=True)
 sfx['echo.'+n]={'category':'hostile','sounds':[{'name':'sounds/echo/'+n,'stream':False}]}
save('RP/sounds/sound_definitions.json',{'format_version':'1.14.0','sound_definitions':sfx})
