#!/usr/bin/env python3
"""Check public picker responses; the child endpoint may log profile opens."""

import json
import sys
from urllib.parse import urlencode
from urllib.request import urlopen


base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18763").rstrip("/")


def get(action, **params):
    query = urlencode({"action": action, **params})
    with urlopen(f"{base}/api.php?{query}", timeout=10) as response:
        return json.load(response)


home = get("home")
assert home["children"], "No public profiles returned"
assert home["grades"], "No class filters returned"
private = {"full_name", "school", "owner_school", "owner_name", "total_stars", "attempts_count"}
for child in home["children"]:
    assert private.isdisjoint(child), f"Unexpected public child fields: {private & child.keys()}"
    assert {"slug", "name", "avatar_emoji", "grade_id"} <= child.keys()
for grade in home["grades"]:
    assert private.isdisjoint(grade), f"Unexpected public grade fields: {private & grade.keys()}"

detail = get("child", slug=home["children"][0]["slug"])
assert private.isdisjoint(detail["child"]), "Child detail exposes private fields"
assert {"id", "slug", "name", "is_tk"} <= detail["child"].keys()
for grade in detail["grades"]:
    assert private.isdisjoint(grade), "Child class exposes private fields"

grade_id = detail["grades"][0]["id"]
listing = get("grade_exams", grade_id=grade_id, child_slug=detail["child"]["slug"])
assert private.isdisjoint(listing["grade"]), "Class listing exposes private fields"
assert private.isdisjoint(listing["child"]), "Class listing exposes private child fields"
if listing["exams"]:
    exam = get("exam", exam_id=listing["exams"][0]["id"], child_slug=detail["child"]["slug"])
    assert private.isdisjoint(exam["child"]), "Package detail exposes private child fields"

print(f"PASS: {len(home['children'])} profiles, {len(home['grades'])} classes; public picker/class/package omit private fields")
