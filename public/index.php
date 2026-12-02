<?php
declare(strict_types=1);
$reqPath = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
if (preg_match('#/daftarnama/$#i', $reqPath)) {
    $target = rtrim($reqPath, '/');
    if (!empty($_SERVER['QUERY_STRING'])) {
        $target .= '?' . $_SERVER['QUERY_STRING'];
    }
    header('Location: ' . $target, true, 302);
    exit;
}
$appVersion = 'v1.2.4';
$appLastUpdated = '3 Des 2026, 04:02 WIB';
$v = '20261203-04';
?><!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#58CC02">
  <title>CBT 3R — Latihan Seru Rizal, Rara &amp; Rere</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@500;700&family=Nunito:wght@600;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/style.css?v=<?= $v ?>">
</head>
<body>
  <div id="app" class="app-shell" data-version="<?= htmlspecialchars($appVersion, ENT_QUOTES, 'UTF-8') ?>" data-updated="<?= htmlspecialchars($appLastUpdated, ENT_QUOTES, 'UTF-8') ?>">
    <div class="loading-screen">
      <div class="spinner"></div>
      <p>Memuat CBT 3R...</p>
    </div>
  </div>
  <div id="confetti-layer" class="confetti-layer" aria-hidden="true"></div>
  <div id="modal-root"></div>
  <script src="assets/app.js?v=<?= $v ?>"></script>
</body>
</html>
