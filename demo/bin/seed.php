<?php
/**
 * Fills the demo with clearly fake data: people, sites and outcomes are all
 * invented, and every domain is under the reserved .example TLD. Every event goes
 * through the real ingestion and stage engine, so what the console shows is
 * computed the same way production would compute it.
 *
 *   php bin/seed.php [--accounts=420] [--seed=7]
 */

$opts = getopt('', ['accounts::', 'seed::']);
$dbPath = getenv('PSP_DB') ?: dirname(__DIR__) . '/data/demo.sqlite';
foreach ([$dbPath, "$dbPath-wal", "$dbPath-shm"] as $f) {
    if (is_file($f)) {
        unlink($f);
    }
}
require dirname(__DIR__) . '/src/bootstrap.php';
Db::pdo()->exec('PRAGMA synchronous = OFF');

final class Seed
{
    public static int $now;
    private static int $uuidCounter = 0;

    public const FIRST = ['Amara', 'Ben', 'Carmen', 'Dmitri', 'Elena', 'Farah', 'Gabe', 'Hana', 'Ibrahim', 'Jess', 'Kofi', 'Lena', 'Mateo', 'Nadia', 'Owen', 'Priya', 'Quinn', 'Rosa', 'Sven', 'Tara', 'Uma', 'Victor', 'Wren', 'Xavier', 'Yuki', 'Zoe', 'Aiden', 'Bianca', 'Chidi', 'Dana', 'Emeka', 'Freya', 'Gio', 'Holly', 'Ines', 'Jonah', 'Kira', 'Liam', 'Maya', 'Noor', 'Oscar', 'Pia', 'Rafael', 'Sana', 'Theo', 'Valeria', 'Will', 'Yara', 'Zain', 'Ada'];
    public const LAST = ['Okafor', 'Lindqvist', 'Moreau', 'Haddad', 'Novak', 'Castillo', 'Brennan', 'Sato', 'Mensah', 'Kowalski', 'Ferreira', 'Ahmed', 'Rossi', 'Patel', 'Becker', 'Duarte', 'Nguyen', 'OConnell', 'Ivanova', 'Tanaka', 'Silva', 'Fischer', 'Kaur', 'Larsen', 'Mbeki', 'Romero', 'Walsh', 'Yilmaz', 'Abebe', 'Costa', 'Dubois', 'Eriksen', 'Grant', 'Hughes', 'Jensen', 'Klein', 'Lopez', 'Murphy', 'Nakamura', 'Olsen'];
    public const NICHE = ['Yoga Studio', 'Coaching', 'Bakery', 'Fitness', 'Photography', 'Marketing Lab', 'Design Co', 'Academy', 'Law Office', 'Dental Care', 'Realty', 'Travel Notes', 'Pet Care', 'Garden Supply', 'Wellness', 'Money Habits', 'Kitchen', 'Podcast', 'Music School', 'Life Design', 'Running Club', 'Ceramics', 'Language Lab', 'Bike Shop', 'Skin Studio', 'Career Coach', 'Home Repair', 'Nutrition', 'Calligraphy', 'Woodworks'];
    public const ADJ = ['Bright', 'North', 'Maple', 'Quiet', 'Golden', 'Blue', 'Wild', 'Little', 'Urban', 'Clear', 'True', 'Open', 'Brave', 'Simple', 'Second', 'Hidden', 'Rooted', 'Kind'];

    public static function rnd(): float
    {
        return mt_rand() / (mt_getrandmax() + 1);
    }

    public static function chance(float $p): bool
    {
        return self::rnd() < $p;
    }

    public static function pick(array $items)
    {
        return $items[mt_rand(0, count($items) - 1)];
    }

    /** $weights: value => weight */
    public static function weighted(array $weights)
    {
        $r = self::rnd() * array_sum($weights);
        foreach ($weights as $value => $w) {
            if (($r -= $w) <= 0) {
                return $value;
            }
        }
        return array_key_last($weights);
    }

    public static function gauss(): float
    {
        return sqrt(-2 * log(max(1e-12, self::rnd()))) * cos(2 * M_PI * self::rnd());
    }

    public static function lognormalDays(float $median, float $sigma): float
    {
        return exp(log($median) + $sigma * self::gauss());
    }

    public static function uuid(): string
    {
        $h = md5('seed-' . (++self::$uuidCounter) . '-' . mt_rand());
        return sprintf('%s-%s-4%s-%s-%s', substr($h, 0, 8), substr($h, 8, 4), substr($h, 13, 3), substr($h, 16, 4), substr($h, 20, 12));
    }

    public static function slug(string $s): string
    {
        return trim(preg_replace('/[^a-z0-9]+/', '', strtolower($s)), '-');
    }

    public static function siteName(): string
    {
        return self::chance(0.5)
            ? self::pick(self::LAST) . ' ' . self::pick(self::NICHE)
            : self::pick(self::ADJ) . ' ' . self::pick(self::NICHE);
    }
}

/**
 * A second, independent random stream for the Product insights data (releases,
 * update habits, features, integrations, dashboard language). Keeping it apart
 * from mt_rand means the iteration 1 data (stages, pilot, outreach) is unchanged.
 */
final class Rng
{
    private static int $s = 1107;
    private static int $uuids = 0;

    public static function next(): float
    {
        $x = self::$s;
        $x ^= ($x << 13) & 0xffffffff;
        $x ^= $x >> 17;
        $x ^= ($x << 5) & 0xffffffff;
        self::$s = $x & 0xffffffff;
        return self::$s / 4294967296;
    }

    public static function chance(float $p): bool
    {
        return self::next() < $p;
    }

    public static function int(int $min, int $max): int
    {
        return $min + (int) floor(self::next() * ($max - $min + 1));
    }

    public static function weighted(array $weights)
    {
        $r = self::next() * array_sum($weights);
        foreach ($weights as $value => $w) {
            if (($r -= $w) <= 0) {
                return $value;
            }
        }
        return array_key_last($weights);
    }

    public static function lognormal(float $median, float $sigma): float
    {
        $g = sqrt(-2 * log(max(1e-12, self::next()))) * cos(2 * M_PI * self::next());
        return exp(log($median) + $sigma * $g);
    }

    public static function uuid(): string
    {
        $h = md5('insights-' . (++self::$uuids) . '-' . self::next());
        return sprintf('%s-%s-4%s-%s-%s', substr($h, 0, 8), substr($h, 8, 4), substr($h, 13, 3), substr($h, 16, 4), substr($h, 20, 12));
    }
}

/**
 * A third random stream, for the Activations page (weekly switch totals and answers
 * to the deactivation question). Separate again, so nothing on the other pages moves.
 */
final class Stream
{
    public function __construct(private int $s)
    {
    }

    public function next(): float
    {
        $x = $this->s;
        $x ^= ($x << 13) & 0xffffffff;
        $x ^= $x >> 17;
        $x ^= ($x << 5) & 0xffffffff;
        $this->s = $x & 0xffffffff;
        return $this->s / 4294967296;
    }

    public function chance(float $p): bool
    {
        return $this->next() < $p;
    }

    public function weighted(array $weights)
    {
        $r = $this->next() * array_sum($weights);
        foreach ($weights as $value => $w) {
            if (($r -= $w) <= 0) {
                return $value;
            }
        }
        return array_key_last($weights);
    }

    /** A count around $mean, with roughly Poisson-sized noise. */
    public function around(float $mean): int
    {
        $g = sqrt(-2 * log(max(1e-12, $this->next()))) * cos(2 * M_PI * $this->next());
        return max(0, (int) round($mean + $g * sqrt(max(1.0, $mean))));
    }
}

Seed::$now = Time::now();
mt_srand((int) ($opts['seed'] ?? 7));
$accountsToMake = (int) ($opts['accounts'] ?? 420);
$day = 86400;
$now = Seed::$now;

// How each product's journey tends to go. p = chance of reaching the next stage,
// median/sigma = days it takes (lognormal). Invented, for the demo.
$journeys = [
    'tl' => ['p' => [1 => 0.74, 2 => 0.72, 3 => 0.52], 'median' => [1 => 1.2, 2 => 2.5, 3 => 6], 'sigma' => 1.0, 'habit' => 0.55],
    'ta' => ['p' => [1 => 0.66, 2 => 0.62, 3 => 0.55], 'median' => [1 => 3, 2 => 7, 3 => 9], 'sigma' => 0.9, 'habit' => 0.5],
    'tqb' => ['p' => [1 => 0.70, 2 => 0.66, 3 => 0.60], 'median' => [1 => 1.5, 2 => 3, 3 => 4], 'sigma' => 0.9, 'habit' => 0.5],
];
$milestoneNames = [];
foreach (Products::all() as $code => $cfg) {
    $milestoneNames[$code] = array_flip(array_diff_key($cfg['milestones'], ['activated' => 1, 'adopted' => 1]));
}
$versions = ['11.0' => 1, '11.1' => 2, '11.1.1' => 2, '11.2' => 5, '11.2.0.1' => 4];
$phpVersions = ['7.4' => 1.5, '8.0' => 2.5, '8.1' => 16, '8.2' => 28, '8.3' => 33, '8.4' => 16, '8.5' => 3];
$wpVersions = ['6.7' => 5, '6.8' => 12, '6.9' => 25, '7.0' => 33, '7.1' => 25];

