"""Client animations of the Witness: gaits, poses and the controllers which blend between them.
The names come from src/poses.ts. Angles follow Bedrock: +X tips the top forward, so an arm goes up with a minus.
Movements of the whole body from 0.6 are in acts.py: there hands and feet hold on to the world, so every one is baked for each body of rig.py."""
import json, math, re
from pathlib import Path
src=Path('src/poses.ts').read_text()
names_of=lambda k:re.findall(r'"(\w+)"',re.search(r'const '+k+r' = \[(.*?)\]',src,re.S)[1])
poses,gaits,victims=names_of('poses'),names_of('gaits'),names_of('victims')
once={k:float(v) for k,v in re.findall(r'^\s*(\w+): ([\d.]+),',src[src.index('const once'):],re.M)}
clips={}
L='query.life_time';T='query.anim_time';go='variable.go';ph='variable.phase';hip='variable.hip'
sin=lambda a:f'math.sin({a})'
cos=lambda a:f'math.cos({a})'
def K(*keys):
    """Smooth keyframes: time, value."""
    return {f'{t:.2f}':{'post':v if isinstance(v,list) else [v,0,0],'lerp_mode':'catmullrom'} for t,v in keys}
def H(*keys):
    """Hard keyframes with straight lines between them. For snaps and shakes."""
    return {f'{t:.2f}':v if isinstance(v,list) else [v,0,0] for t,v in keys}
def clip(name,length=None,loop=True,**bones):
    c={'loop':loop if loop is True else 'hold_on_last_frame'}
    if length:c['animation_length']=length
    c['bones']={}
    for b,ch in bones.items():
        c['bones'][b]=ch if isinstance(ch,dict) and set(ch)<={'rotation','position','scale'} else {'rotation':ch}
    clips[name]=c
# Not one-shot for the scripts, but there is nothing to go back to: the arm stays where it has come.
holds={'reach','stiff'}
def pose(name,length=None,**bones):
    if name in once or name in holds:clip(name,once.get(name,length),False,**bones)
    else:clip(name,length,True,**bones)
at=lambda rotation=None,position=None,scale=None:{k:v for k,v in (('rotation',rotation),('position',position),('scale',scale)) if v is not None}

# ── always on ────────────────────────────────────────────────────────────
twitch=f"math.pow(math.max(0.0, {sin(L+' * 47.0 + variable.seed * 3.6')} * {sin(L+' * 31.0 + variable.seed')}), 9.0) * variable.beast"
clip('head',neck=['variable.look * 0.3','variable.turn * 0.35',0],head=['variable.look * 0.7','variable.turn * 0.65',0])
clip('extra',
    root=at(position=[0,'-1.4 * variable.duck',0]),
    waist=['26.0 * variable.duck',0,0],
    neck=['-18.0 * variable.duck',0,f"{twitch} * 34.0"],
    head=[f"{twitch} * 14.0",f"{twitch} * -26.0",f"1.6 * {sin(L+' * 43.0')}"],
    arm_r=['-78.0 * variable.hit','18.0 * variable.hit',0],fore_r=['-22.0 * variable.hit',0,0],
    fore_l=[f"{twitch} * -30.0",0,0],
    leg_r=['-40.0 * variable.duck',0,0],leg_l=['-40.0 * variable.duck',0,0],
    shin_r=['76.0 * variable.duck',0,0],shin_l=['76.0 * variable.duck',0,0])

# ── gaits ────────────────────────────────────────────────────────────────
br=sin(L+' * 72.0');slow=sin(L+' * 38.0');lag=sin(L+' * 38.0 - 50.0')
# Standing is work: the weight goes from one leg to the other, the arms and the head find out later. The feet do not move.
weight=sin(L+' * 23.0');after=lambda n:sin(L+f' * 23.0 - {n}.0')
legs=lambda d:{f'leg_{k}':[0,0,f'{d*57.3:.1f} * {weight} / {hip}'] for k in 'rl'}
# Once in nine seconds something very small happens.
tic=f"math.pow(math.max(0.0, {sin(L+' * 41.0 + variable.seed * 50.0')}), 24.0)"
clip('idle_human',root=at(position=[f'0.9 * {weight}',0,0]),waist=[f'0.9 * {br}',f"1.6 * {sin(L+' * 21.0')}",f'-1.5 * {after(18)}'],neck=[f'-0.8 * {br}',0,f'1.1 * {after(50)}'],head=[f"0.9 * {sin(L+' * 33.0')}",f"2.0 * {sin(L+' * 17.0')}",f'0.8 * {after(75)} + 7.0 * {tic}'],
    arm_r=[f'1.6 * {br}',0,f'3.4 + 1.3 * {br} + 1.4 * {after(40)}'],arm_l=[f'-1.4 * {br}',0,f'-3.4 - 1.3 * {br} + 1.4 * {after(46)}'],fore_r=[f'-7.0 - 6.0 * {tic}',0,0],fore_l=[-7,0,0],**legs(.9))
clip('idle_beast',root=at(position=[f'1.3 * {weight}',0,0]),waist=[f'4.0 + 2.6 * {slow}',f"3.0 * {sin(L+' * 17.0')}",f'1.4 * {lag} - 2.4 * {after(20)}'],neck=[f'3.0 * {lag}',0,f"4.0 * {sin(L+' * 13.0')} + 1.8 * {after(60)}"],head=[0,f"3.0 * {sin(L+' * 19.0')} - 11.0 * {tic}",f'14.0 * {tic}'],
    arm_r=[f'-5.0 + 3.2 * {lag}',0,f'5.0 + 2.0 * {slow} + 2.2 * {after(48)}'],arm_l=[f'-2.0 - 2.8 * {lag}',0,f'-6.0 - 2.0 * {slow} + 2.2 * {after(56)}'],fore_r=[f'-14.0 - 4.0 * {slow}',0,0],fore_l=[f'-20.0 + 4.0 * {lag}',0,0],
    hand_r=[f"8.0 * {sin(L+' * 83.0')} - 16.0 * {tic}",0,0],hand_l=[f"8.0 * {sin(L+' * 67.0')}",0,0],jaw=[f'3.0 + 3.0 * {slow}',0,0],**legs(1.3))
