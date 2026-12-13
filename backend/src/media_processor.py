import io
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_AUDIO_BYTES = 5 * 1024 * 1024
MAX_LONG_EDGE = 2048
MAX_PIXELS = 24_000_000


@dataclass
class ImagePayload:
    data: bytes
    image: Image.Image


def prepare_image(raw: bytes) -> ImagePayload:
    try:
        with Image.open(io.BytesIO(raw)) as source:
            if source.format not in {"PNG", "JPEG"}:
                raise ValueError("Select a PNG or JPEG image")
            if source.width * source.height > MAX_PIXELS:
                raise ValueError("Image exceeds the 24-megapixel limit")
            image = ImageOps.exif_transpose(source)
            image.thumbnail((MAX_LONG_EDGE, MAX_LONG_EDGE), Image.Resampling.LANCZOS)
            image = image.convert("RGB")
            output = io.BytesIO()
            image.save(output, format="JPEG", quality=85)
            return ImagePayload(output.getvalue(), image)
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
        raise ValueError("The image could not be decoded") from exc


def audio_upload(raw: bytes) -> tuple[str, bytes, str]:
    if raw.startswith(b"\x1a\x45\xdf\xa3"):
        return ("recording.webm", raw, "audio/webm")
    if raw[:4] == b"RIFF" and raw[8:12] == b"WAVE":
        return ("recording.wav", raw, "audio/wav")
    if raw.startswith(b"OggS"):
        return ("recording.ogg", raw, "audio/ogg")
    if raw.startswith(b"ID3") or len(raw) > 2 and raw[0] == 255 and raw[1] & 224 == 224:
        return ("recording.mp3", raw, "audio/mpeg")
    if raw[4:8] == b"ftyp":
        return ("recording.m4a", raw, "audio/mp4")
    raise ValueError("Unsupported audio. Use the recorder or upload WebM, WAV, Ogg, MP3, or M4A")