// ---------------------------------------------------------------------------
// Product insights data (iteration 2). Everything below uses Rng, not mt_rand.
// ---------------------------------------------------------------------------

// Releases customers could install, in days before today. Patch releases group into
// their release (11.4.1 counts as 11.4).
$releasePlan = [
    'tl' => ['10.8' => 420, '10.9' => 330, '11.0' => 252, '11.1' => 196, '11.2' => 135, '11.2.1' => 121, '11.3' => 86, '11.4' => 44, '11.4.1' => 30, '11.5' => 16],
    'ta' => ['10.8' => 410, '10.9' => 300, '11.0' => 240, '11.1' => 180, '11.2' => 120, '11.3' => 70, '11.3.1' => 55, '11.4' => 23],
    'tqb' => ['10.9' => 380, '11.0' => 260, '11.1' => 175, '11.2' => 110, '11.3' => 58, '11.3.1' => 40, '11.4' => 9],
];
$releases = [];
foreach ($releasePlan as $p => $list) {
    foreach ($list as $v => $daysAgo) {
        $at = $now - $daysAgo * $day - 9 * 3600;
        $releases[$p][$v] = $at;
        Db::run('INSERT INTO releases (product, version, released_at) VALUES (?, ?, ?)', [$p, $v, Time::iso($at)]);
    }
    asort($releases[$p]);
}

/**
 * When a site moves to each release. Sites with auto-updates move within a day or
 * two; others lag by weeks; a few stop updating at some point and stay put.
 * Returns the version installed at $start and the [time, version] updates after it.
 */
function updatePlan(array $list, int $start, array $habit): array
{
    $installed = null;
    foreach ($list as $v => $at) {
        if ($at <= $start) {
            $installed = $v;
        }
    }
    $installed ??= array_key_first($list);
    $steps = [];
    $current = $installed;
    $times = [];
    foreach ($list as $v => $at) {
        if (version_compare($v, $installed, '<=')) {
            continue;
        }
        $lag = $habit['lag'] * (0.6 + Rng::next());
        $when = max($at, $start) + (int) ($lag * 86400) + Rng::int(0, 20 * 3600);
        if ($habit['frozen_at'] !== null && $when > $habit['frozen_at']) {
            continue;
        }
        $times[] = [$when, $v];
    }
    usort($times, fn($a, $b) => $a[0] <=> $b[0]);
    foreach ($times as [$when, $v]) {
        if (version_compare($v, $current, '>')) {
            $steps[] = [$when, $v];
            $current = $v;
        }
    }
    return [$installed, $steps];
}

function versionAt(array $plan, int $t): string
{
    [$v, $steps] = $plan;
    foreach ($steps as [$when, $to]) {
        if ($when <= $t) {
            $v = $to;
        }
    }
    return $v;
}

/**
 * Which catalog features a site set up, when, how many, and whether they're in use.
 * Invented, with a built-in pattern for the demo: some features are more common
 * on sites that reached First value.
 */
function featuresFor(string $p, array $t, bool $reachedValue, array $products): array
{
    if ($t[2] === null) {
        return [];
    }
    $out = [];
    $add = function (string $key, int $at, int $count) use (&$out, $t) {
        if (!isset($out[$key])) {
            $out[$key] = ['set_at' => $at, 'count' => $count, 'in_use_chance' => 0.78];
        }
    };
    $later = fn(float $median) => $t[2] + (int) (Rng::lognormal($median, 1.0) * 86400);
    $count = fn(float $mean) => 1 + (int) floor(-log(max(1e-9, Rng::next())) * $mean);
    $lift = fn(float $base, float $withValue) => $reachedValue ? $withValue : $base;

    if ($p === 'tl') {
        $add(Rng::weighted(['popup' => 40, 'in_content' => 20, 'slide_in' => 15, 'ribbon' => 8, 'widget' => 7, 'full_screen' => 4, 'scroll_mat' => 3, 'post_footer' => 2, 'php_insert' => 1]), $t[2], $count(0.6));
        foreach (['popup' => [0.2, 0.32], 'in_content' => [0.18, 0.25], 'slide_in' => [0.12, 0.2], 'ribbon' => [0.06, 0.08], 'widget' => [0.07, 0.08], 'full_screen' => [0.03, 0.04], 'scroll_mat' => [0.02, 0.03], 'post_footer' => [0.03, 0.03], 'php_insert' => [0.01, 0.01]] as $k => [$b, $v]) {
            if (Rng::chance($lift($b, $v))) {
                $add($k, $later(12), $count(0.5));
            }
        }
        $add(Rng::weighted(['trigger_page_load' => 34, 'trigger_time' => 30, 'trigger_exit_intent' => 18, 'trigger_scroll' => 11, 'trigger_click' => 5, 'trigger_element' => 2]), $t[2], $count(0.4));
        foreach (['trigger_exit_intent' => [0.14, 0.3], 'trigger_time' => [0.15, 0.2], 'trigger_scroll' => [0.08, 0.12], 'trigger_click' => [0.06, 0.1], 'trigger_page_load' => [0.1, 0.1], 'trigger_element' => [0.02, 0.03]] as $k => [$b, $v]) {
            if (Rng::chance($lift($b, $v))) {
                $add($k, $later(10), $count(0.4));
            }
        }
        foreach (['thriveboxes' => [0.18, 0.28], 'shortcodes' => [0.24, 0.3], 'content_lock' => [0.04, 0.06], 'one_click' => [0.03, 0.05], 'ab_tests' => [0.05, 0.13], 'already_subscribed' => [0.08, 0.16], 'asset_delivery' => [0.05, 0.08], 'captcha' => [0.13, 0.16]] as $k => [$b, $v]) {
            if (Rng::chance($lift($b, $v))) {
                $add($k, $later(20), $count(0.3));
            }
        }
    } elseif ($p === 'tqb') {
        $add(Rng::weighted(['type_personality' => 38, 'type_number' => 18, 'type_right_wrong' => 18, 'type_percentage' => 14, 'type_survey' => 12]), $t[2], $count(0.5));
        foreach (['type_personality' => [0.12, 0.18], 'type_number' => [0.08, 0.1], 'type_right_wrong' => [0.08, 0.1], 'type_percentage' => [0.06, 0.08], 'type_survey' => [0.07, 0.07]] as $k => [$b, $v]) {
            if (Rng::chance($lift($b, $v))) {
                $add($k, $later(14), $count(0.4));
            }
        }
        foreach (['optin_gate' => [0.42, 0.68], 'splash' => [0.58, 0.62], 'results_redirect' => [0.14, 0.15], 'dynamic_results' => [0.3, 0.42], 'branching' => [0.1, 0.14],
                  'image_answers' => [0.42, 0.48], 'multi_answer' => [0.18, 0.22], 'open_ended' => [0.09, 0.1], 'video_audio' => [0.05, 0.06], 'answer_feedback' => [0.16, 0.2], 'progress_bar' => [0.48, 0.52],
                  'social_badge' => [0.07, 0.08], 'ab_tests' => [0.03, 0.06], 'skip_optin' => [0.05, 0.08]] as $k => [$b, $v]) {
            if (Rng::chance($lift($b, $v))) {
                $add($k, Rng::chance(0.6) ? $t[2] : $later(10), $count(0.3));
            }
        }
    } else {
        foreach (['video_lessons' => [0.7, 0.8], 'drip' => [0.24, 0.36], 'assessments' => [0.12, 0.18], 'certificates' => [0.2, 0.3], 'tqb_quizzes' => [in_array('tqb', $products, true) ? 0.35 : 0.02, in_array('tqb', $products, true) ? 0.45 : 0.03], 'course_bundles' => [0.06, 0.1],
                  'protected_content' => [0.36, 0.46], 'free_preview' => [0.3, 0.42], 'login_templates' => [0.18, 0.22]] as $k => [$b, $v]) {
            if (Rng::chance($lift($b, $v))) {
                $add($k, Rng::chance(0.5) ? $t[2] : $later(12), $count(0.6));
            }
        }
    }
    foreach ($out as $k => &$f) {
        $f['in_use_chance'] = in_array($k, ['php_insert', 'post_footer', 'social_badge', 'one_click', 'asset_delivery'], true) ? 0.5 : 0.8;
        $f['in_use'] = Rng::chance($f['in_use_chance']);
    }
    unset($f);
    return $out;
}

