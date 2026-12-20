// A single forward pass shared by all four views. The label is only used for navigation and color.
window.MnistLab = (() => {
  'use strict';
  const size = 28 * 28;
  const stages = ['Encoding', 'Sampling', 'Reconstruction', 'Loss'];
  const indices = [0, 1];
  const fmt = (x, n = 3) => x.toFixed(n).replace(/^-/, '−');
  const pair = v => '(' + Array.from(v, a => fmt(a)).join(', ') + ')';
  const limit = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
  const ink = [41, 54, 38], sage = [53, 90, 36], rust = [176, 81, 33];

  // Keep the 1.8 MiB network off the index page. Failed requests can be retried.
  let samples, lab;
  async function resource(name) {
    if (window.MNIST_PACKED) {
      const bytes = atob(window.MNIST_PACKED[name]);
      const data = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
      return data.buffer;
    }
    const res = await fetch('assets/mnist-vae/' + name);
    if (!res.ok) throw Error(name);
    return res.arrayBuffer();
  }
  function images() {
    return samples ??= resource('samples.bin').then(buffer => {
      if (buffer.byteLength !== 100 * size) throw Error('MNIST samples');
      const bytes = new Uint8Array(buffer);
      return i => Float32Array.from(bytes.subarray(i * size, (i + 1) * size), p => p / 255);
    }).catch(error => { samples = null; throw error; });
  }
  async function load() {
    const [image, weights, json] = await Promise.all([images(), resource('model.f32'), resource('meta.json')]);
    const meta = JSON.parse(new TextDecoder().decode(json));
    if (meta.indices.length !== 100 || !meta.points.length) throw Error('MNIST metadata');
    return {image, model: window.MnistModel.create(weights), meta};
  }
  function normalPair() {
    const radius = Math.sqrt(-2 * Math.log(1 - Math.random()));
    const angle = 2 * Math.PI * Math.random();
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  }
  function paint(el, values, color = sage, max = 1) {
    const ctx = el.getContext('2d');
    const img = ctx.createImageData(el.width, el.height);
    values.forEach((v, i) => img.data.set([...color, Math.round(255 * v / max)], 4 * i));
    ctx.putImageData(img, 0, 0);
  }
  const digit = label => `<canvas width="28" height="28" role="img" aria-label="${label}"></canvas>`;
  async function strip(el) {
    try {
      const image = await images();
      for (const d of [3, 1, 8, 6, 9]) {
        el.insertAdjacentHTML('beforeend', digit(d));
        paint(el.lastChild, image(d * 10));
      }
    } catch { el.hidden = true; }
  }

  function layers(first, second) {
    return `<div class="vae-layers">${[first,second].map((n,i) => `
      <figure><figcaption>ReLU · ${n}</figcaption>
      <canvas width="16" height="${n/16}" role="img" aria-label="Hidden layer ${i+1}, ${n} activations"></canvas></figure>
    `).join('<span>→</span>')}</div>`;
  }
  function picture(name, title) {
    return `<figure class="vae-picture" data-figure="${name}">
      <figcaption>${title}</figcaption>
      <div class="vae-image">${digit(title)}<i hidden></i></div>
      <span data-value="${name}"></span>
    </figure>`;
  }
  function sketchPad() {
    return `<dialog class="vae-pad" aria-labelledby="vae-pad-title">
      <div class="vae-pad-title">
        <h2 id="vae-pad-title">직접 그리기</h2>
        <button type="button" data-close-pad aria-label="취소하고 닫기">×</button>
      </div>
      <div class="vae-pad-body">
        <canvas data-ink width="280" height="280" aria-label="숫자 그리기 영역"></canvas>
        <div class="vae-pad-side">
          <figure>${digit('모델에 입력할 손글씨')}<figcaption>Input · 28 × 28</figcaption></figure>
          <label>펜 굵기 <i aria-hidden="true"></i>
            <input type="range" min="12" max="40" step="2" value="26" data-width>
          </label>
        </div>
      </div>
      <div class="vae-pad-actions">
        <button type="button" data-undo>한 획 취소</button>
        <button type="button" data-clear>지우기</button>
        <button type="button" class="primary" data-apply>Encoding →</button>
      </div>
    </dialog>`;
  }
  function markup(meta) {
    return `<div class="vae-head">
      <h1>MNIST VAE</h1>
      <div class="vae-picker">
        <div class="vae-digits" role="group" aria-label="MNIST 테스트 이미지 선택">
          ${Array.from({length:10}, (_, d) => `<button type="button" data-digit="${d}">${digit(d)}</button>`).join('')}
        </div>
        <div class="vae-pages">
          <button type="button" data-page="-1" aria-label="이전 이미지 묶음">‹</button>
          <span data-value="page"></span>
          <button type="button" data-page="1" aria-label="다음 이미지 묶음">›</button>
        </div>
        <button type="button" class="vae-pencil" aria-haspopup="dialog">
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 13 14 2l4 4L7 17l-5 1 1-5Zm9-9 4 4"/>
          </svg>
          <canvas width="28" height="28" hidden aria-hidden="true"></canvas>
          <span>직접 그리기</span>
        </button>
      </div>
    </div>
    ${sketchPad()}
    <nav class="vae-stages" aria-label="VAE 계산 단계">
      ${stages.map((s, i) => `<button type="button" data-step="${i}"><span>0${i+1}</span>${s}</button>`).join('')}
    </nav>
    <div class="vae-work">
      <section class="vae-visual" aria-label="현재 이미지의 계산 결과">
        <div class="vae-diagram">
          ${picture('input', 'Input')}
          <div class="vae-space">
            <div class="vae-chart-head">Latent space</div>
            <svg viewBox="0 0 320 320" aria-label="두 차원의 잠재 좌표" role="img">
              <g data-axes></g><g data-points></g><g data-overlay></g>
            </svg>
            <div class="vae-legend"></div>
          </div>
          ${picture('output', 'Reconstruction')}
          ${picture('error', 'Absolute error')}
        </div>
        <div class="vae-detail">
          <div class="vae-views" role="group" aria-label="Latent space 범위">
            <button type="button" data-view="map">전체</button><button type="button" data-view="local">분포 확대</button>
          </div>
          <div class="vae-probe" hidden>
            <span data-value="pixel"></span>
            <label>행 <input type="range" min="1" max="28" step="1" data-axis="row"></label>
            <label>열 <input type="range" min="1" max="28" step="1" data-axis="col"></label>
          </div>
        </div>
        <div class="vae-sums">
          <div><span>Reconstruction <span>(BCE)</span></span><strong data-value="bce"></strong></div>
          <b>+</b><div><span>KL Divergence</span><strong data-value="kl"></strong></div>
          <b data-value="equals">=</b><div><span>Loss <span>(nats)</span></span><strong data-value="total"></strong></div>
        </div>
      </section>
      <section class="vae-inspect" aria-label="단계별 계산">
        <div data-section="0">
          <h2>Encoder</h2>
          <p>픽셀 784개로 두 축의 평균, log variance를 구한다. 전체 지도의 각 점은 이미지 한 장의 평균 μ이다.</p>
          ${layers(256, 128)}
          <div class="vae-formula">q<sub>φ</sub>(z | x) = 𝒩(μ, diag(σ²))</div>
          <table><thead><tr><th>축</th><th>μ</th><th>log σ²</th><th>σ</th></tr></thead><tbody></tbody></table>
          <p class="vae-note">표준편차 σ = exp(½ log σ²)</p>
        </div>
        <div data-section="1" hidden>
          <h2>Sampling</h2>
          <p>ε를 다시 뽑거나 지도에서 z를 옮겨도 이 이미지의 μ와 σ는 그대로다.</p>
          <div class="vae-reparam">
            <div class="vae-formula">z = μ + σ ⊙ ε</div>
            <span class="vae-note" data-value="source"></span>
          </div>
          ${indices.map(i => `<div class="vae-control">
            <label for="vae-noise-${i}">ε${i?'₂':'₁'}</label>
            <input id="vae-noise-${i}" type="range" min="-3" max="3" step="0.01" data-eps="${i}">
            <span data-value="eps${i}"></span>
            <div data-value="calc${i}"></div></div>`).join('')}
          <div class="vae-draw">
            <button type="button" data-draw>다시 뽑기</button>
            <button type="button" data-mean>ε = 0</button>
          </div>
        </div>
        <div data-section="2" hidden>
          <h2>Decoder</h2>
          <p>두 좌표로 784개의 logit을 구한다. 각 값에 sigmoid를 적용하면 복원 이미지를 얻을 수 있다.</p>
          <div class="vae-formula" data-value="latent"></div>
          ${layers(128, 256)}
          <div class="vae-formula">x̂<sub>i</sub> = sigmoid(a<sub>i</sub>)</div>
          <div class="vae-pixel-data" data-value="compare"></div>
        </div>
        <div data-section="3" hidden>
          <h2>Loss</h2>
          <h3>Reconstruction · 784 pixels</h3>
          <div class="vae-formula">BCE<sub>i</sub> = −x<sub>i</sub> log x̂<sub>i</sub> − (1 − x<sub>i</sub>) log(1 − x̂<sub>i</sub>)</div>
          <div data-value="terms"></div>
          <div data-value="contribution"></div>
          <h3>KL Divergence · 2 dimensions</h3>
          <div class="vae-formula">½ ∑<sub>j</sub> (μ<sub>j</sub>² + σ<sub>j</sub>² − 1 − log σ<sub>j</sub>²)</div>
          <div data-value="dims"></div>
          <p class="vae-note">KL은 q<sub>φ</sub>(z | x)와 prior 𝒩(0, I)를 비교한다. 같은 이미지에서 ε를 바꿔도 KL은 그대로다.</p>
        </div>
        <div class="vae-next">
          <button type="button" data-prev>← 이전</button>
          <button type="button" class="primary" data-next></button>
        </div>
      </section>
    </div>
    <div role="status" class="visually-hidden" data-value="status"></div>
    <details class="model-info">
      <summary>Model &amp; data</summary>
      <p>MNIST · ${meta.trainSize.toLocaleString('en-US')} train · ${meta.testSize.toLocaleString('en-US')} test · ${meta.epochs} epochs · Adam · seed ${meta.seed} · PyTorch CPU</p>
      <p>784 → 256 → 128 → (μ, log σ²) → z ∈ ℝ² → 128 → 256 → 784. 입력은 0~1로 정규화한 픽셀값이다. 숫자 라벨은 이미지 선택과 그래프 표시에만 쓴다. ReLU 그림은 각 층의 최댓값을 기준으로, Pixel BCE는 해당 이미지의 최댓값을 기준으로 농도를 표시한다.</p>
      <p>각 숫자의 첫 이미지는 복원이 잘 된 예시로 골랐고, 나머지 아홉 장은 무작위로 골랐다. 전체 지도에는 테스트 이미지 ${meta.points.length.toLocaleString('en-US')}장의 μ를 표시한다.</p>
      <p>직접 그린 숫자는 가로세로 비율을 유지해 긴 변을 20픽셀로 맞춘다. 획의 무게중심을 기준으로 28 × 28 격자에 배치하고, 각 칸에 잉크가 덮인 비율을 입력값으로 쓴다.</p>
      <p>테스트 평균 Loss · ${fmt(meta.metrics.total)} nats/image. 이미지마다 z를 한 번 뽑아 회색조 픽셀의 BCE 합에 Gaussian KL을 더했다. 화면의 Loss는 현재 z로 계산한다.</p>
      <p><a href="https://keras.io/api/datasets/mnist/">MNIST</a> © Yann LeCun &amp; Corinna Cortes · 테스트 이미지와 Encoder 좌표 · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a></p>
    </details>`;
  }

  // Equal scaling on both axes, including the local view. The ellipse radii are σ and 2σ.
  function plot(root, meta, q, z, label, local, editable) {
    const svg = root.querySelector('.vae-space svg');
    const center = local ? q.mu : [0, 0];
    // A drawing can fall outside the range of the test images.
    const extent = label === null ? Math.max(...indices.map(i => Math.abs(q.mu[i]) + 2*q.sigma[i])) : 0;
    const half = local ? 3.25 * Math.max(...q.sigma) : Math.max(4.5, Math.ceil(extent * 2) / 2);
    const unit = 132 / half;
    const x = v => 160 + (v - center[0]) * unit;
    const y = v => 160 - (v - center[1]) * unit;
    const pos = v => `cx="${x(v[0])}" cy="${y(v[1])}"`;
    const base = root.querySelector('[data-axes]');
    const key = local ? q.mu + '/' + half : 'map-' + label + '/' + half;
    if (base.dataset.key !== key) {
      base.dataset.key = key;
      const ticks = local ? [-2,0,2].map(v => v * Math.max(...q.sigma))
                          : [-2,-1,0,1,2].map(v => v * Math.floor(half/2));
      base.innerHTML = ticks.map(t => {
        const a = center[0]+t, b = center[1]+t;
        const px = x(a), py = y(b);
        return `<path d="M${px} 28 V292 M28 ${py} H292" stroke="${t?'#e5e7e8':'#bdc4b8'}"/>
          <text x="${px}" y="310" text-anchor="middle">${fmt(a,local?2:0)}</text>
          <text transform="translate(19 ${py}) rotate(-90)" text-anchor="middle">${fmt(b,local?2:0)}</text>`;
      }).join('') + '<text x="301" y="165">z₁</text><text x="154" y="17">z₂</text>';
      const cloud = root.querySelector('[data-points]');
      if (local) cloud.replaceChildren();
      else {
        const marks = ['', ''];
        for (const p of meta.points) {
          const selected = Number(p[2] === label);
          marks[selected] += `<circle ${pos(p)} r="${selected ? 2.15 : 1.6}"/>`;
        }
        cloud.innerHTML = `<g fill="#87978d" opacity=".50">${marks[0]}</g><g fill="#557b3e" fill-opacity=".86">${marks[1]}</g>`;
      }
    }
    const atMean = z.every((v, i) => v === q.mu[i]);
    const inside = z.every((v, i) => Math.abs(v-center[i]) <= half + 1e-6);
    const rings = [2, 1].map(m => `<ellipse ${pos(q.mu)} rx="${q.sigma[0]*m*unit}" ry="${q.sigma[1]*m*unit}" fill="#b3d989" fill-opacity=".25" stroke="#557b3e" stroke-width="1.2"/>`).join('');
    root.querySelector('[data-overlay]').innerHTML = rings + `
      <circle ${pos(q.mu)} r="5" stroke="white" stroke-width="2" fill="#25272a"/>
      ${inside && editable ? `<path d="M${x(q.mu[0])} ${y(q.mu[1])} L${x(z[0])} ${y(z[1])}" stroke="#994922" stroke-width="1.5" stroke-dasharray="4 3"/>
      <circle ${pos(z)} r="6" stroke="white" stroke-width="2" fill="${atMean?'none':'#b15121'}"/>
      <circle ${pos(z)} r="7" fill="none" stroke="#8f3d17" stroke-width="${atMean?2.5:1.3}"/>` : ''}`;
    root.querySelector('.vae-legend').innerHTML = `<span class="vae-mu">μ</span>
      ${local ? '<span class="vae-q">1σ · 2σ</span>' : label === null
        ? '<span class="vae-cloud">MNIST</span>' : `<span class="vae-q">숫자 ${label}</span>`}
      ${editable ? `<span class="vae-z">${inside ? (atMean?'z = μ':'z') : 'z (범위 밖)'}</span>` : ''}`;
    svg.setAttribute('aria-label', `Latent space, μ ${pair(q.mu)}` + (editable ? `, z ${pair(z)}` : ''));
    return {center, half, unit};
  }

  // Keep committed strokes in this lab only. Dismissing the dialog discards the edit.
  function bindPad(root, onApply) {
    const pad = root.querySelector('.vae-pad');
    const open = root.querySelector('.vae-pencil');
    const paper = pad.querySelector('[data-ink]');
    const preview = pad.querySelector('figure canvas');
    const width = pad.querySelector('[data-width]');
    const undo = pad.querySelector('[data-undo]');
    const clear = pad.querySelector('[data-clear]');
    const apply = pad.querySelector('[data-apply]');
    const side = paper.width;
    const ctx = paper.getContext('2d', {willReadFrequently:true});
    const alpha = new Uint8ClampedArray(side * side);
    ctx.strokeStyle = ctx.fillStyle = 'rgb(' + ink.join(',') + ')';
    ctx.lineCap = ctx.lineJoin = 'round';
    let saved = [], strokes = [], pointer = null, pixels = null, frame = 0;

    function refresh() {
      cancelAnimationFrame(frame);
      frame = 0;
      const rgba = ctx.getImageData(0, 0, side, side).data;
      for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[4*i+3];
      pixels = window.MnistInk.normalize(alpha, side);
      paint(preview, pixels || new Float32Array(size), ink);
      apply.disabled = !pixels || pointer !== null;
      clear.disabled = undo.disabled = !strokes.length || pointer !== null;
    }

    function draw(stroke, start = 0) {
      const {points, thickness} = stroke;
      ctx.beginPath();
      if (points.length === 1) {
        ctx.arc(...points[0], thickness/2, 0, 2*Math.PI);
        ctx.fill();
      } else {
        ctx.lineWidth = thickness;
        ctx.moveTo(...points[start]);
        for (let i = start+1; i < points.length; i++) ctx.lineTo(...points[i]);
        ctx.stroke();
      }
    }
    function redraw() {
      ctx.clearRect(0, 0, side, side);
      for (const stroke of strokes) draw(stroke);
      refresh();
    }
    function point(e) {
      const box = paper.getBoundingClientRect();
      return [(e.clientX-box.left)*side/box.width, (e.clientY-box.top)*side/box.height];
    }
    paper.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0 || pointer !== null) return;
      pointer = e.pointerId;
      paper.setPointerCapture(pointer);
      const stroke = {points:[point(e)], thickness:Number(width.value)};
      strokes.push(stroke);
      draw(stroke);
      refresh();
    };
    function extend(e) {
      if (e.pointerId !== pointer) return;
      const stroke = strokes.at(-1);
      const start = stroke.points.length - 1;
      const events = e.getCoalescedEvents?.();
      for (const sample of events?.length ? events : [e]) {
        const p = point(sample);
        const last = stroke.points.at(-1);
        if (last[0] !== p[0] || last[1] !== p[1]) stroke.points.push(p);
      }
      if (stroke.points.length === start+1) return;
      draw(stroke, start);
      if (!frame) frame = requestAnimationFrame(refresh);
    }
    paper.onpointermove = extend;
    paper.onpointerup = e => {
      if (pointer !== e.pointerId) return;
      extend(e);
      pointer = null;
      // Replay a path as one stroke, so undo and reopening reproduce identical pixels.
      redraw();
    };
    paper.onpointercancel = paper.onlostpointercapture = e => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      strokes.pop();
      redraw();
    };
    width.oninput = () => pad.style.setProperty('--pen', width.value + 'px');
    undo.onclick = () => { strokes.pop(); redraw(); };
    clear.onclick = () => { strokes = []; redraw(); };
    open.onclick = () => {
      strokes = saved.slice();
      pointer = null;
      redraw();
      pad.showModal();
    };
    pad.querySelector('[data-close-pad]').onclick = () => pad.close();
    pad.onclose = () => {
      if (pointer !== null && paper.hasPointerCapture(pointer)) paper.releasePointerCapture(pointer);
      pointer = null;
      cancelAnimationFrame(frame);
      frame = 0;
    };
    apply.onclick = () => {
      if (!pixels || pointer !== null) return;
      saved = strokes.slice();
      const thumbnail = open.querySelector('canvas');
      paint(thumbnail, pixels);
      thumbnail.hidden = false;
      open.querySelector('svg').setAttribute('hidden', '');
      pad.close();
      onApply(pixels);
    };
  }

  function run(root, {model, image, meta}) {
    const get = query => root.querySelector(query);
    const all = query => root.querySelectorAll(query);
    const set = (key, value) => { get(`[data-value="${key}"]`).textContent = value; };
    function pixelValue(name, symbol, value) {
      const sub = document.createElement('sub');
      sub.textContent = 'i';
      get(`[data-value="${name}"]`).replaceChildren(symbol, sub, ' = ' + value);
    }
    const cards = all('[data-figure]');
    const graph = get('.vae-space svg');
    const buttons = all('[data-digit]');
    const noise = all('[data-eps]');
    const axes = all('[data-axis]');
    let label = 8, page = 0, step = 0, local = false;
    let x, q, eps, z, decoded, loss, view, pixel, mode, inputName;

    function choose(drawing = null) {
      const id = drawing ? null : label * 10 + page;
      x = drawing ?? image(id);
      inputName = drawing ? '내 손글씨' : 'Test #' + meta.indices[id];
      root.dataset.input = drawing ? 'drawing' : 'mnist';
      get('.vae-pencil span').textContent = drawing ? '수정하기' : '직접 그리기';
      q = model.encode(x);
      set('page', (page+1) + ' / 10');
      buttons.forEach((btn, d) => {
        const selected = !drawing && d === label;
        btn.setAttribute('aria-pressed', selected);
        btn.setAttribute('aria-label', `숫자 ${d}, 테스트 이미지 ${meta.indices[d*10+page]}`);
        paint(btn.firstChild, image(d*10+page), selected ? sage : ink);
      });
      const input = cards[0].querySelector('canvas');
      input.setAttribute('aria-label', inputName);
      paint(input, x, ink);
      const encoder = get('[data-section="0"]');
      activations(encoder, q);
      encoder.querySelector('tbody').innerHTML = indices.map(i => `<tr>
        <th>z${i?'₂':'₁'}</th><td>${fmt(q.mu[i])}</td><td>${fmt(q.logvar[i])}</td><td>${fmt(q.sigma[i])}</td></tr>`).join('');
      evaluate(normalPair(), 'sample');
      // Start at the pixel contributing most to reconstruction loss. Keep it fixed on resampling.
      pixel = loss.byPixel.indexOf(Math.max(...loss.byPixel));
      show(step);
    }

    function activations(panel, result) {
      panel.querySelectorAll('canvas').forEach((el, i) => {
        const values = i ? result.h2 : result.h1;
        paint(el, values, sage, Math.max(1e-6, ...values));
      });
    }

    function evaluate(next, source) {
      eps = next;
      mode = source;
      z = window.MnistModel.sample(q, eps);
      decoded = model.decode(z);
      loss = model.loss(x, q, decoded);
      paint(cards[1].querySelector('canvas'), decoded.pixels);
      set('bce', fmt(loss.bce, 2));
      set('kl', fmt(loss.kl, 2));
      set('total', fmt(loss.total, 2));
      const cents = v => Math.round(100 * v);
      set('equals', cents(loss.bce)+cents(loss.kl)===cents(loss.total) ? '=' : '≈');
    }

    function drawMap() {
      all('[data-view]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.view==='local') === local));
      view = plot(root, meta, q, z, root.dataset.input === 'drawing' ? null : label, local, step===1);
    }
    function sampleInfo(keepRange = false) {
      noise.forEach((slider, i) => {
        if (!keepRange) {
          const range = Math.max(3, Math.ceil(Math.abs(eps[i])));
          slider.min = -range;
          slider.max = range;
        }
        slider.value = eps[i];
        slider.setAttribute('aria-valuetext', fmt(eps[i]));
        set('eps'+i, fmt(eps[i]));
        set('calc'+i, `z${i?'₂':'₁'} ≈ ${fmt(q.mu[i])} + ${fmt(q.sigma[i],4)} × (${fmt(eps[i])}) ≈ ${fmt(z[i])}`);
      });
      set('source', {
        sample:'ε ∼ 𝒩(0, I)',
        mean:'ε = 0  ·  z = μ',
        manual:'직접 지정한 좌표'
      }[mode]);
      set('output', 'z = ' + pair(z));
    }

    function inspect() {
      const row = Math.floor(pixel / 28), col = pixel % 28;
      axes[0].value = row+1;
      axes[1].value = col+1;
      set('pixel', `(${row+1}, ${col+1})`);
      cards.forEach(card => {
        const cursor = card.querySelector('i');
        cursor.style.left = col * 100/28 + '%';
        cursor.style.top = row * 100/28 + '%';
      });
      const pixelLoss = fmt(loss.byPixel[pixel], 4);
      const delta = Math.abs(x[pixel] - decoded.pixels[pixel]);
      pixelValue('input', 'x', fmt(x[pixel]));
      pixelValue('output', 'x̂', fmt(decoded.pixels[pixel]));
      if (step===2) set('error', '|x − x̂| = ' + fmt(delta));
      else pixelValue('error', 'BCE', pixelLoss);
      set('compare', `픽셀 (${row+1}, ${col+1})  ·  sigmoid(${fmt(decoded.logits[pixel])}) ≈ ${fmt(decoded.pixels[pixel])}`);
      // The probabilities shown above can round to 0 or 1. Use logits for both log terms.
      const a = decoded.logits[pixel];
      const softplus = v => Math.max(v,0) + Math.log1p(Math.exp(-Math.abs(v)));
      set('terms', `픽셀 (${row+1}, ${col+1})  ·  ${fmt(x[pixel]*softplus(-a),4)} + ${fmt((1-x[pixel])*softplus(a),4)} ≈ ${pixelLoss}`);
      set('contribution', `784개 픽셀의 합  ≈  ${fmt(loss.bce)}`);
      set('dims', `KL₁ + KL₂ ≈ ${fmt(loss.byDim[0])} + ${fmt(loss.byDim[1])} ≈ ${fmt(loss.kl)}`);
    }

    function show(next) {
      step = next;
      root.dataset.stage = step;
      all('[data-step]').forEach((b,i) => {
        if (i===step) b.setAttribute('aria-current','step');
        else b.removeAttribute('aria-current');
      });
      all('[data-section]').forEach((el,i) => {el.hidden = step !== i;});
      get('[data-prev]').disabled = step===0;
      get('[data-next]').textContent = step===3 ? '처음으로 ↺' : stages[step+1]+' →';
      const compare = step>=2;
      get('.vae-space').hidden = compare;
      get('.vae-views').hidden = compare;
      cards[2].hidden = !compare;
      get('.vae-probe').hidden = !compare;
      cards.forEach(card => {card.querySelector('i').hidden=!compare;});
      if (compare) {
        const title = step===2 ? 'Absolute error' : 'Pixel BCE';
        cards[2].querySelector('figcaption').textContent = title;
        const error = cards[2].querySelector('canvas');
        error.setAttribute('aria-label',title);
        if (step===2) paint(error, x.map((v,i) => Math.abs(v - decoded.pixels[i])), rust);
        else paint(error, loss.byPixel, rust, Math.max(...loss.byPixel));
        inspect();
        set('latent', 'z = ' + pair(z));
        activations(get('[data-section="2"]'), decoded);
      } else {
        set('input', inputName);
        set('output', '28 × 28');
        drawMap();
        if (step===1) sampleInfo();
      }
      announce();
    }
    function announce() {
      set('status', `${stages[step]}, ${inputName}, z ${pair(z)}, Loss ${fmt(loss.total)} nats`);
    }
    function goStep(next) {
      local = next===1 && eps.every(v => Math.abs(v) <= 3.2);
      show(next);
      const nav = get('.vae-stages');
      if (nav.getBoundingClientRect().top < 0 || window.matchMedia('(max-width:900px)').matches) {
        nav.scrollIntoView({block:'start'});
      }
    }
    function resample(values, source, keepRange = false) {
      evaluate(values, source);
      sampleInfo(keepRange);
      drawMap();
      announce();
    }

    bindPad(root, pixels => {
      step = 0;
      local = false;
      choose(pixels);
      get('[data-step="0"]').focus({preventScroll:true});
      if (window.matchMedia('(max-width:900px)').matches) get('.vae-stages').scrollIntoView({block:'start'});
    });
    buttons.forEach((b,d) => b.onclick=()=>{label=d; choose();});
    all('[data-page]').forEach(b => b.onclick=()=>{
      page = (page + Number(b.dataset.page) + 10) % 10;
      choose();
    });
    all('[data-step]').forEach((b,i) => b.onclick=()=>goStep(i));
    get('[data-prev]').onclick = () => goStep(step-1);
    get('[data-next]').onclick = () => goStep((step+1)%4);
    all('[data-view]').forEach(b => b.onclick=()=>{
      local = b.dataset.view === 'local';
      drawMap();
    });
    get('[data-draw]').onclick = () => resample(normalPair(), 'sample');
    get('[data-mean]').onclick = () => resample([0,0], 'mean');
    noise.forEach((slider, i) => {
      slider.oninput = () => {
        const next = [...eps];
        next[i] = Number(slider.value);
        resample(next, 'manual', true);
      };
    });

    function track(el, action) {
      el.onpointerdown = e => {
        if (e.button!==0 || !e.isPrimary || !action(e)) return;
        el.setPointerCapture(e.pointerId);
      };
      el.onpointermove = e => {
        if (el.hasPointerCapture(e.pointerId)) action(e);
      };
    }
    track(graph, e => {
      if (step!==1) return false;
      const box = graph.getBoundingClientRect();
      const dx = (e.clientX - box.left) * 320 / box.width - 160;
      const dy = 160 - (e.clientY - box.top) * 320 / box.height;
      const vals = [dx,dy].map((offset, i) => {
        const coord = view.center[i] + limit(offset, -132, 132) / view.unit;
        return (coord - q.mu[i]) / q.sigma[i];
      });
      resample(vals, 'manual');
      return true;
    });
    cards.forEach(card => track(card.querySelector('.vae-image'), e => {
      if (step<2) return false;
      const box = e.currentTarget.getBoundingClientRect();
      const col = limit(Math.floor((e.clientX-box.left) * 28 / box.width),0,27);
      const row = limit(Math.floor((e.clientY-box.top) * 28 / box.height),0,27);
      pixel = row*28 + col;
      inspect();
      return true;
    }));
    axes.forEach(slider => slider.oninput = () => {
      pixel = (Number(axes[0].value)-1)*28 + Number(axes[1].value)-1;
      inspect();
    });
    choose();
  }
  async function mount(root) {
    root.innerHTML = '<h1>MNIST VAE</h1><p role="status">모델을 불러오는 중…</p>';
    try {
      const data = await (lab ??= load());
      if (!root.isConnected) return;
      root.innerHTML = markup(data.meta);
      run(root, data);
    } catch (error) {
      lab = null;
      console.error(error);
      root.innerHTML = '<h1>MNIST VAE</h1><p role="alert">모델을 불러오지 못했다.</p><button type="button">다시 시도</button>';
      root.querySelector('button').onclick = () => mount(root);
    }
  }
  return {mount, strip};
})();
