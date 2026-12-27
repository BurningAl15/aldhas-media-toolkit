// Responsive check: every control in every view must be reachable at every window
// size. Needs a local Vite server, like ui-smoke.cjs. Optional: ALDHA_SHOTS=folder
// saves screenshots, ALDHA_SIZES=480x480,900x600 limits the sizes.
const { app, BrowserWindow } = require('electron');
const { mkdtempSync, rmSync, mkdirSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const profile = mkdtempSync(path.join(tmpdir(), 'aldha-responsive-'));
app.setPath('userData', profile);
process.env.VITE_DEV_SERVER_URL = process.env.ALDHA_TEST_DEV_URL || 'http://localhost:5173/';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
// 320 stands for a small window with the interface zoomed in.
const sizes = (process.env.ALDHA_SIZES || '320x480,480x480,600x800,759x600,760x480,900x600,1200x800,1600x900').split(',').map(size => size.split('x').map(Number));
const shots = process.env.ALDHA_SHOTS;
const picture = path.join(root, 'site/aldha-portrait-logo.png');

// Runs in the page. Scrolls each control into view, then checks that nothing cuts or covers it.
function audit() {
    const problems = [];
    const dialog = [...document.querySelectorAll('[role="dialog"]')].pop();
    const scope = dialog || document;
    const name = el => (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 45);
    if (document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth) problems.push('page wider than window');
    let count = 0;
    for (const el of scope.querySelectorAll('button, select, input, textarea, summary, a[href], h2, h3')) {
        if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('.sr-only') || el.classList.contains('sr-only')) continue;
        if (el.closest('[inert]')) continue;
        const hidden = el.matches('input') && getComputedStyle(el).opacity === '0';
        if (hidden) continue;
        count++;
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) { problems.push('no size: ' + name(el)); continue; }
        if (r.left < -1 || r.right > innerWidth + 1) problems.push('outside window sideways: ' + name(el));
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            if (getComputedStyle(p).position === 'fixed') break; // a dialog is not cut by what is behind it
            if (getComputedStyle(p).overflowX === 'visible') continue;
            const b = p.getBoundingClientRect();
            if (r.left < b.left - 1 || r.right > b.right + 1) { problems.push('cut sideways: ' + name(el)); break; }
        }
        const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 12);
        const hit = document.elementFromPoint(x, y);
        const label = el.closest('label');
        if (!hit || !(el.contains(hit) || hit.contains(el) && !hit.matches('main,aside,body,html') || label?.contains(hit) || el.matches('h2,h3')))
            problems.push('covered or out of reach: ' + name(el) + ' <- ' + (hit ? hit.tagName + '.' + String(hit.className).slice(0, 40) : 'nothing'));
        if (el.matches('button') && el.scrollWidth > el.clientWidth + 1) problems.push('text does not fit: ' + name(el));
    }
    if (dialog) dialog.querySelectorAll('*').forEach(el => { el.scrollTop = 0; });
    document.querySelectorAll('.app-body, .app-controls *, .app-workspace *').forEach(el => { if (el.scrollTop) el.scrollTop = 0; });
    return { count, problems };
}

