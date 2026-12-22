system.runTimeout(()=>{
 try{
 const dim=world.getDimension('overworld');
 dim.runCommand("fill -10 179 -10 30 180 12 grass_block");
 dim.runCommand("fill -10 181 -10 30 196 12 air");
 dim.runCommand("fill 0 181 0 6 185 6 oak_planks hollow");
 const v={x:1,y:182,z:1};
 const en=dim.spawnEntity(id,v);
 console.warn("TEST: entity spawned "+en.typeId);
 form(en,5);const orig=bounds({x:0,y:181,z:0},{x:6,y:181,z:6});
 const copy=build(dim,orig,true,{x:18,y:181,z:0});
 console.warn("TEST: copy "+JSON.stringify(copy));
 const v2={x:18,y:182,z:0};
 if(dim.getBlock(v2).typeId!=="minecraft:oak_planks")throw Error("facade");
 if(dim.getBlock({x:21,y:181,z:3}).typeId!=="minecraft:shroomlight")throw Error("interior");
 if(typeof build(dim,orig,true,{x:18,y:181,z:0})!=="string")throw Error("overwrite");
 const m=fresh();for(let i=0;i<130;i++)learn(m,{x:6*i,y:181,z:0});
 if(Object.keys(m.trails).length!==96)throw Error("memory");
 if(sight(dim,v,v2))throw Error("line-of-sight");
 const waypoint=walk(en,{x:4,y:182,z:4},.7);console.warn("TEST: motion "+pos(en.location)+" "+JSON.stringify(en.location));
 system.runTimeout(()=>{console.warn("TEST: form "+en.getProperty("echo:form"));en.remove()},4)
 }catch(e){console.error("TEST: FAILED "+String(e)+" "+e.stack)}
},135)
system.runTimeout(()=>{
 try{
 const d=world.getDimension('overworld');
 const messages=[];
 const fake={id:'test',getViewDirection:()=>({x:0,y:0,z:1}),location:{x:1.5,y:182,z:1.5},getHeadLocation(){return add(this.location,0,1.6)},isSneaking:true,playSound(){},sendMessage(m){messages.push(m)},getDynamicProperty(){},setDynamicProperty(){},dimension:d,onScreenDisplay:{setTitle(){},setActionBar(){}},getGameMode:()=>GameMode.Creative};
 const run=state(fake);const m=run.m;
 for(let j=0;j<2;j++)for(let x=1;x<22;x++)learn(m,{x,y:181,z:-5});
 if(!patrol(fake,run)||run.mode!=="route")throw Error("replay");
 tickActor(fake,run);rest(run);
 m.copy=bounds({x:18,y:181,z:0},{x:24,y:181,z:6});
 fake.location={x:19.5,y:182,z:2.5};
 if(!hunt(fake,run,true,true)||run.until!==30)throw Error("trap");
 run.now=31;tickActor(fake,run);if(run.mode!=="search")throw Error("search");
 fake.location={x:19.5,y:181,z:-3.5};run.now++;tickActor(fake,run);
 if(run.last)throw Error("saw through wall");
 run.now+=480;tickActor(fake,run);if(run.mode!=="idle"||m.wins!==1)throw Error("escape");
 fake.location={x:2.5,y:182,z:2.5};
 spawn(fake,run,3,{x:2.5,y:182,z:3.5},"search",15);
 for(let i=0;i<3;i++){run.now++;tickActor(fake,run)}
 if(run.mode!=="scare")throw Error("scare");
 run.now+=6;tickActor(fake,run);if(run.mode!=="idle")throw Error("end");
 console.warn("TEST: replay, trap, loss of sight, escape, capture and creative reset passed");
 }catch(e){console.error("TEST: FAILED "+String(e)+" "+e.stack)}
},146)
