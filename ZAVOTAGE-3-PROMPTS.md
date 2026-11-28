# ZAVOTAGE — 3 PROMPTS DIVIDIDOS PARA COPILOT
# REGLA DE ORO: 1 prompt = 1 tarea. NO pegues los 3 juntos.
# Cuando termine el 1, verifica, haz commit, y recién pega el 2.
# Cada prompt está diseñado para responder en MÁX 5 MINUTOS. Si se tarda más, está haciendo de más.

# ============================================================
# CÓMO USARLO (léelo 1 vez, no lo pegues en Copilot)
# ============================================================
# 1. Guarda este archivo en zavotage-web/ como ZAVOTAGE_3_PROMPTS.md
# 2. En VS Code > Copilot Chat, pega SOLO el PROMPT 1 (desde --- PROMPT 1 hasta --- FIN PROMPT 1)
# 3. Cuando termine, corre npm run dev, verifica la lista de verificación del prompt.
#    Si algo falló, dile: "Falla el punto X, arréglalo, no hagas otra cosa."
# 4. git add . && git commit -m "feat: tienda" && git push
# 5. Recién ahí pega el PROMPT 2. Igual para el 3.
# 6. NUNCA le digas "haz todo el juego" o "mejora todo". Eso quema tokens.

# ============================================================
# --- PROMPT 1: SOLO TIENDA ---
# Copia desde aquí hasta FIN PROMPT 1
# ============================================================

Lee ZAVOTAGE_TIENDA_SPEC.md. Haz SOLO la tienda. Nada más.

TIEMPO: responde en MÁX 5 minutos. Sé directo, sin explicaciones largas.
NO des teoría. Entrega solo código + lista de archivos tocados + verificación.
Si algo no cabe en 5 min, entrega lo principal y dime qué quedó pendiente, no lo inventes.

CONTEXTO:
- Proyecto: zavotage-web, Vite + TS + ThreeJS.
- Layout YA existe: Menú izquierda, centro, Estado Conexión derecha, balances $ZAVE/CASH/ORO arriba, ENTRAR AL MUNDO abajo izq, ZAVOTAGE STUDIO abajo der.
- NO recrees layout. NO crees página web nueva. NO crees ruta /tienda.

TAREA ÚNICA:
En src/ui/ZavotageMenuUI.ts, cuando activeTab === 'TIENDA', renderiza SOLO el centro:
1. Buscador catálogo completo (filtra en vivo)
2. Chips: Todos, Ropa, Swimwear, Zapatos, Bolsos, Accesorios, Joyas, Muebles, Salas, Efectos LED
3. Filtro: Mujer / Hombre / Unisex + Ordenar (Más vendidos, Nuevos, Precio menor-mayor, mayor-menor)
4. Grid de cartas de JUEGO (no web): borde dorado 1px, badge SERIE 20/100, tipo MONTAÑA/SALA/PRENDA, nombre, Creador AV, precio $ZAVE grande dorado, corazón ♡, botones AGREGAR / COMPRAR / REGALAR siempre visibles.
5. Modal detalle (talla, color, cantidad) + Drawer carrito (qty +/-, total $ZAVE, Pagar con $ZAVE) + Modal regalar (Para: User/ID ej zav.neo + Mensaje max 120 + Confirmar).

Usa tipos de src/data/StudioItem.ts y funciones de ZavotageStudioEngine.ts. Si falta una, créala con el nombre exacto del spec, no otro.

PROHIBIDO: tocar Engine.ts, cámara, avatar, luces, PlayerHudStats, menú, balances, ENTRAR AL MUNDO, ZAVOTAGE STUDIO. No borrar líneas que no te pedí.

VERIFICACIÓN (dime sí/no en cada punto, sin rodeos):
1. Clic TIENDA -> centro cambia, resto igual?
2. Buscador 'bikini' -> solo bikini?
3. Filtro Mujer + Swimwear -> solo eso?
4. Corazón -> se llena dorado + aparece en Mis Favoritos?
5. Agregar -> drawer abre, total se actualiza?
6. Comprar -> modal éxito, saldo baja, carrito se vacía?
7. Regalar con zav.neo -> toast enviado?
8. npm run dev sin errores?

ENTREGA: archivos tocados + verificación 1-8. Nada más.

# --- FIN PROMPT 1 ---


# ============================================================
# --- PROMPT 2: SOLO STUDIO / CREATOR ENGINE ---
# Pégalo SOLO cuando el PROMPT 1 esté verificado y con commit.
# Copia desde aquí hasta FIN PROMPT 2
# ============================================================

Lee ZAVOTAGE_UI_SPEC.md sección 4.2. Haz SOLO Studio / Creator Engine. Nada más. La tienda del Prompt 1 ya funciona, NO la toques.

TIEMPO: responde en MÁX 5 minutos. Directo, sin teoría. Solo código + archivos + verificación.

CONTEXTO:
- Botón ZAVOTAGE STUDIO abajo derecha YA existe. NO lo recrees.
- Variable isStudioOpen YA existe. Úsala. NO crees otra.
- activeTab por defecto sigue siendo 'SERVIDORES'.

TAREA ÚNICA:
En src/ui/ZavotageMenuUI.ts + src/studio/ZavotageStudioEngine.ts, crea el modal Creator Engine:
- Fondo rgba(0,0,0,0.75), panel #0a0a0a, borde dorado, título ⚡ ZAVOTAGE STUDIO · CREATOR ENGINE + subtítulo PUBLICA MODELOS .GLB COMO LIMITED EDITION (3 A 1000) + X CERRAR.
- Sección 1 Publicar: Nombre, Tipo (SALA/PRENDA/MUEBLE/AVATAR/ACCESORIO/EFECTO LED), Ruta .GLB (/models/mapa_01.glb), Supply (3-1000, default 25), Precio $ZAVE, Género, Categoría, botón PUBLICAR.
  Validar: supply 3-1000, glbUrl termina en .glb, nombre no vacío. Si falla, error, NO publicar.
  Si ok: estado Procesando 800ms -> publish() -> crea item serial=1 -> agrega a Inventario Y a Tienda -> toast Publicado #001/025.
