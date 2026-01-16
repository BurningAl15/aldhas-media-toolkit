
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
    getPathForFile: (file: File) => import('electron').then(({ webUtils }) => webUtils.getPathForFile(file))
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
