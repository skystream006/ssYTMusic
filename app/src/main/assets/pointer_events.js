(function () {
    'use strict';
    if (location.origin !== 'https://music.youtube.com' || window !== window.top
            || window.__ssmusicPointerEventsInstalled) {
        return;
    }
    window.__ssmusicPointerEventsInstalled = true;

    var layout = 'html > body > ytmusic-app > ytmusic-app-layout';
    var containers = 'html,html > body,html > body > ytmusic-app,' + layout
        + ',' + layout + ' > #layout'
        + ',' + layout + ' > #content'
        + ',' + layout + ' > #layout > #content'
        + ',' + layout + ' > ytmusic-nav-bar'
        + ',' + layout + ' > #nav-bar'
        + ',' + layout + ' > #nav-bar > ytmusic-nav-bar'
        + ',' + layout + ' > #layout > #nav-bar';
    var restricted = '[inert],[hidden],[disabled],[aria-hidden="true"],[aria-disabled="true"]';
    var dialogs = 'dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"],'
        + 'tp-yt-paper-dialog,tp-yt-iron-dropdown,tp-yt-iron-overlay-backdrop';
    var owned = new Map();
    var timer = null;
    var suspended = false;
    var lastBlock = 'not-checked';

    function hasVisibleStyle(node, includeTransparent) {
        for (var ancestor = node; ancestor; ancestor = ancestor.parentElement) {
            var style = getComputedStyle(ancestor);
            if (style.display === 'none' || style.visibility !== 'visible'
                    || !includeTransparent && style.opacity === '0') {
                return false;
            }
        }
        return true;
    }

    function blockingReason() {
        if (window.__ssmusicKidModeInstalled) {
            return 'kid-mode';
        }
        if (document.fullscreenElement || document.webkitFullscreenElement
                || Array.from(document.querySelectorAll('video')).some(function (media) {
                    return media.webkitDisplayingFullscreen;
                })) {
            return 'fullscreen';
        }
        if (document.querySelector('ytmusic-app-layout[player-ui-state="PLAYER_PAGE_OPEN"],'
                + 'ytmusic-player-page[player-ui-state="PLAYER_PAGE_OPEN"]')) {
            return 'expanded-player';
        }
        // An opening modal can still be transparent. Only a closed, click-through
        // backdrop can be ignored even when it still has a visible box.
        var dialog = Array.from(document.querySelectorAll(dialogs)).find(function (node) {
            if (node.matches('tp-yt-iron-overlay-backdrop:not([opened])')
                    && getComputedStyle(node).pointerEvents === 'none') {
                return false;
            }
            var rect = node.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 && hasVisibleStyle(node, true);
        });
        return dialog ? 'dialog:' + dialog.localName.slice(0, 64) : '';
    }

    function restore() {
        owned.forEach(function (previous, node) {
            // Do not overwrite a newer inline value supplied by the page.
            if (node.style.getPropertyValue('pointer-events') === 'auto'
                    && node.style.getPropertyPriority('pointer-events') === 'important') {
                if (previous.value) {
                    node.style.setProperty('pointer-events', previous.value, previous.priority);
                } else {
                    node.style.removeProperty('pointer-events');
                }
            }
        });
        owned.clear();
    }

    function eligible(node) {
        // Fixed or out-of-flow content can be visible even when its wrapper has no box.
        if (!node.isConnected || node.closest(restricted) || !hasVisibleStyle(node)) {
            return false;
        }
        // Ancestors are visited first. Never cross a still-disabled, unhandled wrapper.
        for (var ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
            if (getComputedStyle(ancestor).pointerEvents === 'none') {
                return false;
            }
        }
        return getComputedStyle(node).pointerEvents === 'none';
    }

    function apply() {
        clearTimeout(timer);
        timer = null;
        observer.disconnect();
        try {
            // Recheck the site's cascade without our overrides, including inherited values.
            restore();
            lastBlock = suspended ? 'suspended' : blockingReason();
            if (!lastBlock) {
                document.querySelectorAll(containers).forEach(function (node) {
                    if (eligible(node)) {
                        owned.set(node, {
                            value: node.style.getPropertyValue('pointer-events'),
                            priority: node.style.getPropertyPriority('pointer-events')
                        });
                        node.style.setProperty('pointer-events', 'auto', 'important');
                    }
                });
            }
        } finally {
            if (!suspended) {
                observe();
            }
        }
    }

    function schedule() {
        if (!suspended && timer === null) {
            timer = setTimeout(apply, 0);
        }
    }

    var observer = new MutationObserver(schedule);
    function observe() {
        observer.observe(document, {
            childList: true, subtree: true, attributes: true,
            attributeFilter: ['style', 'class', 'id', 'hidden', 'inert', 'disabled',
                'aria-hidden', 'aria-disabled', 'aria-modal', 'role', 'open', 'opened',
                'player-ui-state']
        });
    }

    ['yt-navigate-finish', 'yt-page-data-updated', 'fullscreenchange', 'webkitfullscreenchange',
        'webkitbeginfullscreen', 'webkitendfullscreen', 'transitionend', 'animationend', 'load']
        .forEach(function (name) {
            document.addEventListener(name, schedule, true);
        });
    window.addEventListener('resize', schedule);
    window.addEventListener('pagehide', function () {
        suspended = true;
        clearTimeout(timer);
        timer = null;
        observer.disconnect();
        restore();
    });
    function refresh() {
        suspended = false;
        apply();
    }
    window.addEventListener('pageshow', refresh);
    window.__ssmusicRefreshPointerEvents = refresh;
    window.__ssmusicDescribePointerRecovery = function () {
        return (suspended ? 'suspended' : lastBlock || 'unblocked') + ',overrides=' + owned.size;
    };
    apply();
}());
