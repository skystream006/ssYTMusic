const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = fs.readFileSync(path.resolve(__dirname, '../../main/assets/playback_diagnostics.js'), 'utf8');
let browser;
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
});
after(async () => {
    await browser?.close();
});

async function open(t, enabled = true, origin = 'https://music.youtube.com') {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    t.after(async () => {
        await page.close();
        assert.deepEqual(errors, []);
    });
    await page.route('**/*', route => route.fulfill({
        contentType: 'text/html',
        body: '<ytmusic-player-page player-ui-state="PLAYER_PAGE_OPEN"><video></video></ytmusic-player-page>'
    }));
    await page.goto(origin + '/fixture');
    await page.evaluate(enabled => {
        window.__ssmusicPlaybackLoggingEnabled = enabled;
        window.messages = [];
        window.calls = [];
        window.ssmusicPlayback = { logDiagnostic: message => window.messages.push(message) };
        window.playResult = Promise.resolve('native result');
        for (const name of ['play', 'pause', 'load']) {
            HTMLMediaElement.prototype[name] = function (argument) {
                window.calls.push({ name, correctReceiver: this === window.media, argument });
                if (window.failNative && name === 'pause') throw new TypeError('native pause failure');
                return name === 'play' ? window.playResult : undefined;
            };
        }
        window.originalPause = HTMLMediaElement.prototype.pause;
        window.media = document.querySelector('video');
        Object.defineProperties(window.media, {
            currentSrc: { get: () => 'https://example.com/private-audio?token=secret-audio' },
            currentTime: { get: () => 12.5 },
            buffered: { get: () => ({ length: 1, start: () => 0, end: () => 35 }) }
        });
    }, enabled);
    await page.evaluate(script);
    return page;
}

test('diagnostics are opt-in, idempotent, and preserve native calls and promise identity', async t => {
    const page = await open(t, false);
    assert.equal(await page.evaluate(() => HTMLMediaElement.prototype.pause === window.originalPause), true);
    assert.equal(await page.evaluate(() => window.media.play('first') === window.playResult), true);
    assert.deepEqual(await page.evaluate(() => window.messages), []);
    await page.evaluate(() => {
        window.__ssmusicPlaybackLoggingEnabled = true;
    });
    await page.evaluate(script);
    await page.evaluate(() => { window.installedPause = HTMLMediaElement.prototype.pause; });
    await page.evaluate(script);
    assert.equal(await page.evaluate(() => window.installedPause === HTMLMediaElement.prototype.pause), true);
    await page.evaluate(() => window.media.pause('second'));
    assert.equal(await page.evaluate(() => window.messages.filter(message =>
        message.startsWith('Playback: call pause ')).length), 1);
    const count = await page.evaluate(() => window.messages.length);
    await page.evaluate(() => {
        window.__ssmusicPlaybackLoggingEnabled = false;
        window.media.load('third');
        window.media.dispatchEvent(new Event('waiting'));
    });
    assert.equal(await page.evaluate(() => window.messages.length), count);
    assert.deepEqual(await page.evaluate(() => window.calls), [
        { name: 'play', correctReceiver: true, argument: 'first' },
        { name: 'pause', correctReceiver: true, argument: 'second' },
        { name: 'load', correctReceiver: true, argument: 'third' }
    ]);
});

test('events describe buffering and interruptions without forcing playback or exposing URLs', async t => {
    const page = await open(t);
    await page.evaluate(() => {
        for (const name of ['waiting', 'stalled', 'pause', 'playing', 'error']) {
            window.media.dispatchEvent(new Event(name));
        }
        for (let i = 0; i < 20; i++) window.media.dispatchEvent(new Event('timeupdate'));
    });
    const messages = await page.evaluate(() => window.messages);
    for (const name of ['waiting', 'stalled', 'pause', 'playing', 'error']) {
        assert.ok(messages.some(message => message.startsWith('Playback: event ' + name + ' ')), name);
    }
    assert.equal(messages.filter(message => message.startsWith('Playback: event timeupdate ')).length, 1);
    assert.ok(messages[0].includes('media#1 source#1'));
    assert.ok(messages[0].includes('time=12.500'));
    assert.ok(messages[0].includes('buffered=[0.00-35.00]'));
    assert.deepEqual(await page.evaluate(() => window.calls), []);
    await page.evaluate('window.media.pause();\n//# sourceURL=https://example.com/player.js?token=secret-stack(value)');
    const output = (await page.evaluate(() => window.messages)).join('\n');
    assert.ok(output.includes('stack='));
    assert.ok(!output.includes('example.com'));
    assert.ok(!output.includes('secret-audio'));
    assert.ok(!output.includes('secret-stack'));
});

test('logging failures do not block playback or replace original errors', async t => {
    const page = await open(t);
    const warnings = [];
    page.on('console', message => { if (message.type() === 'warning') warnings.push(message.text()); });
    assert.equal(await page.evaluate(() => {
        window.ssmusicPlayback.logDiagnostic = () => { throw new Error('sink unavailable'); };
        window.media.pause();
        return window.media.play() === window.playResult;
    }), true);
    assert.deepEqual(await page.evaluate(() => {
        window.ssmusicPlayback.logDiagnostic = () => { throw null; };
        window.failNative = true;
        try {
            window.media.pause();
        } catch (error) {
            return [error.name, error.message];
        }
    }), ['TypeError', 'native pause failure']);
    assert.equal(await page.evaluate(() => window.calls.length), 3);
    assert.ok(warnings.some(message => message.includes('playback diagnostics failed')));
});

test('external pages and child frames are not instrumented', async t => {
    const external = await open(t, true, 'https://accounts.google.com');
    assert.equal(await external.evaluate(() => !!window.__ssmusicPlaybackDiagnosticsInstalled), false);
    assert.equal(await external.evaluate(() => HTMLMediaElement.prototype.pause === window.originalPause), true);
    const page = await open(t);
    await page.evaluate(() => {
        const frame = document.createElement('iframe');
        frame.src = 'https://music.youtube.com/frame';
        document.body.appendChild(frame);
    });
    const frame = page.frames().find(frame => frame !== page.mainFrame());
    await frame.waitForURL('https://music.youtube.com/frame');
    await frame.evaluate(() => { window.__ssmusicPlaybackLoggingEnabled = true; });
    await frame.evaluate(script);
    assert.equal(await frame.evaluate(() => !!window.__ssmusicPlaybackDiagnosticsInstalled), false);
});
