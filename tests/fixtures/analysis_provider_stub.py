"""Synthetic HTTP provider for process wiring tests, never a real AI evaluator."""

import asyncio
import json

from fastapi import FastAPI

from tests.fixtures.analysis_prompts import prompt_lines
from workers.analysis.prompts import BOUNDARY_END, BOUNDARY_START

app = FastAPI()
app.state.delay = 0


@app.put("/control")
async def control(body: dict):
    app.state.delay = min(30, max(0, body.get("delay", 0)))
    return {"delay": app.state.delay}


@app.post("/v1/chat/completions")
async def complete(body: dict):
    await asyncio.sleep(app.state.delay)
    system = body["messages"][0]["content"]
    user = body["messages"][1]["content"]
    payload = json.loads(
        user.split(BOUNDARY_START + "\n")[1].split("\n" + BOUNDARY_END)[0]
    )

    def citation(speaker):
        segment = next(s for s in prompt_lines(payload) if s["speaker_id"] == speaker)
        return [{"segment_id": segment["segment_id"], "quote": segment["text"]}]

    if "ROLE: LANGUAGE_COACH" in system or "ROLE: ARGUMENT_COACH" in system:
        speaker = payload["speaker_id"]
        output = {
            "items": [
                {
                    "speaker_id": speaker,
                    "explanation": "Synthetic fixture: review the quoted turn.",
                    "remediation": "Rewrite the turn with an explicit supporting reason.",
                    "citations": citation(speaker),
                }
            ]
        }
    elif "ROLE: CLAIM_DETECTOR" in system:
        output = {"claims": []}
    elif "ROLE: DEBATE_JUDGE" in system:
        output = {
            "scores": [
                {
                    "speaker_id": s,
                    "language": 60,
                    "argument": 65,
                    "evidence": 50,
                    "rationale": "Synthetic fixture: the turn states a position.",
                    "remediation": "Support the quoted position with an explicit reason.",
                    "citations": citation(s),
                }
                for s in payload["participants"]
            ]
        }
    else:
        output = {
            "speakers": [
                {
                    "speaker_id": s,
                    "summary": "Synthetic process fixture summary, not a real assessment.",
                    "citations": citation(s),
                    "key_issues": [],
                    "recommendations": [
                        {"text": text, "citations": citation(s)}
                        for text in (
                            "Rewrite the cited sentence with a clear subject and verb.",
                            "Add an explicit because-clause to your cited position.",
                            "Prepare and answer one counterexample to the cited position.",
                        )
                    ],
                }
                for s in payload["participants"]
            ]
        }
    return {
        "choices": [{"message": {"content": json.dumps(output)}}],
        "usage": {"prompt_tokens": 1, "completion_tokens": 1},
    }
