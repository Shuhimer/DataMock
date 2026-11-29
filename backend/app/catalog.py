BASE = "String Integer Float Decimal Boolean Date Time Datetime UUID Category".split()
PROVIDERS = {
    "Name": "name",
    "Email": "email",
    "Phone Number": "phone_number",
    "Address": "address",
    "Company": "company",
    "Department": "department",
    "Job Title": "job",
    "Country": "country",
    "City": "city",
    "Postal Code": "postcode",
    "IP Address": "ipv4",
    "URL": "url",
    "Product Name": "product",
    "Sentence": "sentence",
    "Paragraph": "paragraph",
}
NUMERIC = {"Integer", "Float", "Decimal"}
# Defaults double as field definitions for the rule editor.
RULES = {
    "Constant": {"value": "sample"},
    "Random": {},
    "Sequence": {"start": 1, "step": 1},
    "UUID": {},
    "Prefix / Suffix": {"prefix": "ID-", "suffix": "", "width": 5},
    "Pattern": {"pattern": "??-####"},
    "Enumeration": {"values": ["A", "B"]},
    "Weighted Enumeration": {"values": ["A", "B"], "weights": [0.7, 0.3]},
    "Date Range": {"start": "2024-01-01", "end": "2025-12-31"},
    "Datetime Range": {"start": "2024-01-01T00:00:00", "end": "2025-12-31T23:59:59"},
    "Faker Provider": {},
    "Formula": {"expression": "1 + 1"},
    "Reference Column": {"column": ""},
    "Uniform": {"low": 0.0, "high": 100.0},
    "Normal": {"mean": 50.0, "sd": 10.0},
    "Lognormal": {"mean": 1.0, "sd": 0.5},
    "Exponential": {"scale": 1.0},
    "Poisson": {"rate": 5.0},
    "Binomial": {"n": 10, "p": 0.5},
    "Bernoulli": {"p": 0.5},
    "Beta": {"alpha": 2.0, "beta": 5.0},
    "Gamma": {"shape": 2.0, "scale": 1.0},
    "Weibull": {"shape": 2.0},
    "Triangular": {"left": 0.0, "mode": 5.0, "right": 10.0},
}
DISTRIBUTIONS = list(RULES)[13:]


def rules_for(t):
    result = ["Constant", "Formula", "Reference Column"]
    if t in NUMERIC:
        result += ["Random", "Sequence", *DISTRIBUTIONS]
    if t in ("String", "Category"):
        result += ["Pattern", "Prefix / Suffix", "Enumeration", "Weighted Enumeration"]
    if t == "String":
        result += ["Random", "UUID"]
    if t == "UUID":
        result += ["UUID"]
    if t == "Boolean":
        result += ["Random", "Bernoulli"]
    if t == "Date":
        result += ["Date Range"]
    if t == "Datetime":
        result += ["Datetime Range"]
    if t == "Time":
        result += ["Random"]
    if t in PROVIDERS:
        result += ["Faker Provider"]
    return result
