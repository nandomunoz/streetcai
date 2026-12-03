"""Compara en movimiento la lámina original y la v2 de un luchador, para decidir qué filas se quedan.
Uso: python tools/compare_sprites.py [id ...]        (sin ids: todos los que tienen lámina v2)
Saca documentacion/comparar/<id>.webp (animado): a la izquierda la original, a la derecha lo que hay ahora en
el atlas del juego. Cada fila es una animación en bucle, a su tamaño de juego y con los pies en la misma línea.
documentacion/ está fuera del repo. Requiere: pillow, numpy, scipy (tools/requirements.txt).
"""
import json, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import extract_sprites as ex

ANIMS = ['idle', 'walk', 'crouch', 'punch', 'hpunch', 'kick', 'jump', 'jumpkick', 'special', 'hit', 'ko', 'victory', 'intro']
ROW_H, COL_W, TICKS = 175, 520, 24

def scaled(rgba_img, s):
    return rgba_img.resize((max(1, round(rgba_img.width * s)), max(1, round(rgba_img.height * s))), Image.NEAREST)

def original_rows(fid):
    cfg = ex.FIGHTERS[fid]
    rows = {}
    for anim in cfg['rows']:
        rows[anim] = [(scaled(Image.fromarray(rgba, 'RGBA'), s), ax * s) for rgba, ax, s in ex.legacy_row(fid, cfg, anim)]
    return rows

def current_rows(fid):
    meta = json.load(open(f'public/assets/fighters/{fid}/atlas.json'))
    atlas = Image.open(f'public/assets/fighters/{fid}/atlas.png').convert('RGBA')
    rows = {}
    for anim, names in meta['anims'].items():
        fr = []
        for n in names:
            f = meta['frames'][n]
            spr = atlas.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']))
            fr.append((scaled(spr, f['s']), f['ax'] * f['s']))
        rows[anim] = fr
    return rows, set(meta.get('real', []))

def compare(fid, out_dir):
    left, (right, real) = original_rows(fid), current_rows(fid)
    anims = [a for a in ANIMS if a in left or a in right]
    W, H = COL_W * 2 + 120, ROW_H * len(anims) + 30
    frames = []
    for t in range(TICKS):
        im = Image.new('RGB', (W, H), (40, 44, 60))
        d = ImageDraw.Draw(im)
        d.text((130, 8), 'ORIGINAL', fill=(255, 216, 0)); d.text((130 + COL_W, 8), 'AHORA (v2)', fill=(255, 216, 0))
        for ri, anim in enumerate(anims):
            gy = 30 + (ri + 1) * ROW_H - 12
            d.line((0, gy, W, gy), fill=(70, 76, 96))
            tag = anim + (' *' if anim in real else '')
            d.text((8, gy - ROW_H // 2), tag, fill=(230, 230, 230))
            for ci, rows in enumerate((left, right)):
                fr = rows.get(anim)
                if not fr: continue
                spr, ax = fr[t % len(fr)]
                cx = 120 + ci * COL_W + COL_W // 2
                im.paste(spr, (round(cx - ax), gy - spr.height), spr)
        frames.append(im)
    os.makedirs(out_dir, exist_ok=True)
    path = f'{out_dir}/{fid}.webp'
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=130, loop=0, lossless=True)
    print(path, '(* = animación con dibujo propio en la lámina v2)')

if __name__ == '__main__':
    ids = sys.argv[1:] or [f for f in ex.V2 if f not in ex.ORIGINAL]
    for fid in ids:
        compare(fid, 'documentacion/comparar')
