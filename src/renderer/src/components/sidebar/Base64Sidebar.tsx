import React, { useRef, useState } from 'react';
import { ArrowLeftRight, Check, CircleAlert, ClipboardPaste, FileImage, FileText, FolderOpen, LoaderCircle, Minus, Upload, Video } from 'lucide-react';
import { toast } from 'sonner';
import { useBase64Store } from '../../features/base64/store';
import { useLocale } from '../../i18n';

function formatBytes(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let unit = units[0];
    for (let index = 1; value >= 1024 && index < units.length; index += 1) {
        value /= 1024;
        unit = units[index];
    }
    return value.toFixed(1) + ' ' + unit;
}

export function Base64Sidebar() {
    const { t } = useLocale();
    const mode = useBase64Store(state => state.mode);
    const items = useBase64Store(state => state.items);
    const selectedId = useBase64Store(state => state.selectedId);
    const sourceFiles = useBase64Store(state => state.sourceFiles);
    const selectedSourcePath = useBase64Store(state => state.selectedSourcePath);
    const useDataUrl = useBase64Store(state => state.useDataUrl);
    const busy = useBase64Store(state => state.busy);
    const setMode = useBase64Store(state => state.setMode);
    const addEntries = useBase64Store(state => state.addEntries);
    const addTextFiles = useBase64Store(state => state.addTextFiles);
    const addMediaFiles = useBase64Store(state => state.addMediaFiles);
    const selectItem = useBase64Store(state => state.selectItem);
    const selectSourceFile = useBase64Store(state => state.selectSourceFile);
    const removeItem = useBase64Store(state => state.removeItem);
    const removeSourceFile = useBase64Store(state => state.removeSourceFile);
    const clear = useBase64Store(state => state.clear);
    const clearSourceFiles = useBase64Store(state => state.clearSourceFiles);
    const setUseDataUrl = useBase64Store(state => state.setUseDataUrl);
    const setBusy = useBase64Store(state => state.setBusy);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const textFileRef = useRef<HTMLInputElement>(null);
    const mediaFileRef = useRef<HTMLInputElement>(null);
    const [text, setText] = useState('');
    const [destination, setDestination] = useState(() => localStorage.getItem('base64-output-folder') || '');
    const validItems = items.filter(item => item.status === 'ready');

    const addText = () => {
        const values = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        void addEntries(values.map((input, index) => ({ input, name: 'media-' + String(items.length + index + 1).padStart(3, '0') })));
        setText('');
        inputRef.current?.focus();
    };

    const chooseTextFiles = async (files: FileList | null) => {
        if (!files?.length) return;
        await addTextFiles(Array.from(files));
        if (textFileRef.current) textFileRef.current.value = '';
    };

    const chooseMediaFiles = async (files: FileList | null) => {
        if (!files?.length) return;
        await addMediaFiles(Array.from(files));
        if (mediaFileRef.current) mediaFileRef.current.value = '';
    };

    const chooseDestination = async () => {
        try {
            const path = await window.electron.selectFolder();
            if (path) {
                setDestination(path);
                localStorage.setItem('base64-output-folder', path);
            }
        } catch (error) {
            toast.error(t('Could not export batch'), { description: error instanceof Error ? t(error.message) : t('Try again.') });
        }
    };

    const exportDecoded = async () => {
        if (!destination) {
            toast.info(t('Choose an output folder to export the batch.'));
            return;
        }
        if (!validItems.length) {
            toast.info(t('No valid files to export.'));
            return;
        }
        setBusy('exporting');
        try {
            const paths = await window.electron.exportBase64MediaBatch(
                validItems.map(item => ({ input: item.input, name: item.name })),
                destination,
            );
            toast.success(t('Files exported'), { description: t('{{count}} files saved to {{folder}}', { count: paths.length, folder: destination }) });
        } catch (error) {
            toast.error(t('Could not export batch'), { description: error instanceof Error ? t(error.message, { max: 90, count: 50 }) : t('Try again.') });
        } finally {
            setBusy('idle');
        }
    };

    const encodeFiles = async () => {
        if (!destination) {
            toast.info(t('Choose an output folder to export the batch.'));
            return;
        }
        if (!sourceFiles.length) {
            toast.info(t('Choose image or video files to encode.'));
            return;
        }
        setBusy('exporting');
        try {
            const paths = await window.electron.encodeMediaFilesAsBase64(sourceFiles.map(file => file.path), destination, useDataUrl);
            toast.success(t('Base64 text files exported'), { description: t('{{count}} files saved to {{folder}}', { count: paths.length, folder: destination }) });
        } catch (error) {
            toast.error(t('Could not export batch'), { description: error instanceof Error ? t(error.message, { max: 90, count: 50 }) : t('Try again.') });
        } finally {
            setBusy('idle');
        }
    };

    return (
        <>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-black/25 p-1" role="group" aria-label={t('Base64 task')}>
                    <button type="button" aria-pressed={mode === 'decode'} onClick={() => setMode('decode')} className={'flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ' + (mode === 'decode' ? 'bg-sky-300/15 text-sky-100' : 'text-zinc-400 hover:text-zinc-200')}>
                        <ArrowLeftRight size={14} aria-hidden="true" />{t('Decode Base64')}
                    </button>
                    <button type="button" aria-pressed={mode === 'encode'} onClick={() => setMode('encode')} className={'flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ' + (mode === 'encode' ? 'bg-sky-300/15 text-sky-100' : 'text-zinc-400 hover:text-zinc-200')}>
                        <FileText size={14} aria-hidden="true" />{t('Encode files')}
                    </button>
                </div>

                {mode === 'decode' ? (
                    <section className="space-y-2">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">{t('Paste Base64 text')}</h3>
                            <button type="button" disabled={!text} onClick={() => setText('')} className="text-xs text-zinc-400 underline underline-offset-2 disabled:opacity-40">{t('Clear input')}</button>
                        </div>
                        <textarea
                            ref={inputRef}
                            value={text}
                            onChange={event => setText(event.target.value)}
                            disabled={busy !== 'idle'}
                            aria-label={t('Paste Base64 text')}
                            placeholder={t('Base64 text placeholder')}
                            rows={7}
                            className="control-input min-h-36 w-full resize-y font-mono text-[11px] leading-5"
                        />
                        <p className="text-[11px] leading-relaxed text-zinc-400">{t('One Base64 value per line. Data URLs are supported.')}</p>
                        <button type="button" disabled={!text.trim() || busy !== 'idle'} onClick={addText} className="primary-action">
                            {busy === 'inspecting' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <ClipboardPaste size={16} aria-hidden="true" />}{t('Add to preview')}
                        </button>
                        <input ref={textFileRef} type="file" accept=".txt,.b64,.base64,text/plain" multiple className="sr-only" aria-label={t('Load text files')} onChange={event => void chooseTextFiles(event.target.files)} />
                        <button type="button" disabled={busy !== 'idle'} onClick={() => textFileRef.current?.click()} className="secondary-action"><FileText size={15} aria-hidden="true" />{t('Load text files')}</button>
                        <p className="text-[11px] leading-relaxed text-zinc-400">{t('Or load text files containing Base64. Raw media files named .txt are detected too.')}</p>
                        <p className="text-[11px] leading-relaxed text-zinc-500">{t('Up to 50 MiB per item, 90 MiB per batch, and 50 items.')}</p>
                    </section>
                ) : (
                    <section className="space-y-2">
                        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">{t('Convert media to text')}</h3>
                        <input ref={mediaFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif,video/mp4,video/quicktime,video/webm,video/x-matroska,.m4v,.mkv,.avi" multiple className="sr-only" aria-label={t('Choose image or video files')} onChange={event => void chooseMediaFiles(event.target.files)} />
                        <button type="button" disabled={busy !== 'idle'} onClick={() => mediaFileRef.current?.click()} className="secondary-action"><FileImage size={15} aria-hidden="true" />{t('Choose image or video files')}</button>
                        <p className="text-[11px] leading-relaxed text-zinc-400">{t('Creates one .txt file per image or video. The encoded content stays on this device.')}</p>
                        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-white/[0.06] bg-black/15 px-3 py-2.5 text-xs text-zinc-300">
                            <input type="checkbox" checked={useDataUrl} onChange={event => setUseDataUrl(event.target.checked)} disabled={busy !== 'idle'} className="mt-0.5 accent-sky-400" />
                            <span><span className="block font-medium">{t('Include data URL header')}</span><span className="mt-1 block text-[11px] leading-4 text-zinc-400">{t('For example: data:video/mp4;base64,…')}</span></span>
                        </label>
                        <p className="text-[11px] leading-relaxed text-zinc-500">{t('Up to 50 MiB per file, 90 MiB per batch, and 50 files.')}</p>
                    </section>
                )}

                <section className="border-t border-white/[0.08] pt-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">{mode === 'decode' ? t('Input') : t('Media files')} <span className="normal-case">({mode === 'decode' ? items.length : sourceFiles.length})</span></h3>
                        {mode === 'decode' && items.length > 0 && <button type="button" onClick={clear} disabled={busy !== 'idle'} className="text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-40">{t('Clear batch')}</button>}
                        {mode === 'encode' && sourceFiles.length > 0 && <button type="button" onClick={clearSourceFiles} disabled={busy !== 'idle'} className="text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-40">{t('Clear batch')}</button>}
                    </div>
                    {mode === 'decode' ? (
                        items.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-xs leading-5 text-zinc-400">{t('Paste encoded image or video data, or load text files to preview it here.')}</p> : (
                            <ul className="space-y-1.5">
                                {items.map(item => {
                                    const selected = item.id === selectedId;
                                    const statusIcon = item.status === 'ready'
                                        ? <Check size={13} className="text-emerald-300" aria-label={t('Base64 preview is ready.')} />
                                        : item.status === 'error'
                                            ? <CircleAlert size={13} className="text-rose-300" aria-label={t('Invalid media')} />
                                            : <LoaderCircle size={13} className="animate-spin text-sky-300" aria-label={t('Checking…')} />;
                                    return (
                                        <li key={item.id} className={'flex items-center gap-1 rounded-lg border ' + (selected ? 'border-sky-300/30 bg-sky-300/[0.06]' : 'border-white/[0.06] bg-black/15')}>
                                            <button type="button" onClick={() => selectItem(item.id)} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300" aria-current={selected ? 'true' : undefined}>
                                                {statusIcon}<span className="min-w-0 flex-1 truncate text-xs text-zinc-300">{item.name}</span>
                                                <span className="shrink-0 text-[11px] text-zinc-400">{item.info?.format ?? (item.status === 'error' ? t('Invalid media') : t('Checking…'))}</span>
                                            </button>
                                            <button type="button" onClick={() => removeItem(item.id)} disabled={busy !== 'idle'} aria-label={t('Remove item') + ': ' + item.name} title={t('Remove item')} className="mr-1 rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200 disabled:opacity-40"><Minus size={13} aria-hidden="true" /></button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )
                    ) : sourceFiles.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-xs leading-5 text-zinc-400">{t('Choose image or video files to create Base64 text.')}</p> : (
                        <ul className="space-y-1.5">
                            {sourceFiles.map(file => {
                                const selected = file.path === selectedSourcePath;
                                const extension = file.name.split('.').pop()?.toLowerCase();
                                const isVideo = ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi'].includes(extension || '');
                                return (
                                    <li key={file.path} className={'flex items-center gap-1 rounded-lg border ' + (selected ? 'border-sky-300/30 bg-sky-300/[0.06]' : 'border-white/[0.06] bg-black/15')}>
                                        <button type="button" onClick={() => selectSourceFile(file.path)} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300" aria-current={selected ? 'true' : undefined}>
                                            {isVideo ? <Video size={13} className="shrink-0 text-violet-200" aria-hidden="true" /> : <FileImage size={13} className="shrink-0 text-sky-200" aria-hidden="true" />}
                                            <span className="min-w-0 flex-1 truncate text-xs text-zinc-300">{file.name}</span>
                                            <span className="shrink-0 text-[11px] text-zinc-400">{formatBytes(file.sizeBytes)}</span>
                                        </button>
                                        <button type="button" onClick={() => removeSourceFile(file.path)} disabled={busy !== 'idle'} aria-label={t('Remove item') + ': ' + file.name} title={t('Remove item')} className="mr-1 rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200 disabled:opacity-40"><Minus size={13} aria-hidden="true" /></button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>

            <div className="controls-footer space-y-3 border-t border-white/5 bg-black/20 p-4">
                <button type="button" onClick={() => void chooseDestination()} className="control-card">
                    <FolderOpen size={18} className="shrink-0 text-blue-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-left">
                        <span className="block text-sm font-medium">{destination ? destination.split(/[\\/]/).pop() : t('Choose output folder')}</span>
                        <span className="block truncate text-xs text-zinc-400">{destination || t('No destination selected')}</span>
                    </span>
                </button>
                <button type="button" onClick={() => void (mode === 'decode' ? exportDecoded() : encodeFiles())} disabled={busy !== 'idle' || (mode === 'decode' ? !validItems.length : !sourceFiles.length)} className="primary-action">
                    {busy === 'exporting' ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Upload size={17} aria-hidden="true" />}
                    {mode === 'decode' ? t('Export {{count}} files', { count: validItems.length }) : t('Export {{count}} Base64 text files', { count: sourceFiles.length })}
                </button>
            </div>
        </>
    );
}
