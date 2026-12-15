const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = fs.readFileSync(path.resolve(__dirname, '../../main/assets/kid_mode.js'), 'utf8');
const diagnostics = fs.readFileSync(path.resolve(__dirname, '../../main/assets/playback_diagnostics.js'), 'utf8');
let browser;
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
});
after(async () => {
    await browser?.close();
});

async function open(t, initialList = 'PLSelected', diagnosticsOrder = null) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    t.after(async () => {
        await page.close();
        assert.deepEqual(errors, []);
    });
    await page.route('**/*', route => route.fulfill({
        contentType: 'text/html',
        body: `<ytmusic-playlist-shelf-renderer>
          <ytmusic-responsive-list-item-renderer>
            <a href="/watch?v=AAAAAAAAAAA&list=PLSelected">First song</a>
          </ytmusic-responsive-list-item-renderer>
          <ytmusic-responsive-list-item-renderer>
            <a href="/watch?v=BBBBBBBBBBB&list=PLSelected">Second song</a>
          </ytmusic-responsive-list-item-renderer>
        </ytmusic-playlist-shelf-renderer>
        <div id="movie_player"><video></video></div>`
    }));
    await page.goto('https://music.youtube.com/playlist?list=PLSelected');
    await page.evaluate(list => {
        window.track = { id: 'AAAAAAAAAAA', list, source: 'blob:verified-song' };
        window.calls = { play: 0, pause: 0 };
        window.media = document.querySelector('video');
        let paused = true;
        Object.defineProperties(window.media, {
            paused: { get: () => paused },
            currentSrc: { get: () => window.track.source }
        });
        HTMLMediaElement.prototype.play = function () {
            window.calls.play++;
            paused = false;
            return Promise.resolve();
        };
        HTMLMediaElement.prototype.pause = function () {
            window.calls.pause++;
            paused = true;
        };
        const api = document.getElementById('movie_player');
        api.getVideoData = () => ({ video_id: window.track.id });
        api.getPlaylistId = () => window.track.list;
        api.getPlaylist = () => ['AAAAAAAAAAA', 'BBBBBBBBBBB'];
        api.getPlaylistIndex = () => 0;
    }, initialList);
    if (diagnosticsOrder) {
        await page.evaluate(() => {
            window.__ssmusicPlaybackLoggingEnabled = true;
            window.messages = [];
            window.ssmusicPlayback = { logDiagnostic: message => window.messages.push(message) };
        });
    }
    if (diagnosticsOrder === 'before') await page.evaluate(diagnostics);
    await page.evaluate(script);
    await page.waitForFunction(() => sessionStorage.getItem('ssmusic.kid.playlist.v1'));
    if (diagnosticsOrder === 'after') await page.evaluate(diagnostics);
    return page;
}

test('a verified playing song is not paused by temporary missing playlist metadata', async t => {
    const page = await open(t);
    await page.evaluate(() => window.media.play());
    for (const list of ['', null, undefined, 'PLSelected']) {
        await page.evaluate(async list => {
            window.track.list = list;
            for (let i = 0; i < 5; i++) {
                window.media.dispatchEvent(new Event('timeupdate'));
                document.body.className = 'tick-' + i;
                document.body.appendChild(document.createElement('span'));
                await new Promise(resolve => setTimeout(resolve, 0));
            }
        }, list);
        assert.deepEqual(await page.evaluate(() => ({
            paused: window.media.paused, calls: window.calls
        })), { paused: false, calls: { play: 1, pause: 0 } });
    }
});

test('a missing playlist cannot authorize initial playback', async t => {
    const page = await open(t, '');
    assert.equal(await page.evaluate(() => window.media.play().then(
        () => 'allowed', error => error.name)), 'NotAllowedError');
    assert.equal(await page.evaluate(() => window.calls.play), 0);
});