def stride(name,A,knee,arm,elbow,lean,bob,sway=3.,extra=None,uneven=1.):
    s,c=sin(ph),cos(ph);b=dict(
        root=at(position=[0,f'{bob} * ({cos(ph+" * 2.0")} - 1.0) * {go}',0]),
        waist=[f'{lean} * {go}',f'{sway*1.6} * {s} * {go}',f'{sway} * {c} * {go}'],
        neck=[f'{-lean*.6} * {go}',f'{-sway*1.6} * {s} * {go}',f'{-sway} * {c} * {go}'],
        leg_r=[f'({A} * {s} - {A*.12:.2f}) * {go}',0,0],leg_l=[f'({-A*uneven:.2f} * {s} - {A*.12:.2f}) * {go}',0,0],
        shin_r=[f'({knee} * math.max(0.0, -{c}) + {A*.18:.2f}) * {go}',0,0],shin_l=[f'({knee*uneven:.2f} * math.max(0.0, {c}) + {A*.18:.2f}) * {go}',0,0],
        arm_r=[f'{-arm} * {s} * {go}',0,f'4.0 * {go}'],arm_l=[f'{arm} * {s} * {go}',0,f'-4.0 * {go}'],
        fore_r=[f'(-{elbow} - {elbow*.5:.1f} * math.max(0.0, {s})) * {go}',0,0],fore_l=[f'(-{elbow} - {elbow*.5:.1f} * math.max(0.0, -{s})) * {go}',0,0])
    b.update(extra or {});clip(name,**b)
ph_=ph;ph=f'({ph} * variable.step)'
stride('walk_human',29,42,25,12,2.5,.45)
stride('walk_beast',24,46,9,16,9,1.1,6.,{'arm_r':[f'(-6.0 - 13.0 * {sin(ph+" - 40.0")}) * {go}',0,f'(7.0 + 3.0 * {cos(ph)}) * {go}'],'arm_l':[f'(-3.0 + 11.0 * {sin(ph+" - 60.0")}) * {go}',0,f'(-8.0 + 3.0 * {cos(ph)}) * {go}'],'head':[0,0,f'9.0 * {sin(ph+" * 0.5")} * {go}']},.72)
ph=ph_
s,c=sin(ph),cos(ph)
clip('sneak',root=at(position=[0,f'-0.13 * {hip}',0]),waist=[f'24.0 + 1.5 * {br}',f'5.0 * {s} * {go}',0],neck=[-20,0,0],
    leg_r=[f'-26.0 + 20.0 * {s} * {go}',0,0],leg_l=[f'-26.0 - 20.0 * {s} * {go}',0,0],shin_r=[f'46.0 + 22.0 * math.max(0.0, -{c}) * {go}',0,0],shin_l=[f'46.0 + 22.0 * math.max(0.0, {c}) * {go}',0,0],
    arm_r=[f'-34.0 - 10.0 * {s} * {go}',0,8],arm_l=[f'-28.0 + 10.0 * {s} * {go}',0,-8],fore_r=[-48,0,0],fore_l=[-56,0,0],hand_r=[24,0,0],hand_l=[24,0,0])
# On all fours. The hips sink almost to the ground, elbows and knees stick out like a spider's.
clip('crawl',root=at(position=[f'0.5 * {s} * {go}',f'-0.52 * {hip} + 0.4 * {cos(ph+" * 2.0")} * {go}',0]),
    waist=[f'76.0 + 2.0 * {slow}',f'7.0 * {s} * {go}',f'5.0 * {c} * {go}'],neck=[-34,0,f'5.0 * {s} * {go}'],head=[-34,0,f"7.0 * {sin(L+' * 29.0')} + 6.0 * {s} * {go}"],jaw=[f'9.0 + 6.0 * {slow}',0,0],
    arm_r=[f'-88.0 + 30.0 * {s} * {go}',0,f'46.0 + 9.0 * {c} * {go}'],arm_l=[f'-88.0 - 30.0 * {s} * {go}',0,f'-46.0 + 9.0 * {c} * {go}'],
    fore_r=[f'-6.0 - 12.0 * math.max(0.0, {c}) * {go}',0,-62],fore_l=[f'-6.0 - 12.0 * math.max(0.0, -{c}) * {go}',0,62],hand_r=[-30,0,0],hand_l=[-30,0,0],
    leg_r=[f'-74.0 - 22.0 * {s} * {go}',0,f'38.0 + 5.0 * {c} * {go}'],leg_l=[f'-74.0 + 22.0 * {s} * {go}',0,f'-38.0 + 5.0 * {c} * {go}'],
    shin_r=[f'112.0 + 14.0 * {c} * {go}',0,-16],shin_l=[f'112.0 - 14.0 * {c} * {go}',0,16])
clip('swim',root=at(position=[0,f"-0.45 * {hip} + 0.5 * {br}",0]),waist=[48,f'6.0 * {s}',0],neck=[-34,0,0],arm_r=[f'-110.0 + 40.0 * {s}',0,20],arm_l=[f'-110.0 - 40.0 * {s}',0,-20],leg_r=[f'40.0 + 18.0 * {s}',0,0],leg_l=[f'40.0 - 18.0 * {s}',0,0])

# ── poses ────────────────────────────────────────────────────────────────
clip('none',root=[0,0,0])
for side,k,z in (('left','r',1),('right','l',-1)):
    o='l' if k=='r' else 'r'
    # Only the head, a shoulder and four fingers come out from behind the edge.
    pose('peek_'+side,root=at(position=[0,'-0.05 * '+hip,0]),waist=[8,0,f'{z*24} + {z*1.5} * {slow}'],neck=[0,0,f'{-z*4}'],head=[4,0,f'{z*13} + 2.0 * {lag}'],
        **{'arm_'+o:[-64,z*22,-z*8],'fore_'+o:[-58,0,-z*20],'hand_'+o:[-34,0,0],'arm_'+k:[8,0,z*6],'leg_'+k:[-6,0,-z*4],'leg_'+o:[4,0,-z*12]})
