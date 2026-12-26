"""Blood and what is left of a meal: flat stains, carcasses, bones, drops in the air. Drawn here, called from art.py."""
import math, random
from pathlib import Path
from PIL import Image

# The order is the number of the property echo:kind, see src/gore.ts. New ones only at the end.
KINDS=['puddle','splash','smear','pig','cow','sheep','bones']
C=lambda h:tuple(bytes.fromhex(h))
RED=[C(x) for x in ('5e0b0d','6f0f10','4c080a','7d1513')]
clip=lambda c,n:tuple(max(0,min(255,int(v+n))) for v in c)

def stain(kind,rng):
    """A stain of 32 x 32: overlapping blots with a darker rim, single drops around."""
    n=32;f=[[0.]*n for _ in range(n)]
    blots={'puddle':[(16,16,8.5)]+[(16+rng.gauss(0,5),16+rng.gauss(0,5),rng.uniform(3,5.5)) for _ in range(6)],
           'splash':[(16+rng.gauss(0,7),16+rng.gauss(0,7),rng.uniform(.9,3.2)) for _ in range(26)],
           'smear':[(16+rng.gauss(0,2.6),y+rng.uniform(-1,1),rng.uniform(1.6,3.6)) for y in range(1,32,2)]}[kind]
    drops=[(rng.uniform(1,31),rng.uniform(1,31),rng.uniform(.6,1.1)) for _ in range(14 if kind!='smear' else 5)]
    for y in range(n):
        for x in range(n):f[y][x]=max(1-math.hypot(x+.5-a,y+.5-b)/r for a,b,r in blots+drops)
    im=Image.new('RGBA',(n,n))
    streak=[rng.random() for _ in range(n)]
    for y in range(n):
        for x in range(n):
            v=f[y][x]+rng.uniform(-.09,.09)
            if v<=0 or kind=='smear' and streak[x]<.28 and rng.random()<.8:continue
            c=RED[2] if v<.16 else rng.choice(RED[:2]) if v<.75 or rng.random()<.9 else RED[3]
            im.putpixel((x,y),(*clip(c,rng.gauss(0,4)),255))
    return im
def skin(hide,patch,rng):
    """Four squares of 32: hide, flesh, bone, dark. The hide is torn and wet in places."""
    im=Image.new('RGBA',(64,64));spots=[(rng.uniform(0,32),rng.uniform(0,32),rng.uniform(3,6)) for _ in range(5)];wet=[(rng.uniform(0,32),rng.uniform(0,32),rng.uniform(1.5,4.5)) for _ in range(7)]
    near=lambda x,y,l:any(math.hypot(x-a,y-b)<r+rng.uniform(-.8,.8) for a,b,r in l)
    for y in range(32):
        for x in range(32):
            c=C(patch) if near(x,y,spots) else C(hide)
            if near(x,y,wet):c=rng.choice(RED)
            im.putpixel((x,y),(*clip(c,rng.gauss(0,6)),255))
            im.putpixel((x+32,y),(*clip(rng.choice([C('7a1a1b'),C('8c2422'),C('641214'),C('a03a33')]),rng.gauss(0,6)),255))
            c=C('d8cfb8') if rng.random()<.86 else C('7b2a22');im.putpixel((x,y+32),(*clip(c,rng.gauss(0,6)),255))
            im.putpixel((x+32,y+32),(*clip(C('1a0a0c'),rng.gauss(0,3)),255))
    return im
AT={'hide':(0,0),'flesh':(32,0),'bone':(0,32),'dark':(32,32)}
def box(o,s,m,rng,rotation=None,pivot=None):
    U,V=AT[m];uv={}
    for k,(w,h) in {'north':(s[0],s[1]),'south':(s[0],s[1]),'east':(s[2],s[1]),'west':(s[2],s[1]),'up':(s[0],s[2]),'down':(s[0],s[2])}.items():
        w,h=max(1,min(32,w)),max(1,min(32,h));uv[k]={'uv':[U+rng.randint(0,int(32-w)),V+rng.randint(0,int(32-h))],'uv_size':[w,h]}
    return {'origin':[round(v,2) for v in o],'size':list(s),'uv':uv,**({'rotation':rotation,'pivot':pivot} if rotation else {})}
