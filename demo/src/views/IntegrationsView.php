<?php

/**
 * Integrations: every service in the product's catalog by name, how many sites connect it
 * and use it on a live form, use in the last 12 months, how many rely on it alone, its share
 * of volume (everything the product sends to services), the sites where it's failing, and
 * the retirement check.
 *
 * Volume is never shown as a count. A share needs 10 sending sites and no one site sending
 * more than half, and the hidden shares together must pass the same tests, so none can be
 * worked out by subtraction. Failures are counted in sites, not in what was sent.
 *
 * The period sets "used on a live form in the period" and the share of volume (with its
 * concentration line). Connected, used by a live form and relied on alone are now; failing
 * sites are last week; the retirement check is always 12 months. A share hidden in any period
 * is hidden in every period, so switching periods can't show when one site dominated.
 *
 * "A candidate to retire" is a reading of usage, never advice to retire. Catalog lists are
 * never folded into "Other".
 */
final class IntegrationsView
{
    public const SEGMENT_NOTE = 'A segment narrows the table and the live-use summary. Volume, retirement checks and integration pages always cover all active sites.';
    public const CHECKLIST = [
        'Support tickets about it in the last 12 months',
        'Partner or contract terms',
        'A migration path to another service',
        'How much notice the affected accounts get',
    ];
    public const LIMITS = 'Usage data can\'t see partner contracts, support load or the agencies that would leave. Check the list below before deciding.';
    private const SITE_SHARE_LIMIT = 2;   // percent of active sites
    private const VOLUME_SHARE_LIMIT = 2; // percent of the product's volume
    private const ALONE_LIMIT = 10;       // sites
    /** Products that count volume. Apprentice's services take payments: a separate topic. */
    public const VOLUME_PRODUCTS = ['tl', 'tqb'];
    public const VOLUME_NOTE_SEGMENT = 'Volume and failing sites always cover all active sites, so they are hidden while a segment is chosen.';
    public const VOLUME_NOTE_NOT_COUNTED = "Apprentice doesn't count volume yet. Its services take payments.";
    private const MIN_CONCENTRATION_SITES = 20;
    private const MIN_VOLUME_WEEKS = 13;    // about 3 months, before criterion 2 can be judged
    private const VOLUME_WEEKS = 52;        // criterion 2 looks back 12 months
    private const STRIP_WEEKS = 12;
    public const KINDS = [
        'unreachable' => "couldn't reach the service",
        'auth' => 'the service rejected the sign-in',
        'refused' => 'the service refused it',
        'unknown' => 'an unknown error',
    ];

    private static array $volumeCache = [];

    public static function build(array $params): array
    {
        $product = $params['product'];
        $config = Products::get($product);
        $scope = Scope::of($product);
        [$segment, $rows] = $scope->segment($params['segment']);
        $names = $config['integrations']['names'];
        $weeks = (int) $params['period'];
        $live = Scope::lastUsed($product, 'service');
        $volume = self::volumeAt(self::volume($product, $scope->rows), $weeks);

        // Verdicts always use every active site, whichever segment is chosen.
        $verdicts = [];
        foreach ($names as $key => $name) {
            $verdicts[$key] = self::retirement($key, $scope->rows, $live, $volume);
        }

        $out = [];
        foreach ($names as $key => $name) {
            $out[] = self::row($key, $name, $rows, $live, $segment === null ? $volume : null, $verdicts[$key], $weeks);
        }
        usort($out, fn($a, $b) => [-($a['used'] ?? 0), -($a['connected'] ?? 0), $a['name']] <=> [-($b['used'] ?? 0), -($b['connected'] ?? 0), $b['name']]);

        $none = count(array_filter($rows, fn($r) => !$r['integrations']['connected']));
        $candidates = array_values(array_filter($names, fn($n, $k) => $verdicts[$k]['candidate'], ARRAY_FILTER_USE_BOTH));

        return [
            'scope' => $scope->info(),
            'as_of' => Scope::asOf(),
            'coverage' => $scope->coverage($segment === null ? null : $rows),
            'segment' => $segment,
            'segments' => Scope::segments($product),
            'segment_note' => self::SEGMENT_NOTE,
            'catalog_status' => $config['catalog_status'],
            'label' => $config['integrations']['label'],
            'used_label' => $config['integrations']['used_label'],
            'volume' => [
                'counted' => $volume !== null,
                'shown' => $volume !== null && $segment === null,
                'note' => $volume === null ? self::VOLUME_NOTE_NOT_COUNTED : ($segment === null ? null : self::VOLUME_NOTE_SEGMENT),
                'last_week' => $volume['last_week_label'] ?? null,
                'counted_note' => $volume['counted_note'] ?? null,
            ],
            'period' => Scope::period($weeks, Views::PERIODS),
            'none_share' => Scope::shareCell($none, count($rows)),
            'rows' => $out,
            'summary' => self::summary($out, $candidates, $segment === null ? $volume : null, $names),
            // Detail pages always cover all active sites, so details travel only without a segment.
            'details' => $segment === null ? self::details($product, $scope->rows, $names, $live, $volume, $verdicts, $weeks) : null,
        ];
    }

