<?php

/**
 * Product configuration: how each product's own moments map onto the shared
 * five-stage ladder, plus the support playbook for each stage.
 */
final class Products
{
    public const STAGES = [
        1 => 'Activated',
        2 => 'Built',
        3 => 'Live',
        4 => 'First value',
        5 => 'Adopted',
    ];

    /** Email services, by the name a site reports. Names only, never credentials. */
    public const ESP_NAMES = [
        'mailchimp' => 'Mailchimp', 'activecampaign' => 'ActiveCampaign', 'kit' => 'Kit (ConvertKit)', 'aweber' => 'AWeber',
        'mailerlite' => 'MailerLite', 'getresponse' => 'GetResponse', 'brevo' => 'Brevo', 'drip' => 'Drip',
        'fluentcrm' => 'FluentCRM', 'hubspot' => 'HubSpot', 'constantcontact' => 'Constant Contact', 'klaviyo' => 'Klaviyo',
    ];

    /**
     * The deactivation question: eleven reasons, the same for every product, so products
     * compare. "temporary" is always first and "other" always last; the nine between them
     * are shown in a random order for each person. [label in the question, short label]
     */
    public const DEACTIVATION_REASONS = [
        'temporary' => ["It's temporary. I'm troubleshooting or testing something.", 'Temporary, troubleshooting or testing'],
        'not_working' => ["I couldn't get it working.", "Couldn't get it working"],
        'hard_to_use' => ["It's too hard to use.", 'Too hard to use'],
        'broke_after_update' => ['It stopped working after an update.', 'Stopped working after an update'],
        'conflict' => ['It clashes with my theme or another plugin.', 'Clashes with a theme or plugin'],
        'slow' => ['It slowed my site down.', 'Slowed the site down'],
        'missing' => ["It's missing something I need.", 'Missing something they need'],
        'switching' => ["I'm switching to another tool.", 'Switching to another tool'],
        'price' => ["It's too expensive, or my license ended.", 'Too expensive, or license ended'],
        'not_needed' => ["I don't need it anymore. The project or site is finished.", "Don't need it anymore"],
        'other' => ['Something else.', 'Something else'],
    ];
    /** The five problem reasons. On Help me succeed sites they offer "Ask Thrive support to contact me about this." */
    public const PROBLEM_REASONS = ['not_working', 'hard_to_use', 'broke_after_update', 'conflict', 'slow'];
    /** "Which one?" after "It clashes with my theme or another plugin." A fixed list, never free text. */
    public const CONFLICT_NAMES = [
        'divi' => 'Divi', 'elementor' => 'Elementor', 'astra' => 'Astra', 'generatepress' => 'GeneratePress', 'kadence' => 'Kadence',
        'wp-rocket' => 'WP Rocket', 'litespeed-cache' => 'LiteSpeed Cache', 'autoptimize' => 'Autoptimize', 'woocommerce' => 'WooCommerce',
        'thrive' => 'Another Thrive product', 'else' => 'Something else',
    ];

    /** The one transition the pilot is pre-registered on. */
    public const PILOT = ['product' => 'tl', 'from_stage' => 3];

