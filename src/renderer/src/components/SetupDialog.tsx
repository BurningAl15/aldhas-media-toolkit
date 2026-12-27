import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, Download, FolderOpen, Loader2, RefreshCw, Scale, ShieldCheck, X } from 'lucide-react';
import { useLocale } from '../i18n';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';

type Setup = { ready: boolean; whisperPath?: string; modelPath?: string };

export function SetupDialog({ onClose }: { onClose: () => void }) {
    const { locale } = useLocale();
    const es = locale === 'es';
    const [setup, setSetup] = useState<Setup | null>(null);
    const [busy, setBusy] = useState(false);
    const dialogRef = useDialogAccessibility(() => { if (!busy) onClose(); });
    const [progress, setProgress] = useState<number | null>(null);
    const [error, setError] = useState('');
    const refresh = useCallback(async () => {
        try { setSetup(await window.electron.getVideoReviewSetup()); setError(''); }
        catch { setError(es ? 'No se pudo comprobar la configuración. Inténtalo de nuevo.' : 'Could not check setup. Please try again.'); }
    }, [es]);
    useEffect(() => {
        void refresh();
        return window.electron.onVideoReviewProgress(event => {
            if (event.phase === 'download-model') setProgress(event.percent);
        });
    }, [refresh]);
    const action = async (run: () => Promise<Setup>) => {
        setBusy(true); setError('');
        try { setSetup(await run()); window.dispatchEvent(new Event('aldha-setup-changed')); }
        catch (err) { setError(err instanceof Error ? err.message : (es ? 'No se pudo completar la acción.' : 'Could not complete the action.')); }
        finally { setBusy(false); setProgress(null); }
    };
    const status = (ready: boolean) => <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${ready ? 'text-emerald-300' : 'text-amber-200'}`}>
        {ready ? <CheckCircle2 size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
        {ready ? (es ? 'Detectado' : 'Detected') : (es ? 'Falta configurar' : 'Setup needed')}
    </span>;
    return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" role="presentation">
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="setup-title" aria-describedby="setup-description" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-zinc-900 p-6 text-zinc-100 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
                <div><p className="text-xs font-semibold uppercase tracking-widest text-sky-300">{es ? 'Preparación' : 'Getting started'}</p>
                    <h2 id="setup-title" className="mt-2 text-2xl font-semibold">{es ? 'Prepara tus herramientas' : 'Set up your tools'}</h2>
                    <p id="setup-description" className="mt-2 text-sm leading-6 text-zinc-300">{es ? 'Revisa lo necesario para la transcripción local. Puedes usar la aplicación y volver aquí después.' : 'Check what local transcription needs. You can use the app and come back here later.'}</p>
                </div>
                <button type="button" disabled={busy} onClick={onClose} aria-label={es ? 'Cerrar preparación' : 'Close setup'} className="icon-action"><X size={18} aria-hidden="true" /></button>
            </div>
            <div className="mt-5 rounded-xl border border-sky-400/15 bg-sky-400/5 p-4 text-sm leading-6 text-zinc-200"><ShieldCheck size={18} className="mb-2 text-sky-300" aria-hidden="true" />{es ? 'La transcripción es opcional y se procesa en este equipo. Solo se accede a tus archivos cuando los seleccionas; no necesitas conceder permisos aquí.' : 'Transcription is optional and runs on this device. Files are accessed when you select them; no permissions are required here.'}</div>
            <section className="mt-5 space-y-3" aria-label={es ? 'Requisitos de transcripción' : 'Transcription requirements'}>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">whisper-cli</h3>{setup ? status(Boolean(setup.whisperPath)) : <span className="text-xs text-zinc-400">{error ? (es ? 'Sin comprobar' : 'Not checked') : (es ? 'Comprobando…' : 'Checking…')}</span>}</div>
                    <p className="mt-2 text-sm text-zinc-300">{es ? 'El programa que convierte el audio en texto. Si ya lo instalaste, selecciónalo aquí.' : 'The program that converts speech to text. If already installed, select it here.'}</p>
                    {setup?.whisperPath && <p className="mt-2 break-all text-xs text-zinc-400">{setup.whisperPath}</p>}
                    <button type="button" disabled={busy} onClick={() => void action(() => window.electron.chooseWhisperCli())} className="secondary-action mt-3 w-auto px-3 py-2"><FolderOpen size={15} aria-hidden="true" />{es ? 'Seleccionar ejecutable' : 'Select executable'}</button>
                    {!setup?.whisperPath && <p className="mt-2 text-xs leading-5 text-zinc-400">{es ? 'Si aún no lo tienes, primero instala whisper.cpp en tu equipo. La app no lo instala automáticamente.' : 'If needed, install whisper.cpp on your computer first. The app does not install it automatically.'}</p>}
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{es ? 'Modelo de voz' : 'Speech model'}</h3>{setup ? status(Boolean(setup.modelPath)) : <span className="text-xs text-zinc-400">{error ? (es ? 'Sin comprobar' : 'Not checked') : (es ? 'Comprobando…' : 'Checking…')}</span>}</div>
                    <p className="mt-2 text-sm text-zinc-300">{es ? 'Selecciona un modelo local o descarga el modelo small (aprox. 466 MiB) desde Hugging Face.' : 'Select a local model or download the small model (about 466 MiB) from Hugging Face.'}</p>
                    {setup?.modelPath && <p className="mt-2 break-all text-xs text-zinc-400">{setup.modelPath}</p>}
                    <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void action(() => window.electron.chooseWhisperModel())} className="secondary-action w-auto px-3 py-2"><FolderOpen size={15} aria-hidden="true" />{es ? 'Seleccionar modelo' : 'Select model'}</button>
                    {!setup?.modelPath && <button type="button" disabled={busy} onClick={() => { setProgress(0); void action(() => window.electron.downloadWhisperModel()); }} className="secondary-action w-auto px-3 py-2"><Download size={15} aria-hidden="true" />{es ? 'Descargar modelo' : 'Download model'}</button>}</div>
                    {progress !== null && <p role="status" className="mt-3 text-sm text-sky-200">{es ? 'Descargando' : 'Downloading'}: {progress}%</p>}
                </div>
            </section>
            {setup && <p role="status" className="mt-4 text-sm text-zinc-300">{setup.ready ? (es ? 'Ejecutable y modelo detectados. Puedes probar la transcripción con un video.' : 'Executable and model detected. You can try transcription with a video.') : (es ? 'La transcripción requiere ambos componentes. Las demás herramientas se pueden usar mientras tanto.' : 'Transcription needs both components. You can use other tools in the meantime.')}</p>}
            {error && <p role="alert" className="mt-3 break-words text-sm text-red-300">{error}</p>}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void refresh()} className="secondary-action w-auto px-3 py-2"><RefreshCw size={15} aria-hidden="true" />{es ? 'Volver a comprobar' : 'Check again'}</button>
                <button type="button" onClick={() => void window.electron.openLicenses().catch(() => setError(es ? 'No se pudieron abrir las licencias.' : 'Could not open the licenses.'))} className="secondary-action w-auto px-3 py-2"><Scale size={15} aria-hidden="true" />{es ? 'Licencias' : 'Licenses'}</button></div>
                <button type="button" disabled={busy} onClick={onClose} className="primary-action w-auto px-5 py-2.5">{busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}{es ? 'Continuar a la app' : 'Continue to app'}</button></div>
        </div>
    </div>;
}
