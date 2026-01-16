import { IElectronAPI } from '../../preload/index'

declare global {
    interface Window {
        electron: IElectronAPI
    }
}