    public static function all(): array
    {
        return [
            'tl' => [
                'code' => 'tl',
                // "Which one?" after "I'm switching to another tool." The product owner reviews it each quarter.
                'switching_to' => ['optinmonster' => 'OptinMonster', 'convertbox' => 'ConvertBox', 'bloom' => 'Bloom', 'convert-pro' => 'Convert Pro', 'elementor-popups' => 'Elementor popups', 'popup-maker' => 'Popup Maker', 'esp-forms' => "My email service's own forms", 'else' => 'Something else'],
                'requires' => ['php' => '8.1', 'wp' => '6.5'], // from the plugin header; null where not checked
                'name' => 'Thrive Leads',
                'wave' => 'Pilot',
                'object' => 'campaign',
                'milestones' => [
                    'activated' => 1,
                    'first_campaign_created' => 2,
                    'first_campaign_live' => 3,
                    'first_leads' => 4,
                    'adopted' => 5,
                ],
                'labels' => [
                    1 => 'Activated',
                    2 => 'First campaign created',
                    3 => 'First campaign live',
                    4 => 'First real leads',
                    5 => 'Leads every week',
                ],
                'value_metric' => 'leads_7d',
                'value_label' => 'new leads',
                'thresholds' => [1 => 3, 2 => 7, 3 => 14, 4 => 30],
                // First catalog. The Leads owner signs it off before anything is collected.
                'catalog_status' => 'First catalog, pending owner sign-off',
                'in_use' => 'Set up on a form that real visitors saw in the last 28 days',
                'features' => [
                    'Form types' => [
                        'popup' => 'Popup', 'ribbon' => 'Ribbon', 'slide_in' => 'Slide-in', 'in_content' => 'In-content',
                        'post_footer' => 'Post footer', 'widget' => 'Widget', 'full_screen' => 'Full screen', 'scroll_mat' => 'Scroll mat',
                        'php_insert' => 'PHP insert',
                    ],
                    'Triggers' => [
                        'trigger_page_load' => 'Page load', 'trigger_time' => 'Time on page', 'trigger_scroll' => 'Scroll percentage',
                        'trigger_exit_intent' => 'Exit intent', 'trigger_click' => 'Click', 'trigger_element' => 'Element comes into view',
                    ],
                    'Tools' => [
                        'thriveboxes' => 'ThriveBoxes', 'shortcodes' => 'Shortcode forms', 'content_lock' => 'Content lock',
                        'one_click' => 'One-click signup links', 'ab_tests' => 'A/B tests', 'already_subscribed' => 'Already-subscribed state',
                        'asset_delivery' => 'Asset Delivery', 'captcha' => 'reCAPTCHA or Turnstile',
                    ],
                ],
                'integrations' => [
                    'label' => 'Email services',
                    'used_label' => 'Used by a live form',
                    'names' => self::ESP_NAMES,
                ],
            ],
            'ta' => [
                'code' => 'ta',
                // "Which one?" after "I'm switching to another tool." The product owner reviews it each quarter.
                'switching_to' => ['learndash' => 'LearnDash', 'lifterlms' => 'LifterLMS', 'tutor' => 'Tutor LMS', 'memberpress' => 'MemberPress', 'hosted' => 'A hosted course platform', 'else' => 'Something else'],
                'requires' => ['php' => '8.1', 'wp' => null], // from the plugin header; null where not checked
                'name' => 'Thrive Apprentice',
                'wave' => 'Wave 2',
                'object' => 'course',
                'milestones' => [
                    'activated' => 1,
                    'first_course_created' => 2,
                    'first_course_published' => 3,
                    'first_enrollment' => 4,
                    'adopted' => 5,
                ],
                'labels' => [
                    1 => 'Activated',
                    2 => 'First course with a lesson',
                    3 => 'First course published',
                    4 => 'First student enrolled',
                    5 => 'Enrollments every week',
                ],
                'value_metric' => 'enrollments_7d',
                'value_label' => 'enrollments',
                'thresholds' => [1 => 5, 2 => 14, 3 => 21, 4 => 30],
                'catalog_status' => 'Proposed, follows the Apprentice stage sign-off',
                'set_up_only' => ['login_templates'],
                'in_use' => 'Set up on a course with student activity in the last 28 days',
                'features' => [
                    'Content' => [
                        'video_lessons' => 'Video lessons', 'drip' => 'Drip schedule', 'assessments' => 'Assessments',
                        'certificates' => 'Certificates', 'tqb_quizzes' => 'Quizzes from Quiz Builder', 'course_bundles' => 'Course bundles',
                    ],
                    'Access' => [
                        'protected_content' => 'Protected content', 'free_preview' => 'Free preview lessons', 'login_templates' => 'Custom login page',
                    ],
                ],
                'integrations' => [
                    'label' => 'Payment and membership',
                    'used_label' => 'Used by a published course',
                    'names' => [
                        'stripe' => 'Stripe', 'woocommerce' => 'WooCommerce', 'thrivecart' => 'ThriveCart', 'sendowl' => 'SendOwl',
                        'membermouse' => 'MemberMouse', 'wishlist' => 'WishList Member',
                    ],
                ],
            ],
            'tqb' => [
                'code' => 'tqb',
                // "Which one?" after "I'm switching to another tool." The product owner reviews it each quarter.
                'switching_to' => ['interact' => 'Interact', 'typeform' => 'Typeform', 'formidable' => 'Formidable Forms', 'wpforms' => 'WPForms', 'qsm' => 'Quiz and Survey Master', 'else' => 'Something else'],
                'requires' => ['php' => '8.1', 'wp' => null], // from the plugin header; null where not checked
                'name' => 'Thrive Quiz Builder',
                'wave' => 'Wave 2',
                'object' => 'quiz',
                'milestones' => [
                    'activated' => 1,
                    'first_quiz_ready' => 2,
                    'first_quiz_seen' => 3,
                    'first_quiz_taken' => 4,
                    'adopted' => 5,
                ],
                'labels' => [
                    1 => 'Activated',
                    2 => 'First complete quiz',
                    3 => 'First quiz seen by a visitor',
                    4 => 'First quiz completed',
                    5 => 'Completions every week',
                ],
                'value_metric' => 'completions_7d',
                'value_label' => 'quiz completions',
                'thresholds' => [1 => 3, 2 => 7, 3 => 14, 4 => 30],
                'catalog_status' => 'First catalog, pending owner sign-off',
                'in_use' => 'Set up on a quiz that real visitors took in the last 28 days',
                'set_up_only' => ['skip_optin'],
                'features' => [
                    'Quiz types' => [
                        'type_personality' => 'Personality', 'type_number' => 'Number', 'type_percentage' => 'Percentage',
                        'type_right_wrong' => 'Right/wrong', 'type_survey' => 'Survey',
                    ],
                    'Structure' => [
                        'optin_gate' => 'Opt-in gate', 'splash' => 'Splash page', 'results_redirect' => 'Results as a redirect',
                        'dynamic_results' => 'Dynamic results', 'branching' => 'Branching',
                    ],
                    'Questions' => [
                        'image_answers' => 'Image answers', 'multi_answer' => 'Multiple answers', 'open_ended' => 'Open-ended questions',
                        'video_audio' => 'Video or audio questions', 'answer_feedback' => 'Answer feedback', 'progress_bar' => 'Progress bar',
                    ],
                    'Tools' => [
                        'social_badge' => 'Social share badge', 'ab_tests' => 'A/B tests', 'skip_optin' => 'Skip opt-in for logged-in users',
                    ],
                ],
                'integrations' => [
                    'label' => 'Email service on the opt-in gate',
                    'used_label' => 'Used by a live quiz',
                    'names' => self::ESP_NAMES,
                ],
            ],
        ];
    }

