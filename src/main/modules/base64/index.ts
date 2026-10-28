import { mkdir, writeFile, access, open, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Base64ExportItem, Base64MediaInfo } from '../../../shared/types';

const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const MAX_BATCH_BYTES = 90 * 1024 * 1024;
const MAX_BATCH_ITEMS = 50;
const MAX_BATCH_BASE64_BYTES = 125 * 1024 * 1024;

type DecodedPayload = { buffer: Buffer };

function decodePayload(input: string): DecodedPayload {
    if (typeof input !== 'string') throw new Error('Base64 is empty.');
    const source = input.trim().replace(/^\uFEFF/, '');
    const dataUrl = source.match(/^data:([^,]*);base64,([\s\S]*)$/i);
    if (source.toLowerCase().startsWith('data:') && !dataUrl) throw new Error('This text is not valid Base64.');

    const encoded = (dataUrl ? dataUrl[2] : source).replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 === 1) {
        throw new Error('This text is not valid Base64.');
    }

    const unpadded = encoded.replace(/=+$/, '');
    const estimatedBytes = Math.floor(unpadded.length * 3 / 4);
    if (estimatedBytes > MAX_MEDIA_BYTES) throw new Error('Base64 input exceeds {{max}} MB.');

    const normalized = unpadded.padEnd(Math.ceil(unpadded.length / 4) * 4, '=');
    const buffer = Buffer.from(normalized, 'base64');
    if (!buffer.length || buffer.toString('base64').replace(/=+$/, '') !== unpadded) {
        throw new Error('This text is not valid Base64.');
    }
    if (buffer.length > MAX_MEDIA_BYTES) throw new Error('Base64 input exceeds {{max}} MB.');
    return { buffer };
}

function detectVideo(buffer: Buffer): Omit<Base64MediaInfo, 'sizeBytes'> | null {
    if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
        const brand = buffer.toString('ascii', 8, 12).toLowerCase();
        // AVIF uses the same ISO-BMFF container marker as MP4, but it is an image.
        if (brand === 'avif' || brand === 'avis') return null;
        if (brand === 'qt  ') return { kind: 'video', mime: 'video/quicktime', extension: 'mov', format: 'MOV' };
        if (brand === 'm4v ') return { kind: 'video', mime: 'video/x-m4v', extension: 'm4v', format: 'M4V' };
        return { kind: 'video', mime: 'video/mp4', extension: 'mp4', format: 'MP4' };
    }

    if (buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
        const header = buffer.toString('latin1', 0, Math.min(buffer.length, 4096)).toLowerCase();
        return header.includes('webm')
            ? { kind: 'video', mime: 'video/webm', extension: 'webm', format: 'WebM' }
            : { kind: 'video', mime: 'video/x-matroska', extension: 'mkv', format: 'MKV' };
    }

    if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'AVI ') {
        return { kind: 'video', mime: 'video/x-msvideo', extension: 'avi', format: 'AVI' };
    }
    return null;
}

const imageFormats: Record<string, { mime: string; extension: string; label: string }> = {
    jpeg: { mime: 'image/jpeg', extension: 'jpg', label: 'JPEG' },
    png: { mime: 'image/png', extension: 'png', label: 'PNG' },
    webp: { mime: 'image/webp', extension: 'webp', label: 'WebP' },
    avif: { mime: 'image/avif', extension: 'avif', label: 'AVIF' },
    gif: { mime: 'image/gif', extension: 'gif', label: 'GIF' },
};

export async function inspectBase64Media(input: string): Promise<Base64MediaInfo> {
    const { buffer } = decodePayload(input);
    const video = detectVideo(buffer);
    if (video) return { ...video, sizeBytes: buffer.length };

    try {
        const metadata = await sharp(buffer, { limitInputPixels: 100_000_000 }).metadata();
        const format = metadata.format ? imageFormats[metadata.format] : undefined;
        if (!format) throw new Error('This image format is not supported here.');
        return {
            kind: 'image',
            mime: format.mime,
            extension: format.extension,
            sizeBytes: buffer.length,
            width: metadata.width,
            height: metadata.height,
            format: format.label,
        };
    } catch (error) {
        if (error instanceof Error && error.message === 'This image format is not supported here.') throw error;
        throw new Error('Only image or video Base64 is supported.');
    }
}

export async function saveBase64Payload(input: string, outputPath: string): Promise<void> {
    const { buffer } = decodePayload(input);
    await writeFile(outputPath, buffer);
}

