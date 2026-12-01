<?php

/**
 * Shared helpers for the published views: the sites in scope (one product, or every
 * product with each site counted once), counts that follow the privacy rules, segment
 * handling, newer vs older sites, used-alongside pairs and the standard bundle parts.
 *
 * Nothing here computes its own rounding or folding. It calls Insights::round(),
 * Insights::share(), Insights::breakdown() and Insights::interval(), so every view
 * follows the same rules as the Insights and Activations pages.
 */
final class Scope
{
    public const SKEW = 'Opted-in sites run newer PHP and update faster than the rest, so read these as a best case.';
    public const CAVEAT = 'Older sites have had longer to set things up.';
    public const MIN_COMPARE_GROUP = 100;
    public const NEWER_DAYS = 90;
    public const OLDER_DAYS = 365;
    public const PRODUCTS = ['tl', 'ta', 'tqb'];

    /** @var array<string, self> */
    private static array $cache = [];
    private static array $liveCache = [];

    public bool $all;
    public string $product;
    public string $name;
    /** Every active production site in scope. For "all", each site once, with `multi` and `products`. */
    public array $rows;

    private function __construct(string $product)
    {
        $this->product = $product;
        $this->all = $product === 'all';
        $this->name = $this->all ? 'All products' : Products::get($product)['name'];
        $this->rows = $this->all ? self::deduplicated() : array_map(fn($r) => $r + ['multi' => false, 'products' => [$product]], Insights::rows($product));
    }

    public static function of(string $product): self
    {
        return self::$cache[$product] ??= new self($product);
    }

    public function info(): array
    {
        return ['product' => $this->product, 'name' => $this->name];
    }

    /** Opted-in sites, each once, whichever products they run. */
    private static function deduplicated(): array
    {
        $seen = [];
        foreach (self::PRODUCTS as $code) {
            foreach (Insights::rows($code) as $r) {
                $id = $r['install_id'];
                if (!isset($seen[$id])) {
                    $seen[$id] = $r + ['products' => []];
                }
                $seen[$id]['products'][] = $code;
            }
        }
        $out = [];
        foreach ($seen as $r) {
            $r['multi'] = count($r['products']) > 1;
            $out[] = $r;
        }
        return $out;
    }

    // ------------------------------------------------------------------ privacy rules

    /** The all-products value is hidden when 1 to 9 sites that run more than one product sit behind it. */
    public static function hidden(int $multi): bool
    {
        return $multi >= 1 && $multi < Insights::MIN_GROUP;
    }

    /** [sites, multi-product sites] among the rows that match. */
    public function tally(callable $match, ?array $rows = null): array
    {
        $n = 0;
        $multi = 0;
        foreach ($rows ?? $this->rows as $r) {
            if ($match($r)) {
                $n++;
                $multi += $r['multi'] ? 1 : 0;
            }
        }
        return [$n, $multi];
    }

    /** A whole-percent share, or null when it can't be shown. */
    public function share(callable $match, ?array $rows = null): ?int
    {
        $rows ??= $this->rows;
        [$n, $multi] = $this->tally($match, $rows);
        return self::hidden($multi) ? null : Insights::share($n, count($rows));
    }

    /** A catalog count: rounded, null for 1 to 9, an explicit zero for none. */
    public static function cell(int $n, int $total, int $multi = 0): array
    {
        if (self::hidden($multi)) {
            return ['sites' => null, 'share' => null];
        }
        if ($n === 0) {
            return ['sites' => 0, 'share' => $total > 0 ? 0 : null];
        }
        if ($n < Insights::MIN_GROUP) {
            return ['sites' => null, 'share' => null];
        }
        return ['sites' => Insights::round($n), 'share' => Insights::share($n, $total)];
    }

    /** A share of a catalog count: 0 for none, null for 1 to 9. */
    public static function shareCell(int $n, int $total): ?int
    {
        return self::cell($n, $total)['share'];
    }

    /** "none", "few" (1 to 9) or "some" (10 or more). */
    public static function usage(int $n): string
    {
        return $n === 0 ? 'none' : ($n < Insights::MIN_GROUP ? 'few' : 'some');
    }

    /** The display word for a count that may be none, small or rounded. */
    public static function countWord(int $n): string|int
    {
        return $n === 0 ? 'none' : ($n < Insights::MIN_GROUP ? 'fewer than 10' : (int) Insights::round($n));
    }

