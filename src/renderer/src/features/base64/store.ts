import { create } from 'zustand';
import { toast } from 'sonner';
import type { Base64MediaInfo, Base64SourceFile } from '../../../../shared/types';
import { translate } from '../../i18n';

export interface Base64MediaItem {
    id: string;
    input: string;
    name: string;
    status: 'checking' | 'ready' | 'error';
    info?: Base64MediaInfo;
    error?: string;
}

type Base64Entry = { input: string; name: string };

interface Base64State {
    mode: 'decode' | 'encode';
    items: Base64MediaItem[];
    selectedId: string | null;
    sourceFiles: Base64SourceFile[];
    selectedSourcePath: string | null;
    useDataUrl: boolean;
    busy: 'idle' | 'inspecting' | 'exporting';
    setMode: (mode: Base64State['mode']) => void;
    addEntries: (entries: Base64Entry[]) => Promise<void>;
    addTextFiles: (files: File[]) => Promise<void>;
    addMediaFiles: (files: File[]) => Promise<void>;
    selectItem: (id: string) => void;
    selectSourceFile: (path: string) => void;
    removeItem: (id: string) => void;
    removeSourceFile: (path: string) => void;
    clear: () => void;
    clearSourceFiles: () => void;
    setUseDataUrl: (enabled: boolean) => void;
    setBusy: (busy: Base64State['busy']) => void;
}

const MAX_ITEMS = 50;
const MAX_TEXT_CHARS = 70 * 1024 * 1024;
const MAX_TOTAL_TEXT_CHARS = 120 * 1024 * 1024;
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_MEDIA_BYTES = 90 * 1024 * 1024;
const MEDIA_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi']);

function isRawImageOrVideo(bytes: Uint8Array): boolean {
    const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
    if (bytes.length >= 8 && bytes.subarray(0, 8).join(',') === '137,80,78,71,13,10,26,10') return true;
    if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(ascii(0, 6))) return true;
    if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ['WEBP', 'AVI '].includes(ascii(8, 12))) return true;
    if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return true;
    if (bytes.length >= 12 && ascii(4, 8) === 'ftyp') {
        const brand = ascii(8, 12).toLowerCase();
        return !['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand);
    }
    return false;
}

function encodeBinaryAsBase64(bytes: Uint8Array): string {
    // Keep chunk boundaries divisible by three so concatenated chunks need no interior padding.
    const chunkSize = 32_766;
    const chunks: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
        chunks.push(btoa(String.fromCharCode(...chunk)));
    }
    return chunks.join('');
}

function suggestedRawMediaName(fileName: string): string {
    const sourceStem = fileName.replace(/\.(txt|b64|base64)$/i, '');
    const normalized = sourceStem.replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized) || normalized.length % 4 === 1) return sourceStem;

    try {
        const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='));
        const bytes = Uint8Array.from(decoded, char => char.charCodeAt(0));
        const originalName = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
        const extension = originalName.split('.').pop()?.toLowerCase() ?? '';
        if (!MEDIA_EXTENSIONS.has(extension) || /[\\/\u0000-\u001f]/.test(originalName)) return sourceStem;
        return originalName.slice(0, -(extension.length + 1)) || sourceStem;
    } catch {
        return sourceStem;
    }
}

