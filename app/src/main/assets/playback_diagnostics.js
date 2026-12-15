(function () {
    'use strict';
    if (location.origin !== 'https://music.youtube.com' || window !== window.top) {
        return;
    }
    if (window.__ssmusicPlaybackDiagnosticsInstalled) {
        window.__ssmusicInstallPlaybackDiagnostics();
        return;
    }
    window.__ssmusicPlaybackDiagnosticsInstalled = true;
    var sequence = 0;
    var mediaStates = new WeakMap();
    var methodsInstalled = false;

    function enabled() {
        return window.__ssmusicPlaybackLoggingEnabled === true
            && location.origin === 'https://music.youtube.com';
    }

    function write(message) {
        var bridge = window.ssmusicPlayback;
        if (enabled() && bridge && typeof bridge.logDiagnostic === 'function') {
            bridge.logDiagnostic(('Playback: ' + message).slice(0, 3000));
        }
    }

    function snapshot(media) {
        var state = mediaStates.get(media);
        if (!state) {
            state = {id: ++sequence, source: '', generation: 0, lastTimeUpdate: -Infinity};
            mediaStates.set(media, state);
        }
        var source = media.currentSrc || media.src;
        if (state.source !== source) {
            state.source = source;
            state.generation++;
        }
        var buffered = [];
        for (var i = 0; i < Math.min(media.buffered.length, 3); i++) {
            buffered.push(media.buffered.start(i).toFixed(2) + '-' + media.buffered.end(i).toFixed(2));
        }
        var page = media.closest('ytmusic-player-page');
        return 'media#' + state.id + ' source#' + state.generation
            + ' paused=' + media.paused + ' ended=' + media.ended
            + ' seeking=' + media.seeking + ' time=' + media.currentTime.toFixed(3)
            + ' duration=' + media.duration + ' ready=' + media.readyState
            + ' network=' + media.networkState + ' rate=' + media.playbackRate
            + ' muted=' + media.muted + ' volume=' + media.volume
            + ' buffered=[' + buffered.join(',') + '] error=' + (media.error ? media.error.code : 0)
            + ' playerState=' + (page ? page.getAttribute('player-ui-state') : 'none')
            + ' focus=' + document.hasFocus();
    }

    function caller() {
        return (new Error().stack || '').split('\n').slice(2, 8).map(function (line) {
            return line.replace(/(?:https?:\/\/|blob:|data:|file:|content:)\S+/g, function (source) {
                var position = /(:\d+:\d+)\)?$/.exec(source);
                return '[script]' + (position ? position[1] : '');
            }).slice(0, 300);
        }).join(' <- ');
    }

    function diagnose(callback) {
        try {
            callback();
        } catch (error) {
            var name = error && typeof error.name === 'string' ? error.name : 'Error';
            console.warn('ssYTMusic playback diagnostics failed: ' + name.slice(0, 40));
        }
    }

    function installMethods() {
        if (!enabled() || methodsInstalled) {
            return;
        }
        methodsInstalled = true;
        ['play', 'pause', 'load'].forEach(function (name) {
            var original = HTMLMediaElement.prototype[name];
            HTMLMediaElement.prototype[name] = function () {
                if (enabled() && this instanceof HTMLMediaElement) {
                    var media = this;
                    diagnose(function () {
                        write('call ' + name + ' ' + snapshot(media) + ' stack=' + caller());
                    });
                }
                return original.apply(this, arguments);
            };
        });
    }
    window.__ssmusicInstallPlaybackDiagnostics = installMethods;
    installMethods();

    ['play', 'playing', 'pause', 'waiting', 'stalled', 'seeking', 'seeked', 'ended',
        'emptied', 'loadstart', 'loadedmetadata', 'durationchange', 'suspend', 'error',
        'abort', 'ratechange', 'timeupdate'].forEach(function (name) {
        document.addEventListener(name, function (event) {
            if (!enabled() || !(event.target instanceof HTMLMediaElement)) {
                return;
            }
            diagnose(function () {
                var details = snapshot(event.target);
                if (name === 'timeupdate') {
                    var state = mediaStates.get(event.target);
                    var now = performance.now();
                    if (now - state.lastTimeUpdate < 5000) {
                        return;
                    }
                    state.lastTimeUpdate = now;
                }
                write('event ' + name + ' trusted=' + event.isTrusted + ' ' + details);
            });
        }, true);
    });
    ['yt-player-video-changed', 'yt-navigate-start', 'yt-navigate-finish'].forEach(function (name) {
        document.addEventListener(name, function () { write('page event ' + name); }, true);
    });
}());
