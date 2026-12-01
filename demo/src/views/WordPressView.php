<?php

/**
 * WordPress: versions with a latest flag, the share on a release older than a year, the
 * same "what if" check as the PHP page, and one breakdown per product.
 */
final class WordPressView
{
    public const SEGMENT_NOTE = 'A segment narrows the versions table and the older-than-a-year share. The what-if check and By product always cover all active sites.';

    /** WordPress releases, by the two-number version a site reports (wordpress.org, as of November 2026). */
    private const RELEASED = [
        '6.5' => '2024-04-02', '6.6' => '2024-07-16', '6.7' => '2024-11-12', '6.8' => '2025-04-15',
        '6.9' => '2025-12-02', '7.0' => '2026-04-09', '7.1' => '2026-09-08',
    ];

    public static function build(array $params): array
    {
        $product = $params['product'];
        $scope = Scope::of($product);
        [$segment, $rows] = $scope->segment($params['segment']);

        return [
            'scope' => $scope->info(),
            'as_of' => Scope::asOf(),
            'coverage' => $scope->coverage($segment === null ? null : $rows),
            'segment' => $segment,
            'segments' => Scope::segments($product),
            'segment_note' => self::SEGMENT_NOTE,
            'versions' => self::versions($scope, $rows),
            'older_than_year_share' => self::olderShare($scope, $rows),
            'whatif' => $scope->whatif(),
            'by_product' => self::byProduct(),
        ];
    }

    private static function olderThanYear(string $version): ?bool
    {
        if (!isset(self::RELEASED[$version])) {
            return null;
        }
        return strtotime(self::RELEASED[$version] . ' UTC') < Time::now() - 365 * 86400;
    }

    private static function olderShare(Scope $scope, array $rows): ?int
    {
        return $scope->share(fn($r) => self::olderThanYear($r['wp']) === true, $rows);
    }

    public static function versions(Scope $scope, array $rows): array
    {
        $table = $scope->breakdown(fn($r) => $r['wp'], fn($k) => "WordPress $k", 'Other versions', fn($a, $b) => version_compare($b, $a), $rows);
        $latest = null;
        foreach ($rows as $r) {
            if ($latest === null || version_compare($r['wp'], $latest, '>')) {
                $latest = $r['wp'];
            }
        }
        foreach ($table['rows'] as &$row) {
            $row['latest'] = $row['key'] === $latest;
            $row['released_at'] = self::RELEASED[$row['key']] ?? null;
            $row['older_than_year'] = self::olderThanYear($row['key']);
        }
        unset($row);
        return $table;
    }

    private static function byProduct(): array
    {
        $out = [];
        $keys = [];
        $max = 0;
        foreach (Scope::PRODUCTS as $code) {
            $s = Scope::of($code);
            $v = self::versions($s, $s->rows);
            foreach ($v['rows'] as $r) {
                $keys[$r['key']] = true;
                $max = max($max, (int) ($r['share'] ?? 0));
            }
            $max = max($max, (int) ($v['other']['share'] ?? 0));
            $out[] = ['code' => $code, 'name' => $s->name, 'versions' => $v];
        }
        $keys = array_keys($keys);
        usort($keys, fn($a, $b) => version_compare((string) $b, (string) $a));
        return ['products' => $out, 'keys' => $keys, 'max_share' => $max];
    }
}
