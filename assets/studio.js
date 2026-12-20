// Inference runs in the browser. Only the current sample changes on slider input.
window.Handwriting = (() => {
  let loading;
  function load(){
    if(window.DigitModel)return Promise.resolve(window.DigitModel);
    if(!loading)loading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='assets/digit-model.js';
      script.onload=()=>resolve(window.DigitModel);
      script.onerror=()=>{loading=null;reject(Error('Model unavailable'));};
      document.head.append(script);
    });
    return loading;
  }
  function canvas(label) {
    return `<canvas width="32" height="32" role="img" aria-label="${label}"></canvas>`;
  }
  function paint(el, ink) {
    const ctx = el.getContext('2d');
    const img = ctx.createImageData(el.width,el.height);
    // Use the same dark green as the site's emphasized links.
    ctx.fillStyle=getComputedStyle(el).getPropertyValue('--accent-hover').trim();
    const rgb=parseInt(ctx.fillStyle.slice(1),16);
    const r=rgb>>16, g=(rgb>>8)&255, b=rgb&255;
    ink.forEach((p,i) => img.data.set([r,g,b,Math.round(255*p)],i*4));
    ctx.putImageData(img,0,0);
  }
  function strip() {
    return '<div class="digit-strip" data-opt-digits aria-hidden="true">'+[2,7,0,4,8].map(n=>canvas(n)).join('')+'</div>';
  }
  async function populate(scope) {
    const strip=scope.querySelector('[data-opt-digits]');
    if(!strip)return;
    let model;
    try{model=await load();}catch{strip.hidden=true;return;}
    strip.querySelectorAll('canvas').forEach(el=>{
      paint(el,model.sample(Number(el.getAttribute('aria-label')),4,.84));
    });
  }
  function markup() {
    const digits = (name,start)=>`<fieldset><legend>${name}</legend>
      <div class="digit-selector">${Array.from({length:10},(_,i)=>`<label>
        <input type="radio" name="${name}" value="${i}" ${i===start?'checked':''}><span>${i}</span></label>`).join('')}</div></fieldset>`;
    return `<div class="generator">
      <form class="parameters">
        <h2>Conditional VAE</h2>
        <div class="segmented">
          <label><input type="radio" name="mode" value="sample" checked><span>Sample</span></label>
          <label><input type="radio" name="mode" value="blend"><span>Interpolate</span></label>
        </div>
        ${digits('Digit',2)}
        <div data-blend hidden>${digits('To',8)}
          <div class="range-label"><label for="mix">Interpolation</label> <output id="mix-level" for="mix"></output>
            <input type="range" id="mix" min="0" max="1" value=".5" step=".01"></div>
        </div>
        <div class="range-label"><label for="strength">Latent scale</label> <output id="strength-value" for="strength"></output>
          <input id="strength" type="range" min="0" max="2" value=".85" step=".05"></div>
        <label class="seed-label">Seed <input type="number" required id="seed" aria-describedby="seed-error" value="4" min="0" max="4294967295" inputmode="numeric"></label>
        <p id="seed-error" role="alert" hidden>0–4294967295 사이의 정수를 입력하세요.</p>
        <div class="gen-actions"><button class="primary" type="button" data-resample>New seed</button><button type="reset">Reset</button></div>
      </form>
      <div class="generator-view">
        <div class="readout"><span>Decoder output</span><span>32 × 32</span></div>
        <div class="digit-paper">${canvas('생성된 손글씨')}</div>
        <div class="readout"><output aria-live="polite" class="digit-state"></output><button type="button" data-download>Save PNG ↓</button></div>
      </div>
    </div>
    <details class="model-info"><summary>Model &amp; data</summary>
      <p>Conditional VAE · 8 latent dimensions · 3,823 training images. Interpolation blends both the latent vectors and class labels.</p>
      <p>E. Alpaydin &amp; C. Kaynak (1998). <a href="https://doi.org/10.24432/C50P49">Optical Recognition of Handwritten Digits</a>, UCI Machine Learning Repository. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
    </details>`;
  }
  async function mount(scope) {
    const form=scope.querySelector('.parameters'), inputs=form.elements;
    const surface=scope.querySelector('.generator');
    surface.inert=true;
    scope.querySelector('.digit-state').value='Loading model…';
    let model;
    try{model=await load();}
    catch{
      surface.innerHTML='<p class="notice" role="alert">모델을 불러오지 못했습니다. <button type="button">다시 시도</button></p>';
      surface.inert=false;
      surface.querySelector('button').onclick=()=>{scope.innerHTML=markup();mount(scope);};
      return;
    }
    if(!surface.isConnected)return;
    surface.inert=false;
    const el=scope.querySelector('.digit-paper canvas');
    function draw(){
      const blend=inputs.mode.value==='blend';
      form.querySelector('[data-blend]').hidden=!blend;
      inputs['strength-value'].value=(+inputs.strength.value).toFixed(2);
      inputs['mix-level'].value=(+inputs.mix.value).toFixed(2);
      const seed=inputs.seed.valueAsNumber;
      const valid=inputs.seed.validity.valid;
      scope.querySelector('[data-download]').disabled=!valid;
      form.querySelector('#seed-error').hidden=valid;
      inputs.seed.setAttribute('aria-invalid',String(!valid));
      el.style.visibility=valid?'visible':'hidden';
      if(!valid){scope.querySelector('.digit-state').value='Invalid seed';return;}
      const digit=Number(inputs.Digit.value), end=Number(inputs.To.value);
      const scale=Number(inputs.strength.value);
      paint(el,blend ? model.interpolate(digit,seed,end,(seed+1)>>>0,+inputs.mix.value,scale)
                     : model.sample(digit,seed,scale));
      const text=blend?`${digit} → ${end} · Seeds ${seed}, ${(seed+1)>>>0}`:`Digit ${digit} · Seed ${seed}`;
      scope.querySelector('.digit-state').value=text;
      el.setAttribute('aria-label',text);
    }
    form.onsubmit=e=>e.preventDefault();
    form.oninput=draw;
    form.onreset=()=>requestAnimationFrame(draw);
    scope.querySelector('[data-resample]').onclick=()=>{
      inputs.seed.value=crypto.getRandomValues(new Uint32Array(1))[0];draw();
    };
    scope.querySelector('[data-download]').onclick=()=>{
      const a=document.createElement('a');
      a.download='digit.png';a.href=el.toDataURL();a.click();
    };
    draw();
  }
  return {strip,populate,markup,mount};
})();