    /**
     * Raw counts for one service over some sites. $live holds each site's period for its last
     * use on a live form (Scope::lastUsed). used_period: used in the last $weeks weeks;
     * used12: in the last 12 months, for the retirement check.
     */
    private static function measure(string $key, array $rows, array $live, int $weeks = 52): array
    {
        $connected = $used = $used12 = $usedPeriod = $alone = 0;
        $accounts = [];
        foreach ($rows as $r) {
            $isConnected = in_array($key, $r['integrations']['connected'], true);
            $isUsed = in_array($key, $r['integrations']['used'], true);
            $connected += $isConnected ? 1 : 0;
            $used += $isUsed ? 1 : 0;
            $alone += ($isUsed && count($r['integrations']['used']) === 1) ? 1 : 0;
            // Each site reports the shortest period that holds its last use on a live form.
            $last = $isUsed ? 4 : ($live[$r['install_id']][$key] ?? 99);
            $usedPeriod += $last <= $weeks ? 1 : 0;
            if ($last <= 52) {
                $used12++;
                if ($r['contactable']) {
                    $accounts[$r['account_id']] = true;
                }
            }
        }
        return ['connected' => $connected, 'used' => $used, 'used12' => $used12, 'used_period' => $usedPeriod, 'alone' => $alone, 'accounts' => count($accounts)];
    }

    /** $volume is null when the product doesn't count volume or a segment is chosen. */
    private static function row(string $key, string $name, array $rows, array $live, ?array $volume, array $verdict, int $weeks): array
    {
        $total = count($rows);
        $m = self::measure($key, $rows, $live, $weeks);
        $connected = Scope::cell($m['connected'], $total);
        $used = Scope::cell($m['used'], $total);
        $usedPeriod = Scope::cell($m['used_period'], $total);
        $v = $volume['services'][$key] ?? null;
        $ofConnected = null;
        if ($m['connected'] >= Insights::MIN_GROUP) {
            $ofConnected = $m['used'] === 0 ? 0 : ($m['used'] >= Insights::MIN_GROUP ? Insights::share(min($m['used'], $m['connected']), $m['connected']) : null);
        }
        return [
            'key' => $key,
            'name' => $name,
            'connected' => $connected['sites'],
            'connected_share' => $connected['share'],
            'used' => $used['sites'],
            'used_share' => $used['share'],
            'used_period' => $usedPeriod['sites'],
            'used_period_share' => $usedPeriod['share'],
            // state: none (nothing sent), few (1 to 9 sending sites), hidden (protects a small group), shown
            'volume_state' => $v['state'] ?? null,
            'volume_share' => $v['share'] ?? null,
            'failing' => $v['failing'] ?? null,
            'used_of_connected' => $ofConnected,
            'relied_alone' => Scope::countWord($m['alone']),
            'relied_alone_sites' => $m['alone'] === 0 ? 0 : Insights::round($m['alone']),
            'usage' => Scope::usage($m['used']),
            'retirement' => ['candidate' => $verdict['candidate'], 'criteria' => $verdict['criteria']],
        ];
    }

