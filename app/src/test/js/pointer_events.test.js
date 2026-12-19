const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = fs.readFileSync(path.resolve(__dirname, '../../main/assets/pointer_events.js'), 'utf8');
let browser;
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
});
after(async () => {
    await browser?.close();
});

async function open(t) {
    const page = await browser.newPage({ viewport: { width: 825, height: 800 }, hasTouch: true });
    t.after(() => page.close());
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
        <style>
            html { height:112px; }
            body, ytmusic-app, ytmusic-app-layout { display:block; margin:0; }
            #content { position:fixed; top:350px; left:580px; }
            dialog { position:fixed; inset:0; opacity:0; }
        </style>
        <ytmusic-app><ytmusic-app-layout><main id="content">
            <button onclick="this.textContent='Tapped'">Play</button>
        </main></ytmusic-app-layout></ytmusic-app>
        <dialog aria-modal="true">Dialog</dialog>
    ` }));
    await page.goto('https://music.youtube.com/');
    await page.evaluate(script);
    return page;
}

async function suspend(page) {
    await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        document.body.style.setProperty('pointer-events', 'none', 'important');
    });
}

test('native resume restores real taps through a zero-height page wrapper', async t => {
    const page = await open(t);
    await suspend(page);
    const button = page.getByRole('button', { name: 'Play' });
    const bounds = await button.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    assert.equal(await page.locator('body').evaluate(node => node.getBoundingClientRect().height), 0);
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).localName, [x, y]), 'html');
    await page.touchscreen.tap(x, y);
    assert.equal(await button.textContent(), 'Play');

    await page.evaluate(() => window.__ssmusicRefreshPointerEvents?.());
    await page.touchscreen.tap(x, y);
    assert.equal(await page.getByRole('button', { name: 'Tapped' }).count(), 1);
});

test('native resume respects a modal and recovery resumes when it closes', async t => {
    const page = await open(t);
    await suspend(page);
    await page.evaluate(() => {
        document.querySelector('dialog').showModal();
        window.__ssmusicRefreshPointerEvents?.();
    });
    const pointerEvents = () => page.locator('body').evaluate(node => node.style.pointerEvents);
    assert.equal(await pointerEvents(), 'none');

    await page.evaluate(() => document.querySelector('dialog').close());
    await page.getByRole('button', { name: 'Play' }).tap({ timeout: 1500 });
    assert.equal(await pointerEvents(), 'auto');

    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    assert.equal(await pointerEvents(), 'none');
});
