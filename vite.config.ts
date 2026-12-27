import { defineConfig } from 'vite'
import electron from 'vite-plugin-electron'
import renderer from 'vite-plugin-electron-renderer'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
    root: 'src/renderer',
    base: './',
    publicDir: 'public',
    plugins: [
        react(),
        {
            // Vite's development server needs inline scripts and eval; the packaged app does not.
            name: 'strict-packaged-csp',
            apply: 'build',
            transformIndexHtml: html => html
                .replace(" 'unsafe-inline' 'unsafe-eval'; style-src", '; style-src')
                .replace("connect-src 'self' media: https:", "connect-src 'self' media:"),
        },
        electron([
            {
                // Main-Process entry file of the Electron App.
                entry: resolve(__dirname, 'src/main/index.ts'),
                vite: {
                    build: {
                        outDir: resolve(__dirname, 'dist-electron/main'),
                        rollupOptions: {
                            // Keep unzipper in Node's runtime module loader. Bundling its
                            // CommonJS entry lifts its optional S3-only dependency into
                            // a top-level import, which breaks local archive extraction
                            // when @aws-sdk/client-s3 is not installed.
                            external: ['sharp', 'unzipper'],
                        },
                    },
                },
            },
            {
                entry: resolve(__dirname, 'src/main/worker.ts'),
                vite: {
                    build: {
                        outDir: resolve(__dirname, 'dist-electron/main'),
                        rollupOptions: {
                            external: ['sharp', 'onnxruntime-node', '@imgly/background-removal-node'],
                        }
                    }
                }
            },
            {
                entry: resolve(__dirname, 'src/preload/index.ts'),
                onstart(options) {
                    options.reload()
                },
                vite: {
                    build: {
                        outDir: resolve(__dirname, 'dist-electron/preload'),
                    },
                },
            },
        ]),
        renderer(),
    ],
    build: {
        outDir: '../../dist',
        emptyOutDir: true,
    },
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src/renderer/src'),
        },
    },
})
