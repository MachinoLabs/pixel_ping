'use strict';
// Guard the shared Generator defaults and Clear Form & Canvas reset contract.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
const match = source.match(/const defaults\s*=\s*(\{[\s\S]*?\})\s*;/);
assert.ok(match, 'Generator default settings must be present');
const defaults = vm.runInNewContext('(' + match[1] + ')');
assert.equal(defaults.colorDots, '#000000', 'new QR data color is black');
assert.equal(defaults.colorCorners, '#000000', 'new QR eye color is black');
assert.equal(defaults.colorBg, '#ffffff', 'new QR background stays white');

const initial = source.match(/const activeSettings\s*=\s*\(isProUser\s*&&\s*savedBrandKit\)\s*\?\s*savedBrandKit\s*:\s*defaults/);
assert.ok(initial, 'keep saved paid Brand Kits intact; otherwise start from defaults');
for (const key of ['colorDots', 'colorCorners', 'colorBg']) {
    assert.ok(source.includes('styleInputs.' + key + '.value = activeSettings.' + key + ';'),
        'initial color picker must use the chosen defaults or Brand Kit for ' + key);
}
const start = source.indexOf("document.getElementById('btn-clear').addEventListener('click', () => {");
const end = source.indexOf('const infoBtn = document.getElementById("infoBtn");', start);
assert.ok(start >= 0 && end > start, 'Clear Form & Canvas handler must exist');
const clear = source.slice(start, end);
for (const key of ['colorDots', 'colorCorners', 'colorBg']) {
    assert.ok(clear.includes('styleInputs.' + key + '.value = defaults.' + key + ';'),
        'Clear Form & Canvas must restore the shared ' + key + ' default');
}
assert.match(clear, /workspaceDesignEdited\s*=\s*true/, 'clear must prevent a late Brand Kit reapply');
assert.match(clear, /updateQR\(\);/, 'clear must re-render the QR');
assert.match(source, /styleInputs\.colorDots\.value = item\.styles\.colorDots/, 'old saved QR designs remain restorable');
assert.match(source, /styleInputs\.colorCorners\.value = item\.styles\.colorCorners/, 'old saved QR eye colors remain restorable');
assert.match(source, /const settings = savedBrandKit \|\| defaults;/, 'workspace brand-kit override remains intact');

const sw = fs.readFileSync('pixelping-sw.js', 'utf8');
assert.match(sw, /pixelping-static-v84-independenceqr-black-white-default-20261224/,
    'offline cache must advance with the new HTML defaults');
console.log('PASS: black/white initial QR defaults and Clear Form & Canvas reset; saved QR designs/Brand Kits preserved.');
