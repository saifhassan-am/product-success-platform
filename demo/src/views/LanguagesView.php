<?php

/**
 * Languages: dashboard and site language side by side, strings translated for the chosen
 * product, a translation gap flag, and a detail for every language.
 */
final class LanguagesView
{
    public const GAP_MIN_SHARE = 2;
    public const GAP_BELOW = 80;

    /**
     * Strings translated, from our own translation files (invented for the demo): percent
     * and the date of the last update, per product and language. English is the source.
     * It describes coverage in our files, not sites, and says nothing about quality.
     */
    private const STRINGS = [
        'tl' => [
            'en' => [100, '2026-11-07'], 'de' => [96, '2026-11-02'], 'fr' => [92, '2026-10-29'], 'es' => [88, '2026-10-15'],
            'pt' => [74, '2026-09-03'], 'nl' => [69, '2026-08-19'], 'it' => [81, '2026-10-01'],
        ],
        'ta' => [
            'en' => [100, '2026-10-24'], 'de' => [91, '2026-10-22'], 'fr' => [85, '2026-10-22'], 'es' => [78, '2026-09-30'],
            'pt' => [62, '2026-08-11'], 'nl' => [55, '2026-07-02'], 'it' => [70, '2026-09-12'],
        ],
        'tqb' => [
            'en' => [100, '2026-10-24'], 'de' => [88, '2026-10-12'], 'fr' => [80, '2026-09-27'], 'es' => [72, '2026-09-08'],
            'pt' => [58, '2026-07-21'], 'nl' => [41, '2026-06-14'], 'it' => [66, '2026-08-30'],
        ],
    ];

    public static function build(array $params): array
    {
        $product = $params['product'];
        $scope = Scope::of($product);
        $table = self::table($scope);

        $gapProducts = [];
        foreach ($scope->all ? Scope::PRODUCTS : [$product] as $code) {
            $t = $scope->all ? self::table(Scope::of($code)) : $table;
            foreach ($t['rows'] as $r) {
                if ($r['gap']) {
                    $gapProducts[$r['code']][] = $code;
                }
            }
        }
        $rows = array_map(function ($r) use ($gapProducts) {
            $r['gap_products'] = $gapProducts[$r['code']] ?? [];
            $r['gap'] = $r['gap_products'] !== [];
            return $r;
        }, $table['rows']);

        $notEnglish = $scope->share(fn($x) => $x['dashboard_language'] !== 'en');

        return [
            'scope' => $scope->info(),
            'as_of' => Scope::asOf(),
            'coverage' => $scope->coverage(),
            'gap_rule' => 'A translation gap is a language used as the dashboard language on at least ' . self::GAP_MIN_SHARE . '% of sites, with under ' . self::GAP_BELOW . '% of the product\'s strings translated.',
            'strings_note' => 'Strings translated comes from our translation files, not from sites. It measures coverage, not quality.',
            'dashboard_not_english_share' => $notEnglish,
            'rows' => $rows,
            'other' => $table['other'],
            'details' => self::details($scope, $rows),
        ];
    }

