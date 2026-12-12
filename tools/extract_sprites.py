"""Extrae los frames de las láminas de assets/ a atlas transparentes + JSON.
Uso: python tools/extract_sprites.py [contact_sheet_dir]
Requiere: pillow, numpy, scipy.

Las láminas v2 (assets/fighter-<id>-v2.webp) se recortan solas: ver V2 y auto_rows más abajo.
Las originales van con coordenadas a mano (FIGHTERS) y siguen sirviendo para los retratos, para Chapa
y para las filas que V2 marca como 'legacy'.

Modos de recorte del croma:
  - 'chroma': fondo verde croma (preferida, mejor recorte).
  - 'dark':   fondo azul oscuro (láminas originales).
  - 'pure':   croma verde puro (~0,250,0) con verde derramado sobre el personaje
              (Alba, Martín): recorte estricto + despill de todo el cuerpo.
  - 'strict': croma verde puro con un personaje que también lleva verde (Canijo: piel de ogro y
              vestido verde; Bizcocho: lazos verdes en la solapa). Solo se quita el verde saturado del fondo y el halo del borde; nada de
              despill sobre el cuerpo, que lo volvería marrón.
"""
import json, os, sys
from PIL import Image
import numpy as np
from scipy import ndimage as ndi, signal

SOURCES = {
    'ares_chroma': ('assets/fighter-ares-chroma.webp', 'chroma'),
    'chapa_chroma': ('assets/fighter-chapa-chroma.webp', 'chroma'),
    'ares_dark': ('assets/fighter-ares.webp', 'dark'),
    'alba': ('assets/fighter-alba.webp', 'pure'),
    'martin': ('assets/fighter-martin-optimo.webp', 'pure'),
    'selu': ('assets/fighter-selu.webp', 'pure'),
    'canijo': ('assets/fighter-canijo.webp', 'strict'),
    'bizcocho': ('assets/fighter-bizcocho.webp', 'strict'),
    'heredero': ('assets/fighter-heredero.webp', 'strict'),
    'tiza': ('assets/fighter-tiodelatiza.webp', 'pure'),  # traje negro sin verde: el despill no lo tiñe
    # Láminas v2 (regeneradas): se recortan solas (ver auto_rows), sin coordenadas a mano.
    'alba2': ('assets/fighter-alba-v2.webp', 'pure'),
    'ares2': ('assets/fighter-ares-v2.webp', 'chromaf'),      # camiseta verde petróleo: nada de despill en el cuerpo
    'bizcocho2': ('assets/fighter-bizcocho-v2.webp', 'magenta'),  # fondo magenta: el lazo verde no se toca
    'canijo2': ('assets/fighter-canijo-v2.webp', 'strict'),
    'heredero2': ('assets/fighter-heredero-v2.webp', 'strict'),
    'martin2': ('assets/fighter-martin-v2.webp', 'pure'),
    'selu2': ('assets/fighter-selu-v2.webp', 'pure'),
    'tiza2': ('assets/fighter-tiza-v2.webp', 'pure'),
    'cheza2': ('assets/fighter-cheza-v2.webp', 'strict'),  # parches verdes en el pantalón: nada de despill
}