    /** A one-way table with the Insights folding rules and, for "all", the overlap rule. */
    public function breakdown(callable $key, callable $label, string $otherLabel, ?callable $sort = null, ?array $rows = null): array
    {
        $rows ??= $this->rows;
        $counts = [];
        $multi = [];
        foreach ($rows as $r) {
            $k = (string) $key($r);
            $counts[$k] = ($counts[$k] ?? 0) + 1;
            if ($r['multi']) {
                $multi[$k] = ($multi[$k] ?? 0) + 1;
            }
        }
        $table = Insights::breakdown($counts, count($rows), $label, $otherLabel, $sort);
        if (!$this->all) {
            return $table;
        }
        $shown = [];
        foreach ($table['rows'] as &$row) {
            $shown[$row['key']] = true;
            if (self::hidden($multi[$row['key']] ?? 0)) {
                $row['sites'] = null;
                $row['share'] = null;
            }
        }
        unset($row);
        if ($table['other'] !== null) {
            $folded = 0;
            foreach ($multi as $k => $m) {
                if (!isset($shown[(string) $k])) {
                    $folded += $m;
                }
            }
            if (self::hidden($folded)) {
                $table['other']['sites'] = null;
                $table['other']['share'] = null;
            }
        }
        if (self::hidden(array_sum($multi))) {
            $table['total'] = null;
        }
        return $table;
    }

    // ------------------------------------------------------------------ segments

    /** The segment picker for one product, as Insights publishes it. */
    public static function segments(string $product): array
    {
        if ($product === 'all') {
            return []; // segments exist only for a single product
        }
        return array_map(
            fn($g) => ['group' => $g['group'], 'options' => array_map(fn($o) => ['key' => $o['key'], 'label' => $o['label'], 'sites' => Insights::round($o['sites'])], $g['options'])],
            Insights::segmentOptions(Insights::rows($product))
        );
    }

    /** [segment|null, rows in the segment]. Throws the same message as the Insights page. */
    public function segment(string $key): array
    {
        if ($key === '') {
            return [null, $this->rows];
        }
        $found = $this->all ? null : Insights::findSegment(Insights::segmentOptions($this->rows), $key);
        if ($found === null) {
            throw new InvalidArgumentException('That segment isn\'t available. Segments need at least ' . Insights::MIN_SEGMENT . ' active sites.');
        }
        $rows = array_values(array_filter($this->rows, fn($r) => Insights::segmentValue($r, $found['dim']) === $found['value']));
        return [['key' => $key, 'label' => $found['label']], $rows];
    }

    /** Segment keys the picker offers, for the export. */
    public static function segmentKeys(string $product): array
    {
        return $product === 'all' ? [] : Insights::segmentKeys($product);
    }

    // ------------------------------------------------------------------ standard bundle parts

    public static function asOf(): string
    {
        return Time::iso();
    }

    /**
     * Who is in the data. `sites` and `help_me_succeed_share` describe every active site in
     * scope; `segment_sites` is the size of the segment when one is chosen.
     */
    public function coverage(?array $segmentRows = null): array
    {
        $total = count($this->rows);
        [$hms, $hmsMulti] = $this->tally(fn($r) => $r['tier'] === 'identified');
        [, $allMulti] = $this->tally(fn($r) => true);
        $c = Insights::coverage($this->rows, $this->rows);
        if (self::hidden($allMulti)) {
            $c['sites'] = null;
        }
        if (self::hidden($allMulti) || self::hidden($hmsMulti)) {
            $c['help_me_succeed_share'] = null;
        }
        return [
            'sites' => $c['sites'],
            'segment_sites' => $segmentRows === null ? null : Insights::round(count($segmentRows)),
            'help_me_succeed_share' => $c['help_me_succeed_share'],
            'census' => $c['census'],
            'consent' => $c['consent'],
            'skew' => self::SKEW,
        ];
    }