    /** The three criteria and the verdict, over all active sites. */
    private static function retirement(string $key, array $all, array $live, ?array $volume): array
    {
        $total = count($all);
        $m = self::measure($key, $all, $live);
        $c1 = $total > 0 ? 100 * $m['used12'] < self::SITE_SHARE_LIMIT * $total : null;
        $label2 = 'Under ' . self::VOLUME_SHARE_LIMIT . "% of the product's volume in the last 12 months went to it";
        $state2 = null;
        if ($volume === null) {
            $c2 = null;
            $label2 .= " (Apprentice doesn't count volume yet)";
        } elseif ($volume['weeks'] < self::MIN_VOLUME_WEEKS) {
            // Too soon to know: blocks a candidate verdict until about 3 months are counted.
            $c2 = null;
            $state2 = 'too_soon';
        } else {
            // Shown even when fewer than 10 sites use the service: one yes or no, never a number.
            // It is the only way the check protects a few large customers (an accepted exception).
            $c2 = 100 * ($volume['year'][$key] ?? 0) < self::VOLUME_SHARE_LIMIT * $volume['year_total'];
        }
        $c3 = $m['alone'] < self::ALONE_LIMIT;
        return [
            'criteria' => [
                ['label' => 'Used on a live form in the last 12 months by under ' . self::SITE_SHARE_LIMIT . '% of active sites', 'met' => $c1],
                ['label' => $label2, 'met' => $c2, 'state' => $state2],
                ['label' => 'Relied on alone by fewer than ' . self::ALONE_LIMIT . ' sites', 'met' => $c3],
            ],
            'candidate' => $c1 === true && $c2 !== false && $state2 === null && $c3 === true,
            'used12' => $m['used12'],
            'accounts' => $m['accounts'],
        ];
    }

    /** How many services cover 80% of live use, and how many are candidates. */
    private static function summary(array $rows, array $candidates, ?array $volume, array $names): array
    {
        $uses = array_map(fn($r) => (int) ($r['used'] ?? 0), $rows);
        rsort($uses);
        $sum = array_sum($uses);
        $names = [];
        $covers = null;
        if ($sum > 0) {
            $byUse = $rows;
            usort($byUse, fn($a, $b) => [-($a['used'] ?? 0), $a['name']] <=> [-($b['used'] ?? 0), $b['name']]);
            $running = 0;
            foreach ($byUse as $r) {
                if (($r['used'] ?? 0) === 0) {
                    break;
                }
                $running += $r['used'];
                $names[] = $r['name'];
                if ($running * 100 >= 80 * $sum) {
                    break;
                }
            }
            $covers = count($names);
        }
        // The largest share we can show. A hidden share may be larger, so the words say "we can show".
        $leader = null;
        foreach ($volume['services'] ?? [] as $key => $v) {
            if ($v['state'] === 'shown' && ($leader === null || $v['share'] > $leader['share'])) {
                $leader = ['name' => $volume['names'][$key], 'share' => $v['share']];
            }
        }
        return [
            'covers_80' => $covers,
            'covers_80_names' => $names,
            'candidates' => count($candidates),
            'candidate_names' => array_values($candidates),
            'volume_leader' => $leader,
        ];
    }

