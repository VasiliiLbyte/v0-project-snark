"""Юнит-тесты Pydantic-схем модуля протоколов.

Чистая валидация входных данных (без БД, STT, LLM, ffmpeg).
"""

from datetime import date

import pytest
from pydantic import ValidationError

from src.modules.protocols.schemas import (
    ActionItemPriorityEnum,
    ActionItemSchema,
    ActionItemStatusEnum,
    MeetingProtocolSchema,
    MeetingUploadSchema,
    ProtocolStatusEnum,
    SpeakerSegmentSchema,
    ToneAnalysisSchema,
    ToneViolationSchema,
    TrafficLightEnum,
    UploadSourceEnum,
)


class TestEnums:
    def test_protocol_status_values(self):
        values = {status.value for status in ProtocolStatusEnum}
        assert values == {
            "uploaded",
            "processing",
            "transcribing",
            "generating",
            "completed",
            "failed",
        }

    def test_action_item_status_values(self):
        values = {status.value for status in ActionItemStatusEnum}
        assert values == {"pending", "in_progress", "done", "overdue", "cancelled"}

    def test_priority_values(self):
        values = {p.value for p in ActionItemPriorityEnum}
        assert values == {"high", "medium", "low"}

    def test_traffic_light_values(self):
        values = {t.value for t in TrafficLightEnum}
        assert values == {"green", "yellow", "red"}


class TestMeetingUploadSchema:
    def test_valid_minimal(self):
        schema = MeetingUploadSchema(title="Совещание", meeting_date="2026-04-09")
        assert schema.title == "Совещание"
        assert schema.meeting_date == date(2026, 4, 9)
        assert schema.participants == []
        assert schema.source == UploadSourceEnum.TELEGRAM

    def test_whitespace_stripped(self):
        schema = MeetingUploadSchema(
            title="  Совещание q1  ", meeting_date="2026-04-09"
        )
        assert schema.title == "Совещание q1"

    def test_title_too_short_rejected(self):
        with pytest.raises(ValidationError) as exc:
            MeetingUploadSchema(title="ab", meeting_date="2026-04-09")
        assert any(e["type"] == "string_too_short" for e in exc.value.errors())

    def test_blank_title_rejected_after_strip(self):
        with pytest.raises(ValidationError):
            MeetingUploadSchema(title="   ", meeting_date="2026-04-09")

    def test_invalid_source_rejected(self):
        with pytest.raises(ValidationError) as exc:
            MeetingUploadSchema(
                title="Совещание", meeting_date="2026-04-09", source="sms"
            )
        assert any(e["type"] == "enum" for e in exc.value.errors())

    def test_invalid_date_rejected(self):
        with pytest.raises(ValidationError):
            MeetingUploadSchema(title="Совещание", meeting_date="09.04.2026")

    def test_full_payload(self):
        schema = MeetingUploadSchema(
            title="Совещание",
            meeting_date="2026-04-09",
            participants=["Иванов И.И.", "Петрова А.С."],
            source="web",
        )
        assert schema.participants == ["Иванов И.И.", "Петрова А.С."]
        assert schema.source == UploadSourceEnum.WEB


class TestSpeakerSegmentSchema:
    def test_valid(self):
        seg = SpeakerSegmentSchema(
            speaker="Иванов", text="Предлагаю...", start_time=0, end_time=45.5
        )
        assert seg.start_time == 0.0
        assert seg.end_time == 45.5

    def test_whitespace_stripped(self):
        seg = SpeakerSegmentSchema(speaker=" S1 ", text=" x ", start_time=0, end_time=1)
        assert seg.speaker == "S1"
        assert seg.text == "x"

    @pytest.mark.parametrize(
        "times", [(-1, 5), (0, -0.1), (-0.001, -0.002)]
    )
    def test_negative_times_rejected(self, times):
        with pytest.raises(ValidationError):
            SpeakerSegmentSchema(
                speaker="S1", text="x", start_time=times[0], end_time=times[1]
            )

    def test_zero_times_allowed(self):
        seg = SpeakerSegmentSchema(speaker="S1", text="x", start_time=0, end_time=0)
        assert seg.start_time == 0.0 and seg.end_time == 0.0


