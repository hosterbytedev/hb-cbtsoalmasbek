<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

$storageDir = __DIR__ . '/storage';
if (!is_dir($storageDir)) {
    mkdir($storageDir, 0750, true);
}
$dbPath = $storageDir . '/cbt3r.sqlite';
$secretPath = $storageDir . '/.secret';

if (!file_exists($secretPath)) {
    file_put_contents($secretPath, bin2hex(random_bytes(32)));
    @chmod($secretPath, 0600);
}
$appSecret = trim((string)file_get_contents($secretPath));

function jsonOut(array $data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getDb(string $dbPath): PDO {
    $pdo = new PDO('sqlite:' . $dbPath, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA busy_timeout = 5000;');
    $pdo->exec('PRAGMA foreign_keys = ON;');
    $pdo->exec('PRAGMA journal_mode = WAL;');
    initSchema($pdo);
    return $pdo;
}

function initSchema(PDO $pdo): void {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS children (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            full_name TEXT NOT NULL,
            school TEXT NOT NULL,
            avatar_emoji TEXT NOT NULL DEFAULT '🌟',
            theme_color TEXT NOT NULL DEFAULT '#1CB0F6',
            theme_dark TEXT NOT NULL DEFAULT '#1899D6',
            active_grade_label TEXT NOT NULL DEFAULT '',
            is_tk INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS grades (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            academic_year TEXT NOT NULL DEFAULT 'TP 2026/2027',
            is_active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS exams (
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
        CREATE TABLE IF NOT EXISTS questions (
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
        CREATE TABLE IF NOT EXISTS attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            exam_id INTEGER NOT NULL,
            mode TEXT NOT NULL DEFAULT 'cbt',
            difficulty_filter TEXT NOT NULL DEFAULT 'all',
            score INTEGER NOT NULL,
            stars INTEGER NOT NULL DEFAULT 0,
            correct_count INTEGER NOT NULL,
            wrong_count INTEGER NOT NULL,
            total_questions INTEGER NOT NULL,
            duration_seconds INTEGER NOT NULL DEFAULT 0,
            answers_json TEXT NOT NULL,
            finished_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS drafts (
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
            ip_address TEXT NOT NULL DEFAULT '',
            device_info TEXT NOT NULL DEFAULT '',
            live_status TEXT NOT NULL DEFAULT 'paused',
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(child_id, exam_id),
            FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS activity_logs (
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
    ");

    // Non-destructive column migrations for existing DBs
    $qCols = array_column($pdo->query("PRAGMA table_info(questions)")->fetchAll(), 'name');
    if (!in_array('difficulty', $qCols, true)) {
        $pdo->exec("ALTER TABLE questions ADD COLUMN difficulty TEXT NOT NULL DEFAULT ''");
    }
    $aCols = array_column($pdo->query("PRAGMA table_info(attempts)")->fetchAll(), 'name');
    if (!in_array('difficulty_filter', $aCols, true)) {
        $pdo->exec("ALTER TABLE attempts ADD COLUMN difficulty_filter TEXT NOT NULL DEFAULT 'all'");
    }
    if (!in_array('review_snapshot_json', $aCols, true)) {
        $pdo->exec("ALTER TABLE attempts ADD COLUMN review_snapshot_json TEXT NOT NULL DEFAULT ''");
    }
    $dCols = array_column($pdo->query("PRAGMA table_info(drafts)")->fetchAll(), 'name');
    if (!in_array('ip_address', $dCols, true)) {
        $pdo->exec("ALTER TABLE drafts ADD COLUMN ip_address TEXT NOT NULL DEFAULT ''");
    }
    if (!in_array('device_info', $dCols, true)) {
        $pdo->exec("ALTER TABLE drafts ADD COLUMN device_info TEXT NOT NULL DEFAULT ''");
    }
    if (!in_array('live_status', $dCols, true)) {
        $pdo->exec("ALTER TABLE drafts ADD COLUMN live_status TEXT NOT NULL DEFAULT 'paused'");
    }
    $cCols = array_column($pdo->query("PRAGMA table_info(children)")->fetchAll(), 'name');
    if (!in_array('grade_id', $cCols, true)) {
        $pdo->exec("ALTER TABLE children ADD COLUMN grade_id INTEGER DEFAULT NULL");
        $pdo->exec("UPDATE children SET grade_id = 1 WHERE slug = 'rizal' AND (grade_id IS NULL OR grade_id = 0)");
        $pdo->exec("UPDATE children SET grade_id = 2 WHERE slug = 'rara' AND (grade_id IS NULL OR grade_id = 0)");
        $pdo->exec("UPDATE children SET grade_id = 3 WHERE slug = 'rere' AND (grade_id IS NULL OR grade_id = 0)");
        $pdo->exec("UPDATE children SET grade_id = (SELECT id FROM grades WHERE grades.child_id = children.id LIMIT 1) WHERE grade_id IS NULL OR grade_id = 0");
    }

    // Default parent PIN: 2026
    $stmt = $pdo->prepare("SELECT value FROM settings WHERE key = 'parent_pin_hash'");
    $stmt->execute();
    if (!$stmt->fetch()) {
        $hash = hash('sha256', 'cbt3r-pin:2026');
        $ins = $pdo->prepare("INSERT INTO settings (key, value) VALUES ('parent_pin_hash', ?)");
        $ins->execute([$hash]);
    }

    // Default child sound: disabled (0)
    $sStmt = $pdo->prepare("SELECT value FROM settings WHERE key = 'sound_enabled'");
    $sStmt->execute();
    if ($sStmt->fetchColumn() === false) {
        $pdo->exec("INSERT INTO settings (key, value) VALUES ('sound_enabled', '0')");
    }
}

function isSoundEnabled(PDO $pdo): bool {
    $st = $pdo->prepare("SELECT value FROM settings WHERE key = 'sound_enabled'");
    $st->execute();
    return ((string)$st->fetchColumn()) === '1';
}

function getJsonBody(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function sanitizeVisual(string $html): string {
    $html = trim($html);
    if ($html === '') return '';
    // Strip script tags and event handlers
    $html = preg_replace('/<script\b[^>]*>(.*?)<\/script>/is', '', $html) ?? '';
    $html = preg_replace('/\son[a-z]+\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $html) ?? '';
    $html = preg_replace('/javascript\s*:/i', '', $html) ?? '';
    return $html;
}

function getClientIp(): string {
    if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        return trim((string)$_SERVER['HTTP_CF_CONNECTING_IP']);
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']);
        return trim($parts[0]);
    }
    return trim((string)($_SERVER['REMOTE_ADDR'] ?? '-'));
}

function parseDeviceInfo(string $ua): string {
    $os = 'Perangkat Lain';
    $icon = '🌐';
    if (stripos($ua, 'Android') !== false) { $os = 'Android'; $icon = '📱'; }
    elseif (stripos($ua, 'iPhone') !== false) { $os = 'iPhone'; $icon = '📱'; }
    elseif (stripos($ua, 'iPad') !== false) { $os = 'iPad'; $icon = '📱'; }
    elseif (stripos($ua, 'Windows') !== false) { $os = 'Windows'; $icon = '💻'; }
    elseif (stripos($ua, 'Macintosh') !== false || stripos($ua, 'Mac OS') !== false) { $os = 'Mac'; $icon = '💻'; }
    elseif (stripos($ua, 'Linux') !== false) { $os = 'Linux'; $icon = '💻'; }

    $browser = '';
    if (stripos($ua, 'Edg') !== false) $browser = 'Edge';
    elseif (stripos($ua, 'Chrome') !== false && stripos($ua, 'Safari') !== false) $browser = 'Chrome';
    elseif (stripos($ua, 'Firefox') !== false) $browser = 'Firefox';
    elseif (stripos($ua, 'Safari') !== false) $browser = 'Safari';
    elseif (stripos($ua, 'curl') !== false) $browser = 'cURL';

    $country = trim((string)($_SERVER['HTTP_CF_IPCOUNTRY'] ?? ''));
    $label = $icon . ' ' . $os . ($browser ? " ({$browser})" : '');
    if ($country && $country !== 'XX') $label .= " [{$country}]";
    return $label;
}

function logActivity(PDO $pdo, string $eventType, string $childName = '', string $subject = '', string $examTitle = '', string $detail = ''): void {
    try {
        $ip = getClientIp();
        $ua = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 240);
        $dev = parseDeviceInfo($ua);
        $st = $pdo->prepare("
            INSERT INTO activity_logs (created_at, event_type, child_name, exam_title, subject, detail, ip_address, device_info, user_agent)
            VALUES (datetime('now', '+7 hours'), ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $st->execute([$eventType, $childName, $examTitle, $subject, $detail, $ip, $dev, $ua]);
        // Keep latest 500 logs
        $pdo->exec("DELETE FROM activity_logs WHERE id NOT IN (SELECT id FROM activity_logs ORDER BY id DESC LIMIT 500)");
    } catch (Throwable $_) {}
}

function getExamContext(PDO $pdo, int $examId): ?array {
    $st = $pdo->prepare("
        SELECT e.id, e.title, e.subject, g.name AS grade_name, COALESCE(c.name, 'Umum') AS child_name
        FROM exams e
        JOIN grades g ON e.grade_id = g.id
        LEFT JOIN children c ON g.child_id = c.id
        WHERE e.id = ?
    ");
    $st->execute([$examId]);
    $row = $st->fetch();
    return $row ?: null;
}

function freezeExamAttempts(PDO $pdo, int $examId): void {
    $st = $pdo->prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY number, id');
    $st->execute([$examId]);
    $before = $st->fetchAll();
    $pending = $pdo->prepare("SELECT id, answers_json FROM attempts WHERE exam_id = ? AND review_snapshot_json = ''");
    $pending->execute([$examId]);
    $freeze = $pdo->prepare('UPDATE attempts SET review_snapshot_json = ? WHERE id = ?');
    foreach ($pending->fetchAll() as $a) {
        $review = questionReviewRows($before, json_decode((string)$a['answers_json'], true) ?: []);
        $freeze->execute([json_encode($review, JSON_UNESCAPED_UNICODE), $a['id']]);
    }
}

function validateQuestionOptions($opts, string $correct): array {
    if (!is_array($opts) || count($opts) < 2 || count($opts) > 6) {
        jsonOut(['error' => 'Soal harus memiliki 2 sampai 6 pilihan jawaban'], 400);
    }
    $valid = [];
    $cleanOpts = [];
    foreach ($opts as $opt) {
        if (!is_array($opt)) jsonOut(['error' => 'Format pilihan tidak valid'], 400);
        $key = strtoupper(trim((string)($opt['key'] ?? '')));
        $label = trim((string)($opt['text'] ?? ''));
        $visual = sanitizeVisual((string)($opt['visual'] ?? ''));
        if (!preg_match('/^[A-F]$/', $key) || isset($valid[$key]) || ($label === '' && $visual === '')) {
            jsonOut(['error' => 'Huruf pilihan (A–F) harus unik dan isinya tidak boleh kosong'], 400);
        }
        $valid[$key] = true;
        $cleanOpts[] = ['key' => $key, 'text' => $label, 'visual' => $visual];
    }
    if (!isset($valid[$correct])) {
        jsonOut(['error' => 'Kunci jawaban harus sesuai salah satu pilihan'], 400);
    }
    return $cleanOpts;
}

function issueParentToken(string $secret): string {
    $exp = time() + 43200; // 12 hours
    $payload = base64_encode(json_encode(['role' => 'parent', 'exp' => $exp]));
    $sig = hash_hmac('sha256', $payload, $secret);
    return $payload . '.' . $sig;
}

function requireParent(string $secret): void {
    $token = $_SERVER['HTTP_X_PARENT_TOKEN'] ?? ($_GET['token'] ?? '');
    if (!$token || !str_contains($token, '.')) {
        jsonOut(['error' => 'Akses Mode Orang Tua diperlukan'], 401);
    }
    [$payload, $sig] = explode('.', $token, 2);
    $expected = hash_hmac('sha256', $payload, $secret);
    if (!hash_equals($expected, $sig)) {
        jsonOut(['error' => 'Token Orang Tua tidak valid'], 401);
    }
    $data = json_decode((string)base64_decode($payload), true);
    if (!is_array($data) || ($data['exp'] ?? 0) < time()) {
        jsonOut(['error' => 'Sesi Orang Tua sudah berakhir, silakan masukkan PIN lagi'], 401);
    }
}

function questionReviewRows(array $questions, array $answers): array {
    $review = [];
    foreach ($questions as $q) {
        $userKey = strtoupper(trim((string)($answers[(string)$q['id']] ?? '')));
        $correctKey = strtoupper(trim((string)$q['correct_key']));
        $review[] = [
            'question_id' => (int)$q['id'], 'number' => (int)$q['number'],
            'difficulty' => (string)($q['difficulty'] ?? ''),
            'question_text' => $q['question_text'], 'question_visual' => $q['question_visual'],
            'options' => json_decode((string)$q['options_json'], true) ?: [],
            'user_key' => $userKey, 'correct_key' => $correctKey,
            'is_correct' => $userKey !== '' && $userKey === $correctKey,
            'explanation' => $q['explanation'],
        ];
    }
    return $review;
}

try {
    $pdo = getDb($dbPath);
    $action = $_GET['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    // 1. HOME: List children + summary stats + grades
    if ($action === 'home') {
        $children = $pdo->query("
            SELECT c.*,
                COALESCE(g.name, c.active_grade_label) AS grade_name,
                (SELECT COUNT(*) FROM exams e JOIN grades gr ON e.grade_id = gr.id WHERE (gr.id = c.grade_id OR gr.child_id = c.id) AND e.is_published = 1) AS exam_count,
                (SELECT COUNT(*) FROM attempts a WHERE a.child_id = c.id) AS attempts_count,
                (SELECT COALESCE(SUM(a.stars), 0) FROM attempts a WHERE a.child_id = c.id) AS total_stars,
                (SELECT COALESCE(ROUND(AVG(a.score)), 0) FROM attempts a WHERE a.child_id = c.id) AS avg_score
            FROM children c
            LEFT JOIN grades g ON c.grade_id = g.id
            ORDER BY c.sort_order ASC, c.id ASC
        ")->fetchAll();
        $grades = $pdo->query("
            SELECT g.*,
                (SELECT COUNT(*) FROM children c WHERE c.grade_id = g.id OR c.id = g.child_id) AS student_count,
                (SELECT COUNT(*) FROM exams e WHERE e.grade_id = g.id AND e.is_published = 1) AS exam_count
            FROM grades g
            ORDER BY g.sort_order ASC, g.id ASC
        ")->fetchAll();
        jsonOut(['children' => $children, 'grades' => $grades, 'sound_enabled' => isSoundEnabled($pdo)]);
    }

    // 2. CHILD DETAIL: Grades + stats + recent attempts
    if ($action === 'child') {
        $slug = trim((string)($_GET['slug'] ?? ''));
        $stmt = $pdo->prepare("SELECT c.*, COALESCE(g.name, c.active_grade_label) AS grade_name FROM children c LEFT JOIN grades g ON c.grade_id = g.id WHERE c.slug = ?");
        $stmt->execute([$slug]);
        $child = $stmt->fetch();
        if (!$child) jsonOut(['error' => 'Profil anak tidak ditemukan'], 404);
        logActivity($pdo, 'open_child', (string)$child['name'], '', '', 'Membuka profil ' . $child['name']);

        $targetGradeId = (int)($child['grade_id'] ?? 0);
        $gStmt = $pdo->prepare("
            SELECT g.*,
                (SELECT COUNT(*) FROM exams e WHERE e.grade_id = g.id AND e.is_published = 1) AS exam_count,
                (SELECT COUNT(DISTINCT a.exam_id) FROM attempts a JOIN exams e ON a.exam_id = e.id WHERE e.grade_id = g.id AND a.child_id = ?) AS completed_exams
            FROM grades g
            WHERE g.id = ? OR g.child_id = ?
            ORDER BY g.is_active DESC, g.sort_order ASC, g.id DESC
        ");
        $gStmt->execute([$child['id'], $targetGradeId, $child['id']]);
        $grades = $gStmt->fetchAll();

        $statStmt = $pdo->prepare("
            SELECT
                COUNT(*) AS total_attempts,
                COALESCE(SUM(stars), 0) AS total_stars,
                COALESCE(ROUND(AVG(score)), 0) AS avg_score,
                COALESCE(MAX(score), 0) AS best_score,
                COALESCE(SUM(total_questions), 0) AS total_questions_answered,
                COALESCE(SUM(correct_count), 0) AS total_correct
            FROM attempts WHERE child_id = ?
        ");
        $statStmt->execute([$child['id']]);
        $stats = $statStmt->fetch();

        $recStmt = $pdo->prepare("
            SELECT a.id, a.exam_id, a.score, a.stars, a.correct_count, a.wrong_count, a.total_questions, a.mode, a.difficulty_filter, a.duration_seconds, a.finished_at,
                   e.title AS exam_title, e.subject, g.name AS grade_name
            FROM attempts a
            JOIN exams e ON a.exam_id = e.id
            JOIN grades g ON e.grade_id = g.id
            WHERE a.child_id = ?
            ORDER BY a.id DESC
            LIMIT 10
        ");
        $recStmt->execute([$child['id']]);
        $recent = $recStmt->fetchAll();

        jsonOut([
            'child' => $child,
            'grades' => $grades,
            'stats' => $stats,
            'recent_attempts' => $recent,
        ]);
    }

    // 3. GRADE EXAMS: List exams under a grade
    if ($action === 'grade_exams') {
        $gradeId = (int)($_GET['grade_id'] ?? 0);
        $childSlug = trim((string)($_GET['child_slug'] ?? ''));
        $childId = (int)($_GET['child_id'] ?? 0);

        $gStmt = $pdo->prepare("SELECT * FROM grades WHERE id = ?");
        $gStmt->execute([$gradeId]);
        $grade = $gStmt->fetch();
        if (!$grade) jsonOut(['error' => 'Kelas tidak ditemukan'], 404);

        $child = null;
        if ($childId > 0) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE id = ?");
            $cStmt->execute([$childId]);
            $child = $cStmt->fetch();
        } elseif ($childSlug !== '') {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE slug = ?");
            $cStmt->execute([$childSlug]);
            $child = $cStmt->fetch();
        }
        if (!$child && !empty($grade['child_id'])) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE id = ?");
            $cStmt->execute([$grade['child_id']]);
            $child = $cStmt->fetch();
        }
        if (!$child) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE grade_id = ? ORDER BY id ASC LIMIT 1");
            $cStmt->execute([$gradeId]);
            $child = $cStmt->fetch();
        }

        if ($child) {
            $grade['child_id'] = $child['id'];
            $grade['child_slug'] = $child['slug'];
            $grade['child_name'] = $child['name'];
            $grade['child_full_name'] = $child['full_name'];
            $grade['child_school'] = $child['school'];
            $grade['avatar_emoji'] = $child['avatar_emoji'];
            $grade['theme_color'] = $child['theme_color'];
            $grade['theme_dark'] = $child['theme_dark'];
            $grade['is_tk'] = $child['is_tk'];
        }

        $cid = $child ? (int)$child['id'] : 0;
        $eStmt = $pdo->prepare("
            SELECT e.*,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS question_count,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id AND q.difficulty = 'ringan') AS cnt_ringan,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id AND q.difficulty = 'sedang') AS cnt_sedang,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id AND q.difficulty = 'menengah') AS cnt_menengah,
                (SELECT COUNT(*) FROM attempts a WHERE a.exam_id = e.id AND a.child_id = ?) AS attempt_count,
                (SELECT MAX(a.score) FROM attempts a WHERE a.exam_id = e.id AND a.child_id = ?) AS best_score,
                (SELECT a.score FROM attempts a WHERE a.exam_id = e.id AND a.child_id = ? ORDER BY a.id DESC LIMIT 1) AS last_score,
                (SELECT MAX(a.stars) FROM attempts a WHERE a.exam_id = e.id AND a.child_id = ?) AS best_stars,
                (SELECT d.answered_count FROM drafts d WHERE d.exam_id = e.id AND d.child_id = ?) AS draft_answered,
                (SELECT d.total_questions FROM drafts d WHERE d.exam_id = e.id AND d.child_id = ?) AS draft_total,
                (SELECT d.difficulty_filter FROM drafts d WHERE d.exam_id = e.id AND d.child_id = ?) AS draft_level
            FROM exams e
            WHERE e.grade_id = ? AND e.is_published = 1
            ORDER BY e.exam_date DESC, e.id ASC
        ");
        $eStmt->execute([$cid, $cid, $cid, $cid, $cid, $cid, $cid, $gradeId]);
        $exams = $eStmt->fetchAll();

        jsonOut(['grade' => $grade, 'child' => $child, 'exams' => $exams]);
    }

    // 4. EXAM DETAIL + QUESTIONS
    if ($action === 'exam') {
        $examId = (int)($_GET['exam_id'] ?? 0);
        $childSlug = trim((string)($_GET['child_slug'] ?? ''));
        $childId = (int)($_GET['child_id'] ?? 0);

        $eStmt = $pdo->prepare("
            SELECT e.*, g.name AS grade_name, g.academic_year, g.child_id AS default_child_id
            FROM exams e
            JOIN grades g ON e.grade_id = g.id
            WHERE e.id = ?
        ");
        $eStmt->execute([$examId]);
        $exam = $eStmt->fetch();
        if (!$exam) jsonOut(['error' => 'Paket latihan tidak ditemukan'], 404);

        $child = null;
        if ($childId > 0) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE id = ?");
            $cStmt->execute([$childId]);
            $child = $cStmt->fetch();
        } elseif ($childSlug !== '') {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE slug = ?");
            $cStmt->execute([$childSlug]);
            $child = $cStmt->fetch();
        }
        if (!$child && !empty($exam['default_child_id'])) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE id = ?");
            $cStmt->execute([$exam['default_child_id']]);
            $child = $cStmt->fetch();
        }
        if (!$child) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE grade_id = ? ORDER BY id ASC LIMIT 1");
            $cStmt->execute([$exam['grade_id']]);
            $child = $cStmt->fetch();
        }
        if (!$child) {
            $child = $pdo->query("SELECT * FROM children ORDER BY id ASC LIMIT 1")->fetch() ?: [];
        }

        $activeChildId = (int)($child['id'] ?? $exam['default_child_id'] ?? 1);
        $exam['child_id'] = $activeChildId;
        $exam['child_slug'] = $child['slug'] ?? '';
        $exam['child_name'] = $child['name'] ?? 'Anak';
        $exam['avatar_emoji'] = $child['avatar_emoji'] ?? '🌟';
        $exam['theme_color'] = $child['theme_color'] ?? '#1CB0F6';
        $exam['theme_dark'] = $child['theme_dark'] ?? '#1899D6';
        $exam['is_tk'] = (int)($child['is_tk'] ?? 0);

        $qStmt = $pdo->prepare("
            SELECT id, number, question_text, question_visual, options_json, correct_key, explanation, difficulty
            FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC
        ");
        $qStmt->execute([$examId]);
        $questions = [];
        foreach ($qStmt->fetchAll() as $row) {
            $row['options'] = json_decode($row['options_json'], true) ?: [];
            unset($row['options_json']);
            $questions[] = $row;
        }

        $hStmt = $pdo->prepare("
            SELECT id, score, stars, correct_count, wrong_count, total_questions, mode, difficulty_filter, duration_seconds, finished_at
            FROM attempts WHERE exam_id = ? AND child_id = ?
            ORDER BY id DESC LIMIT 10
        ");
        $hStmt->execute([$examId, $activeChildId]);
        $history = $hStmt->fetchAll();

        $dStmt = $pdo->prepare("SELECT * FROM drafts WHERE exam_id = ? AND child_id = ? LIMIT 1");
        $dStmt->execute([$examId, $activeChildId]);
        $draftRow = $dStmt->fetch();
        $draft = null;
        if ($draftRow) {
            $draft = [
                'mode' => $draftRow['mode'],
                'difficulty_filter' => $draftRow['difficulty_filter'],
                'current_index' => (int)$draftRow['current_index'],
                'elapsed_seconds' => (int)$draftRow['elapsed_seconds'],
                'question_order' => json_decode($draftRow['question_order_json'], true) ?: [],
                'answers' => json_decode($draftRow['answers_json'], true) ?: new stdClass(),
                'checked' => json_decode($draftRow['checked_json'], true) ?: new stdClass(),
                'flagged' => json_decode($draftRow['flagged_json'], true) ?: new stdClass(),
                'answered_count' => (int)$draftRow['answered_count'],
                'total_questions' => (int)$draftRow['total_questions'],
                'updated_at' => $draftRow['updated_at'],
            ];
        }

        jsonOut([
            'exam' => $exam,
            'child' => $child,
            'questions' => $questions,
            'history' => $history,
            'draft' => $draft,
            'sound_enabled' => isSoundEnabled($pdo),
        ]);
    }

    // 4B. AUTO-SAVE DRAFT TO SQLITE
    if ($action === 'save_draft' && $method === 'POST') {
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        if (!$examId) jsonOut(['error' => 'exam_id wajib diisi'], 400);

        $childId = (int)($b['child_id'] ?? 0);
        $childSlug = trim((string)($b['child_slug'] ?? ''));
        if ($childId <= 0 && $childSlug !== '') {
            $cStmt = $pdo->prepare("SELECT id FROM children WHERE slug = ?");
            $cStmt->execute([$childSlug]);
            $childId = (int)($cStmt->fetchColumn() ?: 0);
        }
        if ($childId <= 0) {
            $eStmt = $pdo->prepare("SELECT g.child_id FROM exams e JOIN grades g ON e.grade_id = g.id WHERE e.id = ?");
            $eStmt->execute([$examId]);
            $childId = (int)($eStmt->fetchColumn() ?: 0);
        }
        if ($childId <= 0) {
            $childId = (int)($pdo->query("SELECT id FROM children ORDER BY id ASC LIMIT 1")->fetchColumn() ?: 1);
        }

        $modeRaw = (string)($b['mode'] ?? 'cbt');
        $mode = in_array($modeRaw, ['cbt', 'practice'], true) ? $modeRaw : 'cbt';

        $diffRaw = (string)($b['difficulty_filter'] ?? 'all');
        $diffFilter = in_array($diffRaw, ['all', 'ringan', 'sedang', 'menengah'], true) ? $diffRaw : 'all';

        $curIdx = max(0, (int)($b['current_index'] ?? 0));
        $elapsed = max(0, (int)($b['elapsed_seconds'] ?? 0));
        $qOrder = is_array($b['question_order'] ?? null) ? array_values(array_map('intval', $b['question_order'])) : [];
        $answers = is_array($b['answers'] ?? null) ? $b['answers'] : [];
        $checked = is_array($b['checked'] ?? null) ? $b['checked'] : [];
        $flagged = is_array($b['flagged'] ?? null) ? $b['flagged'] : [];
        $answeredCount = count($answers);
        $totalQ = max(count($qOrder), (int)($b['total_questions'] ?? 0));

        $ip = getClientIp();
        $dev = parseDeviceInfo((string)($_SERVER['HTTP_USER_AGENT'] ?? ''));
        $liveStatusRaw = (string)($b['live_status'] ?? 'active');
        $liveStatus = in_array($liveStatusRaw, ['active', 'paused'], true) ? $liveStatusRaw : 'active';

        $up = $pdo->prepare("
            INSERT INTO drafts (
                child_id, exam_id, mode, difficulty_filter, current_index, elapsed_seconds,
                question_order_json, answers_json, checked_json, flagged_json,
                answered_count, total_questions, ip_address, device_info, live_status, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 hours'))
            ON CONFLICT(child_id, exam_id) DO UPDATE SET
                mode = excluded.mode,
                difficulty_filter = excluded.difficulty_filter,
                current_index = excluded.current_index,
                elapsed_seconds = excluded.elapsed_seconds,
                question_order_json = excluded.question_order_json,
                answers_json = excluded.answers_json,
                checked_json = excluded.checked_json,
                flagged_json = excluded.flagged_json,
                answered_count = excluded.answered_count,
                total_questions = excluded.total_questions,
                ip_address = excluded.ip_address,
                device_info = excluded.device_info,
                live_status = excluded.live_status,
                updated_at = datetime('now', '+7 hours')
        ");
        $up->execute([
            $childId, $examId, $mode, $diffFilter, $curIdx, $elapsed,
            json_encode($qOrder),
            json_encode($answers, JSON_UNESCAPED_UNICODE),
            json_encode($checked, JSON_UNESCAPED_UNICODE),
            json_encode($flagged, JSON_UNESCAPED_UNICODE),
            $answeredCount, $totalQ, $ip, $dev, $liveStatus
        ]);
        jsonOut(['ok' => true, 'answered_count' => $answeredCount, 'total_questions' => $totalQ]);
    }

    // 4C. DELETE DRAFT (START OVER)
    if ($action === 'delete_draft' && $method === 'POST') {
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        if (!$examId) jsonOut(['error' => 'exam_id wajib diisi'], 400);

        $childId = (int)($b['child_id'] ?? 0);
        $childSlug = trim((string)($b['child_slug'] ?? ''));
        if ($childId <= 0 && $childSlug !== '') {
            $cStmt = $pdo->prepare("SELECT id FROM children WHERE slug = ?");
            $cStmt->execute([$childSlug]);
            $childId = (int)($cStmt->fetchColumn() ?: 0);
        }
        if ($childId > 0) {
            $del = $pdo->prepare("DELETE FROM drafts WHERE exam_id = ? AND child_id = ?");
            $del->execute([$examId, $childId]);
        } else {
            $del = $pdo->prepare("DELETE FROM drafts WHERE exam_id = ?");
            $del->execute([$examId]);
        }
        jsonOut(['ok' => true]);
    }

    // 4D. LOG ACTIVITY EVENT (start_exam / resume_exam)
    if ($action === 'log_event' && $method === 'POST') {
        $b = getJsonBody();
        $ev = trim((string)($b['event_type'] ?? 'activity'));
        $allowedEv = ['start_exam', 'resume_exam', 'exit_exam'];
        if (!in_array($ev, $allowedEv, true)) jsonOut(['ok' => false], 400);
        $examId = (int)($b['exam_id'] ?? 0);
        $detail = substr(trim((string)($b['detail'] ?? '')), 0, 200);
        $cName = trim((string)($b['child_name'] ?? ''));
        $subj = ''; $eTitle = '';
        if ($examId > 0) {
            $st = $pdo->prepare("SELECT e.subject, e.title, g.child_id, c.name FROM exams e JOIN grades g ON e.grade_id=g.id LEFT JOIN children c ON g.child_id=c.id WHERE e.id=?");
            $st->execute([$examId]);
            if ($r = $st->fetch()) {
                if ($cName === '') $cName = (string)($r['name'] ?? '');
                $subj = (string)$r['subject'];
                $eTitle = (string)$r['title'];
            }
        }
        if ($cName === '' && !empty($b['child_id'])) {
            $cStmt = $pdo->prepare("SELECT name FROM children WHERE id = ?");
            $cStmt->execute([(int)$b['child_id']]);
            $cName = (string)($cStmt->fetchColumn() ?: '');
        }
        logActivity($pdo, $ev, $cName, $subj, $eTitle, $detail);
        jsonOut(['ok' => true]);
    }

    // 5. SUBMIT ATTEMPT
    if ($action === 'submit' && $method === 'POST') {
        $body = getJsonBody();
        $examId = (int)($body['exam_id'] ?? 0);
        $childId = (int)($body['child_id'] ?? 0);
        $childSlug = trim((string)($body['child_slug'] ?? ''));

        $child = null;
        if ($childId > 0) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE id = ?");
            $cStmt->execute([$childId]);
            $child = $cStmt->fetch();
        } elseif ($childSlug !== '') {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE slug = ?");
            $cStmt->execute([$childSlug]);
            $child = $cStmt->fetch();
        }

        $eStmt = $pdo->prepare("
            SELECT e.*, g.name AS grade_name, g.child_id AS default_child_id
            FROM exams e JOIN grades g ON e.grade_id = g.id
            WHERE e.id = ?
        ");
        $eStmt->execute([$examId]);
        $exam = $eStmt->fetch();
        if (!$exam) jsonOut(['error' => 'Paket soal tidak ditemukan'], 404);

        if (!$child && !empty($exam['default_child_id'])) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE id = ?");
            $cStmt->execute([$exam['default_child_id']]);
            $child = $cStmt->fetch();
        }
        if (!$child) {
            $cStmt = $pdo->prepare("SELECT * FROM children WHERE grade_id = ? ORDER BY id ASC LIMIT 1");
            $cStmt->execute([$exam['grade_id']]);
            $child = $cStmt->fetch();
        }
        if (!$child) {
            $child = $pdo->query("SELECT * FROM children ORDER BY id ASC LIMIT 1")->fetch() ?: [];
        }

        $activeChildId = (int)($child['id'] ?? $exam['default_child_id'] ?? 1);
        $activeChildName = (string)($child['name'] ?? 'Anak');

        $modeRaw = (string)($body['mode'] ?? 'cbt');
        $mode = in_array($modeRaw, ['cbt', 'practice'], true) ? $modeRaw : 'cbt';
        $diffRaw = (string)($body['difficulty_filter'] ?? 'all');
        $diffFilter = in_array($diffRaw, ['all', 'ringan', 'sedang', 'menengah'], true) ? $diffRaw : 'all';
        $duration = max(0, (int)($body['duration_seconds'] ?? 0));
        $answers = is_array($body['answers'] ?? null) ? $body['answers'] : [];

        $qStmt = $pdo->prepare("SELECT * FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC");
        $qStmt->execute([$examId]);
        $questions = $qStmt->fetchAll();
        $total = count($questions);
        if ($total === 0) jsonOut(['error' => 'Paket belum memiliki soal'], 400);
        $diffFilter = 'all';

        $correct = 0;
        $wrong = 0;
        $review = [];
        foreach ($questions as $q) {
            $qid = (string)$q['id'];
            $userKey = strtoupper(trim((string)($answers[$qid] ?? '')));
            $correctKey = strtoupper(trim((string)$q['correct_key']));
            $isCorrect = ($userKey !== '' && $userKey === $correctKey);
            if ($isCorrect) $correct++; else $wrong++;
            $opts = json_decode($q['options_json'], true) ?: [];
            $review[] = [
                'question_id' => (int)$q['id'],
                'number' => (int)$q['number'],
                'difficulty' => (string)($q['difficulty'] ?? ''),
                'question_text' => $q['question_text'],
                'question_visual' => $q['question_visual'],
                'options' => $opts,
                'user_key' => $userKey,
                'correct_key' => $correctKey,
                'is_correct' => $isCorrect,
                'explanation' => $q['explanation'],
            ];
        }

        $score = (int)round(($correct / $total) * 100);
        $stars = $score >= 90 ? 3 : ($score >= 70 ? 2 : ($score >= 40 ? 1 : 0));

        $ins = $pdo->prepare("
            INSERT INTO attempts (child_id, exam_id, mode, difficulty_filter, score, stars, correct_count, wrong_count, total_questions, duration_seconds, answers_json, review_snapshot_json, finished_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 hours'))
        ");
        $ins->execute([
            $activeChildId, $examId, $mode, $diffFilter, $score, $stars, $correct, $wrong, $total, $duration,
            json_encode($answers, JSON_UNESCAPED_UNICODE),
            json_encode($review, JSON_UNESCAPED_UNICODE)
        ]);
        $attemptId = (int)$pdo->lastInsertId();

        // Clear any saved draft now that the exam is finished
        $clr = $pdo->prepare("DELETE FROM drafts WHERE child_id = ? AND exam_id = ?");
        $clr->execute([$activeChildId, $examId]);

        logActivity(
            $pdo,
            'finish_exam',
            $activeChildName,
            (string)$exam['subject'],
            (string)$exam['title'],
            "Selesai ({$mode}) • Skor: {$score} ({$correct}/{$total} benar)"
        );

        // Accumulation summary for this child & exam
        $accStmt = $pdo->prepare("
            SELECT
                COUNT(*) AS exam_attempts,
                MAX(score) AS exam_best_score,
                ROUND(AVG(score)) AS exam_avg_score
            FROM attempts WHERE child_id = ? AND exam_id = ?
        ");
        $accStmt->execute([$activeChildId, $examId]);
        $examAcc = $accStmt->fetch();

        $childAccStmt = $pdo->prepare("
            SELECT
                COUNT(*) AS total_attempts,
                COALESCE(SUM(stars), 0) AS total_stars,
                COALESCE(ROUND(AVG(score)), 0) AS avg_score,
                COALESCE(SUM(total_questions), 0) AS total_questions_answered,
                COALESCE(SUM(correct_count), 0) AS total_correct
            FROM attempts WHERE child_id = ?
        ");
        $childAccStmt->execute([$activeChildId]);
        $childAcc = $childAccStmt->fetch();

        jsonOut([
            'attempt_id' => $attemptId,
            'score' => $score,
            'stars' => $stars,
            'correct_count' => $correct,
            'wrong_count' => $wrong,
            'total_questions' => $total,
            'duration_seconds' => $duration,
            'mode' => $mode,
            'difficulty_filter' => $diffFilter,
            'review' => $review,
            'exam_accumulation' => $examAcc,
            'child_accumulation' => $childAcc,
        ]);
    }

    // 6. PARENT AUTH
    if ($action === 'parent_login' && $method === 'POST') {
        $body = getJsonBody();
        $pin = trim((string)($body['pin'] ?? ''));
        $stmt = $pdo->prepare("SELECT value FROM settings WHERE key = 'parent_pin_hash'");
        $stmt->execute();
        $stored = (string)($stmt->fetchColumn() ?: '');
        $inputHash = hash('sha256', 'cbt3r-pin:' . $pin);
        if (!hash_equals($stored, $inputHash)) {
            logActivity($pdo, 'parent_login_fail', 'Orang Tua', '', 'Panel Orang Tua', 'Percobaan login gagal (PIN salah)');
            jsonOut(['error' => 'PIN salah'], 403);
        }
        logActivity($pdo, 'parent_login', 'Orang Tua', '', 'Panel Orang Tua', 'Masuk ke Mode Orang Tua');
        jsonOut(['token' => issueParentToken($appSecret)]);
    }

    // 7. PARENT DASHBOARD OVERVIEW
    if ($action === 'parent_overview') {
        requireParent($appSecret);
        $children = $pdo->query("
            SELECT c.*,
                COALESCE(g.name, c.active_grade_label) AS grade_name,
                (SELECT COUNT(*) FROM exams e JOIN grades gr ON e.grade_id = gr.id WHERE (gr.id = c.grade_id OR gr.child_id = c.id) AND e.is_published = 1) AS exam_count,
                (SELECT COUNT(*) FROM attempts a WHERE a.child_id = c.id) AS attempts_count,
                (SELECT COALESCE(SUM(a.stars), 0) FROM attempts a WHERE a.child_id = c.id) AS total_stars,
                (SELECT COALESCE(ROUND(AVG(a.score)), 0) FROM attempts a WHERE a.child_id = c.id) AS avg_score
            FROM children c
            LEFT JOIN grades g ON c.grade_id = g.id
            ORDER BY c.sort_order ASC, c.id ASC
        ")->fetchAll();
        $grades = $pdo->query("
            SELECT g.*,
                (SELECT COUNT(*) FROM children c WHERE c.grade_id = g.id OR c.id = g.child_id) AS student_count,
                (SELECT COUNT(*) FROM exams e WHERE e.grade_id = g.id AND e.is_published = 1) AS exam_count
            FROM grades g
            ORDER BY g.sort_order ASC, g.id ASC
        ")->fetchAll();
        $exams = $pdo->query("
            SELECT e.*, g.name AS grade_name,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS question_count,
                (SELECT COUNT(*) FROM attempts a WHERE a.exam_id = e.id) AS attempt_count,
                (SELECT MAX(a.score) FROM attempts a WHERE a.exam_id = e.id) AS best_score,
                (SELECT COUNT(*) FROM drafts d WHERE d.exam_id = e.id) AS draft_count
            FROM exams e
            JOIN grades g ON e.grade_id = g.id
            ORDER BY g.sort_order ASC, e.exam_date DESC, e.id DESC
        ")->fetchAll();
        $attempts = $pdo->query("
            SELECT a.id, a.child_id, a.exam_id, a.mode, a.score, a.stars, a.correct_count, a.wrong_count,
                   a.total_questions, a.duration_seconds, a.finished_at,
                   c.name AS child_name, c.avatar_emoji, e.title AS exam_title, e.subject, g.name AS grade_name
            FROM attempts a
            JOIN children c ON a.child_id = c.id
            JOIN exams e ON a.exam_id = e.id
            JOIN grades g ON e.grade_id = g.id
            ORDER BY a.id DESC
            LIMIT 100
        ")->fetchAll();
        $logs = $pdo->query("
            SELECT * FROM activity_logs
            ORDER BY id DESC
            LIMIT 150
        ")->fetchAll();
        jsonOut([
            'children' => $children,
            'grades' => $grades,
            'exams' => $exams,
            'attempts' => $attempts,
            'logs' => $logs,
            'sound_enabled' => isSoundEnabled($pdo),
        ]);
    }

    // 7B. PARENT ATTEMPT SNAPSHOT DETAIL (SEE WRONG & RIGHT ANSWERS)
    if ($action === 'parent_attempt_detail') {
        requireParent($appSecret);
        $attemptId = (int)($_GET['attempt_id'] ?? 0);
        $st = $pdo->prepare("
            SELECT a.*, c.name AS child_name, c.avatar_emoji, e.title AS exam_title, e.subject, g.name AS grade_name
            FROM attempts a
            JOIN children c ON a.child_id = c.id
            JOIN exams e ON a.exam_id = e.id
            JOIN grades g ON e.grade_id = g.id
            WHERE a.id = ?
        ");
        $st->execute([$attemptId]);
        $attempt = $st->fetch();
        if (!$attempt) jsonOut(['error' => 'Data riwayat nilai tidak ditemukan'], 404);

        $answers = json_decode((string)$attempt['answers_json'], true) ?: [];
        $qStmt = $pdo->prepare("SELECT * FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC");
        $qStmt->execute([$attempt['exam_id']]);
        $review = $attempt['review_snapshot_json'] !== ''
            ? (json_decode((string)$attempt['review_snapshot_json'], true) ?: [])
            : questionReviewRows($qStmt->fetchAll(), $answers);
        unset($attempt['answers_json'], $attempt['review_snapshot_json']);
        jsonOut(['attempt' => $attempt, 'review' => $review]);
    }

    // 7C. PARENT LIVE MONITOR (REAL-TIME ACTIVE DRAFTS WITH LIVE RIGHT/WRONG)
    if ($action === 'parent_live') {
        requireParent($appSecret);
        $rows = $pdo->query("
            SELECT d.*,
                   c.name AS child_name, c.avatar_emoji, c.theme_color,
                   e.title AS exam_title, e.subject, g.name AS grade_name,
                   CAST((julianday(datetime('now', '+7 hours')) - julianday(d.updated_at)) * 86400 AS INTEGER) AS seconds_ago
            FROM drafts d
            JOIN children c ON d.child_id = c.id
            JOIN exams e ON d.exam_id = e.id
            JOIN grades g ON e.grade_id = g.id
            ORDER BY d.updated_at DESC
        ")->fetchAll();

        $sessions = [];
        foreach ($rows as $r) {
            $answers = json_decode((string)$r['answers_json'], true) ?: [];
            $qOrder = json_decode((string)$r['question_order_json'], true) ?: [];

            $qStmt = $pdo->prepare("SELECT id, number, correct_key FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC");
            $qStmt->execute([$r['exam_id']]);
            $qRows = $qStmt->fetchAll();
            $qMap = [];
            foreach ($qRows as $qr) {
                $qMap[(int)$qr['id']] = $qr;
            }

            // Build ordered slots matching child's actual sequence
            $orderedIds = [];
            if (count($qOrder) > 0) {
                foreach ($qOrder as $qid) {
                    if (isset($qMap[(int)$qid])) $orderedIds[] = (int)$qid;
                }
            }
            if (count($orderedIds) === 0) {
                $orderedIds = array_keys($qMap);
            }

            $correctLive = 0;
            $wrongLive = 0;
            $slots = [];
            foreach ($orderedIds as $idx => $qid) {
                $uKey = strtoupper(trim((string)($answers[(string)$qid] ?? '')));
                $cKey = strtoupper(trim((string)$qMap[$qid]['correct_key']));
                if ($uKey === '') {
                    $st = 'empty';
                } elseif ($uKey === $cKey) {
                    $st = 'correct';
                    $correctLive++;
                } else {
                    $st = 'wrong';
                    $wrongLive++;
                }
                $slots[] = ['pos' => $idx + 1, 'status' => $st];
            }

            $secAgo = max(0, (int)($r['seconds_ago'] ?? 0));
            $rawStatus = (string)($r['live_status'] ?? 'active');
            $isActiveNow = ($secAgo <= 90 && $rawStatus === 'active') || ($secAgo <= 30);
            $sessions[] = [
                'draft_id' => (int)$r['id'],
                'exam_id' => (int)$r['exam_id'],
                'child_name' => $r['child_name'],
                'avatar_emoji' => $r['avatar_emoji'],
                'theme_color' => $r['theme_color'],
                'grade_name' => $r['grade_name'],
                'subject' => $r['subject'],
                'exam_title' => $r['exam_title'],
                'mode' => $r['mode'],
                'current_pos' => min((int)$r['current_index'] + 1, max(1, count($orderedIds))),
                'total_questions' => count($orderedIds),
                'answered_count' => $correctLive + $wrongLive,
                'correct_live' => $correctLive,
                'wrong_live' => $wrongLive,
                'remaining_count' => max(0, count($orderedIds) - ($correctLive + $wrongLive)),
                'elapsed_seconds' => (int)$r['elapsed_seconds'],
                'ip_address' => $r['ip_address'] ?: '-',
                'device_info' => $r['device_info'] ?: '-',
                'updated_at' => $r['updated_at'],
                'seconds_ago' => $secAgo,
                'live_status' => $r['live_status'] ?? 'paused',
                'is_active_now' => $isActiveNow,
                'slots' => $slots,
            ];
        }
        jsonOut(['sessions' => $sessions, 'server_time' => date('Y-m-d H:i:s')]);
    }

    // 8. PARENT CREATE GRADE / JENJANG
    if ($action === 'parent_create_grade' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $childId = (int)($b['child_id'] ?? 0);
        $name = trim((string)($b['name'] ?? ''));
        $year = trim((string)($b['academic_year'] ?? 'TP 2026/2027'));
        if ($name === '') jsonOut(['error' => 'Nama jenjang/kelas wajib diisi'], 400);

        if ($childId <= 0) {
            $childId = (int)($pdo->query("SELECT id FROM children ORDER BY id ASC LIMIT 1")->fetchColumn() ?: 1);
        }

        $ins = $pdo->prepare("INSERT INTO grades (child_id, name, academic_year, is_active) VALUES (?, ?, ?, 1)");
        $ins->execute([$childId, $name, $year]);
        $gid = (int)$pdo->lastInsertId();
        $cName = (string)($pdo->query("SELECT name FROM children WHERE id = {$childId}")->fetchColumn() ?: '');
        logActivity($pdo, 'parent_create_grade', $cName, '', $name, "Tambah jenjang/kelas baru {$name} ({$year})");
        jsonOut(['id' => $gid, 'ok' => true]);
    }

    // 8B. PARENT CREATE CHILD
    if ($action === 'parent_create_child' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $name = trim((string)($b['name'] ?? ''));
        $fullName = trim((string)($b['full_name'] ?? $name));
        $school = trim((string)($b['school'] ?? ''));
        $gradeId = (int)($b['grade_id'] ?? 0);
        $avatar = trim((string)($b['avatar_emoji'] ?? '🌟')) ?: '🌟';
        $color = trim((string)($b['theme_color'] ?? '#1CB0F6')) ?: '#1CB0F6';
        $isTk = !empty($b['is_tk']) ? 1 : 0;

        if ($name === '') jsonOut(['error' => 'Nama anak wajib diisi'], 400);
        if ($gradeId <= 0) jsonOut(['error' => 'Jenjang/kelas wajib dipilih'], 400);

        $gStmt = $pdo->prepare("SELECT name FROM grades WHERE id = ?");
        $gStmt->execute([$gradeId]);
        $gradeName = (string)$gStmt->fetchColumn();
        if ($gradeName === '') jsonOut(['error' => 'Jenjang tidak ditemukan'], 404);

        $baseSlug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $name));
        $baseSlug = trim($baseSlug, '-');
        if ($baseSlug === '') $baseSlug = 'anak';
        $slug = $baseSlug;
        $idx = 2;
        while (true) {
            $chk = $pdo->prepare("SELECT id FROM children WHERE slug = ?");
            $chk->execute([$slug]);
            if (!$chk->fetch()) break;
            $slug = $baseSlug . '-' . $idx;
            $idx++;
        }

        $colorPairs = [
            '#1CB0F6' => '#1899D6',
            '#58CC02' => '#46A302',
            '#CE82FF' => '#A55EEA',
            '#FF9600' => '#E07D00',
            '#FF4B4B' => '#D32F2F',
            '#20C997' => '#0CA678',
        ];
        $colorDark = $colorPairs[$color] ?? '#1899D6';

        $maxSort = (int)$pdo->query("SELECT COALESCE(MAX(sort_order), 0) FROM children")->fetchColumn();

        $ins = $pdo->prepare("
            INSERT INTO children (slug, name, full_name, school, avatar_emoji, theme_color, theme_dark, active_grade_label, is_tk, sort_order, grade_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $ins->execute([
            $slug, $name, $fullName, $school, $avatar, $color, $colorDark, $gradeName, $isTk, $maxSort + 1, $gradeId
        ]);
        $childId = (int)$pdo->lastInsertId();

        logActivity($pdo, 'parent_create_child', $name, '', $gradeName, "Tambah profil anak baru: {$name} ({$gradeName})");
        jsonOut(['id' => $childId, 'slug' => $slug, 'ok' => true]);
    }

    // 8C. PARENT EDIT CHILD
    if ($action === 'parent_edit_child' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $childId = (int)($b['id'] ?? 0);
        $name = trim((string)($b['name'] ?? ''));
        $fullName = trim((string)($b['full_name'] ?? $name));
        $school = trim((string)($b['school'] ?? ''));
        $gradeId = (int)($b['grade_id'] ?? 0);
        $avatar = trim((string)($b['avatar_emoji'] ?? '🌟')) ?: '🌟';
        $color = trim((string)($b['theme_color'] ?? '#1CB0F6')) ?: '#1CB0F6';
        $isTk = !empty($b['is_tk']) ? 1 : 0;

        if ($childId <= 0 || $name === '') jsonOut(['error' => 'Data anak tidak lengkap'], 400);

        $gradeName = '';
        if ($gradeId > 0) {
            $gStmt = $pdo->prepare("SELECT name FROM grades WHERE id = ?");
            $gStmt->execute([$gradeId]);
            $gradeName = (string)$gStmt->fetchColumn() ?: '';
        }

        $colorPairs = [
            '#1CB0F6' => '#1899D6',
            '#58CC02' => '#46A302',
            '#CE82FF' => '#A55EEA',
            '#FF9600' => '#E07D00',
            '#FF4B4B' => '#D32F2F',
            '#20C997' => '#0CA678',
        ];
        $colorDark = $colorPairs[$color] ?? '#1899D6';

        $upd = $pdo->prepare("
            UPDATE children
            SET name = ?, full_name = ?, school = ?, avatar_emoji = ?, theme_color = ?, theme_dark = ?,
                active_grade_label = CASE WHEN ? != '' THEN ? ELSE active_grade_label END,
                is_tk = ?,
                grade_id = CASE WHEN ? > 0 THEN ? ELSE grade_id END
            WHERE id = ?
        ");
        $upd->execute([$name, $fullName, $school, $avatar, $color, $colorDark, $gradeName, $gradeName, $isTk, $gradeId, $gradeId, $childId]);

        logActivity($pdo, 'parent_edit_child', $name, '', $gradeName, "Perbarui profil anak: {$name}");
        jsonOut(['ok' => true]);
    }

    // 8D. PARENT DELETE CHILD
    if ($action === 'parent_delete_child' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $childId = (int)($b['id'] ?? 0);
        if ($childId <= 0) jsonOut(['error' => 'ID anak tidak valid'], 400);

        $cStmt = $pdo->prepare("SELECT name FROM children WHERE id = ?");
        $cStmt->execute([$childId]);
        $childName = (string)$cStmt->fetchColumn();
        if ($childName === '') jsonOut(['error' => 'Anak tidak ditemukan'], 404);

        $del = $pdo->prepare("DELETE FROM children WHERE id = ?");
        $del->execute([$childId]);

        logActivity($pdo, 'parent_delete_child', $childName, '', '', "Hapus profil anak: {$childName}");
        jsonOut(['ok' => true]);
    }

    // 9. PARENT CREATE EXAM (with optional questions array for instant JSON import)
    if ($action === 'parent_create_exam' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $gradeId = (int)($b['grade_id'] ?? 0);
        $title = trim((string)($b['title'] ?? ''));
        $subject = trim((string)($b['subject'] ?? ''));
        $examDate = trim((string)($b['exam_date'] ?? date('Y-m-d')));
        $category = trim((string)($b['category'] ?? 'Latihan Ulangan'));
        $desc = trim((string)($b['description'] ?? ''));
        $duration = max(0, (int)($b['duration_minutes'] ?? 0));
        $defaultModeRaw = (string)($b['default_mode'] ?? 'cbt');
        $defaultMode = in_array($defaultModeRaw, ['cbt', 'practice'], true) ? $defaultModeRaw : 'cbt';
        if (!$gradeId || $title === '' || $subject === '') {
            jsonOut(['error' => 'Kelas, judul latihan, dan mata pelajaran wajib diisi'], 400);
        }

        $pdo->beginTransaction();
        $ins = $pdo->prepare("
            INSERT INTO exams (grade_id, title, subject, exam_date, category, description, duration_minutes, default_mode, is_published)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
        ");
        $ins->execute([$gradeId, $title, $subject, $examDate, $category, $desc, $duration, $defaultMode]);
        $examId = (int)$pdo->lastInsertId();

        if (is_array($b['questions'] ?? null)) {
            $qIns = $pdo->prepare("
                INSERT INTO questions (exam_id, number, question_text, question_visual, options_json, correct_key, explanation)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ");
            foreach ($b['questions'] as $idx => $q) {
                $num = (int)($q['number'] ?? ($idx + 1));
                $qText = trim((string)($q['question_text'] ?? ''));
                $qVis = sanitizeVisual((string)($q['question_visual'] ?? ''));
                $opts = is_array($q['options'] ?? null) ? $q['options'] : [];
                foreach ($opts as &$op) {
                    if (isset($op['visual'])) $op['visual'] = sanitizeVisual((string)$op['visual']);
                }
                unset($op);
                $corr = strtoupper(trim((string)($q['correct_key'] ?? 'A')));
                $exp = trim((string)($q['explanation'] ?? ''));
                $qIns->execute([$examId, $num, $qText, $qVis, json_encode($opts, JSON_UNESCAPED_UNICODE), $corr, $exp]);
            }
        }
        $qCount = is_array($b['questions'] ?? null) ? count($b['questions']) : 0;
        $pdo->commit();
        $ctx = getExamContext($pdo, $examId);
        logActivity($pdo, 'parent_create_exam', (string)($ctx['child_name'] ?? ''), $subject, $title, "Buat paket baru ({$qCount} soal)");
        jsonOut(['id' => $examId, 'ok' => true]);
    }

    // Authenticated question review and scoped editor.
    if ($action === 'parent_exam_questions' && $method === 'GET') {
        requireParent($appSecret);
        $examId = (int)($_GET['exam_id'] ?? 0);
        $meta = getExamContext($pdo, $examId);
        if (!$meta) jsonOut(['error' => 'Paket soal tidak ditemukan'], 404);
        $dStmt = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $dStmt->execute([$examId]);
        $meta['draft_count'] = (int)$dStmt->fetchColumn();
        $st = $pdo->prepare('SELECT id, number, question_text, question_visual, options_json, correct_key, explanation FROM questions WHERE exam_id = ? ORDER BY number, id');
        $st->execute([$examId]);
        $questions = $st->fetchAll();
        foreach ($questions as &$q) {
            $q['options'] = json_decode((string)$q['options_json'], true) ?: [];
            unset($q['options_json']);
        }
        unset($q);
        if (empty($_GET['silent'])) {
            logActivity($pdo, 'parent_view_questions', (string)$meta['child_name'], (string)$meta['subject'], (string)$meta['title'], 'Melihat ' . count($questions) . ' soal paket');
        }
        jsonOut(['exam' => $meta, 'questions' => $questions]);
    }

    if ($action === 'parent_add_question' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $qText = trim((string)($b['question_text'] ?? ''));
        $qVis = sanitizeVisual((string)($b['question_visual'] ?? ''));
        $correct = strtoupper(trim((string)($b['correct_key'] ?? '')));
        $explanation = trim((string)($b['explanation'] ?? ''));
        if ($examId < 1 || $qText === '') {
            jsonOut(['error' => 'Paket soal dan teks pertanyaan wajib diisi'], 400);
        }
        $cleanOpts = validateQuestionOptions($b['options'] ?? null, $correct);
        $pdo->beginTransaction();
        $meta = getExamContext($pdo, $examId);
        if (!$meta) { $pdo->rollBack(); jsonOut(['error' => 'Paket soal tidak ditemukan'], 404); }
        $st = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $st->execute([$examId]);
        if ((int)$st->fetchColumn() > 0) {
            $pdo->rollBack();
            jsonOut(['error' => 'Masih ada pengerjaan tersimpan. Selesaikan atau reset draft paket sebelum menambah soal.'], 409);
        }
        freezeExamAttempts($pdo, $examId);
        $maxStmt = $pdo->prepare('SELECT COALESCE(MAX(number), 0) FROM questions WHERE exam_id = ?');
        $maxStmt->execute([$examId]);
        $nextNum = (int)$maxStmt->fetchColumn() + 1;
        $ins = $pdo->prepare('INSERT INTO questions (exam_id, number, question_text, question_visual, options_json, correct_key, explanation) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $ins->execute([$examId, $nextNum, $qText, $qVis, json_encode($cleanOpts, JSON_UNESCAPED_UNICODE), $correct, $explanation]);
        $newId = (int)$pdo->lastInsertId();
        $pdo->commit();
        logActivity($pdo, 'parent_add_question', (string)$meta['child_name'], (string)$meta['subject'], (string)$meta['title'], "Tambah soal #{$nextNum} (Kunci: {$correct})");
        jsonOut(['ok' => true, 'id' => $newId, 'number' => $nextNum]);
    }

    if ($action === 'parent_edit_question' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $id = (int)($b['id'] ?? 0);
        $qText = trim((string)($b['question_text'] ?? ''));
        $correct = strtoupper(trim((string)($b['correct_key'] ?? '')));
        if ($examId < 1 || $id < 1 || $qText === '') {
            jsonOut(['error' => 'Soal dan pilihan jawaban wajib diisi'], 400);
        }
        $cleanOpts = validateQuestionOptions($b['options'] ?? null, $correct);
        $pdo->beginTransaction();
        $meta = getExamContext($pdo, $examId);
        $st = $pdo->prepare('SELECT * FROM questions WHERE id = ? AND exam_id = ?');
        $st->execute([$id, $examId]);
        $old = $st->fetch();
        if (!$old) { $pdo->rollBack(); jsonOut(['error' => 'Soal tidak ditemukan di paket ini'], 404); }
        $st = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $st->execute([$examId]);
        if ((int)$st->fetchColumn() > 0) { $pdo->rollBack(); jsonOut(['error' => 'Masih ada pengerjaan tersimpan. Selesaikan atau reset draft paket sebelum edit soal.'], 409); }
        freezeExamAttempts($pdo, $examId);
        $qVis = array_key_exists('question_visual', $b)
            ? sanitizeVisual((string)$b['question_visual'])
            : (string)$old['question_visual'];
        $up = $pdo->prepare('UPDATE questions SET question_text = ?, question_visual = ?, options_json = ?, correct_key = ?, explanation = ? WHERE id = ? AND exam_id = ?');
        $up->execute([$qText, $qVis, json_encode($cleanOpts, JSON_UNESCAPED_UNICODE), $correct, trim((string)($b['explanation'] ?? '')), $id, $examId]);
        $pdo->commit();
        $keyNote = strtoupper((string)$old['correct_key']) === $correct ? "Kunci: {$correct}" : "Kunci: {$old['correct_key']} → {$correct}";
        logActivity($pdo, 'parent_edit_question', (string)($meta['child_name'] ?? ''), (string)($meta['subject'] ?? ''), (string)($meta['title'] ?? "Exam #{$examId}"), "Edit soal #{$old['number']} ({$keyNote})");
        jsonOut(['ok' => true, 'id' => $id]);
    }

    if ($action === 'parent_delete_question' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $id = (int)($b['id'] ?? 0);
        if ($examId < 1 || $id < 1) {
            jsonOut(['error' => 'Parameter soal tidak valid'], 400);
        }
        $pdo->beginTransaction();
        $meta = getExamContext($pdo, $examId);
        $st = $pdo->prepare('SELECT id, number, question_text FROM questions WHERE id = ? AND exam_id = ?');
        $st->execute([$id, $examId]);
        $old = $st->fetch();
        if (!$old) { $pdo->rollBack(); jsonOut(['error' => 'Soal tidak ditemukan di paket ini'], 404); }
        $st = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $st->execute([$examId]);
        if ((int)$st->fetchColumn() > 0) {
            $pdo->rollBack();
            jsonOut(['error' => 'Masih ada pengerjaan tersimpan. Selesaikan atau reset draft paket sebelum menghapus soal.'], 409);
        }
        freezeExamAttempts($pdo, $examId);
        $del = $pdo->prepare('DELETE FROM questions WHERE id = ? AND exam_id = ?');
        $del->execute([$id, $examId]);
        // Re-number remaining questions cleanly 1..N
        $remStmt = $pdo->prepare('SELECT id FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC');
        $remStmt->execute([$examId]);
        $remIds = $remStmt->fetchAll(PDO::FETCH_COLUMN);
        $renum = $pdo->prepare('UPDATE questions SET number = ? WHERE id = ?');
        foreach ($remIds as $idx => $qid) {
            $renum->execute([$idx + 1, (int)$qid]);
        }
        $remaining = count($remIds);
        $pdo->commit();
        logActivity($pdo, 'parent_delete_question', (string)($meta['child_name'] ?? ''), (string)($meta['subject'] ?? ''), (string)($meta['title'] ?? "Exam #{$examId}"), "Hapus soal #{$old['number']} (sisa {$remaining} soal)");
        jsonOut(['ok' => true, 'remaining' => $remaining]);
    }

    // 10. PARENT ADD/UPDATE QUESTION
    if ($action === 'parent_save_question' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $id = (int)($b['id'] ?? 0);
        $examId = (int)($b['exam_id'] ?? 0);
        $num = (int)($b['number'] ?? 1);
        $qText = trim((string)($b['question_text'] ?? ''));
        $qVis = sanitizeVisual((string)($b['question_visual'] ?? ''));
        $opts = is_array($b['options'] ?? null) ? $b['options'] : [];
        foreach ($opts as &$op) {
            if (isset($op['visual'])) $op['visual'] = sanitizeVisual((string)$op['visual']);
        }
        unset($op);
        $corr = strtoupper(trim((string)($b['correct_key'] ?? 'A')));
        $exp = trim((string)($b['explanation'] ?? ''));
        if (!$examId || $qText === '' || count($opts) < 2) {
            jsonOut(['error' => 'Soal dan minimal 2 pilihan jawaban wajib diisi'], 400);
        }
        $busy = $pdo->prepare('SELECT (SELECT COUNT(*) FROM attempts WHERE exam_id = ?) + (SELECT COUNT(*) FROM drafts WHERE exam_id = ?)');
        $busy->execute([$examId, $examId]);
        if ((int)$busy->fetchColumn() > 0) {
            jsonOut(['error' => 'Gunakan editor soal di tab Paket agar riwayat nilai tetap aman, dan selesaikan draft lebih dulu.'], 409);
        }
        if ($id > 0) {
            $st = $pdo->prepare("UPDATE questions SET number=?, question_text=?, question_visual=?, options_json=?, correct_key=?, explanation=? WHERE id=? AND exam_id=?");
            $st->execute([$num, $qText, $qVis, json_encode($opts, JSON_UNESCAPED_UNICODE), $corr, $exp, $id, $examId]);
            jsonOut(['id' => $id, 'ok' => true]);
        } else {
            $st = $pdo->prepare("INSERT INTO questions (exam_id, number, question_text, question_visual, options_json, correct_key, explanation) VALUES (?, ?, ?, ?, ?, ?, ?)");
            $st->execute([$examId, $num, $qText, $qVis, json_encode($opts, JSON_UNESCAPED_UNICODE), $corr, $exp]);
            jsonOut(['id' => (int)$pdo->lastInsertId(), 'ok' => true]);
        }
    }

    // 11. PARENT DELETE EXAM / QUESTION / ATTEMPT
    if ($action === 'parent_delete' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $type = (string)($b['type'] ?? '');
        $id = (int)($b['id'] ?? 0);
        $allowed = ['exam' => 'exams', 'question' => 'questions', 'attempt' => 'attempts', 'grade' => 'grades', 'draft' => 'drafts', 'child' => 'children'];
        if (!isset($allowed[$type]) || !$id) jsonOut(['error' => 'Parameter hapus tidak valid'], 400);
        $table = $allowed[$type];
        $logChild = ''; $logSubj = ''; $logTitle = ucfirst($type) . " #{$id}"; $logDetail = "Hapus {$type} #{$id}";
        if ($type === 'child') {
            $q = $pdo->prepare("SELECT name FROM children WHERE id=?");
            $q->execute([$id]);
            if ($r = $q->fetch()) {
                $logChild = (string)$r['name'];
                $logTitle = "Hapus Profil Anak";
                $logDetail = "Hapus profil anak {$r['name']}";
            }
        } elseif ($type === 'exam') {
            $ctx = getExamContext($pdo, $id);
            if ($ctx) {
                $logChild = (string)$ctx['child_name'];
                $logSubj = (string)$ctx['subject'];
                $logTitle = (string)$ctx['title'];
                $logDetail = "Hapus paket soal ({$logSubj})";
            }
        } elseif ($type === 'attempt') {
            $q = $pdo->prepare("SELECT a.score, c.name AS child_name, e.subject, e.title FROM attempts a JOIN children c ON a.child_id=c.id JOIN exams e ON a.exam_id=e.id WHERE a.id=?");
            $q->execute([$id]);
            if ($r = $q->fetch()) {
                $logChild = (string)$r['child_name'];
                $logSubj = (string)$r['subject'];
                $logTitle = (string)$r['title'];
                $logDetail = "Hapus riwayat nilai (Skor: {$r['score']})";
            }
        } elseif ($type === 'draft') {
            $q = $pdo->prepare("SELECT c.name AS child_name, e.subject, e.title FROM drafts d JOIN children c ON d.child_id=c.id JOIN exams e ON d.exam_id=e.id WHERE d.id=?");
            $q->execute([$id]);
            if ($r = $q->fetch()) {
                $logChild = (string)$r['child_name'];
                $logSubj = (string)$r['subject'];
                $logTitle = (string)$r['title'];
                $logDetail = "Hapus draft pengerjaan";
            }
        }
        $st = $pdo->prepare("DELETE FROM {$table} WHERE id = ?");
        $st->execute([$id]);
        logActivity($pdo, 'parent_delete', $logChild, $logSubj, $logTitle, $logDetail);
        jsonOut(['ok' => true]);
    }

    // 11B. PARENT RESET SCORES & DRAFTS FOR AN EXAM (KEEPING QUESTIONS INTACT)
    if ($action === 'parent_reset_exam_scores' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        if (!$examId) jsonOut(['error' => 'exam_id wajib diisi'], 400);
        $ctx = getExamContext($pdo, $examId);
        $pdo->beginTransaction();
        $st1 = $pdo->prepare("DELETE FROM attempts WHERE exam_id = ?");
        $st1->execute([$examId]);
        $delAttempts = $st1->rowCount();
        $st2 = $pdo->prepare("DELETE FROM drafts WHERE exam_id = ?");
        $st2->execute([$examId]);
        $delDrafts = $st2->rowCount();
        $pdo->commit();
        logActivity($pdo, 'parent_reset', (string)($ctx['child_name'] ?? ''), (string)($ctx['subject'] ?? ''), (string)($ctx['title'] ?? "Exam #{$examId}"), "Reset skor ({$delAttempts} nilai, {$delDrafts} draft)");
        jsonOut(['ok' => true, 'deleted_attempts' => $delAttempts, 'deleted_drafts' => $delDrafts]);
    }

    // 12. PARENT UPLOAD IMAGE
    if ($action === 'parent_upload_image' && $method === 'POST') {
        requireParent($appSecret);
        if (empty($_FILES['image']['tmp_name'])) jsonOut(['error' => 'File gambar tidak ditemukan'], 400);
        $f = $_FILES['image'];
        if ($f['size'] > 3 * 1024 * 1024) jsonOut(['error' => 'Ukuran maksimal gambar 3 MB'], 400);
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($f['tmp_name']);
        $map = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif'];
        if (!isset($map[$mime])) jsonOut(['error' => 'Format harus PNG, JPG, WEBP, atau GIF'], 400);
        $uploadDir = __DIR__ . '/assets/uploads';
        if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);
        $fname = 'q_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $map[$mime];
        if (!move_uploaded_file($f['tmp_name'], $uploadDir . '/' . $fname)) {
            jsonOut(['error' => 'Gagal menyimpan file gambar'], 500);
        }
        logActivity($pdo, 'parent_upload_image', 'Orang Tua', '', 'Upload Gambar Soal', 'assets/uploads/' . $fname);
        jsonOut(['url' => 'assets/uploads/' . $fname]);
    }

    // 13B. PARENT TOGGLE SOUND (ENABLE / DISABLE CHILD SOUND)
    if ($action === 'parent_toggle_sound' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $enabled = !empty($b['enabled']) ? '1' : '0';
        $st = $pdo->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('sound_enabled', ?)");
        $st->execute([$enabled]);
        logActivity($pdo, 'parent_setting', '', '', 'Pengaturan Suara', $enabled === '1' ? 'Mengaktifkan suara anak' : 'Mematikan suara anak');
        jsonOut(['ok' => true, 'sound_enabled' => ($enabled === '1')]);
    }

    // 13. PARENT CHANGE PIN
    if ($action === 'parent_change_pin' && $method === 'POST') {
        requireParent($appSecret);
        $b = getJsonBody();
        $newPin = trim((string)($b['new_pin'] ?? ''));
        if (!preg_match('/^\d{4,8}$/', $newPin)) {
            jsonOut(['error' => 'PIN baru harus 4 sampai 8 digit angka'], 400);
        }
        $hash = hash('sha256', 'cbt3r-pin:' . $newPin);
        $st = $pdo->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('parent_pin_hash', ?)");
        $st->execute([$hash]);
        logActivity($pdo, 'parent_change_pin', 'Orang Tua', '', 'Pengaturan PIN', 'Mengubah PIN Mode Orang Tua');
        jsonOut(['ok' => true]);
    }

    jsonOut(['error' => 'Endpoint tidak dikenal'], 404);
} catch (Throwable $e) {
    jsonOut(['error' => 'Server error: ' . $e->getMessage()], 500);
}
