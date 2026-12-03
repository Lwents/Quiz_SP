"""Decide whether a stored lesson may be replaced by the lesson file shipped with the app.

The course seed scripts create lessons from Markdown files. When a file is
rewritten, lessons already stored in the database must follow, but a lesson that
a teacher edited in the admin pages must never be overwritten.

A stored lesson is replaced only while its text is byte-for-byte one of the
earlier versions of that same file (see ``lesson_known_hashes``). A teacher's edit
changes the text, so it matches none of them and the lesson is left alone.
"""

from __future__ import annotations

import hashlib

from app.scripts.lesson_known_hashes import KNOWN_DRAFT_HASHES


def digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def is_shipped_draft(course: str, filename: str, stored_text: str) -> bool:
    """True when ``stored_text`` is an earlier shipped version of ``course/filename``."""
    return digest(stored_text) in KNOWN_DRAFT_HASHES.get(f"{course}/{filename}", ())
