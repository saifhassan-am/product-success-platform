<?php

/**
 * Product insights: the published tables product managers read.
 *
 * Aggregates only. Every count leaves this class rounded to the nearest 5, every
 * group under 10 sites is removed (with the next smallest, so it can't be worked out
 * from the total), and the "what if" check is precomputed. Dashboards and exports
 * read these tables and nothing else.
 */
final class Insights
{
    public const MIN_GROUP = 10;
    public const MIN_SEGMENT = 50;
    public const MIN_RATE_GROUP = 100;
    public const ROUND_TO = 5;
    public const NEW_DAYS = 90;
    private const FDR = 0.10;

    /** php.net, as of November 2026. */
    public const PHP_STATUS = [
        '7.4' => ['eol', 'End of life', 'End of life since Nov 2022'],
        '8.0' => ['eol', 'End of life', 'End of life since Nov 2023'],
        '8.1' => ['eol', 'End of life', 'End of life since Dec 31, 2025'],
        '8.2' => ['security', 'Security fixes only', 'Security fixes only, until Dec 31, 2026'],
        '8.3' => ['security', 'Security fixes only', 'Security fixes only, until Dec 31, 2027'],
        '8.4' => ['active', 'Active support', 'Active support; security fixes until Dec 2028'],
        '8.5' => ['active', 'Active support', 'Active support; security fixes until Dec 2029'],
    ];
    public const MIN_PHP = '8.1'; // Requires PHP today
    public const LANGUAGES = ['en' => 'English', 'de' => 'German', 'fr' => 'French', 'es' => 'Spanish', 'pt' => 'Portuguese', 'nl' => 'Dutch', 'it' => 'Italian'];
    public const PLUGINS = [
        'woocommerce' => 'WooCommerce', 'elementor' => 'Elementor', 'wp-rocket' => 'WP Rocket', 'litespeed-cache' => 'LiteSpeed Cache',
        'wpforms-lite' => 'WPForms', 'fluent-crm' => 'FluentCRM', 'learndash' => 'LearnDash',
    ];
    public const VIEWS = ['tl' => ['impressions_7d', 'campaign views'], 'tqb' => ['quiz_impressions_7d', 'quiz views']];

    private static array $rowsCache = [];

    // ------------------------------------------------------------------ public

    public static function bundle(string $product, ?string $segmentKey): array
    {
        $config = Products::get($product);
        $all = self::rows($product);
        $segments = self::segmentOptions($all);
        $segment = null;
        $rows = $all;
        if ($segmentKey) {
            $segment = self::findSegment($segments, $segmentKey);
            if ($segment === null) {
                throw new InvalidArgumentException('That segment isn\'t available. Segments need at least ' . self::MIN_SEGMENT . ' active sites.');
            }
            $rows = array_values(array_filter($all, fn($r) => self::segmentValue($r, $segment['dim']) === $segment['value']));
        }
        $whole = $segment === null;

        return [
            'product' => [
                'code' => $product, 'name' => $config['name'], 'catalog_status' => $config['catalog_status'], 'in_use_rule' => $config['in_use'],
                'integrations_label' => $config['integrations']['label'], 'integrations_used_label' => $config['integrations']['used_label'],
                'views_label' => self::VIEWS[$product][1] ?? null,
            ],
            'as_of' => Time::iso(),
            'segment' => $segment ? ['key' => $segmentKey, 'label' => $segment['label']] : null,
            'segments' => array_map(fn($g) => ['group' => $g['group'], 'options' => array_map(fn($o) => ['key' => $o['key'], 'label' => $o['label'], 'sites' => self::round($o['sites'])], $g['options'])], $segments),
            'coverage' => self::coverage($all, $rows),
            'tiles' => self::tiles($product, $rows),
            'releases' => self::releases($product, $rows, $whole),
            'smoke' => $whole ? self::smoke($product) : null,
            'php' => self::php($rows),
            'wordpress' => self::wordpress($rows),
            'languages' => [
                'site' => self::breakdown(self::countBy($rows, fn($r) => $r['language']), count($rows), fn($k) => self::LANGUAGES[$k] ?? strtoupper($k), 'Other languages'),
                'dashboard' => self::breakdown(self::countBy($rows, fn($r) => $r['dashboard_language']), count($rows), fn($k) => self::LANGUAGES[$k] ?? strtoupper($k), 'Other languages'),
            ],
            'alongside' => self::alongside($product, $rows),
            'features' => self::features($product, $rows),
            'integrations' => self::integrations($product, $rows),
            'whatif' => $whole ? self::whatif($product, $rows) : null,
            'first_value' => $whole ? self::firstValue($product) : null,
        ];
    }

