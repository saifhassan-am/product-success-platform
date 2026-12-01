<?php

/**
 * The Activations page: activations and deactivations week by week, a comparison of
 * every product, and answers to the deactivation question.
 *
 * Same rules as Insights. Counts leave this class rounded to the nearest 5, and
 * anything under 10 is hidden or folded with the next smallest. Rates are worked out
 * from rounded counts, show a decimal only for groups of 1,000 sites or more, and need
 * 100. The periods are fixed, so every table here can be published in advance.
 */
final class Activations
{
    public const PERIODS = [4, 12, 26, 52];
    private const MIN_GROUP = 10;
    private const MIN_RATE = 100;
    private const DECIMAL_FROM = 1000;
    private const COMMENTS = 8; // the page shows 5; the spare ones stand in when a reader removes one
    private const BANDS = ['any' => 'Any time', 'first_week' => 'In the first week', 'later' => 'After the first week'];
    private const ROUND_TO = 5;

    public static function bundle(string $product, int $weeks): array
    {
        if (!in_array($weeks, self::PERIODS, true)) {
            throw new InvalidArgumentException('The period is 4, 12 or 26 weeks, or 12 months.');
        }
        if ($product !== 'all' && !Products::exists($product)) {
            throw new InvalidArgumentException("Unknown product '$product'.");
        }
        $codes = array_keys(Products::all());
        $selected = $product === 'all' ? $codes : [$product];
        $weekList = self::weekList($weeks);
        $totals = self::totals($weekList);
        $answers = self::answers($weekList);
        $mine = array_values(array_filter($answers, fn($a) => in_array($a['product'], $selected, true)));

        $perProduct = [];
        foreach ($codes as $code) {
            $perProduct[$code] = self::stats([$code], $totals, $answers, $weeks);
        }
        $all = self::stats($codes, $totals, $answers, $weeks);
        $here = $product === 'all' ? $all : $perProduct[$product];

        return [
            'product' => $product === 'all' ? ['code' => 'all', 'name' => 'All products'] : ['code' => $product, 'name' => Products::get($product)['name']],
            'products' => array_map(fn($c) => ['code' => $c, 'name' => Products::get($c)['name']], $codes),
            'periods' => self::PERIODS,
            // A period longer than the weeks written so far is disabled, with the reason.
            'period_options' => Scope::period($weeks, self::PERIODS, (int) (Db::one("SELECT COUNT(DISTINCT week) AS n FROM weekly_totals WHERE metric = 'switch_off'")['n'] ?? 0))['options'],
            'weeks' => $weeks,
            'as_of' => Time::iso(),
            'period' => ['from' => self::weekStart($weekList[0]), 'to' => gmdate('Y-m-d', strtotime(self::weekStart(end($weekList)) . ' +6 days'))],
            'coverage' => [
                'active_at_start' => $here['active'],
                'answers' => Insights::round(count(array_filter($mine, fn($a) => $a['reason'] !== null))),
                'answers_opted_in_share' => self::answersOptedInShare($mine),
            ],
            'tiles' => $here,
            'series' => self::series($selected, $weekList, $totals),
            'markers' => $product === 'all' ? [] : self::markers($product, $weekList),
            'table' => [
                'rows' => array_map(fn($c) => ['code' => $c, 'name' => Products::get($c)['name']] + $perProduct[$c], $codes),
                'total' => ['code' => 'all', 'name' => 'All products'] + $all,
            ],
            'reasons' => self::reasons($product, $codes, $mine, $answers),
            'follow_ups' => self::followUps($selected, $mine),
            'comments' => self::comments($mine),
            'bands' => self::BANDS,
        ];
    }

    // ------------------------------------------------------------------ data

    /** The last N complete weeks that have been written, oldest first. */
    private static function weekList(int $weeks): array
    {
        $rows = Db::all("SELECT DISTINCT week FROM weekly_totals WHERE metric = 'switch_off' ORDER BY week DESC LIMIT " . (int) $weeks);
        return array_reverse(array_column($rows, 'week'));
    }

