"""Read just the selected speech from the player's three local .bank files.

No game or playback device is required. The optional importer uses the
same numpy and soundfile (0.14) installation as prepare-vws.py.
"""
from functools import lru_cache
from io import BytesIO
from pathlib import Path
import re
import struct
import sys
import zlib

import numpy as np
import soundfile as sf

LANGUAGES = {"zh": "中文", "en": "英语", "ja": "日语"}


def u32(data, at):
    return struct.unpack_from("<I", data, at)[0]


def crc_entry(n):
    n <<= 24
    for _ in range(8):
        n = ((n << 1) ^ (0x04C11DB7 if n >> 31 else 0)) & 0xffffffff
    return n


CRC_TABLE = [crc_entry(i) for i in range(256)]


@lru_cache(None)
def vorbis_headers(hz, fingerprint):
    # The supplied mono streams omit their shared codec configuration.
    # Obtain matching headers locally and verify their exact fingerprint.
    stream = BytesIO()
    sf.write(stream, np.zeros(256), hz, format="OGG", subtype="VORBIS",
             compression_level=.7)
    data = stream.getvalue()
    begin = data.index(b"\x05vorbis")
    end = data.index(b"OggS", begin)
    if zlib.crc32(data[begin:end]) != fingerprint or u32(data, end + 18) != 2:
        raise ValueError("Unexpected Vorbis configuration")
    return data[:end]


def decode(data, end, start, samples, hz, fingerprint):
    header = vorbis_headers(hz, fingerprint)
    sizes = bytearray()
    body = bytearray()
    while start + 2 <= end:
        length = struct.unpack_from("<H", data, start)[0]
        start += 2
        if length in (0, 65535):
            break
        if start + length > end:
            raise ValueError("Truncated voice packet")
        sizes.extend([255] * (length // 255) + [length % 255])
        body.extend(data[start:start + length])
        start += length
    if not 0 < len(sizes) <= 255:
        raise ValueError("Expected one page of speech")
    page = bytearray(struct.pack("<4sBBQIIIB", b"OggS", 0, 4, samples,
                                 u32(header, 14), 2, 0, len(sizes)))
    page.extend(sizes)
    page.extend(body)
    crc = 0
    for b in page:
        crc = ((crc << 8) & 0xffffffff) ^ CRC_TABLE[(crc >> 24) ^ b]
    struct.pack_into("<I", page, 22, crc)
    audio, rate = sf.read(BytesIO(header + page))
    if rate != hz or audio.ndim != 1 or len(audio) != samples or not np.isfinite(audio).all():
        raise ValueError("Incorrect decoded speech length")
    return audio, hz


def read_bank(path, wanted):
    data = path.read_bytes()
    if data[:4] != b"RIFF" or data[8:12] != b"FEV " or u32(data, 4) + 8 != len(data):
        raise ValueError("Unexpected bank")
    positions = [m.start() for m in re.finditer(b"FSB5", data)
                 if u32(data, m.start()+24) == 15]
    if len(positions) != 1:
        raise ValueError("Expected a single voice bank")
    p = positions[0]
    version, count, headers, names, length = struct.unpack_from("<5I", data, p+4)
    first = pos = p + 60
    table = pos + headers
    base = table + names
    if version != 1 or not 0 < count < 1024 or names < 4*count or base + length > len(data):
        raise ValueError("Invalid voice bank dimensions")
    entries = []
    for i in range(count):
        name_at = table + u32(data, table + 4*i)
        name = data[name_at:data.index(0, name_at, base)].decode("utf8")
        info = struct.unpack_from("<Q", data, pos)[0]
        pos += 8
        more, fingerprint = info & 1, None
        while more:
            chunk = u32(data, pos)
            more = chunk & 1
            if chunk >> 25 == 11:
                fingerprint = u32(data, pos + 4)
            pos += 4 + ((chunk >> 1) & 0xffffff)
        offset = ((info >> 7) & 0x7ffffff) * 32
        entries.append((offset, name, info, fingerprint))
    if pos != first + headers:
        raise ValueError("Incomplete voice index")
    found = {}
    for i, (offset, name, info, fingerprint) in enumerate(entries):
        if not name.startswith("vws_") or name[4:] not in wanted:
            continue
        end = entries[i+1][0] if i+1 < count else length
        rate = {7: 32000, 8: 44100}[(info >> 1) & 15]
        if (info >> 5) & 3 or not 0 <= offset < end <= length or name[4:] in found:
            raise ValueError("Invalid speech entry " + name)
        found[name[4:]] = decode(data, base+end, base+offset, info >> 34, rate, fingerprint)
    missing = set(wanted)-found.keys()
    if missing:
        raise ValueError(f"Missing voice lines: {missing}")
    return found


# Use spoken content, not the bank's event names. In zh and ja the line
# called dangerous_close actually warns about the ground, not another jet.
def mapping(lang):
    return {
        "pull-up": "pull_up", "over-g": "over_g", "angle": "critical_angle",
        "altitude": "altitude", "engine": "engine_failure",
        "traffic": "dangerous_close" if lang == "en" else "caution",
        "locked": "warning lock" if lang == "en" else "attack_air",
        "incoming": "warning missile",
    }


def phrase(raw):
    signal, hz = raw
    if hz != 44100:
        raise ValueError("Expected 44.1 kHz selected voice")
    # Filter rumble and tame the brightest consonants before downsampling.
    n = np.arange(-192, 193)

    def low(h):
        f = np.sinc(2*h*n/hz) * np.hanning(len(n))
        return f/f.sum()

    x = np.convolve(signal - signal.mean(), low(7290) - low(120), "same")[::2]
    active = np.flatnonzero(abs(x) > abs(x).max() * .009)
    x = x[max(0, active[0]-550):active[-1]+840]
    ramps = np.linspace(0, 1, 82)
    x[:len(ramps)] *= ramps
    x[-len(ramps):] *= ramps[::-1]
    x = np.pad(x, (320, 400))
    return .59 * np.tanh(x * (.231 / np.sqrt(np.mean(x*x))))


def prepare(root):
    for lang, label in LANGUAGES.items():
        cues = mapping(lang)
        wanted = {key for names in cues.values() for key in names.split()}
        lines = read_bank(root / label / "aircraft_gui.assets.bank", wanted)
        output = Path("assets/cockpit-voice/yuuka") / lang
        output.mkdir(parents=True, exist_ok=True)
        for cue, names in cues.items():
            parts = []
            for name in names.split():
                if parts:
                    parts.append(np.zeros(540))
                parts.append(phrase(lines[name]))
            path = output / (cue+".mp3")
            sf.write(path, np.concatenate(parts), 22050, compression_level=.55)
            audio, rate = sf.read(path)
            peak = abs(audio).max()
            rms = np.sqrt(np.mean(audio*audio))
            if not (.08 < rms < .15 and .2 < peak < .78 and rate == 22050):
                raise ValueError(f"Check level of {path}: {peak} {rms}")
            print(lang, cue, len(audio), round(peak, 3), round(rms, 3))


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