for side,k,z in (('left','r',1),('right','l',-1)):
    o='l' if k=='r' else 'r'
    # He has been noticed. For a moment the head is straight and still, then it goes back behind the trunk, and the hand stays longest.
    pose('hide_'+side,1.7,root=at(position=K((0,[0,-.05*12,0]),(.4,[0,-.05*12,0]),(1.7,[0,0,0]))),waist=K((0,[8,0,z*24]),(.3,[9,0,z*25]),(.95,[5,z*6,z*11]),(1.5,[0,0,0]),(1.7,[0,0,0])),
        neck=K((0,[0,0,-z*4]),(.3,[2,0,-z*12]),(1.2,[2,0,-z*3]),(1.7,[0,0,0])),head=K((0,[4,0,z*13]),(.28,[6,0,-z*6]),(.6,[6,0,-z*6]),(1.2,[3,-z*10,z*4]),(1.7,[0,0,0])),
        **{'arm_'+o:K((0,[-64,z*22,-z*8]),(1.05,[-62,z*24,-z*6]),(1.4,[-30,z*10,-z*4]),(1.7,[0,0,0])),'fore_'+o:K((0,[-58,0,-z*20]),(1.05,[-66,0,-z*20]),(1.7,[0,0,0])),'hand_'+o:K((0,[-34,0,0]),(.5,[-46,0,0]),(1.1,[-30,0,0]),(1.7,[0,0,0])),
        'arm_'+k:K((0,[8,0,z*6]),(1.7,[0,0,0])),'leg_'+k:K((0,[-6,0,-z*4]),(1.5,[0,0,0])),'leg_'+o:K((0,[4,0,-z*12]),(1.5,[0,0,0]))})
pose('tilt',7,neck=K((0,[0,0,0]),(2.6,[6,0,26]),(5.2,[8,0,34]),(7,[0,0,0])),head=K((0,[0,0,0]),(2.6,[0,0,24]),(5.2,[0,0,42]),(5.35,[0,0,37]),(7,[0,0,0])),waist=K((0,[0,0,0]),(3.5,[0,0,-5]),(7,[0,0,0])))
pose('snap',neck=H((0,[0,0,0]),(.07,[4,-22,20]),(.12,[4,-16,14]),(.18,[4,-19,17]),(1.6,[3,-18,16])),head=H((0,[0,0,0]),(.07,[8,-44,30]),(.12,[4,-34,22]),(.18,[6,-39,27]),(1.6,[5,-38,26])),waist=H((0,0),(.09,[5,-6,0]),(1.6,[4,-5,0])),arm_l=H((0,0),(.06,[-20,0,-9]),(1.6,[-8,0,-5])))
pose('listen',5,waist=K((0,[4,0,0]),(1.4,[10,24,6]),(3.4,[11,-22,-6]),(5,[4,0,0])),neck=K((0,[0,0,0]),(1.4,[0,30,15]),(3.4,[0,-30,-15]),(5,[0,0,0])),head=[f"1.2 * {sin(L+' * 210.0')}",0,0],arm_r=[-102,-16,24],fore_r=[-116,0,0],hand_r=[-20,0,30],arm_l=[-12,0,-14])
pose('scan',4.6,neck=K((0,[0,0,0]),(.8,[3,-28,0]),(1.7,[3,-28,0]),(2.9,[3,30,0]),(3.8,[3,30,0]),(4.6,[0,0,0])),head=K((0,[0,0,0]),(.8,[4,-46,5]),(1.7,[4,-40,5]),(2.9,[4,46,-5]),(3.8,[4,40,-5]),(4.6,[0,0,0])),waist=K((0,[3,0,0]),(1.1,[6,-13,0]),(3.2,[6,13,0]),(4.6,[3,0,0])))
pose('sniff',2.4,waist=[26,0,0],neck=[-16,0,0],head=[f"-8.0 + 5.0 * math.max(0.0, {sin(T+' * 750.0')})",f"16.0 * {sin(T+' * 150.0')}",0],arm_r=[-20,0,16],arm_l=[-26,0,-16],fore_r=[-40,0,0],fore_l=[-34,0,0],leg_r=[-12,0,0],shin_r=[22,0,0],leg_l=[6,0,0])
pose('reach',4,arm_r=K((0,[-20,0,4]),(2.2,[-84,-8,0]),(3.2,[-92,-10,2]),(4,[-84,-8,0])),fore_r=K((0,[-30,0,0]),(2.2,[-8,0,0]),(4,[-8,0,0])),hand_r=[f"-12.0 + 14.0 * {sin(L+' * 110.0')}",0,0],waist=[12,-12,0],neck=[-6,8,9],head=[0,0,12])
pose('lunge',root=at(position=K((0,[0,0,0]),(.14,[0,0,2]),(.32,[0,2,-7]),(.9,[0,0,-5]))),waist=K((0,[0,0,0]),(.14,[-16,0,0]),(.32,[38,0,0]),(.9,[30,0,0])),neck=K((0,[0,0,0]),(.32,[-30,0,0]),(.9,[-24,0,0])),jaw=K((0,[0,0,0]),(.26,[52,0,0]),(.9,[44,0,0])),leaf=K((0,[0,0,0]),(.22,[0,-128,0]),(.9,[0,-112,0])),
    arm_r=K((0,[0,0,0]),(.14,[30,0,24]),(.32,[-122,-14,10]),(.9,[-106,-18,4])),arm_l=K((0,[0,0,0]),(.14,[30,0,-24]),(.32,[-122,14,-10]),(.9,[-106,18,-4])),fore_r=K((0,[0,0,0]),(.14,[-60,0,0]),(.32,[-6,0,0]),(.9,[-22,0,0])),fore_l=K((0,[0,0,0]),(.14,[-60,0,0]),(.32,[-6,0,0]),(.9,[-22,0,0])),hand_r=[-30,0,0],hand_l=[-30,0,0],leg_r=K((0,[0,0,0]),(.32,[-46,0,0]),(.9,[-40,0,0])),shin_r=K((0,[0,0,0]),(.32,[30,0,0]),(.9,[34,0,0])),leg_l=K((0,[0,0,0]),(.32,[34,0,0]),(.9,[28,0,0])))
