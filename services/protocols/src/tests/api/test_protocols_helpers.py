"""Юнит-тесты чистых helper-функций API protocols и сервиса.

Никаких внешних вызовов: только чистые функции (санитизация имён,
Content-Disposition, склейка транскрипта с диаризацией, форматирование).
"""

from datetime import date
from types import SimpleNamespace

from src.api.v1.protocols import _content_disposition_docx, _safe_docx_name
from src.modules.protocols.schemas import (
    ActionItemSchema,
    MeetingProtocolSchema,
    SpeakerSegmentSchema,
)
from src.modules.protocols.service import ProtocolService
from src.modules.protocols.tasks import _format_notification


def _service() -> ProtocolService:
    """Экземпляр без __init__ (который тянет RAGService/OneCConnector): self не нужен."""
    return object.__new__(ProtocolService)


class TestSafeDocxName:
    def test_cyrillic_title_kept_special_chars_replaced(self):
        assert _safe_docx_name("Отчёт!", 1) == "Отчёт_.docx"

    def test_multiple_special_chars_replaced(self):
        assert (
            _safe_docx_name("Планировка <бюджета> на 2026!!", 42)
            == "Планировка _бюджета_ на 2026_.docx"
        )

    def test_blank_title_falls_back_to_protocol_id(self):
        assert _safe_docx_name("   ", 7) == "protocol_7.docx"

    def test_long_title_truncated_to_80_chars(self):
        name = _safe_docx_name("a" * 200, 5)
        assert name == ("a" * 80) + ".docx"
        assert len(name) == 85

    def test_always_ends_with_docx(self):
        assert _safe_docx_name("Любое название", 1).endswith(".docx")


class TestContentDispositionDocx:
    def test_ascii_filename_passthrough(self):
        assert _content_disposition_docx("meeting.docx") == (
            'attachment; filename="meeting.docx"; filename*=UTF-8\'\'meeting.docx'
        )

    def test_cyrillic_fallback_and_percent_encoding(self):
        cd = _content_disposition_docx("ПРОТОКОЛ совещания.docx")
        assert cd.startswith('attachment; filename="docx.docx"; filename*=UTF-8\'\'')
        assert "%D0%9F%D0%A0%D0%9E" in cd  # «ПРО» в percent-encoding
        assert "совещания" not in cd  # сырого unicode в заголовке быть не должно

    def test_non_docx_extension_gets_docx_in_fallback(self):
        cd = _content_disposition_docx("файл.txt")
        assert 'filename="txt.docx"' in cd
        assert cd.endswith(".txt")  # латинский суффикс не кодируется
        assert "%D1%84%D0%B0%D0%B9%D0%BB" in cd  # «файл» в percent-encoding

    def test_empty_filename_falls_back(self):
        assert _content_disposition_docx("") == (
            "attachment; filename=\"protocol.docx\"; filename*=UTF-8''"
        )


class TestMergeTranscriptWithDiarization:
    def test_empty_transcript_returns_empty(self):
        svc = _service()
        assert svc._merge_transcript_with_diarization(
            [], [{"start": 0, "end": 5, "speaker": "A"}]
        ) == []

    def test_default_speaker_when_no_diarization(self):
        svc = _service()
        segs = svc._merge_transcript_with_diarization(
            [{"start": 0, "end": 10, "text": "привет"}], []
        )
        assert len(segs) == 1
        assert segs[0].speaker == "Speaker_1"
        assert segs[0].text == "привет"
        assert segs[0].start_time == 0.0
        assert segs[0].end_time == 10.0

    def test_picks_speaker_with_max_overlap(self):
        svc = _service()
        transcript = [{"start": 0, "end": 10, "text": "фраза"}]
        diarization = [
            {"start": 0, "end": 4, "speaker": "A"},   # overlap 4s
            {"start": 4, "end": 10, "speaker": "B"},  # overlap 6s
        ]
        segs = svc._merge_transcript_with_diarization(transcript, diarization)
        assert segs[0].speaker == "B"

    def test_no_overlap_marks_unknown(self):
        svc = _service()
        transcript = [{"start": 0, "end": 10, "text": "фраза"}]
        diarization = [{"start": 50, "end": 60, "speaker": "A"}]
        segs = svc._merge_transcript_with_diarization(transcript, diarization)
        assert segs[0].speaker == "Неизвестный"

    def test_ties_keep_first_max_overlap(self):
        svc = _service()
        transcript = [{"start": 0, "end": 10, "text": "фраза"}]
        diarization = [
            {"start": 0, "end": 5, "speaker": "A"},
            {"start": 5, "end": 10, "speaker": "B"},
        ]
        segs = svc._merge_transcript_with_diarization(transcript, diarization)
        assert segs[0].speaker == "A"

    def test_returns_speaker_segment_schemas(self):
        svc = _service()
        segs = svc._merge_transcript_with_diarization(
            [{"start": 0.5, "end": 3.5, "text": "текст"}],
            [{"start": 0.0, "end": 4.0, "speaker": "Иванов"}],
        )
        assert isinstance(segs[0], SpeakerSegmentSchema)
        assert segs[0].speaker == "Иванов"


