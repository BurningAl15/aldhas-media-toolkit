import React, { useRef, useState } from 'react';
import { Check, CircleAlert, ClipboardPaste, FileText, FolderOpen, LoaderCircle, Minus, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useBase64Store } from '../../features/base64/store';
import { useLocale } from '../../i18n';

export function Base64Sidebar() {
    const { t } = useLocale();
    const items = useBase64Store(state => state.items);
    const selectedId = useBase64Store(state => state.selectedId);
    const busy = useBase64Store(state => state.busy);
    const addEntries = useBase64Store(state => state.addEntries);
    const addTextFiles = useBase64Store(state => state.addTextFiles);
    const selectItem = useBase64Store(state => state.selectItem);
    const removeItem = useBase64Store(state => state.removeItem);
    const clear = useBase64Store(state => state.clear);
    const setBusy = useBase64Store(state => state.setBusy);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const [text, setText] = useState('');
    const [destination, setDestination] = useState(() => localStorage.getItem('base64-output-folder') || '');
    const validItems = items.filter(item => item.status === 'ready');

    const addText = () => {
        const values = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        void addEntries(values.map((input, index) => ({ input, name: 'media-' + String(items.length + index + 1).padStart(3, '0') })));
        setText('');
        inputRef.current?.focus();
    };

    const chooseFiles = async (files: FileList | null) => {
        if (!files?.length) return;
        await addTextFiles(Array.from(files));
        if (fileRef.current) fileRef.current.value = '';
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

    const exportAll = async () => {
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

    return (
        <>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
                <section className="space-y-2">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{t('Paste Base64 text')}</h3>
                        <button type="button" disabled={!text} onClick={() => setText('')} className="text-xs text-zinc-500 underline underline-offset-2 disabled:opacity-40">{t('Clear input')}</button>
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
                    <p className="text-[11px] leading-relaxed text-zinc-500">{t('One Base64 value per line. Data URLs are supported.')}</p>
                    <button type="button" disabled={!text.trim() || busy !== 'idle'} onClick={addText} className="primary-action">
                        {busy === 'inspecting' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <ClipboardPaste size={16} aria-hidden="true" />}
                        {t('Add to preview')}
                    </button>
                    <input ref={fileRef} type="file" accept=".txt,.b64,.base64,text/plain" multiple className="sr-only" aria-label={t('Load text files')} onChange={event => void chooseFiles(event.target.files)} />
                    <button type="button" disabled={busy !== 'idle'} onClick={() => fileRef.current?.click()} className="secondary-action">
                        <FileText size={15} aria-hidden="true" />{t('Load text files')}
                    </button>
                    <p className="text-[11px] leading-relaxed text-zinc-500">{t('Or load text files containing Base64.')}</p>
                    <p className="text-[10px] leading-relaxed text-zinc-600">{t('Up to 50 MiB per item, 90 MiB per batch, and 50 items.')}</p>
                </section>

                <section className="border-t border-white/[0.08] pt-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{t('Input')} <span className="normal-case">({items.length})</span></h3>
                        {items.length > 0 && <button type="button" onClick={clear} disabled={busy !== 'idle'} className="text-xs text-zinc-500 hover:text-zinc-200 disabled:opacity-40">{t('Clear batch')}</button>}
                    </div>
                    {items.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-xs leading-5 text-zinc-500">{t('Paste encoded image or video data, or load text files to preview it here.')}</p> : (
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
                                            {statusIcon}
                                            <span className="min-w-0 flex-1 truncate text-xs text-zinc-300">{item.name}</span>
                                            <span className="shrink-0 text-[10px] text-zinc-500">{item.info?.format ?? (item.status === 'error' ? t('Invalid media') : t('Checking…'))}</span>
                                        </button>
                                        <button type="button" onClick={() => removeItem(item.id)} disabled={busy !== 'idle'} aria-label={t('Remove item') + ': ' + item.name} title={t('Remove item')} className="mr-1 rounded p-1.5 text-zinc-500 hover:bg-white/10 hover:text-zinc-200 disabled:opacity-40"><Minus size={13} aria-hidden="true" /></button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>

            <div className="space-y-3 border-t border-white/5 bg-black/20 p-4">
                <button type="button" onClick={() => void chooseDestination()} className="control-card">
                    <FolderOpen size={18} className="shrink-0 text-blue-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-left">
                        <span className="block text-sm font-medium">{destination ? destination.split(/[\\/]/).pop() : t('Choose output folder')}</span>
                        <span className="block truncate text-xs text-zinc-500">{destination || t('Choose output folder')}</span>
                    </span>
                </button>
                <button type="button" onClick={() => void exportAll()} disabled={!validItems.length || busy !== 'idle'} className="primary-action">
                    {busy === 'exporting' ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Upload size={17} aria-hidden="true" />}
                    {t('Export {{count}} files', { count: validItems.length })}
                </button>
            </div>
        </>
    );
}