shake=lambda f,a,p=0:f"{a} * {sin(f'{L} * {f}.0 + {p}.0')}"
pose('scream',root=at(position=[shake(2900,.5),shake(3300,.4,40),0]),waist=[f'16.0 + {shake(1900,3)}',shake(2300,5),0],neck=[-22,shake(2700,9),shake(3100,8)],head=[shake(3500,5),shake(2900,12,30),shake(2500,11)],jaw=[f'48.0 + {shake(2100,7)}',0,0],leaf=[0,f'-112.0 + {shake(2100,12)}',0],arm_r=[f'-96.0 + {shake(2300,6)}',-20,18],arm_l=[f'-96.0 - {shake(2300,6)}',20,-18],fore_r=[-34,0,0],fore_l=[-34,0,0],hand_r=[-34,0,0],hand_l=[-34,0,0])
pose('count',3,waist=[f"17.0 + 4.0 * {sin(T+' * 120.0')}",0,0],neck=[16,0,0],head=[14,0,f"5.0 * {sin(T+' * 120.0')}"],arm_r=['-96.0 * variable.human - 44.0 * variable.beast',26,0],arm_l=['-96.0 * variable.human - 44.0 * variable.beast',-26,0],fore_r=['-98.0 * variable.human - 112.0 * variable.beast',0,-14],fore_l=['-98.0 * variable.human - 112.0 * variable.beast',0,14],hand_r=[-14,0,0],hand_l=[-14,0,0])
pose('knock',2.6,arm_r=[-92,-6,6],fore_r=H((0,[-58,0,0]),(.10,[-24,0,0]),(.24,[-58,0,0]),(.36,[-24,0,0]),(.50,[-58,0,0]),(.62,[-22,0,0]),(.86,[-60,0,0]),(2.6,[-58,0,0])),hand_r=[44,0,0],neck=K((0,[0,0,0]),(1.2,[0,18,16]),(2.2,[0,18,18]),(2.6,[0,0,0])),waist=[7,-9,0])
pose('wave',arm_r=K((0,[0,0,0]),(.6,[-12,0,142]),(2.1,[-12,0,142]),(2.6,[0,0,20])),fore_r=K((0,[0,0,0]),(.6,[-10,0,14]),(.9,[-10,0,-26]),(1.2,[-10,0,18]),(1.5,[-10,0,-26]),(1.8,[-10,0,18]),(2.1,[-10,0,-10]),(2.6,[0,0,0])),head=K((0,[0,0,0]),(.6,[0,0,18]),(2.1,[0,0,22]),(2.6,[0,0,10])))
pose('point',arm_r=[f'-88.0 + {shake(150,1.2)}',-4,0],fore_r=[-2,0,0],hand_r=[4,0,0],waist=[2,-10,0],neck=[4,8,0],head=[6,0,10])
pose('beckon',1.8,arm_r=[-74,-14,4],fore_r=K((0,[-34,0,0]),(.5,[-78,0,0]),(1.0,[-34,0,0]),(1.8,[-34,0,0])),hand_r=K((0,[20,0,0]),(.5,[-58,0,0]),(1.0,[20,0,0]),(1.8,[20,0,0])),head=[4,0,-13],waist=[9,-7,0])
pose('squat',root=at(position=[0,f'-0.56 * {hip}',1]),waist=[f'34.0 + 2.0 * {slow}',0,0],neck=[-28,0,0],leg_r=[-112,0,17],leg_l=[-112,0,-17],shin_r=[136,0,0],shin_l=[136,0,0],arm_r=[-58,0,14],arm_l=[-50,0,-14],fore_r=[-22,0,-14],fore_l=[-30,0,14])
pose('rise',root=at(position=K((0,[0,-46,0]),(.5,[0,-40,0]),(1.5,[0,-8,0]),(2.2,[0,0,0]))),waist=K((0,[34,0,0]),(1.2,[26,0,0]),(2.2,[0,0,0])),neck=K((0,[-40,0,0]),(1.4,[-26,0,14]),(2.2,[0,0,0])),arm_r=K((0,[-172,0,8]),(.8,[-160,0,14]),(1.5,[-44,0,24]),(2.2,[0,0,0])),arm_l=K((0,[-166,0,-8]),(1.0,[-150,0,-14]),(1.7,[-36,0,-24]),(2.2,[0,0,0])))
pose('sink',root=at(rotation=K((0,[0,0,0]),(2,[0,46,0])),position=K((0,[0,0,0]),(.4,[0,-3,0]),(2,[0,-62,0]))),neck=K((0,[0,0,0]),(.6,[-24,0,0]),(2,[-40,0,0])),arm_r=K((0,[0,0,0]),(1,[-20,0,58]),(2,[-20,0,150])),arm_l=K((0,[0,0,0]),(1,[-20,0,-58]),(2,[-20,0,-150])))
pose('spasm',root=at(position=[shake(1700,.5),0,shake(1300,.4)]),waist=[shake(830,9),shake(610,16),shake(970,8,30)],neck=[shake(1130,14),shake(1490,24,60),shake(890,20)],head=[shake(1310,12),shake(1010,20),shake(1570,18,80)],arm_r=[f'-30.0 + {shake(770,34)}',0,f'24.0 + {shake(1030,18)}'],arm_l=[f'-22.0 + {shake(910,30,70)}',0,f'-24.0 + {shake(690,18)}'],fore_r=[f'-52.0 + {shake(1210,36)}',0,0],fore_l=[f'-52.0 + {shake(1370,36,50)}',0,0],leg_r=[shake(730,8),0,0],leg_l=[shake(790,8,90),0,0],jaw=[f'16.0 + {shake(1700,12)}',0,0])
# Bent over backwards, the face is upside down.
pose('bridge',root=at(position=[0,f'-0.26 * {hip}',0]),waist=[f'-104.0 + 3.0 * {slow}',0,0],neck=[-42,0,0],head=[-34,f"14.0 * {sin(L+' * 33.0')}",0],leg_r=[34,0,14],leg_l=[34,0,-14],shin_r=[34,0,0],shin_l=[34,0,0],arm_r=[f'94.0 + 5.0 * {s} * {go}',0,24],arm_l=[f'94.0 - 5.0 * {s} * {go}',0,-24],fore_r=[-10,0,-14],fore_l=[-10,0,14],hand_r=[56,0,0],hand_l=[56,0,0],jaw=[18,0,0])
pose('sit',root=at(position=[0,f'-{hip} + 2.0',0]),waist=[f'8.0 + 1.6 * {br}',0,0],neck=[10,0,0],leg_r=[-84,0,9],leg_l=[-84,0,-9],shin_r=[10,0,0],shin_l=[10,0,0],arm_r=[-34,0,7],arm_l=[-34,0,-7],fore_r=[-26,0,0],fore_l=[-26,0,0])
pose('lie',root=at(rotation=[-90,0,0],position=[0,2.2,f'0.9 * {hip}']),arm_r=[-10,0,8],arm_l=[-10,0,-8],fore_r=[-64,0,-22],fore_l=[-64,0,22],waist=[f'0.8 * {br}',0,0])
pose('hang',root=at(rotation=[f"5.0 * {sin(L+' * 41.0')}",0,f"6.0 * {sin(L+' * 53.0')}"],position=[0,4,0]),neck=[34,0,12],head=[30,f"12.0 * {sin(L+' * 27.0')}",12],arm_r=[f'-6.0 + 3.0 * {slow}',0,4],arm_l=[f'-3.0 - 3.0 * {lag}',0,-4],leg_r=[f'7.0 + 3.0 * {slow}',0,3],leg_l=[f'3.0 - 3.0 * {lag}',0,-3],shin_r=[16,0,0],shin_l=[22,0,0],hand_r=[16,0,0],hand_l=[16,0,0])
pose('mine',.7,arm_r=K((0,[-128,-10,6]),(.22,[-34,8,4]),(.34,[-42,6,4]),(.7,[-128,-10,6])),fore_r=K((0,[-40,0,0]),(.22,[-12,0,0]),(.7,[-40,0,0])),waist=K((0,[-2,-9,0]),(.22,[11,9,0]),(.7,[-2,-9,0])))
pose('place',arm_r=K((0,[0,0,0]),(.18,[-86,0,0]),(.36,[-64,0,0]),(.7,[0,0,0])),fore_r=K((0,[0,0,0]),(.18,[-26,0,0]),(.7,[0,0,0])),waist=K((0,[0,0,0]),(.2,[8,-6,0]),(.7,[0,0,0])))
pose('eat',.5,arm_r=[-78,34,0],fore_r=[f"-88.0 + 9.0 * {sin(T+' * 720.0')}",0,0],head=[f"8.0 + 4.0 * {sin(T+' * 720.0')}",0,0],jaw=[f"14.0 + 12.0 * {sin(T+' * 720.0')}",0,0])
pose('shrug',arm_r=K((0,[0,0,0]),(.4,[-24,0,30]),(.9,[-24,0,30]),(1.4,[0,0,0])),arm_l=K((0,[0,0,0]),(.4,[-24,0,-30]),(.9,[-24,0,-30]),(1.4,[0,0,0])),fore_r=K((0,[0,0,0]),(.4,[-66,0,46]),(.9,[-66,0,46]),(1.4,[0,0,0])),fore_l=K((0,[0,0,0]),(.4,[-66,0,-46]),(.9,[-66,0,-46]),(1.4,[0,0,0])),neck=K((0,[0,0,0]),(.4,[0,0,18]),(.9,[0,0,18]),(1.4,[0,0,0])))
pose('nod',head=K((0,[0,0,0]),(.3,[26,0,0]),(.6,[-4,0,0]),(.9,[24,0,0]),(1.4,[0,0,0])))
pose('refuse',head=K((0,[0,0,0]),(.3,[4,34,0]),(.65,[4,-34,0]),(1,[4,30,0]),(1.3,[4,-16,0]),(1.6,[0,0,0])))
pose('laugh',root=at(position=[0,f"0.4 * {sin(L+' * 900.0')}",0]),waist=[f"-9.0 + 4.0 * {sin(L+' * 900.0')}",0,0],neck=[f"-16.0 + 5.0 * {sin(L+' * 900.0')}",0,f"9.0 * {sin(L+' * 70.0')}"],jaw=[f"24.0 + 12.0 * {sin(L+' * 900.0')}",0,0],arm_r=[-52,18,6],arm_l=[-48,-18,-6],fore_r=[-76,0,-20],fore_l=[-76,0,20])
pose('cry',root=at(position=[0,f'-0.05 * {hip}',0]),waist=[f"26.0 + 2.6 * {sin(L+' * 520.0')}",0,0],neck=[24,0,0],head=[12,f"6.0 * {sin(L+' * 61.0')}",0],arm_r=['-88.0 * variable.human - 36.0 * variable.beast',26,0],arm_l=['-88.0 * variable.human - 36.0 * variable.beast',-26,0],fore_r=['-106.0 * variable.human - 116.0 * variable.beast',0,-12],fore_l=['-106.0 * variable.human - 116.0 * variable.beast',0,12],leg_r=[-9,0,0],shin_r=[17,0,0],leg_l=[-9,0,0],shin_l=[17,0,0])
pose('bow',waist=K((0,[0,0,0]),(.9,[66,0,0]),(1.8,[66,0,0]),(2.6,[0,0,0])),neck=K((0,[0,0,0]),(.9,[14,0,0]),(1.7,[-52,0,0]),(2.6,[0,0,0])),arm_r=K((0,[0,0,0]),(.9,[-46,46,0]),(1.8,[-46,46,0]),(2.6,[0,0,0])),arm_l=K((0,[0,0,0]),(.9,[24,0,-26]),(1.8,[24,0,-26]),(2.6,[0,0,0])))
# The body stays where it is, the head goes all the way round.
pose('owl',neck=K((0,[0,0,0]),(1.7,[0,62,0]),(2.1,[0,70,0]),(3.2,[0,70,0])),head=K((0,[0,0,0]),(1.7,[0,96,0]),(2.1,[4,110,8]),(3.2,[0,110,10])))
pose('stretch',arm_r=at(K((0,[0,0,0]),(1.4,[-8,0,14]),(3,[-14,0,18])),None,K((0,[1,1,1]),(1.2,[1,1.12,1]),(3,[.92,'1.24 + 0.26 * variable.human',.92]))),arm_l=at(K((0,[0,0,0]),(1.6,[-8,0,-14]),(3,[-14,0,-18])),None,K((0,[1,1,1]),(1.5,[1,1.12,1]),(3,[.92,'1.24 + 0.26 * variable.human',.92]))),neck=at(K((0,[0,0,0]),(3,[14,0,16])),K((0,[0,0,0]),(1.2,[0,1,0]),(3,[0,5,0]))),waist=K((0,[0,0,0]),(1.2,[-7,0,0]),(3,[4,0,0])))
pose('press',waist=[13,0,0],neck=[-13,0,0],head=[0,0,f"13.0 * {sin(L+' * 31.0')}"],arm_r=[-128,-6,16],arm_l=[-122,6,-16],fore_r=[-20,0,0],fore_l=[-24,0,0],hand_r=[-52,0,0],hand_l=[-52,0,0],jaw=[f'8.0 + 6.0 * {slow}',0,0])
pose('shush',arm_r=[-72,36,0],fore_r=[-104,0,-8],hand_r=[-6,0,0],head=[7,0,-8],waist=[9,0,0])
pose('look_up',neck=[-26,0,0],head=[-34,0,f'5.0 * {slow}'],waist=[-5,0,0])
pose('look_down',neck=[28,0,0],head=[26,0,0],waist=[7,0,0])
pose('stiff',5,arm_r=K((0,[0,0,0]),(1.4,[0,0,86]),(5,[0,0,88])),arm_l=K((0,[0,0,0]),(1.4,[0,0,-86]),(5,[0,0,-88])),neck=K((0,[0,0,0]),(2,[-16,0,0]),(5,[-16,0,0])))
pose('melt',root=at(rotation=K((0,[0,0,0]),(1.4,[0,170,0])),position=None,scale=K((0,[1,1,1]),(.5,[.8,1.12,.8]),(1.1,[.14,1.45,.14]),(1.4,[.01,1.6,.01]))))
pose('jaw',jaw=K((0,[0,0,0]),(1.4,[34,0,0]),(1.6,[62,0,0]),(2.4,[66,0,0])),leaf=K((0,[0,0,0]),(1.4,[0,-40,0]),(1.7,[0,-126,0]),(2.4,[0,-120,0])),neck=K((0,[0,0,0]),(1.4,[-10,0,0]),(2.4,[-24,0,0])),head=K((0,[0,0,0]),(2.4,[-10,0,0])))
pose('rock',3,root=at(position=[0,f'-{hip} + 2.0',0]),waist=[f"26.0 + 15.0 * {sin(T+' * 240.0')}",0,0],neck=[20,0,0],leg_r=[-126,0,6],leg_l=[-126,0,-6],shin_r=[128,0,0],shin_l=[128,0,0],arm_r=[-72,24,0],arm_l=[-72,-24,0],fore_r=[-62,0,-20],fore_l=[-62,0,20])
pose('corner',waist=[f'6.0 + 1.5 * {slow}',0,0],neck=[24,0,0],head=[f"14.0 + 4.0 * math.max(0.0, {sin(L+' * 190.0')})",0,0],arm_r=[2,0,1],arm_l=[2,0,-1])
pose('drum',arm_r=[-56,8,4],fore_r=[-44,0,0],hand_r=[f"10.0 + 17.0 * math.max(0.0, {sin(L+' * 640.0')})",0,f"7.0 * {sin(L+' * 310.0')}"],head=[0,f"15.0 * {sin(L+' * 40.0')}",9],waist=[8,0,-5])
pose('open',leaf=K((0,[0,0,0]),(.5,[0,-14,0]),(1.1,[0,-20,0]),(2.1,[0,-118,0]),(2.6,[0,-112,0])),jaw=K((0,[0,0,0]),(1.1,[10,0,0]),(2.6,[50,0,0])),neck=K((0,[0,0,0]),(2.6,[-14,0,0])),waist=K((0,[0,0,0]),(2.6,[14,0,0])))
pose('stare',neck=[f"4.0 + 0.6 * {sin(L+' * 11.0')}",0,0],head=[-3,0,f"2.0 * {sin(L+' * 9.0')}"],arm_r=[0,0,-2],arm_l=[0,0,2])
pose('unfold',root=at(position=K((0,[0,-15,0]),(1.2,[0,-11,0]),(2.2,[0,-2,0]),(3,[0,0,0]))),waist=K((0,[104,0,0]),(1.2,[84,8,0]),(2.1,[30,-6,0]),(2.5,[-9,0,0]),(3,[0,0,0])),neck=K((0,[40,0,0]),(1.9,[46,0,20]),(2.5,[-16,0,-14]),(3,[0,0,0])),leg_r=K((0,[-100,0,14]),(1.4,[-66,0,10]),(2.4,[0,0,0]),(3,[0,0,0])),leg_l=K((0,[-100,0,-14]),(1.0,[-62,0,-10]),(2.2,[0,0,0]),(3,[0,0,0])),shin_r=K((0,[128,0,0]),(1.4,[84,0,0]),(2.4,[0,0,0]),(3,[0,0,0])),shin_l=K((0,[128,0,0]),(1.0,[80,0,0]),(2.2,[0,0,0]),(3,[0,0,0])),arm_r=K((0,[-60,0,10]),(1.6,[-96,0,34]),(2.4,[-12,0,20]),(3,[0,0,0])),arm_l=K((0,[-60,0,-10]),(1.9,[-90,0,-34]),(2.6,[-12,0,-20]),(3,[0,0,0])))
pose('drag',waist=[14,-10,-13],neck=[0,8,17],leg_r=[f'20.0 - 7.0 * {go}',0,9],shin_r=[16,0,0],arm_r=[14,0,3],arm_l=[-34,0,-20],fore_l=[-40,0,0],head=[10,0,8])
pose('swing',1.6,arm_r=[f"-20.0 + 46.0 * {sin(T+' * 225.0')}",0,8],arm_l=[f"-20.0 + 46.0 * {sin(T+' * 225.0')}",0,-8],waist=[f"10.0 * {sin(T+' * 225.0')}",0,0],neck=[f"-14.0 * {sin(T+' * 225.0')}",0,0])
pose('wring',arm_r=[-46,30,0],arm_l=[-46,-30,0],fore_r=[f"-66.0 + 7.0 * {sin(L+' * 260.0')}",0,-16],fore_l=[f"-66.0 - 7.0 * {sin(L+' * 260.0')}",0,16],neck=[13,f"16.0 * {sin(L+' * 47.0')}",0],waist=[13,0,0])
pose('clap',2,arm_r=K((0,[-72,-8,0]),(.16,[-72,24,0]),(.5,[-72,-8,0]),(2,[-72,-8,0])),arm_l=K((0,[-72,8,0]),(.16,[-72,-24,0]),(.5,[-72,8,0]),(2,[-72,8,0])),fore_r=[-24,0,-8],fore_l=[-24,0,8],head=[4,0,12])
# A small hand up in a big one.
pose('hand_up',arm_l=[f'-168.0 + 3.0 * {slow}',0,f"-7.0 + 5.0 * {sin(L+' * 80.0')}"],fore_l=[-6,0,0],hand_l=[-20,0,0],waist=[0,f"4.0 * {sin(L+' * 80.0')}",f"5.0 * {sin(L+' * 80.0')}"],neck=[0,0,f"-6.0 * {sin(L+' * 80.0 - 40.0')}"],head=[-6,0,14],arm_r=[f"8.0 * {sin(L+' * 80.0 - 60.0')}",0,6])
# Both hands on the handle. He pulls, listens, pulls again.
pull=f"math.min(1.0, 3.0 * math.max(0.0, {sin(L+' * 150.0')}))"
pose('rattle',waist=[f"14.0 + 5.0 * {sin(L+' * 2300.0')} * {pull}",f"3.0 * {sin(L+' * 1900.0')} * {pull}",0],neck=[-8,0,f"16.0 - 16.0 * {pull}"],head=[f"6.0 * {sin(L+' * 2300.0 - 60.0')} * {pull}",0,f"8.0 * {sin(L+' * 1500.0')} * {pull}"],
    arm_r=[f"-58.0 + 9.0 * {sin(L+' * 2300.0')} * {pull}",18,4],arm_l=[f"-62.0 + 9.0 * {sin(L+' * 2300.0')} * {pull}",-18,-4],fore_r=[f"-34.0 - 12.0 * {sin(L+' * 2300.0')} * {pull}",0,0],fore_l=[f"-30.0 - 12.0 * {sin(L+' * 2300.0')} * {pull}",0,0],hand_r=[30,0,0],hand_l=[30,0,0],leg_r=[-14,0,3],leg_l=[12,0,-3],shin_r=[14,0,0],shin_l=[4,0,0])