# fila: (fuente, y0, y1, x0, x1, nframes, escala)
FIGHTERS = {
    'ares': {
        'portrait': ('ares_chroma', 18, 82, 232, 284),
        'rows': {
            'idle':     ('ares_chroma', 36, 182, 550, 1300, 8, 1.0),
            'walk':     ('ares_chroma', 232, 385, 550, 1300, 8, 1.0),
            # En la lámina croma de Ares solo idle y walk respetan el diseño: en puño/patada aparecen
            # capucha, manga azul y zapatillas, y en salto/hit/KO lleva la chaqueta azul de Chapa.
            # Esas filas se mantienen de la lámina original para que no cambie de ropa al pelear.
            'punch':    ('ares_dark', 535, 668, 20, 640, 6, 1.135),
            'kick':     ('ares_dark', 535, 668, 670, 1340, 6, 1.135),
            'jump':     ('ares_dark', 677, 830, 20, 610, 6, 1.135),
            'jumpkick': ('ares_dark', 700, 830, 670, 1370, 6, 1.135),
            'hit':      ('ares_dark', 859, 965, 20, 630, 6, 1.135),
            'ko':       ('ares_dark', 862, 965, 670, 1370, 5, 1.135),
        },
    },
    'chapa': {
        'portrait': ('chapa_chroma', 18, 88, 246, 262),
        'rows': {
            'idle':     ('chapa_chroma', 38, 188, 535, 1305, 8, 1.0),
            'walk':     ('chapa_chroma', 242, 392, 535, 1315, 8, 1.0),
            'punch':    ('chapa_chroma', 530, 658, 20, 640, 6, 1.12),
            'kick':     ('chapa_chroma', 530, 658, 650, 1345, 6, 1.12),
            'jump':     ('chapa_chroma', 660, 818, 20, 640, 6, 1.12),
            'jumpkick': ('chapa_chroma', 668, 818, 650, 1370, 6, 1.12),
            'hit':      ('chapa_chroma', 850, 960, 20, 640, 6, 1.12),
            'ko':       ('chapa_chroma', 850, 960, 650, 1370, 5, 1.12),
        },
    },
    'alba': {
        'portrait': ('alba', 15, 80, 258, 276),  # (x0, y0, x1, y1)
        'rows': {
            'idle':     ('alba', 36, 190, 530, 1310, 8, 0.93),
            'walk':     ('alba', 238, 396, 530, 1325, 8, 0.93),
            'punch':    ('alba', 518, 652, 15, 645, 6, 1.04),
            'kick':     ('alba', 518, 652, 655, 1350, 6, 1.04),
            'jump':     ('alba', 660, 815, 15, 645, 6, 1.04),
            'jumpkick': ('alba', 668, 815, 655, 1375, 6, 1.04),
            'hit':      ('alba', 842, 958, 15, 645, 6, 1.04),
            'ko':       ('alba', 842, 958, 655, 1375, 5, 1.04),
        },
    },
    'martin': {
        # Lámina regenerada (fighter-martin-optimo.png): colores coherentes y cara definida.
        # En ella la fila de caminar está dibujada más grande que la de reposo; su escala lo compensa.
        'portrait': ('martin', 22, 92, 236, 288),  # (x0, y0, x1, y1)
        'rows': {
            'idle':     ('martin', 40, 178, 545, 1290, 8, 1.08),
            'walk':     ('martin', 225, 376, 540, 1300, 8, 0.975),
            'punch':    ('martin', 532, 664, 15, 640, 6, 1.08),
            'kick':     ('martin', 532, 664, 650, 1345, 6, 1.08),
            'jump':     ('martin', 668, 815, 15, 645, 6, 1.08),
            'jumpkick': ('martin', 668, 815, 655, 1375, 6, 1.08),
            'hit':      ('martin', 838, 952, 15, 640, 6, 1.08),
            'ko':       ('martin', 850, 955, 650, 1375, 5, 1.08),
        },
    },
    # Selu es un dúo y su lámina trae menos frames (7 idle/walk, 5 puñetazo, 5 patada en salto):
    # 'order' reparte los que hay en las posiciones que usa el juego, sin inventar dibujos.
    'selu': {
        'portrait': ('selu', 17, 83, 261, 267),  # (x0, y0, x1, y1)
        'rows': {
            'idle':     ('selu', 40, 186, 465, 1160, 7, 1.0),
            'walk':     ('selu', 230, 376, 465, 1165, 7, 1.0),
            'punch':    ('selu', 548, 705, 8, 572, 5, 0.97),
            'kick':     ('selu', 548, 705, 584, 1182, 6, 0.97),
            'jump':     ('selu', 718, 905, 8, 572, 6, 0.97),
            'jumpkick': ('selu', 718, 905, 584, 1182, 5, 0.97),
            'hit':      ('selu', 918, 1072, 8, 572, 6, 0.97),
            'ko':       ('selu', 918, 1076, 584, 1186, 5, 0.97),
        },
        'order': {
            'idle': [0, 1, 2, 3, 3, 4, 5, 6],
            'walk': [0, 1, 2, 3, 4, 5, 6, 6],
            'punch': [0, 2, 1, 3, 1, 4],        # guardia, golpe, carga, golpe, retirada, guardia
            'jumpkick': [0, 1, 2, 3, 1, 4],     # el 4 (caída) reutiliza el de despegue
        },
    },
    # Canijo: misma distribución que Selu (7 idle/walk, 5 puñetazo, 5 patada en salto). Las filas de
    # acción están dibujadas algo más pequeñas que las de reposo; su escala lo compensa.
    'canijo': {
        'portrait': ('canijo', 18, 87, 246, 259),  # (x0, y0, x1, y1)
        'rows': {
            'idle':     ('canijo', 40, 186, 478, 1200, 7, 1.0),
            'walk':     ('canijo', 230, 380, 474, 1200, 7, 1.0),
            'punch':    ('canijo', 544, 676, 8, 568, 5, 1.12),
            'kick':     ('canijo', 528, 676, 586, 1200, 6, 1.12),
            'jump':     ('canijo', 684, 856, 8, 568, 6, 1.12),
            'jumpkick': ('canijo', 718, 856, 586, 1200, 5, 1.12),
            'hit':      ('canijo', 896, 1024, 8, 574, 6, 1.12),
            'ko':       ('canijo', 904, 1022, 594, 1200, 5, 1.12),
        },
        'order': {
            'idle': [0, 1, 2, 3, 3, 4, 5, 6],
            'walk': [0, 1, 2, 3, 4, 5, 6, 6],
            'punch': [0, 1, 2, 3, 3, 4],        # guardia, golpe, golpe, extendido, extendido, guardia
            'jumpkick': [0, 1, 2, 3, 3, 4],     # agachado, despegue, patada, patada, aterrizaje
        },
    },
    # Bizcocho: misma distribución que Chapa (8 idle/walk), salvo el puñetazo, que trae 5 frames.
    'bizcocho': {
        'portrait': ('bizcocho', 13, 92, 233, 295),  # (x0, y0, x1, y1)
        'rows': {
            'idle':     ('bizcocho', 36, 180, 495, 1275, 8, 1.0),
            'walk':     ('bizcocho', 222, 374, 495, 1290, 8, 1.0),
            'punch':    ('bizcocho', 538, 670, 12, 585, 5, 1.13),
            'kick':     ('bizcocho', 536, 670, 622, 1258, 6, 1.13),
            'jump':     ('bizcocho', 678, 836, 18, 565, 6, 1.13),
            'jumpkick': ('bizcocho', 698, 836, 628, 1268, 6, 1.13),
            'hit':      ('bizcocho', 848, 976, 16, 594, 6, 1.13),
            'ko':       ('bizcocho', 870, 978, 632, 1252, 5, 1.13),
        },
        'order': {
            'punch': [0, 1, 2, 3, 3, 4],
        },
    },
    # Heredero del Levante: como Selu (7 idle/walk, 5 puñetazo). Las filas de acción están dibujadas más
    # pequeñas que las de reposo. En la fuente de assets/ se ha borrado el rótulo HIT, que tocaba las cabezas.
    'heredero': {
        'portrait': ('heredero', 16, 93, 226, 321),  # (x0, y0, x1, y1)
        'rows': {
            'idle':     ('heredero', 36, 196, 482, 1165, 7, 1.0),
            'walk':     ('heredero', 248, 410, 475, 1175, 7, 1.0),
            'punch':    ('heredero', 590, 730, 10, 555, 5, 1.17),
            'kick':     ('heredero', 570, 730, 592, 1198, 6, 1.17),
            'jump':     ('heredero', 746, 912, 10, 578, 6, 1.17),
            'jumpkick': ('heredero', 770, 912, 594, 1198, 6, 1.17),
            'hit':      ('heredero', 918, 1062, 10, 580, 6, 1.17),
            'ko':       ('heredero', 952, 1062, 602, 1208, 5, 1.17),
        },
        'order': {
            'idle': [0, 1, 2, 3, 3, 4, 5, 6],
            'walk': [0, 1, 2, 3, 4, 5, 6, 6],
            'punch': [0, 1, 2, 3, 3, 4],
        },
    },
    # Tío de la Tiza (jefe final): 8 idle/walk y 5 puñetazo. Las filas de acción están dibujadas mucho más
    # pequeñas que las de reposo; todo va algo más grande que el resto porque es el jefe.
    'tiza': {
        'portrait': ('tiza', 18, 110, 228, 363),  # (x0, y0, x1, y1)
        'rows': {
            'idle':     ('tiza', 44, 192, 528, 1356, 8, 1.15),
            'walk':     ('tiza', 244, 400, 524, 1374, 8, 1.15),
            'punch':    ('tiza', 600, 716, 12, 640, 5, 1.5),
            'kick':     ('tiza', 600, 716, 690, 1380, 6, 1.5),
            'jump':     ('tiza', 724, 849, 12, 640, 6, 1.5),
            'jumpkick': ('tiza', 724, 849, 672, 1320, 6, 1.5),
            'hit':      ('tiza', 878, 966, 12, 645, 6, 1.5),
            'ko':       ('tiza', 878, 966, 690, 1380, 5, 1.5),
        },
        'order': {
            'punch': [0, 1, 2, 3, 3, 4],
        },
    },
    # Cheza: solo tiene lámina v2 (V2['cheza']); de aquí sale únicamente el retrato.
    'cheza': {'portrait': ('cheza2', 20, 78, 258, 322), 'rows': {}},
}

# ---------------------------------------------------------------------------------------------
# Láminas v2: una por luchador, con la misma maquetación que las originales (rótulos y recuadros)
# pero cada una con sus tamaños. En lugar de coordenadas a mano:
#   - auto_rows() localiza los cuerpos, los agrupa por fila y recuadro y los devuelve en orden de
#     lectura; 'panels' solo pone nombre a cada grupo.
#   - la escala de cada fila se calcula sola para que el luchador mida en el juego lo mismo que
#     medía (TARGET), así que da igual que la lámina dibuje cada fila a un tamaño distinto.
# 'anims' reparte los frames de cada grupo en las posiciones fijas que usa el juego:
#   idle 8, walk 8, punch 6, kick 6, jump 6, jumpkick 6, hit 6, ko 5 y, si la lámina las trae,
#   crouch 4, cblock 2, block 1, hpunch 6, special 6, victory 8, intro 6.
# Lo que una lámina no trae se rellena con alias a frames existentes (FALLBACK) para que el juego
# pueda pedir siempre los mismos nombres; meta['real'] dice cuáles son dibujos propios.
# ---------------------------------------------------------------------------------------------
COUNTS = {'idle': 8, 'walk': 8, 'punch': 6, 'kick': 6, 'jump': 6, 'jumpkick': 6, 'hit': 6, 'ko': 5,
          'crouch': 4, 'cblock': 2, 'block': 1, 'hpunch': 6, 'special': 6, 'victory': 8, 'intro': 6, 'sweep': 6, 'cpunch': 6}