test('verified playback is revoked for new sources, tracks, playlists, or player transitions', async t => {
    for (const change of ['source', 'src', 'player', 'media', 'member', 'nonmember',
        'unknown', 'playlist', 'loadstart', 'emptied', 'track-event']) {
        const page = await open(t);
        await page.evaluate(() => window.media.play());
        await page.evaluate(change => {
            window.track.list = '';
            if (change === 'source') window.track.source = 'blob:unverified-source';
            if (change === 'src') window.media.setAttribute('src', '/unverified-media');
            if (change === 'player') {
                const api = document.getElementById('movie_player');
                const replacement = api.cloneNode(false);
                replacement.getVideoData = api.getVideoData;
                replacement.getPlaylistId = api.getPlaylistId;
                replacement.appendChild(window.media);
                api.replaceWith(replacement);
            }
            if (change === 'media') {
                const replacement = document.createElement('video');
                for (const key of ['paused', 'currentSrc']) {
                    Object.defineProperty(replacement, key, Object.getOwnPropertyDescriptor(window.media, key));
                }
                window.media.replaceWith(replacement);
                window.media = replacement;
            }
            if (change === 'member') window.track.id = 'BBBBBBBBBBB';
            if (change === 'nonmember') window.track.id = 'XXXXXXXXXXX';
            if (change === 'unknown') window.track.id = '';
            if (change === 'playlist') window.track.list = 'PLOther';
            if (change === 'loadstart') window.media.dispatchEvent(new Event('loadstart'));
            if (change === 'emptied') window.media.dispatchEvent(new Event('emptied'));
            if (change === 'track-event') document.dispatchEvent(new Event('yt-player-video-changed'));
            window.media.dispatchEvent(new Event('timeupdate'));
        }, change);
        assert.equal(await page.evaluate(() => window.media.paused), true, change);
        assert.equal(await page.evaluate(() => window.media.play().then(
            () => 'allowed', error => error.name)), 'NotAllowedError', change);
        assert.equal(await page.evaluate(() => window.calls.play), 1, change);
        await page.evaluate(() => { window.track.list = ''; });
        assert.equal(await page.evaluate(() => window.media.play().then(
            () => 'allowed', error => error.name)), 'NotAllowedError', change);
        await page.evaluate(() => {
            window.track.id = 'BBBBBBBBBBB';
            window.track.list = 'PLSelected';
            window.track.source = 'blob:second-verified-song';
            return window.media.play();
        });
        assert.equal(await page.evaluate(() => window.media.paused), false, change);
    }
});

test('metadata recovery never resumes an intentional pause', async t => {
    const page = await open(t);
    await page.evaluate(() => window.media.play());
    await page.evaluate(() => {
        window.media.pause();
        window.track.list = '';
        window.media.dispatchEvent(new Event('timeupdate'));
        window.track.list = 'PLSelected';
        document.dispatchEvent(new Event('yt-page-data-updated'));
    });

    await page.waitForTimeout(50);
    assert.deepEqual(await page.evaluate(() => ({
        paused: window.media.paused, calls: window.calls
    })), { paused: true, calls: { play: 1, pause: 1 } });
    await page.evaluate(() => window.media.play());
    assert.equal(await page.evaluate(() => window.media.paused), false);
});

test('verbose diagnostics preserve Kid mode rejection regardless of installation order', async t => {
    for (const order of ['before', 'after']) {
        const page = await open(t, 'PLSelected', order);
        await page.evaluate(() => window.media.play());
        await page.evaluate(() => { window.track.id = 'XXXXXXXXXXX'; });
        assert.equal(await page.evaluate(() => window.media.play().then(
            () => 'allowed', error => error.name)), 'NotAllowedError', order);
        assert.equal(await page.evaluate(() => window.calls.play), 1, order);
        assert.equal(await page.evaluate(() => window.media.paused), true, order);
        assert.ok(await page.evaluate(() => window.messages.some(message =>
            message.startsWith('Playback: call pause '))), order);
    }
});
