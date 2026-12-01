<?php

/**
 * PHP: versions with php.net support status, the next end of life, the "what if we raise
 * the minimum?" check and one breakdown per product.
 */
final class PhpView
{
    public const SEGMENT_NOTE = 'A segment narrows the versions table. The end-of-life callout, the what-if check and By product always cover all active sites.';
    public const WARN_DAYS = 60;

    /** When each version stops getting security fixes (php.net, as of November 2026). */
    private const SECURITY_UNTIL = [
        '8.2' => '2026-12-31', '8.3' => '2027-12-31', '8.4' => '2028-12-31', '8.5' => '2029-12-31',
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
            'eol' => self::eol($scope),
            'whatif' => $scope->whatif(),
            'by_product' => self::byProduct(),
        ];
    }

    /** Version table for any set of rows in a scope. */
    public static function versions(Scope $scope, array $rows): array
    {
        $table = $scope->breakdown(fn($r) => $r['php'], fn($k) => "PHP $k", 'Other versions', fn($a, $b) => version_compare($b, $a), $rows);
        foreach ($table['rows'] as &$row) {
            [$row['status'], $row['status_label'], $row['status_note']] = Insights::PHP_STATUS[$row['key']] ?? ['unknown', 'Unknown', ''];
        }
        unset($row);
        $table['minimum'] = Insights::MIN_PHP;
        $table['unsupported_share'] = $scope->share(fn($r) => (Insights::PHP_STATUS[$r['php']][0] ?? '') === 'eol', $rows);
        return $table;
    }

    /** The next version to lose security fixes, with the share on unsupported PHP now and after. Always all active sites. */
    public static function eol(Scope $scope): ?array
    {
        $now = Time::now();
        $next = null;
        foreach (self::SECURITY_UNTIL as $version => $date) {
            $at = strtotime($date . ' UTC');
            if (($at + 86400) > $now && (Insights::PHP_STATUS[$version][0] ?? '') !== 'eol' && ($next === null || $at < $next[1])) {
                $next = [$version, $at, $date];
            }
        }
        if ($next === null) {
            return null;
        }
        [$version, $at, $date] = $next;
        $unsupported = fn($r) => (Insights::PHP_STATUS[$r['php']][0] ?? '') === 'eol';
        return [
            'version' => $version,
            'label' => "PHP $version",
            'date' => $date,
            'date_label' => gmdate('M j, Y', $at),
            'days' => max(0, (int) ceil(($at - $now) / 86400)),
            'soon' => ($at - $now) / 86400 <= self::WARN_DAYS,
            'share_now' => $scope->share($unsupported),
            'share_after' => $scope->share(fn($r) => $unsupported($r) || $r['php'] === $version),
        ];
    }

    /** One breakdown per product, all active sites, so the charts share a scale. */
    private static function byProduct(): array
    {
        $out = [];
        $keys = [];
        foreach (Scope::PRODUCTS as $code) {
            $s = Scope::of($code);
            $v = self::versions($s, $s->rows);
            foreach ($v['rows'] as $r) {
                $keys[$r['key']] = true;
            }
            $out[] = ['code' => $code, 'name' => $s->name, 'versions' => $v];
        }
        $keys = array_keys($keys);
        usort($keys, fn($a, $b) => version_compare((string) $b, (string) $a));
        $max = 0;
        foreach ($out as $o) {
            foreach (array_merge($o['versions']['rows'], $o['versions']['other'] ? [$o['versions']['other']] : []) as $r) {
                $max = max($max, (int) ($r['share'] ?? 0));
            }
        }
        return ['products' => $out, 'keys' => $keys, 'max_share' => $max];
    }
}