FALLBACK = {
    'crouch': ('jump', [0, 0, 0, 0]),
    'cblock': ('jump', [1, 1]),
    'block': ('punch', [0]),
    'hpunch': ('punch', [0, 2, 3, 4, 2, 5]),   # mismo dibujo que tenía el puño fuerte
    'special': ('punch', [0, 2, 1, 3, 4, 5]),  # mismo dibujo que tenía el especial
    'victory': ('idle', [0, 1, 2, 3, 4, 5, 6, 7]),
    # barrida: la patada extendida del salto dibujada a ras de suelo
    'sweep': ('jumpkick', [0, 2, 3, 3, 3, 5]),
}
BASE8 = ['idle', 'walk', 'punch', 'kick', 'jump', 'jumpkick', 'hit', 'ko']
FULL13 = ['idle', 'walk', 'crouch', 'punch', 'hpunch', 'kick', 'jump', 'jumpkick', 'hit', 'ko', 'special', 'victory', 'intro']
# Altura en el juego (px de atlas x escala) de cada fila antes del cambio de láminas.
TARGET = {
    'ares': {'idle': 130.0, 'walk': 137.0, 'punch': 135.1, 'kick': 138.5, 'jump': 98.7, 'jumpkick': 103.3, 'hit': 111.8},
    'alba': {'idle': 130.2, 'walk': 133.9, 'punch': 120.6, 'kick': 125.8, 'jump': 87.4, 'jumpkick': 92.6, 'hit': 105.6},
    'martin': {'idle': 124.2, 'walk': 124.3, 'punch': 119.9, 'kick': 122.0, 'jump': 77.8, 'jumpkick': 82.1, 'hit': 97.7},
    'selu': {'idle': 127.0, 'walk': 127.0, 'punch': 119.3, 'kick': 118.3, 'jump': 93.1, 'jumpkick': 83.4, 'hit': 100.9},
    'canijo': {'idle': 131.0, 'walk': 134.0, 'punch': 128.8, 'kick': 128.8, 'jump': 105.3, 'jumpkick': 104.2, 'hit': 120.4},
    'bizcocho': {'idle': 127.0, 'walk': 136.0, 'punch': 125.4, 'kick': 123.2, 'jump': 91.5, 'jumpkick': 91.5, 'hit': 107.9},
    'heredero': {'idle': 142.0, 'walk': 142.5, 'punch': 141.6, 'kick': 141.6, 'jump': 95.9, 'jumpkick': 101.8, 'hit': 125.2},
    'cheza': {'idle': 136.0, 'walk': 137.0, 'punch': 134.0, 'kick': 134.0, 'jump': 95.0, 'jumpkick': 100.0, 'hit': 118.0},
    'tiza': {'idle': 155.2, 'walk': 162.1, 'punch': 135.0, 'kick': 135.0, 'jump': 109.5, 'jumpkick': 109.5, 'hit': 123.0},
}
# anims: nombre del juego -> (grupo de la lámina, índices de sus frames). Sin entrada: el grupo tal cual.
# Para volver a la lámina original de un luchador entero basta con añadirlo a ORIGINAL (su entrada en V2 se
# ignora). Para una sola fila, ponerla en 'legacy'. tools/compare_sprites.py enseña las dos versiones en
# movimiento para decidirlo.
ORIGINAL = set()
V2 = {
    # Alba trae filas nuevas (agacharse/bloqueo, golpe fuerte, MAREJADA, victoria y entrada). Su patada
    # nueva sale agachada, así que la patada sigue saliendo de la lámina original ('legacy').
    'alba': {'src': 'alba2', 'panels': FULL13, 'legacy': ['kick'], 'anims': {
        'crouch': ('crouch', [0, 1, 2, 3]), 'cblock': ('crouch', [5, 6]),
        'punch': ('punch', [0, 2, 1, 3, 1, 5]),            # guardia, golpe, medio, golpe, medio, guardia
        'hpunch': ('hpunch', [0, 0, 1, 2, 3, 4]),
        'jump': ('jump', [0, 0, 2, 3, 2, 5]),
        'jumpkick': ('jumpkick', [0, 1, 2, 3, 3, 5]),
        'ko': ('ko', [1, 2, 3, 4, 5]),                     # el primero es un golpe agachado, no una caída
        'special': ('special', [0, 1, 2, 3, 3, 4]),
        'victory': ('victory', [0, 1, 2, 3, 2, 3, 4, 4]),
        'intro': ('intro', [0, 0, 0, 1, 2, 4]),
    }},
    # Ares: por fin todo de una sola lámina y con la misma ropa (antes mezclaba dos).
    'ares': {'src': 'ares2', 'panels': BASE8, 'anims': {
        'punch': ('punch', [0, 2, 1, 3, 5, 6]),
        'kick': ('kick', [0, 0, 3, 3, 4, 5]),              # los frames 1 y 2 de la fila son puñetazos
        'jump': ('jump', [0, 0, 1, 2, 3, 4]),
        'jumpkick': ('jumpkick', [0, 1, 2, 3, 3, 5]),
        'ko': ('ko', [1, 2, 3, 4, 5]),
    }},
    'bizcocho': {'src': 'bizcocho2', 'panels': BASE8, 'anims': {
        'punch': ('punch', [0, 1, 2, 3, 3, 0]),            # la fila acaba con el brazo estirado: se vuelve a la guardia
        'kick': ('kick', [0, 1, 2, 3, 4, 4]), 'jumpkick': ('jumpkick', [0, 1, 2, 3, 3, 4]),
    }},
    'canijo': {'src': 'canijo2', 'panels': BASE8, 'anims': {
        'idle': ('idle', [0, 1, 2, 3, 3, 4, 5, 6]), 'walk': ('walk', [0, 1, 2, 3, 4, 5, 6, 6]),
        'punch': ('punch', [0, 1, 2, 3, 3, 4]), 'jumpkick': ('jumpkick', [0, 1, 2, 3, 3, 4]),
    }},
    'heredero': {'src': 'heredero2', 'panels': BASE8, 'anims': {
        'walk': ('walk', [0, 1, 2, 3, 4, 5, 6, 6]), 'punch': ('punch', [0, 1, 2, 3, 3, 4]),
    },
        # en salto y derribo la lámina le pone pantalón oscuro: se repinta con el mostaza del reposo
        'recolor': {'sel': lambda r, g, b: (r > g) & (g > b + 40) & (r - b > 70),
                    'where': [('jump', 'bottom', 0.5, range(6)), ('jumpkick', 'bottom', 0.5, [0, 1, 4, 5]),
                              ('ko', 'right', 0.4, range(5))]}},
    'martin': {'src': 'martin2', 'panels': BASE8},
    # Selu: la lámina nueva trae menos frames en las filas de siempre (y en HIT y SPECIAL sale un solo
    # personaje con otra ropa), así que esas siguen saliendo de la original. De la nueva solo se usan
    # agacharse/bloqueo, golpe fuerte, victoria y entrada.
    'selu': {'src': 'selu2', 'panels': FULL13, 'legacy': BASE8, 'skip': ['special'], 'anims': {
        'crouch': ('crouch', [0, 1, 2, 3]), 'cblock': ('crouch', [4, 5]),
        'hpunch': ('hpunch', [0, 0, 1, 2, 3, 0]),
        'victory': ('victory', [0, 2, 2, 2, 0, 2, 2, 3]),  # el frame 1 de la fila pierde al calvo
        'intro': ('intro', [1, 1, 2, 2, 3, 3]),        # el primero es el melenudo solo y de espaldas
    }},
    'tiza': {'src': 'tiza2', 'panels': BASE8},
    # Cheza: en los tres primeros frames de HIT la chispa dibujada le tapa la cara, así que el golpe recibido usa
    # solo los del retroceso. El detector de chispas confunde su cara pintada de blanco con una y se comería el
    # último frame del KO: en esas dos filas no se pasa ('keep_spark'). En la fuente se ha borrado el rótulo CHEZA.
    'cheza': {'src': 'cheza2', 'panels': BASE8, 'keep_spark': ['hit', 'ko'], 'anims': {
        'hit': ('hit', [3, 3, 4, 4, 5, 5]),
    }},
}

