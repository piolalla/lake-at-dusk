import * as T from 'three'

const {sin,cos,PI,sqrt,pow,max,min}=Math
const V=T.Vector3, C=T.Color, up=new V(0,1,0), tau=PI*2
type P=T.Vector3
type Color=T.Color
type Coord=(x:number,z:number)=>number
type Env={
 scene:T.Scene, map:(name:string)=>T.Texture,
 height:Coord, pathDist:Coord, noise:Coord, shore:(x:number)=>number,
 road:(x:number)=>number, trail:(z:number)=>number,
 homes:number[][], time:{value:number},
 shade:(x:number,z:number,r:number,amount:number)=>void
}
const offset=(a:number,l:number,y:number)=>new V(l*cos(a),y,l*sin(a))

// Packed, indexed triangles allow large groups of branches to share one draw.
class Batch{
 xyz:number[]=[]; uv:number[]=[]; colors:number[]=[]; ids:number[]=[]
 point(p:P,u:number,v:number,c:Color){
  this.xyz.push(p.x,p.y,p.z);this.uv.push(u,v);this.colors.push(c.r,c.g,c.b)
 }
 join(i:number,j:number){this.ids.push(i,i+1,j,i+1,j+1,j)}
 tube(path:P[],r0:number,r1:number,sides:number,c:Color){
  let t=0
  const dir=path.at(-1)!.clone().sub(path[0]).normalize()
  const tangent=new V().crossVectors(dir,Math.abs(dir.z)>.93?up:new V(0,0,1)).normalize()
  const bitangent=new V().crossVectors(dir,tangent)
  for(let k=0;k<path.length;k++){
   const f=k/(path.length-1),r=T.MathUtils.lerp(r0,r1,f)
   if(k)t+=path[k].distanceTo(path[k-1])
   for(let i=0;i<=sides;i++){
    const a=i*tau/sides,idx=this.xyz.length/3
    const d=r*(1+.072*sin(a*3+t))
    const p=path[k].clone().addScaledVector(tangent,d*cos(a)).addScaledVector(bitangent,d*sin(a))
    this.point(p,i/sides*min(1,r0*6),t*.62,c)
    if(k&&i<sides)this.join(idx-sides-1,idx)
   }
  }
 }
 // A bent shoot, with an optional section of a foliage atlas.
 shoot(start:P,d:P,w:number,roll:number,bend:number,c:Color,atlas:number[],sections=2,contrast=.43){
  const tangent=new V().crossVectors(d,Math.abs(d.y)>.995*d.length()?new V(0,0,1):up).normalize()
  tangent.applyAxisAngle(d.clone().normalize(),roll)
  const [a,b,e,f]=atlas
  for(let i=0;i<=sections;i++){
   const j=i/sections,idx=this.xyz.length/3
   const p=start.clone().addScaledVector(d,j)
   p.y+=bend*j*(1-j)*4
   const tint=c.clone().multiplyScalar(1-contrast*(1-j))
   this.point(p.clone().addScaledVector(tangent,-w*.5),a,1-b-(f-b)*j,tint)
   this.point(p.addScaledVector(tangent,w*.5),e,1-b-(f-b)*j,tint)
   if(i)this.join(idx-2,idx)
  }
 }
 geometry(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  g.setIndex(this.ids);g.computeVertexNormals();g.computeBoundingSphere()
  return g
 }
}
export function vegetation(env:Env){
 const {scene,map,height,pathDist,shore,trail,road,noise,shade,homes}=env
 let seed=7322
 const r=()=>{seed=seed*16807%2147483647;return seed/2147483647}
 const bark=new T.MeshStandardMaterial({map:map('bark_brown_02'),normalMap:map('bark_brown_02_n'),vertexColors:true,roughness:.98,side:T.DoubleSide})
 const local:{mesh:T.Object3D,x:number,z:number,maxD:number}[]=[]
 const tufts=[.582,.86,.837,.756]
 const twig=[.477,.657,.882,.02],needle=[.456,.81,.987,.46]
 // Backlit leaves retain some transmitted light on the shaded face.
 function foliage(name:string,cut:number,wind:number){
  const mat=new T.MeshLambertMaterial({map:map(name),alphaTest:cut,side:T.DoubleSide,vertexColors:true})
  mat.customProgramCacheKey=()=>name
  mat.onBeforeCompile=shader=>{
   shader.uniforms.clock=env.time
   shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 p=position;
   #ifdef USE_INSTANCING
    p=(instanceMatrix*vec4(position,1.)).xyz;
   #endif
   transformed.x+=${wind.toFixed(4)}*sin(clock*1.65+dot(p.xz,vec2(.97,.43))+p.y)*(.5+.42*sin(clock*.75+p.z*.84));`)
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight+=diffuseColor.rgb*vec3(.31,.44,.22)*(.36+.64*max(0.,-normal.y));
    #include <opaque_fragment>`)
  }
  return mat
 }
 const leaves=foliage('tree_small_02',.36,.023),spruce=foliage('fir_tree_01',.23,.017)
 const under=foliage('nettle_plant',.42,.016),frond=foliage('jacaranda_tree',.27,.02),grass=foliage('grass_medium_01',.27,.019)
 const greens=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
 const petals=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,emissive:0x261d10})
 const stones=new T.MeshStandardMaterial({map:map('mossy_rock'),normalMap:map('mossy_rock_n'),roughness:.82})
 function add(g:T.BufferGeometry,m:T.Material,cast=false){
  const mesh=new T.Mesh(g,m);mesh.layers.set(1)
  mesh.castShadow=cast;mesh.receiveShadow=true;scene.add(mesh)
  return mesh
 }
 function fork(batch:Batch,a:P,b:P,r0:number,r1:number,sides:number,bend:number){
  const mid=a.clone().lerp(b,.54)
  mid.y+=bend;mid.x+=bend*(r()-.5);mid.z+=bend*(r()-.5)
  batch.tube([a,mid,b],r0,r1,sides,new C(0xffffff).multiplyScalar(.67+r()*.48))
 }
 // Tree geometry in metres, instanced with individual yaw and scale.
 function hardwood(id:number){
  const wood=new Batch(),fol=new Batch(),lean=.5+r()*.95
  const trunk=[new V(0,-.36,0),new V(.08,.29,0),new V(.23,1.5,.03),new V(.34,2.7,-.14),new V(.42,3.4,-.28)]
  wood.tube(trunk,.36,.21,11,new C(0xf4e9df))
  for(let j=0;j<8;j++)fork(wood,trunk[1],offset(j*.79,1.12,-.3),.15,.015,5,-.06)
  for(let k=0;k<12;k++){
   const a=k*2.4+r()*.42,f=k/12
   const source=trunk[k<4?2:3]
   const elbow=source.clone().add(offset(a,1.1*(1-f)+.26,1.05+f*.79+r()*.34))
   const limb=elbow.clone().add(offset(a+.36,1.24*(1-f)+.2,.7+f*1.42+r()*.45))
   limb.x+=f*lean
   fork(wood,source,elbow,.18,.117,8,-.14)
   fork(wood,elbow,limb,.118,.06,7,-.2)
   for(let j=0;j<6;j++){
    const angle=a+2.4*j+r()*.4
    const base=j<2?elbow:limb
    const end=base.clone().add(offset(angle,.68+r()*.95,.38+r()*1.48))
    fork(wood,base,end,.057,.019,5,-.17)
    for(let n=0;n<5;n++){
     const rot=angle+n*2.4
     const tip=end.clone().add(offset(rot,.48+r()*.62,.18+r()*.82))
     if(j<5)fork(wood,end,tip,.022,.004,4,-.049)
     for(let m=0;m<5;m++){
      const angle2=rot+m*2.4
      const start=end.clone().lerp(tip,m/5)
      const len=.47+r()*.64, d=offset(angle2,len,r()*.73-.24)
      const tint=new C([0xf6ee9c,0xe8ecb4,0xffc75b][id]).multiplyScalar((.7+r()*.85)*(.46+tip.y*.21))
      fol.shoot(start,d,len*.64,r()*2.65-1.32,.13,tint,twig,1,.56)
     }
    }
   }
  }
  return [wood.geometry(),fol.geometry()]
 }
 function evergreen(){
  const wood=new Batch(),fol=new Batch()
  wood.tube([new V(0,-.27,0),new V(.04,4,0),new V(0,10,0)],.28,.029,8,new C(0x999798))
  for(let j=0;j<96;j++){
   const a=j*2.4,b=j/96,h=1.15+b*8.68,l=(.45+1.88*(1-b))*(.76+r()*.4)
   const start=new V(0,h,0),tip=start.clone().add(offset(a,l,b-.4))
   fork(wood,start,tip,.054,.014,4,-.15)
   for(let i=0;i<14;i++){
    const root=start.clone().lerp(tip,.2+i*.055)
    root.y-=.1
    const side=a+(i%2?-1:1)*(.5+r()*.95)
    const d=offset(side,.61*(1-b*.51),.27-(i%3)*.24)
    fol.shoot(root,d,.71,r()-.5,.09,new C(0x98b09f).multiplyScalar(1.8+r()),needle,1)
   }
  }
  return [wood.geometry(),fol.geometry()]
 }
 const specimens=[hardwood(0),hardwood(1),hardwood(2),evergreen()]
 type Plant=[number,number,number,number]
 const plantings:Plant[]=[
  [-6.77,-9.6,.62,0],[1.42,-8.3,.6,1],[-17.3,-6.6,.68,1],[5.8,-6,.84,2],
  [-15.47,-15.7,.72,0],[-2.52,-18.3,.89,0],[4,-18.4,1.11,3],[-20.5,-32,.84,3],
  [-22,-38,1.25,0],[-4,-47,.78,2],[3.9,-35,.95,1],[6,-39,1.42,3],
  [20,-18,1,0],[25,-14,.72,1],[12,-9,.69,3],[30,-6,1.05,3],
  [-38,-10,.77,3],[-22.74,-15,.62,2],[-43,-29,1.25,3],[-19,-10,.81,1]
 ]
 for(let i=0;i<76;i++){
  const z=-50-r()*112,x=trail(z)+(i%2?-1:1)*(4+r()*18)
  if(pathDist(x,z)>3.7&&homes.every(([a,b])=>Math.hypot(a-x,b-z)>10))
    plantings.push([x,z,.48+r()*.95,r()<.51?3:Math.floor(r()*3)])
 }
 for(let i=0;i<80;i++){
  const x=r()*102-51,z=shore(x)-1.5-r()*4.2
  if(pathDist(x,z)>3)plantings.push([x,z,.087+r()*.19,i%3])
 }
 const transform=new T.Object3D()
 specimens.forEach(([trunk,crown],i)=>{
  for(const zone of [0,1,2]){
  const region=(z:number)=>z>-12?0:z>-63?1:2
  const list=plantings.filter(p=>p[3]===i&&region(p[1])===zone)
  if(list.length===0)continue
  const branches=new T.InstancedMesh(trunk,bark,list.length)
  const tips=new T.InstancedMesh(crown,i===3?spruce:leaves,list.length)
  list.forEach(([x,z,scale],k)=>{
   transform.position.set(x,height(x,z)-.08*scale,z)
   transform.rotation.y=tau*r();transform.scale.set(scale,scale*(.94+.25*r()),scale)
   transform.updateMatrix()
   branches.setMatrixAt(k,transform.matrix);tips.setMatrixAt(k,transform.matrix)
   shade(x,z,4.17*scale,.55);shade(x,z,1.1*scale,.89)
  })
  for(const g of [branches,tips]){
    g.castShadow=g.receiveShadow=true;scene.add(g)
    if(zone===2)g.layers.set(1)
  }
  }
 })
 // Near-ground detail is grouped in 12 m tiles. Only draw patches close to the viewer.
 const litter=new T.IcosahedronGeometry(1,0)
 function patch(x0:number,z0:number){
  const feather=new Batch(),weeds=new Batch(),spears=new Batch(),flowers=new Batch(),blades=new Batch()
  const chips:number[][]=[]
  for(let i=0;i<1320;i++){
   const x=x0+r()*12,z=z0+r()*12,d=pathDist(x,z),y=height(x,z)
   if(y<.1||homes.some(([hx,hz,s])=>Math.abs(x-hx)<5.24*s&&Math.abs(z-hz)<5.5*s))continue
   if(d<1.76){
    if(r()<.66)chips.push([x,y,z,(.018+r()**3*.07)*(.4+d*.56)])
    if(d<1.36||r()<.5)continue
   }
   const density=noise(x*.37,z*.37)
   const meadow=density*.58+.42*noise(x*.79,z*.79)
   const h=(.11+meadow*meadow*.66)*(.64+r()*.73)*min(1,(d-1.21)*1.6)
   const p=new V(x,y-.022,z)
   const tint=new C(0xe5f9c6).multiplyScalar(2.8+r()*3.15)
   for(let a=0;a<3;a++){
    const l=offset(a*2.094+r()*.36,h*.19,h)
    blades.shoot(p,l,h*2.47,0,0,tint,tufts,1,.83)
   }
   if(h>.105)shade(x,z,h*1.29,.59)
   if(meadow>.11){
    const color=new C(0x9bc146).lerp(new C(0x516624),meadow)
    for(let m=0;m<11;m++){
     const a=2.4*m+meadow*4+r()*.85,L=h*(.48+1.32*r())
     const foot=p.clone().add(offset(a,r()*.22,-.013))
     const x1=.004+L*.012,idx=spears.xyz.length/3
     const ear=offset(a,L*.55,L)
     const shadow=color.clone().multiplyScalar(.231),tip=color.clone().multiplyScalar(1.06+1.27*r())
     const tangent=offset(a+1.57,x1,0)
     spears.point(foot.clone().sub(tangent),0,0,shadow)
     spears.point(foot.clone().add(tangent),1,0,shadow)
     const mid=foot.clone().addScaledVector(ear,.41)
     mid.y+=L*.198;mid.z-=.079*L
     spears.point(mid.clone().addScaledVector(tangent,-.69),0,.62,color)
     spears.point(mid.clone().addScaledVector(tangent,.69),1,.62,color)
     spears.point(foot.add(ear),.5,1,tip)
     spears.join(idx,idx+2);spears.ids.push(idx+2,idx+3,idx+4)
    }
   }
   const garden=d<3.5||y<2||meadow>.69
   if(garden&&r()<.044){
    const fernLike=r()>.54, size=.154+r()**1.6*.46,qty=fernLike?10:8
    for(let k=0;k<qty;k++){
     const a=k*2.39,dz=size*(.44+.52*r()),rise=size*(.22+.92*r())
     const dir=offset(a,dz,rise)
     const base=p.clone();base.y+=.01
     if(fernLike){
      // Rotate the source atlas so the midrib follows the bent stem.
      const idx=feather.uv.length
      feather.shoot(base,dir,dz*.74,(r()-.5)*1.26,dz*.36,new C(0xcbf694).multiplyScalar(2.75+2*r()),[0,1,1,0],3,.7)
      for(let k=idx;k<feather.uv.length;k+=2){
       const u=feather.uv[k],v=feather.uv[k+1]
       feather.uv[k]=.997-v*.78;feather.uv[k+1]=.017+.41*u
      }
     }else{
      const mid=base.clone().addScaledVector(dir,.54)
      mid.y+=.034
      spears.tube([base,mid],.006,.004,3,new C(0x7da249))
      weeds.shoot(mid,dir.multiplyScalar(.64),dz*.72,(r()-.5)*1.1,.056,new C(0xc8e5a1).multiplyScalar(2+r()),[.4,.82,.57,.623],2)
     }
    }
   }
   if((garden||meadow>.57)&&r()<.126){
    const hue=r(),color=new C(hue<.47?0xfff7e1:hue<.77?0xffbf15:0x987aff)
    const number=2+Math.floor(3*r())
    for(let j=0;j<number;j++){
     const delta=offset(j*2.4,r()*.22,h+.087+r()*.23)
     const center=p.clone().add(delta),stem=new C(0x709641)
     spears.tube([p,center],.005,.003,3,stem)
     const width=.024+.037*r()
     for(let petal=0;petal<6;petal++){
      const a=petal*tau/6
      flowers.shoot(center,offset(a,width,.009+.014*cos(a)),width*.72,.05,.004,color,tufts,1,.06)
     }
     flowers.shoot(center.clone().add(new V(0,.007,-.01)),new V(0,.001,.021),.021,.12,0,new C(0xff9f0e),tufts,1)
    }
   }
  }
  const register=(mesh:T.Object3D,radius:number)=>local.push({mesh,x:x0+6,z:z0+6,maxD:radius})
  for(const [batch,mat,distance] of [[blades,grass,37],[weeds,under,31],[feather,frond,31],[spears,greens,22],[flowers,petals,28]] as const){
   if(batch.xyz.length)register(add(batch.geometry(),mat),distance)
  }
  if(chips.length){
   const gravel=new T.InstancedMesh(litter,stones,chips.length)
   chips.forEach(([x,y,z,s],i)=>{
    transform.position.set(x,y+.001,z);transform.scale.set(s,s*.36,s*(.51+r()*.7))
    transform.rotation.set(r()*.23,r()*tau,r()*.32);transform.updateMatrix()
    gravel.setMatrixAt(i,transform.matrix)
    gravel.setColorAt(i,new C(0xdad2c5).multiplyScalar(.34+r()*1.21))
    if(s>.05)shade(x,z,s*1.9,.73)
   })
   gravel.layers.set(1);gravel.receiveShadow=true;scene.add(gravel);register(gravel,24)
  }
 }
 for(let ix=-3;ix<3;ix++)for(let iz=-5;iz<0;iz++)patch(ix*12,iz*12)
 // Lake rushes grow in irregular bands in the shallows.
 const reeds=new Batch(),catkins=new Batch()
 for(let cluster=0;cluster<175;cluster++){
  const center=r()*124-62
  if(Math.abs(center)<3.3||noise(center*.17,7)<.41)continue
  for(let k=0;k<40;k++){
   const x=center+(r()-.5)*2.41,z=shore(x)+r()*1.4-.78,y=height(x,z)
   const origin=new V(x,y-.048,z),a=r()*tau,len=.42+r()*.98
   if(k%7===1){
    const tip=origin.clone().add(offset(a,.15,len))
    reeds.tube([origin,tip],.009,.007,3,new C(0x776c2f))
    catkins.tube([tip,tip.clone().add(offset(a,.019,.165))],.028,.024,5,new C(0x61361e))
   }
   for(let m=0;m<4;m++){
    const dir=offset(a+m*1.7,r()*.42,len*(.35+r()*.48))
    const right=offset(a+m*1.7+1.57,.018,0)
    const mid=origin.clone().addScaledVector(dir,.41);mid.y+=.17
    const idx=reeds.xyz.length/3
    const color=new C(0x9aac47).lerp(new C(0x625f2a),r())
    for(const p of [origin,mid]){
      reeds.point(p.clone().sub(right),0,0,color)
      reeds.point(p.clone().add(right),1,0,color)
    }
    reeds.point(origin.clone().add(dir),.5,1,new C(0xbec35f))
    reeds.join(idx,idx+2);reeds.ids.push(idx+2,idx+3,idx+4)
   }
  }
 }
 add(reeds.geometry(),greens,true);add(catkins.geometry(),greens)
 return (pos:P)=>{
  for(const group of local)group.mesh.visible=Math.hypot(pos.x-group.x,pos.z-group.z)<group.maxD&&pos.y<42
 }
}