function featureSnapshot(array $features, int $at, bool $live): array
{
    $snap = [];
    foreach ($features as $k => $f) {
        if ($f['set_at'] <= $at) {
            $snap[$k] = ['count' => $f['count'], 'in_use' => $live && $f['in_use']];
        }
    }
    return $snap;
}

function integrationsFor(string $p, int $espCount, int $maxStage, array $features): array
{
    $pool = $p === 'ta'
        ? ['stripe' => 40, 'woocommerce' => 25, 'thrivecart' => 15, 'sendowl' => 8, 'membermouse' => 6, 'wishlist' => 6]
        : ['mailchimp' => 26, 'activecampaign' => 14, 'kit' => 12, 'mailerlite' => 10, 'aweber' => 9, 'brevo' => 7, 'fluentcrm' => 6, 'getresponse' => 5, 'drip' => 3, 'hubspot' => 3, 'constantcontact' => 3, 'klaviyo' => 2];
    $n = $p === 'tl' ? $espCount : ($p === 'tqb' ? (Rng::chance(0.7) ? Rng::int(1, 2) : 0) : (Rng::chance(0.8) ? 1 : 0));
    $connected = [];
    while (count($connected) < $n) {
        $connected[Rng::weighted($pool)] = true;
    }
    $connected = array_keys($connected);
    $canUse = $p === 'tqb' ? isset($features['optin_gate']) : $maxStage >= 3;
    $used = [];
    foreach ($connected as $i => $name) {
        if ($canUse && ($i === 0 || Rng::chance(0.45))) {
            $used[] = $name;
        }
    }
    // A few sites connect a second service and never use it; some leave a stale one behind.
    if ($used && Rng::chance(0.12)) {
        array_pop($used);
    }
    return ['connected' => $connected, 'used' => $used];
}

function releaseOf(string $version): string
{
    return implode('.', array_slice(explode('.', $version), 0, 2));
}

/** Themes come from a fixed list; anything else is "custom or other", since custom theme names often carry a business name. */
function themeBucket(string $theme): string
{
    return in_array($theme, ['Thrive Theme Builder', 'Astra', 'GeneratePress', 'Kadence', 'Divi', 'Twenty Twenty-Five', 'Hello Elementor'], true) ? $theme : 'Custom or other';
}

/** The language most of the site's admins use in the dashboard. Usually the site's own. */
function dashboardLanguage(string $locale): string
{
    if (str_starts_with($locale, 'en_')) {
        return Rng::chance(0.04) ? Rng::weighted(['es_ES' => 2, 'de_DE' => 1, 'pt_BR' => 1]) : $locale;
    }
    return Rng::chance(0.22) ? 'en_US' : $locale;
}

// What the weekly job would have written, rebuilt from the simulation below.
$sim = [];
$consentAnswers = [];

$assigned = [];
$pending = [];
$stats = ['accounts' => 0, 'sites' => 0, 'events' => 0, 'assignments' => 0, 'outreach' => 0];

/** Send one event or profile through the real ingestion path, received shortly after it happened. */
function deliver(array $install, int $occurred, ?array $event, ?array $profile = null, bool $insights = false): void
{
    global $stats;
    $body = [];
    if ($event) {
        $event['event_id'] = $insights ? Rng::uuid() : Seed::uuid();
        $event['occurred_at'] = Time::iso($occurred);
        $body['events'] = [$event];
        $stats['events']++;
    }
    if ($profile) {
        $body['profile'] = $profile;
    }
    $received = min(Seed::$now, $occurred + ($insights ? Rng::int(30, 1200) : mt_rand(30, 1200)));
    Ingest::collect($install, $body, $received);
}

function makeProfile(array $site, string $php, string $wp, array $products): array
{
    return [
        'site_name' => $site['name'],
        'site_url' => $site['url'],
        'php_version' => $php,
        'wp_version' => $wp,
        'db_version' => $site['db'],
        'locale' => $site['locale'],
        'admin_locale' => $site['admin_locale'],
        'multisite' => $site['multisite'],
        'environment' => $site['environment'],
        'theme' => $site['theme'],
        'ttb_active' => $site['theme'] === 'Thrive Theme Builder',
        'thrive_products' => $products,
        'dashboard_version' => '11.2',
        'other_plugins' => $site['plugins'],
        'consent_version' => '2026-11-help-me-succeed-v1',
    ];
}

function metricsFor(string $product, int $stage, array $s, bool $hasValueWeek, int $value): array
{
    switch ($product) {
        case 'tl':
            return [
                'campaigns' => $stage >= 2 ? 1 + ($stage >= 4 ? mt_rand(0, 3) : mt_rand(0, 1)) : 0,
                'campaigns_displaying' => $stage >= 3 ? mt_rand(1, 2) : ($stage === 2 && $s['display_set'] ? 1 : 0),
                'impressions_7d' => $stage >= 3 ? (int) Seed::lognormalDays(280, 1.1) : 0,
                'leads_7d' => $value,
                'email_services_connected' => $s['esp'],
            ];
        case 'ta':
            return ['courses' => $stage >= 2 ? mt_rand(1, 3) : 0, 'published_courses' => $stage >= 3 ? mt_rand(1, 2) : 0, 'enrollments_7d' => $value];
        default:
            return ['quizzes' => $stage >= 2 ? mt_rand(1, 4) : 0, 'quiz_impressions_7d' => $stage >= 3 ? (int) Seed::lognormalDays(150, 1.0) : 0, 'completions_7d' => $value];
    }
}

/** Times (unix) each stage was reached; null if not (yet). */
function journey(array $j, int $start, float $boost = 1.0): array
{
    $t = [1 => $start, 2 => null, 3 => null, 4 => null];
    for ($s = 1; $s <= 3; $s++) {
        if ($t[$s] === null || !Seed::chance(min(0.97, $j['p'][$s] * $boost))) {
            break;
        }
        $next = $t[$s] + (int) (Seed::lognormalDays($j['median'][$s], $j['sigma']) * 86400);
        $t[$s + 1] = $next <= Seed::$now ? $next : null;
    }
    return $t;
}