_cache = {}
def load(src):
    if src not in _cache:
        path, mode = SOURCES[src]
        _cache[src] = (np.array(Image.open(path).convert('RGB')).astype(np.int32), mode)
    return _cache[src]

def green(reg, mode='chroma'):
    r, g, b = reg[..., 0], reg[..., 1], reg[..., 2]
    if mode == 'magenta':
        m = np.minimum(r, b)
        return (m > 150) & (m > 2 * g + 20)
    if mode == 'pure':
        # verde puro y también la sombra verde oscura que la lámina pinta bajo los pies
        return (g > 60) & (g > 1.6 * np.maximum(r, b) + 30)
    if mode == 'strict':
        # solo el verde croma saturado: la piel verde-oliva y el vestido tienen más rojo/azul
        return (g > 150) & (g > 2 * np.maximum(r, b) + 20)
    return (g > r + 30) & (g > b + 30)

def despill(sub, mask):
    """Quita el verde derramado. Los píxeles con G dominante se recolorean a un tono cálido
    con la misma luminosidad (en estos personajes la zona manchada es piel, camisa o cuero)."""
    r, g, b = sub[..., 0].astype(float), sub[..., 1].astype(float), sub[..., 2].astype(float)
    over = mask & (g > np.maximum(r, b) + 2)
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    warm = np.stack([lum * 1.14, lum * 0.96, lum * 0.8], axis=-1)
    # mezcla progresiva: cuanto más verde, más se recolorea
    k = np.clip((g - np.maximum(r, b)) / 12.0, 0, 1)[..., None]
    mixed = sub.astype(float) * (1 - k) + warm * k
    mixed[..., 1] = np.minimum(mixed[..., 1], np.maximum(mixed[..., 0], mixed[..., 2]) + 4)
    sub[over] = np.clip(mixed[over], 0, 255).astype(sub.dtype)

def edge_despill(sub, mask):
    """Halo croma solo en el borde (3 px): los píxeles mucho más verdes que la piel del ogro pierden
    el exceso de verde. El interior no se toca."""
    edge = mask & ~ndi.binary_erosion(mask, iterations=3)
    r, g, b = sub[..., 0], sub[..., 1], sub[..., 2]
    hot = edge & (g > 1.45 * np.maximum(r, b) + 25)
    sub[hot, 1] = (np.maximum(r, b)[hot] * 1.15 + 12).astype(sub.dtype)

def cut_frames(reg, mode, n, tag, trim_top=False):
    """Devuelve lista de (rgba, ancla_x) ordenada de izquierda a derecha."""
    r, g, b = reg[..., 0], reg[..., 1], reg[..., 2]
    if mode == 'chromaf':
        fg = ~green(reg, 'chroma')
    elif mode in ('chroma', 'pure', 'strict', 'magenta'):
        fg = ~green(reg, mode)
    else:
        fg = (reg.max(axis=2) > 44) | (b > 37)
    lab, k = ndi.label(ndi.binary_dilation(fg, iterations=2))
    areas = ndi.sum(fg, lab, range(1, k + 1))
    objs = ndi.find_objects(lab)
    order = np.argsort(areas)[::-1]
    bodies = sorted(order[:n], key=lambda i: objs[i][1].start)
    if len(bodies) != n or areas[order[n - 1]] < 500:
        print(f'WARN {tag}: cuerpos={len(bodies)} areas={sorted(areas)[-n-2:]}')
    out = []
    for bi in bodies:
        m = (lab == bi + 1) & fg
        if mode in ('pure', 'strict', 'magenta', 'chromaf'):
            # quedarse con el cuerpo: fuera letras de los rótulos y chispas sueltas
            l2, k2 = ndi.label(m, structure=np.ones((3, 3)))
            if k2 > 1:
                a2 = ndi.sum(m, l2, range(1, k2 + 1))
                main = int(np.argmax(a2)) + 1
                sl = ndi.find_objects(l2)[main - 1]
                keep = [main]
                for i in range(1, k2 + 1):
                    if i == main or a2[i - 1] < 8: continue
                    cy, cx = ndi.center_of_mass(l2 == i)
                    if sl[0].start + 4 <= cy <= sl[0].stop and sl[1].start - 2 <= cx <= sl[1].stop + 2: keep.append(i)
                m = np.isin(l2, keep)
        if mode == 'dark':
            m = ndi.binary_fill_holes(m)
            outline = ndi.binary_dilation(m, iterations=1) & ~m
            full = m | outline
        else:
            # quitar motas sueltas y el halo verde del borde
            l2, k2 = ndi.label(m)
            if k2 > 1:
                a2 = ndi.sum(m, l2, range(1, k2 + 1))
                m = np.isin(l2, [i + 1 for i in range(k2) if a2[i] >= 12])
            outline = np.zeros_like(m)
            full = m
        if trim_top:
            # restos de rótulo pegados al pelo: filas de arriba donde solo hay trazos finos (< 5 px seguidos)
            rows_y = np.where(full.any(1))[0]
            for yy in rows_y[:14]:
                run = ndi.binary_opening(full[yy], structure=np.ones(5))
                if run.any(): break
                full[yy] = False; m[yy] = False
        ys, xs = np.where(full)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        sub = reg[y0:y1, x0:x1].copy()
        mm = m[y0:y1, x0:x1]
        if mode == 'pure':
            despill(sub, mm)
        elif mode == 'strict':
            edge_despill(sub, mm)
        elif mode == 'magenta':
            # halo magenta del borde: se baja el rojo y el azul sobrantes hasta el nivel del verde
            edge = mm & ~ndi.binary_erosion(mm, iterations=3)
            lim = (sub[..., 1] * 1.15 + 12).astype(sub.dtype)
            hot = edge & (np.minimum(sub[..., 0], sub[..., 2]) > 1.45 * sub[..., 1] + 25)
            for ch in (0, 2):
                sub[hot, ch] = np.minimum(sub[..., ch], lim)[hot]
        elif mode in ('chroma', 'chromaf'):
            edge = mm & ~ndi.binary_erosion(mm, iterations=2)
            spill = edge & (sub[..., 1] > np.maximum(sub[..., 0], sub[..., 2]))
            sub[spill, 1] = np.maximum(sub[..., 0], sub[..., 2])[spill]
        sub = sub.astype(np.uint8)
        a = np.zeros(sub.shape[:2], np.uint8)
        a[full[y0:y1, x0:x1]] = 255
        sub[a == 0] = 0
        rgba = np.dstack([sub, a])
        if mode == 'dark':
            rgba[outline[y0:y1, x0:x1], :3] = (12, 12, 22)
            rgba[mm & (sub.max(axis=2) < 40), :3] = (14, 14, 24)
        out.append((rgba, float(np.median(np.where(mm)[1]))))
    return out

