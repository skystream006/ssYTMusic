const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const activity = fs.readFileSync(path.resolve(__dirname,
    '../../main/java/com/skystream/ssmusic/MainActivity.java'), 'utf8');
const constant = activity.split('static final String PORTRAIT_ORIENTATION_SCRIPT =')[1]
    .split(/\r?\n\r?\n/)[0];
const script = constant.match(/"(?:\\.|[^"\\])*"/g).map(value => JSON.parse(value)).join('');
let browser;
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
});
after(async () => {
    await browser?.close();
});

async function open(t, screen, origin = 'https://music.youtube.com', viewport = { width: 400, height: 800 }) {
    const context = await browser.newContext({ viewport, screen });
    t.after(() => context.close());
    await context.addInitScript({ content: script });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    t.after(() => assert.deepEqual(errors, []));
    await page.route('**/*', route => route.fulfill({
        contentType: 'text/html',
        body: `<style>
          html,body { margin:0; width:100%; height:100%; }
          button { position:fixed; bottom:0; right:0; }
          #expand { top:0; bottom:auto; }
          ytmusic-player-page { position:fixed; bottom:0; left:0; width:120px; height:68px; }
          ytmusic-player-page[player-ui-state="FULLSCREEN"] {
            inset:0; width:auto; height:auto; z-index:10; background:#222;
          }
          @media (orientation:portrait) { body { --orientation:portrait; } }
          @media (orientation:landscape) { body { --orientation:landscape; } }
        </style>
        <button onclick="window.clicked=true">Browse</button>
        <button id="expand" onclick="document.querySelector('ytmusic-player-page').requestFullscreen()">Expand</button>
        <ytmusic-player-page player-ui-state="MINIPLAYER"><video></video></ytmusic-player-page>
        <script>
          window.initialOrientation=screen.orientation.type;
          window.autoFullscreenCount=0;
          const landscape=matchMedia('(orientation: landscape)');
          function automaticFullscreen(event) {
            if (event.matches) {
              window.autoFullscreenCount++;
              document.querySelector('ytmusic-player-page').setAttribute('player-ui-state','FULLSCREEN');
            }
          }
          landscape.addEventListener('change',automaticFullscreen);
          automaticFullscreen(landscape);
          window.widthChanges=[];
          matchMedia('(min-width:600px)').addEventListener('change',event=>window.widthChanges.push(event.matches));
        </script>`
    }));
    await page.goto(origin + '/fixture');
    return page;
}

test('site bootstrap, CSS, and screen APIs stay portrait on a landscape display', async t => {
    for (const screen of [{ width: 400, height: 800 }, { width: 800, height: 400 }]) {
        const page = await open(t, screen);
        assert.deepEqual(await page.evaluate(() => ({
            initial: window.initialOrientation,
            type: screen.orientation.type,
            angle: screen.orientation.angle,
            legacy: window.orientation,
            width: screen.width,
            height: screen.height,
            portrait: matchMedia('(orientation:portrait)').matches,
            landscape: matchMedia('(orientation:landscape)').matches,
            css: getComputedStyle(document.body).getPropertyValue('--orientation').trim()
        })), {
            initial: 'portrait-primary', type: 'portrait-primary', angle: 0, legacy: 0,
            width: 400, height: 800, portrait: true, landscape: false, css: 'portrait'
        });
        await page.getByRole('button', { name: 'Browse' }).click();
        assert.equal(await page.evaluate(() => window.clicked), true);
    }
});