    private static function details(string $product, array $all, array $names, array $live, ?array $volume, array $verdicts, int $weeks): array
    {
        $total = count($all);
        $sets = [];
        foreach ($names as $key => $name) {
            $sets[$key] = array_column(array_filter($all, fn($r) => in_array($key, $r['integrations']['connected'], true)), 'install_id');
        }
        $sample = Scope::optedInShare();
        $months = $volume === null ? null : (int) round($volume['weeks'] / 4.345);
        $out = [];
        foreach ($names as $key => $name) {
            $byProduct = [];
            foreach (Scope::PRODUCTS as $code) {
                $cfgNames = Products::get($code)['integrations']['names'];
                if (!isset($cfgNames[$key])) {
                    continue;
                }
                $s = Scope::of($code);
                // A context card: now, and the fixed 12 months, whatever the period.
                $m = self::measure($key, $s->rows, Scope::lastUsed($code, 'service'));
                $n = count($s->rows);
                $c = Scope::cell($m['connected'], $n);
                $u = Scope::cell($m['used'], $n);
                $u12 = Scope::cell($m['used12'], $n);
                $byProduct[] = [
                    'code' => $code, 'name' => $s->name,
                    'connected' => $c['sites'], 'connected_share' => $c['share'],
                    'used' => $u['sites'], 'used_share' => $u['share'],
                    'used_12m' => $u12['sites'], 'used_12m_share' => $u12['share'],
                ];
            }
            $v = $verdicts[$key];
            $out[$key] = [
                'key' => $key,
                'name' => $name,
                'row' => self::row($key, $name, $all, $live, $volume, $v, $weeks),
                'working' => $volume === null ? null : self::working($volume, $key),
                'concentration' => $volume['services'][$key]['concentration'] ?? null,
                'by_product' => $byProduct,
                'alongside' => Scope::alongside($key, $sets, $names),
                'newer_vs_older' => Scope::compare($all, function (array $group) use ($key, $live) {
                    $m = self::measure($key, $group, $live);
                    return ['connected_share' => $m['connected'], 'used_share' => $m['used']];
                }),
                'retirement' => [
                    'candidate' => $v['candidate'],
                    'verdict' => $v['candidate'] ? 'A candidate to retire.' : 'Not a candidate to retire.',
                    'criteria' => $v['criteria'],
                    'sample' => 'Based on opted-in sites' . ($sample === null ? '' : ", about $sample% of those asked")
                        . ($months !== null && $volume['weeks'] < self::VOLUME_WEEKS ? ". Volume counted for " . ($months === 1 ? '1 month' : "$months months") . ' so far' : '') . '.',
                    'impact' => self::impact($v),
                    'limits' => self::LIMITS,
                    'checklist' => self::CHECKLIST,
                ],
            ];
        }
        return $out;
    }

    private static function impact(array $v): array
    {
        $sites = $v['used12'] === 0 ? 0 : Insights::round($v['used12']);
        $accounts = Scope::countWord($v['accounts']);
        $first = $sites === 0 ? 'No site used it in the last 12 months.' : ($sites === null ? 'Fewer than 10 sites used it in the last 12 months.' : "About $sites sites used it in the last 12 months.");
        $second = $accounts === 'none' ? 'No Help me succeed accounts could be told in advance.'
            : ($accounts === 'fewer than 10' ? 'Fewer than 10 Help me succeed accounts could be told in advance.' : "About $accounts Help me succeed accounts could be told in advance.");
        return ['used_12m' => $sites, 'accounts' => $accounts, 'text' => "$first $second"];
    }

    // ------------------------------------------------------------------ volume

