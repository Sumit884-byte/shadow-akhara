"""Shadow Akhara v2 trailer: narrated, captioned, 170 s, with real gameplay footage and arena music.

    python video/make_video.py --preview <dir>   # stills to check layout
    python video/make_video.py                   # -> demo/shadow-akhara-v2-narrated-170s.mp4

FOOTAGE is a folder of screenshots plus timeline.json ({frames: [{file, t}], marks: [{name, t}]}), recorded from
the v2 web build. Times below are seconds from the first frame of that recording.
"""
import json
import os
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from bisect import bisect_left  # noqa: E402
from PIL import Image  # noqa: E402

import narrated_video as nv  # noqa: E402
from narrated_video import (S, Scene, appear, bg, count, heading, icon, main, panel, pill, ptxt, stat_tile,  # noqa: E402
                            theme, txt)

ROOT = Path(__file__).resolve().parent.parent
FOOTAGE = Path(os.environ.get("FOOTAGE", "footage"))
OUT = ROOT / "demo" / "shadow-akhara-v2-narrated-170s.mp4"
# "Colossal Boss Battle Theme" (looped version, with choir) by Matthew Pablo, CC-BY 3.0:
# https://opengameart.org/content/colossal-boss-battle-theme. Credit is shown on the closing card.
MUSIC = Path(__file__).resolve().parent / "music" / "colossal-boss-battle-theme-loop.flac"
MUSIC_CREDIT = ("Music: \"Colossal Boss Battle Theme\" by Matthew Pablo (matthewpablo.com), CC-BY 3.0, "
                "looped and mixed under the narration")
TARGET = 170

# The game's own palette: dusk purple, warm gold, coral.
theme.DARK_TOP, theme.DARK_BOTTOM, theme.DARK_MUTED = "#140c1c", "#3b2347", "#cdb8d6"
theme.CAPTION_BG = "#1a1024"
GOLD, CORAL, SKY, LEAF = "#ffc857", "#ff8a78", "#93c5fd", "#86efac"
nv.ICONS.update({"swords": "\uf0e7", "shield": "", "trophy": "", "fire": "",
                 "calendar": "", "hand": "", "users": "", "reddit": "\uf04b",
                 "weight": "\uf5cd", "star": "", "fist": "", "mountain": ""})

# ------------------------------------------------------------------------------------------- footage
_tl = json.loads((FOOTAGE / "timeline.json").read_text())
_t0 = _tl["frames"][0]["t"]
_times = [fr["t"] - _t0 for fr in _tl["frames"]]
_files = [fr["file"] for fr in _tl["frames"]]


@lru_cache(maxsize=64)
def _img(name):
    return np.asarray(Image.open(FOOTAGE / "frames" / name).convert("RGB"))


def frame_at(sec):
    j = min(max(bisect_left(_times, sec), 0), len(_times) - 1)
    return _img(_files[j])


def clip_time(segments, t):
    """Source time for t seconds into a scene that plays `segments` [(a, b), ...] back to back, looping."""
    total = sum(b - a for a, b in segments)
    t %= total
    for a, b in segments:
        if t < b - a:
            return a + t
        t -= b - a
    return segments[-1][1]


def video(fig, rect, segments, k=None):
    """Gameplay in a rounded frame. rect = (x, y, w); height follows 16:9."""
    x, y, w = rect
    h = w * 1920 / 1080 * 9 / 16  # 16:9 in figure units
    p = appear(k)
    if p <= 0:
        return
    panel(fig, (x - 0.006, y - 0.01, w + 0.012, h + 0.02), glass=True, k=k)
    ax = fig.add_axes([x, y - 0.02 * (1 - p), w, h])
    ax.set_axis_off()
    ax.imshow(frame_at(clip_time(segments, nv.ctx.t_scene)), aspect="auto", alpha=p, interpolation="bilinear")


def stage_card(fig, num, arena, rival, color, points):
    """Right-hand column: stage, arena, rival, then one point per narration line."""
    ax = panel(fig, (0.70, 0.52, 0.255, 0.24), glass=True, k=0)
    ptxt(ax, 0.08, 0.80, num, 15, "bold", color)
    ptxt(ax, 0.08, 0.55, arena, 25, "bold", theme.WHITE)
    ptxt(ax, 0.08, 0.24, rival, 18, "medium", theme.DARK_MUTED)
    for j, (k, ic, text) in enumerate(points):
        icon(fig, 0.715, 0.445 - j * 0.085, ic, 20, color, k=k)
        txt(fig, 0.74, 0.445 - j * 0.085, text, 20, "semibold", theme.WHITE, va="center", k=k)


