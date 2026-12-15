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

async function open(t, screen, origin = 'https://music.youtube.com') {
    const context = await browser.newContext({ viewport: { width: 400, height: 800 }, screen });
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
          @media (orientation:portrait) { body { --orientation:portrait; } }
          @media (orientation:landscape) { body { --orientation:landscape; } }
        </style>
        <button onclick="window.clicked=true">Browse</button>
        <script>window.initialOrientation=screen.orientation.type;</script>`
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
        const button = await page.getByRole('button', { name: 'Browse' }).boundingBox();
        assert.ok(Math.abs(button.x + button.width - viewport.width) < 1);
        assert.ok(Math.abs(button.y + button.height - viewport.height) < 1);
        await page.evaluate(() => { window.clicked = false; });
        await page.getByRole('button', { name: 'Browse' }).click();
        assert.equal(await page.evaluate(() => window.clicked), true);
    }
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
