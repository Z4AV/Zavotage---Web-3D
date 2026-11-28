# ZAVOTAGE_UI_SPEC.md
# LA BIBLIA DE UI PARA ZAVOTAGE — Copilot debe seguir esto al pie de la letra
# Proyecto: zavotage-web | Stack: Vite + TypeScript + ThreeJS | Deploy: Vercel
# Fecha: 2026-11-27 | Autor: Aaron Victoria / ZAVOTAGE

> INSTRUCCIÓN PARA COPILOT (GitHub Copilot en VS Code):
> Eres el programador senior de Zavotage. Sigue este spec como contrato.
> NO inventes colores, NO inventes tipos, NO inventes nombres de archivos.
> Si algo no está en este spec, pregunta, no lo inventes.
> NO toques Engine.ts, NO toques el avatar, NO toques la cámara, NO toques el render loop.
> Solo trabaja en src/ui/, src/studio/ y src/ui/style.css

---

## 1. ARQUITECTURA — QUÉ VA DÓNDE (NO MEZCLAR)

| Capa | Archivo | Responsabilidad | NO HACE |
|---|---|---|---|
| 3D / Mundo | `src/core/Engine.ts` | Render, cámara, suelo, luces, loop | NO crea HTML, NO crea modales |
| UI DOM sobre canvas | `src/ui/ZavotageMenuUI.ts` | Botones, modales, tienda, Studio UI | NO toca ThreeJS, NO crea meshes |
| Lógica Studio | `src/studio/ZavotageStudioEngine.ts` | Publicar, serializar, inventario | NO renderiza HTML directo |
| Personaje | `src/systems/CharacterCustomization.ts` | Ropa, avatar | NO toca tienda |
| Datos | `src/data/StudioItem.ts` (CREAR) | Tipos + estado local | NO fetch a backend aún |
| Estilos | `src/ui/style.css` | Tokens + clases | NO lógica |

REGLA DE ORO:
- ThreeJS = mundo 3D abajo.
- DOM HTML/CSS = UI encima (position: fixed, z-index alto).
- La tienda NUNCA va dentro del canvas. Va como overlay DOM.

```text
<body>
  <canvas id="game-canvas">  <- Engine.ts, ThreeJS
  <div id="zavotage-ui-root"> <- ZavotageMenuUI.ts, DOM
    <button> ⚡ ZAVOTAGE STUDIO </button>
    <div> Modal Creator Engine </div>
    <div> Tienda / Carrito / Regalar </div>
  </div>
</body>
```

---

## 2. TOKENS ZAVOTAGE — ÚNICOS COLORES PERMITIDOS

Copilot: usa SOLO estas variables. Prohibido usar azul/rojo/verde de Google Maps.

```css
:root {
  --zav-bg: #0a0a0a;            /* fondo general */
  --zav-bg-card: #111111;       /* tarjeta */
  --zav-bg-card-2: #1a1a1a;     /* tarjeta hover */
  --zav-gold: #D4AF37;          /* dorado principal */
  --zav-gold-light: #F5D67A;    /* dorado claro / glow */
  --zav-gold-dark: #8C6A1A;     /* dorado oscuro */
  --zav-bone: #F5F0E6;          /* hueso / texto principal */
  --zav-bone-dim: #C9C2B4;      /* texto secundario */
  --zav-white: #FFFFFF;
  --zav-black: #000000;
  --zav-border: 1px solid #D4AF37;
  --zav-border-soft: 1px solid rgba(212, 175, 55, 0.35);
  --zav-radius: 14px;
  --zav-radius-sm: 8px;
  --zav-shadow: 0 10px 40px rgba(0,0,0,0.7);
  --zav-glow: 0 0 24px rgba(212,175,55,0.45);
  --zav-font: 'Inter', 'Segoe UI', system-ui, sans-serif;
  --zav-font-display: 'Playfair Display', 'Georgia', serif; /* títulos Old Money */
}
```