# Every joint is bent the wrong way.
pose('broken',root=at(position=[0,f'-0.1 * {hip}',0]),waist=[-24,18,-15],neck=[18,0,56],head=[0,f'22.0 + {shake(170,4)}',34],arm_r=[34,0,46],fore_r=[88,0,0],arm_l=[-52,0,-24],fore_l=[f'76.0 + {shake(410,5)}',0,0],leg_r=[-30,0,6],shin_r=[-34,0,0],leg_l=[30,0,-9],shin_l=[30,0,0],jaw=[26,0,0])
jump=lambda f,a:f"{a} * ({sin(f'math.floor({L} * {f}.0) * 137.0')})"
pose('flicker',root=at(position=[jump(14,3.5),jump(11,.8),jump(13,2.5)],scale=[f"1.0 + 0.16 * {sin(f'math.floor({L} * 17.0) * 97.0')}",1,1]),neck=[0,jump(12,30),jump(9,24)])

# A human face has no jaw: where the others open the mouth, a black slit comes out of it.
for k in ('scream','lunge','laugh','jaw','spasm'):
    x=clips[k]['bones']['jaw']['rotation'];wide={'scream':.75,'laugh':.8,'jaw':.7}.get(k,.6);slit=lambda v,n=wide:[n,round(min(1.15,max(.05,v/48)),3),1]
    if isinstance(x,dict):
        ks=[(float(t),v['post'][0]) for t,v in x.items()]
        clips[k]['bones']['maw']={'position':K(*[(t,[0,-.1 if v else 0,-.55 if v else 0]) for t,v in ks]),'scale':K(*[(t,slit(v)) for t,v in ks])}
    else:clips[k]['bones']['maw']={'position':[0,-.1,-.55],'scale':[wide,f'math.clamp(({x[0]}) * 0.021, 0.05, 1.15)',1]}

