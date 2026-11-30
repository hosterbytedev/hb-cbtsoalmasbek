#!/usr/bin/env python3
"""
Sample Seeder for HB CBT Soal Masbek (https://github.com/hosterbytedev/hb-cbtsoalmasbek)
Creates a ready-to-try SQLite database with:
- 3 sample child profiles (SD Kelas 4, SD Kelas 3, TK B)
- 3 sample practice/exam packets (including SVG visual questions for TK B)
- Default Parent PIN: 2026 | Default Sound: OFF (0)
"""

import hashlib
import json
import os
import sqlite3
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB = os.path.join(BASE_DIR, "public", "storage", "cbt3r.sqlite")


def svg_apples(count: int) -> str:
    w = max(240, count * 64 + 32)
    items = []
    for i in range(count):
        cx = 32 + i * 64 + 16
        items.append(
            f'<g transform="translate({cx},48)">'
            '<path d="M-2,-20 C-2,-28 6,-30 10,-26" fill="none" stroke="#8B5A2B" stroke-width="3.5" stroke-linecap="round"/>'
            '<ellipse cx="8" cy="-22" rx="7" ry="3.5" transform="rotate(-25 8 -22)" fill="#58CC02"/>'
            '<path d="M0,-16 C-14,-22 -22,-7 -19,9 C-15,21 -5,24 0,19 C5,24 15,21 19,9 C22,-7 14,-22 0,-16 Z" fill="#FF4B4B" stroke="#B82525" stroke-width="2"/>'
            '</g>'
        )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} 96" width="{w}" height="96" role="img">'
        f'<rect x="4" y="4" width="{w-8}" height="88" rx="16" fill="#F9FBFF" stroke="#DCE7F5" stroke-width="3"/>'
        + "".join(items)
        + "</svg>"
    )