    /** Of everyone asked, the share who said yes to anonymous or identified sharing, to the nearest 5. */
    public static function optedInShare(): ?int
    {
        $answers = ['anonymous' => 0, 'identified' => 0, 'declined' => 0];
        foreach (Db::all("SELECT value, SUM(sites) AS n FROM weekly_totals WHERE metric = 'consent' GROUP BY value") as $a) {
            $answers[$a['value']] = (int) $a['n'];
        }
        $asked = array_sum($answers);
        if ($asked < Insights::MIN_RATE_GROUP) {
            return null;
        }
        $yes = 100 * ($answers['anonymous'] + $answers['identified']) / $asked;
        return (int) (round($yes / Insights::ROUND_TO) * Insights::ROUND_TO);
    }

    // ------------------------------------------------------------------ newer vs older

    /** Sites activated in the last 90 days, and sites activated 91 to 365 days ago. */
    public static function newerOlder(array $rows): array
    {
        $now = Time::now();
        $newer = [];
        $older = [];
        foreach ($rows as $r) {
            if ($r['activated'] === null) {
                continue;
            }
            $days = Time::days($r['activated'], $now);
            if ($days <= self::NEWER_DAYS) {
                $newer[] = $r;
            } elseif ($days <= self::OLDER_DAYS) {
                $older[] = $r;
            }
        }
        return [$newer, $older];
    }

    /**
     * Both sides or neither: each group needs 100 sites. $measure(group rows) returns
     * field => number of sites in the group. Each field becomes a share of the group. When the
     * two groups together have 1 to 9 sites for a field, both shares are hidden, so a zero on
     * one side can't show which side the few sites are on.
     */
    public static function compare(array $rows, callable $measure): ?array
    {
        [$newer, $older] = self::newerOlder($rows);
        if (count($newer) < self::MIN_COMPARE_GROUP || count($older) < self::MIN_COMPARE_GROUP) {
            return null;
        }
        $a = $measure($newer);
        $b = $measure($older);
        $shares = function (array $own, array $other, int $size) {
            $out = [];
            foreach ($own as $field => $n) {
                $both = $n + ($other[$field] ?? 0);
                $out[$field] = $n === null ? null : ($both > 0 && $both < Insights::MIN_GROUP ? null : self::shareCell($n, $size));
            }
            return $out;
        };
        return [
            'newer' => ['label' => 'Activated in the last ' . self::NEWER_DAYS . ' days', 'sites' => Insights::round(count($newer))] + $shares($a, $b, count($newer)),
            'older' => ['label' => 'Activated 91 to ' . self::OLDER_DAYS . ' days ago', 'sites' => Insights::round(count($older))] + $shares($b, $a, count($older)),
            'caveat' => self::CAVEAT,
        ];
    }

    // ------------------------------------------------------------------ used alongside

    /**
     * For one entry, the other entries most often found on the same sites. A pair shows only
     * when at least 10 sites have both and at least 10 have this one without the other.
     * $sets maps entry key => list of install ids. Top 3 by the share of this entry's sites.
     */
    public static function alongside(string $key, array $sets, array $names): array
    {
        $mine = array_flip($sets[$key] ?? []);
        $n = count($mine);
        $out = [];
        foreach ($sets as $other => $ids) {
            if ($other === $key) {
                continue;
            }
            $both = 0;
            foreach ($ids as $id) {
                if (isset($mine[$id])) {
                    $both++;
                }
            }
            if ($both >= Insights::MIN_GROUP && $n - $both >= Insights::MIN_GROUP) {
                $out[] = ['key' => (string) $other, 'name' => $names[$other] ?? (string) $other, 'sites' => Insights::round($both), 'share' => Insights::share($both, $n), 'exact' => $both / $n, 'both' => $both];
            }
        }
        usort($out, fn($a, $b) => [$b['exact'], $b['both'], $a['key']] <=> [$a['exact'], $a['both'], $b['key']]);
        return array_map(function ($r) {
            unset($r['exact'], $r['both']);
            return $r;
        }, array_slice($out, 0, 3));
    }

    // ------------------------------------------------------------------ live stage

    /** Install ids of sites that have reached the Live stage (or later) at some point, for a product. */
    public static function reachedLive(string $product): array
    {
        if (!isset(self::$liveCache[$product])) {
            $ids = [];
            foreach (Db::all('SELECT DISTINCT install_id FROM milestones WHERE product = ? AND stage >= 3', [$product]) as $r) {
                $ids[$r['install_id']] = true;
            }
            self::$liveCache[$product] = $ids;
        }
        return self::$liveCache[$product];
    }

    // ------------------------------------------------------------------ what if