def _gray(rgba):
    a = rgba[..., 3:4] / 255.0
    return (rgba[..., :3] * a + 128 * (1 - a)).mean(2)

def head_scale(frame, tpl, guess, span=(0.72, 1.3)):
    """Escala a la que la cabeza de 'frame' mide lo mismo que la plantilla 'tpl' (la cabeza del reposo, ya a
    su tamaño de juego). Prueba escalas alrededor de 'guess' y se queda con la que mejor casa (correlación
    normalizada). Devuelve (parecido 0-1, escala)."""
    t = tpl - tpl.mean(); ones = np.ones_like(t); tt = (t * t).sum()
    best = (-1.0, guess)
    for s in np.arange(guess * span[0], guess * span[1], 0.02):
        F = Image.fromarray(frame, 'RGBA')
        F = F.resize((max(1, round(F.width * s)), max(1, round(F.height * s))), Image.LANCZOS)
        g = _gray(np.array(F).astype(float))
        g = g[:max(t.shape[0] + 2, int(g.shape[0] * 0.5))]
        if g.shape[0] < t.shape[0] or g.shape[1] < t.shape[1]: continue
        num = signal.correlate2d(g - g.mean(), t, mode='valid')
        s1 = signal.correlate2d(g, ones, mode='valid'); s2 = signal.correlate2d(g * g, ones, mode='valid')
        den = np.sqrt(np.maximum(s2 - s1 * s1 / t.size, 1e-6) * tt)
        v = float((num / den).max())
        if v > best[0]: best = (v, float(s))
    return best

def head_template(rgba, scale):
    T = Image.fromarray(rgba, 'RGBA')
    T = T.resize((round(T.width * scale), round(T.height * scale)), Image.LANCZOS)
    T = np.array(T).astype(float)[:int(T.height * 0.24)]
    xs = np.where(T[..., 3] > 0)[1]
    return _gray(T[:, xs.min():xs.max() + 1])

# Frames (ya en las posiciones del juego) donde el personaje está en guardia y se le ve bien la cabeza.
HEAD_REFS = {'punch': [0, 5], 'kick': [0, 5], 'jump': [0, 5], 'jumpkick': [0, 5], 'hit': [3, 4, 5], 'crouch': [0, 1, 2, 3],
             'hpunch': [0, 5], 'special': [0, 5], 'victory': [0, 7], 'intro': [4, 5]}

_auto = {}
def auto_rows(src):
    """Grupos de frames de una lámina v2 en orden de lectura: [(y0, y1, x0, x1, n), ...].
    Además borra de la imagen cargada las líneas de los recuadros para que no se cuelen en el recorte."""
    if src in _auto:
        return _auto[src]
    im, mode = load(src)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    K = np.median(np.concatenate([im[2], im[-3], im[:, 2], im[:, -3]]), 0)
    key = (np.minimum(r, b) - g) if mode == 'magenta' else (g - np.maximum(r, b))
    notK = np.abs(im - K).sum(2) > 90
    # líneas de los recuadros: tramos largos y finos (lo grueso son cuerpos)
    thick = ndi.binary_dilation(ndi.binary_opening(notK, structure=np.ones((9, 9))), iterations=6)
    vl = ndi.binary_opening(notK, structure=np.ones((50, 1))) & ~thick
    hl = ndi.binary_opening(notK, structure=np.ones((1, 90))) & ~thick
    lines = ndi.binary_dilation(vl | hl, iterations=2)
    fg = (key < 40) & notK & ~lines
    lab, n = ndi.label(ndi.binary_dilation(fg, iterations=2))
    area = ndi.sum(fg, lab, range(1, n + 1))
    bodies = []
    for j, sl in enumerate(ndi.find_objects(lab)):
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        if area[j] > 700 and y1 - y0 > 25:
            bodies.append((y0, y1, x0, x1))
    bodies.sort()
    # filas: cuerpos que se solapan en vertical
    bands = []
    for bd in bodies:
        for B in bands:
            ov = min(B['y1'], bd[1]) - max(B['y0'], bd[0])
            if ov > 0.3 * min(B['y1'] - B['y0'], bd[1] - bd[0]):
                B['b'].append(bd); B['y0'] = min(B['y0'], bd[0]); B['y1'] = max(B['y1'], bd[1]); break
        else:
            bands.append({'y0': bd[0], 'y1': bd[1], 'b': [bd]})
    groups = []
    for B in bands:
        # una línea vertical entre dos cuerpos separa dos recuadros de la misma fila
        bs = sorted(B['b'], key=lambda t: t[2]); cur = [bs[0]]
        for p, q in zip(bs, bs[1:]):
            gap = vl[B['y0']:B['y1'], p[3]:q[2]].sum(0) if q[2] > p[3] else np.zeros(1)
            if gap.max() >= 0.5 * (B['y1'] - B['y0']): groups.append(cur); cur = [q]
            else: cur.append(q)
        groups.append(cur)
    hmed = np.median([b[1] - b[0] for b in bodies])
    out = []
    for gr in groups:
        # dos filas pegadas (idle y walk) caen en la misma banda: se separan por la altura de los pies
        gr = sorted(gr, key=lambda t: t[1]); parts = [[gr[0]]]
        for p, q in zip(gr, gr[1:]):
            if q[1] - p[1] > 0.5 * hmed: parts.append([])
            parts[-1].append(q)
        for part in parts:
            # fuera la ficha (retrato y figura grande), la paleta y la referencia de escala
            if len(part) < 4 or max(t[1] - t[0] for t in part) > 1.6 * hmed: continue
            out.append((min(t[0] for t in part), max(t[1] for t in part), min(t[2] for t in part), max(t[3] for t in part), len(part)))
    # orden de lectura: por la línea de pies (con margen) y luego de izquierda a derecha
    out.sort(key=lambda t: t[1]); rowi = 0; keyed = []
    for i, t in enumerate(out):
        if i and t[1] - out[i - 1][1] > 40: rowi += 1
        keyed.append((rowi, t[2], t))
    out = [t for _, _, t in sorted(keyed)]
    im[lines] = K.astype(im.dtype)
    # Rótulos pegados a las cabezas (HIT, KO...): trozos pequeños que quedan enteros por encima del cuerpo
    # que tienen debajo. Las chispas de impacto no se tocan: están a la altura del cuerpo.
    core, nc = ndi.label(fg)
    carea = ndi.sum(fg, core, range(1, nc + 1)); cobj = ndi.find_objects(core)
    text = np.zeros_like(fg)
    for (y0, y1, x0, x1) in bodies:
        # trozos de este cuerpo; el mayor es el cuerpo en sí (con verde propio, como la falda de Canijo,
        # el cuerpo puede salir partido, pero sus trozos quedan por debajo de la cabeza, no por encima)
        ids = [j for j in np.unique(core[y0:y1, x0:x1]) - 1 if j >= 0]
        if not ids: continue
        main = cobj[max(ids, key=lambda j: carea[j])]
        for j in ids:
            sl = cobj[j]
            if carea[j] <= 400 and sl[0].stop - sl[0].start <= 24 and sl[0].stop <= main[0].start + 4:
                text[sl] |= core[sl] == j + 1
    im[ndi.binary_dilation(text, iterations=3)] = K.astype(im.dtype)
    _auto[src] = out
    return out