- Fondo: negro #0a0a0a
- Tarjetas: negro #111, borde dorado 1px
- Botón primario: `linear-gradient(135deg, #000 0%, #D4AF37 100%)`, texto dorado / hueso, borde dorado
- Botón secundario: fondo transparente, borde dorado, texto dorado
- Badge LIMITED: fondo dorado, texto negro, uppercase, letter-spacing 1px
- Badge NUEVO / HOT / -30%: fondo negro, borde dorado, texto dorado
- Iconos: círculo negro sólido + pictograma dorado (NUNCA pin rojo/azul/verde)

---

## 3. CONTRATO DE DATOS — NO INVENTAR OTRO

Crear archivo `src/data/StudioItem.ts`:

```ts
export type ItemType = 'SALA' | 'PRENDA' | 'MUEBLE' | 'AVATAR' | 'ACCESORIO' | 'EFECTO LED';
export type Gender = 'HOMBRE' | 'MUJER' | 'UNISEX';
export type Category =
  | 'Ropa' | 'Camisas' | 'Pantalones' | 'Vestidos' | 'Faldas'
  | 'Swimwear' | 'Zapatos' | 'Bolsos' | 'Accesorios'
  | 'Sombreros' | 'Gafas' | 'Joyas' | 'Peinados'
  | 'Skins' | 'Muebles' | 'Decoración' | 'Efectos LED' | 'Salas';

export interface StudioItem {
  id: string;                 // ej: 'studio-001'
  name: string;               // ej: 'Hotel Costa'
  type: ItemType;
  category: Category;
  gender: Gender;
  glbUrl: string;             // ej: '/models/mapa_01.glb'
  supply: number;             // 3 - 1000, VALIDAR
  serial: number;             // ej: 1 => se muestra #001/025
  priceZAVE: number;          // ej: 250
  priceCash: number;          // ej: 49
  isFavorite: boolean;
  isPublished: boolean;
  isLimited: boolean;         // true si viene de Studio
  server: ServerId;           // servidor donde vive
  ownerUserId: string;        // ej: 'zav.neo'
  imageLabel: string;         // emoji / inicial para tarjeta si no hay thumb
}

export type ServerId = 'ZAVOTAGE_LOBBY_CENTRAL' | 'ISLA_IXTAPA' | 'HOTEL_COSTA' | 'SALA_NAHUAN';

export interface GiftPayload {
  itemId: string;
  toUserId: string;           // ej: 'zav.neo' o '123456'
  message: string;            // max 120 chars
  fromUserId: string;
}

export interface CartItem {
  itemId: string;
  qty: number;
}
```

VALIDACIONES OBLIGATORIAS:
- `supply` debe ser >= 3 y <= 1000. Si no, mostrar error y NO publicar.
- `glbUrl` debe terminar en `.glb`. Si no, error.
- `name` no puede estar vacío.
- `serial` siempre empieza en 1 y se formatea a 3 dígitos: `#001/025`.

---

## 4. COMPONENTES UI — QUÉ DEBE EXISTIR (CHECKLIST)

### 4.1 Botón Flotante Studio (ya existe, NO recrear, solo estilizar)
- Archivo: `src/ui/ZavotageMenuUI.ts`
- Posición: `position: fixed; right: 16px; bottom: 16px; z-index: 100;`
- Texto: `⚡ ZAVOTAGE STUDIO`
- Estilo: degradado negro a dorado, borde dorado, glow dorado
- Click: toggle `isStudioOpen` (variable que YA existe). NO crear otra variable.
- `activeTab` inicial debe seguir siendo `'SERVIDORES'` como ya está.

### 4.2 Modal Creator Engine
- Id: `#zavotage-studio-modal`
- Fondo: `rgba(0,0,0,0.75)` + panel central `#0a0a0a`, borde dorado, radius 14px
- Header: `⚡ ZAVOTAGE STUDIO · CREATOR ENGINE` + subtítulo `PUBLICA MODELOS .GLB COMO LIMITED EDITION (3 A 1000 UNIDADES) Y CONSTRUYE TU SERVIDOR` + botón `X CERRAR`
- 4 secciones en orden EXACTO:

**Sección 1 — Publicar Nuevo .GLB**
- Inputs: Nombre (text), Tipo (select ItemType), Ruta .GLB (text, placeholder `/models/mapa_01.glb`), Supply (number, min 3 max 1000, default 25), Precio ZAVE (number), Género (select), Categoría (select)
- Botón: `PUBLICAR`
- Flujo: click -> validar -> estado `Procesando...` 800ms -> llamar `ZavotageStudioEngine.publish()` -> crear StudioItem con serial=1, isPublished=true, isLimited=true -> agregar a Inventario Y a Tienda -> mostrar toast `Publicado #001/025 en ZAVOTAGE LOBBY CENTRAL`
- Si error de validación: mostrar error dorado/rojo suave, NO publicar.

**Sección 2 — Inventario**
- Título: `TUS PIEZAS LIMITED EDITION EN INVENTARIO (N) · SERVIDOR ACTUAL: ZAVOTAGE LOBBY CENTRAL`
- Si vacío: `Aún no tienes copias serializadas. Publica un .GLB arriba para obtener la serie #1.`
- Si hay piezas: grid de tarjetas. Cada tarjeta: nombre, tipo, serie `#001/025`, precio ZAVE, badge `PUBLICADO` + `LIMITED EDITION`, botones: `Ver en Tienda` / `Equipar` / `Regalar` / `Eliminar`
- `Equipar` = llama a CharacterCustomization si es PRENDA/AVATAR, si es SALA/MUEBLE cambia servidor.

**Sección 3 — Construye tu Servidor**
- Select servidor: ZAVOTAGE LOBBY CENTRAL / ISLA IXTAPA / HOTEL COSTA / SALA NAHUAN
- Toggle: Mundo Público / Privado
- Botón: `Publicar Servidor` -> toast confirmación

**Sección 4 — Ventas y Regalos**
- Stats: Piezas publicadas, Vendidas, Regaladas, ZAVE ganado
- Barras doradas de progreso, NO barras de colores.

### 4.3 Tienda (overlay, NO dentro del canvas)
- Header tienda: Logo ZAVOTAGE STUDIO + Buscador catálogo completo + Favoritos (corazón + contador) + Carrito (contador + total) + Saldo ZAVE/Cash/Gold
- Tabs: INICIO / TIENDA / NUEVO / DESTACADOS / OFERTAS / MIS FAVORITOS / MIS COMPRAS
- Filtros izquierda: Categorías (checkbox + conteo), Género HOMBRE/MUJER/UNISEX, Precio rango, Talla, Color, Ordenar (Más vendidos, Nuevos, Precio menor-mayor, mayor-menor), Botón Limpiar filtros
- Grid productos: tarjeta con imagen/emoji, badge, corazón favorito (se llena dorado), nombre, categoría, precio ZAVE + Cash, rating, botones `AGREGAR A CARRITO` / `COMPRAR AHORA` / `REGALAR`
- Click tarjeta: modal detalle con talla, color, cantidad, favoritos, agregar, comprar, regalar.

### 4.4 Carrito (drawer derecha)
- Lista, qty +/- , eliminar, subtotal, envío, total
- Botón `Pagar con ZAVE`, botón `Vaciar`
- Al pagar: modal éxito, vacía carrito, suma a Ventas.

### 4.5 Regalar (modal)
- Input: Buscar por User / ID (ej: `zav.neo`)
- Input: Mensaje (max 120)
- Preview del regalo
- Botón `Confirmar Regalo` -> toast `Regalo enviado a @zav.neo`
- Suma a contador Regaladas.

### 4.6 Lobby Simulado (solo para preview en la demo HTML, NO en juego real)
- En el juego real NO crear lobby 3D nuevo. El lobby ya existe en Engine.ts.
- Solo en la demo HTML se simula con CSS.

