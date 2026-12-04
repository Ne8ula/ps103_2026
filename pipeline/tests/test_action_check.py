import base64
import io

import httpx
import pytest
from PIL import Image

from tutorialgen.learner.action_check import ActionCheck, check_action


def sample_check():
    out = io.BytesIO()
    Image.new("RGB", (1536, 480)).save(out, format="JPEG")
    return ActionCheck(task="Lift the cover", instruction="Lift the cover off the frame.",
                       expected_result="The frame is open.", sheet=base64.b64encode(out.getvalue()).decode())


@pytest.mark.parametrize("missing", [None, "same_component", "demonstrated_action_visible", "visible_result_matches"])
@pytest.mark.parametrize("contradiction", [False, True])
def test_only_a_full_visual_match_advances(monkeypatch, missing, contradiction):
    import json
    fields = {k: k != missing for k in ("same_component", "demonstrated_action_visible", "visible_result_matches")}
    content = json.dumps({**fields, "observation": "One working hand is visible."})
    def compare(url, **kwargs):
        assert url.startswith("http://127.0.0.1:")
        reply = content if "images" in kwargs["json"]["messages"][0] else json.dumps({
            "observation_supports_action": True, "observation_supports_result": True, "contradicts_completion": contradiction})
        return httpx.Response(200, request=httpx.Request("POST", url), json={"message": {"content": reply}})
    monkeypatch.setattr(httpx, "post", compare)
    assert check_action(sample_check()).status == ("unconfirmed" if missing or contradiction else "matched")


def test_invalid_image_and_unavailable_model_cannot_approve(monkeypatch):
    check = sample_check()
    with pytest.raises(ValueError):
        check_action(check.model_copy(update={"sheet": "not an image"}))
    def offline(*args, **kwargs):
        raise httpx.ConnectError("offline")
    monkeypatch.setattr(httpx, "post", offline)
    with pytest.raises(RuntimeError, match="unavailable"):
        check_action(check)
