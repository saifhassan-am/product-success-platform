<?php

/**
 * The Overview: what needs a decision now, then one card per topic. Everything here is
 * read from the other views, so each number matches the page behind its link.
 */
final class OverviewView
{
    public const ALL_CLEAR = 'All clear. Nothing changed that needs a decision this week.';
    public const MAX_CALLOUTS = 3;
    private const BEHIND_POINTS = 10;
    private const NOUNS = ['tl' => 'email service', 'ta' => 'payment or membership service', 'tqb' => 'email service'];

    public static function build(array $params): array
    {
        $scope = Scope::of('all');
        // A failing integration comes first: customers lose leads for as long as it lasts.
        $attention = array_slice(array_merge(self::failingCallout(), self::phpCallout(), self::releaseCallouts(), self::deactivationCallouts()), 0, self::MAX_CALLOUTS);

        return [
            'scope' => $scope->info(),
            'as_of' => Scope::asOf(),
            'coverage' => $scope->coverage(),
            'attention' => $attention,
            'all_clear' => $attention ? null : self::ALL_CLEAR,
            'cards' => [
                'releases' => self::releases(),
                'php' => self::php(),
                'wordpress' => self::wordpress(),
                'languages' => self::languages(),
                'features' => self::features(),
                'integrations' => self::integrations(),
                'activations' => self::activations(),
                'onboarding' => self::onboarding(),
                'alongside' => self::alongside($scope),
            ],
        ];
    }

    // ------------------------------------------------------------------ needs attention

    /**
     * Rule 4: a Leads or Quiz Builder service failed on 10 or more sites last week, at least
     * twice the usual. At most one callout: the service furthest above its usual.
     */
    private static function failingCallout(): array
    {
        $hits = [];
        foreach (IntegrationsView::VOLUME_PRODUCTS as $code) {
            $volume = IntegrationsView::volumeFor($code);
            foreach ($volume['services'] ?? [] as $key => $v) {
                if (IntegrationsView::failingAlert($v)) {
                    $hits[] = ['code' => $code, 'key' => $key, 'name' => $volume['names'][$key], 'v' => $v, 'ratio' => $v['failing_n'] / max(0.5, $v['usual'])];
                }
            }
        }
        if (!$hits) {
            return [];
        }
        usort($hits, fn($a, $b) => [$b['ratio'], $b['v']['failing_n'], $a['name']] <=> [$a['ratio'], $a['v']['failing_n'], $b['name']]);
        $h = $hits[0];
        $product = Products::get($h['code'])['name'];
        $usual = $h['v']['usual_word'];
        $usualText = $usual === 'none' ? 'usually none' : ($usual === 'fewer than 10' ? 'usually fewer than 10' : "usually about $usual");
        $text = "{$h['name']} is failing on about {$h['v']['failing']} $product sites ($usualText).";
        if ($h['v']['kind']) {
            $text .= ' Most often: ' . $h['v']['kind'] . '.';
        }
        $others = count($hits) - 1;
        if ($others > 0) {
            $text .= $others === 1 ? ' 1 other service is failing too.' : " $others other services are failing too.";
        }
        return [['id' => "failing-{$h['code']}-{$h['key']}", 'text' => $text, 'link' => "#/insights/integrations/{$h['key']}?product={$h['code']}"]];
    }

    /** Rule 1: a PHP version loses security fixes within 60 days. */
    private static function phpCallout(): array
    {
        $eol = Views::get('php', ['product' => 'all'])['eol'];
        if ($eol === null || !$eol['soon']) {
            return [];
        }
        $text = "{$eol['label']} loses security fixes on {$eol['date_label']}.";
        if ($eol['share_now'] !== null && $eol['share_after'] !== null) {
            $text .= " Sites on unsupported PHP go from {$eol['share_now']}% to {$eol['share_after']}%.";
        }
        return [['id' => 'php-eol', 'text' => $text, 'link' => '#/insights/php?product=all&tab=whatif']];
    }

    /** Rule 2: a product's newest release is more than 10 points behind the previous release at the same age. */
    private static function releaseCallouts(): array
    {
        $out = [];
        foreach (Scope::PRODUCTS as $code) {
            $curves = Views::get('releases', ['product' => $code])['curves'];
            if (count($curves) < 2) {
                continue;
            }
            [$newest, $previous] = $curves;
            $live = null;
            foreach ($newest['points'] as $p) {
                if ($p['live']) {
                    $live = $p;
                }
            }
            if ($live === null || $live['share'] === null || $live['weeks'] < 1) {
                continue;
            }
            $before = ReleasesView::shareAt($previous['points'], $live['weeks']);
            if ($before === null || $before - $live['share'] <= self::BEHIND_POINTS) {
                continue;
            }
            $days = (int) round($live['weeks'] * 7);
            $name = Products::get($code)['name'];
            $out[] = [
                'id' => "release-$code",
                'text' => "$name {$newest['release']} is on {$live['share']}% of sites $days days after release. {$previous['release']} was on " . (int) round($before) . '% at the same age.',
                'link' => "#/insights/releases?product=$code&tab=adoption",
            ];
        }
        return $out;
    }

