const c=document.getElementById('bg'),x=c.getContext('2d');
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP=6;let w,h,img,mx=-999,my=-999;
function size(){
  w=c.width=Math.ceil(innerWidth/STEP);h=c.height=Math.ceil(innerHeight/STEP);
  c.style.width=w*STEP+'px';c.style.height=h*STEP+'px';
  img=x.createImageData(w,h);
  if(still)draw(0);
}
function draw(t){
  const s=t/1000,d=img.data;
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
    const u=i+22*Math.sin(j*.025+s*.7),v=j+22*Math.sin(i*.02-s*.6);
    const n=(Math.sin(u*.035+s*.8)+Math.sin(v*.048-s*.65)+Math.sin((u+v)*.027+s*.5))/3;
    const near=Math.max(0,1-Math.hypot(i*STEP-mx,j*STEP-my)/180);
    const b=Math.min(1,Math.max(0,n+.3)**1.4*.85+near*near*.7);
    d[k]=4*b;d[k+1]=85*b*b+20*b;d[k+2]=190*b;d[k+3]=255;
  }
  x.putImageData(img,0,0);
  if(!still)requestAnimationFrame(draw);
}
addEventListener('resize',size);
const move=e=>{mx=e.clientX;my=e.clientY;if(still)draw(0)};
addEventListener('pointermove',move);addEventListener('pointerdown',move);
size();if(!still)requestAnimationFrame(draw);