    /** Every segment key the picker offers, for the static export. */
    public static function segmentKeys(string $product): array
    {
        $keys = [];
        foreach (self::segmentOptions(self::rows($product)) as $g) {
            foreach ($g['options'] as $o) {
                $keys[] = $o['key'];
            }
        }
        return $keys;
    }

    // ------------------------------------------------------------------ rows

    /** Active production sites for the product, with the values Insights groups by. */
    public static function rows(string $product): array
    {
        if (isset(self::$rowsCache[$product])) {
            return self::$rowsCache[$product];
        }
        $now = Time::now();
        $metric = self::VIEWS[$product][0] ?? null;
        $out = [];
        foreach (Console::rows($product) as $r) {
            if ($r['environment'] !== 'production' || !in_array($r['health'], ['active', 'slipping'], true)) {
                continue;
            }
            $activated = Time::ts($r['activated_at']);
            $out[] = [
                'install_id' => $r['install_id'],
                'account_id' => $r['account_id'],
                'contactable' => $r['contactable'],
                'tier' => $r['tier'],
                'release' => self::release((string) $r['plugin_version']),
                'php' => (string) $r['php_version'],
                'wp' => (string) $r['wp_version'],
                'language' => self::language((string) $r['locale']),
                'dashboard_language' => self::language((string) ($r['admin_locale'] ?: $r['locale'])),
                'theme' => (string) $r['theme'],
                'theme_group' => $r['theme'] === 'Thrive Theme Builder' ? 'ttb' : 'other',
                'activated' => $activated,
                'started' => $activated && Time::days($activated, $now) <= self::NEW_DAYS ? 'new' : 'established',
                'plugins' => $r['other_plugins'],
                'thrive' => array_keys((array) $r['thrive_products']),
                'auto_updates' => $r['auto_updates'] === null ? null : (int) $r['auto_updates'] === 1,
                'features' => json_decode($r['features'] ?? '{}', true) ?: [],
                'integrations' => (json_decode($r['integrations'] ?? '{}', true) ?: []) + ['connected' => [], 'used' => []],
                'views' => $metric ? (int) ($r['metrics'][$metric] ?? 0) : null,
            ];
        }
        return self::$rowsCache[$product] = $out;
    }

    public static function segmentOptions(array $rows): array
    {
        $dims = [
            ['dim' => 'release', 'group' => 'Release', 'label' => fn($v) => "On $v"],
            ['dim' => 'php', 'group' => 'PHP', 'label' => fn($v) => "PHP $v"],
            ['dim' => 'language', 'group' => 'Site language', 'label' => fn($v) => 'Site in ' . (self::LANGUAGES[$v] ?? strtoupper($v))],
            ['dim' => 'dashboard_language', 'group' => 'Dashboard language', 'label' => fn($v) => 'Dashboard in ' . (self::LANGUAGES[$v] ?? strtoupper($v))],
            ['dim' => 'theme_group', 'group' => 'Theme', 'label' => fn($v) => $v === 'ttb' ? 'Using Thrive Theme Builder' : 'Using another theme'],
            ['dim' => 'started', 'group' => 'Started', 'label' => fn($v) => $v === 'new' ? 'Started in the last ' . self::NEW_DAYS . ' days' : 'Started earlier'],
        ];
        $out = [];
        foreach ($dims as $d) {
            $counts = self::countBy($rows, fn($r) => $r[$d['dim']]);
            $options = [];
            foreach ($counts as $value => $n) {
                if ($n >= self::MIN_SEGMENT && $value !== '') {
                    $options[] = ['key' => $d['dim'] . ':' . $value, 'dim' => $d['dim'], 'value' => (string) $value, 'label' => $d['label']((string) $value), 'sites' => $n];
                }
            }
            usort($options, fn($a, $b) => $b['sites'] <=> $a['sites']);
            if ($options) {
                $out[] = ['group' => $d['group'], 'options' => $options];
            }
        }
        return $out;
    }