by_form=lambda t:' + '.join(f"({v}) * (query.property('echo:form') == {k})" for k,v in t.items())
def ground(lowest,forms):
    """Raise low poses so that hands and knees rest on the floor for every length of leg.
    lowest(form, clip, seconds) is the lowest point of the model in pixels."""
    span=lambda c:[i*.17 for i in range(12)]
    for k in ('crawl','sneak','squat','sit','rock','bridge','lie','broken'):
        pos=clips[k]['bones']['root'];y=pos['position'][1]
        lift={f:round(-min(lowest(f,k,t) for t in span(k))-.3,1) for f in forms}
        pos['position'][1]=f'{y} + '+by_form(lift) if isinstance(y,str) else f'{float(y)} + '+by_form(lift)
    # Long feet dig into the floor at both ends of a step.
    k='walk_beast';pos=clips[k]['bones']['root']['position'];dig={}
    for f in forms:
        if f in (2,3,13,16):continue
        dig[f]=round(max((-lowest(f,k,t)-.2)/math.sin(math.radians(t*300))**2 for t in span(k) if abs(math.sin(math.radians(t*300)))>.55),1)
    both=sin(f'({ph} * variable.step)');pos[1]=f'{pos[1]} + {both} * {both} * {go} * ('+by_form({f:max(0,v) for f,v in dig.items()})+')'
    keys=clips['unfold']['bones']['root']['position'];lifts={t:{f:round(max(0,-min(lowest(f,'unfold',max(0,min(3,float(t)+d))) for d in (-.5,-.25,0,.25,.5))),1) for f in forms} for t in keys}
    for t,k in keys.items():k['post'][1]=f"{float(k['post'][1])} + "+by_form(lifts[t])
