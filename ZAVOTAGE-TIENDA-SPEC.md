# ZAVOTAGE_TIENDA_SPEC.md — SOLO LA TIENDA, DENTRO DEL JUEGO
# NO es un sitio web aparte. Es una pestaña del menú del juego.
# Copilot: lee esto y NO hagas otra cosa hasta terminar la TIENDA.

## POR QUÉ COPILOT SE SALTÓ LA TIENDA ANTES
1. El spec anterior pedía TODO a la vez: Studio + Tienda + Servidor + Ventas.
   Copilot eligió lo más fácil: el botón + modal de Studio, y se saltó la tienda.
2. Nunca le dijimos DÓNDE vive la tienda en el juego que YA existe.
   En tu juego la tienda NO es una página nueva. Es `activeTab = 'TIENDA'`
   dentro de `ZavotageMenuUI.ts`, con el layout que YA tienes en la captura.
3. No le dimos el layout exacto con coordenadas. Por eso hizo un sitio web genérico.

## REGLA #1 — DÓNDE VIVE LA TIENDA (NO CREAR NADA NUEVO)
- Archivo ÚNICO a tocar para la UI de tienda: `src/ui/ZavotageMenuUI.ts`
- Estilos: `src/ui/style.css`
- Lógica: `src/studio/ZavotageStudioEngine.ts` (solo agregar funciones, no reescribir)
- PROHIBIDO crear: `StorePage.tsx`, `Shop.html`, `TiendaPage.ts`, una ruta `/tienda`,
  o una página separada. Si creas eso, estás haciendo un sitio web, no un juego.
- La tienda se muestra cuando `activeTab === 'TIENDA'`.
  Ya existe en tu menú: SERVIDORES / MI PERFIL / TIENDA / CREWS / RECOMPENSAS / PASES.
  NO recrear el menú. Solo llenar el contenido del centro cuando TIENDA está activo.

## REGLA #2 — LAYOUT EXACTO QUE YA TIENE TU JUEGO (COPIAR ESTE ESQUELETO)
Mira la segunda captura que te dio el usuario. Ese es el layout real. NO cambiarlo.

```
+--------------------------------------------------------------------------------+
| ZAVOTAGE  LOBBY PRINCIPAL · MULTIVERSO DE SALAS 3D     $ZAVE 9.793.325 | CASH | ORO | AV @AV NIVEL 14 |
+----------------------+-------------------------------------------------+---------------+
| MENÚ PRINCIPAL       | TIENDA LIMITED EDITION                            | ESTADO DE     |
| [SERVIDORES]         | ESPACIOS, CASAS, HOTELES Y MUEBLES ÚNICOS...        | CONEXIÓN      |
| [MI PERFIL]          |                                                 | ● LOBBY ESTABLE |
| [TIENDA] <- activo   | [BUSCADOR CATÁLOGO COMPLETO ...........] [🔍]    |               |
| [CREWS]              | [Todos] [Ropa] [Swimwear] [Zapatos] [Bolsos]...   |               |
| [RECOMPENSAS]        | [♀ Mujer] [♂ Hombre] [Unisex]  [Ordenar ▾]        |               |
| [PASES]              |                                                 |               |
|                      | GRID DE PRODUCTOS (2 columnas en escritorio):    | CONTROLES     |
|                      | ┌──────────────┐ ┌──────────────┐             | · Arrastra... |
|                      | | [IMG]  ♡      | | [IMG]  ♡      |             | · WASD... |
|                      | | Nombre       | | Nombre       |             | · [ESC/TAB] |
|                      | | MONTAÑA      | | SALA         |             +---------------+
|                      | | SERIE 20/100 | | SERIE 5/100  |
|                      | | $ZAVE 250    | | $ZAVE 500   |
|                      | | [AGREGAR] [♡] | | [AGREGAR] [♡] |
|                      | | [COMPRAR] [REGALAR] |                     |
|                      | └──────────────┘ └──────────────┘             |
|                      |                                                 |
| [▶ ENTRAR AL MUNDO]  |                                                 | [⚡ ZAVOTAGE STUDIO] |
+--------------------------------------------------------------------------------+
| v0.2.0 · ZAVOTAGE · LOBBY & SERVER ENGINE              LIMITED EDITION        |
+--------------------------------------------------------------------------------+
```

- Izquierda: MENÚ PRINCIPAL YA EXISTE, no tocar. Solo asegurar que al hacer clic en TIENDA, `activeTab='TIENDA'`.
- Centro: SOLO aquí va la tienda. Fondo negro #0a0a0a, borde dorado fino, sin fondo blanco.
- Derecha: ESTADO DE CONEXIÓN + CONTROLES YA EXISTEN, no tocar.
- Abajo izquierda: botón rojo ENTRAR AL MUNDO YA EXISTE, no tocar.
- Abajo derecha: botón dorado ZAVOTAGE STUDIO YA EXISTE, no tocar.
- Arriba derecha: balances $ZAVE / CASH / ORO / AV NIVEL 14 YA EXISTEN, no tocar. La tienda debe LEER esos saldos, no crear otros.