    public static function findSegment(array $segments, string $key): ?array
    {
        foreach ($segments as $g) {
            foreach ($g['options'] as $o) {
                if ($o['key'] === $key) {
                    return $o + ['group' => $g['group']];
                }
            }
        }
        return null;
    }

    public static function segmentValue(array $r, string $dim): string
    {
        return (string) $r[$dim];
    }

    // ------------------------------------------------------------------ sections

    public static function coverage(array $all, array $rows): array
    {
        $answers = ['anonymous' => 0, 'identified' => 0, 'declined' => 0];
        foreach (Db::all("SELECT value, SUM(sites) AS n FROM weekly_totals WHERE metric = 'consent' GROUP BY value") as $a) {
            $answers[$a['value']] = (int) $a['n'];
        }
        $asked = array_sum($answers);
        $identified = count(array_filter($rows, fn($r) => $r['tier'] === 'identified'));
        return [
            'sites' => self::round(count($rows)),
            'help_me_succeed_share' => self::share($identified, count($rows)),
            'census' => null,
            'consent' => [
                'asked' => self::round($asked),
                'anonymous_share' => self::share($answers['anonymous'], $asked),
                'identified_share' => self::share($answers['identified'], $asked),
                'declined_share' => self::share($answers['declined'], $asked),
            ],
        ];
    }

    private static function tiles(string $product, array $rows): array
    {
        $total = count($rows);
        $releases = self::releaseList($product);
        $latest = array_key_last($releases);
        $order = array_keys($releases);
        $behind = fn($rel) => ($i = array_search($rel, $order, true)) === false ? 99 : count($order) - 1 - $i;
        $known = array_filter($rows, fn($r) => $r['auto_updates'] !== null);
        return [
            ['key' => 'sites', 'label' => 'Active sites sharing data', 'value' => self::round($total), 'kind' => 'count', 'note' => 'Production sites, checked in within 10 days'],
            ['key' => 'latest', 'label' => "On the latest release ($latest)", 'value' => self::share(count(array_filter($rows, fn($r) => $r['release'] === $latest)), $total), 'kind' => 'share', 'note' => 'Released ' . self::daysAgo($releases[$latest])],
            ['key' => 'behind', 'label' => 'Two or more releases behind', 'value' => self::share(count(array_filter($rows, fn($r) => $behind($r['release']) >= 2)), $total), 'kind' => 'share', 'note' => 'Counted in releases'],
            ['key' => 'auto', 'label' => 'Auto-updates on', 'value' => self::share(count(array_filter($known, fn($r) => $r['auto_updates'])), count($known)), 'kind' => 'share', 'note' => 'For this plugin, in WordPress'],
            ['key' => 'eol', 'label' => 'On PHP with no security fixes', 'value' => self::share(count(array_filter($rows, fn($r) => (self::PHP_STATUS[$r['php']][0] ?? '') === 'eol')), $total), 'kind' => 'share', 'note' => 'PHP 8.1 and older'],
        ];
    }

    public static function releases(string $product, array $rows, bool $whole): array
    {
        $list = self::releaseList($product);
        $order = array_keys($list);
        $latest = end($order);
        $table = self::breakdown(self::countBy($rows, fn($r) => $r['release']), count($rows), fn($k) => $k, 'Older or other', fn($a, $b) => version_compare($b, $a));
        foreach ($table['rows'] as &$row) {
            $i = array_search($row['key'], $order, true);
            $row['released_at'] = isset($list[$row['key']]) ? Time::iso($list[$row['key']]) : null;
            $row['behind'] = $i === false ? null : count($order) - 1 - $i;
            $row['latest'] = $row['key'] === $latest;
        }
        unset($row);
        return $table + ['latest' => $latest, 'curves' => $whole ? self::curves($product, $list) : null];
    }

