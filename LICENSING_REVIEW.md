# Revisión de licencias

**Fecha:** 2026-10-27  
**Alcance:** dependencias de producción de `package-lock.json` y el `.app` macOS arm64 generado en esta revisión.  
**Estado:** el DMG actual no es redistribuible por el build de FFmpeg incluido. El objetivo declarado es Open Source; si se conserva IMG.LY, la ruta recomendada es publicar el proyecto y su fuente correspondiente bajo AGPL-3.0, con aviso legal y titular correctamente identificados.

Este es un inventario técnico, no una opinión legal. La clasificación de una obra combinada, las condiciones de distribución y las patentes de códecs requieren revisión legal para el uso y los territorios previstos.

## Hallazgos que bloquean la distribución

### 1. El FFmpeg incluido no es redistribuible

El paquete `ffmpeg-static@5.3.0` declara `GPL-3.0-or-later`. El binario que quedó en el artefacto macOS arm64 es FFmpeg 6.0; `-buildconf` muestra `--enable-gpl` y `--enable-nonfree`, y `-L` informa que este build no es legalmente redistribuible. FFmpeg documenta que `--enable-nonfree` produce binarios no redistribuibles ([FFmpeg: License and Legal Considerations](https://ffmpeg.org/legal.html), [documentación de `--enable-nonfree`](https://ffmpeg.org/doxygen/4.3/md_LICENSE.html)).

Hay además una discrepancia que hace falta corregir para tener builds reproducibles: el `package.json` instalado para `ffmpeg-static@5.3.0` especifica el release tag `b6.1.1`, mientras que el binario local y el incluido en el `.app` responden `ffmpeg version 6.0`. No se debe asumir que el binario del paquete corresponde a lo que su metadata declara.

**Acciones:** sustituir este binario por uno cuya procedencia, configuración y licencia permitan la distribución prevista; volver a generarlo desde una fuente fijada y conservar el código fuente, la configuración de compilación, el checksum y los avisos de esa misma versión. Verificar `-version`, `-buildconf` y `-L` en el artefacto final de cada plataforma.

### 2. IMG.LY está bajo AGPL-3.0

La metadata npm de `@imgly/background-removal-node@1.4.5` dice `SEE LICENSE IN LICENSE.md`; el `LICENSE.md` incluido es AGPL-3.0. El repositorio del proveedor publica esa licencia y remite a IMG.LY para otras opciones ([licencia del paquete](https://github.com/imgly/background-removal-js/blob/main/packages/node/LICENSE.md)). El modelo ISNET se atribuye como MIT en el `ThirdPartyLicenses.json` incluido; eso no cambia la licencia del código de la biblioteca.

La aplicación importa esta biblioteca dentro de su proceso. Antes de distribuirla hay que decidir si se cumplirán las condiciones AGPL aplicables a la obra combinada y se entregará el código fuente correspondiente, si se obtiene una licencia alternativa de IMG.LY, o si se reemplaza la dependencia. No asumir que una licencia permisiva del modelo cubre la biblioteca.

### Dirección según el objetivo Open Source

El propietario indicó que Image Prep no busca lucro y quiere publicarlo como Open Source. Mantener IMG.LY es compatible con ese objetivo si se distribuye el programa con los términos AGPL-3.0 aplicables y se ofrece el código fuente correspondiente. AGPL no restringe que otras personas cobren por copias o por servicios; esa libertad forma parte de las licencias Open Source ([GNU GPL FAQ](https://www.gnu.org/licenses/gpl-faq.en.html)).

Por tanto, la recomendación técnica es mantener IMG.LY y publicar el código bajo AGPL-3.0, después de identificar el titular de copyright y completar los avisos. Si “sin lucro” significara prohibir que terceros lo vendan o utilicen comercialmente, esa restricción sería incompatible con la definición habitual de Open Source y requeriría revisar una estrategia de licencia distinta.

Esta decisión no autoriza a incluir el binario FFmpeg actual: `--enable-nonfree` deja ese ejecutable no redistribuible. Los componentes GPL y LGPL sí pueden acompañar una distribución Open Source cuando se respetan sus términos, se incluyen las fuentes/configuraciones que correspondan y se publican los avisos correctos.

### 3. El wrapper de ffprobe dice MIT, pero el binario es GPL

`ffprobe-static@3.1.0` declara MIT para el paquete npm. El binario macOS arm64 dentro del `.app` responde `ffprobe version 4.4-tessus`; su configuración contiene `--enable-gpl` y `--enable-version3`, y `-L` muestra la GNU GPL. La licencia MIT del wrapper no sustituye la licencia del ejecutable que distribuye.

**Acciones:** identificar y fijar el proveedor y la versión exacta del binario, conservar su fuente/configuración y licencia, y resolver si se distribuirá bajo GPL o se reemplazará por un build compatible con el modelo de distribución de Image Prep.

### 4. Sharp incluye libvips bajo LGPL

`sharp@0.35.5` declara Apache-2.0. El paquete nativo para esta build, `@img/sharp-libvips-darwin-arm64@1.3.4`, declara LGPL-3.0-or-later y aporta `libvips-cpp.8.18.7.dylib`, que está en `app.asar.unpacked`. El proyecto de sharp mantiene un aviso con las licencias de las bibliotecas que incluye libvips ([sharp-libvips third-party notices](https://github.com/lovell/sharp-libvips/blob/main/THIRD-PARTY-NOTICES.md)).

**Acciones:** conservar y entregar los textos de licencia y avisos correspondientes a la versión incluida; revisar las obligaciones de fuente y de permitir reemplazar/modificar la biblioteca para la forma concreta de distribución; generar los avisos desde los paquetes y binarios exactos de cada plataforma.

## Licencia propia y otros avisos

- `package.json` declara `ISC`, pero el repositorio no tiene un `LICENSE` en la raíz y el campo `author` está vacío. Confirmar titular y licencia intencionada; añadir el texto completo y el aviso de copyright antes de publicar el código.
- Revisar los derechos/procedencia de `build/icon.png` y `src/renderer/public/favicon.svg`; esta inspección no encontró créditos ni una nota de origen.
- Los códecs tienen una revisión de patentes independiente del copyright. FFmpeg señala riesgos potenciales de patentes para algunos formatos y territorios en su [documentación legal](https://ffmpeg.org/legal.html). Revisar especialmente los códecs que se habiliten y el modelo de distribución/comercialización.
- El inventario de lockfile contiene 175 entradas de producción contando paquetes opcionales para otras plataformas; no significa que cada build incluya los 175 paquetes. El desglose de metadata declarada es: MIT 110, Apache-2.0 21, ISC 17, BlueOak-1.0.0 6, BSD-3-Clause 2, 0BSD 1, LGPL-3.0-or-later 10, combinaciones con LGPL 4, GPL-3.0-or-later 1, `SEE LICENSE IN LICENSE.md` 1 (resuelto a AGPL-3.0 en el archivo instalado) y dos entradas sin campo `license`. Los archivos instalados indican MIT para `async@0.2.10` y BSD para `parse-cache-control@1.0.1`.
- El artefacto actual no incluye un documento agregado de avisos en un lugar visible de la app ni una entrada “Open Source Licenses” en la interfaz. Para distribuir, preparar los avisos y textos de licencia accesibles desde el instalador y desde una pantalla/menú de licencias.

## Lista de trabajo antes de publicar

1. Identificar el titular de copyright, cambiar la metadata ISC sin archivo de licencia por una licencia AGPL-3.0 explícita y añadir el `LICENSE` completo.
2. Retirar el binario FFmpeg que activa `--enable-nonfree`; seleccionar/compilar un build redistribuible compatible con el plan Open Source y verificar su fuente, configuración y avisos.
3. Fijar el binario GPL de ffprobe y hacer disponible la fuente/configuración exactas de la versión que distribuya una instalación limpia.
4. Preparar los textos de licencia, código fuente y avisos de FFmpeg/libvips y demás componentes; añadirlos al instalador y a una sección de licencias en la interfaz.
5. Confirmar el origen de los iconos y documentar sus atribuciones.
6. Repetir la auditoría para cada artefacto final de macOS Intel, Windows y Linux; las licencias de los binarios cambian según el proveedor/plataforma.
7. Revisar patentes de códecs según territorios y uso comercial previsto.

## Evidencia local usada

En el `.app` macOS arm64 se ejecutaron `ffmpeg -version`, `ffmpeg -buildconf`, `ffmpeg -L`, y sus equivalentes para `ffprobe`. El resultado confirmó las versiones y flags citados. También se revisaron `package.json`, `package-lock.json`, los archivos `LICENSE.md`/`ThirdPartyLicenses.json` de IMG.LY, y el paquete nativo de libvips.
