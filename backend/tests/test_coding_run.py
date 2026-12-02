"""Practice runs: "Run" before "Submit" on a coding challenge.

A run is judged on the challenge's sample cases only. It shares the judge
pipeline with a submission but is never an attempt: it does not count toward
max_attempts or submit pacing and stays out of analytics and review.
"""

import uuid

import pytest
from fastapi import HTTPException

from app.models.coding_assessment import CodingJudgeJob, CodingSubmission, CodingTestCase
from app.models.user import User
from app.services import coding_analytics_service as analytics
from app.services import coding_assessment_service as coding
from app.services import coding_review_service as review
from tests.test_coding_analytics import _enrol, _publish
from tests.test_coding_assessments import INTERNAL, ROOT, _author, _course, _definition


def _key() -> str:
    return f"run-key-{uuid.uuid4().hex[:12]}"


def _setup(client, db, make_user, as_user):
    instructor, course = _course(db, make_user)
    slug = _publish(client, course, instructor, as_user)
    student = make_user(role="student")
    _enrol(db, course, student)
    return instructor, course, slug, student


def _run(client, as_user, student, slug, key=None, source="print(5)\n"):
    as_user(student)
    return client.post(
        f"{ROOT}/challenges/{slug}/run",
        json={"language": "python", "source_code": source, "idempotency_key": key or _key()},
    )


def _submit(client, as_user, student, slug, key=None):
    as_user(student)
    return client.post(
        f"{ROOT}/challenges/{slug}/submissions",
        json={"language": "python", "source_code": "print(5)\n", "idempotency_key": key or _key()},
    )


def _claim(client):
    from app.main import app
    from app.routers.coding_judge_internal import require_code_runner

    app.dependency_overrides[require_code_runner] = lambda: None
    response = client.post(f"{INTERNAL}/jobs/claim", json={"judge_version": "runner-1.0"})
    assert response.status_code == 200, response.text
    return response.json()["job"]