def v2_rows(name, cfg, v2, raw_dir=None):
    """Frames de un luchador con lámina v2: {anim: [(rgba, ax, escala), ...]} y la lista de anims propias."""
    src = v2['src']
    groups = auto_rows(src)
    im, mode = load(src)
    names = v2['panels']
    if len(groups) != len(names):
        print(f'WARN {name}: {len(groups)} grupos y se esperaban {len(names)}: {groups}')
    raw = {}
    H, W = im.shape[:2]
    for gname, (y0, y1, x0, x1, n) in zip(names, groups):
        if gname:
            raw[gname] = cut_frames(im[max(0, y0 - 6):min(H, y1 + 6), max(0, x0 - 6):min(W, x1 + 6)], mode, n, f'{name}/{gname}', trim_top=True)
    if raw_dir:
        cs = Image.new('RGB', (1300, len(raw) * 170), (150, 40, 150))
        for ri, (gname, fr) in enumerate(raw.items()):
            for ci, (rgba, ax) in enumerate(fr):
                spr = Image.fromarray(rgba, 'RGBA')
                cs.paste(spr, (10 + ci * 155, ri * 170 + 165 - spr.size[1]), spr)
        cs.save(f'{raw_dir}/raw_{name}.png')
    legacy = set(v2.get('legacy', []))
    rows, real = {}, []
    T = TARGET[name]
    for anim, count in COUNTS.items():
        if anim in legacy or anim in v2.get('skip', []):
            continue
        spec = v2.get('anims', {}).get(anim)
        if spec is None and anim in raw:
            spec = (anim, list(range(len(raw[anim]))))
        if spec is None:
            continue
        gname, idx = spec
        fr = [raw[gname][i] for i in idx]
        if len(fr) != count:
            print(f'WARN {name}/{anim}: {len(fr)} frames y el juego usa {count}')
        rows[anim] = fr
        if anim not in BASE8: real.append(anim)
    legacy_names = set(legacy)
    for anim in ('hit', 'ko'):
        if anim in rows and anim not in v2.get('keep_spark', []):
            rows[anim] = despark_row(rows[anim])
    rc = v2.get('recolor')
    if rc:
        ramp = color_ramp(rows['idle'][0][0], rc['sel'])
        for anim, region, frac, idx in rc['where']:
            rows[anim] = [(recolor(rgba, ramp, region, frac) if i in idx else rgba, ax) for i, (rgba, ax) in enumerate(rows[anim])]
    hs = lambda a: [f[0].shape[0] for f in rows[a]]
    scale = {}
    for anim in rows:
        h = hs(anim)
        if anim in ('idle', 'walk', 'hit'): scale[anim] = T[anim] / np.median(h)
        elif anim in ('punch', 'kick', 'jump', 'jumpkick'): scale[anim] = T[anim] / h[0]
        elif anim in ('hpunch', 'special', 'block'): scale[anim] = T['punch'] / h[0]
        elif anim in ('victory', 'intro'): scale[anim] = T['punch'] / min(h)
        elif anim == 'crouch': scale[anim] = T['jump'] / np.median(h)
    # La altura sirve para el reposo y el paso (que fijan el tamaño del luchador), pero en el resto engaña:
    # una guardia más baja o más abierta saldría agrandada. Ahí manda la cabeza: cada fila se escala para
    # que la cabeza mida lo mismo que en el reposo. Si en una fila no se reconoce bien (parecido < 0.6),
    # hereda la mediana de las filas de acción en las que sí.
    leg = {a: legacy_row(name, cfg, a) for a in legacy}
    idle = (leg['idle'][0][0], leg['idle'][0][2]) if 'idle' in leg else (rows['idle'][0][0], scale['idle'])
    tpl = head_template(*idle)
    sure = {}
    for anim, fr in leg.items():
        if anim in ('idle', 'walk'): continue
        rows[anim] = [(rgba, ax) for rgba, ax, s in fr]; scale[anim] = fr[0][2]
        if anim in ('hit', 'ko'): rows[anim] = despark_row(rows[anim])
    for anim, refs in HEAD_REFS.items():
        if anim not in rows: continue
        got = [head_scale(rows[anim][i][0], tpl, scale[anim]) for i in refs if i < len(rows[anim])]
        ok = [s for v, s in got if v >= 0.6]
        if ok: sure[anim] = float(np.median(ok))
    base = [sure[a] for a in ('punch', 'kick', 'jump', 'jumpkick', 'hit') if a in sure]
    for anim in HEAD_REFS:
        if anim in rows:
            scale[anim] = sure.get(anim, float(np.median(base)) if base else scale[anim])
    if 'cblock' in rows: scale['cblock'] = scale['crouch']
    if 'ko' in rows: scale['ko'] = scale['hit']
    out = {a: [(rgba, ax, round(float(scale[a]), 3)) for rgba, ax in fr] for a, fr in rows.items()}
    for a in ('idle', 'walk'):
        if a in leg: out[a] = leg[a]
    if CHECK:
        check_rows(name, out, tpl)
    print(name, 'por cabeza:', sorted(sure))
    print(name, 'escalas', {a: round(float(s), 2) for a, s in scale.items()})
    return out, real

CHECK = '--check' in sys.argv

def _mean_rgb(rgba):
    a = rgba[..., 3] > 0
    return rgba[..., :3][a].astype(float).mean(0)

def check_rows(name, rows, tpl):
    """Avisos de coherencia (python tools/extract_sprites.py --check): lo que una IA de imágenes suele hacer
    mal dentro de una fila. Cabeza de otro tamaño (o irreconocible), ropa de otro color medio y frames
    repetidos de más."""
    ref = _mean_rgb(rows['idle'][0][0])
    for anim, fr in rows.items():
        if anim in ('ko',): continue
        for i, (rgba, ax, s) in enumerate(fr):
            d = float(np.abs(_mean_rgb(rgba) - ref).sum())
            if d > 75:
                print(f'CHECK {name}/{anim}_{i}: color medio muy distinto del reposo ({d:.0f})')
        if anim in HEAD_REFS:
            # solo en los frames de guardia (en una patada la cabeza se inclina y no se reconoce, y es normal)
            for i in HEAD_REFS[anim]:
                if i >= len(fr): continue
                rgba, ax, s = fr[i]
                v, hs = head_scale(rgba, tpl, s, (0.86, 1.16))
                if v < 0.5:
                    print(f'CHECK {name}/{anim}_{i}: no se reconoce la cabeza del reposo (parecido {v:.2f})')
                elif abs(hs / s - 1) > 0.1:
                    print(f'CHECK {name}/{anim}_{i}: la cabeza sale un {abs(hs / s - 1) * 100:.0f} % más {"grande" if hs < s else "pequeña"}')
        uniq = len({id(f[0]) for f in fr})
        if len(fr) >= 6 and uniq <= len(fr) // 2:
            print(f'CHECK {name}/{anim}: solo {uniq} dibujos distintos para {len(fr)} frames')