GAME = (0.045, 0.14, 0.625)  # footage rect for gameplay scenes


def gameplay(kicker, title, segments, num, arena, rival, color, points):
    def draw(fig, i, f):
        bg(fig, "dark")
        heading(fig, kicker, title, dark=True)
        video(fig, GAME, segments)
        stage_card(fig, num, arena, rival, color, points)
    return draw


# ------------------------------------------------------------------------------------------- scenes
def sc_hook(fig, i, f):
    bg(fig, "dark")
    heading(fig, "Shadow Akhara  ·  v2", "One duel at a time", dark=True)
    stat_tile(fig, (0.06, 0.22, 0.27, 0.5), f"{count(0, 22):.0f}", "weapons from martial\narts around the world",
              "Unlock them by winning", GOLD, "swords", k=0, dark=True)
    stat_tile(fig, (0.365, 0.22, 0.27, 0.5), f"{count(1, 5):.0f}", "arenas and rivals,\neach with a style",
              "Red-Earth to the Torchlit Hall", CORAL, "fire", k=1, dark=True)
    stat_tile(fig, (0.67, 0.22, 0.27, 0.5), f"{count(2, 1):.0f}", "new fight every day,\nthe same for everyone",
              "Daily Special Fight", SKY, "calendar", k=2, dark=True)


def sc_title(fig, i, f):
    bg(fig, "dark")
    video(fig, (0.17, 0.25, 0.66), [(5.2, 13.2)])
    if i == 0:
        pill(fig, 0.5, 0.17, "Plays inside a Reddit post", GOLD, "reddit", 19, k=0, delay=0.4, ha="center", dark=True)
    else:
        pill(fig, 0.5, 0.17, "No shop  ·  no magic  ·  every weapon is won", CORAL, "trophy", 19, k=1,
             ha="center", dark=True)


def sc_rack(fig, i, f):
    bg(fig, "dark")
    heading(fig, "Choose what you carry", "Your loadout, your style", dark=True)
    video(fig, GAME, [(14.0, 25.0), (41.5, 44.5)])
    pts = [(0, "gauge", "Reach, speed, power"), (1, "weight", "A weight limit to manage"),
           (2, "trophy", "Win to unlock their weapon"), (2, "shield", "Carry more as you climb")]
    for j, (k, ic, text) in enumerate(pts):
        ax = panel(fig, (0.70, 0.62 - j * 0.13, 0.255, 0.105), glass=True, k=k, delay=0.15 * (j % 2))
        if ax is not None:
            nv.badge(ax, 0.14, 0.5, 0.3, GOLD, ic, 18, bg_alpha=0.2)
            ptxt(ax, 0.28, 0.5, text, 17, "semibold", theme.WHITE)


def sc_cleared(fig, i, f):
    bg(fig, "dark")
    heading(fig, "The ladder", "All five stages cleared", dark=True)
    video(fig, GAME, [(196.0, 200.6)])
    ax = panel(fig, (0.70, 0.40, 0.255, 0.36), glass=True, k=0, delay=0.3)
    ptxt(ax, 0.5, 0.72, "", 64, "icon", GOLD, ha="center")
    ptxt(ax, 0.5, 0.38, "5 / 5", 44, "extrabold", theme.WHITE, ha="center")
    ptxt(ax, 0.5, 0.18, "rivals beaten", 18, "medium", theme.DARK_MUTED, ha="center")


RULES = [("Classic", "Standard rules", SKY), ("Loose Grip", "Grip drains 1.5x", GOLD),
         ("Hard Hits", "Damage x1.3", CORAL), ("Short Bout", "Start at 60% health", LEAF)]


def sc_daily(fig, i, f):
    bg(fig, "dark")
    heading(fig, "New in v2", "The Daily Special Fight", dark=True)
    video(fig, GAME, [(203.6, 213.3)])
    ax = panel(fig, (0.70, 0.62, 0.255, 0.14), glass=True, k=1)
    if ax is not None:
        nv.badge(ax, 0.13, 0.5, 0.28, SKY, "users", 20, bg_alpha=0.2)
        ptxt(ax, 0.27, 0.62, "Same fight for everyone", 17, "semibold", theme.WHITE)
        ptxt(ax, 0.27, 0.34, "New at 00:00 UTC", 15, "regular", theme.DARK_MUTED)
    txt(fig, 0.70, 0.555, "TODAY'S SPECIAL RULE IS ONE OF", 13, "bold", GOLD, k=2)
    for j, (name, desc, c) in enumerate(RULES):
        ax = panel(fig, (0.70, 0.43 - j * 0.083, 0.255, 0.07), glass=True, k=2, delay=0.12 * j, accent=c)
        ptxt(ax, 0.08, 0.5, name, 16, "bold", c)
        ptxt(ax, 0.95, 0.5, desc, 14, "regular", theme.WHITE, ha="right")


