<?php
/**
 * Writes the seeded demo database out as JSON, so the console can run in a
 * browser with no PHP behind it (the GitHub Pages copy).
 *
 *   php bin/export-static.php <output-dir>
 *
 * Run it right after bin/seed.php. Everything the static console shows is
 * computed here by the same Console code the PHP server uses; the browser only
 * filters, groups, sorts and masks, the way the server would.
 */

$out = $argv[1] ?? null;
if (!$out) {
    fwrite(STDERR, "Usage: php bin/export-static.php <output-dir>\n");
    exit(1);
}
if (!is_dir($out) && !mkdir($out, 0777, true)) {
    fwrite(STDERR, "Can't create $out\n");
    exit(1);
}

require dirname(__DIR__) . '/src/bootstrap.php';

Time::freeze(Time::now());
$products = array_column(Console::products(), 'code');

// Load today's list once per product, the way the console does on open. That's
// what randomizes accounts into the pilot, so it has to happen before anything
// else is read.
foreach ($products as $p) {
    Console::worklist($p, 'today', [], 'support');
}
(new ReflectionProperty(Console::class, 'rowsCache'))->setValue(null, []);

// Taken before the site details below, which would otherwise log a "viewed"
// entry for every site.
$accessLog = Console::accessLog();

$listRow = new ReflectionMethod(Console::class, 'listRow');
$write = function (string $file, $data) use ($out): void {
    file_put_contents("$out/$file", json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
};

$counts = [];
foreach ($products as $p) {
    $rows = [];
    $sites = [];
    foreach (Console::rows($p) as $r) {
        $row = $listRow->invoke(null, $r, $p, 'support');
        unset($row['other_stuck_sites']); // depends on the view, so the browser works it out
        $row['contactable'] = $r['contactable'];
        $row['eligible'] = $r['eligible'];
        $row['admin_days'] = $r['admin_days'];
        $row['pilot_contacted'] = $r['pilot'] && $r['pilot']['arm'] === 'contact'
            && Db::one('SELECT 1 FROM outreach WHERE install_id = ? AND product = ? AND created_at >= ? LIMIT 1', [$r['install_id'], $p, $r['pilot']['assigned_at']]) !== null;
        $rows[] = $row;
        $site = Console::site($r['install_id'], $p, 'support');
        // The Product role gets the same message without the person's name and site.
        $site['next_step']['pm_message'] = Console::site($r['install_id'], $p, 'pm')['next_step']['message'];
        $sites[$r['install_id']] = $site;
    }
    $write("$p.json", ['summary' => Console::summary($p), 'rows' => $rows]);
    $write("$p-sites.json", $sites);

    // Insights is already aggregated and rounded, so the browser copy gets the same
    // published bundles the server returns, one per segment.
    $insights = ['' => Insights::bundle($p, null)];
    foreach (Insights::segmentKeys($p) as $key) {
        $insights[$key] = Insights::bundle($p, $key);
    }
    $write("$p-insights.json", $insights);
    $counts[] = count($rows) . " $p";
}

// The Activations page: one published bundle per product choice and period.
$activations = [];
foreach (array_merge(['all'], $products) as $code) {
    foreach (Activations::PERIODS as $weeks) {
        $activations["$code|$weeks"] = Activations::bundle($code, $weeks);
    }
}
$write('activations.json', $activations);

// The published views behind the redesigned pages: views/{name}.json holds one bundle per
// allowed parameter combination, keyed by the canonical key (parameter names in alphabetical
// order, name=value joined by &, empty values included). views/index.json tells the browser
// which parameters each view takes, so it can validate a request the way the server does.
if (!is_dir("$out/views") && !mkdir("$out/views", 0777, true)) {
    fwrite(STDERR, "Can't create $out/views\n");
    exit(1);
}
$viewFiles = [];
$viewCount = 0;
foreach (Views::all() as $v) {
    $viewFiles[$v['name']][$v['key']] = Views::get($v['name'], $v['query']);
    $viewCount++;
}
foreach ($viewFiles as $name => $bundles) {
    $write("views/$name.json", $bundles);
}
$write('views/index.json', Views::catalog());

$write('meta.json', [
    'generated_at' => Time::iso(),
    'products' => Console::products(),
    'actors' => ['support' => Console::actor('support'), 'pm' => Console::actor('pm')],
    'access_log' => $accessLog,
]);

echo 'Exported ' . implode(', ', $counts) . " sites and $viewCount published views to $out\n";
