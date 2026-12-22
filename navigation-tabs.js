/* Independence QR: shared informational-link navigation.
 * Keep application workflows and explicit same-tab targets unchanged.
 * Historical policy snapshots are immutable and do not load this script.
 */
(() => {
    'use strict';

    const sitePages = new Set([
        'index.html', 'admin.html', 'help.html', 'manual.html',
        'resources.html', 'terms.html', 'privacy.html'
    ]);
    const referenceHosts = new Set([
        'machinolabs.com', 'stupidsimplecrazyfast.com', 'sscf.app',
        'clerk.com', 'stripe.com', 'www.cloudflare.com'
    ]);
    const pageName = path => path.split('/').pop() || 'index.html';

    function shouldOpenNewTab(link) {
        if (link.hasAttribute('download') || link.hasAttribute('data-keep-tab')) return false;
        // Existing application transitions explicitly use _self to preserve QR drafts.
        const target = (link.getAttribute('target') || '').toLowerCase();
        if (target && target !== '_blank') return false;

        const href = link.getAttribute('href');
        if (!href || href.startsWith('#')) return false;
        let url;
        try { url = new URL(href, location.href); } catch { return false; }
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
        // Dynamic Command Center links use this marker to return to an unfinished draft.
        if (url.searchParams.has('ppDraftReturn')) return false;

        if (url.origin === location.origin) {
            const destination = pageName(url.pathname);
            if (!sitePages.has(destination)) return false;
            // On-page sections and self-links stay in the current tab.
            return destination !== pageName(location.pathname) || url.search !== location.search;
        }
        // Only established informational/reference hosts; never redirect QR payload URLs.
        return referenceHosts.has(url.hostname);
    }

    function prepareLink(link) {
        if (!link || !shouldOpenNewTab(link)) return;
        link.setAttribute('target', '_blank');
        const rel = new Set((link.getAttribute('rel') || '').split(/\s+/).filter(Boolean));
        rel.add('noopener');
        rel.add('noreferrer');
        link.setAttribute('rel', Array.from(rel).join(' '));
    }

    const prepareExisting = () => document.querySelectorAll('a[href]').forEach(prepareLink);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', prepareExisting, { once: true });
    } else {
        prepareExisting();
    }
    // Also cover informational links created after initial page load.
    document.addEventListener('click', event => {
        const target = event.target;
        if (target && typeof target.closest === 'function') {
            prepareLink(target.closest('a[href]'));
        }
    }, true);
})();