export const useBase64Store = create<Base64State>((set, get) => ({
    mode: 'decode',
    items: [],
    selectedId: null,
    sourceFiles: [],
    selectedSourcePath: null,
    useDataUrl: false,
    busy: 'idle',

    setMode: (mode) => set({ mode }),

    addEntries: async (entries) => {
        const normalized = entries
            .map(entry => ({ input: entry.input.trim(), name: entry.name.trim() }))
            .filter(entry => entry.input.length > 0);
        if (!normalized.length) {
            toast.info(translate('Enter at least one Base64 value.'));
            return;
        }

        const available = Math.max(0, MAX_ITEMS - get().items.length);
        let remainingChars = Math.max(0, MAX_TOTAL_TEXT_CHARS - get().items.reduce((total, item) => total + item.input.length, 0));
        const accepted: Base64Entry[] = [];
        for (const entry of normalized) {
            if (accepted.length >= available) continue;
            if (entry.input.length > MAX_TEXT_CHARS) {
                accepted.push(entry);
                continue;
            }
            if (entry.input.length > remainingChars) continue;
            accepted.push(entry);
            remainingChars -= entry.input.length;
        }
        if (!accepted.length) {
            toast.error(available === 0
                ? translate('The batch can contain up to {{count}} items.', { count: MAX_ITEMS })
                : translate('The combined Base64 text is over {{max}} MB.', { max: 120 }));
            return;
        }
        if (accepted.length < normalized.length) {
            toast.error(accepted.length + get().items.length >= MAX_ITEMS
                ? translate('The batch can contain up to {{count}} items.', { count: MAX_ITEMS })
                : translate('The combined Base64 text is over {{max}} MB.', { max: 120 }));
        }

        set({ busy: 'inspecting' });
        try {
            for (let index = 0; index < accepted.length; index += 1) {
                const entry = accepted[index];
                if (entry.input.length > MAX_TEXT_CHARS) {
                    const id = crypto.randomUUID();
                    const name = entry.name || 'media-' + String(get().items.length + 1).padStart(3, '0');
                    const errorItem: Base64MediaItem = { id, input: '', name, status: 'error', error: translate('Base64 input exceeds {{max}} MB.', { max: 50 }) };
                    set(state => ({ items: [...state.items, errorItem], selectedId: state.selectedId ?? id }));
                    continue;
                }
                const id = crypto.randomUUID();
                const name = entry.name || `media-${String(get().items.length + 1).padStart(3, '0')}`;
                const item: Base64MediaItem = { id, input: entry.input, name, status: 'checking' };
                set(state => ({ items: [...state.items, item], selectedId: state.selectedId ?? id }));

                try {
                    const info = await window.electron.inspectBase64Media(entry.input);
                    set(state => ({ items: state.items.map(current => current.id === id ? { ...current, status: 'ready', info } : current) }));
                } catch (error) {
                    const message = error instanceof Error ? translate(error.message, { max: 50, count: MAX_ITEMS }) : translate('Could not preview this media.');
                    set(state => ({ items: state.items.map(current => current.id === id ? { ...current, status: 'error', error: message } : current) }));
                }
            }
        } finally {
            set({ busy: 'idle' });
        }
    },

    addTextFiles: async (files) => {
        const entries: Base64Entry[] = [];
        const availableItems = Math.max(0, MAX_ITEMS - get().items.length);
        if (!availableItems) {
            toast.error(translate('The batch can contain up to {{count}} items.', { count: MAX_ITEMS }));
            return;
        }
        if (files.length > availableItems) {
            toast.error(translate('The batch can contain up to {{count}} items.', { count: MAX_ITEMS }));
        }
        let remainingChars = Math.max(0, MAX_TOTAL_TEXT_CHARS - get().items.reduce((total, item) => total + item.input.length, 0));
        for (const file of files.slice(0, availableItems)) {
            if (!/\.(txt|b64|base64)$/i.test(file.name) && file.type !== 'text/plain') {
                toast.error(translate('Only text files with Base64 content are supported.'), { description: file.name });
                continue;
            }
            if (file.size > MAX_TEXT_CHARS) {
                toast.error(translate('Base64 input exceeds {{max}} MB.', { max: 50 }), { description: file.name });
                continue;
            }
            if (file.size > remainingChars) {
                toast.error(translate('The combined Base64 text is over {{max}} MB.', { max: 120 }));
                continue;
            }
            try {
                const bytes = new Uint8Array(await file.arrayBuffer());
                let input: string;
                const rawMediaDetected = isRawImageOrVideo(bytes);
                if (rawMediaDetected) {
                    if (bytes.byteLength > MAX_MEDIA_BYTES) {
                        toast.error(translate('Media file exceeds {{max}} MB.', { max: 50 }), { description: file.name });
                        continue;
                    }
                    input = encodeBinaryAsBase64(bytes);
                } else {
                    try {
                        input = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
                    } catch {
                        toast.error(translate('This binary file is not a supported image or video.'), { description: file.name });
                        continue;
                    }
                }
                if (input.length > remainingChars) {
                    toast.error(translate('The combined Base64 text is over {{max}} MB.', { max: 120 }));
                    continue;
                }
                remainingChars -= input.length;
                entries.push({
                    input,
                    name: rawMediaDetected ? suggestedRawMediaName(file.name) : file.name.replace(/\.(txt|b64|base64)$/i, ''),
                });
                if (rawMediaDetected) toast.info(translate('Raw image or video detected; converted to Base64 for preview.'), { description: file.name });
            } catch {
                toast.error(translate('Could not read text file.'), { description: file.name });
            }
        }
        await get().addEntries(entries);
    },

    addMediaFiles: async (files) => {
        const availableItems = Math.max(0, MAX_ITEMS - get().sourceFiles.length);
        if (!availableItems) {
            toast.error(translate('The batch can contain up to {{count}} items.', { count: MAX_ITEMS }));
            return;
        }
        if (files.length > availableItems) toast.error(translate('The batch can contain up to {{count}} items.', { count: MAX_ITEMS }));

        let remainingBytes = Math.max(0, MAX_TOTAL_MEDIA_BYTES - get().sourceFiles.reduce((total, file) => total + file.sizeBytes, 0));
        const accepted: Base64SourceFile[] = [];
        for (const file of files.slice(0, availableItems)) {
            const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
            if (!MEDIA_EXTENSIONS.has(extension)) {
                toast.error(translate('Choose supported image or video files.'), { description: file.name });
                continue;
            }
            if (file.size <= 0 || file.size > MAX_MEDIA_BYTES) {
                toast.error(translate('Media file exceeds {{max}} MB.', { max: 50 }), { description: file.name });
                continue;
            }
            if (file.size > remainingBytes) {
                toast.error(translate('The combined media size is over {{max}} MB.', { max: 90 }));
                continue;
            }
            try {
                const filePath = await window.electron.getPathForFile(file);
                if (!filePath || get().sourceFiles.some(source => source.path === filePath) || accepted.some(source => source.path === filePath)) continue;
                accepted.push({ path: filePath, name: file.name, sizeBytes: file.size });
                remainingBytes -= file.size;
            } catch {
                toast.error(translate('Could not read selected file.'), { description: file.name });
            }
        }

        if (accepted.length) {
            set(state => ({
                sourceFiles: [...state.sourceFiles, ...accepted],
                selectedSourcePath: state.selectedSourcePath ?? accepted[0].path,
            }));
            set({ mode: 'encode' });
        }
    },

    selectItem: (id) => set({ selectedId: id }),
    selectSourceFile: (path) => set({ selectedSourcePath: path }),
    removeItem: (id) => set(state => {
        const items = state.items.filter(item => item.id !== id);
        return { items, selectedId: state.selectedId === id ? items[0]?.id ?? null : state.selectedId };
    }),
    removeSourceFile: (path) => set(state => {
        const sourceFiles = state.sourceFiles.filter(file => file.path !== path);
        return { sourceFiles, selectedSourcePath: state.selectedSourcePath === path ? sourceFiles[0]?.path ?? null : state.selectedSourcePath };
    }),
    clear: () => set({ items: [], selectedId: null, busy: 'idle' }),
    clearSourceFiles: () => set({ sourceFiles: [], selectedSourcePath: null, busy: 'idle' }),
    setUseDataUrl: (enabled) => set({ useDataUrl: enabled }),
    setBusy: (busy) => set({ busy }),
}));
