/* One definition per measure, the same wherever the measure appears.
   Used by PSP.ui.define(key), the "How is this counted?" button. Plain words, one short paragraph each. */
window.PSP_GLOSSARY = {
  // Activations
  activated: {
    term: 'Activated',
    text: 'A product switched on, in the week, on a site that did not have it on in the 48 hours before. Activated is first seen plus came back.',
  },
  deactivated: {
    term: 'Deactivated',
    text: 'A product switched off, in the week. A site that switches it back on within 48 hours is not counted as deactivated.',
  },
  first_seen: {
    term: 'First seen',
    text: 'The first activation we have seen of this product on a site. A reinstall that wiped its settings counts again.',
  },
  came_back: {
    term: 'Came back',
    text: 'Activated again after being off for more than 48 hours.',
  },
  net_change: {
    term: 'Net change',
    text: 'Activated minus deactivated. Active sites also change when sites opt in or out, so this is not the change in active sites.',
  },
  deactivation_rate_4w: {
    term: '4-week deactivation rate',
    text: 'Each week, the sites that switched the product off, as a share of the sites that had it on at the start of that week. Averaged over the period and multiplied by 4. It shows a 95% range, and needs 100 sites.',
  },
  off_7d: {
    term: 'Off within 7 days',
    text: 'Of the first-seen activations in the period, the share that switched the product off within 7 days. Activations too recent to know are left out.',
  },
  off_30d: {
    term: 'Off within 30 days',
    text: 'Of the first-seen activations in the period, the share that switched the product off within 30 days. Activations too recent to know are left out, so short periods say "Too soon to know".',
  },
  answered: {
    term: 'Answered',
    text: 'On opted-in sites, the share of times the deactivation question was shown that the person answered it, rather than skipping it.',
  },

  // Releases
  active_site: {
    term: 'Active site',
    text: 'A production site with the product turned on that has checked in within the last 10 days. Only sites that opted in to share data are counted.',
  },
  latest_release: {
    term: 'Latest release',
    text: 'The newest release we have published. Releases are grouped to two numbers, so 11.4.1 counts as 11.4.',
  },
  releases_behind: {
    term: 'Releases behind',
    text: 'How many releases newer than this one have shipped. "2 behind" means two newer releases exist.',
  },
  auto_updates: {
    term: 'Auto-updates',
    text: 'The share of active sites with WordPress auto-updates turned on for this plugin.',
  },
  release_check: {
    term: 'Release check',
    text: 'A smoke alarm, not proof. It follows the sites that updated in the first days after a release and compares what happened next with sites that did not update. A rate needs 100 updated sites.',
  },
  adoption_milestones: {
    term: 'Adoption milestones',
    text: 'How many weeks it took a release to reach 25%, 50% and 75% of active sites. A dash means it has not got there yet.',
  },

  // PHP and WordPress
  php_support_status: {
    term: 'PHP support status',
    text: 'What php.net says about each PHP version: actively supported, security fixes only, or end of life. After end of life, a version gets no fixes at all.',
  },
  unsupported_php: {
    term: 'Unsupported PHP',
    text: 'Sites on a PHP version that no longer gets security fixes from php.net.',
  },
  what_if: {
    term: 'The what-if check',
    text: 'If we raised the minimum PHP and WordPress versions, how many active sites would stop getting updates. Worked out ahead of time for every pair, so nothing is added up on the page. Opted-in sites only, which understates old PHP.',
  },

  // Languages
  dashboard_language: {
    term: 'Dashboard language',
    text: "The language the site's admins use in WordPress. It is the language our screens have to speak.",
  },
  site_language: {
    term: 'Site language',
    text: 'The language of the site itself, which visitors see.',
  },
  strings_translated: {
    term: 'Strings translated',
    text: 'The share of the product\'s text that is translated into this language, from our translation files. It measures coverage, not quality, and it does not come from sites.',
  },
  translation_gap: {
    term: 'Translation gap',
    text: 'A language that is the dashboard language on 2% or more of sites while under 80% of the product\'s strings are translated.',
  },

  // Features and integrations
  set_up: {
    term: 'Set up',
    text: 'The share of active sites where this has been set up, whether or not anyone used it lately.',
  },
  in_use: {
    term: 'In use',
    text: 'Set up now, on something with real visitor activity in the period (the last 28 days at 4 weeks). Each site reports the shortest period that holds its last activity, never a date. A site that has removed the feature since does not count. Each feature defines its own activity; ones with none are marked "set up only".',
  },
  in_use_of_set_up: {
    term: 'In use of those set up',
    text: 'Of the sites that set this up, the share where it is in use. It shows whether people who try it keep it going.',
  },
  connected: {
    term: 'Connected',
    text: 'The service is set up in the product on the site, whether or not any form uses it. Service names only, never credentials.',
  },
  used_of_connected: {
    term: 'Used, of those connected',
    text: 'Of the sites that connected the service, the share that use it on a live form. A low share means people set it up and then did not use it.',
  },
  used_live_form: {
    term: 'Used on a live form',
    text: 'The share of active sites with this service connected to a form that is live right now.',
  },
  used_period: {
    term: 'Used in the period',
    text: 'Used on a live form at some point in the period, including services a site has disconnected since. Each site reports the shortest period that holds its last use, never a date. At short periods it is close to "used by a live form now"; the gap is sites that stopped using it in the period.',
  },
  period: {
    term: 'Period',
    text: 'Fixed periods only: the last 4, 12 or 26 complete weeks, or 12 months, ending last Sunday. Periods nest, so no two can be subtracted to a short window. Longer periods add sites that used something less recently; they are not a trend.',
  },
  used_12m: {
    term: 'Used in the last 12 months',
    text: 'Reported by each site about itself: used on a live form now, or connected on a site that has been live at some point. A long window catches seasonal services that a 28-day window would miss.',
  },
  volume: {
    term: 'Volume',
    text: 'Everything the product sends to a service for the site owner: each lead, with or without an email address; each sign-up, tag or quiz result; each email sent through it. Counts only, never who. A lead sent to two services counts once for each.',
  },
  share_of_volume: {
    term: 'Share of volume',
    text: 'Of everything the product sent to services in the period, the share sent to this one. The shares add up to 100%. A share needs 10 sites sending to the service, and no one site sending more than half. A share hidden in any period is hidden in every period.',
  },
  volume_hidden: {
    term: 'Hidden',
    text: 'Hidden to protect a small group: one site sends most of it, or it could be worked out from the shares we show. Shares add up to 100%, so the hidden ones together must also pass the 10-site and no-one-site-over-half tests.',
  },
  failing_sites: {
    term: 'Sites where it\'s failing',
    text: 'Sites where more than half of what the product sent to this service failed, in the last complete week. A failure is ours, not the person\'s: an address the service already has, or won\'t accept, is not a failure. Counted in sites, so one big site with a broken connection counts once.',
  },
  concentration: {
    term: 'Concentration',
    text: 'How much of the service\'s volume in the period comes from its 10 largest sites. Shown when at least 20 sites send to it. A high number means a few big customers carry it, so talk to them before changing anything.',
  },
  relied_alone: {
    term: 'Relied on alone',
    text: 'Sites where this is the only service used on a live form, so they would have nothing left if it went away.',
  },
  retirement_check: {
    term: 'Retirement check',
    text: 'A candidate to retire only when all three hold: used in the last 12 months by under 2% of active sites, under 2% of the product\'s volume in the last 12 months, and relied on alone by fewer than 10 sites. Under 3 months of volume it is too soon to know. Usage cannot see contracts or support load, so check the list under the verdict before deciding.',
  },
  newer_vs_older: {
    term: 'Newer vs older sites',
    text: 'Sites activated in the last 90 days, compared with sites activated 91 to 365 days ago. Older sites have had longer to set things up, so this is context only and never decides anything. We show both sides or neither, and each needs 100 sites.',
  },
  used_alongside: {
    term: 'Used alongside',
    text: 'The services or features most often found on the same sites. A pair shows only when at least 10 sites have both and at least 10 have one without the other.',
  },

  // Onboarding
  first_value: {
    term: 'First value',
    text: 'The product has produced the outcome the owner bought it for. For Leads, that is at least two different people signing up. The rate is the share of new activations that got there within 30 days.',
  },

  // Privacy and sample
  fewer_than_10: {
    term: 'Fewer than 10',
    text: 'A group of 1 to 9 sites. We never show a count that small, so nobody can pick out a single site. It is different from "None", which means exactly zero.',
  },
  rounding: {
    term: 'Rounding',
    text: 'Counts are rounded to the nearest 5, and shares to whole percents. Groups under 10 sites are folded into "Other" along with the next smallest, so they cannot be worked out by subtraction.',
  },
  all_products: {
    term: 'All products',
    text: 'Each site counted once, even if it runs more than one Thrive product, and only sites that opted in. Where the sites running several products number fewer than 10, the all-products value is hidden so it cannot be subtracted from the per-product values.',
  },
  segment: {
    term: 'Segment',
    text: 'A group of sites, such as sites in one language or on one release. A segment appears only when it has at least 50 active sites. Detail pages, trends and checks always cover all active sites.',
  },
  sample: {
    term: 'Sample',
    text: 'These numbers come from production sites whose owners agreed to share product data. They are not every site.',
  },
  skew: {
    term: 'Skew',
    text: 'Opted-in sites run newer PHP and update faster than the rest, so install-base numbers are a best case. A census of all sites would fix that.',
  },

  // Other terms the pages use
  help_me_succeed: {
    term: 'Help me succeed',
    text: 'The setting where an account holder lets our team see the site name, address and connected account, and contact them when they seem stuck. The rest share anonymous product data only.',
  },
  needs_attention: {
    term: 'Needs attention',
    text: 'At most three items, only for things that are dated or that changed: a service failing on 10 or more sites, at least twice the usual; a PHP version about to lose security fixes; a new release well behind the last one; or a deactivation rate that rose. Each links to its evidence.',
  },
};