## REGLA #3 — LA TIENDA ES EL JUEGO, NO UN SITIO WEB (IMPACTO VISUAL)
Esto es lo que pedía el usuario: que se sienta JUEGO, no web.
- Fondo del centro: negro con textura sutil / gradiente radial dorado muy tenue, NO blanco, NO cards de e-commerce blanco.
- Cada producto es una CARTA DE JUEGO, no una ficha de Shopify:
  - Borde dorado 1px, esquina 14px, glow dorado al hover
  - Arriba: imagen / emoji grande del item + botón corazón ♡ en esquina (dorado cuando es favorito)
  - Badge SERIE: `SERIE 20/100` en dorado, y badge tipo: `MONTAÑA` / `SALA` / `PRENDA` en hueso
  - Nombre en mayúsculas, creador: `Creador: AV · Archivo: /models/mapa_01.glb`
  - Precio: `$ZAVE 250` en dorado grande, NO solo $.
  - Botones en orden: `[AGREGAR A CARRITO]` `[COMPRAR AHORA]` `[REGALAR 🎁]` — los 3 siempre visibles, no en menú escondido.
- Al pasar el mouse: la carta sube 4px, borde brilla, aparece botón `EQUIPAR / VER EN 3D`.
- Al hacer clic en una carta: abre MODAL DETALLE sobre el juego (no cambia de página):
  vista grande, selector Talla / Color / Cantidad, botones Favorito / Agregar / Comprar / Regalar.
- Sonido / feedback: al agregar, toast dorado `+1 al carrito` + contador del carrito sube. Sin toast, el jugador no siente que es juego.

## REGLA #4 — QUÉ DEBE HACER LA TIENDA (FUNCIONES, NOMBRES EXACTOS)
En `ZavotageStudioEngine.ts` — AGREGAR, no reescribir:

```ts
// Ya deben existir o crearlas con ESTOS nombres:
getStoreItems(): StudioItem[]
toggleFavorite(itemId: string): void
addToCart(itemId: string, qty?: number): void
buyNow(itemId: string): void
sendGift(payload: { itemId: string, toUserId: string, message: string }): void
searchStore(query: string): StudioItem[]
filterStore(filters: { category?: string, gender?: 'HOMBRE'|'MUJER'|'UNISEX', maxPrice?: number }): StudioItem[]
```

En `ZavotageMenuUI.ts` — AGREGAR:

```ts
renderTiendaTab(): void        // dibuja SOLO el centro cuando activeTab==='TIENDA'
renderProductCard(item: StudioItem): string
openProductDetail(itemId: string): void
openGiftModal(itemId: string): void
renderCartDrawer(): void
```

## REGLA #5 — FILTROS Y BUSCADOR (LO QUE COPILOT SE SALTÓ)
Dentro del centro, ENCIMA del grid, en este orden:
1. Buscador catálogo completo: input `Buscar en catálogo completo...` + botón 🔍. Filtra en vivo por nombre, categoría y tipo. NO es decorativo.
2. Chips de categoría: `[Todos] [Ropa] [Swimwear] [Zapatos] [Bolsos] [Accesorios] [Joyas] [Muebles] [Salas] [Efectos LED]`
3. Género: `[♀ Mujer] [♂ Hombre] [Unisex]` — toggle, solo uno activo a la vez + Todos.
4. Ordenar: select `Más vendidos | Nuevos | Precio menor-mayor | Precio mayor-menor | Serie más escasa`
5. Contador: `Mostrando X de Y piezas` — si es 0, mostrar `Sin resultados para "bikini" en Mujer. Limpia filtros.`

## REGLA #6 — CARRITO + COMPRAR + REGALAR (FLUJO DE JUEGO)
- Carrito: drawer lateral derecho que se abre SIN salir de TIENDA. Lista, qty +/-, eliminar, subtotal, total en $ZAVE. Botón `Pagar con $ZAVE` -> descuenta del saldo de arriba -> modal `¡COMPRA EXITOSA!` -> vacía carrito -> suma a Ventas.
- Comprar Ahora: compra directa 1 item, mismo modal de éxito.
- Regalar: modal con `Para: User / ID (ej: zav.neo)` + `Mensaje (max 120)` + preview. Botón `Confirmar Regalo` -> toast `Regalo enviado a @zav.neo` -> suma a Regaladas. NO pedir email, NO pedir dirección. Es juego.
- Favorito: corazón ♡ -> se llena dorado, contador de Favoritos sube, aparece en pestaña MIS FAVORITOS (dentro de TIENDA, no página nueva).

