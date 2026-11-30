#!/usr/bin/env python3
"""
Convert an uncompressed draw.io diagram into a starting data/toc-data.json.

Uses the same rules as the "Load a draw.io diagram" panel in the app:
  * the plain boxes along the top row are the column headings
  * every other box goes in the column whose heading it sits under
  * free-floating text boxes become a note on the nearest box
  * arrows become links (solid)

It cannot know about links you have marked as inferred, or about review notes,
so check the result and add those by hand. It writes to a NEW file by default
so it never overwrites your edited data.

Usage:
  python3 tools/drawio_to_json.py source-materials/apply-with-bath-toc.drawio data/from-drawio.json

If draw.io saved the file compressed, untick File > Properties > Compressed
in draw.io and save again first.
"""
import html
import json
import math
import re
import sys
import xml.etree.ElementTree as ET


def clean(v):
    t = re.sub(r"<[^>]+>", " ", v or "")
    t = html.unescape(t).replace(" ", " ")
    return re.sub(r"\s+", " ", t).strip()


def main(src, out):
    root = ET.parse(src).getroot()
    model = root if root.tag == "mxGraphModel" else root.find(".//mxGraphModel")
    if model is None:
        sys.exit("No uncompressed diagram found (see the note at the top of this script).")
    cells = model.findall(".//mxCell")
    verts = []
    for c in cells:
        if c.get("vertex") != "1" or not clean(c.get("value")):
            continue
        g = c.find("mxGeometry")
        if g is None:
            continue
        geo = {k: float(g.get(k, 0) or 0) for k in ("x", "y", "width", "height")}
        verts.append({"id": c.get("id"), "t": clean(c.get("value")), "g": geo, "text": (c.get("style") or "").startswith("text;")})
    boxes = [v for v in verts if not v["text"]]
    min_y = min(v["g"]["y"] for v in boxes)
    heads = sorted([v for v in boxes if v["g"]["y"] <= min_y + 15 and v["g"]["height"] <= 50], key=lambda v: v["g"]["x"])
    cx = lambda v: v["g"]["x"] + v["g"]["width"] / 2
    cy = lambda v: v["g"]["y"] + v["g"]["height"] / 2
    nodes = []
    for v in boxes:
        if v in heads:
            continue
        col = min(range(len(heads)), key=lambda i: abs(cx(heads[i]) - cx(v)))
        nodes.append({"id": v["id"], "c": col, "t": v["t"], "_v": v})
    nodes.sort(key=lambda n: (n["c"], n["_v"]["g"]["y"]))
    for tv in (v for v in verts if v["text"]):
        best = min(nodes, key=lambda n: math.hypot(cx(n["_v"]) - cx(tv), cy(n["_v"]) - cy(tv)))
        best["note"] = (best.get("note", "") + " " + tv["t"]).strip()
    ids = {n["id"] for n in nodes}
    edges = [[c.get("source"), c.get("target")] for c in cells if c.get("edge") == "1" and c.get("source") in ids and c.get("target") in ids]
    for n in nodes:
        del n["_v"]
    data = {"title": "Theory of change", "cols": [h["t"] for h in heads], "nodes": nodes, "edges": edges, "review": []}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"Wrote {out}: {len(nodes)} boxes in {len(heads)} columns, {len(edges)} links.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
