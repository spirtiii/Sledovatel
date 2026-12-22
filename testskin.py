from playwright.sync_api import sync_playwright
from pathlib import Path
import io,json,zipfile,os
suffix=os.environ.get('EDITION','')
from PIL import Image,ImageChops
out=Path('download').resolve()
with sync_playwright() as ps:
 b=ps.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page();p.on('pageerror',lambda e: print(e));p.set_content((out/('Skin'+suffix+'.html')).read_text())
 p.set_input_files('#file','RP/textures/entity/echo/double.png')
 with p.expect_download(timeout=4000) as ev:p.click('#go',timeout=3000)
 ev.value.save_as('personal.mcaddon');b.close()
for f in [out/('Echo-0.4'+suffix+'.mcaddon'),Path('personal.mcaddon')]:
 with zipfile.ZipFile(f) as z:
  assert not z.testzip()
  for k in ('BP','RP'):
   with zipfile.ZipFile(io.BytesIO(z.read('Echo_'+k+'.mcpack'))) as sub:
    assert not sub.testzip()
    assert not any(n.startswith("sounds/") or n.endswith(".ogg") for n in sub.namelist())
    version=json.loads(sub.read('manifest.json'))['header']['version']
    assert version==[0,4,(2 if suffix else 0)+(f.name=="personal.mcaddon")]
    if k=='BP':
     api=json.loads(sub.read("manifest.json"))["dependencies"][1]["version"]
     assert api==("2.13.0-beta" if suffix else "2.2.0")
    print(f.name,k,json.loads(sub.read('manifest.json'))['header']['version'],len(sub.namelist()))
    if k=='RP':
     def pic(n):return Image.open(io.BytesIO(sub.read('textures/entity/echo/'+n+'.png'))).convert('RGB')
     assert ImageChops.difference(pic('double'),pic('fracture')).getbbox()
     assert pic('double').getpixel((10,12))==Image.open('RP/textures/entity/echo/double.png').convert('RGB').getpixel((10,12))
     assert pic('fracture').getpixel((10,12))[0]>=240
