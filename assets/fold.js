// A set of offset curves, each converging on one of the three original SVG paths.
// Read the mark from the page itself so the paths and dot stay identical.
window.mountFold = function mountFold(doc) {
  const button = doc.querySelector('.fold');
  const mark = doc.querySelector('.brand .mark');
  if (!mark || !button) return;
  button.innerHTML = '<svg viewBox="0 0 640 390" fill="none" stroke-linecap="round" aria-hidden="true"></svg>';
  const svg = button.firstChild;
  const win = doc.defaultView;
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
  const logo = Array.from(mark.querySelectorAll('path'), path => {
    const a = path.getAttribute('d').match(/[\d.]+/g).map(Number);
    // Expand the reflected first control point of the smooth cubic segment.
    const points = [...a.slice(0,8),2*a[6]-a[4],2*a[7]-a[5],...a.slice(8)];
    return points.map((v,k)=>k%2 ? 46+v*9.5 : 111+v*9.5);
  });
  const mix=(a,b,t)=>a+(b-a)*t;
  const paths = [];
  for(let j=0;j<3;j++){
    for(let i=0;i<15;i++){
      const t=i/14;
      const p=doc.createElementNS(svg.namespaceURI,'path');
      p.setAttribute('stroke', ['var(--accent)','var(--curve)','var(--accent-hover)'][j]);
      svg.appendChild(p);
      paths.push({p,j,t});
    }
  }
  const sun=mark.querySelector('circle').cloneNode();
  svg.appendChild(sun);
  let x=0,y=0,tx=0,ty=0,progress=0,destination=0,frame=0,last=0;
  const waves = [
    // x,y, control points, crest, control points, x,y
    [[22,274,199,276,183,68,308,68,442,68,395,264,618,245],
     [22,222,137,263,195,137,277,137,396,137,418,322,618,256]],
    [[22,222,130,268,229,278,345,175,475,60,493,245,618,256],
     [22,243,143,313,183,63,369,131,467,167,476,280,618,270]],
    [[22,243,205,353,188,210,300,204,416,198,452,131,618,270],
     [22,274,144,299,195,161,260,180,397,220,392,335,618,245]]
  ];
  function draw(){
    const ease=t=>t*t*(3-2*t);
    paths.forEach(({p,j,t})=>{
      const u=ease(Math.max(0,Math.min(1,progress*1.22-.16*t-.03*j)));
      const points=waves[j][0].map((v,k)=>{
        const pull = k<2||k>11 ? 0 : 1;
        const drift = k%2 ? y*(27+j*13+24*t) : x*(46-j*11+27*t);
        const loose = k===0 ? 36 : k===12 ? 604 : k===1||k===13 ? 257
          : mix(v,waves[j][1][k],t) + drift*pull;
        return mix(loose,logo[j][k],u);
      });
      p.setAttribute('d','M'+points.slice(0,2)+'C'+points.slice(2));
      p.setAttribute('stroke-width',mix(1.35,18,u));
      p.setAttribute('opacity',mix(.85-.32*t, t===0?1:0,Math.pow(u,3)));
    });
    const u=ease(progress);
    sun.setAttribute('cx',mix(463+57*x,111+9.5*33,u));
    sun.setAttribute('cy',mix(90+34*y,46+9.5*8,u)-42*Math.sin(Math.PI*u));
    sun.setAttribute('r',mix(16,29,u));
  }
  function tick(now){
    frame=0;
    if(!button.isConnected)return;
    const dt=last ? Math.min(48,now-last) : 16;
    last=now;
    const follow=(a,b)=>Math.abs(a-b)<.001?b:mix(a,b,1-Math.exp(-dt/105));
    x=follow(x,tx);y=follow(y,ty);
    progress+=Math.sign(destination-progress)*Math.min(Math.abs(destination-progress),dt/720);
    draw();
    if(destination!==progress||x!==tx||y!==ty) schedule();
    else last=0;
  }
  function schedule(){
    if(reduced.matches){
      win.cancelAnimationFrame(frame);
      frame=0;progress=destination;x=y=tx=ty=0;draw();
    }else if(!frame) frame=win.requestAnimationFrame(tick);
  }
  button.onpointermove=e=>{
    if(reduced.matches||destination||e.pointerType==='touch')return;
    const rect=button.getBoundingClientRect();
    tx=(e.clientX-rect.left)/rect.width*2-1;
    ty=(e.clientY-rect.top)/rect.height*2-1;
    schedule();
  };
  button.onpointerleave=()=>{tx=ty=0;schedule()};
  button.onclick=()=>{
    destination=1-destination;
    button.setAttribute('aria-pressed',String(!!destination));
    tx=ty=0;
    schedule();
  };
  reduced.addEventListener('change',schedule);
  draw();
  return ()=>{
    win.cancelAnimationFrame(frame);
    reduced.removeEventListener('change',schedule);
  };
};