for ($a = 0; $a < $accountsToMake; $a++) {
    $first = Seed::pick(Seed::FIRST);
    $last = Seed::pick(Seed::LAST);
    $kind = Seed::weighted(['single' => 86, 'multi' => 10, 'agency' => 4]);
    $siteCount = match ($kind) { 'agency' => mt_rand(5, 11), 'multi' => mt_rand(2, 3), default => 1 };
    $consent = Seed::chance($kind === 'agency' ? 0.85 : 0.6);
    $agencyDomain = Seed::slug(Seed::pick(Seed::ADJ) . Seed::pick(['digital', 'studio', 'web', 'growth'])) . '.example';
    $accountId = 'acct_' . substr(md5("acct-$a-" . mt_rand()), 0, 10);

    $sites = [];
    for ($k = 0; $k < $siteCount; $k++) {
        $name = Seed::siteName();
        $domain = Seed::slug($name) . mt_rand(1, 99) . '.example';
        $sites[] = ['name' => $name, 'url' => "https://$domain", 'domain' => $domain, 'environment' => 'production'];
    }
    if ($siteCount >= 2 && Seed::chance(0.3)) {
        $sites[] = ['name' => $sites[0]['name'] . ' (staging)', 'url' => 'https://staging.' . $sites[0]['domain'], 'domain' => 'staging.' . $sites[0]['domain'], 'environment' => 'staging'];
    }

    $emailDomain = $kind === 'agency' ? $agencyDomain : $sites[0]['domain'];
    $accountCreated = $now - mt_rand(20, 700) * $day;
    Db::run(
        'INSERT INTO accounts (account_id, name, email, plan, help_consent, help_consent_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
            $accountId, "$first $last", strtolower($first) . "@$emailDomain",
            Seed::weighted(['Thrive Suite (annual)' => 65, 'Thrive Suite (quarterly)' => 25, 'Thrive Leads (single product)' => 10]),
            $consent ? 1 : 0, $consent ? Time::iso($now - mt_rand(1, 140) * $day) : null, Time::iso($accountCreated),
        ]
    );
    $stats['accounts']++;

    foreach ($sites as $site) {
        $tier = $consent ? 'identified' : (Seed::chance(0.75) ? 'anonymous' : null);
        if ($tier === null) {
            // Never opted in: invisible to the platform. Only the "No thanks" answer is counted, with no ID.
            $answerWeek = Time::week($now - Rng::int(1, 140) * $day);
            $consentAnswers[$answerWeek]['declined'] = ($consentAnswers[$answerWeek]['declined'] ?? 0) + 1;
            continue;
        }

        $products = array_keys(array_filter(['tl' => Seed::chance(0.78), 'ta' => Seed::chance(0.3), 'tqb' => Seed::chance(0.25)]));
        if (!$products) {
            $products = ['tl'];
        }
        $existing = Seed::chance(0.4); // an existing customer who opted in after launch
        $consentAt = $existing ? $now - mt_rand(15, 130) * $day : null;

        $site += [
            'db' => Seed::weighted(['MySQL 8.0' => 45, 'MySQL 8.4' => 15, 'MariaDB 10.6' => 15, 'MariaDB 10.11' => 20, 'MariaDB 11.4' => 5]),
            'locale' => Seed::weighted(['en_US' => 60, 'en_GB' => 10, 'de_DE' => 6, 'fr_FR' => 5, 'es_ES' => 5, 'pt_BR' => 4, 'en_AU' => 4, 'nl_NL' => 3, 'it_IT' => 3]),
            'multisite' => Seed::chance(0.04),
            'theme' => Seed::weighted(['Thrive Theme Builder' => 45, 'Astra' => 15, 'GeneratePress' => 10, 'Kadence' => 10, 'Divi' => 8, 'Twenty Twenty-Five' => 7, 'Hello Elementor' => 5]),
            'plugins' => array_values(array_filter(['woocommerce', 'wp-rocket', 'elementor', 'litespeed-cache', 'wpforms-lite', 'fluent-crm', 'learndash'], fn() => Seed::chance(0.18))),
        ];
        $php = Seed::weighted($phpVersions);
        $wp = Seed::weighted($wpVersions);
        $productVersions = [];
        foreach ($products as $p) {
            $productVersions[$p] = Seed::weighted($versions); // kept so the iteration 1 random sequence is unchanged; replaced below
        }

        // Iteration 2 traits, from the second random stream.
        $site['admin_locale'] = dashboardLanguage($site['locale']);
        $updateHabit = ['mode' => Rng::weighted(['auto' => 35, 'manual' => 57, 'frozen' => 8])];
        $updateHabit['lag'] = $updateHabit['mode'] === 'auto' ? Rng::next() * 1.5 : min(200, Rng::lognormal(18, 0.9));

        $installId = Seed::uuid();
        $earliest = null;
        $timelines = [];
        foreach ($products as $p) {
            $j = $journeys[$p];
            if ($existing) {
                $start = $consentAt - mt_rand(60, 900) * $day;
                $t = journey($j, $start, 1.25);
            } else {
                $start = $now - mt_rand(2, 140) * $day - mt_rand(0, $day);
                $t = journey($j, $start);
            }
            $timelines[$p] = $t;
            $earliest = $earliest === null ? $start : min($earliest, $start);
        }
        $registerAt = $existing ? $consentAt : $earliest + mt_rand(300, 6 * 3600);
        $registerAt = min($registerAt, $now - 3600);

        $plans = [];
        foreach ($products as $p) {
            $activatedAt = $timelines[$p][1];
            $h = $updateHabit + ['frozen_at' => $updateHabit['mode'] === 'frozen' ? $activatedAt + (int) (Rng::next() * max($day, $now - $activatedAt)) : null];
            $plans[$p] = updatePlan($releases[$p], $activatedAt, $h);
            $productVersions[$p] = versionAt($plans[$p], $registerAt);
        }
        // Recorded on the activation event, so "First value by release" means the release they started on.
        $activationStamp = fn(string $p) => [
            'version' => versionAt($plans[$p], $timelines[$p][1]), 'php_version' => $php, 'wp_version' => $wp, 'locale' => $site['locale'],
            'theme' => themeBucket($site['theme']), 'page_builder' => in_array('elementor', $site['plugins'], true) ? 'elementor' : 'none',
        ];
        $consentAnswers[Time::week($registerAt)][$tier] = ($consentAnswers[Time::week($registerAt)][$tier] ?? 0) + 1;

        Ingest::register(['install_id' => $installId, 'tier' => $tier, 'account_id' => $tier === 'identified' ? $accountId : null], $registerAt);
        $install = Db::one('SELECT * FROM installs WHERE install_id = ?', [$installId]);
        $stats['sites']++;

        // Profile on registration. 15% upgrade PHP and 30% upgrade WordPress later; the record is overwritten in place.
        deliver($install, $registerAt, null, makeProfile($site, $php, $wp, $productVersions));
        $profileChanges = [];
        if (Seed::chance(0.15)) {
            $newer = array_filter(array_keys($phpVersions), fn($v) => version_compare($v, $php, '>'));
            if ($newer) {
                $profileChanges[] = [$registerAt + mt_rand(5, 120) * $day, 'php', Seed::pick(array_values($newer))];
            }
        }
        if (Seed::chance(0.3)) {
            $newer = array_filter(array_keys($wpVersions), fn($v) => version_compare($v, $wp, '>'));
            if ($newer) {
                $profileChanges[] = [$registerAt + mt_rand(3, 120) * $day, 'wp', Seed::pick(array_values($newer))];
            }
        }

        $isPilotSite = $tier === 'identified' && $site['environment'] === 'production';
        $queue = []; // [time, product, event]

        foreach ($products as $p) {
            $j = $journeys[$p];
            $t = $timelines[$p];
            $s = [
                'esp' => Seed::chance(0.82) ? mt_rand(1, 2) : 0,
                'display_set' => Seed::chance(0.6),
                'drift_at' => Seed::chance(0.25) ? $registerAt + mt_rand(5, 90) * $day : null,
            ];

            // Past pilot: accounts that sat at Live long enough entered the daily list and were randomized.
            if ($p === 'tl' && $isPilotSite && !$existing && $t[3] !== null) {
                $stuckAt = $t[3] + 14 * $day;
                $stillThere = $t[4] === null || $t[4] > $stuckAt;
                if ($stillThere && $stuckAt > $now - 75 * $day && $stuckAt < $now - $day && !isset($assigned[$accountId]) && Seed::chance(0.6)) {
                    $listedAt = min($now - 3600, $stuckAt + mt_rand(0, 4) * $day);
                    $arm = Seed::chance(0.5) ? 'contact' : 'holdout';
                    $assigned[$accountId] = true;
                    Db::run(
                        'INSERT INTO assignments (account_id, product, install_id, from_stage, arm, assigned_at) VALUES (?, ?, ?, ?, ?, ?)',
                        [$accountId, 'tl', $installId, 3, $arm, Time::iso($listedAt)]
                    );
                    $stats['assignments']++;
                    // Invented effect: contacted accounts reach First value a bit more often.
                    $t[4] = null;
                    if (Seed::chance($arm === 'contact' ? 0.27 : 0.15)) {
                        $t[4] = $listedAt + mt_rand(1, 30) * $day + mt_rand(0, $day);
                    } elseif (Seed::chance(0.1)) {
                        $t[4] = $listedAt + mt_rand(31, 60) * $day;
                    }
                    $t[4] = ($t[4] !== null && $t[4] <= $now) ? $t[4] : null;
                    if ($t[4] === null) {
                        $s['esp'] = Seed::chance(0.35) ? 0 : $s['esp'];
                    }
                    if ($arm === 'contact' && Seed::chance(0.85)) {
                        $s['outreach'] = [$listedAt + mt_rand(0, 2 * $day), $t[3]];
                    }
                }
            }

            $habit = $t[4] !== null && Seed::chance($j['habit']);
            $slipFrom = ($t[4] !== null && Seed::chance(0.12)) ? $now - mt_rand(35, 60) * $day : null;
            $maxStage = max(array_keys(array_filter($t)));

            // Endings: people who stall early are the ones who leave.
            $end = $now;
            $deactAt = null;
            $leaveChance = [1 => 0.3, 2 => 0.25, 3 => 0.15, 4 => 0.05][$maxStage];
            if (Seed::chance($leaveChance)) {
                $deactAt = $t[$maxStage] + mt_rand(5, 70) * $day;
                if ($deactAt >= $now || $deactAt <= $registerAt) {
                    $deactAt = null;
                }
            }
            $quietAt = (!$deactAt && Seed::chance(0.05)) ? $now - mt_rand(16, 60) * $day : null;
            if ($deactAt) {
                $end = $deactAt;
            } elseif ($quietAt && $quietAt > $registerAt) {
                $end = $quietAt;
            }

            $features = featuresFor($p, $t, $t[4] !== null, $products);
            $integrations = integrationsFor($p, $s['esp'], $maxStage, $features);
            $activeUntil = $deactAt ?? (($quietAt && $quietAt > $registerAt) ? $quietAt + 10 * $day : $now + $day);
            $sim[] = ['p' => $p, 'env' => $site['environment'], 'from' => $registerAt, 'until' => $activeUntil, 'plan' => $plans[$p]];
            foreach ($plans[$p][1] as [$when, $v]) {
                if ($when > $registerAt && $when < $end) {
                    $queue[] = [$when, $p, ['insights_event' => ['product' => $p, 'name' => 'plugin_updated', 'properties' => ['version' => $v]]]];
                    $queue[] = [$when + 1, null, ['product_version' => [$p, $v]]];
                }
            }

            // Opt-in: existing customers backfill; new ones report their activation (they opted in during onboarding).
            if ($existing) {
                $known = ['activated' => Time::iso($t[1])];
                for ($st = 2; $st <= 4; $st++) {
                    if ($t[$st] !== null && $t[$st] <= $registerAt) {
                        $known[$milestoneNames[$p][$st]] = Time::iso($t[$st]);
                    }
                }
                $queue[] = [$registerAt, $p, ['product' => $p, 'name' => 'backfill', 'properties' => ['milestones' => $known, 'version' => $productVersions[$p]]]];
            } else {
                $queue[] = [$t[1], $p, ['product' => $p, 'name' => 'plugin_activated', 'properties' => $activationStamp($p)]];
            }

            for ($st = 2; $st <= 4; $st++) {
                if ($t[$st] !== null && $t[$st] > $registerAt && $t[$st] < $end && !Seed::chance(0.02)) {
                    $queue[] = [$t[$st], $p, ['product' => $p, 'name' => $milestoneNames[$p][$st]]];
                }
            }

            // Weekly heartbeats from opt-in until the site leaves or goes quiet.
            for ($hb = $registerAt; $hb <= $end; $hb += 7 * $day + mt_rand(-3600, 3600)) {
                $stage = 1;
                for ($st = 2; $st <= 4; $st++) {
                    if ($t[$st] !== null && $t[$st] <= $hb) {
                        $stage = $st;
                    }
                }
                $value = 0;
                if ($stage >= 4 && !($slipFrom && $hb >= $slipFrom)) {
                    $value = $habit ? (Seed::chance(0.92) ? max(1, (int) Seed::lognormalDays(9, 0.9)) : 0) : (Seed::chance(0.3) ? mt_rand(1, 3) : 0);
                }
                $reached = [];
                for ($st = 2; $st <= 4; $st++) {
                    if ($t[$st] !== null && $t[$st] <= $hb) {
                        $reached[$milestoneNames[$p][$st]] = Time::iso($t[$st]);
                    }
                }
                $adminSeen = ($s['drift_at'] && $hb > $s['drift_at']) ? $s['drift_at'] : $hb - mt_rand(0, 5 * $day);
                $queue[] = [$hb, $p, ['product' => $p, 'name' => 'heartbeat', 'properties' => [
                    'week' => Time::week($hb),
                    'value' => $value,
                    'metrics' => metricsFor($p, $stage, $s, $value > 0, $value),
                    'milestones' => $reached,
                    'last_admin_seen_at' => Time::iso(max($registerAt, $adminSeen)),
                    'features' => featureSnapshot($features, $hb, $stage >= 3),
                    'integrations' => $stage >= 3 ? $integrations : ['connected' => $stage >= 2 ? $integrations['connected'] : [], 'used' => []],
                    'auto_updates' => $updateHabit['mode'] === 'auto',
                ]]];
            }

            if ($deactAt) {
                // Drawn for every site so the random sequence is unchanged; only Help me succeed
                // sites add their answer to the site's record. The deactivation itself carries no reason.
                $reason = Seed::weighted(['not_working' => 3, 'temporary' => 3, 'not_needed' => 2, 'switching' => 1]);
                $queue[] = [$deactAt, $p, ['product' => $p, 'name' => 'plugin_deactivated']];
                if ($tier === 'identified') {
                    $queue[] = [$deactAt + 1, $p, ['answer_event' => ['product' => $p, 'name' => 'deactivation_answer', 'properties' => ['reason' => $reason]]]];
                }
                if (Seed::chance(0.4) && $deactAt + 3 * $day < $now) {
                    $queue[] = [$deactAt + mt_rand(1, 20) * $day, $p, ['product' => $p, 'name' => 'plugin_uninstalled']];
                }
            }

            if (!empty($s['outreach']) && $tier === 'identified') {
                $stats['outreach']++;
                $pending[] = [$installId, $accountId, $p, $s['outreach'][0]];
            }

            // Occasional help outside the pilot, earlier in the journey.
            if ($tier === 'identified' && $maxStage <= 2 && Seed::chance(0.08)) {
                $pending[] = [$installId, $accountId, $p, min($now - 3600, $t[1] + mt_rand(4, 20) * $day)];
                $stats['outreach']++;
            }
        }

        foreach ($profileChanges as [$at, $field, $value]) {
            if ($at < $now) {
                $queue[] = [$at, null, ['profile_change' => [$field, $value]]];
            }
        }

        usort($queue, fn($x, $y) => $x[0] <=> $y[0]);
        foreach ($queue as [$at, $p, $event]) {
            if ($at > $now) {
                continue;
            }
            if (isset($event['answer_event'])) {
                // Delivered without either random stream, so nothing else in the seed moves.
                static $answers = 0;
                $h = md5('answer-' . (++$answers) . "-$installId");
                $e = $event['answer_event'] + ['event_id' => sprintf('%s-%s-4%s-%s-%s', substr($h, 0, 8), substr($h, 8, 4), substr($h, 13, 3), substr($h, 16, 4), substr($h, 20, 12)), 'occurred_at' => Time::iso($at)];
                Ingest::collect($install, ['events' => [$e]], min(Seed::$now, $at + 60));
                $stats['events']++;
                continue;
            }
            if (isset($event['insights_event'])) {
                deliver($install, $at, $event['insights_event'], null, true);
                continue;
            }
            if (isset($event['product_version'])) {
                [$changed, $version] = $event['product_version'];
                $productVersions[$changed] = $version;
                deliver($install, $at, null, makeProfile($site, $php, $wp, $productVersions), true);
                continue;
            }
            if (isset($event['profile_change'])) {
                [$field, $value] = $event['profile_change'];
                if ($field === 'php') {
                    $php = $value;
                } else {
                    $wp = $value;
                }
                deliver($install, $at, null, makeProfile($site, $php, $wp, $productVersions));
                continue;
            }
            deliver($install, $at, $event);
        }
    }
}

