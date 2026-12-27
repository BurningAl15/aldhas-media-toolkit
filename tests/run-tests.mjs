import { build } from 'esbuild';
import { mkdtemp, rm, symlink, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const work = await mkdtemp(path.join(tmpdir(), 'aldha-toolkit-tests-'));
try {
    await symlink(path.join(root, 'node_modules'), path.join(work, 'node_modules'), 'dir');
    await mkdir(path.join(work, 'dist-electron/main'), { recursive: true });
    await writeFile(path.join(work, 'dist-electron/main/worker.js'), '');
    const outfile = path.join(work, 'features.test.mjs');
    await build({
        entryPoints: [path.join(root, 'tests/features.test.ts')],
        outfile, bundle: true, platform: 'node', format: 'esm', packages: 'external',
        plugins: [{ name: 'electron-test-stub', setup(build) {
            build.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'test-electron' }));
            build.onLoad({ filter: /.*/, namespace: 'test-electron' }, () => ({ contents: 'export const app = { isPackaged: false, getAppPath: () => process.env.ALDHA_TEST_APP_PATH, getPath: (name) => { if (name !== "userData") throw new Error("Unsupported Electron path"); return process.env.ALDHA_TEST_APP_PATH; } };', loader: 'js' }));
        } }],
    });
    const result = spawnSync(process.execPath, ['--test', outfile], { cwd: root, stdio: 'inherit', env: { ...process.env, ALDHA_TEST_APP_PATH: work } });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
} finally { await rm(work, { recursive: true, force: true }); }
