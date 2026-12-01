<?php

/**
 * Published views: aggregate bundles the redesigned console reads, one per topic page.
 *
 * Each view declares its parameters. `get()` validates a request and returns the bundle;
 * `all()` lists every allowed combination so the static export can write them in advance.
 * The browser-only copy (static-api.js) answers from those files with the same messages.
 */
final class Views
{
    /** The fixed periods, in weeks. Fixed and nested, so no two can be subtracted to a short window. */
    public const PERIODS = [4, 12, 26, 52];
    public const PERIOD_ERROR = 'The period is 4, 12 or 26 weeks, or 12 months.';

    /** @var array<string, array> */
    private static array $cache = [];

    /**
     * name => class, the products the view accepts (empty: no product parameter), whether it
     * takes a segment, and its periods in weeks (empty: no period) with the one it opens on.
     * Parameter names are listed in alphabetical order, which is also the order of the
     * canonical key.
     */
    public static function registry(): array
    {
        $single = ['tl', 'ta', 'tqb'];
        $withAll = ['all', 'tl', 'ta', 'tqb'];
        return [
            'overview' => ['class' => OverviewView::class, 'products' => [], 'segment' => false],
            'releases' => ['class' => ReleasesView::class, 'products' => $single, 'segment' => true],
            'php' => ['class' => PhpView::class, 'products' => $withAll, 'segment' => true],
            'wordpress' => ['class' => WordPressView::class, 'products' => $withAll, 'segment' => true],
            'languages' => ['class' => LanguagesView::class, 'products' => $withAll, 'segment' => false],
            'features' => ['class' => FeaturesView::class, 'products' => $single, 'segment' => true, 'periods' => self::PERIODS, 'default_period' => 4],
            'integrations' => ['class' => IntegrationsView::class, 'products' => $single, 'segment' => true, 'periods' => self::PERIODS, 'default_period' => 52],
            'onboarding' => ['class' => OnboardingView::class, 'products' => $single, 'segment' => false],
        ];
    }

    /** What the browser-only copy needs to validate a request without PHP. */
    public static function catalog(): array
    {
        $out = [];
        foreach (self::registry() as $name => $def) {
            $out[$name] = ['products' => $def['products'], 'segment' => $def['segment'], 'default_product' => $def['products'] ? 'tl' : null,
                'periods' => $def['periods'] ?? [], 'default_period' => $def['default_period'] ?? null];
        }
        return $out;
    }

    /**
     * The bundle for one request. $query holds the raw `period`, `product` and `segment` values.
     * Throws InvalidArgumentException with a message fit to show.
     */
    public static function get(string $name, array $query = []): array
    {
        $product = trim((string) ($query['product'] ?? ''));
        if ($product !== '' && $product !== 'all' && !Products::exists($product)) {
            throw new InvalidArgumentException("Unknown product '$product'.");
        }
        $registry = self::registry();
        if (!array_key_exists($name, $registry)) {
            throw new InvalidArgumentException("Unknown view '$name'.");
        }
        $def = $registry[$name];
        $params = [];
        if (!empty($def['periods'])) {
            $period = trim((string) ($query['period'] ?? ''));
            $period = $period === '' ? (string) $def['default_period'] : $period;
            if (!in_array($period, array_map('strval', $def['periods']), true)) {
                throw new InvalidArgumentException(self::PERIOD_ERROR);
            }
            $params['period'] = $period;
        }
        if ($def['products']) {
            $product = $product === '' ? 'tl' : $product;
            if (!in_array($product, $def['products'], true)) {
                throw new InvalidArgumentException('This view is per product. Pick one product.');
            }
            $params['product'] = $product;
        }
        if ($def['segment']) {
            $segment = trim((string) ($query['segment'] ?? ''));
            if ($segment !== '' && $product === 'all') {
                throw new InvalidArgumentException('Segments are only available for one product at a time.');
            }
            $params['segment'] = $segment;
        }
        $key = self::key($params);
        return self::$cache["$name?$key"] ??= $def['class']::build($params);
    }

    /** Canonical key: declared parameter names in alphabetical order, name=value joined by &, empty values included. */
    public static function key(array $params): string
    {
        ksort($params);
        return implode('&', array_map(fn($k, $v) => "$k=$v", array_keys($params), $params));
    }

    /** Every view with every allowed parameter combination: [name, key, query]. */
    public static function all(): array
    {
        $out = [];
        foreach (self::registry() as $name => $def) {
            $combos = [];
            foreach ($def['products'] ?: [null] as $product) {
                $segments = $def['segment'] ? array_merge([''], $product === null ? [] : Scope::segmentKeys($product)) : [null];
                foreach ($segments as $segment) {
                    $params = [];
                    if ($product !== null) {
                        $params['product'] = $product;
                    }
                    if ($segment !== null) {
                        $params['segment'] = $segment;
                    }
                    $combos[] = $params;
                }
            }
            foreach ($combos as $params) {
                foreach (($def['periods'] ?? []) ?: [null] as $period) {
                    $query = $period === null ? $params : $params + ['period' => (string) $period];
                    $out[] = ['name' => $name, 'key' => self::key($query), 'query' => $query];
                }
            }
        }
        return $out;
    }
}
