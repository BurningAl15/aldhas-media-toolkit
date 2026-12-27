
import { contextBridge, ipcRenderer } from 'electron'
import { ImageJob, BatchConfig } from '../shared/types'

const api = {
    selectFiles: () => ipcRenderer.invoke('select-files'),
    selectVideoFile: () => ipcRenderer.invoke('video-review:select-video'),
    selectFolder: () => ipcRenderer.invoke('select-folder'),
    scanImage: (path: string) => ipcRenderer.invoke('scan-image', path),
    prepareVideoPreview: (path: string) => ipcRenderer.invoke('prepare-video-preview', path),
    estimateSize: (job: ImageJob, config: BatchConfig) => ipcRenderer.invoke('estimate-size', job, config),
    startBatch: (jobs: ImageJob[], config: BatchConfig) => ipcRenderer.invoke('start-batch', jobs, config),
    onBatchProgress: (callback: (data: any) => void) => {
        const handler = (_: any, data: any) => callback(data);
        ipcRenderer.on('batch-progress', handler);
        return () => ipcRenderer.off('batch-progress', handler);
    },
    extractVideoFrames: (videoPath: string, destination: string, intervalSeconds: number, format: 'jpg' | 'png') =>
        ipcRenderer.invoke('video-review:extract-frames', videoPath, destination, intervalSeconds, format),
    getVideoReviewSetup: () => ipcRenderer.invoke('video-review:setup'),
    openLicenses: (): Promise<void> => ipcRenderer.invoke('open-licenses'),
    chooseWhisperCli: () => ipcRenderer.invoke('video-review:choose-whisper'),
    chooseWhisperModel: () => ipcRenderer.invoke('video-review:choose-model'),
    downloadWhisperModel: () => ipcRenderer.invoke('video-review:download-model'),
    transcribeVideo: (videoPath: string, language: string = 'auto') => ipcRenderer.invoke('video-review:transcribe', videoPath, language),
    saveVideoTranscript: (fileName: string, segments: Array<{ start: number; end: number; text: string }>, format: 'txt' | 'srt') =>
        ipcRenderer.invoke('video-review:save-transcript', fileName, segments, format),
    inspectBase64Media: (input: string) => ipcRenderer.invoke('base64:inspect', input),
    saveBase64Media: (input: string, suggestedName: string) => ipcRenderer.invoke('base64:save', input, suggestedName),
    exportBase64MediaBatch: (items: Array<{ input: string; name: string }>, destination: string) =>
        ipcRenderer.invoke('base64:export-batch', items, destination),
    encodeMediaFilesAsBase64: (paths: string[], destination: string, useDataUrl: boolean) =>
        ipcRenderer.invoke('base64:encode-files', paths, destination, useDataUrl),
    onVideoReviewProgress: (callback: (data: { phase: string; message?: string; percent: number }) => void) => {
        const setupHandler = (_: any, data: any) => callback(data);
        const transcriptionHandler = (_: any, data: any) => callback({ phase: 'transcription', ...data });
        ipcRenderer.on('video-review:setup-progress', setupHandler);
        ipcRenderer.on('video-review:transcription-progress', transcriptionHandler);
        return () => {
            ipcRenderer.off('video-review:setup-progress', setupHandler);
            ipcRenderer.off('video-review:transcription-progress', transcriptionHandler);
        };
    },
    getPathForFile: (file: File) => import('electron').then(({ webUtils }) => webUtils.getPathForFile(file)),

    // SecurePack
    startSecurePack: (job: any, outputIpzPath: string, password: string, settings: any) => ipcRenderer.invoke('start-secure-pack', job, outputIpzPath, password, settings),

    // Generic Callbacks (needed for SecurePackSidebar & Store)
    invoke: (channel: string, ...args: any[]) => ipcRenderer.invoke(channel, ...args),
    on: (channel: string, func: (...args: any[]) => void) => {
        const subscription = (_event: any, ...args: any[]) => func(...args);
        ipcRenderer.on(channel, subscription);
        return () => ipcRenderer.removeListener(channel, subscription);
    },
    scanDirectory: (path: string) => ipcRenderer.invoke('scan-directory', path)
}

if (process.contextIsolated) {
    try {
        contextBridge.exposeInMainWorld('electron', api)
    } catch (error) {
        console.error(error)
    }
} else {
    // @ts-ignore
    window.electron = api
}

export type IElectronAPI = typeof api
