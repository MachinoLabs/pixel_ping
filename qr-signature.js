/* Independence QR: subtle permanent monochrome maker's signature for exports.
 * This decorates the OUTPUT ONLY. Never alter QR data, pixels, quiet zone or routing.
 * The signature is outside the QR square and is present for every account tier.
 */
(() => {
    'use strict';
    const SIGNATURE = 'Powered by IndependenceQR.com';
    const INK = '#222222', PAPER = '#ffffff', SVG_NS = 'http://www.w3.org/2000/svg';
    const MODULES = [
        [0, 0, 9, 9, INK], [2, 2, 5, 5, PAPER], [3.5, 3.5, 2, 2, INK],
        [15, 0, 9, 9, INK], [17, 2, 5, 5, PAPER], [18.5, 3.5, 2, 2, INK],
        [0, 15, 9, 9, INK], [2, 17, 5, 5, PAPER], [3.5, 18.5, 2, 2, INK],
        [13, 13, 4, 4, INK], [20, 13, 4, 4, INK],
        [13, 20, 4, 4, INK], [20, 20, 4, 4, INK], [18, 17, 2, 2, INK]
    ];
    function geometry(qrWidth) {
        if (!Number.isFinite(qrWidth) || qrWidth <= 0) throw new Error('Invalid QR graphic size.');
        return {
            height: qrWidth * 0.085,
            iconSize: qrWidth * 0.047,
            fontSize: qrWidth * 0.036,
            gap: qrWidth * 0.015
        };
    }
    // Draw only within the new white footer band, never over the QR or its quiet zone.
    function drawCanvas(ctx, qrLeft, qrBottom, qrWidth) {
        const m = geometry(qrWidth);
        ctx.save();
        ctx.fillStyle = PAPER;
        ctx.fillRect(qrLeft, qrBottom, qrWidth, m.height);
        ctx.font = '600 ' + m.fontSize + 'px Arial, Helvetica, sans-serif';
        const textWidth = ctx.measureText(SIGNATURE).width;
        const total = m.iconSize + m.gap + textWidth;
        const start = qrLeft + (qrWidth - total) / 2;
        const top = qrBottom + (m.height - m.iconSize) / 2;
        const scale = m.iconSize / 24;
        for (const [x, y, w, h, color] of MODULES) {
            ctx.fillStyle = color;
            ctx.fillRect(start + x * scale, top + y * scale, w * scale, h * scale);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = INK;
        ctx.fillText(SIGNATURE, start + m.iconSize + m.gap, qrBottom + m.height / 2);
        ctx.restore();
        return m.height;
    }
    // Preserve the original QR SVG as a nested *vector* SVG, add a separate footer.
    function appendToSVG(xml, parser = new DOMParser()) {
        const doc = parser.parseFromString(xml, 'image/svg+xml');
        const qr = doc.documentElement;
        if (!qr || qr.localName !== 'svg' || doc.querySelector('parsererror')) {
            throw new Error('QR SVG could not be read for export.');
        }
        const viewBox = (qr.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
        const rawWidth = Number.parseFloat(qr.getAttribute('width'));
        const rawHeight = Number.parseFloat(qr.getAttribute('height'));
        const width = Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : viewBox[2];
        const height = Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : viewBox[3];
        if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
            throw new Error('QR SVG dimensions are invalid.');
        }
        const m = geometry(width);
        const outer = doc.createElementNS(SVG_NS, 'svg');
        outer.setAttribute('xmlns', SVG_NS);
        outer.setAttribute('width', width + 'px');
        outer.setAttribute('height', (height + m.height) + 'px');
        outer.setAttribute('viewBox', '0 0 ' + width + ' ' + (height + m.height));
        qr.setAttribute('x', '0');
        qr.setAttribute('y', '0');
        qr.setAttribute('width', String(width));
        qr.setAttribute('height', String(height));
        outer.appendChild(qr);
        const add = (parent, tag, attrs) => {
            const element = doc.createElementNS(SVG_NS, tag);
            for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
            parent.appendChild(element);
            return element;
        };
        add(outer, 'rect', {x: 0, y: height, width, height: m.height, fill: PAPER});
        // Approximate the text width using conservative Helvetica metrics to center icon + text.
        // textLength is not fixed, so the glyphs remain natural across browser/PDF rendering.
        const estimatedTextWidth = SIGNATURE.length * m.fontSize * 0.51;
        const x = (width - (m.iconSize + m.gap + estimatedTextWidth)) / 2;
        const top = height + (m.height - m.iconSize) / 2;
        const icon = add(outer, 'g', {transform: 'translate(' + x + ' ' + top + ') scale(' + m.iconSize / 24 + ')'});
        for (const [mx, my, w, h, color] of MODULES) {
            add(icon, 'rect', {x: mx, y: my, width: w, height: h, fill: color});
        }
        const label = add(outer, 'text', {
            x: x + m.iconSize + m.gap, y: height + m.height / 2,
            'font-family': 'Arial, Helvetica, sans-serif',
            'font-size': m.fontSize, 'font-weight': 600,
            'dominant-baseline': 'middle', fill: INK
        });
        label.textContent = SIGNATURE;
        return '<?xml version="1.0" encoding="UTF-8"?>\n' + outer.outerHTML;
    }
    window.independenceQrSignature = Object.freeze({
        text: SIGNATURE, geometry, drawCanvas, appendToSVG
    });
})();