def sc_dailyfight(fig, i, f):
    bg(fig, "dark")
    heading(fig, "Daily #3  ·  Classic", "Only wins count", dark=True)
    video(fig, GAME, [(213.9, 230.2)])
    ax = panel(fig, (0.70, 0.50, 0.255, 0.26), glass=True, k=0)
    if ax is not None:
        nv.badge(ax, 0.5, 0.72, 0.17, GOLD, "clock", 24, bg_alpha=0.2)
        ptxt(ax, 0.5, 0.40, f"0:{count(0, 9.3):04.1f}", 44, "extrabold", theme.WHITE, ha="center")
        ptxt(ax, 0.5, 0.15, "the clock is running", 16, "medium", theme.DARK_MUTED, ha="center")
    pill(fig, 0.70, 0.40, "Retry as often as you like", LEAF, "rotate", 17, k=1, dark=True)
    pill(fig, 0.70, 0.31, "Only your best time is kept", GOLD, "star", 17, k=1, delay=0.2, dark=True)


def sc_board(fig, i, f):
    bg(fig, "dark")
    heading(fig, "Leaderboard and streaks", "Come back tomorrow", dark=True)
    video(fig, GAME, [(236.6, 241.6)])
    ax = panel(fig, (0.70, 0.52, 0.255, 0.24), glass=True, k=0)
    if ax is not None:
        nv.badge(ax, 0.16, 0.66, 0.17, SKY, "chart", 22, bg_alpha=0.2)
        ptxt(ax, 0.32, 0.66, "Today's fastest", 19, "bold", theme.WHITE)
        ptxt(ax, 0.08, 0.30, "Saved to your\nReddit account", 16, "medium", theme.DARK_MUTED, linespacing=1.4)
    ax = panel(fig, (0.70, 0.24, 0.255, 0.24), glass=True, k=1)
    if ax is not None:
        nv.badge(ax, 0.16, 0.66, 0.17, CORAL, "fire", 22, bg_alpha=0.2)
        ptxt(ax, 0.32, 0.66, "Daily streak", 19, "bold", theme.WHITE)
        ptxt(ax, 0.08, 0.30, "Win every day to\nkeep it growing", 16, "medium", theme.DARK_MUTED, linespacing=1.4)


def sc_close(fig, i, f):
    bg(fig, "dark")
    video(fig, (0.24, 0.33, 0.52), [(246.6, 255.0)], k=None)
    txt(fig, 0.5, 0.235, "Break their Grip.  Snatch their weapon.  Win the bout.", 30, "bold", GOLD, ha="center",
        k=0, delay=0.3)
    pill(fig, 0.5, 0.155, "Play now on Reddit  ·  r/shadow_akhara_dev", theme.WHITE, None, 19, k=1,
         ha="center", dark=True)
    txt(fig, 0.5, 0.105, MUSIC_CREDIT, 12, "regular", theme.DARK_MUTED, ha="center")


