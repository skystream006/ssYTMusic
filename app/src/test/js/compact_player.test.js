const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = fs.readFileSync(path.resolve(__dirname, '../../main/assets/compact_player.js'), 'utf8');
let browser;
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
});
after(async () => {
    await browser?.close();
});

const fixture = `
<style>
  html, body { margin:0; }
  ytmusic-app-layout { display:block; }
  #content { padding:70px 20px; }
  ytmusic-player-page { display:block; position:fixed; inset:0 0 64px;
    background:#222; z-index:10; }
  #movie_player, video { width:100%; height:100%; }
  ytmusic-player-bar { display:block; position:fixed; bottom:0; height:64px;
    width:100%; background:#444; z-index:20; }
</style>
<ytmusic-app-layout player-ui-state="PLAYER_PAGE_OPEN">
  <div id="content"><button id="browse" onclick="window.browseClicks++">Browse</button></div>
  <ytmusic-player-page player-ui-state="PLAYER_PAGE_OPEN">
    <div id="movie_player"><video></video></div>
  </ytmusic-player-page>
  <ytmusic-player-bar></ytmusic-player-bar>
</ytmusic-app-layout>`;

async function open(t) {
    const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    t.after(async () => {
        await page.close();
        assert.deepEqual(errors, []);
    });
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: fixture }));
    await page.goto('https://music.youtube.com/fixture');
    await page.evaluate(() => {
        window.browseClicks = 0;
        window.media = document.querySelector('video');
        for (const name of ['play', 'pause', 'load']) {
            window.media[name] = () => { throw new Error(`Unexpected media ${name}`); };
        }
    });
    await page.evaluate(script);
    assert.equal(await page.evaluate(() => window.__ssmusicCompactPlayer.compact()), true);
    return page;
}

async function assertBrowsable(page) {
    assert.equal(await page.locator('ytmusic-player-page').getAttribute('data-ssmusic-compact-role'), 'page');
    assert.ok(await page.locator('ytmusic-player-page').evaluate(node =>
        node.getBoundingClientRect().height <= innerHeight * 0.32 + 1));
    const clicks = await page.evaluate(() => window.browseClicks);
    await page.locator('#browse').click({ timeout: 1000 });
    assert.equal(await page.evaluate(() => window.browseClicks), clicks + 1);
    assert.equal(await page.evaluate(() => window.media === document.querySelector('video')), true);
    assert.equal(await page.locator('ytmusic-player-page').getAttribute('player-ui-state'), 'PLAYER_PAGE_OPEN');
}

test('transient background restrictions do not expand the compact player on reopening', async t => {
    const page = await open(t);
    for (const [selector, attribute, value] of [
        ['ytmusic-app-layout', 'hidden', ''],
        ['ytmusic-player-page', 'inert', ''],
        ['ytmusic-player-page', 'aria-hidden', 'true'],
        ['#content', 'inert', ''],
        ['#content', 'aria-hidden', 'true']
    ]) {
        await page.locator(selector).evaluate((node, [attribute, value]) =>
            node.setAttribute(attribute, value), [attribute, value]);
        await page.waitForTimeout(100);
        await page.evaluate(() => window.__ssmusicCompactPlayer.refresh());
        await page.waitForTimeout(100);
        assert.equal(await page.locator('#ssmusic-compact-player-toggle').isHidden(), true);
        assert.equal(await page.locator(selector).getAttribute(attribute), value);
        await page.locator(selector).evaluate((node, attribute) => node.removeAttribute(attribute), attribute);
        await page.waitForFunction(() => !document.getElementById('ssmusic-compact-player-toggle').hidden);
        await assertBrowsable(page);
    }
});

test('native foreground refresh resumes a cached page even without pageshow', async t => {
    const page = await open(t);
    await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    });
    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(() => window.__ssmusicCompactPlayer.refresh());
    await page.waitForFunction(() => {
        const button = document.getElementById('ssmusic-compact-player-toggle');
        return button?.isConnected && !button.hidden;
    }, null, { timeout: 1500 });
    await assertBrowsable(page);
});

test('foreground refresh does not compact an intentionally expanded player', async t => {
    const page = await open(t);
    await page.evaluate(() => {
        window.__ssmusicCompactPlayer.expand();
        window.__ssmusicCompactPlayer.refresh();
    });
    assert.equal(await page.locator('ytmusic-player-page').getAttribute('data-ssmusic-compact-role'), null);
    assert.ok(await page.locator('ytmusic-player-page').evaluate(node =>
        node.getBoundingClientRect().height > innerHeight * 0.32));
});

test('a replaced player or closed native player still removes owned presentation', async t => {
    for (const change of ['media', 'state']) {
        const page = await open(t);
        await page.evaluate(change => {
            if (change === 'media') {
                document.querySelector('video').replaceWith(document.createElement('video'));
            } else {
                document.querySelector('ytmusic-player-page').setAttribute('player-ui-state', 'MINIPLAYER');
                document.querySelector('ytmusic-app-layout').setAttribute('player-ui-state', 'MINIPLAYER');
            }
        }, change);
        await page.waitForFunction(() => !document.querySelector('[data-ssmusic-compact-role]'));
        assert.equal(await page.locator('#content').getAttribute('style'), null);
    }
});
