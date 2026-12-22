import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';



const canvas=document.getElementById('gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.setClearColor(0x000000,0);
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
const camera=new THREE.PerspectiveCamera(32,1,.05,50);
const key=new THREE.DirectionalLight(0xffffff,2.2);key.position.set(1.5,2,3);scene.add(key);
const rim=new THREE.DirectionalLight(0x58b6ff,3.2);rim.position.set(-2.5,1,-1.5);scene.add(rim);
const rig=new THREE.Group();scene.add(rig);
const spill=new THREE.PointLight(0x9ff6c8,0,0,2);spill.position.set(0,0,.42);rig.add(spill);


const screenMat=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
  uniforms:{uTime:{value:0},uW:{value:0},uH:{value:0},uF:{value:0},uS:{value:0},uWarm:{value:0},uPic:{value:0},uSuck:{value:0},uTex:{value:new THREE.TextureLoader().load(document.getElementById('world').style.backgroundImage.slice(5,-2))}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
  uniform float uTime,uW,uH,uF,uS,uWarm,uPic,uSuck;uniform sampler2D uTex;varying vec2 vUv;
  float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
  void main(){
    vec2 uv=vUv;
    float d=sdBox((uv-.5)*vec2(.60,.47),vec2(.30,.235),.055);
    float edge=1.-smoothstep(-.014,0.,d);
    float refl=pow(max(0.,1.-length((uv-vec2(.78,.82))*vec2(1.,1.3))*1.5),2.);
    vec3 glass=vec3(.011,.016,.015)+vec3(.025,.03,.03)*refl;
    float mxk=1.-smoothstep(uW*.5-.012,uW*.5,abs(uv.x-.5));
    float dy=abs(uv.y-.5);
    float myk=1.-smoothstep(uH*.6+.001,uH+.004,dy);
    float m=mxk*myk;
    float n=hash(floor(uv*vec2(190.,150.))+floor(uTime*50.)*7.13);
    float band=pow(max(0.,1.-abs(fract(uv.y*.8-uTime*.45)-.5)*9.),2.);
    vec3 stc=vec3(n*n*.85+.04+band*.18)*vec3(.9,1.,.97);
    float scan=.5-.5*sin(uv.y*130.*6.28318);
    float vig=smoothstep(.3,.95,length((uv-.5)*vec2(1.,1.2)))*.38;
    float aPic=clamp((1.-uWarm)*.94+scan*.15+vig,0.,.97);
    float aOn=clamp(mix(aPic,1.,uS)+uF,0.,1.);
    vec3 rgbOn=stc*uS+vec3(uF);
    float bloom=uF*exp(-dy*26.)*mxk*(1.-myk)*.8;
    vec3 rgb=mix(glass,rgbOn,m)+vec3(bloom,bloom,bloom*.95);
    float a=mix(1.,aOn,m);
    vec2 q=vUv-.5;float r=length(q),an=uSuck*uSuck*7.*max(0.,.7-r);
    q=mat2(cos(an),-sin(an),sin(an),cos(an))*q*(1.-uSuck*.6*(1.-r));
    vec3 pic=texture2D(uTex,q+.5).rgb+uSuck*pow(abs(sin(atan(q.y,q.x)*18.+r*30.-uTime*14.)),12.)*r;
    rgb=mix(rgb,pic,uPic*m);a=mix(a,1.,uPic*m);
    gl_FragColor=vec4(rgb,a)*edge;
  }`
});
const geo=new THREE.PlaneGeometry(.60,.47,28,22),pp=geo.attributes.position;
for(let i=0;i<pp.count;i++){
  const y=pp.getY(i),z=-pp.getX(i),u=z/.33,v=y/.265;
  pp.setXYZ(i,.248-.0404*u*u-.0175*v*v-.006*u*u*v*v,y,z);
}
geo.computeVertexNormals();
const overlay=new THREE.Mesh(geo,screenMat);overlay.scale.set(1,1.035,1.035);


let ready=false;
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.load('model.glb',gltf=>{
  const model=gltf.scene;
  model.traverse(o=>{if(o.isMesh)o.material.envMapIntensity=.8;});
  model.add(overlay);
  model.rotation.y=-Math.PI/2;
  rig.add(model);
  const floor=new THREE.Box3().setFromObject(model).min.y;
  remote.position.set(.12,floor+.022,.62);shadow.position.y=floor+.001;
  ready=true;decorate(model);
},undefined,err=>console.error(err));


function decorate(model){
  scene.updateMatrixWorld(true);

  const S=512,rt=new THREE.WebGLRenderTarget(S,S),buf=new Uint8Array(S*S*4);
  const zmat=new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexShader:'varying float z;void main(){vec4 p=modelMatrix*vec4(position,1.);z=p.z;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:'varying float z;void main(){float v=clamp(z+.5,0.,1.)*255.;gl_FragColor=vec4(floor(v)/255.,fract(v),0.,1.);}'});
  const map=side=>{const cam=new THREE.OrthographicCamera(-.5,.5,.5,-.5,.1,4);cam.position.z=2*side;cam.lookAt(0,0,0);
    const only=new THREE.Scene();only.add(rig);overlay.visible=false;only.overrideMaterial=zmat;
    renderer.setRenderTarget(rt);renderer.clear();renderer.render(only,cam);renderer.readRenderTargetPixels(rt,0,0,S,S,buf);
    renderer.setRenderTarget(null);scene.add(rig);overlay.visible=true;
    const d=buf.slice();return(x,y)=>{const i=(Math.floor((y+.5)*S)*S+Math.floor((side*x+.5)*S))*4;return d[i+3]?(d[i]+d[i+1]/255)/255-.5:0;};};
  const depth=map(1),rear=map(-1);

  const N=144,R=[];
  for(let i=0;i<N;i++){const a=i/N*Math.PI*2;let r=.18;while(r<.48&&depth(Math.cos(a)*r,Math.sin(a)*r)<.256)r+=.002;R.push(r);}
  const smooth=R.map((_,i)=>{let s=0;for(let k=-2;k<=2;k++)s+=R[(i+k+N)%N];return s/5;});
  const glassZ=(x,y)=>.248-.0404*(x/.33)**2-.0175*(y/.265)**2-.006*(x/.33)**2*(y/.265)**2;
  const pos=[],idx=[],loops=[[.036,null],[.022,.004],[.008,.016],[-.004,null]];
  loops.forEach(([inset,lift],l)=>smooth.forEach((r,i)=>{const a=i/N*Math.PI*2,x=Math.cos(a)*(r-inset),y=Math.sin(a)*(r-inset);
    pos.push(x,y,l===3?.265:glassZ(x,y)+(lift??-.003));}));
  for(let l=0;l<3;l++)for(let i=0;i<N;i++){const a=l*N+i,b=l*N+(i+1)%N;idx.push(a,a+N,b,b,a+N,b+N);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  rig.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xf2f0ea,roughness:.55,side:THREE.DoubleSide,envMapIntensity:.8,emissive:0x2a2a28})));

  const label=(w,hh,paint,mat)=>{const cv=document.createElement('canvas');cv.width=1024;cv.height=Math.round(1024*hh/w);paint(cv.getContext('2d'),cv.width,cv.height);
    const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),new THREE.MeshStandardMaterial({map:t,transparent:true,depthWrite:false,roughness:.8,...mat}));rig.add(m);return m;};

  const note=label(.27,.058,(k,W,H)=>{
    k.fillStyle='#ffe45c';k.fillRect(6,6,W-12,H-12);k.fillStyle='#e9c93a';k.fillRect(6,6,W-12,38);
    k.fillStyle='#1c2a6b';k.font='700 112px "Comic Sans MS","Segoe Print",cursive';k.textAlign='center';k.textBaseline='middle';k.fillText('password 8453',W/2,H/2+14,W-60);
  });
  note.position.set(.02,.303,depth(.02,.303)+.005);note.rotation.z=-.035;

  const back=label(.36,.13,(k,W,H)=>{
    const L=[[[30,300,100,40,165,300],[60,205,140,195]],[[320,140,230,130,215,225,300,230,320,145,325,330,270,365,215,335]],
      [[370,215,455,205,450,145,385,140,365,230,400,295,460,270]],[[505,300,505,140],[505,185,560,140,590,175,592,300]],
      [[665,75,660,270,690,300,725,280],[625,150,715,140]],[[850,55,775,100,755,220,800,300,890,295,940,200,920,90,850,55],[860,230,975,345]]];
    let n=7;const rnd=()=>((n=n*16807%2147483647)/2147483647-.5);
    k.lineCap='round';
    const tilt=[[-.17,14,1.08],[.2,-30,.86],[-.12,38,1],[.23,-12,.9],[-.25,24,1.12],[.15,-34,.95]];
    for(let pass=0;pass<4;pass++)for(const [li,letter] of L.entries())for(const s of letter){
      const [a,dy,sc]=tilt[li],xs=letter[0].filter((_,i)=>!(i%2)),cx=(Math.min(...xs)+Math.max(...xs))/2;
      k.setTransform(1,0,0,1,cx,200+dy);k.rotate(a);k.scale(sc,sc);k.translate(-cx,-200);
      k.strokeStyle=pass?`rgba(235,232,220,${.95-pass*.18})`:'rgba(30,22,14,.85)';k.lineWidth=pass?5-pass:13;k.beginPath();
      for(let i=0;i<s.length-2;i+=2)for(let q=0;q<=6;q++){const f=q/6,j=pass?26:16;
        const x=s[i]+(s[i+2]-s[i])*f+rnd()*j+18,y=s[i+1]+(s[i+3]-s[i+1])*f+rnd()*j-12;k[q||i?'lineTo':'moveTo'](x,y);}
      k.stroke();}
  },{roughness:.55});
  back.position.set(0,0,rear(0,0)-.003);back.rotation.y=Math.PI;back.rotation.z=.09;
}


const std=(color,o={})=>new THREE.MeshStandardMaterial({color,roughness:.45,...o});
const remote=new THREE.Group();remote.rotation.y=-.35;scene.add(remote);
const pill=(wd,len,ht,mat)=>{const s=new THREE.Shape(),a=wd/2,b=len/2-a;s.absarc(0,b,a,0,Math.PI);s.absarc(0,-b,a,Math.PI,Math.PI*2);
  const g=new THREE.ExtrudeGeometry(s,{depth:ht,bevelSize:.008,bevelThickness:.008,bevelSegments:4,curveSegments:24});g.rotateX(-Math.PI/2);g.translate(0,-ht/2,0);return new THREE.Mesh(g,mat);};
remote.add(pill(.12,.32,.028,std(0x2c323c)));
const red=new THREE.Mesh(new THREE.CylinderGeometry(.034,.036,.022,32),std(0xd1261a,{emissive:0x400300}));red.position.set(0,.028,-.02);remote.add(red);
const led=new THREE.Mesh(new THREE.BoxGeometry(.04,.008,.012),std(0x2c0d0d));led.position.set(0,.024,-.12);remote.add(led);
const sc=document.createElement('canvas');sc.width=sc.height=128;const sx=sc.getContext('2d'),gr=sx.createRadialGradient(64,64,8,64,64,64);
gr.addColorStop(0,'#000d');gr.addColorStop(1,'#0000');sx.fillStyle=gr;sx.fillRect(0,0,128,128);
const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.2,.8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sc),transparent:true,depthWrite:false}));
shadow.rotation.x=-Math.PI/2;scene.add(shadow);
const orbit=new OrbitControls(camera,canvas);
orbit.enablePan=false;orbit.enableDamping=true;orbit.minPolarAngle=.25;orbit.maxPolarAngle=1.62;


function fit(){
  const W=innerWidth,H=innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(W,H,false);
  camera.aspect=W/H;camera.updateProjectionMatrix();
  const t=2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const d=Math.max(1.35/t,1.05/(t*W/H))+.2;
  orbit.target.set(0,-.1,.12);
  camera.position.set(0,Math.sin(.3)*d,Math.cos(.3)*d).add(orbit.target);
  orbit.minDistance=d*.6;orbit.maxDistance=d*1.5;orbit.update();
}
addEventListener('resize',fit);fit();


const ray=new THREE.Raycaster();let down;
const hit=e=>{ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);return ray.intersectObject(remote,true).length>0;};
canvas.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
canvas.addEventListener('pointerup',e=>{if(down&&!dive&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<6&&hit(e))btn.click();});
canvas.addEventListener('pointermove',e=>{canvas.style.cursor=hit(e)?'pointer':'grab';});


const el=id=>document.getElementById(id);
const shut=w=>{w.classList.remove('open');if(w.id==='w-pron'){el('lock').hidden=false;el('lock').reset();el('pbody').textContent='This folder is password protected.';}};
el('world').addEventListener('click',e=>{
  const o=e.target.closest('[data-open]');
  if(o){document.querySelectorAll('.win.open').forEach(shut);el('w-'+o.dataset.open).classList.add('open');}
  if(e.target.closest('[data-close]'))shut(e.target.closest('.win'));
});
el('lock').onsubmit=e=>{e.preventDefault();
  if(el('pass').value==='8453'){el('lock').hidden=true;el('pbody').textContent='This folder is empty.';}
  else{el('pbody').textContent='Wrong password.';el('pass').value='';}};
const answer=q=>/\b(hi|hello|hey)\b/i.test(q)?'Hi. I am AgentQ.':/password/i.test(q)?'I don’t share passwords. Take a closer look at the TV.':/who/i.test(q)?'AgentQ, your assistant inside this TV.':'Got it. For now I only have preset replies.';
el('say').onsubmit=e=>{e.preventDefault();const q=el('msg').value.trim();if(!q)return;const log=el('log');
  log.textContent+=`> ${q}\n`;el('msg').value='';
  setTimeout(()=>{log.textContent+=`AgentQ> ${answer(q)}\n`;log.scrollTop=log.scrollHeight;},500);log.scrollTop=log.scrollHeight;};


const world=document.getElementById('world');
const file=new Audio('vista.mp3');let noFile=false,dive=null,onAt=0;
file.onerror=()=>noFile=true;
function chime(){
  if(!noFile){file.currentTime=0;file.muted=false;file.play().catch(synth);}else synth();
}
function synth(){
  if(!ac)return;const t=ac.currentTime;
  [220,330,440,554,659].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),s=t+i*.14;
    o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(0,s);g.gain.linearRampToValueAtTime(.09,s+.25);g.gain.exponentialRampToValueAtTime(.001,s+3);
    o.connect(g).connect(ac.destination);o.start(s);o.stop(s+3.1);});
}
function leave(){
  if(!dive)return;world.classList.remove('in');file.pause();
  camera.position.copy(dive.from);camera.up.set(0,1,0);camera.fov=32;camera.updateProjectionMatrix();
  orbit.target.copy(dive.look);orbit.enabled=true;orbit.update();dive=null;onAt=Infinity;
}
document.getElementById('back').onclick=()=>{leave();btn.click();};
addEventListener('keydown',e=>{if(e.key==='Escape'&&dive){leave();btn.click();}});
function suck(t){
  if(state==='on'&&!dive&&t-onAt>1){
    dive={t,from:camera.position.clone(),look:orbit.target.clone()};orbit.enabled=false;chime();
  }
  if(!dive){screenMat.uniforms.uSuck.value=0;return;}
  const k=Math.min(1,(t-dive.t)/1.8),e=k*k*k,aim=Math.min(1,k*2),s=aim*aim*(3-2*aim);
  screenMat.uniforms.uSuck.value=still?0:k;

  const front=new THREE.Vector3(0,0,1.25),p=dive.from.clone().lerp(front,s).lerp(new THREE.Vector3(0,0,.3),e);
  camera.position.copy(p);camera.up.set(Math.sin(e*.9),Math.cos(e*.9),0);
  camera.fov=32+(still?0:e*55);camera.updateProjectionMatrix();
  camera.lookAt(dive.look.clone().lerp(new THREE.Vector3(0,0,.22),s));
  if(k>.86)world.classList.add('in');
}


const btn=document.getElementById('pwr'),ir=document.getElementById('ir');
let state='off',t0=0,ac;
const now=()=>performance.now()/1000;
function sound(on){
  try{
    ac??=new AudioContext();const t=ac.currentTime,g=ac.createGain();g.connect(ac.destination);
    const o=ac.createOscillator();o.frequency.setValueAtTime(on?70:900,t);
    o.frequency.exponentialRampToValueAtTime(on?32:120,t+(on?.4:.18));
    g.gain.setValueAtTime(on?.5:.12,t);g.gain.exponentialRampToValueAtTime(.001,t+(on?.5:.2));
    o.connect(g);o.start(t);o.stop(t+.6);
    const len=on?1.6:.25,buf=ac.createBuffer(1,ac.sampleRate*len,ac.sampleRate),dd=buf.getChannelData(0);
    for(let i=0;i<dd.length;i++)dd[i]=Math.random()*2-1;
    const s=ac.createBufferSource(),f=ac.createBiquadFilter(),ng=ac.createGain(),st=t+(on?.2:0);
    s.buffer=buf;f.type='bandpass';f.frequency.value=4000;
    ng.gain.setValueAtTime(on?.09:.05,st);ng.gain.exponentialRampToValueAtTime(.0005,st+len);
    s.connect(f);f.connect(ng);ng.connect(ac.destination);s.start(st);
  }catch(e){}
}
btn.addEventListener('click',()=>{
  led.material.emissive.set(0xff3b2a);setTimeout(()=>led.material.emissive.set(0),180);
  red.position.y=.02;setTimeout(()=>red.position.y=.028,120);
  file.muted=true;file.play().then(()=>{if(!dive)file.pause();}).catch(()=>{});
  ir.classList.add('on');setTimeout(()=>ir.classList.remove('on'),180);
  btn.classList.add('down');setTimeout(()=>btn.classList.remove('down'),120);
  if(state==='off'){state='boot';t0=now();sound(true);onAt=0;btn.classList.remove('hint');}
  else if(state==='on'){state='close';t0=now();sound(false);}
});


const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const sm=(a,b,v)=>{v=cl((v-a)/(b-a));return v*v*(3-2*v);};
const lerp=(a,b,k)=>a+(b-a)*k;
const outC=k=>1-(1-k)**3,inC=k=>k**3,inOutC=k=>k<.5?4*k**3:1-(-2*k+2)**3/2;
function screenState(){
  const U=screenMat.uniforms,t=now()-t0;
  let W=0,H=0,F=0,S=0,Wm=0;
  if(state==='boot'){
    W=lerp(.015,1.02,outC(cl(t/.2)));
    H=t<.2?.004:lerp(.004,.56,inOutC(cl((t-.2)/.45)));
    F=t<.65?1:Math.exp(-(t-.65)*5.5);
    S=t<.65?1:1-sm(.95,2.6,t);
    Wm=sm(1.6,3.2,t);
    if(t>3.3){state='on';onAt=now();}
  }else if(state==='on'){W=1.02;H=.56;Wm=1;}
  else if(state==='close'){
    W=1.02;H=.56;Wm=1;
    if(t<.22){H=lerp(.56,.004,inC(t/.22));F=sm(0,.22,t)*.9;}
    else if(t<.5){H=.004;W=lerp(1.02,.015,inC((t-.22)/.28));F=1;}
    else{H=.004;W=.015;F=Math.exp(-(t-.5)*4.2);if(t>1.5){state='off';btn.classList.add('hint');}}
  }
  if(state==='off'){W=0;H=0;}
  U.uW.value=W;U.uH.value=H;U.uF.value=F;U.uS.value=S;U.uWarm.value=Wm;U.uPic.value=state==='on'?1:state==='boot'?sm(2.2,3.2,t):0;
  spill.intensity=.12*(state==='on'?1:state==='boot'?Wm*(1-S*.5):0);
}

function frame(){
  const t=now();
  screenMat.uniforms.uTime.value=t%1000;
  screenState();
  if(!dive)orbit.update();
  suck(t);
  if(ready)renderer.render(scene,camera);
  requestAnimationFrame(frame);
}
frame();
window.__tv={press:()=>btn.click()};