// Weekly totals, as the Sunday job would have written them: how many sites had each
// value, never which sites. Groups under 10 are folded away when the row is written.
function foldSmall(array $cells): array
{
    asort($cells);
    $small = array_keys(array_filter($cells, fn($n) => $n < 10));
    if (count($small) === 1) {
        // Fold the next smallest too, so the hidden group can't be worked out from the total.
        foreach (array_keys($cells) as $k) {
            if (!in_array($k, $small, true)) {
                $small[] = $k;
                break;
            }
        }
    }
    $other = 0;
    foreach ($small as $k) {
        $other += $cells[$k];
        unset($cells[$k]);
    }
    if ($other >= 10) {
        $cells['_other'] = $other;
    }
    return $cells;
}

$monday = strtotime('monday this week', $now);
for ($w = 1; $w <= 16; $w++) {
    $weekEnd = $monday - ($w - 1) * 7 * $day;
    $label = Time::week($weekEnd - 1);
    $totals = [];
    foreach ($sim as $r) {
        if ($r['env'] !== 'production' || $r['from'] > $weekEnd || $r['until'] <= $weekEnd) {
            continue;
        }
        $totals[$r['p']]['active'][''] = ($totals[$r['p']]['active'][''] ?? 0) + 1;
        $release = releaseOf(versionAt($r['plan'], $weekEnd));
        $totals[$r['p']]['release'][$release] = ($totals[$r['p']]['release'][$release] ?? 0) + 1;
    }
    foreach ($totals as $p => $metrics) {
        foreach ($metrics as $metric => $cells) {
            foreach ($metric === 'release' ? foldSmall($cells) : $cells as $value => $n) {
                Db::run('INSERT INTO weekly_totals (week, product, metric, value, sites) VALUES (?, ?, ?, ?, ?)', [$label, $p, $metric, (string) $value, $n]);
            }
        }
    }
}
// Consent answers are plain counters with nothing attached, so they're kept as they are.
// Sites that said no never reach the demo, so most "No thanks" answers are invented
// here, at roughly the rate the plan expects (about 4 in 10 saying yes to something).
foreach ($consentAnswers as $week => &$answers) {
    $yes = ($answers['anonymous'] ?? 0) + ($answers['identified'] ?? 0);
    $answers['declined'] = ($answers['declined'] ?? 0) + (int) round($yes * (1.2 + 0.6 * Rng::next()));
}
unset($answers);
foreach ($consentAnswers as $week => $answers) {
    foreach ($answers as $answer => $n) {
        Db::run('INSERT INTO weekly_totals (week, product, metric, value, sites) VALUES (?, ?, ?, ?, ?)', [$week, '', 'consent', $answer, $n]);
    }
}

