// A mixture of two isotropic bivariate normal densities, projected in parallel.
window.DensityField = (() => {
  function density(x, y, gap) {
    const normal = (cx,cy,s) => Math.exp(-((x-cx)**2+(y-cy)**2)/(2*s*s))/(2*Math.PI*s*s);
    return .53*normal(-gap*.48,0,.76)+.47*normal(gap*.52,0,.91);
  }
  function markup() {
    return `<figure class="density-field">
      <canvas width="1320" height="762" role="img" aria-label="두 이변량 정규분포의 혼합밀도"></canvas>
      <figcaption><label for="gap">Gaussian mixture</label><input aria-label="Gaussian mixture, distance between means" id="gap" type="range" min="0" max="5" step=".1" value="3.6"><output for="gap"></output></figcaption>
    </figure>`;
  }
  function mount(scope) {
    const field=scope.querySelector('.density-field');
    if(!field)return;
    const canvas=field.querySelector('canvas'), slider=field.querySelector('input');
    const ctx=canvas.getContext('2d');
    ctx.scale(2,2);
    const project=(x,y,h)=>[333+42*x-35*y,245+13*x+14*y-h*elevation];
    const elevation=850;
    function draw(){
      const d=Number(slider.value);
      field.querySelector('output').textContent='Δμ = '+d.toFixed(1);
      ctx.clearRect(0,0,660,381);
      function line(path,color,width,fill) {
        ctx.beginPath();path.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
        if(fill){ctx.fillStyle=fill;ctx.fill();}
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([3,4]);
      for(let i=-4;i<=4;i++){
        line([project(i,-3,0),project(i,3,0)],'#90aaa5',.9);
        if(Math.abs(i)<=3)line([project(-4,i,0),project(4,i,0)],'#90aaa5',.9);
      }
      ctx.restore();
      const n=64, m=48;
      let last;
      for(let j=0;j<=m;j++){
        const y=6*j/m-3;
        const row=Array.from({length:n+1},(_,i)=>{
          const x=8*i/n-4, p=density(x,y,d);
          return {pos:project(x,y,p),h:p};
        });
        if(last)for(let i=1;i<=n;i++){
          const h=row[i].h, f=Math.min(1,h*6.3);
          const patch=[last[i-1],last[i],row[i],row[i-1],last[i-1]].map(v=>v.pos);
          const fill='hsl('+(167+10*f)+' '+(38+32*f)+'% '+(96-44*f)+'%)';
          line(patch,'rgba(3,92,84,.76)',.69,fill);
        }
        last=row;
      }
      for(const x of [-4,-2,0,2,4]){
        const [a,b]=project(x,3,0);
        line([[a,b],[a-5,b+3]],'#38685d',1);
        ctx.fillStyle='#315b56';ctx.font='20px "DM Sans", sans-serif';ctx.textAlign='center';ctx.fillText(String(x),a-13,b+20);
      }
      for(const [x,label] of [[-d*.48,'μ₁'],[d*.52,'μ₂']]){
        if(!d&&x===0&&label==='μ₂')continue;
        const [a,b]=project(x,0,density(x,0,d));
        line([[a,b],[a,b-24]],'#b14628',1.3);
        ctx.fillStyle='#eb5428';ctx.beginPath();ctx.arc(a,b,5,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();
        ctx.fillStyle='#943c21';ctx.font='italic 24px Georgia,serif';
        ctx.fillText(!d?'μ₁ = μ₂':label,a+(d>0&&d<.85?(x<0?-18:18):0),b-31);
      }
    }
    let pending;
    slider.addEventListener('input',()=>{
      if(!pending)pending=requestAnimationFrame(()=>{pending=null;draw();});
    });
    draw();
  }
  return {density,markup,mount};
})();
