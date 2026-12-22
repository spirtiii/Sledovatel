from pathlib import Path
import io,base64,json,zipfile
out=Path('download');out.mkdir(parents=True,exist_ok=True)
def zipped(files):
 buf=io.BytesIO()
 with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
  for k,b in files.items():z.writestr(k,b)
 return buf.getvalue()
packs={};data={};src={}
for k in ['BP','RP']:
 files={str(p.relative_to(k)):p.read_bytes() for p in Path(k).rglob('*') if p.is_file()}
 for p,b in files.items():
  if p.endswith('.json'):json.loads(b)
  src[k+'/'+p]=b
 packs['Echo_'+k+'.mcpack']=zipped(files)
 data[k]={path:base64.b64encode(b).decode() for path,b in files.items()}
(out/'Echo-0.3.mcaddon').write_bytes(zipped(packs))
(out/'Skin.html').write_text(Path('skin-template.html').read_text().replace('__FILES__',json.dumps(data)))
for p in [*Path('src').glob('*.ts'),*map(Path,['art.py','gallery.py','package.py','package.json','package-lock.json','tsconfig.json','skin-template.html','check.js','check.sh','Guide.md','testskin.py','README.md','CLAUDE.md','.gitignore'])]:
 if p.is_file():src[str(p)]=p.read_bytes()
(out/'Echo-Source.zip').write_bytes(zipped(src))
