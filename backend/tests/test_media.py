import io

import pytest
from PIL import Image

from src.media_processor import audio_upload, prepare_image


def test_image_downsampling_orientation_and_rgb():
    photo = Image.new("RGB", (4000, 3000), "#606060")
    exif = Image.Exif()
    exif[274] = 6
    stream = io.BytesIO()
    photo.save(stream, "JPEG", exif=exif)
    processed = prepare_image(stream.getvalue())
    assert processed.image.size == (1536, 2048)
    assert processed.image.mode == "RGB"


def test_rejects_invalid_image():
    with pytest.raises(ValueError, match="could not be decoded"):
        prepare_image(b"not an image")


def test_webm_content_gets_matching_filename_and_content_type():
    raw = b"\x1a\x45\xdf\xa3browser-audio"
    assert audio_upload(raw) == ("recording.webm", raw, "audio/webm")


def test_rejects_unsupported_audio():
    with pytest.raises(ValueError, match="Unsupported audio"):
        audio_upload(b"no audio")