// ---------------------------------------------------------------------------
// Activations page (iteration 3). Weekly switch totals as the Wednesday job would have
// written them, and anonymous answers to the deactivation question. Invented at the
// scale we'd expect from opted-in sites in production (a few thousand Leads sites),
// because the few hundred seeded sites above give single-digit weeks. Uses Stream.
// ---------------------------------------------------------------------------
$st = new Stream(2203);
$switchPlan = [
    // active at the start, activations a week, share first seen, deactivations a week,
    // share of first-seen activations switched off within 7 and 30 days, opt-ins a week
    'tl' => ['active' => 3400, 'on' => 70, 'new' => 0.74, 'off' => 40, 'off7' => 0.09, 'off30' => 0.17, 'optins' => 9],
    'ta' => ['active' => 1250, 'on' => 24, 'new' => 0.80, 'off' => 14, 'off7' => 0.06, 'off30' => 0.13, 'optins' => 3],
    'tqb' => ['active' => 800, 'on' => 17, 'new' => 0.78, 'off' => 16, 'off7' => 0.13, 'off30' => 0.25, 'optins' => 2],
];
$season = ['05' => 1.0, '06' => 0.95, '07' => 0.92, '08' => 0.85, '09' => 1.0, '10' => 1.05, '11' => 1.12];
$reasonWeights = [
    1 => ['temporary' => 20, 'not_working' => 22, 'hard_to_use' => 10, 'broke_after_update' => 2, 'conflict' => 10, 'slow' => 6, 'missing' => 8, 'switching' => 11, 'price' => 3, 'not_needed' => 5, 'other' => 6],
    0 => ['temporary' => 25, 'not_working' => 6, 'hard_to_use' => 4, 'broke_after_update' => 6, 'conflict' => 8, 'slow' => 9, 'missing' => 9, 'switching' => 10, 'price' => 9, 'not_needed' => 14, 'other' => 5],
];
$reasonTilt = ['tl' => ['conflict' => 6, 'slow' => 2], 'ta' => ['not_needed' => 7, 'missing' => 3, 'price' => 2], 'tqb' => ['switching' => 9, 'hard_to_use' => 3]];
$followUp = [
    'tl' => ['conflict' => ['wp-rocket' => 30, 'litespeed-cache' => 22, 'elementor' => 12, 'divi' => 10, 'autoptimize' => 6, 'astra' => 4, 'thrive' => 3, 'woocommerce' => 2, 'generatepress' => 1, 'kadence' => 1, 'else' => 9],
        'switching' => ['esp-forms' => 16, 'optinmonster' => 14, 'convertbox' => 10, 'elementor-popups' => 8, 'bloom' => 3, 'convert-pro' => 3, 'popup-maker' => 4, 'else' => 6]],
    'ta' => ['conflict' => ['woocommerce' => 12, 'elementor' => 8, 'divi' => 6, 'wp-rocket' => 5, 'litespeed-cache' => 4, 'thrive' => 3, 'astra' => 3, 'else' => 8],
        'switching' => ['learndash' => 12, 'hosted' => 11, 'lifterlms' => 6, 'tutor' => 7, 'memberpress' => 5, 'else' => 5]],
    'tqb' => ['conflict' => ['elementor' => 8, 'wp-rocket' => 6, 'divi' => 5, 'litespeed-cache' => 4, 'thrive' => 4, 'else' => 7],
        'switching' => ['typeform' => 11, 'interact' => 9, 'wpforms' => 7, 'formidable' => 5, 'qsm' => 4, 'else' => 6]],
];
// Invented comments, already cleaned the way they would be on arrival. [reason, product or '', text]
$commentPool = [
    ['temporary', '', 'Testing a conflict with my cache plugin, will turn it back on.'],
    ['temporary', '', 'Moving the site to a new host this weekend.'],
    ['temporary', '', 'Turning everything off to find a bug. Probably not you.'],
    ['not_working', 'tl', "The popup never showed on mobile and I couldn't find the setting."],
    ['not_working', 'tl', "Spent an hour on it and the form still doesn't connect to my email list."],
    ['not_working', 'tl', 'Das Popup wird auf dem Handy nicht angezeigt.'],
    ['not_working', 'tqb', 'The editor kept freezing when I added a second question.'],
    ['not_working', 'ta', "Lessons wouldn't unlock after the student finished the previous one."],
    ['not_working', '', "Couldn't get it working with my membership plugin. Please email me at [email removed]."],
    ['hard_to_use', 'tl', 'Too many settings. I just wanted one simple form.'],
    ['hard_to_use', 'tqb', "Couldn't work out how to show a different result for each answer."],
    ['hard_to_use', 'ta', 'I followed the video but my course page looks nothing like it.'],
    ['hard_to_use', '', 'So many options that I never knew where to start.'],
    ['broke_after_update', 'tl', 'After updating, the form shows twice on every page.'],
    ['broke_after_update', 'tqb', 'The latest update broke the layout of the results page.'],
    ['broke_after_update', 'tqb', 'Después de actualizar, el cuestionario no carga.'],
    ['broke_after_update', 'ta', 'Since the update, students get logged out on the lesson page.'],
    ['broke_after_update', '', "Something in the last version clashes with my theme's header. Details here: [link removed]"],
    ['broke_after_update', '', "Updated and the editor won't load anymore."],
    ['conflict', 'tl', 'My cache plugin keeps serving the old version of the popup to everyone.'],
    ['conflict', '', "Breaks my page builder's layout on the homepage."],
    ['conflict', '', 'Two Thrive products both load their own fonts and the site crawls.'],
    ['conflict', 'ta', 'Checkout stops working when this is on.'],
    ['slow', '', 'PageSpeed score dropped by 20 points with it switched on.'],
    ['slow', 'tl', 'The admin gets very slow once there are more than 50 campaigns.'],
    ['slow', 'tqb', "Loads scripts on pages that don't even have a quiz."],
    ['slow', '', 'Ficou lento demais no celular.'],
    ['missing', 'tl', 'I need to send leads to two lists at once, based on a checkbox.'],
    ['missing', 'tl', 'No way to schedule a campaign to start and stop on set dates.'],
    ['missing', 'tqb', 'Need a way to export quiz answers for each person.'],
    ['missing', 'tqb', 'I need the result to recommend a product, with its price.'],
    ['missing', 'ta', "Students can't download their certificate as a PDF."],
    ['missing', 'ta', 'Need lessons that only one group of students can see.'],
    ['switching', '', 'Our agency standardised on one tool for all clients.'],
    ['switching', '', 'A client asked for a specific tool.'],
    ['switching', 'ta', "Moving to a hosted platform so I don't have to manage WordPress."],
    ['switching', 'tl', "My email service has forms built in now, so I don't need a separate tool."],
    ['price', '', 'The renewal price is too high for a small blog.'],
    ['price', '', "My license ran out and I'm not renewing this year."],
    ['price', 'ta', "Can't justify the cost for one course."],
    ['not_needed', 'tl', 'The launch is over, so the popups can go.'],
    ['not_needed', 'ta', 'Course finished, closing the site at the end of the month.'],
    ['not_needed', 'tqb', 'The quiz was for a one-off campaign.'],
    ['not_needed', '', "Client project handed over, they're cancelling their license."],
    ['not_needed', '', "Je n'en ai plus besoin pour ce site."],
    ['other', '', 'Rebuilding the whole site from scratch.'],
    ['other', '', 'Budget cuts, cancelling a few tools.'],
    ['other', '', "Just cleaning up plugins I'm not using."],
];
$commentChance = ['other' => 0.7, 'temporary' => 0.12, 'missing' => 0.45, 'hard_to_use' => 0.4];
$optInShare = 0.42; // share of deactivating sites that are opted in; the question is asked on all of them