SCENES = [
    Scene("hook", [
        S("Twenty-two weapons, drawn from martial arts around the world."),
        S("Five arenas, and five rivals, each with a fighting style of their own."),
        S("And one new fight, the same for everyone, every single day."),
    ], sc_hook),
    Scene("title", [
        S("This is Shadow Akhara: a pixel-art fighting game you play right inside a Reddit post."),
        S("There is no shop and no magic. Every weapon you own, you win in a fight."),
    ], sc_title, anim=True),
    Scene("rack", [
        S("Before each bout, choose what you carry. Every weapon has its own reach, speed and power."),
        S("And its own weight, so pick a loadout that suits the way you fight."),
        S("Win, and your rival's weapon unlocks. You can carry more as you climb."),
    ], sc_rack, anim=True),
    Scene("stage1", [
        S("Stage one. The Red-Earth Akhara, against Veeran."),
        S("Every clean hit shakes their grip. Break it, and their weapon flies out of their hands."),
    ], gameplay("Stage 1", "Red-Earth Akhara", [(29.5, 41.4)], "STAGE 1", "Red-Earth Akhara", "Rival: Veeran",
                GOLD, [(1, "hand", "Break their grip")]), anim=True),
    Scene("stage2", [
        S("Stage two. The Mallakhamb Grove, against Jian."),
        S("A dropped weapon is fair game. Snatch it up mid-fight, and turn it on its owner."),
    ], gameplay("Stage 2", "Mallakhamb Grove", [(48.0, 66.3)], "STAGE 2", "Mallakhamb Grove", "Rival: Jian",
                LEAF, [(1, "swords", "Snatch dropped weapons")]), anim=True),
    Scene("stage3", [
        S("Stage three. The Temple Bridge, in the rain, against Akane."),
        S("Time a parry, then punish. Kick, sweep, grab, and throw."),
    ], gameplay("Stage 3", "Temple Bridge", [(73.0, 87.1)], "STAGE 3", "Temple Bridge", "Rival: Akane",
                SKY, [(1, "shield", "Parry, then punish")]), anim=True),
    Scene("stage4", [
        S("Stage four. The Fort Ramparts, against Aldric."),
        S("Shadow Akhara reads how you fight. Win well, and the next rival gets tougher, from Easy all the way up "
          "to Merciless."),
        S("Every result grades you on time, hits, parries, disarms and accuracy."),
    ], gameplay("Stage 4", "Fort Ramparts", [(94.0, 114.0), (121.5, 137.3)], "STAGE 4", "Fort Ramparts",
                "Rival: Aldric", CORAL, [(1, "gauge", "Difficulty adapts"), (2, "star", "Graded results")]),
        anim=True),
    Scene("stage5", [
        S("And stage five. The Torchlit Hall. Home of the Grandmaster."),
        S("Lose your weapon here, and you fight on with bare hands: punches, kicks, knees and elbows."),
        S("Get close, pick it back up, and finish the job."),
    ], gameplay("Stage 5", "Torchlit Hall", [(173.5, 197.3)], "STAGE 5", "Torchlit Hall", "Rival: the Grandmaster",
                GOLD, [(1, "fist", "Fight on bare-handed"), (2, "swords", "Pick your weapon back up")]), anim=True),
    Scene("cleared", [
        S("Beat all five rivals, and the whole ladder is cleared."),
        S("Then go round again, with everything you've unlocked, at a tougher difficulty."),
    ], sc_cleared, anim=True),
    Scene("daily", [
        S("New in version two: the Daily Special Fight."),
        S("Everyone gets the same fighter, the same rival and the same arena, with a fresh fight at midnight, U T C."),
        S("Each day has one special rule: Classic, Loose Grip, Hard Hits, or Short Bout. And some days are "
          "hand-to-hand."),
    ], sc_daily, anim=True),
    Scene("dailyfight", [
        S("Only wins count, and the clock is running."),
        S("Retry as often as you like. Only your best time is kept."),
    ], sc_dailyfight, anim=True),
    Scene("board", [
        S("Your fastest win goes on today's leaderboard, saved to your Reddit account."),
        S("Win again tomorrow, and your streak keeps growing."),
    ], sc_board, anim=True),
    Scene("close", [
        S("Shadow Akhara. Break their Grip. Snatch their weapon. Win the bout."),
        S("It's free, it runs in your browser, and there's a new daily fight waiting for you today."),
        S("Play it now, on Reddit."),
    ], sc_close, anim=True),
]


def add_music(narrated: Path, music: Path, out: Path):
    """Loops the arena music under the voice, ducked while it speaks, with a fade at each end."""
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-i", str(narrated), "-stream_loop", "-1", "-i", str(music),
        "-filter_complex",
        "[0:a]asplit=2[v][sc];"
        f"[1:a]atrim=0:{TARGET},volume=0.17,afade=t=in:d=1.5,afade=t=out:st={TARGET - 4}:d=4[m];"
        "[m][sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450[duck];"
        "[v][duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]",
        "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart", str(out)], check=True)


if __name__ == "__main__":
    voice_only = OUT.with_name(OUT.stem + "-voice.mp4")
    result = main(SCENES, out=voice_only, target_s=TARGET, voice="am_michael")
    if isinstance(result, list) and voice_only.exists():  # a full render, not --preview or --audition
        add_music(voice_only, MUSIC, OUT)
        voice_only.unlink()
        print(f"with music -> {OUT}")
