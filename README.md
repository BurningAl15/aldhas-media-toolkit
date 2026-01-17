# Image Prep 🎨

> **Versión 1.2.0 (Beta)** - *Soporte Multimedia Completo* 🎬

**Image Prep** es una aplicación de escritorio nativa para macOS diseñada para optimizar y preparar activos digitales. Originalmente enfocada en imágenes, ahora soporta **Video y GIFs**, convirtiéndola en una herramienta "Navaja Suiza" para creadores de contenido. Construida con **Electron, React, TypeScript, Sharp y FFmpeg**.

![Screenshot](https://via.placeholder.com/800x450?text=Image+Prep+Screenshot)

## ✨ Características Principales

### 🖼️ Módulo de Imágenes (v1.0)
- **Procesamiento Batch**: Optimiza cientos de imágenes en segundos.
- **Smart Focus**: Define el punto de interés (Cara, Objeto) y recorta automáticamente para diferentes formatos (Post, Story, Hero).
- **Modos de Ajuste**:
  - **Cover**: Recorte tradicional.
  - **Contain (Blur)**: Genera fondo desenfocado automáticamente.
- **Formatos**: JPG, PNG, WebP, AVIF.

### 🎥 Módulo de Video (v1.2)
- **Transcodificación FFmpeg**: Procesa videos localmente usando binarios estáticos (`ffmpeg-static`).
- **Quick Presets**:
  - **Max Optimization**: Para compartir por WhatsApp/Email (Archivos minúsculos).
  - **Balanced**: Ideal para redes sociales.
  - **High Quality**: Mantiene la calidad visual reduciendo peso.
- **Previsualización**: Vista previa de videos con thumbnails generados automáticamente.
- **Opciones Avanzadas**: Control de Bitrate, FPS, Escalado y eliminación de audio.

### 🎞️ Módulo de GIF (v1.1)
- **Compresión Extrema**: Control total sobre paleta de colores y dither.
- **Slider "Effort"**: Ajusta cuánto tiempo de CPU dedicar a encontrar la mejor compresión (Nivel 1-10).

### 🛠️ Arquitectura & Rendimiento
- **Separación de Contextos**: Cada pestaña (Image, GIF, Video) mantiene su propio estado y memoria.
- **Workers Dedicados**: Procesamiento pesado en hilos separados para mantener la UI fluida.
- **Strict Typing**: Base de código robusta y totalmente tipada en TypeScript.

---

## 🛠️ Stack Tecnológico

- **Frontend**: React 18, TailwindCSS v4, Zustand (Store), Sonner (Toasts).
- **Core**: Electron, Node.js.
- **Motores de Procesamiento**:
  - **Imágenes/GIFs**: `sharp` (vía `worker_threads`).
  - **Video**: `fluent-ffmpeg` + `ffmpeg-static` + `ffprobe-static`.
- **Build**: Vite, TypeScript, Electron-Builder (con soporte ASAR Unpacked para binarios).

---

## 🏗️ Estado Actual y Deuda Técnica

1.  **Video**: La funcionalidad de recorte (trimming) visual aún está en desarrollo. Actualmente solo transcodifica el archivo completo.
2.  **Memoria**: Se ha mejorado la gestión de memoria por pestañas, pero lotes masivos de video 4K aún podrían requerir optimización de streams.

---

## 📦 Cómo Construir (Build)

```bash
# Instalar dependencias
npm install

# Modo Desarrollo
npm run dev

# Compilar para Producción
# Incluye binarios de FFmpeg automáticamente en el paquete
npm run build
```

Los artefactos de producción se generarán en la carpeta `release/`.
