"""Optional local import. The game builds directly from the selected MP3s.

Run from the project root with numpy and soundfile 0.14. Keep the source
directory intact. Several clips contain Ogg data despite the WAV suffix.
"""
from pathlib import Path

import numpy as np
import soundfile as sf


def prepare(source, out):
    pcm, rate = sf.read(source, always_2d=True)
    if rate != 44100:
        raise ValueError(f"Unexpected rate in {source}")
    mono = pcm.mean(axis=1)
    mono -= mono.mean()
    # Window the low-pass filter before halving the sample rate. Remove
    # rumble but leave consonants intact, including quiet leading syllables.
    taps = np.arange(-256, 257)
    def lowpass(hz):
        h = np.sinc(taps * 2 * hz / rate) * np.hanning(len(taps))
        return h / h.sum()
    speech = np.convolve(mono, lowpass(6500) - lowpass(135), "same")[::2]
    signal = np.flatnonzero(np.abs(speech) > np.abs(speech).max() * .012)
    speech = speech[max(0, signal[0] - 710):signal[-1] + 1160]
    edge = np.linspace(0, 1, 145)
    speech[:145] *= edge
    speech[-145:] *= edge[::-1]
    # Use a soft peak limit and match the eight existing prompts by RMS.
    normalized = speech / np.sqrt(np.mean(speech ** 2))
    speech = .58 * np.tanh(normalized * .246)
    out.parent.mkdir(exist_ok=True, parents=True)
    sf.write(out, speech, rate // 2, compression_level=.55)
    decoded, hz = sf.read(out)
    peak = np.max(np.abs(decoded))
    rms = np.sqrt(np.mean(decoded ** 2))
    if not (.08 < rms < .15 and peak < .78):
        raise ValueError(f"Check level of {out}: {peak} {rms}")
    print(out, round(len(decoded) / hz, 2), round(peak, 3), round(rms, 3))


if __name__ == "__main__":
    for language, speaker in {"zh": "xiao906", "en": "betty", "ru": "rita"}.items():
        mapping = {"altitude": "low_consumables" if language == "zh" else "altitude",
                   "angle": "critical_angle", "engine": "engine_failure", "traffic": "dangerous_close"}
        if language == "ru":
            # The clip named "lock" actually says "launch authorized".
            mapping.update({"locked": "attack_air", "incoming": "missile",
                            "pull-up": "pull_up", "over-g": "over_g"})
        for label, clip in mapping.items():
            prepare(Path("vws") / speaker / f"vws_{clip}.wav",
                    Path("assets/cockpit-voice") / language / f"{label}.mp3")