    /**
     * Everything the product sent to services, from each active site's latest counts for each
     * period and the weekly totals. Null when the product doesn't count volume.
     */
    private static function volume(string $product, array $rows): ?array
    {
        if (!in_array($product, self::VOLUME_PRODUCTS, true)) {
            return null;
        }
        if (isset(self::$volumeCache[$product])) {
            return self::$volumeCache[$product];
        }
        $names = Products::get($product)['integrations']['names'];
        $active = array_flip(array_column($rows, 'install_id'));
        $columns = [4 => 'sent_28d', 12 => 'sent_12w', 26 => 'sent_26w', 52 => 'sent_52w'];
        $perSite = [];
        foreach (Db::all('SELECT * FROM site_volume WHERE product = ?', [$product]) as $r) {
            if (!isset($active[$r['install_id']], $names[$r['service']])) {
                continue;
            }
            foreach ($columns as $weeks => $col) {
                if ((int) $r[$col] > 0) {
                    $perSite[$weeks][$r['install_id']][$r['service']] = (int) $r[$col];
                }
            }
        }
        // Each period on its own: 10 sending sites, and no one site over half.
        $byPeriod = [];
        foreach ($columns as $weeks => $col) {
            $services = [];
            foreach ($names as $key => $name) {
                $sites = [];
                foreach ($perSite[$weeks] ?? [] as $id => $byService) {
                    if (isset($byService[$key])) {
                        $sites[$id] = $byService[$key];
                    }
                }
                arsort($sites);
                $sent = array_sum($sites);
                $n = count($sites);
                $state = $n === 0 ? 'none' : ($n < Insights::MIN_GROUP ? 'few' : (2 * reset($sites) > $sent ? 'hidden' : 'shown'));
                $services[$key] = ['state' => $state, 'sent' => $sent, 'sites' => $sites];
            }
            $byPeriod[$weeks] = $services;
        }
        // A share hidden in any period is hidden in every period, so switching periods can't
        // show when one site dominated. The shares add up to 100%, so in each period the hidden
        // ones together must pass the same two tests; if they don't, the next smallest share is
        // hidden too. Repeat until nothing changes.
        do {
            $hiddenAny = [];
            foreach ($byPeriod as $services) {
                foreach ($services as $key => $v) {
                    if ($v['state'] === 'hidden') {
                        $hiddenAny[$key] = true;
                    }
                }
            }
            $changed = false;
            foreach ($byPeriod as $weeks => &$services) {
                foreach ($hiddenAny as $key => $_) {
                    if ($services[$key]['state'] === 'shown') {
                        $services[$key]['state'] = 'hidden';
                        $changed = true;
                    }
                }
                while (true) {
                    $hidden = array_filter($services, fn($v) => in_array($v['state'], ['few', 'hidden'], true));
                    if (!$hidden) {
                        break;
                    }
                    $combined = [];
                    foreach ($hidden as $v) {
                        foreach ($v['sites'] as $id => $n) {
                            $combined[$id] = ($combined[$id] ?? 0) + $n;
                        }
                    }
                    if (count($combined) >= Insights::MIN_GROUP && 2 * max($combined) <= array_sum($combined)) {
                        break;
                    }
                    $shown = array_filter($services, fn($v) => $v['state'] === 'shown');
                    if (!$shown) {
                        break;
                    }
                    uasort($shown, fn($a, $b) => $a['sent'] <=> $b['sent']);
                    $services[array_key_first($shown)]['state'] = 'hidden';
                    $changed = true;
                }
            }
            unset($services);
        } while ($changed);

        // Weekly totals: the last complete week, the 12 weeks before it, and up to 12 months.
        $lastWeek = Time::week(Time::now() - 7 * 86400);
        $weeks = [];
        for ($k = 0; $k < self::VOLUME_WEEKS; $k++) {
            $weeks[] = Time::week(Time::now() - (7 + 7 * $k) * 86400);
        }
        $byWeek = [];
        foreach (Db::all('SELECT * FROM volume_totals WHERE product = ?', [$product]) as $r) {
            if (in_array($r['week'], $weeks, true) && isset($names[$r['service']])) {
                $byWeek[$r['service']][$r['week']] = $r;
            }
        }
        $countedWeeks = [];
        foreach ($byWeek as $list) {
            $countedWeeks += array_flip(array_keys($list));
        }
        $counted = [];
        foreach ($columns as $len => $col) {
            $counted[$len] = count(array_intersect_key($countedWeeks, array_flip(array_slice($weeks, 0, $len))));
        }
        $year = [];
        foreach ($byWeek as $key => $list) {
            $year[$key] = array_sum(array_map(fn($r) => (int) $r['sent'], $list));
        }

        $failing = [];
        foreach ($names as $key => $name) {
            $last = $byWeek[$key][$lastWeek] ?? null;
            $n = $last === null ? 0 : (int) $last['failing_sites'];
            // Usual: failing sites per sending site over the 12 weeks before, times last week's senders.
            $f = $s = 0;
            foreach (array_slice($weeks, 1, 12) as $w) {
                if (isset($byWeek[$key][$w])) {
                    $f += (int) $byWeek[$key][$w]['failing_sites'];
                    $s += (int) $byWeek[$key][$w]['sending_sites'];
                }
            }
            $usual = $s > 0 && $last !== null ? $f / $s * (int) $last['sending_sites'] : 0.0;
            $strip = [];
            foreach (array_reverse(array_slice($weeks, 0, self::STRIP_WEEKS)) as $w) {
                $r = $byWeek[$key][$w] ?? null;
                $strip[] = ['week' => $w, 'label' => self::weekLabel($w), 'failing' => $r === null ? null : Scope::countWord((int) $r['failing_sites'])];
            }
            $failing[$key] = [
                'failing' => Scope::countWord($n),
                'failing_n' => $n,
                'usual' => $usual,
                'usual_word' => $usual < 0.5 ? 'none' : ($usual < Insights::MIN_GROUP ? 'fewer than 10' : Insights::round((int) round($usual))),
                'kind' => $n >= Insights::MIN_GROUP && $last['top_kind'] ? self::KINDS[$last['top_kind']] ?? self::KINDS['unknown'] : null,
                'strip' => $strip,
            ];
        }

        $periods = [];
        foreach ($byPeriod as $len => $services) {
            $total = array_sum(array_column($services, 'sent'));
            foreach ($services as $key => $v) {
                $concentration = null;
                if ($v['state'] === 'shown' && count($v['sites']) >= self::MIN_CONCENTRATION_SITES) {
                    $concentration = Insights::share(array_sum(array_slice($v['sites'], 0, 10)), $v['sent']);
                }
                $periods[$len][$key] = [
                    'state' => $v['state'],
                    'share' => $v['state'] === 'shown' ? Insights::share($v['sent'], $total) : ($v['state'] === 'none' ? 0 : null),
                    'concentration' => $concentration,
                ];
            }
        }
        return self::$volumeCache[$product] = [
            'periods' => $periods,
            'failing' => $failing,
            'names' => $names,
            'counted' => $counted,
            'weeks' => $counted[52],
            'year' => $year,
            'year_total' => array_sum($year),
            'last_week' => $lastWeek,
            'last_week_label' => self::weekLabel($lastWeek),
        ];
    }

