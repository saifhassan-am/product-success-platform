<?php

/**
 * Releases: every release and its share of active sites, the adoption curves, how many
 * weeks each release took to reach 25, 50 and 75% of sites, and the release check.
 */
final class ReleasesView
{
    public const SEGMENT_NOTE = 'A segment narrows the versions table. Adoption, the milestones and the release check always cover all active sites.';
    private const TARGETS = [25, 50, 75];

    public static function build(array $params): array
    {
        $product = $params['product'];
        $scope = Scope::of($product);
        [$segment, $rows] = $scope->segment($params['segment']);

        $whole = Insights::releases($product, $scope->rows, true);
        $table = $segment === null ? $whole : Insights::releases($product, $rows, false);
        $known = array_filter($rows, fn($r) => $r['auto_updates'] !== null);

        return [
            'scope' => $scope->info(),
            'as_of' => Scope::asOf(),
            'coverage' => $scope->coverage($segment === null ? null : $rows),
            'segment' => $segment,
            'segments' => Scope::segments($product),
            'segment_note' => self::SEGMENT_NOTE,
            'versions' => [
                'rows' => $table['rows'],
                'other' => $table['other'],
                'total' => $table['total'],
                'latest' => $table['latest'],
                'auto_updates_share' => Insights::share(count(array_filter($known, fn($r) => $r['auto_updates'])), count($known)),
            ],
            'curves' => $whole['curves'],
            'milestones' => self::milestones($whole['curves']),
            'check' => Insights::smoke($product),
        ];
    }

    /** Weeks to reach each target share, worked out from the published curves. */
    private static function milestones(array $curves): array
    {
        $out = [];
        foreach ($curves as $c) {
            $row = ['release' => $c['release'], 'released_at' => $c['released_at'], 'age_weeks' => self::age($c['points'])];
            foreach (self::TARGETS as $target) {
                $row["weeks_to_$target"] = self::weeksTo($c['points'], $target);
            }
            $out[] = $row;
        }
        return $out;
    }

    private static function age(array $points): ?float
    {
        $last = end($points);
        return $last ? round($last['weeks'], 1) : null;
    }

    /** Linear between the two points either side of the target; null when it hasn't been reached. */
    public static function weeksTo(array $points, int $target): ?float
    {
        $prev = null;
        foreach ($points as $p) {
            if ($p['share'] === null) {
                continue;
            }
            if ($p['share'] >= $target) {
                if ($prev === null || $p['share'] === $prev['share']) {
                    return round($p['weeks'], 1);
                }
                $f = ($target - $prev['share']) / ($p['share'] - $prev['share']);
                return round($prev['weeks'] + $f * ($p['weeks'] - $prev['weeks']), 1);
            }
            $prev = $p;
        }
        return null;
    }

    /** The share on a release (or newer) at a given age in weeks, by linear steps along its curve. */
    public static function shareAt(array $points, float $weeks): ?float
    {
        $prev = null;
        foreach ($points as $p) {
            if ($p['share'] === null) {
                continue;
            }
            if ($p['weeks'] >= $weeks) {
                if ($prev === null || $p['weeks'] === $prev['weeks']) {
                    return (float) $p['share'];
                }
                $f = ($weeks - $prev['weeks']) / ($p['weeks'] - $prev['weeks']);
                return $prev['share'] + $f * ($p['share'] - $prev['share']);
            }
            $prev = $p;
        }
        return null;
    }
}
