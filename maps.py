"""Worlds which open with one tap: the packs are inside and already switched on, Beta APIs too, so ordinary chat works.

    python3 maps.py show      download/Echo-Map.mcworld — the show map, built by a real server
    python3 maps.py play      download/Echo-World.mcworld — a fresh survival world
"""
import io, json, re, shutil, struct, sys, tempfile, time, zipfile
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root/'tests'))
import engine
from package import files_for, RELEASE

# Little-endian NBT, as much of it as level.dat needs.
def read(f):
    n=lambda k:f.read(k)
    num=lambda s:struct.unpack('<'+s,n(struct.calcsize('<'+s)))[0]
    text=lambda:n(num('H'))
    def value(t):
        if t in (1,2,3,4,5,6):return num({1:'b',2:'h',3:'i',4:'q',5:'f',6:'d'}[t])
        if t==7:return n(num('i'))
        if t==8:return text()
        if t==9:
            k=num('b');return [k]+[value(k) for _ in range(num('i'))]
        if t==10:
            d={}
            while (k:=num('b')):
                name=text().decode();d[name]=(k,value(k))
            return d
        if t==11:return [num('i') for _ in range(num('i'))]
        raise ValueError(t)
    assert num('b')==10;text()
    return value(10)
def write(d):
    o=io.BytesIO()
    def text(s):s=s if isinstance(s,bytes) else s.encode();o.write(struct.pack('<H',len(s))+s)
    def value(t,v):
        if t in (1,2,3,4,5,6):o.write(struct.pack('<'+{1:'b',2:'h',3:'i',4:'q',5:'f',6:'d'}[t],v))
        elif t==7:o.write(struct.pack('<i',len(v))+v)
        elif t==8:text(v)
        elif t==9:
            o.write(struct.pack('<bi',v[0],len(v)-1))
            for x in v[1:]:value(v[0],x)
        elif t==10:
            for name,(k,x) in v.items():o.write(struct.pack('<b',k));text(name);value(k,x)
            o.write(b'\0')
        elif t==11:o.write(struct.pack('<i',len(v))+struct.pack(f'<{len(v)}i',*v))
    o.write(b'\x0a\0\0');value(10,d)
    return o.getvalue()
def level(raw,**want):
    head,size=struct.unpack('<ii',raw[:8]);d=read(io.BytesIO(raw[8:8+size]))
    kind={int:3,str:8}
    for k,v in want.items():
        d[k]=(d[k][0] if k in d else kind[type(v)],v)
    d['experiments']=(10,{k:(1,1) for k in ('gametest','experiments_ever_used','saved_with_toggled_experiments')})
    body=write(d)
    return struct.pack('<ii',head,len(body))+body
def layers():
    return json.dumps({'biome_id':1,'block_layers':[{'block_name':'minecraft:'+b,'count':n} for b,n in (('bedrock',1),('stone',124),('dirt',3),('grass_block',1))],'encoding_version':6,'structure_options':None,'world_version':'version.post_1_18'})
def pack(world,target,title,beta,**want):
    """The folder of a world plus both packs, zipped."""
    files={}
    if (world/'db').exists():files.update({'db/'+f.name:f.read_bytes() for f in (world/'db').iterdir() if f.is_file() and f.name!='LOCK'})
    files['level.dat']=level((world/'level.dat').read_bytes(),LevelName=title,**want)
    files['levelname.txt']=title.encode()
    for group,kind in (('BP','behavior_packs'),('RP','resource_packs')):
        data=files_for(str(root/group),beta);head=json.loads(data['manifest.json'])['header']
        files.update({f'{kind}/Echo_{group}/{k}':v for k,v in data.items()})
        files[f'world_{kind}.json']=json.dumps([{'pack_id':head['uuid'],'version':head['version']}]).encode()
    icon=root/'maps'/'icon.jpeg'
    if icon.exists():files['world_icon.jpeg']=icon.read_bytes()
    from package import zipped
    target.write_bytes(zipped(files));print(target,round(target.stat().st_size/1e6,2),'MB')
def build(server,port,beta=True):
    """Runs maps/build.js in a flat world and returns the folder of the finished world."""
    work=Path(tempfile.mkdtemp(prefix='echo-test-',dir=server.parent));folder=work/'map'
    engine.copy(server,folder);engine.configure(folder,port,'map')
    world=folder/'worlds'/'map';world.mkdir(parents=True)
    raw=engine.level(server,work)
    (world/'level.dat').write_bytes(level(raw,Generator=2,FlatWorldLayers=layers(),RandomSeed=7))
    files=files_for(str(root/'BP'),beta);head=json.loads(files['manifest.json'])
    for m in head['modules']:
        if m['type']=='script':m['entry']='scripts/maps/build.js'
    files['manifest.json']=json.dumps(head).encode();files['scripts/maps/build.js']=(root/'maps'/'build.js').read_bytes()
    for k,v in files.items():
        p=folder/'behavior_packs'/'Echo_BP'/k;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(v)
    for k,v in files_for(str(root/'RP'),beta).items():
        p=folder/'resource_packs'/'Echo_RP'/k;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(v)
    for kind,g in (('behavior_packs','BP'),('resource_packs','RP')):
        h=json.loads(files_for(str(root/g),beta)['manifest.json'])['header'];(world/f'world_{kind}.json').write_text(json.dumps([{'pack_id':h['uuid'],'version':h['version']}]))
    path=work/'log'
    with open(path,'wb') as log:
        p=engine.launch(folder,log);t=time.time()
        while time.time()-t<100 and p.poll() is None and not re.search(r'MAP: (DONE|FAILED)',path.read_text(errors='replace')):time.sleep(.5)
        engine.stop(p)
    text=path.read_text(errors='replace')
    print('\n'.join(l[l.index('MAP:'):][:300] if 'MAP:' in l else l[:400] for l in text.splitlines() if re.search(r'MAP:|ERROR|\[error\]|Echo',l) and 'Port' not in l))
    if 'MAP: DONE' not in text:raise SystemExit('the map is not finished')
    return work,world
if __name__=='__main__':
    server=(root/'engine').resolve();what=sys.argv[1:] or ['show','play'];out=root/'download'
    if 'show' in what:
        work,world=build(server,51800)
        try:pack(world,out/'Echo-Map.mcworld',f'Следователь {RELEASE} • Карта показа',True,GameType=0,Difficulty=1)
        finally:shutil.rmtree(work,ignore_errors=True)
    if 'play' in what:
        work=Path(tempfile.mkdtemp(prefix='echo-test-',dir=server.parent))
        try:
            w=work/'w';w.mkdir();(w/'level.dat').write_bytes(engine.level(server,work))
            pack(w,out/'Echo-World.mcworld',f'Следователь {RELEASE} • Выживание',True,GameType=0,Difficulty=2,RandomSeed=20260613)
        finally:shutil.rmtree(work,ignore_errors=True)