    public static function get(string $code): array
    {
        $all = self::all();
        if (!isset($all[$code])) {
            throw new InvalidArgumentException("Unknown product: $code");
        }
        return $all[$code];
    }

    /** The product's feature catalog, flattened: key => [name, group]. */
    public static function features(string $code): array
    {
        $out = [];
        foreach (self::get($code)['features'] ?? [] as $group => $items) {
            foreach ($items as $key => $name) {
                $out[$key] = ['name' => $name, 'group' => $group];
            }
        }
        return $out;
    }

    public static function exists(string $code): bool
    {
        return isset(self::all()[$code]);
    }

    public static function stageFor(string $product, string $milestone): ?int
    {
        return self::get($product)['milestones'][$milestone] ?? null;
    }

    /**
     * What support should do next, by product and stage. Copy is a starting point
     * the support person edits, not a mail merge that goes out untouched.
     */
    public static function playbook(string $product, int $stage, string $health, array $ctx): array
    {
        $first = $ctx['first_name'] ?: 'there';
        $site = $ctx['site_name'] ?: 'your site';
        $m = $ctx['metrics'];

        if ($health === 'slipping') {
            return self::play(
                'Find out why the results stopped',
                "They were getting results, then nothing for 30+ days. The usual causes are a campaign that got switched off or an email service that disconnected.",
                "Hi $first,\n\nI noticed $site was getting new leads from Thrive Leads, and then they stopped about a month ago. That usually means a campaign got switched off or the email service lost its connection.\n\nWant me to take a quick look with you? It's normally a 5-minute fix.\n\nThanks,"
            );
        }

        if ($product === 'tl') {
            switch ($stage) {
                case 1:
                    return self::play(
                        'Help them build a first campaign',
                        'Thrive Leads is active but nothing has been built. A template gets most people to a working popup in minutes.',
                        "Hi $first,\n\nThanks for setting up Thrive Leads on $site. The fastest way to get your first signups is a simple popup or slide-in from one of the ready-made templates. It takes about 5 minutes.\n\nWould a short step-by-step guide help, or would you rather I walk you through it?\n\nThanks,"
                    );
                case 2:
                    return self::play(
                        'Get the campaign in front of real visitors',
                        ($m['campaigns_displaying'] ?? 0) > 0
                            ? 'A campaign is set to display, but no real visitor has seen it yet. The display rules are probably too narrow.'
                            : 'A campaign exists but nothing is set to display yet.',
                        "Hi $first,\n\nYou've built a campaign in Thrive Leads on $site, but it hasn't been shown to a visitor yet. Most of the time that's the display settings: which pages it shows on, or a trigger like exit intent that's hard to hit.\n\nIf you tell me where you want it to appear, I can suggest the right settings.\n\nThanks,"
                    );
                case 3:
                    $views = (int) ($m['impressions_7d'] ?? 0);
                    $seen = $views > 0 ? " ($views times in the last week)" : '';
                    if ((int) ($m['email_services_connected'] ?? 1) === 0) {
                        return self::play(
                            'Connect an email service',
                            'Live, but no email service is connected, so there is nowhere useful for leads to go.',
                            "Hi $first,\n\nYour campaign on $site is live and visitors are seeing it$seen. One thing stands out: no email service is connected yet, so new sign-ups don't reach a mailing list you can follow up with.\n\nConnecting the email tool you already use takes a couple of minutes, and I'm happy to walk you through it.\n\nThanks,"
                        );
                    }
                    return self::play(
                        'Turn views into leads',
                        "Live and being seen ($views views in the last 7 days), but no real leads yet. Usually the offer or the form.",
                        "Hi $first,\n\nYour campaign on $site is live and visitors are seeing it$seen, but it hasn't captured leads yet.\n\nThe two changes that usually help most are a clearer reason to sign up (a checklist, a discount, a free guide) and a shorter form. Happy to look at it with you if that's useful.\n\nThanks,"
                    );
                case 4:
                    return self::play(
                        'Help them make it a habit',
                        'They got their first real leads. A second campaign type or a simple A/B test is the usual next step.',
                        "Hi $first,\n\nNice work, $site is collecting leads with Thrive Leads. A lot of customers get the next jump by adding a second format (for example a slide-in on blog posts) or testing two versions of the headline.\n\nWant a couple of ideas that fit your site?\n\nThanks,"
                    );
                default:
                    return self::play(
                        'Nothing to fix',
                        'Healthy and getting leads every week. A good candidate for a review request or a case study, not a nudge.',
                        "Hi $first,\n\n$site has been getting new leads every week with Thrive Leads, which is great to see. Would you be open to sharing a short review of how it's going?\n\nThanks,"
                    );
            }
        }

        $p = self::get($product);
        $next = $p['labels'][min($stage + 1, 5)] ?? '';
        return self::play(
            $stage >= 5 ? 'Nothing to fix' : "Help them reach: $next",
            "Playbook for {$p['name']} is a placeholder until the product owner signs off its stages.",
            "Hi $first,\n\nI wanted to check in on how {$p['name']} is going on $site. Is there anything I can help you get set up?\n\nThanks,"
        );
    }

    private static function play(string $title, string $why, string $message): array
    {
        return ['title' => $title, 'why' => $why, 'message' => $message];
    }
}