class TestFormatProtocolText:
    def _full_protocol(self) -> MeetingProtocolSchema:
        return MeetingProtocolSchema(
            summary="Итоги Q1",
            agenda=["KPI", "План Q2"],
            decisions=["Утвердить план"],
            discussion=[
                {
                    "speaker": "Иванов",
                    "text": "Выступил",
                    "start_time": 0.0,
                    "end_time": 5.0,
                }
            ],
            action_items=[
                ActionItemSchema(
                    text="Подготовить отчёт",
                    assignee="Иванов И.",
                    deadline="2026-04-15",
                    priority="high",
                )
            ],
            next_meeting_date="2026-04-16",
        )

    def test_full_protocol_contains_all_sections(self):
        text = _service()._format_protocol_text(self._full_protocol())
        assert text.startswith("=" * 50)
        assert "ПРОТОКОЛ СОВЕЩАНИЯ" in text
        assert "Резюме: Итоги Q1" in text
        assert "ПОВЕСТКА:" in text
        assert "  1. KPI" in text
        assert "  2. План Q2" in text
        assert "ПРИНЯТЫЕ РЕШЕНИЯ:" in text
        assert "  1. Утвердить план" in text
        assert "ПОРУЧЕНИЯ:" in text
        assert "  1. Подготовить отчёт" in text
        assert "Ответственный: Иванов И." in text
        assert "Срок: 2026-04-15" in text
        assert "Приоритет: high" in text
        assert "Следующее совещание: 2026-04-16" in text

    def test_empty_protocol_only_header(self):
        text = _service()._format_protocol_text(MeetingProtocolSchema())
        assert text == "=" * 50 + "\nПРОТОКОЛ СОВЕЩАНИЯ\n" + "=" * 50 + "\n"
        for absent in ("ПОВЕСТКА:", "ПРИНЯТЫЕ РЕШЕНИЯ:", "ПОРУЧЕНИЯ:", "Резюме:"):
            assert absent not in text


class TestFormatNotification:
    def _proto(self) -> SimpleNamespace:
        return SimpleNamespace(
            title="Совещание Q1",
            meeting_date=date(2026, 4, 9),
            agenda=["KPI", "План Q2"],
            decisions=["Утвердить план"],
            action_items=[
                SimpleNamespace(
                    assignee="Иванов И.",
                    text="Подготовить отчёт",
                    deadline=date(2026, 4, 15),
                    traffic_light=SimpleNamespace(value="yellow"),
                ),
                SimpleNamespace(
                    assignee="Петров П.",
                    text="Созвониться",
                    deadline=None,
                    traffic_light=SimpleNamespace(value="red"),
                ),
            ],
            tone_analysis=SimpleNamespace(overall_score=7.5, is_compliant=True),
        )

    def test_full_notification(self):
        text = _format_notification(self._proto())
        assert text.startswith("<b>Протокол совещания готов</b>")
        assert "<b>Совещание Q1</b>" in text
        assert "Дата: 2026-04-09" in text
        assert "<b>Повестка:</b>" in text and "  1. KPI" in text
        assert "<b>Решения:</b>" in text and "  1. Утвердить план" in text
        assert "<b>Поручения (2):</b>" in text
        assert "⚠️ Иванов И.: Подготовить отчёт (до 2026-04-15)" in text
        assert "❌ Петров П.: Созвониться (до —)" in text
        assert "<b>Тональность:</b> 7.5/10 ✅" in text

    def test_minimal_protocol_no_sections(self):
        text = _format_notification(
            SimpleNamespace(
                title="T",
                meeting_date=date(2026, 1, 1),
                agenda=None,
                decisions=None,
                action_items=None,
                tone_analysis=None,
            )
        )
        assert text == "<b>Протокол совещания готов</b>\n<b>T</b>\nДата: 2026-01-01\n"