// The deactivation question for one week of one product (shared by the two Activations blocks).
$askWeek = function (Stream $s, string $p, array $plan, string $label, int $weekStart, int $off, bool $recent) use ($day, $releases, $optInShare, $reasonWeights, $reasonTilt, $followUp, $commentChance, $commentPool): void {
    // The question goes to every site that deactivates, except bulk and "asked in the
    // last 30 days". Opted-in sites also count a skip; other sites send only answers.
    foreach ([1 => $off, 0 => (int) round($off / $optInShare) - $off] as $optedIn => $deactivating) {
        $shown = (int) round($deactivating * 0.86);
        $answered = (int) round($shown * ($optedIn ? 0.34 + 0.08 * $s->next() : 0.30 + 0.08 * $s->next()));
        for ($k = 0; $k < ($optedIn ? $shown : $answered); $k++) {
            $at = $weekStart + (int) ($s->next() * 7 * $day);
            $versions = array_keys(array_filter($releases[$p], fn($t) => $t <= $at));
            $pick = $s->weighted(['latest' => 55, 'previous' => 30, 'older' => 15]);
            $idx = count($versions) - 1 - ($pick === 'latest' ? 0 : ($pick === 'previous' ? 1 : 2 + (int) ($s->next() * 3)));
            $version = releaseOf($versions[max(0, $idx)]);
            $firstWeek = $s->chance(0.18 + $plan['off7'] * 1.5) ? 1 : 0;
            if ($k >= $answered) {
                Db::run('INSERT INTO deactivation_answers (week, product, version, reason, first_week, opted_in) VALUES (?, ?, ?, NULL, ?, 1)', [$label, $p, $version, $firstWeek]);
                continue;
            }
            $weights = $reasonWeights[$firstWeek];
            foreach ($reasonTilt[$p] as $r => $extra) {
                $weights[$r] += $extra;
            }
            if ($recent) {
                $weights['broke_after_update'] = (int) round($weights['broke_after_update'] * 1.7);
            }
            $reason = $s->weighted($weights);
            $follow = (isset($followUp[$p][$reason]) && $s->chance(0.72)) ? $s->weighted($followUp[$p][$reason]) : null;
            $comment = null;
            if ($s->chance($commentChance[$reason] ?? 0.28)) {
                $fits = array_values(array_filter($commentPool, fn($c) => $c[0] === $reason && ($c[1] === '' || $c[1] === $p)));
                if ($fits) {
                    $comment = $fits[(int) floor($s->next() * count($fits))][2];
                }
            }
            Db::run(
                'INSERT INTO deactivation_answers (week, product, version, reason, follow_up, comment, first_week, opted_in) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [$label, $p, $version, $reason, $follow, $comment, $firstWeek, $optedIn]
            );
        }
    }
};

Db::pdo()->beginTransaction();
foreach ($switchPlan as $p => $plan) {
    $active = $plan['active'];
    $mainReleases = array_filter($releases[$p], fn($v) => substr_count($v, '.') === 1, ARRAY_FILTER_USE_KEY);
    for ($w = 26; $w >= 1; $w--) {
        $weekStart = $monday - $w * 7 * $day;
        $weekEnd = $weekStart + 7 * $day;
        $label = Time::week($weekStart);
        $f = $season[gmdate('m', $weekStart)] ?? 1.0;
        $recent = (bool) array_filter($mainReleases, fn($at) => $at >= $weekStart - 14 * $day && $at < $weekEnd);
        $on = $st->around($plan['on'] * $f * ($recent ? 1.06 : 1.0));
        $new = (int) round($on * min(0.95, max(0.5, $plan['new'] + ($st->next() - 0.5) * 0.08)));
        $off = $st->around($plan['off'] * (2 - $f) * ($recent ? 1.12 : 1.0));
        $offExisting = $off - (int) round($off * (0.08 + 0.06 * $st->next())); // switched off by sites that were active when the week began
        $totals = ['switch_active' => $active, 'switch_new' => $new, 'switch_back' => $on - $new, 'switch_off' => $off, 'switch_off_existing' => $offExisting];
        // Cohort outcomes, written once enough time has passed to know them (7 or 30 days, plus the 48 hours).
        if ($weekEnd + 9 * $day <= $now) {
            $totals['switch_new_off7'] = (int) round($new * max(0.0, $plan['off7'] + ($st->next() - 0.5) * 0.04));
        }
        if ($weekEnd + 32 * $day <= $now) {
            $totals['switch_new_off30'] = max($totals['switch_new_off7'], (int) round($new * max(0.0, $plan['off30'] + ($st->next() - 0.5) * 0.05)));
        }
        foreach ($totals as $metric => $n) {
            Db::run('INSERT INTO weekly_totals (week, product, metric, value, sites) VALUES (?, ?, ?, ?, ?)', [$label, $p, $metric, '', $n]);
        }
        $active += $on - $off + $st->around($plan['optins']);

        $askWeek($st, $p, $plan, $label, $weekStart, $off, $recent);
    }
}
Db::pdo()->commit();

// Outreach log entries, written after the events so their stages are known.
$authors = ['Maya (Support)', 'Jordan (Support)'];
foreach ($pending as [$installId, $accountId, $p, $at]) {
    if ($at >= $now || !Db::one('SELECT 1 FROM installs WHERE install_id = ?', [$installId])) {
        continue;
    }
    $stage = (int) (Db::one(
        'SELECT MAX(stage) AS s FROM milestones WHERE install_id = ? AND product = ? AND occurred_at <= ?',
        [$installId, $p, Time::iso($at)]
    )['s'] ?? 1);
    Db::run(
        'INSERT INTO outreach (account_id, install_id, product, stage_at_contact, channel, outcome, note, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $accountId, $installId, $p, max(1, $stage),
            Seed::weighted(['email' => 80, 'chat' => 10, 'call' => 10]),
            Seed::weighted(['sent' => 50, 'replied' => 25, 'call_booked' => 8, 'no_response' => 12, 'not_interested' => 5]),
            Seed::pick([null, null, 'Sent the display settings checklist', 'Suggested a shorter form', 'Offered a quick call', 'Shared the template guide']),
            Seed::pick($authors), Time::iso($at),
        ]
    );
}

for ($i = 0; $i < 6; $i++) {
    Db::run('INSERT INTO withdrawals (tier, created_at) VALUES (?, ?)', ['identified', Time::iso($now - mt_rand(1, 90) * $day)]);
}
// A few earlier looks at sites support contacted, so the access log isn't empty.
$viewed = Db::all('SELECT o.install_id, o.product FROM outreach o JOIN installs i ON i.install_id = o.install_id ORDER BY o.created_at DESC LIMIT 3');
foreach ([['Jordan (Support)', 'viewed_site'], ['Maya (Support)', 'viewed_site'], ['Maya (Support)', 'exported'], ['Jordan (Support)', 'viewed_site']] as $k => [$actor, $action]) {
    $site = $viewed[$k % max(1, count($viewed))] ?? null;
    $target = $action === 'exported' ? '38 rows (tl, stuck)' : ($site ? "{$site['install_id']} ({$site['product']})" : 'a seeded site');
    Db::run('INSERT INTO access_log (actor, action, target, created_at) VALUES (?, ?, ?, ?)', [$actor, $action, $target, Time::iso($now - (6 - $k) * $day)]);
}