    /** [product][week][metric] => sites */
    private static function totals(array $weekList): array
    {
        $out = [];
        if (!$weekList) {
            return $out;
        }
        $marks = implode(',', array_fill(0, count($weekList), '?'));
        foreach (Db::all("SELECT week, product, metric, sites FROM weekly_totals WHERE metric LIKE 'switch_%' AND week IN ($marks)", $weekList) as $r) {
            $out[$r['product']][$r['week']][$r['metric']] = (int) $r['sites'];
        }
        return $out;
    }

    private static function answers(array $weekList): array
    {
        if (!$weekList) {
            return [];
        }
        $marks = implode(',', array_fill(0, count($weekList), '?'));
        return array_map(fn($r) => [
            'id' => (int) $r['id'], 'week' => $r['week'], 'product' => $r['product'], 'version' => $r['version'], 'reason' => $r['reason'],
            'follow_up' => $r['follow_up'], 'comment' => $r['comment'], 'first_week' => (bool) $r['first_week'], 'opted_in' => (bool) $r['opted_in'],
        ], Db::all("SELECT * FROM deactivation_answers WHERE week IN ($marks) ORDER BY week DESC, id DESC", $weekList));
    }

    // ------------------------------------------------------------------ numbers

    /** Headline numbers for one product or several added together. */
    private static function stats(array $codes, array $totals, array $answers, int $weeks): array
    {
        $sum = fn(string $metric) => array_sum(array_map(
            fn($c) => array_sum(array_map(fn($w) => $w[$metric] ?? 0, $totals[$c] ?? [])),
            $codes
        ));
        // Cohort outcomes only count the weeks where they're known yet.
        $cohort = function (string $metric) use ($codes, $totals) {
            $hits = 0;
            $n = 0;
            foreach ($codes as $c) {
                foreach ($totals[$c] ?? [] as $w) {
                    if (array_key_exists($metric, $w)) {
                        $hits += $w[$metric];
                        $n += $w['switch_new'] ?? 0;
                    }
                }
            }
            return [$hits, $n];
        };
        $activeStart = 0;
        foreach ($codes as $c) {
            $first = reset($totals[$c]);
            $activeStart += $first ? ($first['switch_active'] ?? 0) : 0;
        }
        $on = $sum('switch_new') + $sum('switch_back');
        $off = $sum('switch_off');
        $mine = array_filter($answers, fn($a) => in_array($a['product'], $codes, true));
        $real = array_filter($mine, fn($a) => $a['reason'] !== null && $a['reason'] !== 'temporary');
        $topReason = null;
        if (count($real) >= self::MIN_GROUP) {
            $b = Insights::breakdown(self::countBy($real, 'reason'), count($real), fn($k) => Products::DEACTIVATION_REASONS[$k][1], 'Other reasons');
            if ($b['rows']) {
                $topReason = ['key' => $b['rows'][0]['key'], 'label' => $b['rows'][0]['label'], 'share' => $b['rows'][0]['share']];
            }
        }
        $shown = array_filter($mine, fn($a) => $a['opted_in']);
        $answered = array_filter($shown, fn($a) => $a['reason'] !== null);

        return [
            'active' => Insights::round($activeStart),
            'activated' => Insights::round($on),
            'first_seen' => Insights::round($sum('switch_new')),
            'came_back' => Insights::round($sum('switch_back')),
            'deactivated' => Insights::round($off),
            'net' => self::roundSigned($on - $off),
            'rate_4w' => self::rate4w($sum('switch_off_existing'), $sum('switch_active'), $activeStart),
            'off_7d' => self::cohortRate(...$cohort('switch_new_off7')),
            'off_30d' => self::cohortRate(...$cohort('switch_new_off30')),
            'top_reason' => $topReason,
            'answered' => count($shown) >= self::MIN_RATE ? Insights::share(count($answered), count($shown)) : null,
            'shown' => Insights::round(count($shown)),
        ];
    }