def despark(rgba):
    """Quita la chispa de impacto que traen dibujada las filas de golpe (el juego ya pinta la suya): manchas
    amarillas muy saturadas con centro blanco. El amarillo de la ropa no tiene ese centro blanco."""
    r, g, b, a = [rgba[..., i].astype(int) for i in range(4)]
    yellow = (a > 0) & (r > 200) & (g > 160) & (b < 150) & (r - b > 90)
    white = (a > 0) & (np.minimum(np.minimum(r, g), b) > 215)
    lab, n = ndi.label(ndi.binary_dilation(yellow, iterations=2))
    kill = np.zeros_like(yellow)
    for j in range(1, n + 1):
        comp = lab == j
        if (comp & yellow).sum() >= 6 and (comp & white).any():
            # la mancha entera con su halo (los píxeles anaranjados del borde también son de la chispa)
            halo = ndi.binary_dilation(comp, iterations=2)
            kill |= halo & ((r + g > 260) | (r - b > 80))
    if kill.any():
        rgba = rgba.copy()
        keep = (rgba[..., 3] > 0) & ~kill
        # lo que la chispa tapaba dentro del cuerpo se rellena con el color del píxel bueno más cercano;
        # lo que sobresale del cuerpo pasa a transparente
        hull = ndi.binary_fill_holes(ndi.binary_closing(keep, iterations=4)) & (rgba[..., 3] > 0)
        inside = kill & hull
        _, (iy, ix) = ndi.distance_transform_edt(~keep, return_indices=True)
        rgba[inside] = rgba[iy[inside], ix[inside]]
        rgba[kill & ~hull] = 0
        # quitar lo que quede suelto (rayos de la chispa separados del cuerpo)
        lab2, n2 = ndi.label(rgba[..., 3] > 0)
        if n2 > 1:
            area = ndi.sum(rgba[..., 3] > 0, lab2, range(1, n2 + 1))
            rgba[np.isin(lab2, [i + 1 for i in range(n2) if area[i] < 40])] = 0
        return rgba, int(inside.sum())
    return rgba, 0

def despark_row(fr):
    """Quita la chispa de toda una fila. Si la chispa tapaba mucho del cuerpo (la cara, casi siempre), el
    relleno se notaría: ese frame se sustituye por el frame limpio más cercano de la misma fila."""
    out = [(despark(rgba), ax) for rgba, ax in fr]
    clean = [i for i, ((_, inside), _) in enumerate(out) if inside <= 30]
    res = []
    for i, ((rgba, inside), ax) in enumerate(out):
        if inside > 30 and clean:
            j = min(clean, key=lambda c: (abs(c - i), -c))
            res.append(res[j] if j < i else (out[j][0][0], out[j][1]))
        else:
            res.append((rgba, ax))
    return res

def recolor(rgba, ramp, region, frac):
    """Pinta con la rampa de colores 'ramp' (de un frame bueno) los grises oscuros de una zona del frame:
    sirve para la prenda que la IA cambió de color en algunas filas (el pantalón del Heredero)."""
    rgba = rgba.copy()
    h, w = rgba.shape[:2]
    c = rgba[..., :3].astype(int)
    mx, mn = c.max(2), c.min(2); lum = c.mean(2)
    zone = np.zeros((h, w), bool)
    if region == 'bottom': zone[int(h * frac):] = True
    else: zone[:, int(w * frac):] = True
    grey = zone & (rgba[..., 3] > 0) & (mx - mn < 28) & (lum > 26) & (lum < 150)
    if grey.any():
        lo, hi = lum[grey].min(), lum[grey].max()
        k = np.clip((lum[grey] - lo) / max(1, hi - lo), 0, 1)
        idx = np.clip((k * (len(ramp) - 1)).round().astype(int), 0, len(ramp) - 1)
        rgba[grey, :3] = ramp[idx]
    return rgba

def color_ramp(rgba, sel):
    """Rampa de 16 tonos (de oscuro a claro) de los píxeles de rgba que cumplen sel(r, g, b)."""
    c = rgba[..., :3].astype(int); a = rgba[..., 3] > 0
    m = a & sel(c[..., 0], c[..., 1], c[..., 2])
    px = c[m]; lum = px.mean(1); order = np.argsort(lum)
    chunks = np.array_split(px[order], 16)
    return np.array([ch.mean(0) for ch in chunks if len(ch)]).astype(np.uint8)

def legacy_row(name, cfg, anim):
    src, y0, y1, x0, x1, n, scale = cfg['rows'][anim]
    im, mode = load(src)
    cut = cut_frames(im[y0:y1, x0:x1], mode, n, f'{name}/{anim}')
    order = cfg.get('order', {}).get(anim, range(len(cut)))
    return [(cut[i][0], cut[i][1], scale) for i in order]

def _resize(rgba, k):
    im = Image.fromarray(rgba, 'RGBA')
    return np.array(im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.NEAREST))

def compose(base, top, cut_base=0.5, cut_top=0.52):
    """Frame nuevo con trozos de otros dos del mismo luchador: las piernas de 'base' (de su cintura para
    abajo) y el tronco y los brazos de 'top' (de su cintura para arriba), con las cinturas a la misma altura y
    el centro del cuerpo alineado. base y top: (rgba, ancla_x, escala); el resultado va a la escala de base."""
    (b, bax, bs), (t, tax, ts) = base, top
    t = _resize(t, ts / bs); tax = tax * ts / bs
    hb, wb = b.shape[:2]; ht, wt = t.shape[:2]
    yb, yt = int(hb * cut_base), int(ht * cut_top)
    legs, torso = b[yb:], t[:yt]
    # lienzo: el tronco encima de la cintura de las piernas, alineando las anclas
    left = int(round(min(0, bax - tax)))  # desplazamiento del tronco respecto a las piernas (en x)
    x_t = int(round(bax - tax)) - left; x_b = -left
    W = max(x_b + wb, x_t + wt); H = yt + (hb - yb)
    out = np.zeros((H, W, 4), np.uint8)
    out[yt:, x_b:x_b + wb] = legs
    # el tronco tapa a las piernas donde se solapan (unos píxeles por debajo de la cintura para coserlos)
    seam = min(6, hb - yb)
    t2 = t[:min(ht, yt + seam)]
    region = out[:t2.shape[0], x_t:x_t + wt]
    m = t2[..., 3] > 0
    region[m] = t2[m]
    ys, xs = np.where(out[..., 3] > 0)
    out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return out, bax + x_b - xs.min() + (0), bs

# Dónde se corta la pose agachada para el puño agachado (fracción de su altura): más abajo si sus puños quedan
# por debajo de la cintura y se verían repetidos.
CPUNCH_CUT = {'tiza': 0.64}

def add_crouch_punch(name, rows):
    """Puño agachado compuesto: piernas del agachado (o del despegue del salto) + brazo del puñetazo."""
    base = rows['crouch'][0] if 'crouch' in rows else rows['jump'][0]
    p = rows['punch']
    cut = CPUNCH_CUT.get(name, 0.5)
    guard = compose(base, p[0], cut, 0.5)
    hit1 = compose(base, p[1], cut, 0.5)
    hit2 = compose(base, p[3] if len(p) > 3 else p[-1], cut, 0.5)
    rows['cpunch'] = [guard, hit1, hit2, hit2, hit1, guard]