    /** Share of active sites on each recent release or newer, by weeks since it shipped. */
    public static function curves(string $product, array $list): array
    {
        $weeks = [];
        foreach (Db::all("SELECT week, metric, value, sites FROM weekly_totals WHERE product = ? AND metric IN ('active', 'release')", [$product]) as $w) {
            $weeks[$w['week']][$w['metric']][$w['value']] = (int) $w['sites'];
        }
        $now = Time::now();
        $live = ['active' => ['' => count(self::rows($product))], 'release' => self::countBy(self::rows($product), fn($r) => $r['release'])];
        $snapshots = [];
        foreach ($weeks as $week => $m) {
            $snapshots[] = [strtotime(str_replace('-W', 'W', $week)) + 7 * 86400, $m]; // end of Sunday
        }
        $snapshots[] = [$now, $live];
        usort($snapshots, fn($a, $b) => $a[0] <=> $b[0]);
        $recent = array_slice(array_keys($list), -3);
        $out = [];
        foreach (array_reverse($recent) as $release) {
            $released = $list[$release];
            $points = [];
            foreach ($snapshots as [$at, $m]) {
                $since = ($at - $released) / (7 * 86400);
                $active = $m['active'][''] ?? 0;
                if ($since < 0 || $since > 8.5 || $active < self::MIN_GROUP) {
                    continue;
                }
                $on = 0;
                foreach ($m['release'] ?? [] as $v => $n) {
                    if ($v !== '_other' && version_compare($v, $release, '>=')) {
                        $on += $n;
                    }
                }
                $points[] = ['weeks' => round($since, 2), 'share' => $on >= self::MIN_GROUP ? round(100 * $on / $active) : null, 'live' => $at === $now];
            }
            array_unshift($points, ['weeks' => 0, 'share' => 0, 'live' => false]);
            $out[] = ['release' => $release, 'released_at' => Time::iso($released), 'points' => $points];
        }
        return $out;
    }

    /**
     * Did a release hurt anyone? A smoke alarm, not proof. Sites that updated in the
     * first D days after each release, followed for 14 days; D is the same for every
     * release compared, so early and late updaters aren't mixed.
     */
    public static function smoke(string $product): array
    {
        $now = Time::now();
        $list = self::releaseList($product);
        $prod = [];
        foreach (Db::all("SELECT sp.install_id, sp.lifecycle, sp.last_heartbeat_at FROM site_products sp JOIN site_profiles p ON p.install_id = sp.install_id WHERE sp.product = ? AND p.environment = 'production'", [$product]) as $r) {
            $prod[$r['install_id']] = $r;
        }
        $updates = [];
        $lifecycle = [];
        foreach (Db::all("SELECT install_id, name, occurred_at, properties FROM events WHERE product = ? AND name IN ('plugin_updated', 'plugin_deactivated', 'plugin_activated') ORDER BY occurred_at", [$product]) as $e) {
            if (!isset($prod[$e['install_id']])) {
                continue;
            }
            $at = Time::ts($e['occurred_at']);
            if ($e['name'] === 'plugin_updated') {
                $v = (string) (json_decode($e['properties'], true)['version'] ?? '');
                $updates[$e['install_id']][] = [$at, self::release($v)];
            } else {
                $lifecycle[$e['install_id']][] = [$at, $e['name']];
            }
        }

        $order = array_keys($list);
        $candidates = $order;
        $window = 0;
        while ($candidates) {
            $newest = end($candidates);
            $window = min(28, (int) floor(($now - $list[$newest]) / 86400) - 14);
            if ($window >= 7) {
                break;
            }
            array_pop($candidates);
        }
        $compare = array_slice($candidates, -3);

        $rows = [];
        foreach (array_reverse($compare) as $release) {
            $from = $list[$release];
            $to = $from + $window * 86400;
            $n = $deact = $quiet = $down = 0;
            foreach ($updates as $id => $list2) {
                $first = null;
                foreach ($list2 as [$at, $rel]) {
                    if ($rel === $release) {
                        $first = $at;
                        break;
                    }
                }
                if ($first === null || $first < $from || $first > $to) {
                    continue;
                }
                $n++;
                $end = $first + 14 * 86400;
                foreach ($lifecycle[$id] ?? [] as $i => [$at, $name]) {
                    if ($name === 'plugin_deactivated' && $at > $first && $at <= $end) {
                        $back = false;
                        foreach ($lifecycle[$id] as [$at2, $name2]) {
                            if ($name2 === 'plugin_activated' && $at2 > $at && $at2 <= $at + 48 * 3600) {
                                $back = true;
                            }
                        }
                        if (!$back) {
                            $deact++;
                            break;
                        }
                    }
                }
                $hb = Time::ts($prod[$id]['last_heartbeat_at']);
                if ($prod[$id]['lifecycle'] === 'active' && $hb && $hb > $first && $hb <= $end && Time::days($hb, $now) > 10) {
                    $quiet++;
                }
                foreach ($list2 as [$at, $rel]) {
                    if ($at > $first && $at <= $end && version_compare($rel, $release, '<')) {
                        $down++;
                        break;
                    }
                }
            }
            $rate = fn($k) => $n >= self::MIN_RATE_GROUP ? self::interval($k, $n) : null;
            $rows[] = ['release' => $release, 'updated' => self::round($n), 'deactivated' => $rate($deact), 'quiet' => $rate($quiet), 'downgraded' => $rate($down)];
        }
        return ['window_days' => $window, 'rows' => $rows];
    }

