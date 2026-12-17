"""Only durable job fields are allowed across a service restart."""

import os
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Record(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)
    version: Literal[1]
    mode: Literal["private", "local"]
    id: str = Field(pattern="^[a-f0-9]{32}$")
    request_id: str | None
    fingerprint: str | None
    owner: str
    selected_user: str | None
    filename: str = Field(pattern=r"^[\w .-]{1,96}\.[a-z]+$")
    status: Literal["Pending", "Running", "Completed", "Cancelled", "Failed"]
    start: float
    end: float | None
    completed: int = Field(ge=0)
    total: int = Field(gt=0)
    size: int = Field(ge=0)
    error: str | None

    @model_validator(mode="after")
    def consistent(self):
        if bool(self.request_id) != bool(self.fingerprint):
            raise ValueError("Invalid integration metadata")
        if (self.end is None) != (self.status in ("Running", "Pending")):
            raise ValueError("Invalid completion time")
        if self.completed > self.total or (
            self.status == "Completed" and self.completed != self.total
        ):
            raise ValueError("Invalid progress")
        return self


def persist(job):
    record = Record.model_validate({k: job[k] for k in Record.model_fields})
    path = job["path"].with_suffix(".json")
    tmp = path.with_suffix(".tmp")
    try:
        with tmp.open("x", encoding="utf-8") as stream:
            stream.write(record.model_dump_json())
            stream.flush()
            os.fsync(stream.fileno())
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