    /**
     * Switch-offs by sites active at the start of each week, as a share of those sites,
     * averaged over the weeks and multiplied by 4. Worked out from rounded counts.
     */
    private static function rate4w(int $offExisting, int $siteWeeks, int $activeStart): ?array
    {
        if ($activeStart < self::MIN_RATE || $siteWeeks <= 0) {
            return null;
        }
        $hits = self::roundPlain($offExisting);
        $n = self::roundPlain($siteWeeks);
        $decimals = $activeStart >= self::DECIMAL_FROM ? 1 : 0;
        [$mid, $low, $high] = self::wilson($hits, $n);
        $f = fn($x) => round(400 * $x, $decimals);
        return ['value' => $f($hits / $n), 'low' => $f($low), 'high' => $f($high), 'decimals' => $decimals];
    }

    /** Of first-seen activations whose outcome is known, the share switched off within the window. */
    private static function cohortRate(int $hits, int $n): array
    {
        if ($n === 0) {
            return ['value' => null, 'why' => 'too_recent'];
        }
        if ($n < self::MIN_RATE) {
            return ['value' => null, 'why' => 'too_few'];
        }
        $h = self::roundPlain($hits);
        $m = self::roundPlain($n);
        $decimals = $n >= self::DECIMAL_FROM ? 1 : 0;
        [, $low, $high] = self::wilson($h, $m);
        $f = fn($x) => round(100 * $x, $decimals);
        return ['value' => $f($h / $m), 'low' => $f($low), 'high' => $f($high), 'decimals' => $decimals, 'n' => Insights::round($n)];
    }

    private static function series(array $codes, array $weekList, array $totals): array
    {
        $out = [];
        foreach ($weekList as $week) {
            $new = $back = $off = 0;
            foreach ($codes as $c) {
                $w = $totals[$c][$week] ?? [];
                $new += $w['switch_new'] ?? 0;
                $back += $w['switch_back'] ?? 0;
                $off += $w['switch_off'] ?? 0;
            }
            $out[] = [
                'week' => $week, 'start' => self::weekStart($week),
                'activated' => Insights::round($new + $back), 'first_seen' => Insights::round($new), 'came_back' => Insights::round($back),
                'deactivated' => Insights::round($off), 'net' => self::roundSigned($new + $back - $off),
            ];
        }
        return $out;
    }

    /** Releases of the product inside the period, two-number releases only (11.4, not 11.4.1). */
    private static function markers(string $product, array $weekList): array
    {
        $from = self::weekStart($weekList[0]);
        $to = gmdate('Y-m-d', strtotime(self::weekStart(end($weekList)) . ' +7 days'));
        $out = [];
        foreach (Db::all('SELECT version, released_at FROM releases WHERE product = ? ORDER BY released_at', [$product]) as $r) {
            $day = substr($r['released_at'], 0, 10);
            if (substr_count($r['version'], '.') === 1 && $day >= $from && $day < $to) {
                $out[] = ['version' => $r['version'], 'released_at' => $r['released_at'], 'week' => Time::week(strtotime($day))];
            }
        }
        return $out;
    }

    // ------------------------------------------------------------------ reasons