---

## 5. FUNCIONES QUE DEBEN EXISTIR (NOMBRES EXACTOS)

En `src/studio/ZavotageStudioEngine.ts`:

```ts
publish(input: PublishInput): StudioItem
getInventory(): StudioItem[]
getStoreItems(): StudioItem[]
toggleFavorite(itemId: string): void
addToCart(itemId: string, qty?: number): void
buyNow(itemId: string): void
sendGift(payload: GiftPayload): void
removeItem(itemId: string): void
```

En `src/ui/ZavotageMenuUI.ts`:

```ts
openStudio(): void
closeStudio(): void
renderStudioModal(): void
renderStore(): void
renderCart(): void
openGiftModal(itemId: string): void
```

NO crear funciones con nombres distintos. Si ya existe `isStudioOpen`, usarla.

---

## 6. QUÉ NO TOCAR — LISTA DE PROHIBIDO

- ❌ NO tocar `Engine.ts`, cámara, luces, `PlayerHudStats`
- ❌ NO borrar líneas que no te pidieron (fricción pasada: se rompió garment preview y price at 10 studs)
- ❌ NO cambiar `1 LED panel = 1 garment = 1 button` en Base stand, garment preview, price at 10 studs
- ❌ NO usar colores de Google Maps
- ❌ NO usar imágenes externas por link (el frame las bloquea)
- ❌ NO crear backend aún. Estado local primero.
- ❌ NO cambiar `activeTab = 'SERVIDORES'` por defecto

---

## 7. PRUEBA DE ACEPTACIÓN — COPILOT DEBE VERIFICAR ANTES DE ENTREGAR

1. `npm run dev` corre sin errores, abre `localhost:5173`
2. Botón dorado abajo a la derecha abre/cierra Studio
3. Publicar `Hotel Costa`, Supply 25, .GLB válido -> aparece `#001/025` en Inventario Y en Tienda
4. Publicar con Supply 2 -> muestra error, NO publica
5. Favorito corazón -> contador sube, aparece en Mis Favoritos
6. Agregar a carrito -> total se actualiza, qty +/- funciona
7. Regalar con User `zav.neo` -> toast confirmación, contador Regaladas +1
8. Comprar -> modal éxito, carrito se vacía
9. Filtro Mujer + búsqueda `bikini` -> solo muestra bikini mujer
10. Cerrar modal con X -> vuelve al juego 3D, avatar sigue en T-Pose

---

## 8. CÓMO PEGAR ESTE SPEC EN TU PROYECTO

```bash
# En tu carpeta zavotage-web:
cp ~/Downloads/ZAVOTAGE_UI_SPEC.md ./ZAVOTAGE_UI_SPEC.md
# En VS Code, abre Copilot Chat y escribe:
# "Sigue ZAVOTAGE_UI_SPEC.md al pie de la letra. Empieza por 4.1 y 4.2, no toques Engine.ts"
```

Después, cuando funcione en local:
- `git add . && git commit -m "feat: Zavotage Studio UI segun spec" && git push`
- Vercel despliega solo.

---

## 9. DATOS SEMILLA (para que la tienda no salga vacía)

18 productos iniciales (los que ya están en la demo HTML):
Camisa Lino Hueso Hombre, Short Swim Verde Bosque, Bikini Verde + Dorado Mujer,
Vestido Noche Negro Dorado, Pantalón Old Money, Sombrero, Gafas Doradas, Bolso,
Tenis, Botas, Collar Sol Azteca, Gorra, Hotel Costa Sala, Mapa Isla Ixtapa, Efecto LED Dorado,
Palmera Lobby, Silla Costa, Mesa Hueso.

Cada uno con category, gender, priceZAVE, rating. NO inventar otros nombres.

---

FIN DEL SPEC — Si Copilot duda, que pregunte. Mejor preguntar que romper el juego.
