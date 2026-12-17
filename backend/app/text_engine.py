"""Vector v2 draws independent name components from localized Faker dictionaries."""

import string
from functools import lru_cache

import numpy as np
from faker import Faker

DEPARTMENTS = {
    "en_US": ("Operations", "Engineering", "Sales", "People"),
    "ko_KR": ("생산", "개발", "영업", "인사"),
    "ja_JP": ("製造", "開発", "営業", "人事"),
}


@lru_cache(maxsize=12)
def dictionary(locale, key):
    values = next(
        getattr(p, key) for p in Faker(locale).get_providers() if hasattr(p, key)
    )
    weights = None
    if isinstance(values, dict):
        weights = np.array(list(values.values()), dtype=float)
        weights /= weights.sum()
    return np.array(list(values), dtype=object), weights


def vector_text(c, locale, rng, n):
    def draw(key):
        values, weights = dictionary(locale, key)
        return rng.choice(values, n, p=weights)

    if c.rule == "Random" and c.type == "String":
        letters = np.frombuffer(string.ascii_letters.encode(), dtype="S1")
        return (
            rng.choice(letters, (n, c.length))
            .view(f"S{c.length}")
            .reshape(n)
            .astype(str)
            .tolist()
        )
    if c.rule != "Faker Provider" or c.unique:
        return None
    if c.type == "Name":
        first, last = draw("first_names"), draw("last_names")
        if locale == "en_US":
            return (first + " " + last).tolist()
        return (last + (" " if locale == "ja_JP" else "") + first).tolist()
    if c.type == "Email":
        return [f"user{v:012x}@example.com" for v in rng.integers(0, 2**48, n).tolist()]
    if c.type == "Department":
        return rng.choice(np.array(DEPARTMENTS[locale], dtype=object), n).tolist()
    if c.type == "Job Title":
        return draw("jobs").tolist()
    if c.type == "City" and locale != "en_US":
        return draw("cities").tolist()
    return None