def carcass(w,h,l,leg,head,rng,snout=False):
    """On its side, belly to the right, open. w — across the back, h — from the back to the belly, l — length."""
    b=lambda *a,**k:box(*a,rng,**k);y=round(w*.82,1);r=[]
    r.append(b((-h/2,0,-l/2),(h,y,l),'hide'))
    # The belly is open: dark inside, ribs over it, and what has come out.
    r+=[b((-h/2-.25,1.2,-l/2+2),(1,y-2.4,l-5),'dark')]
    for i in range(4):r.append(b((-h/2-1.,1.6,-l/2+2.6+i*1.9),(1.6,y-3+rng.uniform(-1.4,.4),.7),'bone'))
    r+=[b((-h/2-3.4,0,-1),(3.4,1.8,4.4),'flesh'),b((-h/2-5.6,0,1.4),(3,1.2,2.2),'flesh'),b((-h/2-2.4,1.2,2.6),(2,2,2.6),'flesh')]
    # Legs stiff to the side: two on the floor, two in the air.
    for z in (-l/2+.6,l/2-4.2):r+=[b((-h/2-leg,.2,z),(leg,3.6,3.6),'hide'),b((-h/2-leg*.94,y-3.8,z+.6),(leg,3.6,3.6),'hide',rotation=[0,0,rng.uniform(-22,-10)],pivot=[-h/2,y-2,z])]
    a=head;hx=-h/2+.4;r.append(b((hx,0,-l/2-a[2]+1),(a[1],a[0]*.9,a[2]),'hide',rotation=[0,-16,0],pivot=[0,0,-l/2]))
    r.append(b((hx+1.4,a[0]*.9-.35,-l/2-a[2]+3),(1.4,.5,1.4),'dark',rotation=[0,-16,0],pivot=[0,0,-l/2]))
    # The throat.
    r.append(b((hx-.4,.6,-l/2-1.1),(3,a[0]*.6,2.4),'flesh'))
    if snout:r.append(b((hx+1,2,-l/2-a[2]),(3,4,1.2),'flesh',rotation=[0,-16,0],pivot=[0,0,-l/2]))
    return r
def bones(rng):
    """The back, the cage of the ribs, the skull a little aside and two legs lying as they fell."""
    b=lambda *a,**k:box(*a,rng,**k);r=[b((-.8,.2,-7),(1.6,1.6,14),'bone')]
    for i in range(5):
        z=-5.2+i*2.1;h=4.6-abs(i-1.6)*.6
        for s in (-1,1):r+=[b((min(s*.8,s*3.6),.6,z),(2.8,.8,.8),'bone'),b((s*3.6-.4,.6,z),(.8,h,.8),'bone',rotation=[0,0,s*12],pivot=[s*3.6,.6,z])]
    q=dict(rotation=[0,28,0],pivot=[2,0,-10]);r+=[b((-.5,0,-13),(5,4.6,5.4),'bone',**q),b((.3,0,-15.4),(3.4,2.4,2.6),'bone',**q)]+[b((x,2.2,-13.12),(1.2,1.2,.3),'dark',**q) for x in (.2,3.)]
    for x,z,a in ((-8,-1,24),(5.4,4,-38),(-5.4,6,70)):r+=[b((x,0,z),(1.2,1.2,6),'bone',rotation=[0,a,0],pivot=[x,0,z]),b((x-.4,0,z-.8),(2,1.6,1.4),'bone',rotation=[0,a,0],pivot=[x,0,z])]
    return r+[b((-2.4,0,2),(2.4,.9,3),'flesh'),b((.8,0,-3),(1.8,.7,2.2),'flesh')]
