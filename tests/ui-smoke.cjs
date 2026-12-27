// Smoke test against the real Electron main process and preload. Run only with
// a local Vite development server; user settings remain in a temporary folder.
const { app, BrowserWindow } = require('electron');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const profile = mkdtempSync(path.join(tmpdir(), 'aldha-ui-test-'));
app.setPath('userData', profile);
process.env.VITE_DEV_SERVER_URL = process.env.ALDHA_TEST_DEV_URL || 'http://localhost:5173/';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
    await import(pathToFileURL(path.join(root, 'dist-electron/main/index.js')).href);
    let win;
    for (let i = 0; i < 100; i++) {
        win = BrowserWindow.getAllWindows()[0];
        if (win && !win.webContents.isLoading()) break;
        await delay(100);
    }
    assert.ok(win, 'The application window did not open');
    const check = code => win.webContents.executeJavaScript(`(async () => { ${code} })()`);
    for (let i = 0; i < 100; i++) {
        if (await check('return !!document.querySelector("[role=tab]")')) break;
        await delay(100);
    }
    const result = await check(`
        const wait = () => new Promise(resolve => setTimeout(resolve, 100));
        const initial = document.querySelector('[aria-label="Cerrar preparación"], [aria-label="Close setup"]');
        if (initial) { initial.click(); await wait(); }
        const tabs = [...document.querySelectorAll('[role="tab"]')];
        if (tabs.length !== 6) throw new Error('Expected six processing modules, found ' + tabs.length);
        const labels = [];
        for (const tab of tabs) {
            tab.click(); await wait();
            if (tab.getAttribute('aria-selected') !== 'true') throw new Error('Module did not become selected: ' + tab.textContent);
            if (!document.querySelector('[role="tabpanel"]')) throw new Error('Missing module panel');
            labels.push(tab.textContent.trim());
        }
        const video = document.querySelector('#module-tab-video');
        if (!video) throw new Error('Video tab missing');
        video.click(); await wait();
        const review = [...document.querySelectorAll('button')].find(button => /Frames & transcript|Fotogramas y transcripci/i.test(button.textContent));
        if (!review) throw new Error('Video review tab missing');
        review.click(); await wait();
        const select = document.querySelector('#transcription-language');
        const checkbox = select?.closest('div')?.querySelector('input[type="checkbox"]');
        if (!select || !checkbox || !checkbox.checked || !select.disabled) throw new Error('Automatic language must be enabled by default');
        checkbox.click(); await wait();
        if (select.disabled) throw new Error('Manual language selector should be enabled');
        select.value = 'fr'; select.dispatchEvent(new Event('change', { bubbles: true })); await wait();
        if (select.value !== 'fr') throw new Error('Manual language choice was not retained');
        checkbox.click(); await wait();
        if (!select.disabled) throw new Error('Manual selector should be disabled when automatic detection is enabled');
        const setup = document.querySelector('[aria-label="Preparación y requisitos"], [aria-label="Setup and requirements"]');
        if (!setup) throw new Error('Setup button missing');
        setup.click(); await wait();
        const close = document.querySelector('[aria-label="Cerrar preparación"], [aria-label="Close setup"]');
        if (!close) throw new Error('Setup dialog did not open');
        close.click(); await wait();
        const language = document.querySelector('select[aria-label="Idioma"], select[aria-label="Language"]');
        if (!language) throw new Error('Language selector missing');
        language.value = 'en'; language.dispatchEvent(new Event('change', { bubbles: true })); await wait();
        if (!document.querySelector('[aria-label="Setup and requirements"]')) throw new Error('English language switch did not update UI');
        return labels;
    `);
    console.log('UI smoke test passed: navigation, setup, interface language and transcription language:', result.join(', '));
}
function finish(code) {
    for (const win of BrowserWindow.getAllWindows()) win.destroy();
    rmSync(profile, { recursive: true, force: true });
    process.exit(code);
}
run().then(() => finish(0)).catch(error => { console.error(error); finish(1); });
