"""Юнит-тесты подготовки загружаемых файлов совещания.

Ветки, требующие ffmpeg, мокаются — проверяется только чистая логика.
"""

from pathlib import Path

import pytest

from src.modules.protocols import upload_media
from src.modules.protocols.upload_media import (
    ALLOWED_MEETING_UPLOAD_EXTENSIONS,
    AUDIO_EXTENSIONS,
    VIDEO_EXTENSIONS,
    extract_audio_to_mp3,
    is_video_extension,
    prepare_temp_file_for_encryption,
)


class TestIsVideoExtension:
    @pytest.mark.parametrize(
        "ext",
        [".mp4", ".mov", ".mkv", ".avi", ".mpeg", ".mpg", ".wmv", ".flv", ".3gp"],
    )
    def test_video_extensions_detected(self, ext):
        assert is_video_extension(ext)

    def test_case_insensitive(self):
        assert is_video_extension(".MP4")
        assert is_video_extension(".Mkv")
        assert is_video_extension(".MOV")

    @pytest.mark.parametrize("ext", [".mp3", ".wav", ".ogg", ".m4a", ".webm", ".opus"])
    def test_audio_extensions_not_video(self, ext):
        assert not is_video_extension(ext)

    def test_edge_cases(self):
        assert not is_video_extension("")
        assert not is_video_extension("mp4")  # без точки — не расширение
        assert not is_video_extension(".txt")
        assert not is_video_extension(".MP3")


class TestAllowedExtensions:
    def test_union_of_audio_and_video(self):
        assert ALLOWED_MEETING_UPLOAD_EXTENSIONS == AUDIO_EXTENSIONS | VIDEO_EXTENSIONS

    def test_common_extensions_allowed(self):
        for ext in (".mp3", ".wav", ".ogg", ".m4a", ".webm", ".opus",
                    ".mp4", ".mov", ".mkv", ".avi"):
            assert ext in ALLOWED_MEETING_UPLOAD_EXTENSIONS

    def test_audio_and_video_disjoint(self):
        assert AUDIO_EXTENSIONS.isdisjoint(VIDEO_EXTENSIONS)

    def test_unknown_extension_not_allowed(self):
        assert ".txt" not in ALLOWED_MEETING_UPLOAD_EXTENSIONS
        assert ".pdf" not in ALLOWED_MEETING_UPLOAD_EXTENSIONS


class TestPrepareTempFileForEncryption:
    def test_audio_passthrough_lowercases_ext(self, tmp_path):
        f = tmp_path / "meeting.mp3"
        f.write_bytes(b"\x00")
        result_path, ext = prepare_temp_file_for_encryption(f, ".MP3")
        assert result_path == f
        assert ext == ".mp3"
        assert f.exists()

    def test_wav_passthrough(self, tmp_path):
        f = tmp_path / "rec.WAV"
        f.write_bytes(b"\x00")
        result_path, ext = prepare_temp_file_for_encryption(f, ".WAV")
        assert result_path == f
        assert ext == ".wav"

    def test_unknown_extension_passthrough(self, tmp_path):
        f = tmp_path / "notes.txt"
        f.write_bytes(b"x")
        result_path, ext = prepare_temp_file_for_encryption(f, ".TXT")
        assert result_path == f
        assert ext == ".txt"

    def test_video_converts_to_mp3_and_deletes_source(self, tmp_path, monkeypatch):
        video = tmp_path / "clip.mp4"
        video.write_bytes(b"\x00")

        def fake_extract(source: Path, output_mp3: Path) -> None:
            assert source == video
            output_mp3.write_bytes(b"\xff\xfb")  # имитируем mpeg-фрейм

        monkeypatch.setattr(upload_media, "extract_audio_to_mp3", fake_extract)
        result_path, ext = prepare_temp_file_for_encryption(video, ".mp4")

        assert ext == ".mp3"
        assert result_path == tmp_path / "clip_audio.mp3"
        assert result_path.exists()
        assert not video.exists(), "исходный видеофайл должен удаляться после конвертации"

    def test_video_case_insensitive_path(self, tmp_path, monkeypatch):
        video = tmp_path / "clip.MOV"
        video.write_bytes(b"\x00")

        def fake_extract(source: Path, output_mp3: Path) -> None:
            output_mp3.write_bytes(b"\xff\xfb")

        monkeypatch.setattr(upload_media, "extract_audio_to_mp3", fake_extract)
        result_path, ext = prepare_temp_file_for_encryption(video, ".MOV")
        assert ext == ".mp3"
        assert result_path == tmp_path / "clip_audio.mp3"


class TestExtractAudioToMp3:
    def test_raises_when_ffmpeg_missing(self, tmp_path, monkeypatch):
        monkeypatch.setattr(upload_media.shutil, "which", lambda cmd: None)
        with pytest.raises(FileNotFoundError, match="ffmpeg"):
            extract_audio_to_mp3(tmp_path / "in.mp4", tmp_path / "out.mp3")