    /** Rows for one scope: every language that shows in either breakdown. */
    private static function table(Scope $scope): array
    {
        $label = fn($k) => Insights::LANGUAGES[$k] ?? strtoupper($k);
        $dash = $scope->breakdown(fn($r) => $r['dashboard_language'], $label, 'Other languages');
        $site = $scope->breakdown(fn($r) => $r['language'], $label, 'Other languages');
        $blank = ['sites' => null, 'share' => null];
        $byCode = [];
        foreach ([['dashboard', $dash], ['site', $site]] as [$dim, $t]) {
            foreach ($t['rows'] as $r) {
                $byCode[$r['key']] ??= ['code' => $r['key'], 'label' => $r['label'], 'dashboard' => $blank, 'site' => $blank];
                $byCode[$r['key']][$dim] = ['sites' => $r['sites'], 'share' => $r['share']];
            }
        }
        $rows = array_values($byCode);
        usort($rows, fn($a, $b) => [-($a['dashboard']['sites'] ?? 0), -($a['site']['sites'] ?? 0), $a['label']] <=> [-($b['dashboard']['sites'] ?? 0), -($b['site']['sites'] ?? 0), $b['label']]);
        foreach ($rows as &$r) {
            $strings = $scope->all ? null : self::strings($scope->product, $r['code']);
            $r['strings_translated'] = $strings;
            $r['gap'] = $strings !== null && $r['dashboard']['share'] !== null && $r['dashboard']['share'] >= self::GAP_MIN_SHARE && $strings['percent'] < self::GAP_BELOW;
        }
        unset($r);
        $other = null;
        if ($dash['other'] !== null || $site['other'] !== null) {
            $other = [
                'label' => 'Other languages',
                'dashboard' => $dash['other'] ? ['sites' => $dash['other']['sites'], 'share' => $dash['other']['share']] : $blank,
                'site' => $site['other'] ? ['sites' => $site['other']['sites'], 'share' => $site['other']['share']] : $blank,
            ];
        }
        return ['rows' => $rows, 'other' => $other];
    }

    private static function strings(string $product, string $code): ?array
    {
        $s = self::STRINGS[$product][$code] ?? null;
        return $s === null ? null : ['percent' => $s[0], 'updated' => $s[1]];
    }

    private static function details(Scope $scope, array $rows): array
    {
        $out = [];
        foreach ($rows as $row) {
            $code = $row['code'];
            $label = $row['label'];
            $population = fn($r) => $r['dashboard_language'] === $code || $r['language'] === $code;
            $pop = array_values(array_filter($scope->rows, $population));
            [$differ, $differMulti] = $scope->tally(fn($r) => $r['dashboard_language'] !== $r['language'], $pop);
            [, $popMulti] = $scope->tally(fn($r) => true, $pop);
            $mismatch = null;
            $pairs = [];
            if (count($pop) >= Insights::MIN_GROUP && !Scope::hidden($popMulti)) {
                $mismatch = Scope::cell($differ, count($pop), $differMulti) + ['population' => Insights::round(count($pop))];
                $apart = array_values(array_filter($pop, fn($r) => $r['dashboard_language'] !== $r['language']));
                $names = fn($k) => Insights::LANGUAGES[$k] ?? strtoupper($k);
                $table = $scope->breakdown(
                    fn($r) => $r['dashboard_language'] . '>' . $r['language'],
                    function ($k) use ($names) {
                        [$d, $s] = explode('>', $k);
                        return 'Dashboard in ' . $names($d) . ', site in ' . $names($s);
                    },
                    'Other pairs',
                    null,
                    $apart
                );
                $pairs = array_slice($table['rows'], 0, 3);
            }
            $byProduct = [];
            $strings = [];
            foreach (Scope::PRODUCTS as $p) {
                $s = Scope::of($p);
                [$d] = $s->tally(fn($r) => $r['dashboard_language'] === $code);
                [$l] = $s->tally(fn($r) => $r['language'] === $code);
                $byProduct[] = ['code' => $p, 'name' => $s->name, 'dashboard' => Scope::cell($d, count($s->rows)), 'site' => Scope::cell($l, count($s->rows))];
                $strings[] = ['code' => $p, 'name' => $s->name, 'strings_translated' => self::strings($p, $code)];
            }
            $out[$code] = [
                'code' => $code,
                'label' => $label,
                'by_product' => $byProduct,
                'mismatch' => $mismatch === null ? null : ['sites' => $mismatch['sites'], 'share' => $mismatch['share'], 'population' => $mismatch['population'], 'pairs' => $pairs, 'pairs_note' => 'Shares of the sites where the two languages differ.'],
                'strings' => $strings,
            ];
        }
        return $out;
    }
}
