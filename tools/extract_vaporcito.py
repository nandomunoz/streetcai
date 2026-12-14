"""Vaporcito de la fase de bonus: lámina de Gemini (4 filas, 17 fotogramas sobre verde) -> tira de sprites.

Uso: python3 tools/extract_vaporcito.py [lamina] [salida]
Solo necesita Pillow. Corta cada fila por el mínimo de columnas cerca de los cortes previstos, quita el verde,
alinea todos los fotogramas por la proa (izquierda) y la línea de agua (abajo) y los pone en celdas iguales.
"""
import sys
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'assets/bruto-sprite/vaporcito.png'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'public/assets/ui/vaporcito.webp'
SCALE = 0.85
# filas (y0, y1) y cortes aproximados entre fotogramas de cada fila
ROWS = [((25, 265), [348, 667, 971, 1265]),
        ((322, 548), [330, 668, 1020]),
        ((578, 778), [342, 697, 1066]),
        ((782, 990), [370, 742, 1100])]

im = Image.open(SRC).convert('RGB')
W, H = im.size
px = im.load()

def is_green(r, g, b):
    return g > r + 30 and g > b + 30

def frame(x0, x1, y0, y1):
    """Recorte sin verde (RGBA) y su caja útil (columnas/filas con algo de contenido)."""
    out = Image.new('RGBA', (x1 - x0, y1 - y0))
    o = out.load()
    cols = [0] * (x1 - x0); rows = [0] * (y1 - y0)
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b = px[x, y]
            if is_green(r, g, b):
                continue
            m = max(r, b)
            if g > m:  # quitar el reflejo verde de los bordes
                g = m
            o[x - x0, y - y0] = (r, g, b, 255)
            cols[x - x0] += 1; rows[y - y0] += 1
    left = next(i for i, v in enumerate(cols) if v > 8)
    right = len(cols) - next(i for i, v in enumerate(reversed(cols)) if v > 0)
    top = next(i for i, v in enumerate(rows) if v > 0)
    bottom = len(rows) - next(i for i, v in enumerate(reversed(rows)) if v > 8)
    return out, left, right, top, bottom

def cut_near(y0, y1, guess, span=25):
    best = None
    for x in range(max(0, guess - span), min(W, guess + span)):
        v = sum(1 for y in range(y0, y1) if not is_green(*px[x, y]))
        if best is None or v < best[0]:
            best = (v, x)
    return best[1]

frames = []
for (y0, y1), guesses in ROWS:
    cuts = [0] + [cut_near(y0, y1, g) for g in guesses] + [W]
    for a, b in zip(cuts, cuts[1:]):
        frames.append(frame(a, b, y0, y1))

# celda común: a la derecha de la proa y por encima del agua cabe el mayor de todos
cw = max(r - l for _, l, r, _, _ in frames)
up = max(b - t for _, _, _, t, b in frames)
down = max(img.height - b for img, _, _, _, b in frames)
down = min(down, 6)
ch = up + down
fw, fh = round(cw * SCALE), round(ch * SCALE)
strip = Image.new('RGBA', (fw * len(frames), fh))
for i, (img, l, r, t, b) in enumerate(frames):
    cell = Image.new('RGBA', (cw, ch))
    cell.paste(img.crop((l, b - up, l + cw, b + down)), (0, 0))
    strip.paste(cell.resize((fw, fh), Image.LANCZOS), (i * fw, 0))
strip.save(OUT, lossless=True)
body = frames[0][2] - frames[0][1]
print(f'{len(frames)} fotogramas de {fw}x{fh} (agua a {round(up * SCALE)} px de arriba, '
      f'casco intacto de {round(body * SCALE)} px desde la proa) -> {OUT}')
