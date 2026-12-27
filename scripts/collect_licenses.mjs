// Gathers the license texts that must travel with the packaged app.
// Output: build/licenses (generated, not committed), copied to Contents/Resources/licenses.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const output = path.join(root, 'build/licenses');
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

cpSync(path.join(root, 'LICENSE'), path.join(output, "Aldha's Media Toolkit - AGPL-3.0.txt"));
cpSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), path.join(output, 'THIRD_PARTY_NOTICES.md'));
const electron = path.join(root, 'node_modules/electron/dist');
cpSync(path.join(electron, 'LICENSE'), path.join(output, 'Electron.txt'));
cpSync(path.join(electron, 'LICENSES.chromium.html'), path.join(output, 'Chromium.html'));

// npm prints one folder per installed production package.
const folders = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
    .split('\n').filter(folder => folder && folder !== root && existsSync(path.join(folder, 'package.json')));
const isLicense = name => /^(licen[cs]e|copying|notice|third[-_ ]?party)/i.test(name);
const sections = [], missing = [];
for (const folder of [...new Set(folders)].sort()) {
    const info = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
    const declared = typeof info.license === 'string' ? info.license : info.license?.type ?? info.licenses?.map(item => item.type).join(', ') ?? 'not declared';
    const texts = readdirSync(folder, { withFileTypes: true }).filter(file => file.isFile() && isLicense(file.name)).map(file => readFileSync(path.join(folder, file.name), 'utf8').trim());
    if (!texts.length) missing.push(`${info.name}@${info.version} (${declared})`);
    sections.push(`${'='.repeat(78)}\n${info.name}@${info.version}\nDeclared license: ${declared}\n${info.homepage ?? ''}\n\n${texts.join('\n\n') || 'The package does not include a license file; the declared license above applies.'}`);
}
writeFileSync(path.join(output, 'JavaScript packages.txt'), sections.join('\n\n') + '\n');
console.log(`Collected licenses for ${sections.length} production packages; ${missing.length} only declare it: ${missing.join(', ')}`);