- Sección 2 Inventario: título TUS PIEZAS LIMITED EDITION EN INVENTARIO (N) · SERVIDOR: ZAVOTAGE LOBBY CENTRAL. Si vacío: "Aún no tienes copias serializadas...". Si hay: tarjetas con #001/025, PUBLICADO, LIMITED EDITION, botones Ver en Tienda / Equipar / Regalar / Eliminar.
- Sección 3 Construir Servidor: select (LOBBY CENTRAL / ISLA IXTAPA / HOTEL COSTA / SALA NAHUAN), toggle Público/Privado, botón Publicar Servidor -> toast.
- Sección 4 Ventas y Regalos: stats Piezas publicadas, Vendidas, Regaladas, $ZAVE ganado, barras doradas.

PROHIBIDO: tocar Engine.ts, cámara, avatar, luces, PlayerHudStats, tienda, menú, balances, ENTRAR AL MUNDO. No borrar líneas que no te pedí. Mantener 1 LED panel = 1 garment = 1 button, garment preview, price at 10 studs.

VERIFICACIÓN (sí/no):
1. Botón dorado abre/cierra modal?
2. Publicar Hotel Costa Supply 25 -> aparece #001/025 en Inventario Y en Tienda?
3. Publicar Supply 2 -> error, NO publica?
4. Publicar sin .glb -> error, NO publica?
5. Eliminar en inventario -> desaparece de inventario y tienda?
6. Cerrar con X -> vuelve al juego, avatar en T-Pose intacto?
7. npm run dev sin errores?

ENTREGA: archivos tocados + verificación 1-7. Nada más.

# --- FIN PROMPT 2 ---


# ============================================================
# --- PROMPT 3: SOLO SERVIDORES + LOBBY + PULIDO FINAL ---
# Pégalo SOLO cuando el PROMPT 2 esté verificado y con commit.
# Copia desde aquí hasta FIN PROMPT 3
# ============================================================

Lee ZAVOTAGE_UI_SPEC.md sección 4 + ZAVOTAGE_TIENDA_SPEC.md REGLA #2. Haz SOLO Servidores + pulido final. Tienda y Studio YA funcionan, NO los reescribas. Solo conéctalos.

TIEMPO: responde en MÁX 5 minutos. Directo, sin teoría. Solo código + archivos + verificación.

CONTEXTO:
- activeTab YA existe: SERVIDORES / MI PERFIL / TIENDA / CREWS / RECOMPENSAS / PASES.
- Servidor actual por defecto: ZAVOTAGE LOBBY CENTRAL.

TAREA ÚNICA (3 cosas, nada más):
1. Pestaña SERVIDORES (centro): lista de 4 servidores como cartas de juego borde dorado:
   ZAVOTAGE LOBBY CENTRAL (Activo, verde ● LOBBY ESTABLE), ISLA IXTAPA, HOTEL COSTA, SALA NAHUAN.
   Cada carta: nombre, jugadores online, piezas, botón ENTRAR / CAMBIAR SERVIDOR. Al cambiar, actualiza "SERVIDOR ACTUAL" en Inventario y en Tienda, sin recargar página.
2. Conexión Studio -> Servidor -> Tienda: al publicar en Studio con servidor ISLA IXTAPA, el item debe decir Servidor: ISLA IXTAPA en Tienda e Inventario. Al cambiar de servidor en SERVIDORES, Inventario filtra por ese servidor.
3. Pulido visual JUEGO (no web): centro con fondo negro + gradiente radial dorado tenue, hover en cartas sube 4px + glow dorado, toast dorado en agregar/comprar/regalar/publicar, contador "Mostrando X de Y piezas" en Tienda, estado vacío elegante cuando no hay resultados.

PROHIBIDO: tocar Engine.ts, cámara, avatar, luces, PlayerHudStats, reescribir Tienda o Studio, crear página nueva, usar colores Google Maps / fondo blanco.

VERIFICACIÓN (sí/no):
1. Clic SERVIDORES -> muestra 4 cartas?
2. Cambiar a ISLA IXTAPA -> Inventario y Tienda muestran Servidor: ISLA IXTAPA?
3. Publicar en Studio con servidor HOTEL COSTA -> aparece en Tienda con ese servidor?
4. Tienda muestra "Mostrando X de Y"?
5. Hover carta -> sube + brilla dorado?
6. Cambiar SERVIDORES -> TIENDA -> STUDIO -> SERVIDORES sin romper nada, avatar intacto?
7. npm run dev sin errores?

ENTREGA: archivos tocados + verificación 1-7. Nada más.

# --- FIN PROMPT 3 ---


# ============================================================
# SI COPILOT SE PASA DE 5 MINUTOS O SE SALTA ALGO (frases para ahorrar tokens)
# ============================================================
# "Para. Solo haz el punto X. Nada más. Responde en menos de 5 minutos."
# "No me des teoría. Solo código + archivos + verificación."
# "Falla el punto X, arréglalo. No toques lo demás."
# "Te saltaste el punto X del spec. Hazlo ahora, sin reescribir lo demás."
# "No crees archivos nuevos. Solo edita los que dice el spec."
