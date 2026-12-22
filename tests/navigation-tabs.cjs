'use strict';
// Regression coverage for the single shared informational navigation policy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const script = fs.readFileSync('navigation-tabs.js', 'utf8');
function load(page, html) {
    const { document, window } = parseHTML('<!doctype html><html><head></head><body>' + html + '</body></html>');
    const location = new URL('https://independenceqr.com/' + page);
    vm.runInNewContext(script, { document, location, URL, Set, Array }, { filename: 'navigation-tabs.js' });
    document.dispatchEvent(new window.Event('DOMContentLoaded'));
    return { document, window };
}
function expectLink(doc, id, target) {
    const link = doc.getElementById(id);
    assert.equal(link.getAttribute('target'), target, id + ' target');
    if (target === '_blank') {
        const rel = link.getAttribute('rel') || '';
        assert.match(rel, /\bnoopener\b/, id + ' opener isolation');
        assert.match(rel, /\bnoreferrer\b/, id + ' referrer isolation');
    }
}
const { document, window } = load('admin.html',
    '<a id="billing" href="help.html#account-recovery">Billing guide</a>' +
    '<a id="manual" href="manual.html">Manual</a>' +
    '<a id="books" href="resources.html">Resources</a>' +
    '<a id="policy" href="terms.html" rel="nofollow">Terms</a>' +
    '<a id="brand" href="https://machinolabs.com">Machino Labs</a>' +
    '<a id="stripe" href="https://stripe.com/privacy">Stripe privacy</a>' +
    '<a id="draft" href="index.html?ppDraftReturn=1" target="_self">Restore draft</a>' +
    '<a id="same" href="admin.html#account-center">On-page</a>' +
    '<a id="fragment" href="#account-center">Jump</a>' +
    '<a id="email" href="mailto:support@independenceqr.com">Mail</a>' +
    '<a id="phone" href="tel:5551234567">Call</a>' +
    '<a id="download" href="downloads/guide.pdf" download>PDF</a>' +
    '<a id="route" href="https://example.net/customer-qr">Customer URL</a>' +
    '<a id="checkout" href="/api/checkout">Checkout</a>' +
    '<a id="keep" href="privacy.html" data-keep-tab>Explicit exception</a>'
);
for (const id of ['billing', 'manual', 'books', 'policy', 'brand', 'stripe']) expectLink(document, id, '_blank');
assert.match(document.getElementById('policy').getAttribute('rel'), /\bnofollow\b/, 'existing rel preserved');
for (const id of ['same', 'fragment', 'email', 'phone', 'download', 'route', 'checkout', 'keep'])
    expectLink(document, id, null);
expectLink(document, 'draft', '_self');
assert.equal(document.getElementById('billing').getAttribute('href'), 'help.html#account-recovery', 'preserve anchor and URL');

// Generator-to-Command-Center draft persistence explicitly overrides the common rule.
const fromGenerator = load('index.html',
    '<a id="draft" href="admin.html" target="_self">Command Center</a>' +
    '<a id="info" href="help.html">Help</a>' +
    '<a id="same" href="index.html#pricing-grid">Pricing</a>');
expectLink(fromGenerator.document, 'draft', '_self');
expectLink(fromGenerator.document, 'info', '_blank');
expectLink(fromGenerator.document, 'same', null);

// Document-to-document navigation opens a fresh tab, but on-page anchors do not.
const fromHelp = load('help.html',
    '<a id="privacy" href="privacy.html">Privacy</a>' +
    '<a id="section" href="help.html#faq">FAQ</a>');
expectLink(fromHelp.document, 'privacy', '_blank');
expectLink(fromHelp.document, 'section', null);

// Draft-return links generated after initial load must also remain in the current tab.
const dynamicDraft = document.createElement('a');
dynamicDraft.id = 'dynamic-draft';
dynamicDraft.href = 'index.html?ppDraftReturn=1';
document.body.appendChild(dynamicDraft);
dynamicDraft.dispatchEvent(new window.Event('click', { bubbles: true }));
expectLink(document, 'dynamic-draft', null);

// Delegated capture prepares links that the application adds later.
const late = document.createElement('a');
late.id = 'late-help';
late.href = 'manual.html';
document.body.appendChild(late);
late.dispatchEvent(new window.Event('click', { bubbles: true }));
expectLink(document, 'late-help', '_blank');

console.log('PASS: informational links open new tabs; draft, in-page, downloads, account/checkout, and customer URLs remain untouched.');
