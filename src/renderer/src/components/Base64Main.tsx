import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Download, FileImage, FileText, LoaderCircle, Video } from 'lucide-react';
import { toast } from 'sonner';
import { Base64MediaItem, useBase64Store } from '../features/base64/store';
import { useLocale } from '../i18n';

function previewUrl(item: Base64MediaItem): string {
    const source = item.input.trim();
    const dataUrl = source.match(/^data:[^,]*;base64,([\s\S]*)$/i);
    const payload = (dataUrl ? dataUrl[1] : source).replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    const paddedPayload = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
    return 'data:' + (item.info?.mime ?? 'application/octet-stream') + ';base64,' + paddedPayload;
}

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

export function Base64Main() {
    const { t } = useLocale();
    const mode = useBase64Store(state => state.mode);
    const items = useBase64Store(state => state.items);
    const selectedId = useBase64Store(state => state.selectedId);
    const sourceFiles = useBase64Store(state => state.sourceFiles);
    const selectedSourcePath = useBase64Store(state => state.selectedSourcePath);
    const useDataUrl = useBase64Store(state => state.useDataUrl);
    const busy = useBase64Store(state => state.busy);
    const setBusy = useBase64Store(state => state.setBusy);
    const selected = items.find(item => item.id === selectedId) ?? items[0];
    const selectedSource = sourceFiles.find(file => file.path === selectedSourcePath) ?? sourceFiles[0];
    const [previewError, setPreviewError] = useState(false);

    useEffect(() => setPreviewError(false), [selected?.id]);

    const saveSelected = async () => {
        if (!selected || selected.status !== 'ready') return;
        setBusy('exporting');
        try {
            const savedPath = await window.electron.saveBase64Media(selected.input, selected.name);
            if (savedPath) toast.success(t('File saved'), { description: savedPath });
        } catch (error) {
            toast.error(t('Could not save file'), { description: error instanceof Error ? t(error.message, { max: 50 }) : t('Try again.') });
        } finally {
            setBusy('idle');
        }
    };

    if (mode === 'encode') {
        if (!selectedSource) {
            return (
                <section className="flex min-h-0 flex-1 flex-col items-center justify-center p-8 text-center">
                    <div className="max-w-lg rounded-2xl border border-white/[0.08] bg-white/[0.025] p-8 shadow-2xl">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/15 bg-sky-400/10 text-sky-200"><FileText size={25} aria-hidden="true" /></div>
                        <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white">{t('Convert media to text')}</h2>
                        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-400">{t('Choose image or video files to create Base64 text.')}</p>
                        <p className="mt-5 text-xs text-zinc-500">{t('Encoded content stays on this device.')}</p>
                    </div>
                </section>
            );
        }

        const extension = selectedSource.name.split('.').pop()?.toUpperCase() || t('Media');
        const isVideo = ['MP4', 'MOV', 'M4V', 'WEBM', 'MKV', 'AVI'].includes(extension);
        return (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5 lg:p-6">
                <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-200/70">{t('Base64 text output')}</p>
                        <h2 className="mt-1 truncate text-lg font-semibold text-white">{selectedSource.name}</h2>
                    </div>
                    <span className="rounded-full border border-emerald-300/15 bg-emerald-300/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-200/80">{t('Processed locally')}</span>
                </header>

                <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
                    <section className="flex min-h-[320px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black/30 p-8 text-center shadow-2xl">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-300/15 bg-sky-300/[0.07] text-sky-200">{isVideo ? <Video size={28} aria-hidden="true" /> : <FileImage size={28} aria-hidden="true" />}</div>
                        <h3 className="mt-5 text-xl font-semibold text-white">{t('Ready to encode')}</h3>
                        <p className="mt-2 max-w-lg text-sm leading-6 text-zinc-400">{t('Each selected media file becomes a plain text file containing its Base64 representation.')}</p>
                        <div className="mt-6 flex max-w-full items-center gap-2 rounded-xl border border-white/[0.08] bg-black/25 px-4 py-3 font-mono text-xs text-zinc-300">
                            <FileText size={15} className="shrink-0 text-sky-200" aria-hidden="true" /><span className="truncate">{selectedSource.name}.txt</span>
                        </div>
                    </section>

                    <aside className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                        <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
                            {isVideo ? <Video size={17} className="text-violet-200" aria-hidden="true" /> : <FileImage size={17} className="text-sky-200" aria-hidden="true" />}
                            {isVideo ? t('Video') : t('Image')}
                        </div>
                        <dl className="space-y-3 border-t border-white/[0.08] pt-3 text-xs">
                            <div className="flex items-center justify-between gap-3"><dt className="text-zinc-500">{t('Format')}</dt><dd className="text-right text-zinc-300">{extension}</dd></div>
                            <div className="flex items-center justify-between gap-3"><dt className="text-zinc-500">{t('Size')}</dt><dd className="text-right text-zinc-300">{formatBytes(selectedSource.sizeBytes)}</dd></div>
                            <div className="flex items-center justify-between gap-3"><dt className="text-zinc-500">{t('Output')}</dt><dd className="text-right text-zinc-300">.txt</dd></div>
                            <div className="flex items-center justify-between gap-3"><dt className="text-zinc-500">{t('Text format')}</dt><dd className="text-right text-zinc-300">{useDataUrl ? t('Data URL') : t('Raw Base64')}</dd></div>
                        </dl>
                        <p className="border-t border-white/[0.08] pt-3 text-xs leading-5 text-zinc-500">{t('Choose an output folder and export to create one text file per selected image or video.')}</p>
                        <p className="flex items-start gap-2 text-[11px] leading-5 text-emerald-200/70"><Check size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{t('Encoded content stays on this device.')}</p>
                    </aside>
                </div>
            </div>
        );
    }

    if (!selected) {
        return (
            <section className="flex min-h-0 flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="max-w-lg rounded-2xl border border-white/[0.08] bg-white/[0.025] p-8 shadow-2xl">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/15 bg-sky-400/10 text-sky-200"><FileImage size={25} aria-hidden="true" /></div>
                    <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white">{t('No Base64 items yet')}</h2>
                    <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-400">{t('Paste encoded image or video data, or load text files to preview it here.')}</p>
                    <p className="mt-5 text-xs text-zinc-500">{t('Decoded content stays on this device.')}</p>
                </div>
            </section>
        );
    }

    if (selected.status === 'checking') {
        return <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-sm text-zinc-400"><LoaderCircle size={22} className="animate-spin text-sky-300" aria-hidden="true" />{t('Checking…')}</div>;
    }

    if (selected.status === 'error' || !selected.info) {
        return (
            <section className="flex min-h-0 flex-1 flex-col items-center justify-center p-8 text-center">
                <div role="alert" className="max-w-lg rounded-2xl border border-rose-400/20 bg-rose-400/[0.06] p-6">
                    <AlertCircle size={25} className="mx-auto text-rose-300" aria-hidden="true" />
                    <h2 className="mt-4 text-lg font-semibold text-zinc-100">{t('Invalid media')}</h2>
                    <p className="mt-2 break-words text-sm leading-6 text-rose-100/80">{selected.error || t('Could not preview this media.')}</p>
                </div>
            </section>
        );
    }

    const info = selected.info;
    const mediaPreview = previewUrl(selected);

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5 lg:p-6">
            <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-200/70">{t('Media preview')}</p>
                    <h2 className="mt-1 truncate text-lg font-semibold text-white">{selected.name + '.' + info.extension}</h2>
                </div>
                <button type="button" disabled={busy !== 'idle'} onClick={() => void saveSelected()} className="secondary-action w-auto px-3">
                    {busy === 'exporting' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
                    {t('Save original file')}
                </button>
            </header>

            <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
                <section className="flex min-h-[320px] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black/40 p-3 shadow-2xl">
                    {previewError ? <p role="status" className="max-w-md text-center text-sm leading-6 text-zinc-400">{t('Preview could not be loaded.')}</p>
                        : info.kind === 'video' ? (
                            <video key={selected.id} src={mediaPreview} controls preload="metadata" onError={() => setPreviewError(true)} aria-label={t('Video preview')} className="max-h-[70vh] w-full bg-black object-contain" />
                        ) : (
                            <img key={selected.id} src={mediaPreview} onError={() => setPreviewError(true)} alt={t('Media preview') + ': ' + selected.name} className="max-h-[70vh] max-w-full object-contain" />
                        )}
                </section>

                <aside className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
                        {info.kind === 'video' ? <Video size={17} className="text-violet-200" aria-hidden="true" /> : <FileImage size={17} className="text-sky-200" aria-hidden="true" />}
                        {info.kind === 'video' ? t('Video') : t('Image')}
                    </div>
                    <dl className="space-y-3 border-t border-white/[0.08] pt-3 text-xs">
                        <div className="flex items-center justify-between gap-3"><dt className="text-zinc-500">{t('Format')}</dt><dd className="text-right text-zinc-300">{info.format} · .{info.extension}</dd></div>
                        {info.width && info.height && <div className="flex items-center justify-between gap-3"><dt className="text-zinc-500">{t('Dimensions')}</dt><dd className="text-right text-zinc-300">{info.width} × {info.height}</dd></div>}
                        <div className="flex items-center justify-between gap-3"><dt className="text-zinc-500">{t('Size')}</dt><dd className="text-right text-zinc-300">{formatBytes(info.sizeBytes)}</dd></div>
                    </dl>
                    <p className="border-t border-white/[0.08] pt-3 text-xs leading-5 text-zinc-500">{t('Save a previewable image or video from Base64 text, in its detected format.')}</p>
                </aside>
            </div>
        </div>
    );
}