    private static function reasons(string $product, array $codes, array $mine, array $answers): array
    {
        $byBand = [];
        foreach (array_keys(self::BANDS) as $band) {
            $byBand[$band] = self::reasonBreakdown(self::inBand($mine, $band));
        }
        // The table view: products side by side for "All products", or the time bands for one product.
        $columns = [];
        if ($product === 'all') {
            $columns[] = ['label' => 'All products', 'breakdown' => $byBand['any']];
            foreach ($codes as $c) {
                $columns[] = ['label' => Products::get($c)['name'], 'breakdown' => self::reasonBreakdown(array_filter($answers, fn($a) => $a['product'] === $c))];
            }
        } else {
            foreach (self::BANDS as $band => $label) {
                $columns[] = ['label' => $label, 'breakdown' => $byBand[$band]];
            }
        }
        $keys = array_values(array_diff(array_keys(Products::DEACTIVATION_REASONS), ['temporary']));
        $rows = [];
        foreach ($keys as $key) {
            $rows[] = ['key' => $key, 'label' => Products::DEACTIVATION_REASONS[$key][1], 'cells' => array_map(function ($col) use ($key) {
                foreach ($col['breakdown']['rows'] as $r) {
                    if ($r['key'] === $key) {
                        return $r['share'];
                    }
                }
                return null;
            }, $columns)];
        }
        $rows[] = ['key' => '_other', 'label' => 'Other reasons', 'cells' => array_map(fn($col) => $col['breakdown']['other']['share'] ?? null, $columns)];

        return [
            'bands' => $byBand,
            'table' => [
                'columns' => array_map(fn($col) => ['label' => $col['label'], 'answers' => $col['breakdown']['answers'], 'temporary_share' => $col['breakdown']['temporary_share']], $columns),
                'rows' => $rows,
            ],
        ];
    }

    /** Shares of the answers that weren't "temporary"; temporary is reported on its own. */
    private static function reasonBreakdown(array $answers): array
    {
        $given = array_filter($answers, fn($a) => $a['reason'] !== null);
        $real = array_filter($given, fn($a) => $a['reason'] !== 'temporary');
        $temporary = count($given) - count($real);
        $b = count($real) >= self::MIN_GROUP
            ? Insights::breakdown(self::countBy($real, 'reason'), count($real), fn($k) => Products::DEACTIVATION_REASONS[$k][1], 'Other reasons')
            : ['rows' => []];
        $b['rows'] = self::byShare($b['rows']);
        // When every reason is under 10, "Other reasons 100%" says nothing. Say there aren't enough answers instead.
        if (!$b['rows']) {
            $b = ['rows' => [], 'other' => null, 'total' => Insights::round(count($real))];
        }
        return $b + [
            'answers' => Insights::round(count($given)),
            'counted' => Insights::round(count($real)),
            'temporary_share' => count($given) >= self::MIN_GROUP && $temporary >= self::MIN_GROUP ? Insights::share($temporary, count($given)) : null,
            'enough' => (bool) $b['rows'],
        ];
    }

    private static function followUps(array $selected, array $mine): array
    {
        $out = [];
        $lists = [
            'conflict' => ['title' => 'Clashes named', 'names' => Products::CONFLICT_NAMES],
            'switching' => ['title' => 'Switching to', 'names' => array_merge(...array_map(fn($c) => Products::get($c)['switching_to'], $selected))],
        ];
        foreach ($lists as $reason => $cfg) {
            $named = array_values(array_filter($mine, fn($a) => $a['reason'] === $reason && $a['follow_up'] !== null));
            $counts = [];
            foreach ($named as $a) {
                $k = $a['follow_up'] === 'else' ? '' : $a['follow_up'];
                $counts[$k] = ($counts[$k] ?? 0) + 1;
            }
            $all = count(array_filter($mine, fn($a) => $a['reason'] === $reason));
            $out[$reason] = [
                'title' => $cfg['title'],
                'answers' => Insights::round($all),
                'named_share' => $all >= self::MIN_GROUP ? Insights::share(count($named), $all) : null,
            ];
            $b = count($named) >= self::MIN_GROUP ? Insights::breakdown($counts, count($named), fn($k) => $cfg['names'][$k] ?? $k, 'Something else') : ['rows' => []];
            $b['rows'] = self::byShare($b['rows']);
            $out[$reason] += $b['rows'] ? $b : ['rows' => [], 'other' => null, 'total' => Insights::round(count($named))];
        }
        return $out;
    }

