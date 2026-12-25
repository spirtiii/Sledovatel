"""Items which the player holds: the diary and the pages. Drawn here, like everything else in the pack."""
import json
from pathlib import Path
from PIL import Image

ART={'diary':("""
................
...ddddddddd....
..dccccccccckd..
..dcCCCCCCCckpd.
..dcCbbbbbCckpd.
..dcbeybyebckpd.
..dcbeybyebckpd.
..dcCbbbbbCckpd.
..dcCCbbbCCckpd.
..dcCCCCCCCckpd.
..dcCgCCCgCckpd.
..dcCCgggCCckpd.
..dcccccccccpPd.
..dppppppppppPd.
...ddddddddddd..
................""",{'d':'1c1210','c':'4a2c20','C':'63402c','k':'2c1a14','p':'cbbd9c','P':'a4967a','b':'120d0e','e':'120d0e','y':'ffc454','g':'8d6b43'}),
'page':("""
................
....wwwwwwww....
...wwwwwwwwWw...
...wllllllwWWw..
...wwwwwwwwwww..
...wllllllllww..
...wwwwwwwwwww..
...wlllllwwwww..
...wwwwwwwwwww..
...wllllllllww..
...wwwwwwwwwww..
...wllllrrrwww..
...wwwwrrrrrww..
...wWwwwrrrwww..
....WwwwwwwwW...
................""",{'w':'ded2b4','W':'b3a585','l':'5d5145','r':'6d2a26'})}
def save(file,data):
    p=Path(file);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(data,ensure_ascii=False,indent=2))
# On a touch screen interact_button shows a real button with this word.
for name,(title,button) in {'diary':('Дневник Следователя','Открыть'),'page':('Чужая страница','Прочитать')}.items():
    save(f'BP/items/{name}.json',{'format_version':'1.21.100','minecraft:item':{'description':{'identifier':'echo:'+name,'menu_category':{'category':'items'}},'components':{
        'minecraft:icon':'echo_'+name,'minecraft:display_name':{'value':title},'minecraft:max_stack_size':1,'minecraft:interact_button':button}}})
    rows,colors=ART[name];rows=rows.split()
    im=Image.new('RGBA',(16,16))
    for y,row in enumerate(rows):
        for x,c in enumerate(row[:16]):
            if c in colors:im.putpixel((x,y),tuple(bytes.fromhex(colors[c]))+(255,))
    p=Path(f'RP/textures/items/echo/{name}.png');p.parent.mkdir(parents=True,exist_ok=True);im.save(p)
# The name of the killer on the screen of death.
for lang in ('en_US','ru_RU'):
    p=Path(f'RP/texts/{lang}.lang');p.parent.mkdir(parents=True,exist_ok=True);p.write_text('entity.echo:witness.name=Следователь\n')
save('RP/texts/languages.json',['en_US','ru_RU'])
save('RP/textures/item_texture.json',{'resource_pack_name':'echo','texture_name':'atlas.items','texture_data':{'echo_'+k:{'textures':'textures/items/echo/'+k} for k in ART}})
