# Gera a arte do instalador (pasta build/) a partir dos assets do jogo:
#   build/icon.ico                 ícone do app, do instalador e do desinstalador (16 a 256 px)
#   build/installerSidebar.bmp     imagem da esquerda nas telas de boas-vindas e de conclusão (164x314)
#   build/uninstallerSidebar.bmp   a mesma coisa no desinstalador (versão de noite)
#   build/installerHeader.bmp      faixa do topo nas outras telas do assistente (150x57)
#
# Uso (precisa de Pillow, fonttools e brotli: pip install pillow fonttools brotli):
#   python tools/arte-instalador.py
# Tudo em pixel art: desenha em meia resolução e amplia 2x sem suavizar, como a faixa do jogo.

import io
import os

from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
A = lambda *p: os.path.join(ROOT, 'assets', *p)
OUT = os.path.join(ROOT, 'build')
os.makedirs(OUT, exist_ok=True)


def font(name, size):
    """Fonte do jogo (woff2) convertida pra TTF em memória."""
    f = TTFont(A('fonts', name))
    f.flavor = None
    buf = io.BytesIO()
    f.save(buf)
    buf.seek(0)
    return ImageFont.truetype(buf, size)


def icon_grid():
    """O ícone do app é uma pixel art 12x12 ampliada: lê o centro de cada célula."""
    im = Image.open(A('icon.png')).convert('RGBA')
    n, cell = 12, im.width / 12
    g = Image.new('RGBA', (n, n))
    for y in range(n):
        for x in range(n):
            g.putpixel((x, y), im.getpixel((int((x + 0.5) * cell), int((y + 0.5) * cell))))
    return g


def tile_x(dst, tile, y):
    for x in range(0, dst.width, tile.width):
        dst.alpha_composite(tile, (x, y))


def shift(im, mul):
    """Escurece/azula a imagem (versão de noite)."""
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            px[x, y] = (int(r * mul[0]), int(g * mul[1]), int(b * mul[2]), a)
    return im


def sidebar(night=False):
    W, H = 82, 157  # meia resolução (vira 164x314)
    im = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(im)
    top, bottom = ((44, 52, 92), (92, 70, 110)) if night else ((194, 112, 120), (217, 132, 114))
    for y in range(H):  # céu em faixas de 1 pixel de arte, como o pôr do sol da faixa
        k = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * k) for i in range(3)) + (255,))
    if night:  # estrelinhas
        for x, y in [(8, 10), (30, 6), (60, 14), (72, 30), (16, 34), (50, 40), (40, 22), (66, 52)]:
            d.point((x, y), fill=(240, 236, 210, 255))
    bush = Image.open(A('b', 'arbustos.png')).convert('RGBA')
    ground = Image.open(A('b', 'chao.png')).convert('RGBA')
    if night:
        bush, ground = shift(bush.copy(), (0.55, 0.6, 0.9)), shift(ground.copy(), (0.55, 0.6, 0.9))
    tile_x(im, bush, H - 32 - 14)
    tile_x(im, ground, H - 32)
    # ícone do app (12x12 em 3x) e uma moeda/ovo enfeitando
    ic = icon_grid().resize((36, 36), Image.NEAREST)
    im.alpha_composite(ic, ((W - 36) // 2, 26))
    im = im.resize((W * 2, H * 2), Image.NEAREST)  # 1 pixel de arte = 2 px
    d = ImageDraw.Draw(im)
    title = font('silkscreen-latin-700.woff2', 16)
    small = font('pixelify-sans-latin-500.woff2', 15)
    def centered(text, y, f, fill):
        w = d.textlength(text, font=f)
        x = (im.width - w) / 2
        d.text((x + 2, y + 2), text, font=f, fill=(26, 20, 24, 255))  # sombra de 1 pixel de arte
        d.text((x, y), text, font=f, fill=fill)
    centered('TASKMON', 140, title, (234, 217, 176, 255))
    centered('Até logo!' if night else 'Idle de criaturas', 164, small, (248, 240, 220, 255))
    return im.convert('RGB')


def header():
    W, H = 150, 57
    im = Image.new('RGBA', (W, H), (255, 255, 255, 255))  # fundo branco, como o resto do assistente
    ic = icon_grid().resize((36, 36), Image.NEAREST)
    im.alpha_composite(ic, (W - 36 - 10, (H - 36) // 2))
    d = ImageDraw.Draw(im)
    d.rectangle([0, H - 4, W, H - 1], fill=(224, 160, 64, 255))  # faixa dourada embaixo
    return im.convert('RGB')


def ico():
    grid = icon_grid()
    sizes = [16, 24, 32, 48, 64, 128, 256]
    big = Image.new('RGBA', (256, 256))
    # 12 não divide 256: amplia pra 252 (21x) e centraliza, pra não borrar
    big.alpha_composite(grid.resize((252, 252), Image.NEAREST), (2, 2))
    big.save(os.path.join(OUT, 'icon.ico'), sizes=[(s, s) for s in sizes])


sidebar().save(os.path.join(OUT, 'installerSidebar.bmp'))
sidebar(night=True).save(os.path.join(OUT, 'uninstallerSidebar.bmp'))
header().save(os.path.join(OUT, 'installerHeader.bmp'))
ico()
print('arte gerada em', os.path.relpath(OUT, ROOT))