    /**
     * The newest comments for each reason and time band. A list only exists when its
     * filter has at least 10 answers, and shows the product, release, reason and week only.
     */
    private static function comments(array $mine): array
    {
        $out = [];
        foreach (array_merge([''], array_keys(Products::DEACTIVATION_REASONS)) as $reason) {
            foreach (array_keys(self::BANDS) as $band) {
                $pool = array_filter(self::inBand($mine, $band), fn($a) => $a['reason'] !== null && ($reason === '' || $a['reason'] === $reason));
                if (count($pool) < self::MIN_GROUP) {
                    $out["$reason|$band"] = ['enough' => false, 'items' => []];
                    continue;
                }
                $items = [];
                $seen = [];
                foreach ($pool as $a) {
                    // Identical comments for the same product show once.
                    $key = $a['product'] . '|' . $a['comment'];
                    if ($a['comment'] === null || isset($seen[$key])) {
                        continue;
                    }
                    $seen[$key] = true;
                    $items[] = [
                        'id' => $a['id'], 'text' => $a['comment'], 'product' => Products::get($a['product'])['name'], 'version' => $a['version'],
                        'reason' => Products::DEACTIVATION_REASONS[$a['reason']][1], 'first_week' => $a['first_week'], 'week_start' => self::weekStart($a['week']),
                    ];
                    if (count($items) >= self::COMMENTS) {
                        break;
                    }
                }
                $out["$reason|$band"] = ['enough' => true, 'items' => $items];
            }
        }
        return $out;
    }

    /**
     * A reader removes a comment that still has personal details. It's deleted for
     * everyone, along with any identical copy for the same product, since those show once.
     */
    public static function removeComment(int $id, string $role): array
    {
        $row = Db::one('SELECT id, product, comment FROM deactivation_answers WHERE id = ? AND comment IS NOT NULL', [$id]);
        if (!$row) {
            throw new InvalidArgumentException('That comment has already been removed.');
        }
        Db::run('UPDATE deactivation_answers SET comment = NULL WHERE product = ? AND comment = ?', [$row['product'], $row['comment']]);
        Console::audit(Console::actor($role), 'removed_comment', "comment $id ({$row['product']})");
        return ['removed' => $id];
    }

    // ------------------------------------------------------------------ helpers

    /** Largest share first; the rounded count breaks ties, then the label. */
    private static function byShare(array $rows): array
    {
        usort($rows, fn($a, $b) => [$b['share'], $b['sites'], $a['label']] <=> [$a['share'], $a['sites'], $b['label']]);
        return $rows;
    }

    private static function inBand(array $answers, string $band): array
    {
        return match ($band) {
            'first_week' => array_filter($answers, fn($a) => $a['first_week']),
            'later' => array_filter($answers, fn($a) => !$a['first_week']),
            default => $answers,
        };
    }

    private static function answersOptedInShare(array $answers): ?int
    {
        $given = array_filter($answers, fn($a) => $a['reason'] !== null);
        return count($given) >= self::MIN_RATE ? Insights::share(count(array_filter($given, fn($a) => $a['opted_in'])), count($given)) : null;
    }

    private static function countBy(array $rows, string $field): array
    {
        $out = [];
        foreach ($rows as $r) {
            $out[$r[$field]] = ($out[$r[$field]] ?? 0) + 1;
        }
        return $out;
    }

    /** Nearest 5, for differences of two large totals: no group behind it to hide. */
    private static function roundSigned(int $n): int
    {
        return (int) (round($n / self::ROUND_TO) * self::ROUND_TO);
    }

    private static function roundPlain(int $n): int
    {
        return max(self::ROUND_TO, (int) (round($n / self::ROUND_TO) * self::ROUND_TO));
    }

    /** Wilson 95% interval: [p, low, high] as fractions. */
    private static function wilson(int $hits, int $n): array
    {
        $z = 1.96;
        $p = min(1, $hits / $n);
        $den = 1 + $z * $z / $n;
        $mid = ($p + $z * $z / (2 * $n)) / $den;
        $half = $z * sqrt($p * (1 - $p) / $n + $z * $z / (4 * $n * $n)) / $den;
        return [$p, max(0, $mid - $half), min(1, $mid + $half)];
    }

    private static function weekStart(string $week): string
    {
        [$y, $w] = explode('-W', $week);
        return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->setISODate((int) $y, (int) $w, 1)->format('Y-m-d');
    }
}
