"""Prepare/validate human review declarations for actual provider evidence.

This checks traceability and completeness. It cannot authenticate a reviewer or
establish that their semantic decision is true; no decision is auto-generated.
"""

import argparse
import hashlib
import json
from datetime import date
from pathlib import Path

MEMBERS = {
    "24125093": "Nguyễn Đình Thiên Lộc",
    "24125047": "Nguyễn Bảo Minh Triết",
    "24125078": "Nguyễn Hồng Tấn Tài",
    "24125058": "Nguyễn Anh Khoa",
    "24125107": "Trần Lê Anh Tuấn",
}


def source_hash(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def prepare_review(result_path):
    result = json.loads(Path(result_path).read_text(encoding="utf-8"))
    expectations = result.get("expectations") or []
    if not expectations:
        raise ValueError("provider receipt has no semantic expectations")
    return {
        "purpose": "Human semantic review declaration; generated decisions remain pending",
        "provider_receipt_sha256": source_hash(result_path),
        "provider": result.get("provider"),
        "model": result.get("model"),
        "real_provider": result.get("real_provider") is True,
        "reviewer_name": "",
        "reviewer_student_id": "",
        "review_date": "",
        "reviewer_confirmation": False,
        "human_identity_authenticated": False,
        "rows": [
            {
                "id": item["id"],
                "feature": item["feature"],
                "expected": item["expected"],
                "decision": "Pending",
                "reason": "",
                "evidence_reference": "",
            }
            for item in expectations
        ],
    }


def validate_review(review, result_path):
    result = json.loads(Path(result_path).read_text(encoding="utf-8"))
    errors = []
    if review.get("provider_receipt_sha256") != source_hash(result_path):
        errors.append("provider_receipt_hash_mismatch")
    if result.get("real_provider") is not True:
        errors.append("real_provider_evidence_required")
    if result.get("structural_checks_passed") is not True:
        errors.append("provider_structural_checks_not_passed")
    reviewer_id = review.get("reviewer_student_id")
    if reviewer_id not in MEMBERS or review.get("reviewer_name") != MEMBERS.get(
        reviewer_id
    ):
        errors.append("official_reviewer_identity_declaration_required")
    if review.get("reviewer_confirmation") is not True:
        errors.append("reviewer_confirmation_required")
    try:
        date.fromisoformat(review.get("review_date", ""))
    except (TypeError, ValueError):
        errors.append("iso_review_date_required")
    expected_rows = {item["id"]: item for item in result.get("expectations", [])}
    expected = set(expected_rows)
    rows = review.get("rows", [])
    identifiers = [row.get("id") for row in rows]
    if (
        not expected
        or len(identifiers) != len(set(identifiers))
        or set(identifiers) != expected
    ):
        errors.append("expectation_rows_missing_extra_or_duplicated")
    failed_rows = []
    for row in rows:
        label = row.get("id", "unknown")
        original = expected_rows.get(label)
        if original and (
            row.get("expected") != original["expected"]
            or row.get("feature") != original["feature"]
        ):
            errors.append(f"{label}:benchmark_expectation_changed")
        if row.get("decision") not in {"Pass", "Fail"}:
            errors.append(f"{label}:decision_pending")
        if (
            not str(row.get("reason", "")).strip()
            or not str(row.get("evidence_reference", "")).strip()
        ):
            errors.append(f"{label}:reason_and_output_reference_required")
        if row.get("decision") == "Fail":
            failed_rows.append(label)
    return {
        "matrix_complete": not errors,
        "declared_all_pass": not errors and not failed_rows,
        "human_identity_authenticated": False,
        "semantic_truth_verified_by_tool": False,
        "errors": errors,
        "failed_expectations": failed_rows,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--result", required=True, type=Path)
    parser.add_argument("--output", type=Path, help="Write a pending review matrix")
    parser.add_argument("--validate", type=Path, help="Validate a human-filled matrix")
    args = parser.parse_args()
    if (args.output is None) == (args.validate is None):
        parser.error("choose exactly one of --output or --validate")
    if args.output:
        if args.output.exists():
            parser.error("refusing to overwrite an existing human review matrix")
        matrix = prepare_review(args.result)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(
            json.dumps(matrix, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(
            "Pending matrix written; human review and confirmation are still required."
        )
    else:
        matrix = json.loads(args.validate.read_text(encoding="utf-8"))
        outcome = validate_review(matrix, args.result)
        print(json.dumps(outcome, ensure_ascii=False, indent=2))
        if not outcome["declared_all_pass"]:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