def main():
    db_path = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else DEFAULT_DB
    force = "--force" in sys.argv
    os.makedirs(os.path.dirname(os.path.abspath(db_path)), exist_ok=True)
    if os.path.exists(db_path):
        if not force:
            print(f"Database already exists at {db_path}. Pass --force to overwrite.")
            sys.exit(1)
        os.remove(db_path)

    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.executescript("""
        PRAGMA foreign_keys = ON;
        CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE children (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            full_name TEXT NOT NULL,
            school TEXT NOT NULL DEFAULT '',
            avatar_emoji TEXT NOT NULL DEFAULT '🐣',
            theme_color TEXT NOT NULL DEFAULT '#1CB0F6',
            theme_dark TEXT NOT NULL DEFAULT '#1899D6',
            active_grade_label TEXT NOT NULL DEFAULT '',
            is_tk INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE grades (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            academic_year TEXT NOT NULL DEFAULT 'TP 2026/2027',
            is_active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
        );
        CREATE TABLE exams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            grade_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            subject TEXT NOT NULL,
            exam_date TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Latihan Ulangan',
            description TEXT NOT NULL DEFAULT '',
            duration_minutes INTEGER NOT NULL DEFAULT 0,
            default_mode TEXT NOT NULL DEFAULT 'cbt',
            is_published INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (grade_id) REFERENCES grades(id) ON DELETE CASCADE
        );
        CREATE TABLE questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_id INTEGER NOT NULL,
            number INTEGER NOT NULL,
            question_text TEXT NOT NULL,
            question_visual TEXT NOT NULL DEFAULT '',
            options_json TEXT NOT NULL,
            correct_key TEXT NOT NULL,
            explanation TEXT NOT NULL DEFAULT '',
            difficulty TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            exam_id INTEGER NOT NULL,
            mode TEXT NOT NULL DEFAULT 'cbt',
            score INTEGER NOT NULL,
            stars INTEGER NOT NULL DEFAULT 0,
            correct_count INTEGER NOT NULL,
            wrong_count INTEGER NOT NULL,
            total_questions INTEGER NOT NULL,
            duration_seconds INTEGER NOT NULL DEFAULT 0,
            answers_json TEXT NOT NULL,
            finished_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            difficulty_filter TEXT NOT NULL DEFAULT 'all',
            review_snapshot_json TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE drafts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            exam_id INTEGER NOT NULL,
            mode TEXT NOT NULL DEFAULT 'cbt',
            difficulty_filter TEXT NOT NULL DEFAULT 'all',
            current_index INTEGER NOT NULL DEFAULT 0,
            elapsed_seconds INTEGER NOT NULL DEFAULT 0,
            question_order_json TEXT NOT NULL DEFAULT '[]',
            answers_json TEXT NOT NULL DEFAULT '{}',
            checked_json TEXT NOT NULL DEFAULT '{}',
            flagged_json TEXT NOT NULL DEFAULT '{}',
            answered_count INTEGER NOT NULL DEFAULT 0,
            total_questions INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            ip_address TEXT NOT NULL DEFAULT '',
            device_info TEXT NOT NULL DEFAULT '',
            live_status TEXT NOT NULL DEFAULT 'paused',
            UNIQUE(child_id, exam_id),
            FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            event_type TEXT NOT NULL,
            child_name TEXT NOT NULL DEFAULT '',
            exam_title TEXT NOT NULL DEFAULT '',
            subject TEXT NOT NULL DEFAULT '',
            detail TEXT NOT NULL DEFAULT '',
            ip_address TEXT NOT NULL DEFAULT '',
            device_info TEXT NOT NULL DEFAULT '',
            user_agent TEXT NOT NULL DEFAULT ''
        );
    """)

    # Default Parent PIN: 2026 | Sound: OFF (0)
    cur.execute("INSERT INTO settings (key, value) VALUES ('parent_pin_hash', ?)", (hashlib.sha256(b"cbt3r-pin:2026").hexdigest(),))
    cur.execute("INSERT INTO settings (key, value) VALUES ('sound_enabled', '0')")

    children_seed = [
        ("kakak", "Kakak", "Siswa Contoh SD Kelas 4", "SD Contoh", "🚀", "#1CB0F6", "#1899D6", "Kelas 4", 0, 1),
        ("tengah", "Adik SD", "Siswa Contoh SD Kelas 3", "SD Contoh", "🦋", "#A560E8", "#7E3CC2", "Kelas 3", 0, 2),
        ("bungsu", "Adik TK", "Siswa Contoh TK B", "TK Contoh", "🌸", "#FF6EB4", "#D94892", "TK B", 1, 3),
    ]
    child_ids = {}
    for row in children_seed:
        cur.execute("""
            INSERT INTO children (slug, name, full_name, school, avatar_emoji, theme_color, theme_dark, active_grade_label, is_tk, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, row)
        child_ids[row[0]] = cur.lastrowid

    grade_ids = {}
    for slug, gname in [("kakak", "Kelas 4"), ("tengah", "Kelas 3"), ("bungsu", "TK B")]:
        cur.execute("INSERT INTO grades (child_id, name, academic_year, is_active, sort_order) VALUES (?, ?, 'TP 2026/2027', 1, 1)", (child_ids[slug], gname))
        grade_ids[slug] = cur.lastrowid

    def add_exam(slug, title, subject, category, default_mode, qs):
        cur.execute("""
            INSERT INTO exams (grade_id, title, subject, exam_date, category, description, duration_minutes, default_mode, is_published)
            VALUES (?, ?, ?, date('now', '+7 hours'), ?, ?, 0, ?, 1)
        """, (grade_ids[slug], title, subject, category, f"Contoh paket {subject} ({len(qs)} soal).", default_mode))
        eid = cur.lastrowid
        for q in qs:
            cur.execute("""
                INSERT INTO questions (exam_id, number, question_text, question_visual, options_json, correct_key, explanation, difficulty)
                VALUES (?, ?, ?, ?, ?, ?, ?, '')
            """, (eid, q["number"], q["text"], q.get("visual", ""), json.dumps(q["options"], ensure_ascii=False), q["key"], q.get("exp", "")))

    add_exam("kakak", "Contoh Latihan Matematika Kelas 4", "Matematika", "Latihan Harian", "cbt", [
        {"number": 1, "text": "Hasil dari 24 × 5 adalah ....",
         "options": [{"key": "A", "text": "100"}, {"key": "B", "text": "120"}, {"key": "C", "text": "125"}, {"key": "D", "text": "140"}],
         "key": "B", "exp": "24 × 5 = (20 × 5) + (4 × 5) = 100 + 20 = 120."},
        {"number": 2, "text": "Pecahan senilai dengan 1/2 adalah ....",
         "options": [{"key": "A", "text": "2/4"}, {"key": "B", "text": "2/3"}, {"key": "C", "text": "3/5"}, {"key": "D", "text": "1/4"}],
         "key": "A", "exp": "Pembilang dan penyebut dikali 2 menghasilkan 2/4."},
        {"number": 3, "text": "Keliling persegi dengan panjang sisi 9 cm adalah ....",
         "options": [{"key": "A", "text": "18 cm"}, {"key": "B", "text": "27 cm"}, {"key": "C", "text": "36 cm"}, {"key": "D", "text": "81 cm"}],
         "key": "C", "exp": "Keliling persegi = 4 × sisi = 4 × 9 = 36 cm."},
    ])

    add_exam("tengah", "Contoh Latihan IPAS Kelas 3", "IPAS", "Latihan Harian", "practice", [
        {"number": 1, "text": "Tumbuhan membuat makanannya sendiri melalui proses ....",
         "options": [{"key": "A", "text": "Respirasi"}, {"key": "B", "text": "Fotosintesis"}, {"key": "C", "text": "Penguapan"}, {"key": "D", "text": "Penyerbukan"}],
         "key": "B", "exp": "Fotosintesis dibantu cahaya matahari pada daun berklorofil."},
        {"number": 2, "text": "Hewan yang mengalami metamorfosis sempurna adalah ....",
         "options": [{"key": "A", "text": "Kupu-kupu"}, {"key": "B", "text": "Belalang"}, {"key": "C", "text": "Kecoa"}, {"key": "D", "text": "Capung"}],
         "key": "A", "exp": "Kupu-kupu melewati fase telur → ulat → kepompong → kupu-kupu."},
    ])

    add_exam("bungsu", "Contoh Berhitung Bergambar TK B", "Berhitung", "Latihan Harian", "practice", [
        {"number": 1, "text": "Yuk hitung! Ada berapa APEL merah di bawah ini?", "visual": svg_apples(4),
         "options": [{"key": "A", "text": "3 apel"}, {"key": "B", "text": "4 apel"}, {"key": "C", "text": "5 apel"}, {"key": "D", "text": "6 apel"}],
         "key": "B", "exp": "Hitung satu per satu: 1, 2, 3, 4. Ada 4 apel merah!"},
        {"number": 2, "text": "Hitung pelan-pelan! Sekarang ada berapa APEL merah?", "visual": svg_apples(5),
         "options": [{"key": "A", "text": "5 apel"}, {"key": "B", "text": "4 apel"}, {"key": "C", "text": "6 apel"}, {"key": "D", "text": "3 apel"}],
         "key": "A", "exp": "Ada 5 apel merah berjajar rapi!"},
    ])

    conn.commit()
    conn.close()
    print(f"Sample DB seeded at: {db_path}")


if __name__ == "__main__":
    main()
