# Entrelíneas

Lector web que traduce libros EPUB mientras los lees, sin perder su formato, y permite descargar la traducción
como un libro nuevo. El original nunca se modifica y los libros no salen del dispositivo.

## Qué hace

- Traduce primero lo que está en pantalla y después el resto del libro.
- Conserva estilos, imágenes, enlaces, notas e índice.
- Guarda cada párrafo traducido: se puede pausar y continuar otro día.
- Modos claro, oscuro y lectura, con protección ocular, brillo y tamaño de texto ajustables.
- Recuerda el párrafo donde dejaste cada libro.

## Cómo ejecutarlo

Necesitas Node.js 22 o posterior y pnpm (`npm install -g pnpm`).

```sh
pnpm install
pnpm dev        # http://localhost:3000
```

Para traducir hace falta **Chrome en una computadora**, porque se usa su traductor integrado
([Translator API](https://developer.chrome.com/docs/ai/translator-api)). El resto funciona en cualquier navegador moderno.

| Comando | Qué comprueba |
|---|---|
| `pnpm test` | Lógica de los EPUB y de la traducción |
| `pnpm build` y luego `pnpm test:e2e` | Uso real en Chrome, con un traductor simulado |
| `pnpm typecheck` | Tipos |

## Cómo está organizado

| Carpeta | Contenido |
|---|---|
| `packages/epub-core` | Abrir, dividir en párrafos y reconstruir libros |
| `packages/translation` | Motores intercambiables y orden de traducción |
| `apps/web` | Biblioteca y lector (Next.js) |

### Cómo se conserva el formato

Cada párrafo se envía al traductor con marcas en lugar de etiquetas: `It was <x1>very</x1> late`. Al volver se comprueba
que estén todas y bien anidadas, y se recolocan los elementos originales. Si falta alguna, se reintenta con corchetes y,
como último recurso, se traduce cada fragmento por separado.

### Seguridad

Un EPUB es contenido ajeno. Se muestra en un iframe aislado, sin scripts y sin acceso a internet.

## Publicar en Vercel

1. Sube el repositorio a GitHub e impórtalo en Vercel.
2. En **Root Directory**, elige `apps/web`.
3. Despliega. Esta etapa no necesita variables de entorno.

## Límites actuales

- Solo EPUB sin DRM. No admite PDF.
- La traducción es automática: entendible, pero sin calidad literaria.
- No se traduce el texto que está dentro de imágenes.
- La biblioteca vive en el navegador: borrar sus datos la elimina.

## Próximas etapas

1. Cuentas y biblioteca sincronizada con Supabase, resúmenes para retomar la lectura y diccionario.
2. Búsqueda dentro del libro y contexto histórico.
3. App móvil con Expo.

El libro de ejemplo contiene fragmentos de *Alice's Adventures in Wonderland* (1865), de dominio público.
