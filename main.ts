/// <reference types="vite/client" />
import * as T from 'three'
import {vegetation} from './vegetation'
import {atmosphere} from './atmosphere'
import {village} from './village'

import {Reflector} from 'three/addons/objects/Reflector.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const files=import.meta.glob<string>(['./assets/*.{jpg,webp}','!./assets/flower_gazania.webp','!./assets/rock_wall_02.jpg'],{eager:true,import:'default'})
const assets=new T.LoadingManager()
// Use only the central shoot within the leaf atlas. The UV rectangle also
// encloses bark and leaves intended for other mesh parts.
function isolateTwig(texture:T.Texture){
 const atlas=document.createElement('canvas')
 atlas.width=atlas.height=1024
 const ctx=atlas.getContext('2d')!
 ctx.drawImage(texture.image as HTMLImageElement,0,0)
 ctx.globalCompositeOperation='destination-in'
 ctx.save();ctx.translate(488,20);ctx.scale(414/265,652/417)
 const shape=new Path2D()
 for(const [x,y,w,h,a] of [[157,56,46,21,-1.2],[91,114,46,22,.48],[186,136,55,28,-.77],[98,203,46,24,.53],[196,246,48,26,-.33],[96,293,46,23,.04],[190,329,47,23,-.32],[97,358,43,20,.19]]){
  shape.moveTo(x+w*cos(a),y+w*sin(a))
  shape.ellipse(x,y,w,h,a,0,2*PI)
 }
 shape.moveTo(120,90);shape.lineTo(128,90);shape.lineTo(158,417);shape.lineTo(149,417);shape.closePath()
 ctx.fill(shape);ctx.restore()
 texture.image=atlas;texture.needsUpdate=true
}
const loaded=new Map<string,T.Texture>()
function surface(id:string){
 if(loaded.has(id))return loaded.get(id)!

 const m=new T.TextureLoader(assets).load(files['./assets/'+id+'.jpg']||files['./assets/'+id+'.webp'])
 m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;m.colorSpace=id.endsWith('_n')?T.NoColorSpace:T.SRGBColorSpace
 loaded.set(id,m)
 return m
}
const panorama=surface('sky'),stone=surface('rock_face_03'),turf=surface('leafy_grass'),gravel=surface('gravel_road'),oak=surface('oak_wood_planks'),slates=surface('roof_slates_02')
const scene=new T.Scene(), cam=new T.PerspectiveCamera(47,1,.13,9000), renderer=new T.WebGLRenderer({antialias:true})
const canvas=renderer.domElement
document.body.append(canvas)
renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
renderer.shadowMap.type=T.PCFSoftShadowMap
scene.fog=new T.FogExp2(0xf9d4c1,.00106)
let seed=668
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const {sin,cos,abs,exp,PI,max,min,floor}=Math,clamp=T.MathUtils.clamp
const V=T.Vector3,C=T.Color
const sun=new T.DirectionalLight(0xffe7b7,3.44)
sun.position.set(171,144,-74);sun.target.position.set(0,0,-29);scene.add(sun.target)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-70,right:70,top:64,bottom:-64,far:540})
sun.shadow.mapSize.set(3072,3072);sun.shadow.normalBias=.026;sun.shadow.bias=-.00005
scene.add(sun,new T.HemisphereLight(0xe4f0ff,0xdfc8a6,1.59))
const bounce=new T.DirectionalLight(0xffe2cd,.69)
bounce.position.set(-14,17,26);scene.add(bounce)
cam.layers.enable(1)
const time={value:0}
const noiseGL=`
uniform float t;
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){
 vec2 a=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),mix(hash(a+vec2(0,1)),hash(a+1.),u.x),u.y);}
float fb(vec2 p){float v=0.,a=.52;for(int i=0;i<6;i++){v+=a*n(p);p=mat2(1.8,1.,-1.,1.8)*p;a*=.5;}return v;}
`
const endGL=`
#include <colorspace_fragment>
}`
const sky=new T.Mesh(new T.SphereGeometry(6800,40,28),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{t:time,skyMap:{value:panorama}},
 vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
 fragmentShader:noiseGL+`varying vec3 ray;uniform sampler2D skyMap;void main(){
 vec3 d=normalize(ray);
 float h=asin(clamp(d.y,-1.,1.));
 float angle=atan(d.x,-d.z);
 float r=length(d-normalize(vec3(.395,.354,-1)));
 float elev=max(.005,h-.287*smoothstep(-.24,.29,h)*(1.-smoothstep(.64,1.57,h)));
 vec3 bg=texture2D(skyMap,vec2(.579+angle/6.28318+t*.00008,.5+elev/3.14159)).rgb;
 bg=mix(bg*vec3(1.16,.88,.99),vec3(.98,.57,.46),.48*(1.-smoothstep(.13,.52,h)));
 bg+=vec3(1.,.75,.47)*(.36*exp(-6.*r)+.75*exp(-27.*r)+1.6*(1.-smoothstep(.014,.018,r)));
 gl_FragColor=vec4(bg,1.);`+endGL}))
sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky)
const lake=new Reflector(new T.PlaneGeometry(5400,5400),{textureWidth:896,textureHeight:512,multisample:0,shader:{
 uniforms:{tDiffuse:{value:null},color:{value:null},textureMatrix:{value:null},t:time},
 vertexShader:`uniform mat4 textureMatrix;varying vec4 uvw;varying vec3 wp;void main(){
 uvw=textureMatrix*vec4(position,1.);wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
 fragmentShader:noiseGL+`varying vec4 uvw;varying vec3 wp;uniform sampler2D tDiffuse;uniform vec3 color;
 void main(){
 vec3 v=normalize(cameraPosition-wp);
 vec2 p=wp.xz;
 float dist=length(cameraPosition-wp);
 float swell=fb(p*.32+vec2(t*.26,t*.33))-.5;
 vec2 wave=p*vec2(2.15,6.2)+swell*2.;
 float a=n(wave+vec2(t*.86,t*1.4))-.5;
 float b=n(wave.yx*1.78+vec2(-t*1.3,t*.34))-.5;
 float small=n(wave*2.78+vec2(t*2.02,t*1.29))-.5;
 float w=swell*.38+a*.345+b*.218+small*.084;
 w*=mix(.77,1.14,n(p*.061+vec2(.0,t*.08)));
 float shore=sin(p.x*.046)*4.+sin(p.x*.14)*1.2;
 float bank=smoothstep(.12,6.,p.y-shore);
 vec2 u=uvw.xy/uvw.w+vec2((b*.014+swell*.05),w*.205);
 vec3 c=texture2D(tDiffuse,clamp(u,.002,.998)).rgb;
 float fr=.06+.61*pow(clamp(1.-v.y+.19*w,0.,1.),4.);
 c=mix(mix(vec3(.087,.254,.186),vec3(.006,.207,.22),bank)*(.93+w*1.68),c,fr);
 vec3 reflected=reflect(-v,normalize(vec3(.085*b,1.,.42*w)));
 vec3 light=normalize(vec3(.395,.354,-1));
 float sparkle=pow(max(dot(light,reflected),0.),425.);
 float glow=exp(-abs(v.x+.36+w*.25)*12.);
 c+=vec3(1.,.73,.46)*(glow*.14+sparkle*3.5+glow*smoothstep(.225,.38,w)*1.4);
 c+=vec3(.34,.4,.46)*smoothstep(.215,.36,w);
 c+=vec3(.57,.82,.78)*(1.-smoothstep(.02,.38,abs(p.y-shore-.26-.21*sin(t*2.+swell))))*smoothstep(.21,.68,n(p*12.+t*.2));
  gl_FragColor=vec4(c,1.);`+endGL
}})
lake.rotateX(-PI/2);scene.add(lake)
const noiseTable=Float32Array.from({length:65536},rand)
function noise(x:number,y:number){
 let a=floor(x),b=floor(y),u=x-a,v=y-b
 u=u*u*(3-2*u);v=v*v*(3-2*v)
 const g=(i:number)=>(1-u)*noiseTable[i&65535]+u*noiseTable[(i+1)&65535]
 return g(a+257*b)*(1-v)+g(a+257*(b+1))*v
}
function fb(x:number,y:number){
 let a=.55,s=0
 for(let i=0;i<6;i++){s+=a*noise(x,y);a*=.5;x=x*2.05+42;y=y*2.03}
 return s
}
function paint(g:T.BufferGeometry,fn:(x:number,z:number,i:number)=>[number,T.Color]){
 const pos=g.attributes.position,cols=[]
 for(let i=0;i<pos.count;i++){
 const [y,c]=fn(pos.getX(i),pos.getZ(i),i);pos.setY(i,y);cols.push(c.r,c.g,c.b)}
 g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals()
}
for(let j=0;j<3;j++){
 const radius=810+j*780
 const g=new T.PlaneGeometry(1,1,1160,72),p=g.attributes.position
 for(let i=0;i<p.count;i++){
 const a=p.getX(i)*PI*2,r=radius*(1.38-p.getY(i)*1.42)
 p.setXYZ(i,r*sin(a),a,-r*cos(a))}
 paint(g,(x,z,i)=>{
 const a=p.getY(i),q=Math.hypot(x,z)/radius
 const serration=fb(51*sin(a)+j*4,51*cos(a))
 const ridge=.058+.046*j+.197*fb(7*sin(a)+j*62,7*cos(a))-.075*cos(5*a-1.75)+.034*(serration-.5)
 const f=fb(x/140,z/140)
 const y=radius*(ridge-abs(q-1)*.73+(f-.5)*.105+.025*(fb(x/32,z/32)-.5))
 const c=new C([0x55596c,0x71637c,0x9e8597][j]).multiplyScalar(.6+f)
 c.lerp(new C(0xffdccc),clamp((y/radius+f*.14-.406)*25,0,1))
 return [y,c]})
 const rock=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,fog:false})
 rock.onBeforeCompile=shader=>{
 shader.uniforms.rockMap={value:stone}
 shader.vertexShader='varying vec3 peak;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n peak=position;')
 shader.fragmentShader='uniform sampler2D rockMap;varying vec3 peak;\n'+noiseGL+shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 vec2 st=vec2(peak.x+peak.z*.42+peak.y*.42,peak.y*.46)/33.;
 float ridge=fb(st+fb(st*1.8));
 float strata=texture2D(rockMap,st*.19).g;
 float snow=smoothstep(.265,.316,peak.y/length(peak.xz)+.2*(ridge-.45)+.18*(strata-.18));
 diffuseColor.rgb=mix(diffuseColor.rgb*(.42+strata*2.8),vec3(.99,.825,.79),snow); `)
 shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
 float haze=clamp(.66-peak.y*.00084+length(peak.xz)*.000083,.21,.76);
 outgoingLight=mix(outgoingLight,vec3(.67,.434,.424),haze*.72);
 #include <opaque_fragment>`)
 }
 const m=new T.Mesh(g,rock)
 scene.add(m)
}
const shore=(x:number)=>sin(x*.046)*4+sin(x*.14)*1.2
const homes=[[-30,-29,1.15,.86],[-11,-38,1,-.13],[14,-32,1.06,-.48],[29,-28,.76,1.25],[59,-82,.99,.2],[79,-85,.62,1.15],[117,-51,.95,-.51],[-112,-29,.77,.1],[135,-122,.8,0],[-47,-49,.62,.27]]
function terrain(x:number,z:number){
 const d=shore(x)-z
 if(d<0)return max(-24,d*.56)
 return d*(.11+.095*min(1,d/90))+min(d,82)*(.076*sin(x*.049+d*.02)+.052*cos(x*.081-d*.06))+max(0,d-95)*(.093*sin(x*.018)*(1-T.MathUtils.smoothstep(d,270,450))+.56*(fb(x*.005+21,d*.006)-.5)*T.MathUtils.smoothstep(d,262,448))+(fb(x*.046,z*.046)-.4)*min(6,d*.35)+min(1,d*.28)
}
const bases=homes.map(([x,z])=>terrain(x,z))
function sculpt(x:number,z:number){
 const h=terrain(x,z)-.77*Math.exp(-((x+6)**2/18+(z+18)**2/38))
 if(z>0||z<-140||abs(x)>159)return h
 for(let i=0;i<homes.length;i++){
 const [cx,cz,s]=homes[i]
 const d=Math.hypot(cx-x,cz-z)/s
 if(d<11.8)return T.MathUtils.lerp(bases[i],h,T.MathUtils.smoothstep(d,4.6,11.8))
 }
 return h
}
const trail=(z:number)=>6*sin(z*.09)+max(0,-z-40)*.44
const road=(x:number)=>-19+3*sin(x*.08)
function lane(x:number,z:number){
 const main=min(abs(z-road(x)),abs(x-trail(z)))
 const spur=Math.hypot(x+11+.065*(z+22)+.57*sin(z*.54),max(0,z+21,-34-z))+.64
 return min(main,spur)
}
const pathDist=lane
// Use a dense grid near the paths and coarser cells on the far hills.
function axisGrid(bounds:number[],steps:number[]){
 const result=[bounds[0]]
 steps.forEach((step,i)=>{for(let p=bounds[i]+step;p<=bounds[i+1];p+=step)result.push(p)})
 return result
}
const gridX=axisGrid([-472,-80,-40,40,80,472],[3.5,1,.4,1,3.5])
const gridZ=axisGrid([-630,-78,-54,6,30],[3,1,.375,1])
const ground=new T.PlaneGeometry(1,1,gridX.length-1,gridZ.length-1).rotateX(-PI/2)
const field=ground.attributes.position
for(let i=0;i<field.count;i++)field.setXYZ(i,gridX[i%gridX.length],0,gridZ[floor(i/gridX.length)])
paint(ground,(x,z)=>{
 const y=sculpt(x,z),v=fb(x*.08,z*.08)
 const c=new C(0x426329).lerp(new C(0xa3be59),v).multiplyScalar(.83+.37*noise(x*3,z*3))
 if(y<1)c.lerp(new C(0x8e8169),clamp(1-y,0,1))
 return [y,c]})
function cell(grid:number[],v:number){
 let a=0,b=grid.length-1
 while(b-a>1){const m=(a+b)>>1;if(grid[m]>v)b=m;else a=m}
 return a
}
// Match the actual triangle plane, so tiny stones, roots and grass stay grounded.
function height(x:number,z:number){
 if(z>30||z<-630||abs(x)>472)return sculpt(x,z)
 const a=cell(gridX,x),b=cell(gridZ,z),w=gridX.length,j=a+b*w
 const u=(x-gridX[a])/(gridX[a+1]-gridX[a]),v=(z-gridZ[b])/(gridZ[b+1]-gridZ[b])
 const h=(i:number)=>field.getY(j+i)
 return u+v<1 ? h(0)*(1-u-v)+u*h(1)+v*h(w) : h(w+1)*(u+v-1)+(1-u)*h(w)+(1-v)*h(1)
}
// Bake soft contact shadows underneath props once, shared by all camera angles.
const aoCanvas=document.createElement('canvas')
aoCanvas.width=aoCanvas.height=2048
const ao=aoCanvas.getContext('2d')!
ao.fillStyle='white';ao.fillRect(0,0,2048,2048)
const spot=document.createElement('canvas');spot.width=spot.height=128
const ctx=spot.getContext('2d')!,gradient=ctx.createRadialGradient(64,64,1,64,64,64)
gradient.addColorStop(0,'black');gradient.addColorStop(.44,'rgba(0,0,0,.51)');gradient.addColorStop(1,'transparent')
ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
function shade(x:number,z:number,r:number,amount:number){
 if(abs(x)>63||z<-108)return
 ao.globalAlpha=amount;ao.drawImage(spot,(x+64-r)*16,(z+111-r)*16,r*32,r*32)
}
const occlusion=new T.CanvasTexture(aoCanvas)
occlusion.flipY=false
for(const [x,z,s] of homes)shade(x,z,10*s,.96)
for(const file of ['stony_dirt_path','stony_dirt_path_n','grass_ground','grass_ground_n','forest_leaves_03'])surface(file)
const grassMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:1})
grassMaterial.onBeforeCompile=shader=>{
 shader.uniforms.cliffs={value:stone}
 shader.uniforms.meadow={value:turf}
 shader.uniforms.dirt={value:gravel}
 Object.assign(shader.uniforms,{
  tracks:{value:surface('stony_dirt_path')},pathNormal:{value:surface('stony_dirt_path_n')},
  mixedGrass:{value:surface('grass_ground')},grassNormal:{value:surface('grass_ground_n')},
  decay:{value:surface('forest_leaves_03')},contact:{value:occlusion}
 })
 shader.vertexShader='varying vec3 field;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n field=position;')
 shader.fragmentShader='varying vec3 field;uniform sampler2D meadow,dirt,cliffs,tracks,pathNormal,mixedGrass,grassNormal,decay,contact;\n'+noiseGL+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 vec2 q=field.xz;
 float trail=6.*sin(q.y*.09)+max(0.,-q.y-40.)*.44;
 float d=min(abs(q.y+19.-3.*sin(q.x*.08)),abs(q.x-trail));
 d=min(d,length(vec2(q.x+11.+.065*(q.y+22.)+.57*sin(q.y*.54),max(0.,max(q.y+21.,-34.-q.y))))+.64);
 float mottle=n(q*.44)+.57*n(q*2.6);
 float edge=d+.56*(mottle-.69)+.27*(n(q*12.)-.5);
 float lane=1.-smoothstep(1.14,1.76,edge);
 float rut=1.-smoothstep(.13,.43,abs(d-.72+.11*mottle));
 float wetness=lane*smoothstep(.44,.81,n(.85*q)+rut*.27)*.8;
 vec2 trackUV=q*.35;
 vec3 meadowGrain=texture2D(mixedGrass,q*.184).rgb;
 vec3 grass=texture2D(meadow,q*.44).rgb;
 vec3 path=texture2D(dirt,q*.37).rgb;
 vec3 pebbles=texture2D(tracks,trackUV).rgb;
 vec3 leafMatter=texture2D(decay,q*.38).rgb;
 vec2 aoUV=(q+vec2(64.,111.))/128.;
 float base=texture2D(contact,aoUV).r;
 float ao=mix(1.,base,smoothstep(.0,.055,min(min(aoUV.x,1.-aoUV.x),min(aoUV.y,1.-aoUV.y))));
 vec3 sod=diffuseColor.rgb*clamp(.24+grass.g*1.97+meadowGrain.g*2.45,.31,1.55)*(.77+.54*n(q*.22));
 sod=mix(sod,leafMatter*1.3,smoothstep(.42,.87,(1.-ao)+.21*mottle));
 path=mix(path,pebbles,.53+.3*n(q*1.1))*vec3(1.9,2.53,2.84)*(.88+.34*n(q*4.))*(1.-.31*wetness);
 diffuseColor.rgb=mix(sod,path,lane)*mix(vec3(.29,.31,.31),vec3(1.),ao);
 diffuseColor.rgb=mix(pebbles*vec3(1.1,1.27,1.6)*ao,diffuseColor.rgb,smoothstep(.27,1.22,field.y+.21*mottle));
 float altitude=field.y+24.*(n(q*.041)-.5);
 vec3 granite=texture2D(cliffs,q*.027).rgb;
 granite=mix(granite*vec3(.55,.7,.93),vec3(.9,.77,.72),smoothstep(142.,182.,altitude+granite.r*35.));
 diffuseColor.rgb=mix(diffuseColor.rgb,granite,smoothstep(71.,108.,altitude));
 
 `)
 shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
 vec3 texN=mix(texture2D(grassNormal,q*.184).xyz,texture2D(pathNormal,trackUV).xyz,lane)*2.-1.;
 vec3 tilt=mat3(viewMatrix)*vec3(texN.x,0.,-texN.y);
 normal=normalize(normal+tilt*(.54+lane*.36)*(1.-wetness*.68));
 roughnessFactor=mix(.93,.19,wetness);
 `).replace('#include <opaque_fragment>',`
 outgoingLight+=vec3(.078,.13,.165)*wetness*wetness*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.7);
 #include <opaque_fragment>`)
}
const grassland=new T.Mesh(ground,grassMaterial)
grassland.receiveShadow=true;scene.add(grassland)
const parts:T.BufferGeometry[]=[],roofs:T.BufferGeometry[]=[],beams:T.BufferGeometry[]=[]
function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,rz=0){
 const g=new T.BoxGeometry(w,h,d).rotateX(rx).rotateZ(rz).translate(x,y,z)
 const a=new C(c).multiplyScalar(c===0xffb554||c===0xffc077?2.23:1),arr=[]
 for(let i=0;i<24;i++)arr.push(a.r,a.g,a.b)
 g.setAttribute('color',new T.Float32BufferAttribute(arr,3));if(c===0x392533){roofs.push(g);g.deleteAttribute('color')}
 else if((c===wood||c===0x986642||c===0x906343||c===0x916144||c===0x684232)&&w>1){
 const uv=g.attributes.uv
 for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*w*.25,uv.getY(k)*h*.24+y*.24)
 beams.push(g)
 }else parts.push(g)
}
const wood=0x6d4934
box(0,-.72,0,10,6.4,8,0xeacda5)
box(0,4,0,10,3.2,8,wood)
box(0,1.923,4.46,1.77,.132,.15,wood)
for(let i=0;i<30;i++)box(0,2.55+i*.19,0,min(10.08,(30-i)*.362),.178,8.06,[0x986642,0x906343,0x916144][i%3])
for(const s of [-1,1]){
 box(s*3,6.78,0,6.86,.34,10,0x392533,0,-s*.48)
 for(let k=0;k<16;k++)box(s*(.12+k*.38),8.53-(.12+k*.38)*.52,0,.09,.06,10,0x956258,0,-s*.48)
 for(const x of [-3.25,0,3.25])for(const y of [1.28,4.15]){
 box(x,y,s*4.09,1.54,1.62,.13,0xc8b99d)
 box(x,y,s*4.18,1.26,1.38,.06,0xffb554)
 for(const dx of [-1.12,1.12]){
  box(x+dx,y,s*4.13,.56,1.58,.1,0x2f473a)
  for(let j=-5;j<6;j++)box(x+dx,y+j*.11,s*4.199,.449,.075,.045,0x566958,s*.38)
  for(const rail of [-.65,.65])box(x+dx,y+rail,s*4.233,.54,.046,.054,0x292724)
 }
 box(x,y-.823,s*4.209,1.77,.112,.35,0xa7957c)
 box(x,y+.834,s*4.122,1.68,.086,.24,0x845039)
 box(x,y,s*4.23,.08,1.4,.06,wood);box(x,y,s*4.23,1.33,.08,.06,wood)
 box(s*5.06,y,x*.74,.14,1.45,1.14,wood);box(s*5.15,y,x*.74,.05,1.22,.97,0xffc077)
 }
 box(0,2.65,s*4.68,10.8,.24,1.58,wood)
 box(0,3.67,s*5.4,10.8,.15,.15,wood)
 for(let k=-20;k<=20;k++){
  box(k*.26,3.12,s*5.4,.139,.94,.09,0x684232)
  for(const v of [2.85,3.42])box(k*.26,v,s*5.4,.203,.19,.119,0x946547)
 }
 box(0,2.93,s*5.396,10.65,.054,.112,wood)
 box(0,3.52,s*5.396,10.65,.043,.126,wood)
 box(0,2.48,s*5.38,10.85,.07,.21,0x956854)
 for(const x of [-4.8,4.8])box(x,.66,s*5.25,.24,9.75,.24,wood)
}
for(const s of [-1,1]){
 for(let j=0;j<9;j++)box(-4.4+j*1.1,5.41,s*4.52,.152,.205,.96,wood)
 box(0,6.37,s*4.095,1.48,1.23,.13,0xdccbbb)
 box(0,6.37,s*4.18,1.31,1.09,.06,0x4f5864)
 box(0,6.37,s*4.23,.07,1.12,.06,wood)
 box(0,6.37,s*4.23,1.33,.07,.06,wood)
 for(const face of [-1,1]){
  box(s*2.61,6.652,face*4.15,5.89,.242,.225,0x9d7751,0,-s*.48)
  box(s*2.61,6.581,face*4.268,5.89,.063,.027,0x60412b,0,-s*.48)
  box(s*1.36,6.41,face*4.12,.139,1.98,.161,0x936442)
 }
 box(0,5.2,s*4.25,10.25,.17,.43,wood)
 for(const dx of [-3.25,0,3.25]){
 box(dx,3.64,s*5.48,1.67,.19,.3,wood)
 
 }
 box(s*6.05,5.28,0,.145,.15,10.24,0x403636)
}
box(.59,1.15,4.432,.15,.056,.122,0xe2b984)
for(let i=0;i<3;i++)box(0,.024-i*.116,4.7+i*.37,2.36,.28,.47,0x897568)
box(2.6,9.04,-2,1.13,.15,1.15,0x463937)
box(0,1.19,4.32,1.71,2.46,.14,wood)
for(const sign of [-1,1]){
 box(sign*.785,1.19,4.415,.127,2.44,.082,0x54321d)
 box(sign*.365,1.3,4.409,.61,1.79,.056,0x95704b)
 for(let i=0;i<7;i++)box(sign*.365,1.20+i*.126,4.447,.55,.102,.023,0x795132)
 box(sign*.365,.74,4.46,.547,.615,.06,0x543d2e)
 box(sign*.365,.74,4.5,.461,.522,.017,0x845b40)
 box(sign*4.31,2.025,5.24,.16,1.42,.185,wood,0,sign*.8)
 for(const y of [.47,2.02])box(sign*.621,y,4.493,.34,.086,.042,0x261d18)
}
box(.59,1.15,4.53,.154,.058,.081,0xc1a572)
for(const s of [-1,1]){
 box(0,8.432,0,.27,.16,10.29,0x74574a)
 box(s*3,6.82,5.05,6.88,.271,.124,wood,0,-s*.48)
 box(s*3,6.7,5.129,6.9,.068,.065,0xb58d64,0,-s*.48)
 box(s*5.81,5.101,0,.21,.16,10.16,0x524c45)
 box(s*5.15,2.53,3.83,.12,5.32,.121,0x534d46)
 for(let y=1;y<5;y++)box(s*5.15,y,3.83,.164,.053,.168,0x332c26)
 box(s*5.48,5.16,3.83,.8,.12,.12,0x534d46)
}
box(2.6,7.45,-2,.94,3.13,.95,0xb49886)
const chalet=mergeGeometries(parts),timber=mergeGeometries(beams),roof=mergeGeometries(roofs)
slates.repeat.set(3,3);surface("roof_slates_02_n").repeat.set(3,3)
let houseID=0
for(const [x,z,s,r] of homes){
 const m=new T.Group()
 const tone=[0xb1a097,0x797674,0xb58a71,0x786465][houseID++%4]
 const walls=new T.MeshStandardMaterial({vertexColors:true})
 const boards=new T.MeshStandardMaterial({vertexColors:true,map:oak,normalMap:surface("oak_wood_planks_n"),color:new C(0xe6eeff).multiplyScalar(3.38)})
 boards.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 board;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n board=position;')
  shader.fragmentShader='varying vec3 board;\n'+noiseGL+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float stripe=fb(vec2(board.x*1.7,board.y*22.));
  float eave=clamp(8.06-board.y-abs(board.x)*.53,0.,1.);
  diffuseColor.rgb*=(.58+stripe*.87)*(.38+.62*eave)*(.58+.42*smoothstep(.0,.62,board.y));
  `)
 }
 walls.onBeforeCompile=shader=>{
 shader.vertexShader='varying vec3 localBoard;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localBoard=position;')
 shader.fragmentShader='varying vec3 localBoard;\n'+noiseGL+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 if(vColor.r>1.2){
 float curtains=smoothstep(.2,.26,abs(fract(vUv.x)-.5));
 float gleam=.24+.36*vUv.y+.13*sin(vUv.x*68.)*curtains;
 gleam*=.5+.65*n(floor(localBoard.xz*.4));
 diffuseColor.rgb*=gleam;
 diffuseColor.rgb+=vec3(.19,.24,.34)*pow(vUv.y,3.);
 }else{
 float weather=fb((localBoard.xy+vec2(localBoard.z,0.))*vec2(6.6,1.3));
 float seal=.47+.53*smoothstep(.0,.91,localBoard.y+.2*weather);
 diffuseColor.rgb*=(.81+.31*n(vUv*235.))*(.66+.54*weather)*seal;
 if(localBoard.y<2.5) diffuseColor.rgb*=.55+.45*smoothstep(.0,.91,2.5-localBoard.y);
 }
 `)
 shader.defines={...shader.defines,USE_UV:1}
 }
 m.add(new T.Mesh(chalet,walls),
 new T.Mesh(timber,boards),
 new T.Mesh(roof,new T.MeshStandardMaterial({map:slates,color:new C(tone).multiplyScalar(1.34),normalMap:surface("roof_slates_02_n")})))
 for(const child of m.children)child.castShadow=child.receiveShadow=true
 m.position.set(x,height(x,z)+.066,z);m.scale.set(s,s*(houseID%3===1?.86:1),s);m.rotation.y=r;m.castShadow=m.receiveShadow=true;scene.add(m)
}
function texture(size:number,draw:(ctx:CanvasRenderingContext2D)=>void){
 const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d')!)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map
}
const pine=texture(512,c=>{
 c.fillStyle='#63443a';c.fillRect(251,72,10,440)
 for(let i=0;i<225;i++){
 const y=465-i*2.03,s=(rand()<.5?-1:1),l=(.31+.69*rand())*(y*.335+3)
 const shade=rand()*52+36
 c.strokeStyle='rgb('+shade+','+(shade+25)+','+(shade+6)+')'
 c.beginPath()
 for(let j=0;j<90;j++){
 const a=rand(),x=256+s*l*a,b=y+l*(a*.47-a*a*.17)
 c.moveTo(x,b);c.lineTo(x+s*rand()*l*.2,b+(rand()-.38)*l*(1-a*.74)*.43)
 }
 c.lineWidth=1.5+l*.017;c.stroke()
 }
})
const treeGeo=mergeGeometries([0,1,2].map(i=>new T.PlaneGeometry(1,1).translate(0,.5,0).rotateY(i*PI/3)))
const mat=new T.MeshLambertMaterial({map:pine,alphaTest:.44,side:T.DoubleSide})
const trees=new T.InstancedMesh(treeGeo,mat,13000),o=new T.Object3D()
// Irregular crowns with branch-level shadows and warm tips.
function crown(){
 return texture(512,c=>{
 c.strokeStyle='#403731'
 c.lineWidth=13;c.beginPath();c.moveTo(255,512);c.lineTo(262,220);c.stroke()
 const clusters=[]
 for(let i=0;i<83;i++){
 const a=rand()*6.28,r=Math.sqrt(rand()),x=255+r*(136+36*sin(a*5+.8))*cos(a),y=223+r*(149+24*cos(3*a))*sin(a)
 const size=20+rand()*38
 c.lineWidth=2+rand()*3
 c.beginPath();c.moveTo(256,420-rand()*80);c.quadraticCurveTo(.47*x+135,y+129,x,y);c.stroke()
 clusters.push({x,y,size,r})
 }
 clusters.sort((a,b)=>b.r-a.r)
 for(const {x,y,size,r} of clusters){
 const base=31+39*rand()+(x-y)*.11+10*(1-r)
 for(let k=0;k<42;k++){
 const a=rand()*6.28,rad=Math.sqrt(rand())*size,xx=x+rad*cos(a),yy=y+rad*sin(a)
 const value=base+(xx-x-yy+y)*.39+rand()*16
 for(let j=0;j<21;j++){
 const tone=value*(.51+rand()*.95)
 c.fillStyle='rgb('+tone+','+tone*1.26+','+tone*.74+')'
 c.fillRect(xx+(rand()-.5)*26,yy+(rand()-.5)*22,2+rand()*5,2+rand()*4)
 }
 }
 }
 })
}
const deciduous=[crown(),crown(),crown()].map(map=>new T.InstancedMesh(treeGeo,new T.MeshBasicMaterial({map,alphaTest:.48,side:T.DoubleSide}),5200))
for(const trees of deciduous){
 trees.count=0;trees.castShadow=true;scene.add(trees)
}
function plant(x:number,z:number,h:number){
 const tree=deciduous[floor(rand()*3)],k=tree.count++
 o.position.set(x,height(x,z)-.38,z);shade(x,z,h*.43,.44)
 const w=h*(.74+rand()*.64)
 o.scale.set(w,h,w);o.rotation.y=rand()*PI;o.updateMatrix()
 tree.setMatrixAt(k,o.matrix)
 const tint=rand()
 tree.setColorAt(k,new C(tint<.11?0xffbb59:tint<.34?0xffe19a:0xd9ecf5).multiplyScalar(.47+rand()*.53))
}
let count=0
function clear(x:number,z:number){return pathDist(x,z)>2.4&&homes.every(([a,b,s])=>Math.hypot(x-a,z-b)>9*s)}
for(let i=0;i<16000;i++){
 const x=(rand()-.5)*650,z=-rand()*328,y=height(x,z)
 const dense=z<-130+30*sin(.039*x)||x<-48+12*cos(z*.07)&&z<-25||x>44&&x<99&&z<-10&&z>-63+18*sin(x*.09)||abs(x)>140
 if(y<.45||!clear(x,z)||(!dense&&rand()>(y<2&&abs(x)>14?.24:.026))||count>=13000)continue
 if((abs(x)<39&&z>-49)|| (z<-44&&abs(x-trail(z))<5))continue
 const h=(5+rand()*12)*(dense?1:y<2?.38:.69)
 if(rand()<(z<-143?.28:.73)){plant(x,z,h);continue}
 shade(x,z,h*.4,.55);o.position.set(x,y-1,z);o.scale.set(h*.82,h,h*.82);o.rotation.y=rand()*PI;o.updateMatrix()
 trees.setMatrixAt(count,o.matrix);trees.setColorAt(count++,new C(rand()<.14?0xffcf66:0xdefffa).multiplyScalar(.52+rand()*.72))
}
for(let i=0;i<410;i++){
 const x=rand()*353-175,z=shore(x)-rand()*4-1.3
 if(abs(x)>42&&clear(x,z)&&noise(x*.11,4)>.26)plant(x,z,1.2+rand()*3.64)
}
trees.count=count;trees.castShadow=trees.receiveShadow=true;scene.add(trees)
const rocks=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({map:surface("mossy_rock"),normalMap:surface("mossy_rock_n"),roughness:.87}),1900)
rocks.count=0;for(let i=0;i<1900;i++){
 const x=rand()*420-210,z=i<1100?shore(x)-rand()*2:-rand()*130,s=i<1100?.15+rand()*.54:.09+rand()**6*1.4
 if(pathDist(x,z)<1.94||abs(x)<7&&z>-8)continue
 shade(x,z,s*1.68,.9)
 o.position.set(x,height(x,z)-.11*s,z);o.scale.set(s,s*.74,s*.88);o.rotation.set(rand(),rand(),rand());o.updateMatrix()
 rocks.setMatrixAt(rocks.count,o.matrix);rocks.setColorAt(rocks.count++,new C(0xf6f9ff).multiplyScalar(.5+rand()))
}
rocks.castShadow=rocks.receiveShadow=true;scene.add(rocks)
// Post-and-rail fences follow the contours without blocking the central path.
const rails:T.BufferGeometry[]=[]
for(const [start,end] of [[-67,-38],[-23,-11],[7,32],[48,81]]){
 let prev: T.Vector3 | undefined
 for(let x=start;x<=end;x+=2.65){
 const z=road(x)+3.42+.25*sin(x*.41)
 const point=new V(x,height(x,z),z);shade(x,z,.64,.81)
 rails.push(new T.BoxGeometry(.135,1.6,.145).translate(x,point.y+.46,z))
 if(prev){
 const delta=point.clone().sub(prev),length=delta.length(),mid=point.clone().lerp(prev,.5)
 for(const y of [.6,1.02]){
 const g=new T.BoxGeometry(length+.12,.108,.092)
 g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(1,0,0),delta.clone().normalize()))
 rails.push(g.translate(mid.x,mid.y+y,mid.z))
 }}
 prev=point
 }
}
const fence=new T.Mesh(mergeGeometries(rails),new T.MeshStandardMaterial({color:0xaca397,map:oak}))
fence.castShadow=fence.receiveShadow=true;scene.add(fence)
const leaf=new T.BufferGeometry()
leaf.setAttribute('position',new T.Float32BufferAttribute([-.027,0,0,.027,0,0,.078,1,0],3))
leaf.computeVertexNormals()
const blades=new T.InstancedMesh(mergeGeometries([0,1,2,3].map(a=>leaf.clone().rotateY(1.67*a).translate(sin(a)*.09,0,cos(a)*.08))),new T.MeshLambertMaterial(),57000)
count=0
for(let i=0;i<57000;i++){
 const x=rand()*154-77,z=-rand()*76,y=height(x,z)
 if((abs(x)<36&&z>-60)||y<.7||pathDist(x,z)<1.57||homes.some(([hx,hz])=>abs(hx-x)<1.3&&abs(hz-z)<7))continue
 o.position.set(x,y-.12,z);o.scale.set(1,.24+rand()*.36,1);o.rotation.set(rand()*.48,rand()*6,rand()-.5);o.updateMatrix()
 blades.setMatrixAt(count,o.matrix);blades.setColorAt(count++,new C(rand()<.021?0xffdfac:0x8caa46).multiplyScalar(.45+rand()))
}
blades.count=count;blades.material.side=T.DoubleSide;blades.receiveShadow=true;scene.add(blades)
village({scene,map:surface,height,trail,homes,shade})
const updateDetail=vegetation({scene,map:surface,height,pathDist,noise,shore,trail,road,homes,time,shade})
for(const m of [mat,...deciduous.map(t=>t.material),blades.material]){
 m.onBeforeCompile=shader=>{
 shader.uniforms.t=time
 shader.vertexShader='uniform float t;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.x+=position.y*position.y*.14*sin(t*1.8+instanceMatrix[3].x*.45+instanceMatrix[3].z)*'+(m===blades.material?'1.':'0.08')+';')
 }
}
const mist=texture(256,c=>{
 const img=c.createImageData(256,256)
 for(let i=0;i<65536;i++){
 const x=(i%256-128)/128,y=(floor(i/256)-128)/128
 const a=max(0,1-x*x-y*y)
 img.data.set([255,245,242,255*a*a*clamp((fb(x*3,y*1.7)-.24)*3,0,1)],i*4)
 }
 c.putImageData(img,0,0)
})
const clouds:T.Sprite[]=[]
for(let i=0;i<255;i++){
 const near=i<34,w=near?110+rand()*130:165+rand()*270
 const m=new T.Sprite(new T.SpriteMaterial({map:mist,transparent:true,depthWrite:false,fog:false,color:i%4?0xffdcca:0xe1ccdf,opacity:near?.39:.63}))
 m.scale.set(w,w*(near?.18:.27),1)
 m.position.set((rand()-.5)*(near?720:2300),near?38+rand()*28:79+rand()*38,near?-105-rand()*175:rand()*1800-900)
 if(!near&&m.position.z>-225&&abs(m.position.x)<390)m.position.z-=760;clouds.push(m);scene.add(m)
}
// A stack of noise slices keeps gaps visible on the ascent through the clouds.
const vapor=texture(512,c=>{
 const img=c.createImageData(512,512)
 for(let i=0;i<262144;i++){
 const x=i%512,y=floor(i/512),v=fb(x*.022,y*.022)
 const a=clamp((v-.407)*4.85,0,1)*clamp(min(x,y,511-x,511-y)/64,0,1)
 img.data.set([99+v*204,91+v*189,133+v*139,135*a],4*i)
 }
 c.putImageData(img,0,0)
})
const banks=new T.Group()
const cloudSurface=new T.PlaneGeometry(2000,2000,192,192)
const grid=cloudSurface.attributes.position
for(let i=0;i<grid.count;i++){
 const x=grid.getX(i),y=grid.getY(i)
 grid.setZ(i,(fb(x/77,y/77)-.5)*46+sin(x*.012+y*.016)*6)
}
for(let i=0;i<12;i++){
 const m=new T.Mesh(cloudSurface,new T.MeshBasicMaterial({map:vapor,side:T.DoubleSide,transparent:true,depthWrite:false,fog:false}))
 m.rotation.x=-PI/2;m.position.set(i*.69,86+i*1.32,14-i*.42);banks.add(m)
}
scene.add(banks)
const draw=atmosphere(renderer,scene,cam)
const $=(s:string)=>document.querySelector(s) as HTMLElement
let scale=min(1.5,devicePixelRatio)
function resize(){
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
 renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight)
}
resize();window.onresize=resize
let flying=true,landing=false,yaw=0,pitch=.09
const pos=cam.position,keys=new Set<string>(),velocity=new V()
function reset(){pos.set(0,8,160);yaw=0;pitch=.09;flying=true;landing=false;velocity.setScalar(0)}
function view(n:number){
 reset()
 if(n===2){pos.set(-5.22,height(-5.22,-12.2)+1.72,-12.2);yaw=.17;pitch=.151;flying=false}
 if(n===3){pos.set(-11.37,height(-11.37,-20.32)+1.72,-20.32);yaw=-.087;pitch=.128;flying=false}
 if(n===4){pos.set(0,195,120);pitch=-.165}
}
view(Number(location.hash.slice(1)))
window.onkeydown=e=>{
 if(e.repeat)return
 keys.add(e.code)
 if(e.code.startsWith('Digit')&&/^[1-4]$/.test(e.code.slice(5)))view(Number(e.code.slice(5)))
 if(e.code=='KeyR')reset()
 if(e.code=='KeyH')$('main').classList.toggle('hide')
 if(e.code=='KeyF'){
 flying=!flying;landing=!flying;velocity.setScalar(0)
 }
 if(e.code=='Space')e.preventDefault()
}
window.onkeyup=e=>keys.delete(e.code)
window.onblur=()=>keys.clear()
let drag=false,distance=0
canvas.onmousedown=()=>{drag=true;distance=0;$('article').hidden=true}
window.onmouseup=()=>drag=false
canvas.onclick=()=>{if(distance<5&&!document.pointerLockElement)canvas.requestPointerLock()?.catch(()=>{})}
window.onmousemove=e=>{
 if(drag||document.pointerLockElement){
 distance+=abs(e.movementX)+abs(e.movementY)
 yaw-=e.movementX*.0022;pitch=clamp(pitch-e.movementY*.0022,-1.54,1.54)
 }}
$('#help').onclick=()=>$('article').hidden=!$('article').hidden
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
function move(dt:number){
 const fast=keys.has('ShiftLeft')||keys.has('ShiftRight')
 const dir=new V(axis('KeyD','KeyA'),0,axis('KeyS','KeyW'))
 if(flying)dir.applyAxisAngle(new V(1,0,0),pitch)
 dir.applyAxisAngle(new V(0,1,0),yaw)
 if(flying)dir.y+=axis('Space','ControlLeft')
 velocity.lerp(dir.normalize().multiplyScalar(flying?(fast?62:17):(fast?7:3.8)),1-exp(-dt*9))
 const before=pos.clone()
 pos.addScaledVector(velocity,dt)
 pos.x=clamp(pos.x,-290,290);pos.z=clamp(pos.z,-290,380)
 if(landing&&pos.z>shore(pos.x)-4){
  pos.z=max(shore(pos.x)-5,pos.z-dt*27)
  pos.y=max(3,pos.y-dt*19)
 }
 else if(!flying&&pos.z>shore(pos.x)-1.1)pos.copy(before)
 let floorY=max(0,height(pos.x,pos.z))+1.72
 for(const [x,z,s,a] of homes){
 const dx=pos.x-x,dz=pos.z-z
 if(abs(dx*cos(a)-dz*sin(a))<5.65*s&&abs(dx*sin(a)+dz*cos(a))<5.85*s){
 const roof=height(x,z)+10*s
 if(before.y<roof){pos.copy(before);floorY=max(0,height(pos.x,pos.z))+1.72}
 else if(!flying){pos.z+=dt*7;floorY=roof}
 else floorY=roof
 }}
 if(flying)pos.y=clamp(pos.y,floorY,520)
 else if(landing){pos.y=max(floorY,pos.y-dt*27);if(pos.y<=floorY&&pos.z<shore(pos.x)-1)landing=false}
 else pos.y+=(floorY-pos.y)*(1-exp(-dt*17))
 const targetFov=47+9*(1-T.MathUtils.smoothstep(pos.z,-5,98))
 if(cam.fov!==targetFov){cam.fov=targetFov;cam.updateProjectionMatrix()}
 cam.rotation.set(pitch,yaw,0,'YXZ')
 $('label').textContent=flying?'Flying':landing?'Landing':'Walking'
 $('em').textContent=flying?'Walk':'Fly'
 $('output').textContent=Math.round(pos.y)+' m'
}
let audio:AudioContext,wind:GainNode,water:GainNode
$('#sound').onclick=async()=>{
 if(!audio){
 audio=new AudioContext()
 const buf=audio.createBuffer(1,audio.sampleRate*4,audio.sampleRate)
 const data=buf.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=rand()*2-1
 function layer(freq:number){
 const src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain()
 src.buffer=buf;src.loop=true;f.frequency.value=freq;g.gain.value=0
 src.connect(f).connect(g).connect(audio.destination);src.start();return g}
 wind=layer(370);water=layer(1650)
 setInterval(()=>{
 if(audio.state!='running'||pos.y>82)return
 const bird=rand()>.4
 for(let i=0;i<3;i++){
 const t=audio.currentTime+i*(bird?.14:0),s=audio.createOscillator(),g=audio.createGain(),p=audio.createStereoPanner()
 const f=bird?1750+rand()*940:[586,933,1529][i]
 s.frequency.setValueAtTime(f,t);s.frequency.exponentialRampToValueAtTime(bird?f*1.37:f,t+.1)
 g.gain.setValueAtTime(.009/(1+abs(pos.z+25)/40),t);g.gain.exponentialRampToValueAtTime(.00001,t+(bird?.15:1.9))
 p.pan.value=clamp((18-pos.x)/65,-1,1);s.connect(g).connect(p).connect(audio.destination);s.start(t);s.stop(t+2)
 }},5300)
 }else if(audio.state=='running')await audio.suspend()
 else await audio.resume()
 $('#waves').setAttribute('d',audio.state=='running'?'M16 9q3 3 0 6m3-9q6 6 0 12':'M16 10l5 5m0-5-5 5')
}
let last=performance.now(),elapsed=0,frames=0
function render(now:number){
 const delta=(now-last)/1000,dt=min(.1,delta);last=now;elapsed+=delta;frames++
 if(elapsed>3){const fps=frames/elapsed,old=scale
 scale=clamp(scale+(fps<28?-.16:fps>53?.08:0),.65,min(1.5,devicePixelRatio))
 if(old!==scale)resize();frames=elapsed=0}
 move(dt);updateDetail(pos);
 // Skip the planar reflection pass while looking up the slope.
 lake.visible=pos.z>-5||Math.cos(yaw)<.81||pitch<-.61||pos.y>55
 trees.visible=pos.y<410;blades.visible=pos.z<56&&pos.y<64;time.value+=dt
 ;(lake.material as T.ShaderMaterial).uniforms.t.value=time.value
 banks.visible=pos.y>47
 banks.position.x=24*sin(time.value*.014)
 for(const m of banks.children)(m as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>).material.opacity=.39*clamp((pos.y-47)/38,0,1)
 for(const m of clouds){
 m.position.x+=dt*.98*cos(time.value*.022+m.id)
 m.material.opacity=(m.scale.x<165?.39:.6)*(1-.76*clamp((pos.y-85)/85,0,1))
 }
 if(audio){
 wind.gain.value=.097+.03*sin(time.value*.6)+pos.y*.00031
 water.gain.value=(.14+.066*sin(time.value*1.5))*exp(-(pos.y+max(0,-pos.z))/18)}
 draw();requestAnimationFrame(render)
}
assets.onLoad=()=>{isolateTwig(surface('tree_small_02'));last=performance.now();render(last);canvas.dataset.ready="yes";document.getElementById("loading")?.remove()}