    /**
     * "What if we raise the minimum?" for one product (exactly as Insights computes it),
     * or for every product with each site once. For "all" there is no single visitor-view
     * count, so views_share is null.
     */
    public function whatif(): array
    {
        if (!$this->all) {
            return Insights::whatif($this->product, Insights::rows($this->product));
        }
        $phpOptions = ['8.1', '8.2', '8.3', '8.4'];
        $wpOptions = ['6.5', '6.8', '6.9', '7.0'];
        $php = '0';
        $wp = '0';
        foreach (Products::all() as $cfg) {
            $php = version_compare((string) ($cfg['requires']['php'] ?? '0'), $php, '>') ? $cfg['requires']['php'] : $php;
            $wp = version_compare((string) ($cfg['requires']['wp'] ?? '0'), $wp, '>') ? $cfg['requires']['wp'] : $wp;
        }
        $total = count($this->rows);
        $results = [];
        foreach ($phpOptions as $p) {
            foreach ($wpOptions as $w) {
                $hit = fn($r) => version_compare($r['php'], $p, '<') || version_compare($r['wp'], $w, '<');
                $affected = array_values(array_filter($this->rows, $hit));
                [$n, $multi] = $this->tally($hit);
                $contactable = array_filter($affected, fn($r) => $r['contactable']);
                $accounts = count(array_unique(array_column($contactable, 'account_id')));
                $hide = self::hidden($multi);
                $sites = $hide ? null : Insights::round($n);
                $results["$p|$w"] = [
                    'sites' => $sites,
                    'share' => $hide || $n < Insights::MIN_GROUP ? null : Insights::share($n, $total),
                    'views_share' => null,
                    'any_product_sites' => $sites,
                    'accounts' => $hide ? null : Insights::round($accounts),
                ];
            }
        }
        return [
            'php_options' => $phpOptions, 'wp_options' => $wpOptions,
            'php_minimum_today' => $php, 'wp_minimum_today' => $wp,
            'default' => ['php' => '8.2', 'wp' => '6.8'],
            'results' => $results,
        ];
    }

    // ------------------------------------------------------------------ small formatting helpers

    /** "59%", or "fewer than 10" when the value is hidden. */
    // ------------------------------------------------------------------ periods

    /** "Last 4 weeks" ... "Last 12 months". */
    public static function periodLabel(int $weeks): string
    {
        return $weeks === 52 ? 'Last 12 months' : "Last $weeks weeks";
    }

    /**
     * The period block every dated view carries: its weeks, label and the complete weeks it
     * covers (Monday to Sunday, ending last week), plus the options for the Period control.
     * $counted: weeks of data the page has; a period longer than that is disabled.
     */
    public static function period(int $weeks, array $allowed, ?int $counted = null): array
    {
        $monday = strtotime('monday this week', Time::now());
        $options = [];
        foreach ($allowed as $w) {
            $short = $counted !== null && $counted < $w;
            $options[] = ['weeks' => $w, 'label' => self::periodLabel($w), 'disabled' => $short, 'reason' => $short ? "Counted for $counted weeks so far" : null];
        }
        return [
            'weeks' => $weeks,
            'label' => self::periodLabel($weeks),
            'from' => gmdate('Y-m-d', $monday - $weeks * 7 * 86400),
            'to' => gmdate('Y-m-d', $monday - 86400),
            'options' => $options,
        ];
    }

    /** Each site's period for its last use of each feature or service: [install_id][item] => 4|12|26|52. */
    public static function lastUsed(string $product, string $kind): array
    {
        static $cache = [];
        if (!isset($cache["$product|$kind"])) {
            $out = [];
            foreach (Db::all('SELECT install_id, item, period FROM site_last_used WHERE product = ? AND kind = ?', [$product, $kind]) as $r) {
                $out[$r['install_id']][$r['item']] = (int) $r['period'];
            }
            $cache["$product|$kind"] = $out;
        }
        return $cache["$product|$kind"];
    }

    public static function pct($value, int $decimals = 0): string
    {
        return $value === null ? 'fewer than 10' : (round((float) $value, $decimals) . '%');
    }

    /** "about 410 sites", "fewer than 10 sites". */
    public static function aboutSites(?int $n): string
    {
        return $n === null ? 'fewer than 10 sites' : "about $n sites";
    }
}