    public static function php(array $rows): array
    {
        $table = self::breakdown(self::countBy($rows, fn($r) => $r['php']), count($rows), fn($k) => "PHP $k", 'Other versions', fn($a, $b) => version_compare($b, $a));
        foreach ($table['rows'] as &$row) {
            [$row['status'], $row['status_label'], $row['status_note']] = self::PHP_STATUS[$row['key']] ?? ['unknown', 'Unknown', ''];
        }
        unset($row);
        return $table + ['minimum' => self::MIN_PHP];
    }

    public static function wordpress(array $rows): array
    {
        $table = self::breakdown(self::countBy($rows, fn($r) => $r['wp']), count($rows), fn($k) => "WordPress $k", 'Other versions', fn($a, $b) => version_compare($b, $a));
        $latest = null;
        foreach ($rows as $r) {
            if ($latest === null || version_compare($r['wp'], $latest, '>')) {
                $latest = $r['wp'];
            }
        }
        foreach ($table['rows'] as &$row) {
            $row['latest'] = $row['key'] === $latest;
        }
        unset($row);
        return $table;
    }

    private static function alongside(string $product, array $rows): array
    {
        $total = count($rows);
        $plugins = [];
        foreach (self::PLUGINS as $slug => $name) {
            $n = count(array_filter($rows, fn($r) => in_array($slug, $r['plugins'], true)));
            $plugins[] = ['key' => $slug, 'label' => $name, 'sites' => self::round($n), 'share' => $n >= self::MIN_GROUP ? self::share($n, $total) : null];
        }
        usort($plugins, fn($a, $b) => ($b['sites'] ?? 0) <=> ($a['sites'] ?? 0));
        $thrive = [];
        foreach (Products::all() as $code => $cfg) {
            if ($code === $product) {
                continue;
            }
            $n = count(array_filter($rows, fn($r) => in_array($code, $r['thrive'], true)));
            $thrive[] = ['key' => $code, 'label' => $cfg['name'], 'sites' => self::round($n), 'share' => $n >= self::MIN_GROUP ? self::share($n, $total) : null];
        }
        return [
            'themes' => self::breakdown(self::countBy($rows, fn($r) => in_array($r['theme'], ['Thrive Theme Builder', 'Astra', 'GeneratePress', 'Kadence', 'Divi', 'Twenty Twenty-Five', 'Hello Elementor'], true) ? $r['theme'] : 'Custom or other'), $total, fn($k) => $k, 'Other themes'),
            'plugins' => $plugins,
            'thrive' => $thrive,
        ];
    }

    private static function features(string $product, array $rows): array
    {
        $total = count($rows);
        $setUpOnly = Products::get($product)['set_up_only'] ?? [];
        $groups = [];
        foreach (Products::features($product) as $key => $f) {
            $setup = count(array_filter($rows, fn($r) => ($r['features'][$key]['count'] ?? 0) > 0));
            $inUse = in_array($key, $setUpOnly, true) ? null : count(array_filter($rows, fn($r) => !empty($r['features'][$key]['in_use'])));
            $groups[$f['group']][] = [
                'key' => $key,
                'name' => $f['name'],
                'set_up' => self::round($setup),
                'set_up_share' => $setup >= self::MIN_GROUP ? self::share($setup, $total) : null,
                'set_up_only' => $inUse === null,
                'in_use' => $inUse === null ? null : self::round($inUse),
                'in_use_share' => $inUse !== null && $inUse >= self::MIN_GROUP ? self::share($inUse, $total) : null,
                'in_use_of_set_up' => $inUse !== null && $inUse >= self::MIN_GROUP && $setup ? self::share($inUse, $setup) : null,
            ];
        }
        return array_map(fn($g, $items) => ['group' => $g, 'rows' => $items], array_keys($groups), $groups);
    }