# ── who plays what ───────────────────────────────────────────────────────
bodies=('human','watcher','crawler','hollow','porter','small','tall')
# These take the whole body: the gait under them fades away, so nothing shifts a hand from its place.
solo=set('leap land cling cling_stare drop peek_down climb_over burst grab crush neck maul pull reach_up mount lean whip twitch sway crawl_out headless rage hoist drown under tucked sit_up hunch collapse peep kneel grope hark snatch loom asleep wedged pound warm doze stride tiptoe tally warden recoil rip behead gorge gorge_look lap'.split())
# Quick to start. The rest dissolve softly.
sharp=solo|{'snap','lunge','scream','flicker','spasm'}
aloft={'wall','ceiling'}
# While these play the head obeys the clip and not the player.
blind={k:1. for k in solo-{'pull','sway','twitch','hunch','peep','loom','wedged','warm','stride','tiptoe','tally'}}|{'sway':.4,'twitch':.3,'hunch':.6,'peep':.7,'loom':.5,'wedged':.5,'warm':.4,'stride':.5,'tiptoe':.4,'tally':.7}
blind_gait={'wall':1.,'ceiling':1.,'rush':.35,'stalk':0.,'jump':.6,'skip':.3,'heron':.5}
def within(prop,names,all_):
    """Molang: the property is one of these names."""
    ids=sorted(all_.index(n) for n in names);runs=[]
    for i in ids:
        if runs and runs[-1][1]==i-1:runs[-1][1]=i
        else:runs.append([i,i])
    q=f"query.property('echo:{prop}')"
    return ' || '.join(f'({q} == {a})' if a==b else f'({q} >= {a} && {q} <= {b})' for a,b in runs)