    /** Rule 3: a product's 4-week deactivation rate is above its 26-week rate, and the two ranges don't overlap. */
    private static function deactivationCallouts(): array
    {
        $recent = [];
        $long = [];
        foreach (Activations::bundle('all', 4)['table']['rows'] as $r) {
            $recent[$r['code']] = $r['rate_4w'];
        }
        foreach (Activations::bundle('all', 26)['table']['rows'] as $r) {
            $long[$r['code']] = $r['rate_4w'];
        }
        $out = [];
        foreach (Scope::PRODUCTS as $code) {
            $now = $recent[$code] ?? null;
            $before = $long[$code] ?? null;
            if ($now === null || $before === null || $now['low'] <= $before['high']) {
                continue;
            }
            $name = Products::get($code)['name'];
            $out[] = [
                'id' => "deactivation-$code",
                'text' => "$name: the 4-week deactivation rate is " . self::rate($now) . ', above ' . self::rate($before) . ' over 26 weeks.',
                'link' => "#/activations?product=$code",
            ];
        }
        return $out;
    }

    // ------------------------------------------------------------------ cards

    /** One card row in display form: the label, the text to show, and the number the bar uses. */
    private static function row(string $label, $share, ?string $suffix = null): array
    {
        $display = $share === null ? 'fewer than 10' : "$share%";
        return ['label' => $label, 'value' => $display . ($suffix ? " $suffix" : ''), 'share' => $share];
    }

    /** A rate with the decimals its group size allows, for example "4.1%" or "8%". */
    private static function rate(array $r): string
    {
        return number_format((float) $r['value'], (int) ($r['decimals'] ?? 0)) . '%';
    }

    private static function top(array $rows, int $n = 3): array
    {
        $rows = array_values(array_filter($rows, fn($r) => $r['share'] !== null));
        usort($rows, fn($a, $b) => $b['sites'] <=> $a['sites']);
        return array_slice($rows, 0, $n);
    }

    private static function releases(): array
    {
        $rows = [];
        $headline = null;
        foreach (Scope::PRODUCTS as $code) {
            $v = Views::get('releases', ['product' => $code])['versions'];
            $latest = null;
            foreach ($v['rows'] as $r) {
                if ($r['latest']) {
                    $latest = $r;
                }
            }
            $name = Products::get($code)['name'];
            $share = $latest['share'] ?? null;
            $rows[] = self::row("$name {$v['latest']}", $share);
            if ($headline === null) {
                $headline = ['value' => Scope::pct($share), 'label' => "on the latest release ($name {$v['latest']})"];
            }
        }
        return ['headline' => $headline, 'rows' => $rows, 'link' => '#/insights/releases?product=tl'];
    }

    private static function php(): array
    {
        $v = Views::get('php', ['product' => 'all'])['versions'];
        return [
            'headline' => ['value' => Scope::pct($v['unsupported_share']), 'label' => 'on PHP with no security fixes'],
            'rows' => array_map(fn($r) => self::row($r['label'], $r['share']), self::top($v['rows'])),
            'link' => '#/insights/php?product=all',
        ];
    }

    private static function wordpress(): array
    {
        $w = Views::get('wordpress', ['product' => 'all']);
        return [
            'headline' => ['value' => Scope::pct($w['older_than_year_share']), 'label' => 'on a WordPress release older than a year'],
            'rows' => array_map(fn($r) => self::row($r['label'], $r['share']), self::top($w['versions']['rows'])),
            'link' => '#/insights/wordpress?product=all',
        ];
    }

    private static function languages(): array
    {
        $l = Views::get('languages', ['product' => 'all']);
        $rows = array_values(array_filter($l['rows'], fn($r) => $r['code'] !== 'en' && $r['dashboard']['share'] !== null));
        usort($rows, fn($a, $b) => $b['dashboard']['sites'] <=> $a['dashboard']['sites']);
        return [
            'headline' => ['value' => Scope::pct($l['dashboard_not_english_share']), 'label' => 'use a dashboard language other than English'],
            'rows' => array_map(fn($r) => self::row($r['label'], $r['dashboard']['share'], $r['gap'] ? 'as dashboard, translation gap' : 'as dashboard'), array_slice($rows, 0, 3)),
            'link' => '#/insights/languages?product=all',
        ];
    }

