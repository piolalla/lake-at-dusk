import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
type P=T.Vector3
const V=T.Vector3,C=T.Color
const {sin,cos,PI}=Math
type Env={
 scene:T.Scene, map:(name:string)=>T.Texture,
 height:(x:number,z:number)=>number, trail:(z:number)=>number,
 homes:number[][], shade:(x:number,z:number,r:number,amount:number)=>void
}
export function village({scene,map,height,trail,homes,shade}:Env){
 let seed=4763
 const r=()=>{seed=seed*16807%2147483647;return seed/2147483647}
 function instances(g:T.BufferGeometry,mat:T.Material,n:number){
  const mesh=new T.InstancedMesh(g,mat,n)
  mesh.count=0;mesh.receiveShadow=true;mesh.castShadow=true
  scene.add(mesh);return mesh
 }
 const dummy=new T.Object3D(),axis=new V(0,1,0)
 function put(m:T.InstancedMesh,p:P,s:P,c:number,ry=0,rx=0,rz=0){
  dummy.position.copy(p);dummy.scale.copy(s);dummy.rotation.set(rx,ry,rz,'YXZ')
  dummy.updateMatrix()
  m.setMatrixAt(m.count,dummy.matrix)
  m.setColorAt(m.count++,new C(c).multiplyScalar(.7+.49*r()))
 }
 const timber=new T.MeshStandardMaterial({map:map('oak_wood_planks'),roughness:.91})
 const plank=instances(new T.BoxGeometry(1,1,1),timber,512)
 const log=instances(new T.CylinderGeometry(.94,1,1,10),new T.MeshStandardMaterial({map:map('bark_brown_02')}),512)
 const endgrain=instances(new T.CylinderGeometry(.89,.95,1,10),timber,512)
 const iron=instances(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.45,metalness:.25}),220)
 const lights=instances(new T.BoxGeometry(),new T.MeshStandardMaterial({emissive:0xffa64d,emissiveIntensity:2.4}),26)
 // Flowering geraniums and trailing foliage in the balcony boxes.
 const foliage=instances(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),6400)
 const blooms=instances(mergeGeometries(Array.from({length:5},(_,j)=>new T.IcosahedronGeometry(.63,0).translate(.52*cos(j*1.257),.52*sin(j*1.257),r()*.44))),new T.MeshLambertMaterial({emissive:0x280505}),2400)
 const glow=document.createElement('canvas')
 glow.width=glow.height=128
 const ctx=glow.getContext('2d')!,g=ctx.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#ffad49aa');g.addColorStop(.27,'#ff8b3366');g.addColorStop(1,'#ff7c0100')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 const flare=new T.SpriteMaterial({map:new T.CanvasTexture(glow),depthWrite:false,transparent:true,blending:T.AdditiveBlending})
 for(const [id,[x,z,s,yaw]] of homes.entries()){
  const base=height(x,z)+.066,sy=s*(id%3===0?.86:1)
  function toWorld(a:number,b:number,c:number){
   return new V(a*s,b*sy,c*s).applyAxisAngle(axis,yaw).add(new V(x,base,z))
  }
  const box=(m:T.InstancedMesh,a:number,b:number,c:number,w:number,h:number,d:number,color:number,spin=0)=>put(m,toWorld(a,b,c),new V(w*s,h*sy,d*s),color,yaw,0,spin)
  for(const side of [-1,1]){
   for(let i=0;i<3;i++){
    const tableX=i*3.25-3.25
    box(plank,tableX,3.67,side*5.54,1.91,.28,.38,0xbd8e63)
    for(let j=0;j<10;j++){
     const px=tableX+(j-4.5)*.173
     const shade=r()>.5?0x477326:0x2e581d
     const length=2+Math.round(r()**3*5)
     for(let k=0;k<length;k++)box(foliage,px+.07*cos(k*2),3.92-k*.112,side*(5.66+.08*sin(k)+.15),.154,.14,.141,shade,r()*3)
     const tint=(id+i)%3===0?0xef2860:0xf44229
     box(blooms,px,3.974+r()*.217,side*5.72,.084,.081,.082,r()<.89?tint:0xffd0c5,r()*PI)
     if(j%2===0)box(blooms,px,3.77,side*5.94,.076,.078,.08,tint)
    }
   }
  }
  if(id>4)continue
  for(let k=0;k<2;k++){
   const lx=k?1.36:-1.36
   box(iron,lx,1.94,4.37,.068,.078,.54,0x37251e)
   box(iron,lx,1.87,4.62,.24,.083,.24,0x322319)
   box(lights,lx,1.70,4.62,.164,.29,.164,0xffd786)
   box(iron,lx,1.53,4.62,.22,.051,.22,0x231812)
   for(const delta of [-.086,.086])box(iron,lx+delta,1.7,4.71,.018,.31,.022,0x28180d)
   const m=new T.Sprite(flare);m.position.copy(toWorld(lx,1.7,4.78));m.scale.setScalar(1.44*s)
   scene.add(m)
  }
  for(let tier=0;tier<5;tier++)for(let k=0;k<10-tier;k++){
   const a=-3.81+(k+tier/2)*.185,b=.32+tier*.157,depth=5.18+r()*.09
   box(log,a,b,depth-.303,.092,.61,.093,0xdbccb9)
   const index=log.count-1
   dummy.rotation.set(1.57,yaw,0,'YXZ');dummy.updateMatrix();log.setMatrixAt(index,dummy.matrix)
   put(endgrain,toWorld(a,b,depth),new V(.087,.011,.089).multiplyScalar(s),0xffe1a4,yaw,1.571)
  }
  box(plank,-3.04,1.172,4.93,2.24,.097,.93,0xdabf9c)
  for(const a of [-4.12,-1.98])box(plank,a,.66,4.93,.104,1.05,.68,0xc6a47e)
  for(let j=0;j<8;j++)box(plank,0,2.28,4.28+j*.139,9.98,.07,.122,0xc19872)
 }
 const rock=new T.DodecahedronGeometry(1,0)
 const p=rock.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  p.setXYZ(i,Math.tanh(2*x),Math.tanh(1.76*y)+.086*cos(x*4+z),Math.tanh(1.62*z))
 }
 rock.computeVertexNormals()
 const block=instances(rock,new T.MeshStandardMaterial({map:map('mossy_rock'),normalMap:map('mossy_rock_n')}),1000)
 // Dry stone edging along uphill bends and the cottage garden.
 for(const [a,b,side] of [[-8,-17,1],[-24,-30,-1],[-33,-46,1],[-48,-69,1],[-70,-88,-1]]){
  for(let z=a;z>b;z-=.55){
   const x=trail(z)+side*(2.11+.13*sin(z*1.56))
   const h=height(x,z)
   const theta=Math.atan2(trail(z+.5)-trail(z-.5),1)
   const rows=Math.min(3,Math.ceil(Math.min(a-z,z-b)*1.5))
   shade(x,z,.77,.89)
   for(let j=0;j<rows;j++){
    put(block,new V(x+side*j*.047,h-.04+j*.207,z+(j%2)*.199),new V(.237+r()*.085,.166+r()*.048,.42),r()<.5?0xcccac3:0xaba6a1,theta,r()*.24,r()*.19)
   }
  }
 }
 for(let k=0;k<17;k++){
  const z=-22.88-k*.598,x=-11-.065*(z+22)-.57*sin(z*.54)
  const y=height(x,z)
  shade(x,z,.87,.69)
  put(block,new V(x,y-.051,z),new V(.596+r()*.14,.114,.371),0xe4d8c6,.17*sin(z),.098,r()*.08)
 }
 // Split timber gate posts at the cottage turnoff.
 for(const x of [-12.83,-9.33]){
  const y=height(x,-22.72)
  put(plank,new V(x,y+.41,-22.72),new V(.154,1.59,.154),0xe7d5ab)
  put(iron,new V(x,y+1.207,-22.72),new V(.205,.078,.205),0x403a35)
  shade(x,-22.72,.58,.86)
  let prev=new V(x,y,-22.72)
  for(let i=1;i<4;i++){
   const px=x+(x<-11?-1:1)*i*1.67,pz=-22.72+.13*i
   const point=new V(px,height(px,pz),pz)
   put(plank,point.clone().add(new V(0,.48,0)),new V(.096,1.32,.132),0xe6cca2)
   shade(px,pz,.46,.66)
   for(const b of [.46,.94]){
    const delta=point.clone().sub(prev)
    const mid=point.clone().lerp(prev,.5);mid.y+=b
    put(plank,mid,new V(delta.length()+.09,.1,.082),0xb79771,-Math.atan(delta.z/delta.x),0,Math.atan(delta.y/delta.x))
   }
   prev=point
  }
 }
}