// ---------------------------------------------------------------------------
// Integration volume (iteration 5): everything Leads or Quiz Builder sends to a service.
// What the server keeps from each site's reports: its latest 28-day volume per service,
// and the Wednesday job's weekly totals per service, which never name a site. Volume
// follows each site's own weekly results, scaled by a heavy-tailed site size. Uses its
// own stream, run last, so nothing earlier moves.
// ---------------------------------------------------------------------------
$su = new Stream(2705);
$gauss = fn() => sqrt(-2 * log(max(1e-12, $su->next()))) * cos(2 * M_PI * $su->next());
$thisWeek = Time::week($now);
$lastWeek = Time::week($now - 7 * $day);
// Each period's complete weeks, newest first: 4 (the 28 days), 12, 26 and 52.
$windows = [];
foreach ([4, 12, 26, 52] as $n) {
    for ($k = 0; $k < $n; $k++) {
        $windows[$n][Time::week($now - (7 + 7 * $k) * $day)] = true;
    }
}
$heartbeats = Db::all(
    "SELECT e.install_id, e.product, e.properties FROM events e JOIN site_profiles p ON p.install_id = e.install_id
     WHERE e.name = 'heartbeat' AND e.product IN ('tl', 'tqb') AND p.environment = 'production'
     ORDER BY e.install_id, e.product, e.occurred_at"
);
// Planted: one site each on ActiveCampaign and Kit with a broken connection for the last
// three weeks (everything fails, but it's one site each), and a Mailchimp break last
// week that rejects the sign-in on most Mailchimp sites.
$broken = [];
foreach (['activecampaign', 'kit'] as $svc) {
    foreach ($heartbeats as $h) {
        $pr = json_decode($h['properties'], true);
        if ($h['product'] === 'tl' && $pr['week'] === $lastWeek && ($pr['value'] ?? 0) > 0 && in_array($svc, $pr['integrations']['used'] ?? [], true) && !isset($broken[$h['install_id']])) {
            $broken[$h['install_id']] = [$svc, Time::week($now - 21 * $day)];
            break;
        }
    }
}
$size = $split = $mailchimpHit = [];
$totals = $recent = [];
foreach ($heartbeats as $h) {
    $pr = json_decode($h['properties'], true);
    $used = $pr['integrations']['used'] ?? [];
    $value = (int) ($pr['value'] ?? 0);
    $week = $pr['week'];
    $id = $h['install_id'];
    $p = $h['product'];
    if (!$used || $value <= 0 || $week >= $thisWeek) {
        continue;
    }
    // Planted: a few large stores on Klaviyo; Drip only on small sites, so it stays a candidate to retire.
    $size[$id] ??= in_array('klaviyo', $used, true) ? 12 + 4 * $su->next() : (in_array('drip', $used, true) ? 0.3 + 0.3 * $su->next() : exp(0.9 * $gauss()));
    $split[$id] ??= $su->chance(0.25) ? 'all' : 'split';
    $volume = (int) round($value * ($p === 'tqb' ? 0.6 : 1.0) * $size[$id]);
    if ($volume <= 0) {
        continue;
    }
    $shares = [];
    if (count($used) === 1 || $split[$id] === 'all') {
        foreach ($used as $svc) {
            $shares[$svc] = $volume;
        }
    } else {
        $rest = (int) round($volume * 0.3);
        $shares[$used[0]] = $volume - $rest;
        $others = array_slice($used, 1);
        foreach ($others as $k => $svc) {
            $shares[$svc] = intdiv($rest, count($others)) + ($k < $rest % count($others) ? 1 : 0);
        }
    }
    foreach ($shares as $svc => $n) {
        if ($n <= 0) {
            continue;
        }
        $kinds = ['unreachable' => 0, 'auth' => 0, 'refused' => 0, 'unknown' => 0];
        if (isset($broken[$id]) && $broken[$id][0] === $svc && $week >= $broken[$id][1]) {
            $kinds['auth'] = $n;
        } elseif ($svc === 'mailchimp' && $p === 'tl' && $week === $lastWeek && ($mailchimpHit[$id] ??= $su->chance(0.75))) {
            for ($i = 0; $i < $n; $i++) {
                if ($su->chance(0.8)) {
                    $kinds['auth']++;
                }
            }
        } else {
            for ($i = 0; $i < $n; $i++) {
                if ($su->chance(0.004)) {
                    $kinds[$su->weighted(['unreachable' => 50, 'refused' => 30, 'unknown' => 20])]++;
                }
            }
        }
        $failed = array_sum($kinds);
        $t = &$totals["$week|$p|$svc"];
        $t ??= ['sending' => 0, 'failing' => 0, 'sent' => 0, 'failed' => 0, 'kinds' => ['unreachable' => 0, 'auth' => 0, 'refused' => 0, 'unknown' => 0]];
        $t['sending']++;
        $t['failing'] += $failed * 2 > $n ? 1 : 0;
        $t['sent'] += $n;
        $t['failed'] += $failed;
        foreach ($kinds as $k => $c) {
            $t['kinds'][$k] += $c;
        }
        unset($t);
        foreach ($windows as $len => $weeks) {
            if (isset($weeks[$week])) {
                $recent["$id|$p|$svc"][$len] = ($recent["$id|$p|$svc"][$len] ?? 0) + $n;
            }
        }
    }
}
Db::pdo()->beginTransaction();
foreach ($totals as $key => $t) {
    [$week, $p, $svc] = explode('|', $key);
    $top = null;
    if ($t['failed'] > 0) {
        arsort($t['kinds']);
        $top = array_key_first($t['kinds']);
    }
    Db::run(
        'INSERT INTO volume_totals (week, product, service, sending_sites, failing_sites, sent, failed, top_kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [$week, $p, $svc, $t['sending'], $t['failing'], $t['sent'], $t['failed'], $top]
    );
}
foreach ($recent as $key => $n) {
    [$id, $p, $svc] = explode('|', $key);
    Db::run(
        'INSERT INTO site_volume (install_id, product, service, sent_28d, sent_12w, sent_26w, sent_52w) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$id, $p, $svc, $n[4] ?? 0, $n[12] ?? 0, $n[26] ?? 0, $n[52] ?? 0]
    );
}
Db::pdo()->commit();

// ---------------------------------------------------------------------------
// Date filters (iteration 6). For each feature a site has set up and each service it has
// used, the shortest period holding its last use (never a date), built so the 4-week period
// reproduces "in use" and the 12-month period reproduces "used in the last 12 months". And 26 earlier Activations
// weeks, worked backwards from the first existing week, so no existing week or answer
// moves. Uses its own stream, run last.
// ---------------------------------------------------------------------------
$s6 = new Stream(3011);
$band = fn(?int $days) => $days === null ? null : ($days < 28 ? 4 : ($days < 84 ? 12 : ($days < 182 ? 26 : ($days < 364 ? 52 : null))));
Db::pdo()->beginTransaction();
foreach (['tl', 'ta', 'tqb'] as $p) {
    $setUpOnly = Products::get($p)['set_up_only'] ?? [];
    $live = Scope::reachedLive($p);
    foreach (Db::all('SELECT install_id, features, integrations FROM site_products WHERE product = ? ORDER BY install_id', [$p]) as $r) {
        $id = $r['install_id'];
        foreach (json_decode($r['features'] ?? '{}', true) ?: [] as $key => $f) {
            if (($f['count'] ?? 0) <= 0 || in_array($key, $setUpOnly, true)) {
                continue;
            }
            // In use means real visitor activity in the last 28 days; otherwise longer ago, or never.
            $daysAgo = !empty($f['in_use']) ? (int) floor($s6->next() * 28) : ($s6->chance(0.65) ? 29 + (int) floor($s6->next() * 372) : null);
            if ($band($daysAgo) !== null) {
                Db::run('INSERT INTO site_last_used (install_id, product, kind, item, period) VALUES (?, ?, ?, ?, ?)', [$id, $p, 'feature', $key, $band($daysAgo)]);
            }
        }
        $integrations = (json_decode($r['integrations'] ?? '{}', true) ?: []) + ['connected' => [], 'used' => []];
        foreach ($integrations['connected'] as $svc) {
            // Used by a live form now: today. Connected on a site that has been live: some time
            // in the last 12 months. Connected on a site that never went live: never.
            $daysAgo = in_array($svc, $integrations['used'], true) ? 0 : (isset($live[$id]) ? 7 + (int) floor($s6->next() * 353) : null);
            if ($band($daysAgo) !== null) {
                Db::run('INSERT INTO site_last_used (install_id, product, kind, item, period) VALUES (?, ?, ?, ?, ?)', [$id, $p, 'service', $svc, $band($daysAgo)]);
            }
        }
    }
}
// Activations: weeks 27 to 52 back. Each week's starting count is the next week's start,
// less what switched on and opted in that week, plus what switched off.
foreach ($switchPlan as $p => $plan) {
    $mainReleases = array_filter($releases[$p], fn($v) => substr_count($v, '.') === 1, ARRAY_FILTER_USE_KEY);
    $next = $plan['active'];
    for ($w = 27; $w <= 52; $w++) {
        $weekStart = $monday - $w * 7 * $day;
        $weekEnd = $weekStart + 7 * $day;
        $label = Time::week($weekStart);
        $f = $season[gmdate('m', $weekStart)] ?? 1.0;
        $recent = (bool) array_filter($mainReleases, fn($at) => $at >= $weekStart - 14 * $day && $at < $weekEnd);
        $on = $s6->around($plan['on'] * $f * ($recent ? 1.06 : 1.0));
        $new = (int) round($on * min(0.95, max(0.5, $plan['new'] + ($s6->next() - 0.5) * 0.08)));
        $off = $s6->around($plan['off'] * (2 - $f) * ($recent ? 1.12 : 1.0));
        $offExisting = $off - (int) round($off * (0.08 + 0.06 * $s6->next()));
        $optins = $s6->around($plan['optins']);
        $active = $next - $on + $off - $optins;
        $off7 = (int) round($new * max(0.0, $plan['off7'] + ($s6->next() - 0.5) * 0.04));
        $totals = [
            'switch_active' => $active, 'switch_new' => $new, 'switch_back' => $on - $new, 'switch_off' => $off, 'switch_off_existing' => $offExisting,
            'switch_new_off7' => $off7,
            'switch_new_off30' => max($off7, (int) round($new * max(0.0, $plan['off30'] + ($s6->next() - 0.5) * 0.05))),
        ];
        foreach ($totals as $metric => $n) {
            Db::run('INSERT INTO weekly_totals (week, product, metric, value, sites) VALUES (?, ?, ?, ?, ?)', [$label, $p, $metric, '', $n]);
        }
        $askWeek($s6, $p, $plan, $label, $weekStart, $off, $recent);
        $next = $active;
    }
}
Db::pdo()->commit();

printf(
    "Seeded %d accounts, %d sites, %d events, %d past pilot assignments, %d outreach entries.\nDatabase: %s\n",
    $stats['accounts'], $stats['sites'], $stats['events'], $stats['assignments'], $stats['outreach'], Db::path()
);
