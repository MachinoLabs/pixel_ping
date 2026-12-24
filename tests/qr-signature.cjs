'use strict';
// Permanent maker signature regression: raster, vector, all tiers, no QR payload changes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DOMParser } = require('linkedom');
const root = { window: {} };
vm.runInNewContext(fs.readFileSync('qr-signature.js', 'utf8'), root, {filename:'qr-signature.js'});
const signature = root.window.independenceQrSignature;
assert.equal(signature.text, 'Powered by IndependenceQR.com');
assert.ok(Object.isFrozen(signature));
for (const width of [96, 300, 1024, 4096]) {
    const m = signature.geometry(width);
    assert.ok(m.height > 0);
    assert.equal(m.height / width, 0.085, 'footer scales with QR dimensions');
    assert.ok(m.iconSize < m.height && m.fontSize < m.height);
}
for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => signature.geometry(bad), /Invalid QR/);
}
const ops = [];
const ctx = {
    save(){ops.push('save');}, restore(){ops.push('restore');},
    fillRect(...a){ops.push(['rect',...a,this.fillStyle]);},
    fillText(...a){ops.push(['text',...a,this.fillStyle]);},
    measureText(s){return {width:s.length * 6.1};},
    set fillStyle(v){this._fillStyle=v;}, get fillStyle(){return this._fillStyle;}
};
const footerH=signature.drawCanvas(ctx, 12, 300, 300);
assert.equal(footerH, signature.geometry(300).height);
assert.deepEqual(ops[0], 'save');
assert.deepEqual(ops[ops.length-1], 'restore');
assert.deepEqual(ops[1], ['rect',12,300,300,footerH,'#ffffff']);
assert.ok(ops.some(op=>Array.isArray(op)&&op[0]==='text'&&op[1]===signature.text&&op[4]==='#222222'));
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#ff00ff"/><path d="M0 0h25" fill="#123456"/></svg>';
const output=signature.appendToSVG(svg, new DOMParser());
assert.ok(output.includes('Powered by IndependenceQR.com'), 'signed SVG includes attribution');
assert.ok(output.includes('viewBox="0 0 300 325.5"'), 'new SVG viewBox extends beneath QR');
assert.ok(output.includes('fill="#ff00ff"'), 'custom QR color preserved');
assert.ok(output.includes('fill="#123456"'), 'original QR art preserved as vector');
assert.ok(output.includes('fill="#222222"'), 'signature stays monochrome');
assert.ok(output.includes('fill="#ffffff"'), 'signature retains white backing');
assert.ok(output.indexOf('fill="#123456"') < output.indexOf('Powered by IndependenceQR.com'), 'signature added after original QR');
const index=fs.readFileSync('index.html','utf8');
const sw=fs.readFileSync('pixelping-sw.js','utf8');
assert.match(index, /<script defer src="qr-signature\.js"><\/script>/);
assert.match(sw, /ICON_CLIENT_URLS = \['qr-signature\.js'/);
assert.doesNotMatch(index, /if\s*\(isProUser\s*&&\s*watermark\)/);
assert.doesNotMatch(index, /watermark\.style\.display\s*=\s*isUnlocked\s*\?/);
assert.match(index, /signature\.drawCanvas\(ctx, 0, img\.height, img\.width\)/);
assert.match(index, /signature\.drawCanvas\(ctx, 248, 368, 320\)/);
assert.match(index, /signature\.appendToSVG\(await rawSvg\.text\(\)\)/);
assert.doesNotMatch(index, /qrCode\.download\(\{name:fileName, extension:'svg'\}\)/);
console.log('PASS: permanent black/white signature appended after QR in PNG, SVG and print paths; scaling and paid-tier visibility covered.');
