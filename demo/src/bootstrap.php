<?php

declare(strict_types=1);

date_default_timezone_set('UTC');

foreach (['Time', 'Http', 'Db', 'Products', 'StageEngine', 'Ingest', 'Console', 'Insights', 'Activations', 'Api'] as $class) {
    require_once __DIR__ . "/$class.php";
}
foreach (['Scope', 'OverviewView', 'ReleasesView', 'PhpView', 'WordPressView', 'LanguagesView', 'FeaturesView', 'IntegrationsView', 'OnboardingView'] as $class) {
    require_once __DIR__ . "/views/$class.php";
}
require_once __DIR__ . '/Views.php';

Db::migrate();
