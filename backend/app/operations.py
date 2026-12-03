"""Operations shared by REST, MCP, and the schema assistant."""

from .catalog import BASE, PROVIDERS, RULES, rules_for
from .engine import sample
from .jobs import ROOT
from .schema import Dataset


def catalog():
    return {
        "types": {t: rules_for(t) for t in BASE + list(PROVIDERS)},
        "generators": RULES,
    }


def templates():
    return [
        {
            "group": p.parent.name,
            "schema": Dataset.model_validate_json(p.read_text()).model_dump(),
        }
        for p in sorted((ROOT / "templates").glob("*/*.json"))
    ]


def template(name: str):
    for entry in templates():
        if entry["schema"]["name"] == name:
            return entry["schema"]
    raise ValueError("Unknown template name")


def preview(ds: Dataset, limit: int):
    if not 1 <= limit <= 1000:
        raise ValueError("Preview limit must be between 1 and 1000")
    return sample(ds, limit)


def validate(ds: Dataset):
    preview(ds, 1)
    return {"valid": True, "schema": ds.model_dump()}
