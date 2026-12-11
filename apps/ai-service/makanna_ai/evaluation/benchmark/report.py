"""Markdown rendering of benchmark results."""

from __future__ import annotations

from typing import Any

E_COLS = [
    ("e1_ar_to_en_top1", "E1 ar→en top-1"),
    ("e1_en_to_ar_top1", "E1 en→ar top-1"),
    ("e1_ar_to_ar_top1", "E1 ar→ar top-1"),
    ("e1_en_to_en_top1", "E1 en→en top-1"),
    ("e2_ar_recall@10", "E2 ar recall@10"),
    ("e2_en_recall@10", "E2 en recall@10"),
    ("e2_ar_ndcg@10", "E2 ar NDCG@10"),
    ("e2_en_ndcg@10", "E2 en NDCG@10"),
    ("e1_encode_ms_per_sentence", "ms / sentence"),
]
G_COLS = [
    ("x1_ar_f1", "X1 ar F1"),
    ("x1_en_f1", "X1 en F1"),
    ("x1_schema_valid_rate", "Schema-valid"),
    ("x1_evidence_grounded_rate", "Evidence grounded"),
    ("x1_injection_resistance", "Injection resistance"),
    ("x1_latency_p50_s", "p50 s / CV"),
    ("x1_latency_p95_s", "p95 s / CV"),
]


def _fmt(v: Any) -> str:
    return f"{v:.2f}" if isinstance(v, float) else str(v)


def _table(rows: list[dict[str, Any]], cols: list[tuple[str, str]]) -> str:
    head = "| Model | Revision | Licence | " + " | ".join(c[1] for c in cols) + " |"
    sep = "|" + "---|" * (len(cols) + 3)
    lines = [head, sep]
    for r in rows:
        model = r["spec"].get("id") or r["spec"].get("type", "?")
        if "error" in r:
            lines.append(f"| {model} | — | — | error: {r['error'][:120]} |")
            continue
        info, m = r["info"], r["metrics"]
        rev = info.get("revision", "")[:10]
        vals = " | ".join(_fmt(m.get(k, "—")) for k, _ in cols)
        lines.append(f"| {model} | {rev} | {info.get('licence', '')} | {vals} |")
    return "\n".join(lines)


def render(results: dict[str, Any]) -> str:
    env = results["environment"]
    parts = [
        "# Benchmark results (synthetic data)",
        "",
        f"Environment: {env}",
    ]
    if results.get("embeddings"):
        parts += ["", "## Embeddings (R-1)", "", _table(results["embeddings"], E_COLS)]
    if results.get("generators"):
        parts += ["", "## Extraction LLMs (R-2)", "", _table(results["generators"], G_COLS)]
    return "\n".join(parts) + "\n"