function safeStem(name: string): string {
    const base = path.basename(name).replace(/\.[^.]*$/, '');
    const safe = base.normalize('NFKC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim().slice(0, 80);
    return safe || 'media';
}

async function unusedPath(folder: string, fileName: string): Promise<string> {
    const parsed = path.parse(fileName);
    let candidate = path.join(folder, fileName);
    let suffix = 2;
    while (true) {
        try {
            await access(candidate);
            candidate = path.join(folder, `${parsed.name}-${suffix}${parsed.ext}`);
            suffix += 1;
        } catch {
            return candidate;
        }
    }
}

async function inspectMediaFile(filePath: string): Promise<Base64MediaInfo> {
    if (typeof filePath !== 'string' || !filePath.trim()) throw new Error('Choose image or video files to encode.');
    const fileStats = await stat(filePath);
    if (!fileStats.isFile()) throw new Error('Only image or video files are supported.');
    if (fileStats.size <= 0) throw new Error('The selected file is empty.');
    if (fileStats.size > MAX_MEDIA_BYTES) throw new Error('Media file exceeds {{max}} MB.');

    const handle = await open(filePath, 'r');
    let header: Buffer;
    try {
        const chunk = Buffer.alloc(4096);
        const { bytesRead } = await handle.read(chunk, 0, chunk.length, 0);
        header = chunk.subarray(0, bytesRead);
    } finally {
        await handle.close();
    }

    const video = detectVideo(header);
    if (video) return { ...video, sizeBytes: fileStats.size };

    try {
        const metadata = await sharp(filePath, { limitInputPixels: 100_000_000 }).metadata();
        const format = metadata.format ? imageFormats[metadata.format] : undefined;
        if (!format) throw new Error('This image format is not supported here.');
        return {
            kind: 'image',
            mime: format.mime,
            extension: format.extension,
            sizeBytes: fileStats.size,
            width: metadata.width,
            height: metadata.height,
            format: format.label,
        };
    } catch (error) {
        if (error instanceof Error && error.message === 'This image format is not supported here.') throw error;
        throw new Error('Only image or video files are supported.');
    }
}

export async function encodeMediaFilesAsBase64(paths: string[], destination: string, useDataUrl = false): Promise<string[]> {
    if (!Array.isArray(paths) || paths.length === 0) throw new Error('Choose image or video files to encode.');
    if (paths.length > MAX_BATCH_ITEMS) throw new Error('The batch can contain up to {{count}} items.');

    const infos: Base64MediaInfo[] = [];
    let totalBytes = 0;
    for (const filePath of paths) {
        const info = await inspectMediaFile(filePath);
        totalBytes += info.sizeBytes;
        if (totalBytes > MAX_BATCH_BYTES) throw new Error('The batch exceeds {{max}} MB.');
        infos.push(info);
    }

    await mkdir(destination, { recursive: true });
    const outputs: string[] = [];
    let totalTextBytes = 0;
    for (let index = 0; index < paths.length; index += 1) {
        const sourcePath = paths[index];
        const info = infos[index];
        const buffer = await readFile(sourcePath);
        if (buffer.length !== info.sizeBytes || buffer.length > MAX_MEDIA_BYTES) {
            throw new Error('The selected file changed while it was being encoded.');
        }
        const encoded = buffer.toString('base64');
        const outputText = (useDataUrl ? `data:${info.mime};base64,` : '') + encoded;
        totalTextBytes += Buffer.byteLength(outputText, 'utf8');
        if (totalTextBytes > MAX_BATCH_BASE64_BYTES) throw new Error('The combined Base64 text is over {{max}} MB.');

        const fileName = `${safeStem(path.basename(sourcePath))}.${info.extension}.txt`;
        const outputPath = await unusedPath(destination, fileName);
        await writeFile(outputPath, outputText, 'utf8');
        outputs.push(outputPath);
    }
    return outputs;
}

export async function exportBase64Batch(items: Base64ExportItem[], destination: string): Promise<string[]> {
    if (!Array.isArray(items) || items.length === 0) throw new Error('No valid files to export.');
    if (items.length > MAX_BATCH_ITEMS) throw new Error('The batch can contain up to {{count}} items.');
    const infos: Base64MediaInfo[] = [];
    let totalBytes = 0;
    for (const item of items) {
        const info = await inspectBase64Media(item.input);
        totalBytes += info.sizeBytes;
        if (totalBytes > MAX_BATCH_BYTES) throw new Error('The batch exceeds {{max}} MB.');
        infos.push(info);
    }

    await mkdir(destination, { recursive: true });
    const paths: string[] = [];
    for (let index = 0; index < items.length; index += 1) {
        const info = infos[index];
        const fileName = `${safeStem(items[index].name || `media-${index + 1}`)}.${info.extension}`;
        const outputPath = await unusedPath(destination, fileName);
        await saveBase64Payload(items[index].input, outputPath);
        paths.push(outputPath);
    }
    return paths;
}

export const BASE64_MEDIA_LIMITS = { itemBytes: MAX_MEDIA_BYTES, batchBytes: MAX_BATCH_BYTES, batchItems: MAX_BATCH_ITEMS };
