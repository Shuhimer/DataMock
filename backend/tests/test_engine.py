import pytest
from pydantic import ValidationError
from backend.app.schema import Dataset
from backend.app.engine import sample
from backend.app.main import templates
from backend.app.catalog import BASE, PROVIDERS, DISTRIBUTIONS
from backend.app.expressions import Expression


def ds(t="Integer", rule="Sequence", params=None, **kw):
    return Dataset(
        name="fixture",
        rows=1000,
        columns=[dict(name="x", type=t, rule=rule, params=params or {}, **kw)],
    )


@pytest.mark.parametrize("template", templates(), ids=lambda t: t["schema"]["name"])
def test_template(template):
    schema = Dataset(**template["schema"])
    assert sample(schema, 20) == sample(schema, 20)


@pytest.mark.parametrize("t", BASE + list(PROVIDERS))
def test_type(t):
    rule = {
        "UUID": "UUID",
        "Date": "Date Range",
        "Datetime": "Datetime Range",
        "Category": "Enumeration",
    }.get(t, "Faker Provider" if t in PROVIDERS else "Random")
    for locale in ("en_US", "ko_KR", "ja_JP"):
        schema = ds(t, rule)
        schema.locale = locale
        result = sample(schema, 20)
        assert len(result["rows"]) == 20
        if t == "Email":
            assert all(r["x"].endswith("@example.com") for r in result["rows"])


@pytest.mark.parametrize("rule", DISTRIBUTIONS)
def test_distribution(rule):
    assert sample(ds("Float", rule), 100)["statistics"]["x"]["count"] == 100


@pytest.mark.parametrize(
    "rule,param",
    [
        ("Normal", {"sd": 0}),
        ("Uniform", {"low": 200}),
        ("Binomial", {"p": 1.1}),
        ("Beta", {"beta": 0}),
        ("Triangular", {"mode": 100}),
    ],
)
def test_invalid(rule, param):
    with pytest.raises(ValidationError):
        ds("Float", rule, param)


@pytest.mark.parametrize(
    "src",
    [
        "x.__class__",
        "__import__('os')",
        "x[0]",
        "sum(x for x in y)",
        "lambda: 1",
        "2 ** 99",
    ],
)
def test_safe_language(src):
    with pytest.raises(ValueError):
        Expression(src)


def test_relations():
    d = Dataset(
        name="test",
        columns=[
            dict(
                name="z", type="Float", rule="Formula", params={"expression": "x * 2"}
            ),
            dict(name="x", type="Integer", rule="Sequence"),
        ],
    )
    assert sample(d, 1)["rows"] == [{"z": 2.0, "x": 1}]
    with pytest.raises(ValidationError, match="Circular"):
        Dataset(
            name="test",
            columns=[
                dict(
                    name="x",
                    type="Integer",
                    rule="Reference Column",
                    params={"column": "x"},
                )
            ],
        )


def test_quality():
    d = ds("Float", "Normal", null_ratio=0.2, outlier_ratio=0.2)
    result = sample(d, 1000)
    assert 150 < result["statistics"]["x"]["null_count"] < 250
    assert 105 < sum(bool(m) for m in result["outliers"]) < 210
    d = ds()
    d.shuffle = True
    d.duplicate_ratio = 0.15
    assert sample(d, 1000)["statistics"]["x"]["unique"] == 850
    with pytest.raises(ValidationError):
        ds("Integer", "Random", unique=True)
    assert sample(ds(unique=True), 1000)["statistics"]["x"]["unique"] == 1000


def test_null_formula():
    d = Dataset(
        name="null",
        columns=[
            dict(name="x", type="Integer", rule="Sequence", null_ratio=1),
            dict(
                name="y",
                type="Integer",
                rule="Formula",
                params={"expression": "coalesce(x, 2)"},
            ),
        ],
    )
    assert sample(d, 1)["rows"] == [dict(x=None, y=2)]


@pytest.mark.parametrize("ratio", [0.0001, 0.55, 0.9999])
def test_duplicate_allocation_across_pages(ratio):
    import math
    from backend.app.engine import pages

    schema = ds()
    schema.rows = 5001
    schema.duplicate_ratio = ratio
    schema.shuffle = True
    all_values = [x for data, _ in pages(schema) for x in data["x"]]
    assert len(all_values) == 5001
    assert len(set(all_values)) == 5001 - math.floor(5001 * ratio)
    assert [r["x"] for r in sample(schema, 100)["rows"]] == all_values[:100]


def test_seed_independence_and_normal_moments():
    schema = ds("Float", "Normal", {"mean": 20, "sd": 3})
    original = sample(schema, 1000)
    assert abs(original["statistics"]["x"]["mean"] - 20) < 0.4
    assert abs(original["statistics"]["x"]["sd"] - 3) < 0.3
    schema.columns.insert(
        0, ds("String", "Pattern").columns[0].model_copy(update={"name": "unrelated"})
    )
    assert [r["x"] for r in sample(schema, 1000)["rows"]] == [
        r["x"] for r in original["rows"]
    ]
    schema.seed += 1
    assert sample(schema, 1)["rows"][0]["x"] != original["rows"][0]["x"]


def test_version_and_conflicts():
    with pytest.raises(ValidationError):
        Dataset.model_validate({**ds().model_dump(), "schema_version": 2})
    with pytest.raises(ValidationError, match="unique conflicts"):
        ds(unique=True, null_ratio=0.1)
    with pytest.raises(ValidationError, match="unique conflicts"):
        Dataset.model_validate({**ds(unique=True).model_dump(), "duplicate_ratio": 0.1})
    with pytest.raises(ValidationError, match="weights"):
        ds("Category", "Weighted Enumeration", {"values": ["x"], "weights": [0, 1]})