    private static function integrations(string $product, array $rows): array
    {
        $total = count($rows);
        $out = [];
        foreach (Products::get($product)['integrations']['names'] as $key => $name) {
            $connected = count(array_filter($rows, fn($r) => in_array($key, $r['integrations']['connected'], true)));
            $used = count(array_filter($rows, fn($r) => in_array($key, $r['integrations']['used'], true)));
            $out[] = [
                'key' => $key, 'name' => $name,
                'connected' => self::round($connected), 'connected_share' => $connected >= self::MIN_GROUP ? self::share($connected, $total) : null,
                'used' => self::round($used), 'used_share' => $used >= self::MIN_GROUP ? self::share($used, $total) : null,
            ];
        }
        usort($out, fn($a, $b) => [$b['connected'] ?? 0, $b['used'] ?? 0] <=> [$a['connected'] ?? 0, $a['used'] ?? 0]);
        $none = count(array_filter($rows, fn($r) => !$r['integrations']['connected']));
        return ['rows' => $out, 'none' => self::round($none), 'none_share' => self::share($none, $total)];
    }

    /** Precomputed for every pair of minimums, so nothing is summed on the screen. */
    public static function whatif(string $product, array $rows): array
    {
        $requires = Products::get($product)['requires'];
        $phpOptions = ['8.1', '8.2', '8.3', '8.4'];
        $wpOptions = ['6.5', '6.8', '6.9', '7.0'];
        $everywhere = [];
        foreach (array_keys(Products::all()) as $code) {
            foreach (self::rows($code) as $r) {
                $everywhere[$r['install_id']] = $r;
            }
        }
        $views = array_sum(array_map(fn($r) => (int) $r['views'], $rows));
        $results = [];
        foreach ($phpOptions as $php) {
            foreach ($wpOptions as $wp) {
                $hit = fn($r) => version_compare($r['php'], $php, '<') || version_compare($r['wp'], $wp, '<');
                $affected = array_filter($rows, $hit);
                $any = array_filter($everywhere, $hit);
                $accounts = count(array_unique(array_column(array_filter($affected, fn($r) => $r['contactable']), 'account_id')));
                $affectedViews = array_sum(array_map(fn($r) => (int) $r['views'], $affected));
                $results["$php|$wp"] = [
                    'sites' => self::round(count($affected)),
                    'share' => count($affected) >= self::MIN_GROUP ? self::share(count($affected), count($rows)) : null,
                    'views_share' => isset(self::VIEWS[$product]) && $views > 0 && count($affected) >= self::MIN_GROUP ? self::share($affectedViews, $views) : null,
                    'any_product_sites' => self::round(count($any)),
                    'accounts' => self::round($accounts),
                ];
            }
        }
        return [
            'php_options' => $phpOptions, 'wp_options' => $wpOptions,
            'php_minimum_today' => $requires['php'], 'wp_minimum_today' => $requires['wp'],
            'default' => ['php' => '8.2', 'wp' => '6.8'],
            'results' => $results,
        ];
    }