## REGLA #7 — CONEXIÓN CON STUDIO (LO QUE YA FUNCIONA, NO ROMPER)
- Cuando en Studio se publica `Isla Ixtapa Base` con Supply 100, debe aparecer AUTOMÁTICAMENTE en Tienda como `SERIE 20/100` (o la serie que toque), con botón `OBTENER #21`.
- `OBTENER #21` = `buyNow()` + asigna serial = siguiente número. NO es un botón decorativo.
- Si Studio publica y Tienda no se actualiza, está MAL. Debe llamar a `renderTiendaTab()` después de `publish()`.

## REGLA #8 — QUÉ NO TOCAR (YA TE PASÓ ANTES)
- NO tocar Engine.ts, cámara, avatar, luces, PlayerHudStats
- NO tocar MENÚ PRINCIPAL, ESTADO DE CONEXIÓN, CONTROLES, ENTRAR AL MUNDO, balances de arriba
- NO borrar líneas que no te pidieron
- NO cambiar `1 LED panel = 1 garment = 1 button`, garment preview, price at 10 studs
- NO usar colores de Google Maps, NO usar fondo blanco, NO usar cards blancas de tienda web
- NO crear página web separada

## PRUEBA DE ACEPTACIÓN — SOLO TIENDA (COPILOT DEBE PASAR LAS 10)
1. `npm run dev` -> `localhost:5173` sin errores
2. Clic en TIENDA en Menú Principal -> centro cambia a TIENDA LIMITED EDITION, menú y resto quedan igual
3. Buscador `bikini` -> solo bikini. Buscador `isla` -> solo Isla Ixtapa Base
4. Filtro Mujer + categoría Swimwear -> solo muestra eso, contador dice `Mostrando X de Y`
5. Corazón en una carta -> se llena dorado, aparece en Mis Favoritos
6. Agregar a carrito -> drawer abre, total $ZAVE se actualiza, qty +/- funciona
7. Comprar Ahora -> modal éxito, saldo $ZAVE baja, carrito se vacía
8. Regalar con `zav.neo` -> toast `Regalo enviado a @zav.neo`, contador Regaladas +1
9. En Studio publicar `Hotel Costa` Supply 25 -> aparece en Tienda con `SERIE 1/25` y botón `OBTENER #2`
10. Cerrar tienda / cambiar a SERVIDORES -> vuelve al lobby 3D, avatar sigue en T-Pose, nada roto

## PROMPT EXACTO PARA PEGAR EN COPILOT (COPIA ESTO TAL CUAL)

```
Lee ZAVOTAGE_TIENDA_SPEC.md y haz SOLO la tienda. Nada más.

Contexto real: ya existe el juego en zavotage-web, Vite + TS + ThreeJS.
Ya existe el layout: Menú Principal a la izquierda, centro, Estado de Conexión a la derecha,
balances $ZAVE/CASH/ORO arriba, botón ENTRAR AL MUNDO abajo izquierda, botón ZAVOTAGE STUDIO abajo derecha.
NO recrees ese layout. NO crees una página web nueva.

Tarea única: en src/ui/ZavotageMenuUI.ts, cuando activeTab === 'TIENDA',
renderiza en el centro la TIENDA LIMITED EDITION según el spec:
buscador, chips de categoría, filtro Hombre/Mujer/Unisex, ordenar,
grid de cartas de juego con corazón, AGREGAR / COMPRAR / REGALAR,
modal detalle, drawer carrito, modal regalar por User/ID.

Usa los tipos de src/data/StudioItem.ts y las funciones de ZavotageStudioEngine.ts.
Si una función no existe, créala con el nombre exacto del spec, no con otro nombre.

NO toques Engine.ts, NO toques el menú, NO toques los balances, NO toques ENTRAR AL MUNDO,
NO toques ZAVOTAGE STUDIO, NO toques PlayerHudStats.

Al terminar, dime qué archivos tocaste y pasa la Prueba de Aceptación del spec, punto por punto.
Si no pasas un punto, dime cuál y arréglalo, no lo omitas.
```

## CÓMO PEGARLO
```bash
cp ~/Downloads/ZAVOTAGE_TIENDA_SPEC.md ./ZAVOTAGE_TIENDA_SPEC.md
# En VS Code: abre Copilot Chat, pega el prompt de arriba, adjunta este archivo
# Trabaja en UNA sola tarea: SOLO TIENDA. Cuando termine, recién pide STUDIO o SERVIDORES.
```
