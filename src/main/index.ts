import { app, shell, BrowserWindow, protocol } from 'electron'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { join, dirname, extname, isAbsolute, resolve } from 'path'
import { fileURLToPath } from 'url'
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
        minWidth: 480,
        minHeight: 600,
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
        // Only web pages leave the app; other schemes could launch local programs.
        if (URL.canParse(details.url) && new URL(details.url).protocol === 'https:') void shell.openExternal(details.url)
        return { action: 'deny' }
    })

    // A dropped link or file must never replace the interface.
    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (url !== mainWindow.webContents.getURL()) event.preventDefault()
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
    protocol.handle('media', async (request) => {
        const mediaUrl = new URL(request.url)
        const urlPath = decodeURIComponent(mediaUrl.pathname)
        // The stable host avoids URL parsers lowercasing a case-sensitive path.
        // Retain compatibility with older media://<absolute-path> URLs too.
        const filePath = mediaUrl.hostname === 'local-file'
            ? urlPath
            : `/${mediaUrl.hostname}${urlPath}`
        if (!isAbsolute(filePath)) return new Response('Invalid local media path', { status: 400 })
        const safePath = resolve(filePath)
        let fileInfo
        try {
            fileInfo = await stat(safePath)
        } catch {
            return new Response('Media file not found', { status: 404 })
        }
        if (!fileInfo.isFile()) return new Response('Media file not found', { status: 404 })

        const contentType = ({
            '.avif': 'image/avif', '.gif': 'image/gif', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
            '.aac': 'audio/aac', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
            '.avi': 'video/x-msvideo', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.mov': 'video/quicktime', '.mp4': 'video/mp4', '.webm': 'video/webm',
        } as Record<string, string>)[extname(safePath).toLowerCase()] || 'application/octet-stream'
        const baseHeaders = {
            'accept-ranges': 'bytes',
            'cache-control': 'no-store',
            'content-type': contentType,
        }

        if (request.method === 'HEAD') {
            return new Response(null, { status: 200, headers: { ...baseHeaders, 'content-length': String(fileInfo.size) } })
        }

        const range = request.headers.get('range')
        if (range) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
            if (!match || (!match[1] && !match[2])) {
                return new Response(null, { status: 416, headers: { ...baseHeaders, 'content-range': `bytes */${fileInfo.size}` } })
            }
            const suffixLength = match[1] ? 0 : Number(match[2])
            const start = match[1] ? Number(match[1]) : Math.max(0, fileInfo.size - suffixLength)
            const end = match[2] && match[1] ? Math.min(Number(match[2]), fileInfo.size - 1) : fileInfo.size - 1
            if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= fileInfo.size || end < start) {
                return new Response(null, { status: 416, headers: { ...baseHeaders, 'content-range': `bytes */${fileInfo.size}` } })
            }
            const body = Readable.toWeb(createReadStream(safePath, { start, end })) as ReadableStream
            return new Response(body, {
                status: 206,
                headers: { ...baseHeaders, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${fileInfo.size}` },
            })
        }

        const body = Readable.toWeb(createReadStream(safePath)) as ReadableStream
        return new Response(body, { status: 200, headers: { ...baseHeaders, 'content-length': String(fileInfo.size) } })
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
