# Avisos de software de terceros

Este archivo resume las dependencias principales de producción registradas en `package-lock.json`. Cada dependencia conserva su propia licencia; la licencia `AGPL-3.0-only` declarada para el código propio de Aldha's Media Toolkit no las reemplaza. Deben acompañar a cualquier distribución los textos de licencia y avisos de copyright aplicables.

Aldha's Media Toolkit se prepara para publicarse como Open Source. Al mantener IMG.LY, AGPL-3.0 es la licencia recomendada para el proyecto; permite redistribución comercial por terceros, sujeta a las obligaciones de la licencia. Véanse la [revisión de licencias](LICENSING_REVIEW.md) y la [GNU GPL FAQ](https://www.gnu.org/licenses/gpl-faq.en.html).

## Dependencias directas de producción

| Paquete | Versión fijada | Licencia declarada / observación |
| --- | ---: | --- |
| `@imgly/background-removal-node` | 1.4.5 | AGPL-3.0 en `LICENSE.md`; el modelo ISNET se atribuye como MIT en `ThirdPartyLicenses.json`. |
| `archiver` | 7.0.1 | MIT |
| `clsx` | 2.1.1 | MIT |
| `fluent-ffmpeg` | 2.1.3 | MIT |
| `framer-motion` | 12.26.2 | MIT |
| `lucide-react` | 0.562.0 | ISC |
| `react` | 19.2.3 | MIT |
| `react-dom` | 19.2.3 | MIT |
| `sharp` | 0.35.5 | Apache-2.0; usa el paquete nativo libvips descrito abajo. |
| `sonner` | 2.0.7 | MIT |
| `tailwind-merge` | 3.4.0 | MIT |
| `unzipper` | 0.12.3 | MIT |
| `zustand` | 5.0.10 | MIT |

## Componentes nativos y transitivos relevantes

| Componente | Versión fijada | Licencia / nota |
| --- | ---: | --- |
| `onnxruntime-node` | 1.17.3 | MIT |
| `@img/sharp-libvips-darwin-arm64` | 1.3.4 | LGPL-3.0-or-later; incluye `libvips-cpp.8.18.7.dylib`. Véanse los [avisos de sharp-libvips](https://github.com/lovell/sharp-libvips/blob/main/THIRD-PARTY-NOTICES.md). |
| `async` (bajo `fluent-ffmpeg`) | 0.2.10 | MIT según el archivo `LICENSE` instalado; falta el campo SPDX en el lockfile. |
| `parse-cache-control` | 1.0.1 | BSD según el archivo `LICENSE` instalado; falta el campo SPDX en el lockfile. |

## Runtime FFmpeg distribuido

La build macOS arm64 generada por `build_release.sh` incluye FFmpeg y FFprobe 8.1.2 bajo GPL-3.0-or-later. La configuración habilita GPL y version 3, conserva H.264 (`libx264`), VP9 (`libvpx-vp9`), MP3, AAC y Vorbis, y **no** activa `--enable-nonfree`. El binario y sus 17 dylibs se colocan en `Contents/Resources/ffmpeg/darwin-arm64/`; sus textos de licencia se copian a `licenses/` dentro de esa carpeta.

El runtime lleva `BUILD-CONFIG.txt`, `SOURCE-CODE-AVAILABILITY.txt` y los archivos de receta exactos devueltos por Homebrew en `source-formulas/`. Esas recetas incluyen URL, revisión y checksum de las fuentes upstream; no contienen los archivos fuente completos. Antes de una publicación pública se debe conservar y ofrecer el código fuente correspondiente a esos binarios y bibliotecas junto con la distribución.

El paquete de IMG.LY incluye además `ThirdPartyLicenses.json`, que atribuye el modelo ISNET a su proyecto fuente bajo MIT y `onnxruntime-web` bajo MIT. La aplicación usa `onnxruntime-node`, cuya licencia declarada también es MIT.

## Fuentes de licencias

- [IMG.LY Node package — AGPL-3.0](https://github.com/imgly/background-removal-js/blob/main/packages/node/LICENSE.md)
- [IMG.LY Node package — README y configuración de recursos/modelos](https://github.com/imgly/background-removal-js/blob/main/packages/node/README.md)
- [FFmpeg — licencias y requisitos de distribución](https://ffmpeg.org/legal.html)
- [FFmpeg — bibliotecas de terceros y `--enable-nonfree`](https://ffmpeg.org/doxygen/4.3/md_LICENSE.html)
- [FFmpeg 8.1.2 — archivo de fuentes oficial](https://ffmpeg.org/releases/ffmpeg-8.1.2.tar.xz)
- [Homebrew — fórmula FFmpeg](https://github.com/Homebrew/homebrew-core/blob/HEAD/Formula/f/ffmpeg.rb)
- [Sharp — licencia Apache-2.0](https://github.com/lovell/sharp/blob/main/LICENSE)
- [Sharp/libvips — avisos de bibliotecas incluidas](https://github.com/lovell/sharp-libvips/blob/main/THIRD-PARTY-NOTICES.md)
- [ONNX Runtime Node — licencia MIT](https://github.com/microsoft/onnxruntime/blob/main/js/node/package.json)

Este resumen no reemplaza las licencias completas ni ofrece por sí solo los archivos fuente correspondientes. Para el estado del DMG macOS arm64 y las acciones pendientes, consulta [LICENSING_REVIEW.md](LICENSING_REVIEW.md).
