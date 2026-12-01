<?php

/** Onboarding: "Where onboarding fails, and for whom", moved out of Insights as it is. */
final class OnboardingView
{
    public static function build(array $params): array
    {
        $product = $params['product'];
        $scope = Scope::of($product);
        return [
            'scope' => $scope->info(),
            'as_of' => Scope::asOf(),
            'coverage' => $scope->coverage(),
            'first_value' => Insights::firstValue($product),
        ];
    }
}
