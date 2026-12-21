(()=>{
  const canvas=document.getElementById('field');
  if(!canvas) return;
  const ctx=canvas.getContext('2d',{alpha:true});
  let w=0,h=0,raf=0,start=performance.now();
  const resize=()=>{
    const dpr=Math.min(window.devicePixelRatio||1,1.5);
    w=Math.max(1,Math.floor(innerWidth/3));
    h=Math.max(1,Math.floor(innerHeight/3));
    canvas.width=w; canvas.height=h;
    canvas.style.width='100vw'; canvas.style.height='100vh';
    ctx.imageSmoothingEnabled=false;
  };
  const draw=(now)=>{
    const t=(now-start)*.00018;
    ctx.clearRect(0,0,w,h);
    const gap=5;
    for(let y=0;y<h;y+=gap){
      for(let x=0;x<w;x+=gap){
        const nx=(x-w*.5)/(w*.5), ny=(y-h*.5)/(h*.5);
        const r=Math.sqrt(nx*nx*.78+ny*ny*.9);
        const wave=Math.sin(x*.055+y*.026+t*8)+Math.cos(y*.062-t*5);
        const edge=Math.max(0,Math.min(1,(r-.18)*1.15));
        const alpha=(.035+Math.max(0,wave)*.045)*edge;
        if(alpha<.012) continue;
        ctx.fillStyle=`rgba(65,123,255,${alpha})`;
        const size=(wave>1.2?1.6:1);
        ctx.fillRect(x,y,size,size);
      }
    }
    // Sparse brighter nodes create a quiet on-chain/data-field texture.
    for(let i=0;i<38;i++){
      const x=(i*97+Math.sin(t*7+i)*23)%w;
      const y=(i*53+Math.cos(t*5+i*1.7)*19)%h;
      const edge=Math.min(x/w,1-x/w,y/h,1-y/h);
      if(edge>.2) continue;
      ctx.fillStyle='rgba(73,139,255,.22)';
      ctx.fillRect(Math.floor(x),Math.floor(y),2,2);
    }
    raf=requestAnimationFrame(draw);
  };
  resize();
  addEventListener('resize',resize,{passive:true});
  raf=requestAnimationFrame(draw);
  addEventListener('pagehide',()=>cancelAnimationFrame(raf),{once:true});
})();