    /** One period's view of volume: share and concentration for the period, failing for last week. */
    private static function volumeAt(?array $volume, int $weeks): ?array
    {
        if ($volume === null) {
            return null;
        }
        $services = [];
        foreach ($volume['names'] as $key => $name) {
            $services[$key] = $volume['periods'][$weeks][$key] + $volume['failing'][$key];
        }
        $counted = $volume['counted'][$weeks];
        $months = (int) round($counted / 4.345);
        return $volume + [
            'services' => $services,
            'counted_note' => $counted < $weeks
                ? 'Volume counted for ' . ($counted < 9 ? "$counted weeks" : ($months === 1 ? '1 month' : "$months months")) . ' so far.'
                : null,
        ];
    }

    /** "Is it working?" on an integration's own page. */
    private static function working(array $volume, string $key): array
    {
        $v = $volume['services'][$key];
        return [
            'failing' => $v['failing'],
            'usual' => $v['usual_word'],
            'kind' => $v['kind'],
            'strip' => $v['strip'],
            'week' => $volume['last_week_label'],
        ];
    }

    /** True when a service is failing on 10 or more sites last week, at least twice the usual. */
    public static function failingAlert(array $v): bool
    {
        return $v['failing_n'] >= Insights::MIN_GROUP && $v['failing_n'] >= 2 * $v['usual'];
    }

    /** The volume block for a product, for the Overview callout (failing sites don't depend on the period). */
    public static function volumeFor(string $product): ?array
    {
        return self::volumeAt(self::volume($product, Scope::of($product)->rows), 4);
    }

    /** "Nov 16": the Monday that starts an ISO week. */
    private static function weekLabel(string $week): string
    {
        [$y, $w] = explode('-W', $week);
        $monday = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->setISODate((int) $y, (int) $w, 1);
        return $monday->format('M j');
    }
}
