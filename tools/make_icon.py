"""Builds the Shadow Akhara app icon from the game's own pixel art: dusk sky, mountains, the moon,
red-earth ground, and the player squaring up to the Stage 1 rival. Composed at native pixel size,
then scaled up with hard edges."""
import sys
from PIL import Image, ImageDraw

# The Unity project, next to this repo, holds the art.
ART = "../ShadowAkharaUnity/Assets"
MOON = (255, 245, 220, 255)
NIGHT = (46, 31, 51, 255)
EARTH = (184, 80, 58, 255)
EARTH_DARK = (140, 58, 44, 255)
GOLD = (255, 200, 87, 255)
OUTLINE = (242, 162, 122, 255)
# Rows of each 160 px background layer to show: the sky from its top, the mountains lower down.
SKY_TOP = 10
HILLS_TOP = 58


def frame(who, pose, index=0):
    sheet = Image.open(f'{ART}/V2/Art/Fighters/{who}/{pose}.png').convert('RGBA')
    return sheet.crop((index * 126, 0, index * 126 + 126, 126))


def compose(size, ground, moon, player_pose, rival_pose, gap, out, final):
    canvas = Image.new('RGBA', (size, size), NIGHT)
    # The background layers are 160 px tall. Their lower part (mountains and trees) sits above the ground line.
    for layer, top in [('Sky', SKY_TOP), ('FarMountain', HILLS_TOP), ('Mountains', HILLS_TOP)]:
        img = Image.open(f'{ART}/Art/Background/{layer}.png').convert('RGBA')
        x0 = (img.width - size) // 2
        piece = img.crop((x0, top, x0 + size, top + size))
        canvas.alpha_composite(piece)
        if layer == 'Sky':
            d = ImageDraw.Draw(canvas)
            cx, cy, r = moon
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=MOON)
    d = ImageDraw.Draw(canvas)
    d.rectangle((0, ground, size, size), fill=EARTH)
    d.rectangle((0, ground, size, ground), fill=EARTH_DARK)
    d.rectangle((0, ground + 9, size, size), fill=EARTH_DARK)
    # Feet are at y 82 in each 126 px frame; the bodies span about x 47-90 facing right.
    player = frame('Player', player_pose)
    rival = frame('Rival', rival_pose).transpose(Image.FLIP_LEFT_RIGHT)
    mid = size // 2
    fighters = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    fighters.alpha_composite(player, (mid - 90 + gap // 2 + 4, ground - 82 + 1))
    fighters.alpha_composite(rival, (mid - 36 - gap // 2 - 4, ground - 82 + 1))
    # A one-pixel warm outline, so dark clothes stand out against the dark hills at small sizes.
    alpha = fighters.getchannel('A').point(lambda a: 255 if a > 0 else 0)
    grown = Image.new('L', (size, size), 0)
    for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        shifted = Image.new('L', (size, size), 0)
        shifted.paste(alpha, (dx, dy))
        grown = Image.composite(shifted, grown, shifted)
    outline = Image.new('RGBA', (size, size), OUTLINE)
    canvas.paste(outline, (0, 0), grown)
    canvas.alpha_composite(fighters)
    big = canvas.resize((final, final), Image.NEAREST)
    big.save(out)


out = sys.argv[1] if len(sys.argv) > 1 else "public/icon.png"
compose(80, 64, (40, 25, 17), 'High', 'Thrust', -2, out, 1024)
