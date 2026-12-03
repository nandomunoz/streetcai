# Street Cai: plan de mejoras (sin generar imágenes con IA)

Rama: `feat/sprites-v2-mejoras`.

**Regla del plan:** nada de lo que hay aquí necesita IA generativa (ni Gemini ni otra), porque no sale
consistente (cambia la ropa, el tamaño o el número de frames de una lámina a otra). Todo se hace con:

- **código del juego**, reutilizando los frames que ya existen o dibujando en el canvas (formas,
  partículas, texto);
- **edición de las imágenes que ya hay**, con scripts de Python (Pillow/numpy) que Claude puede escribir y
  ejecutar: recortar, recolorear, borrar, componer y retocar píxeles. Lo que no se puede es crear un dibujo
  nuevo desde cero;
- **edición del audio que ya hay** (las voces del locutor) con ffmpeg.

Esfuerzo orientativo: S = una tarde, M = un par de días, L = una semana.

## Estado (2026-12-03)

Hecho: todo salvo 7.4. 1.8: parches en `tools/sprite_patches.json`. 1.9: evaluado, los retratos de
las láminas v2 son casi iguales a los actuales (y el del Tío de la Tiza trae un puño delante), así que se quedan
los originales. Pendiente: 7.4 (2 jugadores en línea), que es un proyecto aparte: servidor de señalización,
WebRTC y rollback.

## Pantallas como en las recreativas (2026-12-03)

Aviso inicial, portada (igual), menú principal (1 JUGADOR → ARCADE / SUPERVIVENCIA / ENTRENAMIENTO; 2 JUGADORES;
OPCIONES; RECORDS; CREDITOS), opciones (dificultad con MASTER, rounds, tiempo, música, efectos), prueba de sonido,
controles configurables (`sc-keys`), mapa de viaje entre combates del arcade, fase de bonus de barriles tras el 3.er y
el 6.º combate (`src/game/bonus.ts`), «¡NUEVO RETADOR!» (el J2 pulsa 2 o START en el mando), iniciales en los récords
y, en el bucle de la portada, exhibición, récords y «cómo jugar» por turnos. Créditos con los escenarios en gris
de fondo y sin el desfile de luchadores. Todo en `src/ui/menus.ts`; pruebas con `?screen=warning|menu|options|sound|
controls|records|initials|travel|challenger|howto|bonus` (`&freeze=1` para las que tienen tiempo).

## 0. Primero: decidir qué sprites se quedan

| # | Mejora | Qué hay que hacer | Esfuerzo |
|---|---|---|---|
| 0.1 | Elegir lámina por luchador y por fila | Comparar en el juego cada luchador con su lámina original y con la v2, y quedarse fila a fila con la mejor. El extractor ya lo permite (`legacy` en `V2`); añadir un interruptor para volver a la original entera con una línea. | S |
| 0.2 | Comparador | `?compare=<id>` que ponga los dos atlas uno al lado del otro con todas las animaciones en bucle, para decidir 0.1 viendo el movimiento y no capturas. | S |
| 0.3 | Coherencia automática | Que el extractor avise si dentro de una fila cambia el tamaño de la cabeza, el color medio de la ropa o el ancho más de un margen: así se detecta lo que la IA hizo mal sin mirarlo a ojo. | S |

## 1. Arreglar los sprites editándolos con código

