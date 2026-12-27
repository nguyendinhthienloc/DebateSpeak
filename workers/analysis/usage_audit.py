"""Bounded, metadata-only observed usage accounting; never infer billing totals."""

import copy

USAGE_STAGES = ("language", "argument", "claims", "fact_check", "judge", "report")


def summarize_usage(previous, attempt, calls, outcome):
    previous = previous or {}
    if previous.get("usage_attempt", 0) >= attempt:
        return copy.deepcopy(previous)
    calls = copy.deepcopy(calls)
    totals = dict(
        previous.get("usage_totals")
        or {
            "call_count": 0,
            "known_prompt_tokens": 0,
            "known_completion_tokens": 0,
            "unknown_usage_count": 0,
            "complete_cost": False,
        }
    )
    for call in calls:
        totals["call_count"] += 1
        prompt, completion = call.get("prompt_tokens"), call.get("completion_tokens")
        if (
            type(prompt) is int
            and prompt >= 0
            and type(completion) is int
            and completion >= 0
        ):
            totals["known_prompt_tokens"] += prompt
            totals["known_completion_tokens"] += completion
        else:
            totals["unknown_usage_count"] += 1
    totals["complete_cost"] = False
    history = [
        *previous.get("usage_history", []),
        {
            "attempt": attempt,
            "outcome": outcome,
            "calls": calls,
        },
    ][-10:]
    return {
        "usage": calls,
        "usage_attempt": attempt,
        "usage_history": history,
        "usage_totals": totals,
    }
