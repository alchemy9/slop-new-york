const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const root = path.join(__dirname, '..');
const context = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(root, 'js/i18n-zh.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'js/nyc-geodata.js'), 'utf8'), context);
const { text, matches } = context.window.NYC_ZH;

test('loading, live counts, locations and scale labels are Chinese', () => {
  assert.equal(text('Initializing Three.js r186 WebGPURenderer & TSL Shaders...'), '正在初始化三维渲染器与着色器…');
  assert.equal(text('Compiling Shaders & Render Pipelines... 42%'), '正在编译着色器与渲染管线… 42%');
  assert.equal(text('703 streets · 2,691 blocks'), '703 条街道 · 2,691 个街区');
  assert.equal(text('You are at W 42nd St & Broadway'), '当前位置：西第42街与百老汇');
  assert.equal(text('1 km'), '1 千米');
  assert.equal(text('500 m'), '500 米');
});

test('all shipped road and landmark names have Chinese display names without mutating data', () => {
  const geo = context.window.NYC.GEO;
  const before = JSON.stringify(geo);
  for (const name of [...geo.roads.map(r => r[0]), ...Object.keys(geo.landmarks)]) {
    assert.doesNotMatch(text(name), /[a-z]/i, name);
  }
  assert.equal(JSON.stringify(geo), before);
});

test('physical key names and vehicle identification codes stay readable', () => {
  for (const value of ['W', 'A', 'S', 'D', 'E', 'Q', 'V', 'H', 'M', '1', '7Y48A', 'M1']) {
    assert.equal(text(value), value);
  }
  assert.equal(text('Space'), '空格');
  assert.equal(text('Shift'), '上档键');
  assert.equal(text('N'), '北');
});

test('map search accepts English, Chinese, and Chinese ordinal street numbers', () => {
  assert.ok(matches('Broadway', 'broadway'));
  assert.ok(matches('Broadway', '百老汇'));
  assert.ok(matches('Empire State Building', '帝国大厦'));
  assert.ok(matches('5th Ave', '第五大道'));
  assert.ok(matches('W 125th St', '第一百二十五街'));
  assert.equal(matches('Wall St', '中央公园'), false);
});

test('compound names with punctuation translate as literal phrases', () => {
  assert.equal(text('Rockefeller Center (30 Rock) · near Broadway'), '洛克菲勒中心（广场30号） · 附近百老汇');
  assert.equal(text('  Grand Central & MetLife  '), '  中央车站与大都会人寿大厦  ');
});

test('all six billboard themes render Chinese text through the production drawing function', () => {
  const source = fs.readFileSync(path.join(root, 'js/tsl-materials.js'), 'utf8');
  const start = source.indexOf('function createBillboardCanvasTexture(');
  const end = source.indexOf('\nfunction createBillboardMaterial(', start);
  const drawn = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(_target, key) {
      if (key === 'fillText') return value => drawn.push(value);
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      return () => {};
    },
    set() { return true; }
  });
  const draw = vm.runInNewContext(`(${source.slice(start, end)})`, {
    zh: text,
    THREE: { CanvasTexture: class {}, SRGBColorSpace: 'srgb' },
    document: { createElement: () => ({ getContext: () => ctx }) }
  });
  for (let theme = 0; theme < 6; theme++) draw(theme);
  assert.ok(drawn.length > 20);
  for (const value of drawn) {
    assert.match(value, /[\u3400-\u9fff]/, value);
    assert.doesNotMatch(value, /[A-Za-z]/, value);
  }
});