    /**
     * First value within 30 days, by what sites were running when they activated.
     * Same population as the main measure. Groups under 100 show no rate, and a
     * difference is highlighted only if it survives a false-discovery correction
     * across every comparison on the page.
     */
    public static function firstValue(string $product): array
    {
        $now = Time::now();
        $timed = Db::all(
            "SELECT a.install_id, a.occurred_at AS activated,
                    (SELECT MIN(v.occurred_at) FROM milestones v WHERE v.install_id = a.install_id AND v.product = a.product AND v.stage >= 4) AS valued,
                    (SELECT e.properties FROM events e WHERE e.install_id = a.install_id AND e.product = a.product AND e.name = 'plugin_activated' ORDER BY e.occurred_at LIMIT 1) AS props
             FROM milestones a WHERE a.product = ? AND a.milestone = 'activated' AND a.timing_ok = 1 AND a.occurred_at <= ?",
            [$product, Time::iso($now - 30 * 86400)]
        );
        $items = [];
        foreach ($timed as $t) {
            $props = json_decode((string) $t['props'], true) ?: [];
            $hit = $t['valued'] && Time::days(Time::ts($t['activated']), Time::ts($t['valued'])) <= 30;
            $items[] = [
                'hit' => $hit,
                'release' => isset($props['version']) ? self::release((string) $props['version']) : 'Unknown',
                'php' => isset($props['php_version']) ? 'PHP ' . $props['php_version'] : 'Unknown',
                'language' => self::LANGUAGES[self::language((string) ($props['locale'] ?? ''))] ?? 'Other',
                'theme' => ($props['theme'] ?? '') === 'Thrive Theme Builder' ? 'Thrive Theme Builder' : 'Another theme',
                'builder' => ($props['page_builder'] ?? '') === 'elementor' ? 'Elementor' : 'No page builder from our list',
                'month' => date('M Y', Time::ts($t['activated'])),
            ];
        }
        $n = count($items);
        $hits = count(array_filter($items, fn($i) => $i['hit']));
        $dims = ['release' => 'Release at activation', 'php' => 'PHP at activation', 'language' => 'Site language', 'theme' => 'Theme', 'builder' => 'Page builder', 'month' => 'Activation month'];
        $out = [];
        $tests = [];
        foreach ($dims as $dim => $label) {
            $groups = [];
            foreach ($items as $i) {
                $groups[$i[$dim]][] = $i['hit'];
            }
            uksort($groups, fn($a, $b) => match ($dim) {
                'month' => strtotime("1 $b") <=> strtotime("1 $a"),
                'release', 'php' => version_compare(preg_replace('/[^0-9.]/', '', (string) $b), preg_replace('/[^0-9.]/', '', (string) $a)),
                default => count($groups[$b]) <=> count($groups[$a]),
            });
            $rows = [];
            foreach ($groups as $value => $g) {
                $gn = count($g);
                $gh = count(array_filter($g));
                $row = ['label' => (string) $value, 'n' => self::round($gn), 'rate' => null, 'flag' => null];
                if ($gn >= self::MIN_RATE_GROUP) {
                    $row['rate'] = self::interval($gh, $gn);
                    $rest = $n - $gn;
                    if ($rest >= self::MIN_RATE_GROUP) {
                        $tests[] = ['dim' => $dim, 'value' => (string) $value, 'p' => self::pValue($gh, $gn, $hits - $gh, $rest), 'higher' => $gh / $gn > ($hits - $gh) / $rest];
                    }
                }
                $rows[] = $row;
            }
            $out[$dim] = ['dim' => $dim, 'label' => $label, 'rows' => $rows];
        }
        // Benjamini-Hochberg across every comparison on the page.
        usort($tests, fn($a, $b) => $a['p'] <=> $b['p']);
        $m = count($tests);
        $pass = 0;
        foreach ($tests as $k => $t) {
            if ($t['p'] <= ($k + 1) / max(1, $m) * self::FDR) {
                $pass = $k + 1;
            }
        }
        foreach (array_slice($tests, 0, $pass) as $t) {
            foreach ($out[$t['dim']]['rows'] as &$row) {
                if ($row['label'] === $t['value']) {
                    $row['flag'] = $t['higher'] ? 'higher' : 'lower';
                }
            }
            unset($row);
        }
        return ['overall' => ['n' => self::round($n), 'rate' => $n >= self::MIN_RATE_GROUP ? self::interval($hits, $n) : null], 'comparisons' => $m, 'dims' => array_values($out)];
    }

    // ------------------------------------------------------------------ helpers