def dim(prop,table,all_):
    by={}
    for k,v in table.items():
        if v:by.setdefault(v,[]).append(k)
    return ' + '.join(f'{v} * ({within(prop,ks,all_)})' for v,ks in by.items())
form="query.property('echo:form')"
which=[f'variable.watcher = {form} == 0;',f'variable.crawler = {form} == 1;',f'variable.hollow = {form} == 11;',f'variable.porter = {form} == 12;',f'variable.small = {form} == 14;',f'variable.tall = {form} == 15;',
    # Short legs step twice as often, very long ones half as often.
    'variable.step = 1.0 + variable.small - 0.5 * variable.tall;']
moods=[f"variable.free = math.clamp(variable.free + query.delta_time * (5.0 - 15.0 * ({within('pose',solo,poses)})), 0.0, 1.0);",
    f"variable.gaze = math.lerp(variable.gaze, math.max(0.0, 1.0 - ({dim('pose',blind,poses)}) - ({dim('gait',blind_gait,gaits)})), math.min(1.0, query.delta_time * 9.0));"]
# The pose cling and the gait ceiling may be on together: then the gait wins. aloft is how much of the pose is hidden.
# The pose was first (free is already 0) — it gives way in the time in which the gait comes. The gait was first — the pose does not show at all.
OVER,BACK=.16,.1
held,up=within('pose',('cling','cling_stare'),poses),within('gait',aloft,gaits)
moods.insert(0,f"variable.aloft = math.clamp(variable.aloft + query.delta_time * (({up}) ? (({held}) ? {1/OVER} + 1000.0 * (variable.free > 0.95) : -2.0) : {-1/BACK}), 0.0, 1.0);")
def perform():
    """Bake acts.py for the geometry that art.py has just written."""
    import acts
    clips.update(acts.build(once))
    for k in poses+gaits:
        if k not in clips and not variants(k):raise SystemExit('moves.py: no animation for '+k)
    for v in victims:
        if 'victim_'+v not in clips:raise SystemExit('moves.py: no animation for the victim: '+v)
def variants(k):
    """Clips behind a name: one for all, two halves or one for each body."""
    if k in clips:return [k]
    return [{f'{k}_{b}':f'variable.{b}'} for b in ('beast',)+bodies if f'{k}_{b}' in clips]
def blend(states,prop,names,out):
    """Every state can go straight to every other one, with its own time to dissolve. Names of the other controller mean the empty state."""
    q=f"query.property('echo:{prop}')";r={};here=[k for k,_ in states]
    other=[k for k in names if k not in here]
    to={k:f'{q} == {names.index(k)}' for k in here}
    if other:to[here[0]]=within(prop,other+[here[0]],names)
    for k,an in states:
        r[k]={'animations':an,'transitions':[{o:to[o]} for o in here if o!=k],'blend_transition':out.get(k,.3)}
    return {'initial_state':here[0],'states':r}
def write(save):
    save('RP/animations/echo.animation.json',{'format_version':'1.8.0','animations':{'animation.echo.'+k:v for k,v in clips.items()}})
    def under(k,free):
        r=[a if isinstance(a,dict) else {a:'1.0'} for a in variants(k)]
        return [{n:f'{w} * {free}' for n,w in a.items()} for a in r]
    gait=[(k,variants(k) if k in aloft else under(k,'variable.free')) for k in gaits]
    slow=[('none',['none'])]+[(k,variants(k)) for k in poses[1:] if k not in sharp]
    fast=[('none',['none'])]+[(k,under(k,'(1.0 - variable.aloft)') if k in ('cling','cling_stare') else variants(k)) for k in poses[1:] if k in sharp]
    save('RP/animation_controllers/echo.animation_controllers.json',{'format_version':'1.10.0','animation_controllers':{
        'controller.animation.echo.gait':blend(gait,'gait',gaits,{'crawl':.45,'climb':.3,'sneak':.35,'rush':.3,'jump':.14,'wall':BACK,'ceiling':BACK,'stalk':.4,'idle':OVER}),
        'controller.animation.echo.pose':blend(slow,'pose',poses,{'tilt':.6,'bridge':.7,'squat':.4,'hang':.6,'owl':.16,'stretch':.5,'smile':.5}),
        # The time is that of leaving a state, so sharp poses have a controller of their own with a short way in.
        'controller.animation.echo.quick':blend(fast,'pose',poses,{'none':BACK,'snap':.5,'lunge':.12,'scream':.1,'flicker':.05,'spasm':.12,
            'leap':.1,'drop':.05,'land':.4,'cling':OVER,'cling_stare':OVER,'peek_down':.25,'climb_over':.25,'burst':.2,'grab':.1,'crush':.45,'neck':.45,'maul':.4,'rip':.4,'behead':.4,'gorge':.35,'gorge_look':.3,'lap':.5,'pull':.3,'reach_up':.35,'mount':.3,'lean':.3,'whip':.12,'hoist':.05,'drown':.12,'under':.05,'tucked':.1,'sit_up':.5,'hunch':.6,'collapse':.5,'twitch':.3,'sway':.45,'crawl_out':.3,'headless':.35,'rage':.3,'stride':.5,'tiptoe':.5,'tally':.4,'warden':.5,'recoil':.5})}})
