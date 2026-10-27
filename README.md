# Image Prep 🎨

> **Beta · versión del paquete 1.0.0** — Imágenes, GIF y transcodificación completa de video.

**Image Prep** es una aplicación de escritorio para preparar imágenes, GIFs, video y audio, y crear archivos cifrados SecurePack. Está construida con **Electron, React, TypeScript, Sharp y FFmpeg**.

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
- Optimiza GIFs, crea GIFs a partir de imágenes y extrae fotogramas.
- Permite ajustar la paleta, el dithering y el esfuerzo de compresión.

### 🎧 Audio y SecurePack
- Convierte audio entre MP3, AAC, WAV, OGG y M4A, con controles de bitrate, canales y normalización.
- SecurePack comprime y cifra carpetas en archivos `.ipz`, y permite extraerlos con una contraseña.
- La eliminación de fondo usa modelos de IA incluidos en el paquete de escritorio. El primer uso no requiere descargar modelos y las imágenes se procesan localmente.

### 🛠️ Arquitectura & Rendimiento
- Los trabajos de imagen, GIF, video y audio se procesan localmente; las operaciones pesadas usan hilos separados.
- La interfaz agrupa las herramientas por módulo y mantiene una cola compartida de trabajos.
- TypeScript se usa para los tipos de la app.

---

## 🛠️ Stack Tecnológico

- **Frontend**: React 19, TailwindCSS v4, Zustand (Store), Sonner (Toasts).
- **Core**: Electron, Node.js.
- **Motores de Procesamiento**:
  - **Imágenes/GIFs**: `sharp` (vía `worker_threads`).
  - **Video**: `fluent-ffmpeg` + `ffmpeg-static` + `ffprobe-static`.
- **Build**: Vite, TypeScript, Electron-Builder (con soporte ASAR Unpacked para binarios).

---

## 🏗️ Estado Actual y Deuda Técnica

1.  **Video**: Image Prep transcodifica el archivo completo. El recorte y el trimming visual aún no están disponibles; no se puede seleccionar un segmento de entrada.
2.  **Memoria**: Se ha mejorado la gestión de memoria por pestañas, pero lotes masivos de video 4K aún podrían requerir optimización de streams.

---

## 📦 Cómo Construir (Build)

```bash
# Instalar dependencias
npm install

# Modo Desarrollo
npm run dev

# Compilar para Producción (firma automática si hay certificado instalado)
npm run build

# Crear un instalador local de macOS sin certificado de firma
# No recomendado para distribuir a usuarios finales; macOS mostrará un aviso de seguridad.
npm run build:mac:unsigned
```

Los artefactos de producción se generarán en la carpeta `release/`. Para distribuir a usuarios de macOS sin avisos de seguridad, la app debe firmarse y notarizarse con una identidad válida de Apple Developer.

## Licencias y distribución

La intención del proyecto es publicarlo como software Open Source. Si mantenemos IMG.LY, la ruta recomendada es licenciar el proyecto bajo AGPL-3.0 y publicar el código fuente correspondiente; esa licencia permite que terceros también redistribuyan el programa comercialmente. **No publiques el DMG actual:** el FFmpeg que contiene se identifica como un build con componentes `nonfree` y declara que no es redistribuible, incluso si el proyecto no obtiene ingresos. También hay que cumplir los avisos y fuentes de los componentes GPL/LGPL.

- [Revisión de licencias](LICENSING_REVIEW.md): hallazgos, evidencia local y pasos necesarios antes de distribuir.
- [Avisos de terceros](THIRD_PARTY_NOTICES.md): versiones y licencias declaradas de las dependencias de producción principales.

La revisión cubre el artefacto macOS arm64 actual. Los paquetes de Windows y Linux requieren revisar por separado sus binarios y licencias antes de publicar esas builds.