# Parches a mano para defectos sueltos (un resto de rótulo, una mancha): tools/sprite_patches.json, que se
# aplica en cada regeneración. Formato: {"<luchador>": {"<anim>_<n>": [op, ...]}}, con op =
#   {"clear": [x, y, w, h]}               borra un rectángulo (coordenadas del frame recortado, sin escalar)
#   {"copy": "<anim>_<n>"}                usa otro frame del mismo luchador en su lugar
PATCHES_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sprite_patches.json')

def apply_patches(name, rows):
    if not os.path.exists(PATCHES_FILE): return
    patches = json.load(open(PATCHES_FILE)).get(name, {})
    for key, ops in patches.items():
        anim, _, i = key.rpartition('_'); i = int(i)
        if anim not in rows or i >= len(rows[anim]): print(f'WARN parche {name}/{key}: no existe'); continue
        rgba, ax, s = rows[anim][i]
        for op in ops:
            if 'copy' in op:
                a2, _, j = op['copy'].rpartition('_'); rgba, ax, s = rows[a2][int(j)]
            if 'clear' in op:
                x, y, w, h = op['clear']; rgba = rgba.copy(); rgba[y:y + h, x:x + w] = 0
        rows[anim] = rows[anim][:i] + [(rgba, ax, s)] + rows[anim][i + 1:]

def extract(name, cfg, contact_dir=None):
    meta = {'frames': {}, 'anims': {}}
    if name in V2 and name not in ORIGINAL:
        rows, real = v2_rows(name, cfg, V2[name], contact_dir)
    else:
        rows, real = {anim: legacy_row(name, cfg, anim) for anim in cfg['rows']}, []
    add_crouch_punch(name, rows)
    apply_patches(name, rows)
    rows = {a: rows[a] for a in COUNTS if a in rows}
    # cada dibujo se guarda una vez; los frames repetidos apuntan al mismo recorte
    uniq, frame_ref = [], {}
    for anim, fr in rows.items():
        names = []
        for fi, (rgba, ax, scale) in enumerate(fr):
            k = next((i for i, u in enumerate(uniq) if u[0] is rgba), None)
            if k is None: uniq.append((rgba, ax, scale)); k = len(uniq) - 1
            frame_ref[f'{anim}_{fi}'] = k
            names.append(f'{anim}_{fi}')
        meta['anims'][anim] = names
    for anim, (base, idx) in FALLBACK.items():
        if anim not in rows:
            for fi, bi in enumerate(idx): frame_ref[f'{anim}_{fi}'] = frame_ref[f'{base}_{bi}']
            meta['anims'][anim] = [f'{anim}_{fi}' for fi in range(len(idx))]
    meta['real'] = real
    W = 1024; x = y = rowh = 0; pos = []
    for rgba, ax, scale in uniq:
        h, w = rgba.shape[:2]
        if x + w + 2 > W: x = 0; y += rowh + 2; rowh = 0
        pos.append((x, y)); x += w + 2; rowh = max(rowh, h)
    atlas = Image.new('RGBA', (W, y + rowh), (0, 0, 0, 0))
    for (rgba, ax, scale), (px, py) in zip(uniq, pos):
        atlas.paste(Image.fromarray(rgba, 'RGBA'), (px, py))
    for fname, k in frame_ref.items():
        rgba, ax, scale = uniq[k]; px, py = pos[k]; h, w = rgba.shape[:2]
        meta['frames'][fname] = {'x': px, 'y': py, 'w': w, 'h': h, 'ax': round(ax, 1), 's': scale}
    out = f'public/assets/fighters/{name}'
    # PNG de paleta (256 colores, sin tramado): el pixel art pierde poco y el archivo pesa ~4 veces menos.
    # La transparencia es de todo o nada, así que la paleta no la altera.
    atlas.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(f'{out}/atlas.png', optimize=True)
    json.dump(meta, open(f'{out}/atlas.json', 'w'))
    # retrato con fondo transparente
    src, px0, py0, px1, py1 = cfg['portrait']
    im, mode = load(src)
    reg = im[py0:py1, px0:px1]
    alpha = np.where(green(reg, mode), 0, 255).astype(np.uint8) if mode in ('chroma', 'pure', 'strict') else np.full(reg.shape[:2], 255, np.uint8)
    reg = reg.copy()
    if mode == 'pure':
        despill(reg, alpha > 0)
    elif mode == 'strict':
        edge_despill(reg, alpha > 0)
    rgb = reg.astype(np.uint8); rgb[alpha == 0] = 0
    Image.fromarray(np.dstack([rgb, alpha]), 'RGBA').save(f'{out}/portrait.webp', quality=90, alpha_quality=100, method=6)
    if contact_dir:
        shown = [a for a in COUNTS if a in rows]
        cs = Image.new('RGB', (1300, len(shown) * 190), (150, 40, 150))
        for ri, anim in enumerate(shown):
            for ci, fname in enumerate(meta['anims'][anim]):
                f = meta['frames'][fname]
                spr = atlas.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']))
                s = f['s']
                spr = spr.resize((round(f['w'] * s), round(f['h'] * s)), Image.NEAREST)
                cx = 90 + ci * 155; gy = ri * 190 + 180
                cs.paste(spr, (round(cx - f['ax'] * s), gy - spr.size[1]), spr)
        cs.save(f'{contact_dir}/contact_{name}.png')
    print(name, 'atlas', atlas.size, len(uniq), 'dibujos', len(frame_ref), 'frames', 'propias:', real)

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    cd = args[0] if args else None
    for n, c in FIGHTERS.items():
        extract(n, c, cd)
    # Escenarios. El juego dibuja la parte inferior de la imagen a 720 px de ancho, así que el
    # recorte decide qué queda a la vista: la Plaza pierde el HUD pintado en la lámina y la Caleta
    # pierde arena del primer plano para que la cúpula del balneario entre en pantalla.
    import os
    STAGES = {
        'plaza': ('assets/bg-plaza-flores.webp', (0, 0, 1536, 872)),
        'caleta': ('assets/bg-caleta.webp', (0, 40, 1535, 912)),
        # Los pies quedan ~60 px (de imagen) sobre el borde inferior del recorte.
        'candelaria': ('assets/bg-candelaria.webp', (0, 0, 1672, 925)),
        'falla': ('assets/bg-plazafalla.webp', (0, 40, 1536, 912)),
        'santamaria': ('assets/bg-santamaria.webp', (0, 68, 1536, 940)),
        'rinconada': ('assets/bg-san-jose-de-la-rinconada.webp', (0, 0, 1672, 925)),
        'zonafranca': ('assets/bg-zona-franca-cadiz.webp', (0, 0, 1672, 925)),
        'tiza': ('assets/bg-plaza-tio-de-la-tiza.webp', (0, 110, 1536, 982)),
    }
    for sid, (path, box) in STAGES.items():
        os.makedirs(f'public/assets/stages/{sid}', exist_ok=True)
        bg = Image.open(path).convert('RGB').crop(box)
        # el juego dibuja el escenario a 1440 px de ancho (720 lógicos x escala 2): más ancho solo pesa
        w = min(1440, bg.width); bg = bg.resize((w, round(bg.height * w / bg.width)), Image.LANCZOS)
        bg.save(f'public/assets/stages/{sid}/bg.webp', quality=82, method=6)
        print('bg', sid, bg.size)