def _complete(client, job, outputs):
    results = [
        {
            "test_case_id": case["id"],
            "status": "completed",
            "actual_output": outputs[index],
            "execution_ms": 12,
            "memory_kb": 9000,
        }
        for index, case in enumerate(job["test_cases"])
    ]
    response = client.post(
        f"{INTERNAL}/jobs/{job['job_id']}/complete",
        json={"lease_token": job["lease_token"], "results": results},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _cases(db, slug):
    from app.models.coding_assessment import CodingChallenge

    challenge = db.query(CodingChallenge).filter_by(slug=slug).one()
    rows = {row.visibility: row for row in db.query(CodingTestCase).filter_by(challenge_id=challenge.id)}
    return rows["sample"], rows["hidden"]


def _detail(client, as_user, student, submission_id):
    as_user(student)
    response = client.get(f"{ROOT}/submissions/{submission_id}")
    assert response.status_code == 200, response.text
    return response.json()


def test_run_executes_the_sample_cases_and_returns_the_output(client, db, make_user, as_user):
    _, _, slug, student = _setup(client, db, make_user, as_user)
    sample, _ = _cases(db, slug)

    response = _run(client, as_user, student, slug, source="print(2 + 3)\n")

    assert response.status_code == 202, response.text
    run = response.json()
    assert run["is_practice"] is True and run["status"] == "queued"
    # Request models trim surrounding whitespace.
    assert run["source_code"] == "print(2 + 3)"

    job = _claim(client)
    assert job["submission_id"] == run["id"]
    assert [case["id"] for case in job["test_cases"]] == [sample.id]
    _complete(client, job, ["5\n"])

    detail = _detail(client, as_user, student, run["id"])
    assert detail["status"] == "passed" and detail["is_practice"] is True
    assert detail["passed_cases"] == 1 and detail["total_cases"] == 1
    assert detail["results"][0]["visibility"] == "sample"
    assert detail["results"][0]["actual_output"].strip() == "5"  # judge results are trimmed
    assert detail["results"][0]["status"] == "passed"


def test_run_reports_a_runtime_error_so_the_learner_can_see_what_went_wrong(client, db, make_user, as_user):
    _, _, slug, student = _setup(client, db, make_user, as_user)

    run = _run(client, as_user, student, slug).json()
    job = _claim(client)
    response = client.post(
        f"{INTERNAL}/jobs/{job['job_id']}/complete",
        json={
            "lease_token": job["lease_token"],
            "results": [
                {
                    "test_case_id": job["test_cases"][0]["id"],
                    "status": "runtime_error",
                    "actual_output": "",
                    "stderr": "TypeError: unsupported operand type(s) for +: 'str' and 'int'",
                }
            ],
        },
    )
    assert response.status_code == 200, response.text

    detail = _detail(client, as_user, student, run["id"])
    assert detail["status"] == "failed"
    assert detail["results"][0]["status"] == "runtime_error"
    assert "TypeError" in detail["results"][0]["stderr"]


def test_run_is_never_an_attempt(client, db, make_user, as_user):
    _, _, slug, student = _setup(client, db, make_user, as_user)
    as_user(student)
    assert client.get(f"{ROOT}/challenges/{slug}").json()["attempts_used"] == 0

    # The challenge allows 3 attempts; more runs than that must still be fine.
    for _ in range(4):
        assert _run(client, as_user, student, slug).status_code == 202
        _complete(client, _claim(client), ["5\n"])

    assert client.get(f"{ROOT}/challenges/{slug}").json()["attempts_used"] == 0
    row = next(item for item in coding.list_for_learner(db, student) if item["slug"] == slug)
    assert row["attempts_used"] == 0
    assert analytics.learner_progress(db, student)["summary"]["challenges_attempted"] == 0
    assert db.query(CodingSubmission).filter(CodingSubmission.is_practice.is_(False)).count() == 0

    # A real submission still gets the full allowance and becomes attempt 1.
    assert _submit(client, as_user, student, slug).status_code == 202
    assert client.get(f"{ROOT}/challenges/{slug}").json()["attempts_used"] == 1


def test_hidden_cases_never_reach_the_worker_or_the_run_result(client, db, make_user, as_user):
    _, _, slug, student = _setup(client, db, make_user, as_user)
    sample, hidden = _cases(db, slug)

    run = _run(client, as_user, student, slug).json()
    job = _claim(client)
    assert hidden.id not in [case["id"] for case in job["test_cases"]]

    # A worker that answers about a hidden case is refused, so a run can never
    # be completed with — or leak — a hidden case's result.
    smuggled = client.post(
        f"{INTERNAL}/jobs/{job['job_id']}/complete",
        json={
            "lease_token": job["lease_token"],
            "results": [
                {"test_case_id": sample.id, "status": "completed", "actual_output": "5\n"},
                {"test_case_id": hidden.id, "status": "completed", "actual_output": "42\n"},
            ],
        },
    )
    assert smuggled.status_code == 422, smuggled.text

    _complete(client, job, ["5\n"])
    results = _detail(client, as_user, student, run["id"])["results"]
    assert [result["test_case_id"] for result in results] == [sample.id]

    # A graded attempt still covers every case, hidden ones included.
    submission = _submit(client, as_user, student, slug).json()
    job = _claim(client)
    assert {case["id"] for case in job["test_cases"]} == {sample.id, hidden.id}
    _complete(client, job, ["5\n", "42\n"])
    assert _detail(client, as_user, student, submission["id"])["status"] == "passed"


def test_analytics_and_review_see_attempts_only(client, db, make_user, as_user):
    _, course, slug, student = _setup(client, db, make_user, as_user)
    instructor = db.get(User, course.post_author)

    run = _run(client, as_user, student, slug).json()
    _complete(client, _claim(client), ["5\n"])

    with pytest.raises(HTTPException) as refused:
        review.request_review(db, run["id"], student)
    assert refused.value.status_code == 422
    assert review.review_queue(db, course.id, instructor)["count"] == 0

    # A passed run is not a pass for the instructor's metrics.
    assert _challenge_metrics(db, course, instructor, slug)["learners_attempted"] == 0

    submission = _submit(client, as_user, student, slug).json()
    _complete(client, _claim(client), ["5\n", "42\n"])

    progress = next(item for item in analytics.learner_progress(db, student)["challenges"] if item["slug"] == slug)
    assert progress["attempts"] == 1 and progress["passed"] is True
    assert _challenge_metrics(db, course, instructor, slug)["learners_attempted"] == 1

    # A graded attempt can be reviewed; the queue lists exactly that one.
    review.request_review(db, submission["id"], student)
    queue = review.review_queue(db, course.id, instructor)
    assert queue["count"] == 1 and queue["items"][0]["submission_id"] == submission["id"]


def _challenge_metrics(db, course, instructor, slug):
    return next(
        item for item in analytics.instructor_metrics(db, course.id, instructor)["challenges"] if item["slug"] == slug
    )


def test_run_guards(client, db, make_user, as_user):
    instructor, course, slug, student = _setup(client, db, make_user, as_user)

    stranger = make_user(role="student")
    assert _run(client, as_user, stranger, slug).status_code == 403

    as_user(stranger)
    assert client.post(f"{ROOT}/challenges/no-such-challenge/run", json={
        "language": "python", "source_code": "print(1)", "idempotency_key": _key(),
    }).status_code == 404

    # Wrong language for the challenge.
    as_user(student)
    assert client.post(f"{ROOT}/challenges/{slug}/run", json={
        "language": "java", "source_code": "print(1)", "idempotency_key": _key(),
    }).status_code == 422

    # A challenge with no sample case has nothing a run may execute.
    definition = _definition()
    definition["title"] = "Hidden cases only"
    definition["test_cases"] = [case for case in definition["test_cases"] if case["visibility"] == "hidden"]
    _author(client, instructor)
    created = client.post(f"{ROOT}/courses/{course.id}/challenges", json=definition)
    assert created.status_code == 201, created.text
    hidden_only = client.post(
        f"{ROOT}/challenges/{created.json()['id']}/action",
        json={"action": "publish", "version": created.json()["version"], "reason": "Reviewed"},
    ).json()["slug"]
    response = _run(client, as_user, student, hidden_only)
    assert response.status_code == 422, response.text
    assert "no sample cases" in response.json()["detail"]
    assert db.query(CodingJudgeJob).count() == 0


def test_run_is_idempotent_per_key(client, db, make_user, as_user):
    _, _, slug, student = _setup(client, db, make_user, as_user)

    first = _run(client, as_user, student, slug, key="same-run-key-0001")
    second = _run(client, as_user, student, slug, key="same-run-key-0001")

    assert first.status_code == second.status_code == 202
    assert first.json()["id"] == second.json()["id"]
    assert db.query(CodingJudgeJob).count() == 1

    # A run key is its own namespace: it is not a submission key.
    as_user(student)
    reused = client.post(
        f"{ROOT}/challenges/{slug}/submissions",
        json={"language": "python", "source_code": "print(5)\n", "idempotency_key": "same-run-key-0001"},
    )
    assert reused.status_code == 202 and reused.json()["is_practice"] is False


def test_runs_are_paced_on_their_own_counter_and_never_block_a_submission(client, db, make_user, as_user):
    _, _, slug, student = _setup(client, db, make_user, as_user)
    limit = coding.RUNS_PER_MINUTE

    for _ in range(limit):
        assert _run(client, as_user, student, slug).status_code == 202
    refused = _run(client, as_user, student, slug)
    assert refused.status_code == 429, refused.text
    assert refused.headers["Retry-After"] == str(coding.RETRY_AFTER_SECONDS)

    # Submit pacing counts submissions only, so the burst of runs left it untouched.
    assert _submit(client, as_user, student, slug).status_code == 202


def test_runs_are_judged_after_real_submissions(client, db, make_user, as_user):
    _, _, slug, student = _setup(client, db, make_user, as_user)

    run = _run(client, as_user, student, slug).json()
    submission = _submit(client, as_user, student, slug).json()

    assert _claim(client)["submission_id"] == submission["id"]
    assert _claim(client)["submission_id"] == run["id"]
