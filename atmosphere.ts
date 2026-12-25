import * as T from 'three'

// Near-field depth shading, sunlit mist, and a soft shoulder for bright reflections.
export function atmosphere(renderer:T.WebGLRenderer,scene:T.Scene,cam:T.PerspectiveCamera){
 const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
 const target=new T.WebGLRenderTarget(1,1,{
   depthTexture:depth,type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
   samples:2
 })
 const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const size=new T.Vector2(),sun=new T.Vector3(),light=new T.Vector3(.395,.354,-1).normalize()
 const uniform={image:{value:target.texture},depthMap:{value:depth},size:{value:size},sun:{value:sun},clip:{value:new T.Vector2(cam.near,cam.far)}}
 const film=new T.ShaderMaterial({
  uniforms:uniform,depthTest:false,depthWrite:false,
  vertexShader:`varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying vec2 coord;
  uniform sampler2D image,depthMap;
  uniform vec2 size,clip;
  uniform vec3 sun;
  float distanceAt(vec2 uv){
    float d=texture2D(depthMap,uv).x;
    return clip.x*clip.y/(clip.y*(1.-d)+clip.x*d);
  }
  vec3 color(vec2 uv){return texture2D(image,uv).rgb;}
  float brightnessOf(vec3 c){return dot(c,vec3(.24,.68,.08));}
  void main(){
    vec2 uv=coord;
    vec3 c=color(uv);
    float z=distanceAt(uv);
    float h=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec2 a=vec2(cos(6.283*h),sin(6.283*h));
    float ao=0.;
    vec3 bloom=vec3(0.);
    float radius=clamp(size.y*.59/max(z,1.),4.,45.);
    for(int i=0;i<12;i++){
      a=mat2(-.7374,.6755,-.6755,-.7374)*a;
      float t=(float(i)+.5)/12.;
      vec2 offset=a/size;
      if(z<95.){
       float delta=z-distanceAt(uv+offset*(1.+radius*t*t));
       float thickness=(.028+.38*t);
       ao+=smoothstep(.007+.001*z,thickness,delta)*(1.-smoothstep(.12,1.23,delta));
      }
      vec3 nearColor=color(uv+offset*(2.+size.y*.044*t*t));
      bloom+=min(nearColor,vec3(1.45))*smoothstep(.45,.98,brightnessOf(nearColor));
    }
    c*=1.-min(.52,ao*.105)*(1.-smoothstep(46.,95.,z));
    c+=bloom*.009;
    vec2 toSun=sun.xy-uv;
    float k=length(toSun*vec2(size.x/size.y,1.));
    if(sun.z>.08&&k<1.26){
      float shafts=0.;
      for(int i=0;i<12;i++){
        float f=(float(i)+h)*.045;
        vec2 tap=uv+toSun*f;
        float far=smoothstep(38.,285.,distanceAt(tap));
        shafts+=far*smoothstep(.21,.7,brightnessOf(color(tap)))*(1.-f);
      }
      c+=vec3(1.,.689,.351)*(.017*shafts*exp(-2.3*k)+.054*exp(-4.2*k));
    }
    float haze=.012*(1.-exp(-.029*z));
    c+=vec3(1.,.76,.59)*haze;
    c=mix(c,c*vec3(.91,.99,1.11)+vec3(.004,.008,.014),1.-smoothstep(.0,.25,brightnessOf(c)));
    c*=1.-.27*dot(uv-.5,uv-.5);
    c=max(c,vec3(0.));
    c=mix(c, .69+.31*(1.-exp(-max(c-.69,vec3(0.))*3.4)),smoothstep(vec3(.65),vec3(.85),c));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`
 })
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),film)
 quad.frustumCulled=false;screen.add(quad)
 return ()=>{
   renderer.getDrawingBufferSize(size)
   if(target.width!==size.x||target.height!==size.y)target.setSize(size.x,size.y)
   cam.updateMatrixWorld()
   sun.copy(light).multiplyScalar(2000).add(cam.position).project(cam)
   sun.x=.5*sun.x+.5;sun.y=.5*sun.y+.5
   sun.z=light.dot(cam.getWorldDirection(new T.Vector3()))
   renderer.setRenderTarget(target)
   renderer.render(scene,cam)
   renderer.setRenderTarget(null)
   renderer.render(screen,lens)
 }
}
