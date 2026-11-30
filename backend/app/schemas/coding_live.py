"""Commands for pushing Utporul coding challenges into live class sessions."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Command(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class LivePushIn(Command):
    challenge_id: int = Field(gt=0)
    graded: bool = False
    instructions: str = Field(default="", max_length=2000)
    model_solution: str = Field(default="", max_length=65536)


class LiveQuickPushIn(Command):
    """A task typed by the instructor during the class (nothing pre-published).

    With an expected output the run is marked pass/fail against it. Without
    one, every learner's run is simply shown to the instructor with its output.
    """

    title: str = Field(min_length=1, max_length=200)
    problem: str = Field(min_length=1, max_length=4000)
    language: Literal["python", "javascript", "typescript", "java", "cpp", "c"]
    starter_code: str = Field(default="", max_length=20000)
    sample_input: str = Field(default="", max_length=5000)
    expected_output: str = Field(default="", max_length=5000)
    graded: bool = False
    model_solution: str = Field(default="", max_length=65536)