class TestActionItemSchema:
    def test_defaults(self):
        item = ActionItemSchema(text="Подготовить отчёт", assignee="  Иванов И.  ")
        assert item.assignee == "Иванов И."
        assert item.priority == ActionItemPriorityEnum.MEDIUM
        assert item.status == ActionItemStatusEnum.PENDING
        assert item.traffic_light == TrafficLightEnum.GREEN
        assert item.assignee_position is None
        assert item.deadline is None

    def test_text_min_length(self):
        with pytest.raises(ValidationError) as exc:
            ActionItemSchema(text="коро", assignee="Иванов")
        assert any(e["type"] == "string_too_short" for e in exc.value.errors())

    def test_assignee_required(self):
        with pytest.raises(ValidationError):
            ActionItemSchema(text="Подготовить отчёт")  # type: ignore[call-arg]

    def test_invalid_priority_rejected(self):
        with pytest.raises(ValidationError):
            ActionItemSchema(text="Подготовить отчёт", assignee="Иванов", priority="urgent")

    def test_deadline_parsed_from_string(self):
        item = ActionItemSchema(
            text="Подготовить отчёт", assignee="Иванов", deadline="2026-04-15"
        )
        assert item.deadline == date(2026, 4, 15)

    def test_full_explicit(self):
        item = ActionItemSchema(
            text="Подготовить отчёт по KPI",
            assignee="Иванов Иван",
            assignee_position="Руководитель отдела",
            deadline="2026-04-15",
            priority="high",
            status="in_progress",
            traffic_light="yellow",
        )
        assert item.assignee_position == "Руководитель отдела"
        assert item.priority == ActionItemPriorityEnum.HIGH
        assert item.status == ActionItemStatusEnum.IN_PROGRESS
        assert item.traffic_light == TrafficLightEnum.YELLOW


class TestToneViolationSchema:
    @pytest.mark.parametrize("severity", [0, -3, 6, 100])
    def test_severity_out_of_bounds_rejected(self, severity):
        with pytest.raises(ValidationError):
            ToneViolationSchema(
                speaker="S", description="d", quote="q", severity=severity
            )

    @pytest.mark.parametrize("severity", [1, 3, 5])
    def test_severity_in_bounds_allowed(self, severity):
        v = ToneViolationSchema(speaker="S", description="d", quote="q", severity=severity)
        assert v.severity == severity


class TestToneAnalysisSchema:
    @pytest.mark.parametrize("score", [-0.1, 10.5])
    def test_overall_score_out_of_range_rejected(self, score):
        with pytest.raises(ValidationError):
            ToneAnalysisSchema(overall_score=score, is_compliant=True)

    def test_boundary_scores_allowed(self):
        assert ToneAnalysisSchema(overall_score=0.0, is_compliant=True).overall_score == 0.0
        assert ToneAnalysisSchema(overall_score=10.0, is_compliant=True).overall_score == 10.0

    def test_defaults_for_collections(self):
        analysis = ToneAnalysisSchema(overall_score=7.5, is_compliant=True)
        assert analysis.violations == []
        assert analysis.recommendations == []
        assert analysis.positive_aspects == []
        assert analysis.speaker_scores == {}


class TestMeetingProtocolSchema:
    def _example(self) -> dict:
        return {
            "agenda": ["Обсуждение KPI за Q1", "Планирование Q2"],
            "discussion": [
                {
                    "speaker": "Иванов И.И.",
                    "text": "Предлагаю рассмотреть результаты",
                    "start_time": 0.0,
                    "end_time": 45.5,
                }
            ],
            "decisions": ["Утвердить план KPI на Q2"],
            "action_items": [
                {
                    "text": "Подготовить отчёт по KPI за Q1",
                    "assignee": "Иванов И.И.",
                    "deadline": "2026-04-15",
                    "priority": "high",
                }
            ],
            "summary": "Обсудили результаты Q1, утвердили план на Q2.",
            "next_meeting_date": "2026-04-16",
        }

    def test_full_example_parses(self):
        protocol = MeetingProtocolSchema.model_validate(self._example())
        assert len(protocol.agenda) == 2
        assert len(protocol.discussion) == 1
        assert protocol.discussion[0].speaker == "Иванов И.И."
        assert isinstance(protocol.discussion[0], SpeakerSegmentSchema)
        assert len(protocol.decisions) == 1
        assert len(protocol.action_items) == 1
        assert isinstance(protocol.action_items[0], ActionItemSchema)
        assert protocol.action_items[0].deadline == date(2026, 4, 15)
        assert protocol.next_meeting_date == date(2026, 4, 16)

    def test_empty_defaults(self):
        protocol = MeetingProtocolSchema()
        assert protocol.agenda == []
        assert protocol.discussion == []
        assert protocol.decisions == []
        assert protocol.action_items == []
        assert protocol.summary == ""
        assert protocol.next_meeting_date is None

    def test_invalid_discussion_segment_rejected(self):
        data = self._example()
        data["discussion"] = [{"speaker": "Иванов", "text": "x", "start_time": -5, "end_time": 10}]
        with pytest.raises(ValidationError):
            MeetingProtocolSchema.model_validate(data)