def write(save):
    rng=random.Random(1013);flat=KINDS[:3]
    for k in KINDS:
        if k in flat:
            s={'puddle':30,'splash':30,'smear':22}[k];l=26 if k=='smear' else s;im=stain(k,rng);cubes=[{'origin':[-s/2,0,-l/2],'size':[s,0,l],'uv':{'up':{'uv':[0,0],'uv_size':[32,32]}}}]
        elif k=='bones':im=skin('d8cfb8','b9ae94',rng);cubes=bones(rng)
        else:
            im=skin(*{'pig':('d99a92','c78880'),'cow':('46301f','cfc7bb'),'sheep':('d9d5ca','bdb6a8')}[k],rng)
            cubes=carcass(*{'pig':(10,8,16,5,(8,8,8)),'cow':(12,10,18,9,(8,8,6)),'sheep':(12,10,16,8,(6,6,8))}[k],rng,snout=k=='pig')
        size=im.width;save(f'RP/models/entity/gore_{k}.geo.json',{'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':'geometry.echo.gore_'+k,'texture_width':size,'texture_height':size,'visible_bounds_width':4,'visible_bounds_height':2,'visible_bounds_offset':[0,.5,0]},'bones':[{'name':'root','pivot':[0,0,0],'cubes':cubes}]}]})
        im.save(f'RP/textures/entity/echo/gore_{k}.png')
    q="query.property('echo:kind')"
    save('RP/render_controllers/gore.render_controllers.json',{'format_version':'1.8.0','render_controllers':{'controller.render.echo_gore':{'arrays':{'geometries':{'Array.forms':['Geometry.'+k for k in KINDS]},'textures':{'Array.skins':['Texture.'+k for k in KINDS]}},'geometry':f'Array.forms[{q}]','textures':[f'Array.skins[{q}]'],'materials':[{'*':'Material.default'}]}}})
    save('RP/entity/gore.entity.json',{'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':'echo:gore','materials':{'default':'entity_alphatest'},'textures':{k:'textures/entity/echo/gore_'+k for k in KINDS},'geometry':{k:'geometry.echo.gore_'+k for k in KINDS},'render_controllers':['controller.render.echo_gore']}}})
    # A stain is not a mob: nothing hurts it, pushes it or stands on it, and it goes away by itself even if the scripts are off.
    save('BP/entities/gore.json',{'format_version':'1.21.100','minecraft:entity':{'description':{'identifier':'echo:gore','is_spawnable':False,'is_summonable':True,'properties':{'echo:kind':{'type':'int','range':[0,len(KINDS)-1],'default':0,'client_sync':True}}},
        'component_groups':{'echo:over':{'minecraft:instant_despawn':{}}},
        'components':{'minecraft:type_family':{'family':['echo_gore','inanimate']},'minecraft:collision_box':{'height':.1,'width':.1},'minecraft:physics':{'has_gravity':False,'has_collision':False},'minecraft:pushable':{'is_pushable':False,'is_pushable_by_piston':False},
            'minecraft:damage_sensor':{'triggers':[{'cause':'all','deals_damage':'no'}]},'minecraft:health':{'value':1,'max':1},'minecraft:fire_immune':{},'minecraft:timer':{'looping':False,'time':1200,'time_down_event':{'event':'echo:gone'}}},
        'events':{'echo:gone':{'add':{'component_groups':['echo:over']}}}}})
    # Drops: four shapes in one picture.
    im=Image.new('RGBA',(16,16))
    for i in range(4):
        X,Y=i%2*8,i//2*8;r=(3.4,2.6,2.9,1.8)[i]
        for y in range(8):
            for x in range(8):
                if math.hypot(x-3.5,(y-3.5)*(1,.7,1.3,1)[i])<r+rng.uniform(-.5,.4):im.putpixel((X+x,Y+y),(*clip(rng.choice(RED),rng.gauss(4,5)),255))
    p=Path('RP/textures/particle/echo_blood.png');p.parent.mkdir(parents=True,exist_ok=True);im.save(p)
    def drops(name,count,radius,speed,life,size,way='outwards'):
        big=f'{size[0]} + {round(size[1]-size[0],3)} * variable.particle_random_1'
        save(f'RP/particles/echo_{name}.json',{'format_version':'1.10.0','particle_effect':{'description':{'identifier':'echo:'+name,'basic_render_parameters':{'material':'particles_alpha','texture':'textures/particle/echo_blood'}},'components':{
            'minecraft:emitter_rate_instant':{'num_particles':count},'minecraft:emitter_lifetime_once':{'active_time':1},'minecraft:emitter_shape_sphere':{'radius':radius,'direction':way},
            'minecraft:particle_initial_speed':f'math.random({speed[0]}, {speed[1]})','minecraft:particle_lifetime_expression':{'max_lifetime':f'math.random({life[0]}, {life[1]})'},
            'minecraft:particle_motion_dynamic':{'linear_acceleration':[0,-11,0],'linear_drag_coefficient':.7},'minecraft:particle_motion_collision':{'collision_drag':24,'coefficient_of_restitution':0,'collision_radius':.03},
            'minecraft:particle_appearance_billboard':{'size':[big,big],'facing_camera_mode':'rotate_xyz','uv':{'texture_width':16,'texture_height':16,'uv':['8.0 * math.floor(variable.particle_random_2 * 1.99)','8.0 * math.floor(variable.particle_random_3 * 1.99)'],'uv_size':[8,8]}},
            'minecraft:particle_appearance_lighting':{}}}})
    drops('blood',34,.12,(1.2,4.2),(.7,1.6),(.03,.1));drops('drip',5,.08,(.1,.7),(.8,1.3),(.03,.07))
