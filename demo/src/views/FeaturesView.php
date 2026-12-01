<?php

/**
 * Features: every catalog entry by name, how many sites set it up and use it, and a detail
 * for each (items per site, newer vs older sites as context, and used alongside).
 * Catalog lists are never folded into "Other".
 *
 * The period sets "in use": set up now, with real visitor activity in the period, from the
 * shortest period each site reports for its last use. Set up is always now, and so are the
 * detail cards other than the tiles. At 4 weeks, "in use" is exactly the 28-day measure.
 */
final class FeaturesView
{
    public const SEGMENT_NOTE = 'A segment narrows the table. Feature pages always cover all active sites.';

    public static function build(array $params): array
    {
        $product = $params['product'];
        $config = Products::get($product);
        $scope = Scope::of($product);
        [$segment, $rows] = $scope->segment($params['segment']);
        $setUpOnly = $config['set_up_only'] ?? [];
        $weeks = (int) $params['period'];
        $used = Scope::lastUsed($product, 'feature');

        $groups = [];
        foreach (Products::features($product) as $key => $f) {
            $groups[$f['group']][] = self::row($key, $f['name'], $rows, in_array($key, $setUpOnly, true), $used, $weeks);
        }

        return [
            'scope' => $scope->info(),
            'as_of' => Scope::asOf(),
            'coverage' => $scope->coverage($segment === null ? null : $rows),
            'segment' => $segment,
            'segments' => Scope::segments($product),
            'segment_note' => self::SEGMENT_NOTE,
            'catalog_status' => $config['catalog_status'],
            // The rule reads for the period: "...in the last 12 weeks". At 4 weeks it is the 28-day rule as written.
            'in_use_rule' => $weeks === 4 ? $config['in_use'] : str_replace('the last 28 days', 'the ' . lcfirst(Scope::periodLabel($weeks)), $config['in_use']),
            'period' => Scope::period($weeks, Views::PERIODS),
            'groups' => array_map(fn($g, $items) => ['group' => $g, 'rows' => $items], array_keys($groups), $groups),
            // Detail pages always cover all active sites, so details travel only without a segment.
            'details' => $segment === null ? self::details($product, $scope->rows, $setUpOnly, $used, $weeks) : null,
        ];
    }

    private static function setUp(array $r, string $key): bool
    {
        return ($r['features'][$key]['count'] ?? 0) > 0;
    }

    /** Set up now, with real visitor activity in the last $weeks weeks. */
    private static function inUse(array $r, string $key, array $used, int $weeks): bool
    {
        return self::setUp($r, $key) && ($used[$r['install_id']][$key] ?? 99) <= $weeks;
    }

    private static function row(string $key, string $name, array $rows, bool $setUpOnly, array $used, int $weeks): array
    {
        $total = count($rows);
        $setup = count(array_filter($rows, fn($r) => self::setUp($r, $key)));
        $inUse = $setUpOnly ? null : count(array_filter($rows, fn($r) => self::inUse($r, $key, $used, $weeks)));
        $up = Scope::cell($setup, $total);
        $use = $inUse === null ? null : Scope::cell($inUse, $total);
        $ofSetUp = null;
        if ($inUse !== null && $setup >= Insights::MIN_GROUP) {
            $ofSetUp = $inUse === 0 ? 0 : ($inUse >= Insights::MIN_GROUP ? Insights::share($inUse, $setup) : null);
        }
        return [
            'key' => $key,
            'name' => $name,
            'set_up' => $up['sites'],
            'set_up_share' => $up['share'],
            'set_up_only' => $setUpOnly,
            'in_use' => $use['sites'] ?? null,
            'in_use_share' => $use['share'] ?? null,
            'in_use_of_set_up' => $ofSetUp,
            'usage' => Scope::usage($setup),
        ];
    }

    /** Details for every feature, always over all active sites. */
    private static function details(string $product, array $rows, array $setUpOnly, array $used, int $weeks): array
    {
        $names = [];
        $sets = [];
        foreach (Products::features($product) as $key => $f) {
            $names[$key] = $f['name'];
            $sets[$key] = array_column(array_filter($rows, fn($r) => self::setUp($r, $key)), 'install_id');
        }
        $out = [];
        foreach (Products::features($product) as $key => $f) {
            $mine = array_values(array_filter($rows, fn($r) => self::setUp($r, $key)));
            $noInUse = in_array($key, $setUpOnly, true);
            $out[$key] = [
                'key' => $key,
                'name' => $f['name'],
                'group' => $f['group'],
                'row' => self::row($key, $f['name'], $rows, $noInUse, $used, $weeks),
                'bands' => self::bands($key, $mine),
                'newer_vs_older' => Scope::compare($rows, fn(array $group) => [
                    'set_up_share' => count(array_filter($group, fn($r) => self::setUp($r, $key))),
                    // Context cards stay on "now": the 4-week measure, whatever the period.
                    'in_use_share' => $noInUse ? null : count(array_filter($group, fn($r) => self::inUse($r, $key, $used, 4))),
                ]),
                'alongside' => Scope::alongside($key, $sets, $names),
            ];
        }
        return $out;
    }

    /** Items per site, among sites that set the feature up: 1, 2 to 4, 5 or more. */
    private static function bands(string $key, array $mine): array
    {
        $bands = ['1' => ['1 item', 0], '2-4' => ['2 to 4 items', 0], '5+' => ['5 or more items', 0]];
        foreach ($mine as $r) {
            $n = (int) $r['features'][$key]['count'];
            $bands[$n === 1 ? '1' : ($n <= 4 ? '2-4' : '5+')][1]++;
        }
        // With 1 to 9 sites in all, no band shows, so a zero can't say how the few sites are spread.
        $few = count($mine) > 0 && count($mine) < Insights::MIN_GROUP;
        $out = [];
        foreach ($bands as $k => [$label, $n]) {
            $out[] = ['key' => (string) $k, 'label' => $label] + ($few ? ['sites' => null, 'share' => null] : Scope::cell($n, count($mine)));
        }
        return $out;
    }
}