| # | Mejora | Detalle | Esfuerzo |
|---|---|---|---|
| 1.1 | Quitar la chispa dibujada | Las filas HIT traen la chispa pintada y el juego pone la suya encima. Borrarla en el extractor por color (amarillos/blancos saturados fuera de la silueta principal). | S |
| 1.2 | Recolorear lo que cambia | Pantalón oscuro del Heredero en salto y derribo: cambiar esos tonos por los del bombacho mostaza con una tabla de colores. Sirve para cualquier prenda que la IA cambió de color. | S |
| 1.3 | Suavizar la animación | Ritmos por animación (cuántos ticks dura cada frame) en datos en vez de fijos, y repetir frames donde una fila tiene pocos, para que no "salte". | S |
| 1.4 | Respiración y peso | Un leve estiramiento vertical (1-2 %) en el reposo y un aplastamiento al aterrizar, aplicados al dibujar. Da vida sin frames nuevos. | S |
| 1.5 | Estela y destello | Estela de copias translúcidas en el dash, el súper y la patada en salto; destello blanco del sprite al recibir un golpe fuerte (ya existe `flash`). | S |
| 1.6 | Colores alternativos | Paleta cambiada por código (giro de tono de la ropa) para permitir el mismo luchador en los dos lados en 2 jugadores. | S |
| 1.7 | Componer frames nuevos con trozos de otros | Montar poses que faltan pegando partes de frames existentes del mismo luchador: piernas del agachado + tronco y brazo del puñetazo = puño agachado; brazo del puñetazo girado hacia arriba sobre el reposo = puño en alto de victoria; guardia con los antebrazos subidos = bloqueo de pie. Se hace con un script que recorta por zonas y une; luego se revisa en la hoja de contactos. | M |
| 1.8 | Retoque a mano por píxeles | Para defectos concretos (un brazo cortado, un resto de rótulo, una mancha de croma), parches pequeños descritos en un fichero y aplicados por el extractor, para que no se pierdan al regenerar el atlas. | S |
| 1.9 | Retratos desde las láminas nuevas | Recortar el retrato de cada lámina v2 (está siempre arriba a la izquierda) con el mismo croma que los frames, si se ve mejor que el actual. | S |

## 2. Acciones que faltan, montadas con frames que ya existen

| # | Mejora | Cómo, sin dibujos nuevos | Esfuerzo |
|---|---|---|---|
| 2.1 | Ataques bajos | Barrida: el frame de patada extendida del salto dibujado a ras de suelo, deslizándose hacia delante; golpea bajo y derriba. Puño agachado: frame compuesto (1.7). | M |
| 2.2 | Bloqueo alto / bajo de verdad | La barrida solo se para agachado y la patada en salto solo de pie (ya existe `blockLow`). | S |
| 2.3 | Agarre | Pegado al rival que bloquea + puño fuerte: el atacante usa su puño extendido y el rival sus frames de golpe y derribo, lanzado hacia atrás. Rompe la defensa pasiva. | M |
| 2.4 | Entrada caminando | En el ROUND 1 los dos entran desde fuera de la pantalla con sus frames de caminar y se paran en guardia. Para todos, sin depender de la fila "entrada". | S |
| 2.5 | Victoria sin pose propia | Para quien no la tiene: saltitos (ya están) + puño extendido en alto girado, confeti dibujado y la cámara acercándose. | S |
| 2.6 | Derrota por tiempo | El perdedor se queda con el frame de aturdido y jadeo (pequeño balanceo) en vez del reposo. | S |
| 2.7 | Aturdimiento visible | Estrellas girando sobre la cabeza, dibujadas en el canvas, y machacar botones para salir antes. | S |

## 3. Efectos dibujados en el canvas

| # | Mejora | Detalle | Esfuerzo |
|---|---|---|---|
| 3.1 | Proyectil propio por luchador | Dibujado con formas, sin sprites: tiza (rectángulo blanco girando con polvo), sombrero (elipse marrón girando), ola (arcos azules con espuma), notas musicales (Selu, Bizcocho, Heredero), nube verde (Canijo), ráfaga de líneas de viento (Ares), onda naranja (Chapa). Campo `proj.kind` en `data.ts`. | M |
| 3.2 | Súper espectacular | Fondo oscurecido, el retrato del luchador (ya existe) cruzando la pantalla en una franja, zoom de cámara y nombre de la técnica en grande. | M |
| 3.3 | Impactos | Chispas distintas para puño, patada, golpe fuerte y bloqueo; anillos de choque; polvo al caer; temblor de pantalla según el daño. | S |
| 3.4 | Rótulos | Contador de combo con daño, "¡GUARDIA ROTA!", "CONTRA", "PRIMER GOLPE", como en las recreativas. | S |
| 3.5 | Escenarios con vida | Capas dibujadas encima del fondo: gaviotas y brillo del agua en La Caleta y Santa María, papelillos en el Falla, palomas en la Plaza, humo en la Zona Franca. Partículas, sin imágenes. | M |

