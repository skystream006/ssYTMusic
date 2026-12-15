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
