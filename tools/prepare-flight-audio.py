"""Optional rebuild of the two non-musical loop assets.

Place the original Work With Sounds Ogg in .cache/jet-source.ogg.
See assets/flight-audio/README.md for provenance. Requires numpy and
soundfile with Vorbis support. Regular web builds use the finished WAVs.
"""
from hashlib import sha256
from pathlib import Path

import numpy as np
import soundfile as sf

source = Path(".cache/jet-source.ogg")
digest = "4162d7c726e51f507b953bcfd032e70d91e0aaee2f0ac593d9192d9442c084e4"
if sha256(source.read_bytes()).hexdigest() != digest:
    raise ValueError("Wrong recording")
pcm, rate = sf.read(source, always_2d=True)
if rate != 44100:
    raise ValueError("Unexpected rate")
folder = Path("assets/flight-audio")
folder.mkdir(exist_ok=True)


def render(name, start, seconds, overlap, cutoff):
    hz = rate // 3
    offset = round(rate * start)
    count, fade = round(hz * seconds), round(hz * overlap)
    clip = pcm[offset:offset + 3 * (count + fade)].mean(axis=1)
    # Keep the low turbine texture, reduce steady whistles and remove
    # inaudible rumble. Restrict the band before decimation.
    f = np.fft.rfftfreq(len(clip), 1 / rate)
    eq = (1 - np.exp(-(f / 48) ** 3)) / np.sqrt(1 + (f / cutoff) ** 3)
    for center, width, depth in [(1625, 90, .68), (2070, 105, .6), (3450, 480, .36)]:
        eq *= 1 - depth * np.exp(-.5 * ((f - center) / width) ** 2)
    eq *= np.clip((6950 - f) / 1100, 0, 1)
    data = np.fft.irfft(np.fft.rfft(clip) * eq, n=len(clip))[::3]
    # Crossfade the preroll onto the tail. The last point precedes the
    # first in the original recording, avoiding a hard cut at the seam.
    w = np.linspace(0, np.pi / 2, fade)
    loop = data[fade:].copy()
    loop[-fade:] = loop[-fade:] * np.cos(w) + data[:fade] * np.sin(w)
    loop = .86 * np.tanh(loop * (.19 / np.sqrt(np.mean(loop ** 2))))
    result = folder / (name + ".wav")
    sf.write(result, loop, hz, subtype="PCM_16")
    print(result, count, float(np.abs(loop).max()), float(np.sqrt(np.mean(loop ** 2))))


render("turbine", 76.4, 10.8, 1.15, 1440)
render("exhaust", 104.45, 2.06, .42, 1030)