test('resizing fills both window dimensions without changing portrait API reporting or reloading', async t => {
    const page = await open(t, { width: 800, height: 400 });
    await page.evaluate(() => { window.documentMarker = {}; });
    for (const viewport of [{ width: 800, height: 400 }, { width: 400, height: 800 }]) {
        await page.setViewportSize(viewport);
        await page.evaluate(() => new Promise(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.deepEqual(await page.evaluate(() => {
            const rect = document.body.getBoundingClientRect();
            return {
                width: rect.width, height: rect.height,
                viewportWidth: innerWidth, viewportHeight: innerHeight,
                type: screen.orientation.type, angle: screen.orientation.angle,
                sameDocument: !!window.documentMarker
            };
        }), {
            width: viewport.width, height: viewport.height,
            viewportWidth: viewport.width, viewportHeight: viewport.height,
            type: 'portrait-primary', angle: 0, sameDocument: true
        });
        assert.equal(await page.evaluate(() => window.autoFullscreenCount), 0);
        assert.equal(await page.locator('ytmusic-player-page').getAttribute('player-ui-state'), 'MINIPLAYER');
        const button = await page.getByRole('button', { name: 'Browse' }).boundingBox();
        assert.ok(Math.abs(button.x + button.width - viewport.width) < 1);
        assert.ok(Math.abs(button.y + button.height - viewport.height) < 1);
        await page.evaluate(() => { window.clicked = false; });
        await page.getByRole('button', { name: 'Browse' }).click();
        assert.equal(await page.evaluate(() => window.clicked), true);
    }
    assert.deepEqual(await page.evaluate(() => window.widthChanges), [true, false]);
});

test('a full-width landscape load does not automatically expand media', async t => {
    const page = await open(t, { width: 800, height: 400 }, 'https://music.youtube.com',
        { width: 800, height: 400 });
    assert.equal(await page.evaluate(() => window.autoFullscreenCount), 0);
    assert.equal(await page.locator('ytmusic-player-page').getAttribute('player-ui-state'), 'MINIPLAYER');
    await page.getByRole('button', { name: 'Browse' }).click();
    assert.equal(await page.evaluate(() => window.clicked), true);
});

test('orientation media queries stay portrait with native and legacy listener compatibility', async t => {
    const page = await open(t, { width: 800, height: 400 });
    assert.deepEqual(await page.evaluate(() => {
        window.mediaQueryChanges = [];
        return ['(orientation: landscape)', '(ORIENTATION:PORTRAIT)', ' ( orientation : landscape ) ']
            .map(query => {
                const result = matchMedia(query);
                result.addEventListener('change', () => window.mediaQueryChanges.push('modern'));
                result.addListener(() => window.mediaQueryChanges.push('legacy'));
                result.onchange = () => window.mediaQueryChanges.push('property');
                return { matches: result.matches, media: result.media, native: result instanceof MediaQueryList };
            });
    }), [
        { matches: false, media: '(orientation: landscape)', native: true },
        { matches: true, media: '(orientation: portrait)', native: true },
        { matches: false, media: '(orientation: landscape)', native: true }
    ]);
    await page.setViewportSize({ width: 800, height: 400 });
    await page.evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await page.evaluate(() => window.mediaQueryChanges), []);
    assert.equal(await page.evaluate(() => matchMedia('(min-width:600px)').matches), true);
});

test('explicit fullscreen controls remain available', async t => {
    const page = await open(t, { width: 800, height: 400 });
    await page.getByRole('button', { name: 'Expand', exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement?.tagName === 'YTMUSIC-PLAYER-PAGE');
    assert.equal(await page.evaluate(() => window.autoFullscreenCount), 0);
    await page.evaluate(() => document.exitFullscreen());
});

test('native rotation notifications are not forwarded and reinjection is idempotent', async t => {
    const page = await open(t, { width: 800, height: 400 });
    await page.evaluate(script);
    assert.deepEqual(await page.evaluate(() => {
        let legacy = 0;
        let modern = 0;
        window.addEventListener('orientationchange', () => legacy++);
        screen.orientation.addEventListener('change', () => modern++);
        window.dispatchEvent(new Event('orientationchange'));
        screen.orientation.dispatchEvent(new Event('change'));
        return { legacy, modern, nativeObject: screen.orientation instanceof ScreenOrientation };
    }), { legacy: 0, modern: 0, nativeObject: true });
});

test('orientation reporting is not modified on external sign-in pages', async t => {
    const page = await open(t, { width: 800, height: 400 }, 'https://accounts.google.com');
    assert.deepEqual(await page.evaluate(() => ({
        installed: !!window.__ssmusicPortraitOrientationInstalled,
        width: screen.width,
        height: screen.height
    })), { installed: false, width: 800, height: 400 });
});