async function run() {
    await import(pathToFileURL(path.join(root, 'dist-electron/main/index.js')).href);
    let win;
    for (let i = 0; i < 100; i++) { win = BrowserWindow.getAllWindows()[0]; if (win && !win.webContents.isLoading()) break; await delay(100); }
    const page = code => win.webContents.executeJavaScript(`(async () => { const wait = ms => new Promise(r => setTimeout(r, ms || 60)); ${code} })()`);
    for (let i = 0; i < 100; i++) { if (await page('return !!document.querySelector("[role=tab]")')) break; await delay(100); }
    win.setMinimumSize(300, 300);
    const closeAll = `for (const label of ['Cerrar preparación','Close setup','Close image editor','Close video preview','Cerrar editor de imagen','Cerrar vista previa de video']) document.querySelector('[aria-label="' + label + '"]')?.click(); const d = document.querySelector('[role="dialog"] button'); if (d) d.click(); await wait();`;
    const tab = id => `document.getElementById('module-tab-${id}').click(); await wait();`;
    const segment = index => `document.querySelectorAll('.app-controls .segment')[${index}].click(); await wait();`;
    const batch = `const { useBatchStore } = await import('/src/store/useBatchStore.ts');`;
    const open = `document.querySelectorAll('.app-controls details').forEach(d => { d.open = true; }); await wait();`;
    const job = (id, type) => `if (!useBatchStore.getState().jobs.some(j => j.id === '${id}')) useBatchStore.getState().addJob({ id: '${id}', type: '${type}', sourcePath: ${JSON.stringify(picture)}, status: 'pending', originalMetadata: { width: 1254, height: 1254, format: 'png', size: 1000 } }); await wait();`;
    const clear = `useBatchStore.setState({ jobs: [] }); await wait();`;
    const videoTool = tool => `const v = await import('/src/features/videoReview/store.ts'); v.useVideoReviewStore.setState({ tool: '${tool}' }); await wait();`;
    const base64 = `const b = await import('/src/features/base64/store.ts');`;
    const views = {
        'image-empty': batch + clear + tab('image') + open,
        'image-files': batch + tab('image') + job('r1', 'image') + job('r2', 'image') + job('r3', 'image') + open,
        'image-editor': batch + tab('image') + job('r1', 'image') + `document.querySelector('.file-grid button').click(); await wait(500);`,
        'gif-optimize': tab('gif') + segment(0), 'gif-create': tab('gif') + segment(1), 'gif-extract': tab('gif') + segment(2),
        'video-convert': tab('video') + videoTool('convert') + open,
        'video-preview': batch + tab('video') + videoTool('convert') + job('v1', 'video') + `document.querySelector('.file-grid button').click(); await wait(500);`,
        'video-review': tab('video') + videoTool('review') + open,
        'video-review-open': tab('video') + `const v = await import('/src/features/videoReview/store.ts'); v.useVideoReviewStore.setState({ tool: 'review', sourcePath: '/tmp/a-very-long-video-file-name-to-check-truncation.mp4', durationSeconds: 90, segments: [{ start: 0, end: 4, text: 'Example line of a transcript' }] }); await wait();`,
        'audio': tab('audio') + open,
        'secure-pack': tab('secure') + segment(0) + open, 'secure-unpack': tab('secure') + segment(1) + open,
        'base64-decode': base64 + `b.useBase64Store.setState({ mode: 'decode', items: [], selectedId: null });` + tab('base64') + open,
        'base64-preview': base64 + `b.useBase64Store.setState({ mode: 'decode' });` + tab('base64') + `if (!b.useBase64Store.getState().items.length) { const c = document.createElement('canvas'); c.width = 400; c.height = 300; c.getContext('2d').fillRect(0, 0, 400, 300); await b.useBase64Store.getState().addEntries([{ name: 'example', input: c.toDataURL() }]); } await wait(200);` + open,
        'base64-encode': base64 + `b.useBase64Store.setState({ mode: 'encode' });` + tab('base64') + open,
        'setup': `document.querySelector('.titlebar-setup').click(); await wait(200);`,
    };
    let failures = 0, checked = 0;
    for (const [width, height] of sizes) {
        win.setContentSize(width, height); await delay(200);
        for (const locale of ['es', 'en']) {
            await page(closeAll + `const s = document.querySelector('.locale-picker select'); s.value = '${locale}'; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(); const v = await import('/src/features/videoReview/store.ts'); v.useVideoReviewStore.setState({ sourcePath: null, segments: [], error: null, durationSeconds: 0 });`);
            for (const [view, code] of Object.entries(views)) {
                try {
                    await page(closeAll + code);
                    const { count, problems } = await page(`return (${audit.toString()})()`);
                    checked += count;
                    for (const problem of new Set(problems)) { failures++; console.log(`${width}x${height} ${locale} ${view}: ${problem}`); }
                } catch (error) { failures++; console.log(`${width}x${height} ${locale} ${view}: could not open, ${error.message}`); }
                if (shots && locale === 'es') { mkdirSync(shots, { recursive: true }); await delay(60); writeFileSync(path.join(shots, `${width}x${height}-${view}.png`), (await win.webContents.capturePage()).toPNG()); }
            }
        }
    }
    console.log(`Responsive check: ${checked} controls in ${sizes.length} sizes, ${Object.keys(views).length} views, 2 languages; ${failures} problems`);
    return failures ? 1 : 0;
}
function finish(code) {
    for (const win of BrowserWindow.getAllWindows()) win.destroy();
    rmSync(profile, { recursive: true, force: true });
    process.exit(code);
}
run().then(finish).catch(error => { console.error(error); finish(1); });
