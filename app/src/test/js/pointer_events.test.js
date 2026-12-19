const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = fs.readFileSync(path.resolve(__dirname, '../../main/assets/pointer_events.js'), 'utf8');
const diagnostics = fs.readFileSync(path.resolve(__dirname, '../../main/assets/gesture_diagnostics.js'), 'utf8');
let browser;
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
});
after(async () => {
    await browser?.close();
});

async function open(t, installBeforeNavigation = false, extraCss = '') {
    const page = await browser.newPage({ viewport: { width: 825, height: 800 }, hasTouch: true });
    t.after(() => page.close());
    if (installBeforeNavigation) {
        await page.addInitScript({ content: script });
    }
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
        <style>
            html { height:112px; }
            body, ytmusic-app, ytmusic-app-layout { display:block; margin:0; }
            #content { position:fixed; top:350px; left:580px; }
            dialog { position:fixed; inset:0; opacity:0; }
            tp-yt-iron-overlay-backdrop { position:fixed; inset:0; opacity:0; pointer-events:none; }
            ${extraCss}
        </style>
        <ytmusic-app><ytmusic-app-layout><main id="content">
            <button onclick="this.textContent='Tapped'">Play</button>
        </main></ytmusic-app-layout></ytmusic-app>
        <dialog aria-modal="true">Dialog</dialog>
        <tp-yt-iron-overlay-backdrop></tp-yt-iron-overlay-backdrop>
    ` }));
    await page.goto('https://music.youtube.com/');
    if (!installBeforeNavigation) {
        await page.evaluate(script);
    }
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

test('first load recovers with a closed click-through backdrop but respects an opening one', async t => {
    const page = await open(t, true, 'body { pointer-events:none; }');
    const backdrop = page.locator('tp-yt-iron-overlay-backdrop');
    await page.getByRole('button', { name: 'Play' }).tap({ timeout: 1500 });
    assert.equal(await page.getByRole('button', { name: 'Tapped' }).count(), 1);

    await backdrop.evaluate(node => node.setAttribute('opened', ''));
    await page.waitForFunction(() => getComputedStyle(document.body).pointerEvents === 'none');
    assert.match(await page.evaluate(() => window.__ssmusicDescribePointerRecovery()), /^dialog:/);

    await backdrop.evaluate(node => node.removeAttribute('opened'));
    await page.getByRole('button', { name: 'Tapped' }).tap({ timeout: 1500 });
});

test('root-only native hit tests report the otherwise excluded shell, only with logging enabled', async t => {
    const page = await open(t);
    await suspend(page);
    await page.evaluate(diagnostics);
    const hit = () => page.evaluate(() => window.__ssmusicGestureHitTest(0.72, 0.45));
    assert.equal(await hit(), 'logging disabled');
    await page.evaluate(() => { window.__ssmusicGestureLoggingEnabled = true; });
    const report = await hit();
    assert.match(report, /stack=html\{/);
    assert.match(report, /recovery=suspended,overrides=0/);
    assert.match(report, /body\{.*?pointerEvents=none.*?\[inlinePointer=none/);
    assert.match(report, /main\{.*?pointerEvents=none.*?pointerNoneAncestor=ytmusic-app-layout/);
    assert.doesNotMatch(report, /#content|https:\/\/|Play/);
    assert.ok(report.length < 4000);
    assert.doesNotMatch(await hit(), /shell=/);
});
