import { app, shell, BrowserWindow, protocol, net } from 'electron'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { registerIpcHandlers } from './ipc'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

function createWindow(): void {
    const mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        show: false,
        autoHideMenuBar: true,
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 15, y: 15 },
        vibrancy: 'under-window',
        visualEffectState: 'active',
        icon: join(__dirname, '../../build/icon.png'), // for dev
        webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            sandbox: false,
            contextIsolation: true,
            nodeIntegration: false
        }
    })

    // IPC Handlers are registered globally in app.whenReady()

    mainWindow.on('ready-to-show', () => {
        mainWindow.show()
    })

    mainWindow.webContents.setWindowOpenHandler((details) => {
        shell.openExternal(details.url)
        return { action: 'deny' }
    })

    if (process.env.VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
        mainWindow.webContents.openDevTools()
    } else {
        mainWindow.loadFile(join(__dirname, '../../dist/index.html'))
    }
}

app.whenReady().then(() => {
    // registerIpcHandlers() called inside createWindow usually, but if we need mainWindow...
    // easier to defer registration or handle it differently.
    // Actually, we can just register handlers once, and use `event.sender` in handler.
    // But for progress events originating from outside a request, we need reference.
    // Let's create window then register.

    // Register custom protocol 'media' to serve local files
    protocol.handle('media', (request) => {
        const url = request.url.replace('media://', '')
        // Decode URL to handle spaces and special chars
        const filePath = decodeURIComponent(url)
        return net.fetch('file://' + filePath)
    })

    createWindow()

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
})

// Register IPC handlers once, globally
registerIpcHandlers();

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})
