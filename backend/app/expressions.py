import ast
import math
import operator
from datetime import datetime, timedelta

OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
    ast.Eq: operator.eq,
    ast.NotEq: operator.ne,
    ast.Lt: operator.lt,
    ast.Gt: operator.gt,
    ast.LtE: operator.le,
    ast.GtE: operator.ge,
}
FUNCS = {
    "abs": abs,
    "round": round,
    "min": min,
    "max": max,
    "sqrt": math.sqrt,
    "coalesce": lambda a, b: b if a is None else a,
    "add_seconds": lambda a, b: (
        datetime.fromisoformat(a) + timedelta(seconds=b)
    ).isoformat(),
}


class Expression:
    def __init__(self, source):
        if len(source) > 500:
            raise ValueError("Expression exceeds 500 characters")
        try:
            self.root = ast.parse(source, mode="eval").body
        except SyntaxError as e:
            raise ValueError("Invalid formula syntax") from e
        self.dependencies = set()
        self.fn = self.compile(self.root)

    def compile(self, node):
        if isinstance(node, ast.Constant) and type(node.value) in (
            int,
            float,
            str,
            bool,
            type(None),
        ):
            if type(node.value) is int and node.value.bit_length() > 53:
                raise ValueError("Integer literal too large")
            return lambda row: node.value
        if isinstance(node, ast.Name):
            self.dependencies.add(node.id)
            return lambda row: row[node.id]
        if isinstance(node, ast.IfExp):
            cond, yes, no = map(self.compile, (node.test, node.body, node.orelse))
            return lambda row: yes(row) if cond(row) else no(row)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            arg = self.compile(node.operand)
            return lambda row: (
                None
                if (v := arg(row)) is None
                else (-v if isinstance(node.op, ast.USub) else +v)
            )
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id in FUNCS
            and not node.keywords
        ):
            name = node.func.id
            args = [self.compile(x) for x in node.args]
            bounds = {
                "round": (1, 2),
                "min": (2, 8),
                "max": (2, 8),
                "coalesce": (2, 2),
                "add_seconds": (2, 2),
            }
            lo, hi = bounds.get(name, (1, 1))
            if not lo <= len(args) <= hi:
                raise ValueError(f"Invalid argument count for {name}")

            def call(row):
                values = [f(row) for f in args]
                if name != "coalesce" and None in values:
                    return None
                return FUNCS[name](*values)

            return call
        if isinstance(node, ast.BinOp):
            op, left, right = type(node.op), node.left, node.right
        elif isinstance(node, ast.Compare) and len(node.ops) == 1:
            op, left, right = type(node.ops[0]), node.left, node.comparators[0]
        else:
            raise ValueError("Unsupported formula expression")
        if op not in OPS:
            raise ValueError("Unsupported formula operator")
        a, b = self.compile(left), self.compile(right)

        def binary(row):
            x, y = a(row), b(row)
            if x is None or y is None:
                return None
            if isinstance(x, str) or isinstance(y, str):
                if op in (ast.Mult, ast.Mod, ast.Div, ast.Sub):
                    raise ValueError("Invalid string operation")
                if op is ast.Add and len(x) + len(y) > 8192:
                    raise ValueError("String result too long")
            value = OPS[op](x, y)
            if isinstance(value, int) and value.bit_length() > 128:
                raise ValueError("Integer result too large")
            return value

        return binary