    private static function features(): array
    {
        $products = [];
        foreach (Scope::PRODUCTS as $code) {
            $name = Products::get($code)['name'];
            $rows = [];
            foreach (Views::get('features', ['product' => $code])['groups'] as $g) {
                foreach ($g['rows'] as $r) {
                    if ($r['in_use'] !== null && $r['in_use_share'] !== null) {
                        $rows[] = ['label' => $r['name'], 'share' => $r['in_use_share'], 'sites' => $r['in_use']];
                    }
                }
            }
            usort($rows, fn($a, $b) => [$b['sites'], $a['label']] <=> [$a['sites'], $b['label']]);
            $headline = $rows
                ? ['value' => Scope::pct($rows[0]['share']), 'label' => "of $name sites use {$rows[0]['label']}, the most used feature in the last 4 weeks"]
                : ['value' => null, 'label' => "No $name feature is in use on 10 or more sites"];
            $products[] = [
                'code' => $code, 'name' => $name, 'headline' => $headline,
                'rows' => array_map(fn($r) => self::row($r['label'], $r['share'], 'in use'), array_slice($rows, 0, 3)),
                'link' => "#/insights/features?product=$code",
            ];
        }
        return ['default' => 'tl', 'products' => $products];
    }

    private static function integrations(): array
    {
        $products = [];
        foreach (Scope::PRODUCTS as $code) {
            $name = Products::get($code)['name'];
            $noun = self::NOUNS[$code];
            $rows = array_values(array_filter(Views::get('integrations', ['product' => $code])['rows'], fn($r) => ($r['used_share'] ?? 0) > 0));
            $headline = $rows
                ? ['value' => Scope::pct($rows[0]['used_share']), 'label' => "of $name sites use {$rows[0]['name']} on a live form now, the most used $noun"]
                : ['value' => null, 'label' => "No $noun is used on a live form by 10 or more $name sites"];
            $products[] = [
                'code' => $code, 'name' => $name, 'headline' => $headline,
                'rows' => array_map(fn($r) => self::row($r['name'], $r['used_share'], 'on a live form'), array_slice($rows, 0, 3)),
                'link' => "#/insights/integrations?product=$code",
            ];
        }
        return ['default' => 'tl', 'products' => $products];
    }

    private static function activations(): array
    {
        $four = Activations::bundle('all', 4);
        $rate = $four['tiles']['rate_4w'];
        $long = Activations::bundle('all', 26)['tiles']['rate_4w'];
        $rows = [];
        foreach ($four['table']['rows'] as $r) {
            $v = $r['rate_4w']['value'] ?? null;
            $rows[] = ['label' => $r['name'], 'value' => $v === null ? 'Not enough data yet' : self::rate($r['rate_4w']), 'share' => $v];
        }
        return [
            'headline' => ['value' => $rate === null ? null : self::rate($rate), 'label' => $rate === null ? 'Not enough data yet' : 'of active sites switched a Thrive plugin off in the last 4 weeks'],
            'compare' => $long === null ? null : ['value' => self::rate($long), 'label' => 'the 4-week rate averaged over the last 26 weeks'],
            'rows' => $rows,
            // The card's rate is over 4 weeks, so the page opens on 4 weeks too.
            'link' => '#/activations?product=all&weeks=4',
        ];
    }

    private static function onboarding(): array
    {
        $rows = [];
        $headline = null;
        foreach (Scope::PRODUCTS as $code) {
            $rate = Views::get('onboarding', ['product' => $code])['first_value']['overall']['rate'];
            $name = Products::get($code)['name'];
            $rows[] = ['label' => $name, 'value' => $rate === null ? 'Not enough data yet' : self::rate($rate), 'share' => $rate['value'] ?? null];
            $headline ??= ['value' => $rate === null ? null : "{$rate['value']}%", 'label' => $rate === null ? "Not enough data yet for $name" : "of $name sites reach first value within 30 days"];
        }
        return ['headline' => $headline, 'rows' => $rows, 'link' => '#/insights/onboarding?product=tl'];
    }

    /** Themes and plugins: short fixed lists, so there is no page behind this card. */
    private static function alongside(Scope $scope): array
    {
        $ttb = $scope->share(fn($r) => $r['theme'] === 'Thrive Theme Builder');
        $plugins = [];
        foreach (Insights::PLUGINS as $slug => $name) {
            [$n, $multi] = $scope->tally(fn($r) => in_array($slug, $r['plugins'], true));
            $plugins[] = ['label' => $name, 'sites' => $n, 'share' => $n >= Insights::MIN_GROUP && !Scope::hidden($multi) ? Insights::share($n, count($scope->rows)) : null];
        }
        usort($plugins, fn($a, $b) => [$b['sites'], $a['label']] <=> [$a['sites'], $b['label']]);
        $plugins = array_values(array_filter($plugins, fn($p) => $p['share'] !== null));
        return [
            'headline' => ['value' => Scope::pct($ttb), 'label' => 'run Thrive Theme Builder as their theme'],
            'rows' => array_map(fn($p) => self::row($p['label'], $p['share'], 'of sites'), array_slice($plugins, 0, 3)),
            'link' => null,
        ];
    }
}
