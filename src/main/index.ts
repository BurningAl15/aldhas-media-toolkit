import { app, shell, BrowserWindow, protocol, net } from 'electron'
import { join, dirname, isAbsolute, resolve } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { registerIpcHandlers } from './ipc'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

protocol.registerSchemesAsPrivileged([{
    scheme: 'media',
    privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
    },
}])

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
        const mediaUrl = new URL(request.url)
        const urlPath = decodeURIComponent(mediaUrl.pathname)
        // The stable host avoids URL parsers lowercasing a case-sensitive path.
        // Retain compatibility with older media://<absolute-path> URLs too.
        const filePath = mediaUrl.hostname === 'local-file'
            ? urlPath
            : `/${mediaUrl.hostname}${urlPath}`
        if (!isAbsolute(filePath)) return new Response('Invalid local media path', { status: 400 })
        const safePath = resolve(filePath)
        const fileUrl = pathToFileURL(safePath).toString()
        return net.fetch(fileUrl)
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