    /** One-way table with small groups removed: under 10 folds into "Other", with the next smallest. */
    public static function breakdown(array $counts, int $total, callable $label, string $otherLabel, ?callable $sort = null): array
    {
        $cells = array_filter($counts, fn($n, $k) => $k !== '', ARRAY_FILTER_USE_BOTH);
        asort($cells);
        $small = array_keys(array_filter($cells, fn($n) => $n < self::MIN_GROUP));
        if (count($small) === 1 && count($cells) > 1) {
            foreach (array_keys($cells) as $k) {
                if (!in_array($k, $small, true)) {
                    $small[] = $k;
                    break;
                }
            }
        }
        $other = ($counts[''] ?? 0);
        foreach ($small as $k) {
            $other += $cells[$k];
            unset($cells[$k]);
        }
        $rows = [];
        foreach ($cells as $k => $n) {
            $rows[] = ['key' => (string) $k, 'label' => $label((string) $k), 'sites' => self::round($n), 'share' => self::share($n, $total)];
        }
        usort($rows, $sort ? fn($a, $b) => $sort($a['key'], $b['key']) : fn($a, $b) => $b['sites'] <=> $a['sites']);
        return [
            'rows' => $rows,
            'other' => $other > 0 ? ['label' => $otherLabel, 'sites' => self::round($other), 'share' => $other >= self::MIN_GROUP ? self::share($other, $total) : null] : null,
            'total' => self::round($total),
        ];
    }

    public static function countBy(array $rows, callable $key): array
    {
        $out = [];
        foreach ($rows as $r) {
            $k = (string) $key($r);
            $out[$k] = ($out[$k] ?? 0) + 1;
        }
        return $out;
    }

    /** Rounded to the nearest 5; null means "fewer than 10". */
    public static function round(int $n): ?int
    {
        return $n < self::MIN_GROUP ? null : (int) (round($n / self::ROUND_TO) * self::ROUND_TO);
    }

    public static function share(int $n, int $total): ?int
    {
        return $total > 0 ? (int) round(100 * $n / $total) : null;
    }

    /** Rate with a 95% Wilson interval, in whole percent. */
    public static function interval(int $hits, int $n): array
    {
        $z = 1.96;
        $p = $hits / $n;
        $den = 1 + $z * $z / $n;
        $mid = ($p + $z * $z / (2 * $n)) / $den;
        $half = $z * sqrt($p * (1 - $p) / $n + $z * $z / (4 * $n * $n)) / $den;
        return ['value' => (int) round(100 * $p), 'low' => (int) round(100 * max(0, $mid - $half)), 'high' => (int) round(100 * min(1, $mid + $half))];
    }

    /** Two-sided two-proportion z-test. */
    private static function pValue(int $h1, int $n1, int $h2, int $n2): float
    {
        $p = ($h1 + $h2) / ($n1 + $n2);
        $se = sqrt($p * (1 - $p) * (1 / $n1 + 1 / $n2));
        if ($se == 0) {
            return 1.0;
        }
        $z = abs($h1 / $n1 - $h2 / $n2) / $se;
        // Normal tail via the complementary error function approximation.
        $t = 1 / (1 + 0.5 * $z / M_SQRT2);
        $erfc = $t * exp(-($z / M_SQRT2) ** 2 - 1.26551223 + $t * (1.00002368 + $t * (0.37409196 + $t * (0.09678418 + $t * (-0.18628806 + $t * (0.27886807 + $t * (-1.13520398 + $t * (1.48851587 + $t * (-0.82215223 + $t * 0.17087277)))))))));
        return min(1.0, $erfc);
    }

    /** Releases customers can install, grouped to two numbers, oldest first: release => first shipped. */
    public static function releaseList(string $product): array
    {
        $out = [];
        foreach (Db::all('SELECT version, released_at FROM releases WHERE product = ?', [$product]) as $r) {
            $rel = self::release($r['version']);
            $at = Time::ts($r['released_at']);
            $out[$rel] = isset($out[$rel]) ? min($out[$rel], $at) : $at;
        }
        uksort($out, 'version_compare');
        return $out;
    }

    public static function release(string $version): string
    {
        return $version === '' ? '' : implode('.', array_slice(explode('.', $version), 0, 2));
    }

    public static function language(string $locale): string
    {
        return strtolower(substr($locale, 0, 2));
    }

    private static function daysAgo(int $ts): string
    {
        $d = (int) floor(Time::days($ts));
        return $d === 0 ? 'today' : ($d === 1 ? 'yesterday' : "$d days ago");
    }
}