## 4. Combate

| # | Mejora | Detalle | Esfuerzo |
|---|---|---|---|
| 4.1 | Equilibrio con datos | `tests/balance.ts` ya juega todos contra todos: objetivo de ningún cruce por encima del 60 %, y repasarlo tras cada cambio de movimientos. | S, recurrente |
| 4.2 | IA con personalidad | Estilo por luchador: Canijo presiona, el Heredero se aleja y lanza, Alba espera y contraataca, el Tío de la Tiza castiga los errores. | M |
| 4.3 | Diferencias por luchador | Sin animaciones nuevas: alcance, velocidad, daño, salto y propiedades del especial (más rápido, más lento pero más grande, rebota, atraviesa) para que cada uno se juegue distinto. | M |
| 4.4 | Contras y castigos | Más daño al golpear durante el arranque de un ataque del rival; ventana de castigo tras un especial bloqueado. | S |

## 5. Modos y contenido

| # | Mejora | Detalle | Esfuerzo |
|---|---|---|---|
| 5.1 | Modo entrenamiento | Rival quieto, que salta o que bloquea; vida infinita; datos de frames y cajas de golpe a la vista (`F2` ya las pinta). | S |
| 5.2 | Lista de movimientos en la pausa | Con el nombre de la técnica y la entrada de cada luchador. | S |
| 5.3 | Finales del arcade | Retrato que ya existe + dos o tres frases por luchador escribiéndose, antes de los créditos. | S |
| 5.4 | Récords | Puntuación del arcade (tiempo, perfectos, combos) con iniciales en `localStorage`, al estilo recreativa. | S |
| 5.5 | Modo supervivencia | Rivales seguidos con poca recuperación de vida entre combates. | S |
| 5.6 | Opciones | Duración del round, número de rounds, volumen de música y efectos por separado, vibración en el móvil. | S |

## 6. Sonido

| # | Mejora | Detalle | Esfuerzo |
|---|---|---|---|
| 6.1 | Música por escenario | Con el sintetizador que ya existe: un ritmo por barrio (tanguillo, pasodoble, bulería, chirigota) y uno propio para el jefe. | M |
| 6.2 | Gritos de los luchadores | Sin generar voces nuevas: gritos y quejidos sintetizados (ruido filtrado y tonos, como los golpes actuales) con un tono por personaje, y las frases del locutor que ya existen reutilizadas o retocadas con ffmpeg (velocidad, tono, eco). | M |
| 6.3 | Efectos por proyectil | Sonido sintetizado distinto para cada técnica (silbido de la tiza, ola, eructo…). | S |

## 7. Técnica y mantenimiento

| # | Mejora | Detalle | Esfuerzo |
|---|---|---|---|
| 7.1 | Requisitos de las herramientas | `tools/requirements.txt` (pillow, numpy, scipy) y cómo crear el entorno en el README. | S |
| 7.2 | Test de atlas | Comprobar que cada `atlas.json` tiene todos los frames que pide `Fighter.frame()` y el renderer. | S |
| 7.3 | Caché del service worker | Asegurar que un despliegue con sprites nuevos no deja a nadie con los viejos. | S |
| 7.4 | 2 jugadores en línea | La simulación ya es determinista a 60 Hz: base para rollback con WebRTC. El salto más grande del plan. | L+ |

## Orden que propongo

1. **0.1 a 0.3**: decidir con criterio qué sprites se quedan (y volver a la lámina original donde la v2 sea peor).
2. **7.1 y 7.2**: red de seguridad antes de tocar más.
3. **1.1, 1.2, 1.3, 1.4 y 2.4**: que lo que hay se vea más pulido y coherente.
4. **1.7** con un luchador de prueba (Chapa): si los frames compuestos quedan bien, se extiende al resto.
5. **5.1** (entrenamiento) y luego **2.1 a 2.3** (ataques bajos, bloqueo alto/bajo, agarre): lo que más cambia cómo se juega.
6. **3.1 a 3.3**: proyectiles propios, súper e impactos: lo que más se ve.
7. **4.1** tras cada tanda de cambios de combate.
