
import { contextBridge, ipcRenderer } from 'electron'
import { ImageJob, BatchConfig } from '../shared/types'

const api = {
    selectFiles: () => ipcRenderer.invoke('select-files'),
    selectFolder: () => ipcRenderer.invoke('select-folder'),
    scanImage: (path: string) => ipcRenderer.invoke('scan-image', path),
    estimateSize: (job: ImageJob, config: BatchConfig) => ipcRenderer.invoke('estimate-size', job, config),
    startBatch: (jobs: ImageJob[], config: BatchConfig) => ipcRenderer.invoke('start-batch', jobs, config),
    onBatchProgress: (callback: (data: any) => void) => {
        const handler = (_: any, data: any) => callback(data);
        ipcRenderer.on('batch-progress', handler);
        return () => ipcRenderer.off('batch-progress', handler);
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
