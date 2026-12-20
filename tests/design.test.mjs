import { readFile, readdir } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../docs/digit-model/model.test.mjs';

const src=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
test('Home density integrates to one when the component means coincide and separate',async()=>{
  const window={};
  runInNewContext(await src('assets/field.js'),{window});
  for(const gap of [0,3.6,5]){
    let total=0;
    for(let i=-100;i<=100;i++)for(let j=-100;j<=100;j++){
      total+=window.DensityField.density(i/10,j/10,gap)*.01;
    }
    assert.ok(Math.abs(1-total)<1e-8);
  }
});

test('Playground links every standalone experiment and the original KL renderer',async()=>{
  const app=await src('app.js');
  const labs=runInNewContext(app.slice(app.indexOf('  const toolsByTopic='),app.indexOf('  function renderPlayground'))+'labs');
  const demos=(await readdir(new URL('../demos/',import.meta.url))).filter(f=>f.endsWith('.html'));
  assert.deepEqual(Object.keys(labs).sort(),[...demos.map(f=>f.slice(0,-5)),'normal-kl'].sort());
  for(const file of demos)assert.match(await src('demos/'+file),/href="demo-theme.css"/);
  const html=await src('index.html');
  assert.match(html,/assets\/mnist-lab\.js/);
  assert.doesNotMatch(app+html,/Generative Model Studio|Personal academic notes|Handwriting\.|UCI Optdigits/i);
  assert.match(html,/class="back-top"/);
  assert.match(html,/href="#\/playground"/);
});

test('The reading palette and the selected web fonts ship with both layouts', async () => {
  const css = await src('styles.css');
  const theme = await src('demos/demo-theme.css');
  for (const [name, color] of Object.entries({
    paper: '#fff', ink: '#25272a', copy: '#303338', muted: '#62666b', faint: '#767b80',
    line: '#e5e7e8', accent: '#557b3e', 'accent-hover': '#355a24', 'accent-light': '#b3d989', wash: '#f7f8f6'
  })) assert.ok(css.includes('--' + name + ':' + color + ';'), name);
  for (const family of ['bricolagegrotesque', 'sourcesans3']) {
    const file = 'assets/type/' + family + '.woff2';
    assert.ok(css.includes(file));
    assert.ok(theme.includes('../' + file));
    const bytes = await readFile(new URL('../' + file, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'wOF2');
    assert.match(await src('assets/type/' + family + '-OFL.txt'), /SIL OPEN FONT LICENSE/);
  }
});
