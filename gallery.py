import numpy as np,math,json
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from pathlib import Path
out=Path('download');out.mkdir(parents=True,exist_ok=True)
def rot(rx,ry,rz):
 a,b,c=np.radians([rx,ry,rz]);ca,cb,cc=np.cos([a,b,c]);sa,sb,sc=np.sin([a,b,c])
 return np.array([[cc,-sc,0],[sc,cc,0],[0,0,1]])@np.array([[cb,0,sb],[0,1,0],[-sb,0,cb]])@np.array([[1,0,0],[0,ca,-sa],[0,sa,ca]])
def model(name,angle=-26,tilt=-8):
 geo=json.loads(Path('RP/models/entity/'+name+'.geo.json').read_text())['minecraft:geometry'][0]
 tex=np.array(Image.open('RP/textures/entity/echo/'+name+'.png').convert('RGB'))
 camera=rot(tilt,0,0)@rot(0,angle,0)
 faces=[]
 for b in geo['bones']:
  for cube in b['cubes']:
   for side,face in cube['uv'].items():
    pt,a,h={'north':([0,1,0],[1,0,0],[0,-1,0]),'south':([1,1,1],[-1,0,0],[0,-1,0]),'east':([0,1,1],[0,0,-1],[0,-1,0]),'west':([1,1,0],[0,0,1],[0,-1,0]),'up':([0,1,1],[1,0,0],[0,0,-1]),'down':([0,0,0],[1,0,0],[0,0,1])}[side]
    pts=(np.array([pt,np.add(pt,a),np.add(pt,h)])*cube['size']+cube['origin']).astype(float)
    for o in (cube,b):
     if 'rotation' in o:pts=(pts-o['pivot'])@rot(*o['rotation']).T+o['pivot']
    pts=pts@camera.T
    normal=np.cross(pts[1]-pts[0],pts[2]-pts[0]);normal/=np.linalg.norm(normal)
    if normal[2]>=-1e-4:continue
    light=.73+.38*max(0,normal@[-.63,.65,-.53])
    u,v=face['uv'];w,l=face['uv_size']
    faces.append((pts,tex[v:v+l,u:u+w],light))
 allpts=np.vstack([np.vstack((f[0],f[0][1]+f[0][2]-f[0][0])) for f in faces]);lo=allpts.min(0);hi=allpts.max(0)
 scale=26;W,H,_=np.ceil((hi-lo)*scale+2).astype(int);buf=np.ones((H,W))*1e5;im=np.zeros((H,W,4),dtype=np.uint8)
 for pts,patch,light in faces:
  a,b,c=(pts-lo)*scale
  mi=np.maximum(0,np.floor(np.min([a,b,c,b+c-a],0)).astype(int))
  ma=np.ceil(np.max([a,b,c,b+c-a],0)).astype(int)
  y,x=np.mgrid[mi[1]:ma[1],mi[0]:ma[0]]
  mat=np.linalg.inv(np.array([b-a,c-a])[:,:2].T)
  s,t=mat@np.stack((x.ravel()+.5-a[0],y.ravel()+.5-a[1]))
  z=a[2]+s*(b[2]-a[2])+t*(c[2]-a[2])
  valid=(s>=0)&(s<1)&(t>=0)&(t<1)&(z<buf[y,x].ravel())
  r=y.ravel()[valid];j=x.ravel()[valid];buf[r,j]=z[valid];h,w=patch.shape[:2]
  color=patch[(t[valid]*h).astype(int),(s[valid]*w).astype(int)]*light
  im[r,j,:3]=np.clip(color,0,255);im[r,j,3]=255
 return Image.fromarray(im[::-1])
W,H=1920,1730
y,x=np.mgrid[0:H,0:W];r=.6*np.exp(-((y-540)/470)**2)+.36*(y/H)
bg=Image.fromarray(np.uint8(np.stack([12+r*42,20+r*65,29+r*76],-1)))
D=ImageDraw.Draw(bg)
def label(p,s,n,col='#e9e5d6',bold=False,anchor='la'):
 f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if bold else '')+'.ttf',n)
 D.text(p,s,font=f,anchor=anchor,fill=col)
gold='#f4bf71'
label((76,45),'СЛЕДОВАТЕЛЬ',53,bold=True);label((1840,65),'ЧУЖОЙ ДОМ    /    BEDROCK    0.3',24,gold,True,'ra')
D.line((76,133,1844,133),'#688290',2)
for i,(k,title,sub,angle,mx,my) in enumerate([
 ('watcher','Наблюдатель','Берёзовая маска',-29,420,435),('watcher','Вид со спины','Окно между лопатками',150,400,435),('crawler','Ползущий','Ладони касаются земли',-48,540,392),
 ('fracture','Искажённый','Задержка около секунды',-24,320,350),('double','Двойник','Задержка 0,2 секунды',-24,310,350),('hound','Подменыш','Алые глаза, знакомый ошейник',-34,392,265),('pig','Свидетель','Два разных глаза',-35,368,250)]):
 cx=[321,856,1502,256,697,1167,1634][i];base=609 if i<3 else 1157
 pic=model(k,angle);pic.thumbnail((mx,my),Image.Resampling.LANCZOS)
 shadow=Image.new('RGBA',(W,130))
 ImageDraw.Draw(shadow).ellipse((cx-pic.width*.55,45,cx+pic.width*.55,87),(3,7,12,175))
 shadow=shadow.filter(ImageFilter.GaussianBlur(14));bg.paste(shadow,(0,base-73),shadow)
 bg.paste(pic,(cx-pic.width//2,base-pic.height),pic)
 label((cx,base+26),title,30,bold=True,anchor='ma');label((cx,base+71),sub,22,gold,anchor='ma')
D.line((76,747,1844,747),'#688290',1)
D.line((76,1300,1844,1300),'#688290',1)
for i,(k,title,angle) in enumerate([('chicken','Курица',-35),('cow','Корова',-36),('sheep','Овца',-35),('cat','Кот',-35),('rabbit','Кролик',-36),('hollow','Пустая маска',-18)]):
 cx=185+i*310
 pic=model(k,angle);pic.thumbnail((260,275 if i==5 else 211),Image.Resampling.LANCZOS)
 shadow=Image.new('RGBA',(W,130))
 ImageDraw.Draw(shadow).ellipse((cx-pic.width*.55,45,cx+pic.width*.55,87),(3,7,12,175))
 shadow=shadow.filter(ImageFilter.GaussianBlur(14));bg.paste(shadow,(0,1526),shadow)
 bg.paste(pic,(cx-pic.width//2,1590-pic.height),pic)
 label((cx,1627),title,25,gold,True,'ma')
bg.save(out/'Forms.png');bg.thumbnail((1060,800));bg.save('preview.png')
