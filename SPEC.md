---
title: Product Success Platform
status: Draft for review
owner: Saif Hassan (Product Manager)
date: 2026-11-27
related:
  - Working demo: demo/README.md
---

# Product Success Platform

## Goal

Know which stage every customer site is at in every Thrive product, and give support a short daily list of the customers they can actually help move forward.

* One five-stage ladder for every product (Activated, Built, Live, First value, Adopted), so everyone speaks the same language.
* A site profile that always shows the latest site name, PHP version, WordPress version and other setup details, updated in place.
* A support console: who's stuck, why, what to say, and a record of every contact.
* A built-in pilot that measures whether outreach works, against customers nobody contacted.
* Product managers see what the install base runs and uses, how much goes through each integration and whether it's working, how many sites switch each product on and off, and why people deactivate, in totals only, never a single site.

## User Story

As a **support team member**, I want a short, prioritized list of customers who are stuck and likely to respond, with what's in their way and a message to start from, so that my time goes where it moves people forward.

As a **product manager**, I want to see where customers stall in each product, which releases, PHP and WordPress versions, languages, features and integrations our sites use and how much goes through each integration, how many sites switch each product on and off, and why people deactivate, so that I can decide what to fix, support, translate, build and retire instead of guessing.

As a **customer**, I want to choose whether Thrive sees my setup progress, and to know exactly what that means, so that any help I get is welcome and nothing is collected behind my back.

## Design

🚧 Figma pending. Until then, the [working demo](demo/README.md) is the design reference. Screenshots below are from it, with invented data.

The console was redesigned in iteration 4 around one layout for every page: a left sidebar, then a breadcrumb, title and purpose line, a filter bar in one row, the sample line, and cards titled with the question they answer. The principles behind it, with their lecture sources, come from a set of HCI lectures, summarized in an internal brief. Iteration 5 adds integration volume: how much each product sends to each service, and whether it's working. Iteration 6 adds one Period control to Features, Integrations and Activations. Every page also exists as a hand-built HTML/CSS screen, with the same look, words and behaviour, for designers and engineers to build from: see [the screens](demo/public/screens/README.md). Each page's screenshot sits in its own section below.

![Customers: the main measure, health, who's in the data and the stage funnel](screenshots/01-customers-summary.jpg)
![Customers: the worklist](screenshots/02-customers-worklist.jpg)
![Site detail](screenshots/03-site-drawer.jpg)

## Specs

### User journey context

* **The customer** installs a Thrive product, activates it, and connects their Thrive account during onboarding. That's where they're asked about "Help me succeed." Most people want to get a campaign or course live quickly; they're not thinking about data sharing, so the ask must be short, honest, and easy to decline.
* **Support** starts the day in the console's "Today's focus" list, works through it, and logs what they did. They also look customers up when a ticket comes in.
* **Product managers** read the funnel, Product insights and Activations to decide what to fix, support and build next. They never need contact details, and never see a single site in Insights or Activations.
* **Someone deactivating** a Thrive product is usually troubleshooting, tidying up, or leaving. They want it off now. The question they see must be optional, one click to skip, and never in the way.

---

### Part 1: What we track

#### The stage ladder

Every product maps its own moments onto the same five stages. Stage is the furthest a site has ever got, so it never goes backwards.

| # | Stage | Means |
|---|---|---|
| 1 | Activated | The product is turned on, on a real (production) site |
| 2 | Built | The customer made the first real thing |
| 3 | Live | That thing is in front of real visitors |
| 4 | First value | It produced the outcome they bought it for |
| 5 | Adopted | The outcome keeps coming, week after week |

#### Thrive Leads (first product)

| Stage | Counted when | Notes |
|---|---|---|
| Activated | Thrive Leads is turned on | |
| Built | The first campaign is created | Drafts count. "Created" means they tried. |
| Live | **A real visitor first sees a campaign** | Not when it's saved as published: campaigns are saved as published the moment they're created. The site owner previewing their own campaign doesn't count. |
| First value | **Leads come from at least two different people** | Email sign-ups only, not button clicks. One isn't enough, because most owners test their own form, often logged out. |
| Adopted | New leads in at least 3 of the last 4 weeks | |

#### Other products (proposed, each owner signs off before it ships)

| Product | Built | Live | First value | When |
|---|---|---|---|---|
| Thrive Apprentice | First course with a lesson | Course published | First student enrolled | Wave 2 |
| Thrive Quiz Builder | First complete quiz | First quiz seen by a visitor | First quiz completed | Wave 2 |
| Thrive Ultimatum | First campaign | Campaign running | First conversion | Wave 3 |
| Thrive Optimize | First test | Test started | Test finished with a winner | Wave 3 |
| Thrive Automator | First automation | Automation active | First successful run | Wave 3 |
| Thrive Ovation, Architect, Theme Builder, Comments | | | Needs a product decision on what "value" means | Later |

#### Health

Stage says how far a site got. Health says whether it's still there.

| Health | Shown when |
|---|---|
| ✓ Active | The site checked in within the last 10 days |
| ! Slipping | It reached First value before, but has had no results for 30 days |
| … Gone quiet | No check-in for more than 10 days |
| ‖ Deactivated | The product is turned off but still installed |
| × Uninstalled | The product was removed |

Health is always shown as icon, label and color together, never color alone.

#### When is someone "stuck"?

Stuck means "in the current stage longer than usual, while still active." "Usual" is learned from real data: the point after which customers rarely move on by themselves. Until there's enough data, these defaults apply:

| Moving from | To | Stuck after |
|---|---|---|
| Activated | Built | 3 days |
| Built | Live | 7 days |
| Live | First value | 14 days |
| First value | Adopted | 30 days |

#### Site profile

One record per site. When a value changes, the record is overwritten in place. **No history is kept.**

| Field | Example | Tier | Notes |
|---|---|---|---|
| Site name | Lumen Pottery | Help me succeed only | |
| Site address | lumenpottery.example | Help me succeed only | |
| PHP version | 8.3 | Both | Two numbers only. Flagged when below Thrive's minimum (8.1), or on 8.1, which no longer gets security updates |
| WordPress version | 7.1 | Both | Two numbers only. Flagged when 2 or more versions behind the newest we see |
| Database version | MariaDB 10.11 | Both | Two numbers only |
| Thrive product versions | Thrive Leads 11.4.1 | Both | Flagged when 2 or more releases behind |
| Auto-updates | On | Both | Per Thrive plugin, from WordPress |
| Site language | en_US | Both | What visitors see |
| Dashboard language | es_ES | Both | The language most of the site's admins use in WordPress; ties go to the site language |
| Multisite | No | Both | |
| Environment | production, staging or local | Both | Staging and local sites are left out of every number |
| Theme | Thrive Theme Builder | Both | From a fixed list of common themes; anything else is "Custom or other," because custom theme names often carry the business's name |
| Other relevant plugins | WooCommerce, WP Rocket | Both | A short list of plugins that matter to us (page builders, caching, email and CRM, competitors). Never the full list. |
| Last admin seen | 3 days ago | Both | A strong sign of whether anyone will read an email |
| Connected Thrive account | (account ID) | Help me succeed only | Name, email and plan come from our own account records. The site never sends an email address. |
| Consent given | Help me succeed, version and date | Both | |

The profile updates right after a WordPress update, and whenever a daily check notices a change, such as a new PHP version.

#### At activation

When a product is activated, we also record what the site was running at that moment: the release, PHP and WordPress versions, site language, theme and page builder. Onboarding numbers by release or PHP then reflect what people started on, not what they run today. This is part of the activation record, not profile history.

#### Feature usage

Each product keeps a short **feature catalog**, signed off by its owner. For every feature, each site reports counts and yes or no, never content:

| Measure | Means |
|---|---|
| Set up | At least one item uses it and could show to visitors. For Leads: on a form that isn't in the trash and belongs to a lead group, shortcode or ThriveBox that's turned on. "Published" doesn't count, because Leads saves every campaign as published the moment it's created. |
| In use | Set up on something with real visitor activity in the last 28 days (for Leads: a form real visitors saw). Each entry defines its own; entries with no sensible activity measure are marked **set up only**. |
| Last used | The shortest of four periods (4, 12 or 26 weeks, or 12 months) that holds the feature's last real visitor activity, or none. **Never a date.** Sites work it out from the product's own records, so it covers the whole period from the first report. It's what the Period control reads; it never shows in Customers. |

First catalogs, owner sign-off pending:

| Product | Groups and features |
|---|---|
| Thrive Leads | **Form types:** popup, ribbon, slide-in, in-content, post footer, widget, full screen, scroll mat, PHP insert. **Triggers:** page load, time on page, scroll percentage, exit intent, click, element comes into view. **Tools:** ThriveBoxes, shortcode forms, content lock, one-click signup links, A/B tests, already-subscribed state, Asset Delivery, reCAPTCHA or Turnstile. **Email services:** connected, used by a live form, and volume (below). |
| Thrive Quiz Builder | **Quiz types:** personality, number, percentage, right/wrong, survey. **Structure:** opt-in gate, splash page, results as a redirect, dynamic results, branching. **Questions:** image answers, multiple answers, open-ended, video or audio, answer feedback, progress bar. **Tools:** social share badge, A/B tests, skip opt-in for logged-in users (set up only). **Email service on the opt-in gate,** with volume (below). |
| Thrive Apprentice | Proposed, with its stage sign-off: video lessons, drip schedule, assessments, certificates, quizzes from Quiz Builder, course bundles, protected content, free preview lessons, custom login page (set up only), and payment and membership integrations. |

Features that could only be found by searching page content (the GDPR checkbox, where a shortcode is placed) aren't in the first catalogs.

#### Integration volume

For each connected service, each Leads and Quiz Builder site reports how much the product sent to it. Counts only, never who.

| Measure | Means |
|---|---|
| Volume | Everything the product sends to a service for the site owner: each lead, with or without an email address; each sign-up, tag or quiz result; each email sent through it, such as Asset Delivery. A lead sent with its tags is one. A lead sent to two services counts once for each. |
| Sent in each period | Per service, for each of the last 4, 12 and 26 weeks and 12 months, counted from the site's first report |
| Last used | Per service, the shortest of the same four periods that holds its last use on a live form, never a date. Kept for 12 months after a service is disconnected. |
| Sent and failed in the last 7 days | Per service, with each failure's kind: couldn't reach the service, the service rejected the sign-in, the service refused it, unknown, or the person's own reason |

* **Services counted:** every service in the product's integrations catalog: email marketing, CRM and email delivery services. Webhooks and Zapier join the catalog, so leads sent through them count too. WordPress accounts and our own notification emails aren't services, so they don't count.
* **Failed** means the send failed when it happened (for a lead, when the person submitted the form). A later manual retry doesn't change the count. "The person's own reason" (an address the service already has, or one it won't accept) counts as sent, not failed.
* Each service's errors are sorted into these kinds by the product owner. An error nobody has sorted is "unknown" and counts as failed, so a new kind of failure is never hidden. Because sites send the kind, what counts as failed can change without a plugin release.
* We keep each site's latest counts for each period, overwritten on every report, and weekly totals per service that never name a site. No per-site history.
* Apprentice's services take payments, so its volume (purchases and enrollments) is a separate decision. Thrive Architect's own lead forms count once Architect joins.

#### What we never collect

* Anything about who the customer's visitors are, including the leads they capture. Integration volume is counts only: how much each product sent to each service, never who.
* Form contents, passwords, API keys, webhook addresses
* The full plugin list
* Titles, names or any free text from the site, including custom theme names. The one exception is the optional comment a person types into the deactivation question and chooses to send (Part 7).
* Credentials for connected services. Only the service's name is recorded.

---

### Part 2: Consent

#### Two tiers

| Tier | What's shared | Who can say yes | Default |
|---|---|---|---|
| Anonymous product data | Versions, language, counts, stages, which catalog features are set up and when each was last used (as a period, never a date), and how much each connected service gets (counts only, never who), with no name, address or account | Any site admin | Off |
| Help me succeed | Adds site name, address and the connected Thrive account, and **lets our team contact you** | The **account holder** only | Off |

#### Where it's asked

During onboarding, when the customer connects their Thrive account, and as a setting in their Thrive account. Customers who connected before this ships see one dismissible invitation in Thrive Dashboard.

This is a new consent version for both tiers. Whether earlier "anonymous data" opt-ins carry over or are asked again is an open question for legal. "No thanks" is counted, with nothing attached, so we know the opt-in rate.

**See exactly what we share** lists every field for both tiers, in plain words, including feature counts, integration volume and what the deactivation question sends.

**The deactivation question is separate from both tiers.** Sending an answer is the consent for that one answer, so any site can answer, opted in or not. A site that hasn't opted in sends nothing unless the person clicks Send (Part 7).

**Update check (if approved):** every licensed site would send its product versions, PHP version, WordPress version and site language with its regular update check, so install-base numbers cover every site, not only those that opted in. Disclosed in the terms and privacy policy, counted only in totals, and never joined to opt-in data. Free WordPress.org builds are excluded.

#### Copy (draft, legal must approve)

> **Want our team's help getting results?**
>
> Share your setup progress with Thrive Themes. We'll see your site's name and address, which Thrive products you use, how far you've got with each (for example, whether your first campaign is live), and your PHP and WordPress versions. When it looks like you're stuck, our support team may email you with help.
>
> We never see your visitors or the leads you collect.
>
> [ **Yes, help me succeed** ]   [ No thanks ]
>
> You can change this anytime in Thrive Dashboard settings. [See exactly what we share]

Settings toggle label: **Help me succeed.** Helper text: *"Share your setup progress so the Thrive team can help you. We may email you when you seem stuck."*

---

### Part 3: The support console

#### Entry

* Support opens the console from the internal tools menu. It lands on **Customers**, on the product they last used, on **Today's focus**. The Product role lands on the Insights **Overview** instead.
* A **left sidebar** has two groups: **Support** (Customers) and **Product insights** (Overview, Releases, PHP, WordPress, Languages, Features, Integrations, Onboarding, Activations). Its footer holds the **Support** / **Product** role switch, a **Live** toggle that refreshes every few seconds, **Access log** and the "Demo data" label. On phones the sidebar opens from a **Menu** button.
* Customers has the same layout as every other page: breadcrumb and title, then a filter bar with **Product** first and **Copy link** on the right. The worklist's own filters (stage, health, sort, search) sit in a second filter bar inside the worklist card.
* Customers is the support view below. The Product insights pages are for product managers (Parts 5 and 6).

#### Summary

* **Hero number:** "New activations reaching First value within 30 days." The one number the whole effort exists to move.
* **Who's in the data:** sites sharing data (anonymous vs. identified), accounts support can contact, staging and local sites left out, and how many customers withdrew consent.
* **Health:** a count for each health state. Selecting one filters the list.

#### Where sites are

* One bar per stage, in stage order, all in one color. Length shows how many sites reached that stage.
* Beside each bar: share of the previous stage, how many accounts are stuck and can be contacted, and when "stuck" starts (and whether that comes from data or the default).
* Selecting a stage opens **All stuck**, filtered to that stage. Selecting it again clears the filter.
* **Show as table** shows the same numbers as a table.

#### The pilot

Shown for the pilot product only. See Part 4.

* Two progress bars, Contact and Holdout, toward the planned size.
* Until the planned size is reached: **"Too early to read"**, with the current pace and a projected finish date. If the pace means the pilot would take more than six months, it says so plainly.
* **Early numbers (don't decide on these)** is collapsed by default.

#### Worklist

**Tabs**

| Tab | Shows |
|---|---|
| Today's focus | The 15 accounts most likely to respond today, one row per account |
| All stuck | Every contactable account past the usual time for its stage, one row per account |
| All opted-in sites | Every production site whose account holder opted in |

**Filters** (one row, above the list): Stage, Health, Sort (**Priority** or **Recently active**), Search (site, address, name or email). **Clear filters** appears when any filter is set. On Today's focus, filters only narrow what's shown; they never change who is on the list.

**Columns**

| Column | Content |
|---|---|
| Priority | Score, plus the reasons behind it as small chips, for example "2× the usual time", "Admin active today", "Agency, 11 sites" |
| Site | Site name, address, account holder's name and email, and "+N more stuck sites on this account" when relevant |
| Stage | Stage number and this product's name for it, with five dots showing progress |
| Time in stage | Days, and how that compares to usual. A "+" means "at least," for customers whose earlier dates we don't time. |
| Health | Icon and label |
| Setup | PHP and WordPress versions, flagged when outdated (moves into site detail on narrower screens) |
| Pilot | **Contact**, or **Holdout: don't contact** |
| Next step | The suggested action, and when they were last contacted |

**Priority** favors customers likely to respond, not just customers at risk:

* How far past the usual time they are. This peaks around twice the usual time and fades after, because someone who stalled last week is likelier to respond than someone who stalled four months ago.
* Whether an admin was in the dashboard recently. No admin for 30+ days pushes a customer down the list.
* Agencies and customers using several Thrive products move up: one conversation helps many sites.
* Renewal date is deliberately **not** used. That would turn "help me succeed" into retention outreach, which isn't what customers agreed to.

**Actions:** selecting a row opens Site detail. **Export list** downloads the current list with account IDs and stages, never names or emails.

#### Site detail

Opens as a panel on the right. Sections, top to bottom:

1. **Header:** site name, address, account holder, plan, "Help me succeed" badge, agency badge, product.
2. **Facts:** stage, health, days in this stage (and when stuck starts), priority, and the reasons.
3. **Pilot notice:** in the contact group since a date; or **"Holdout: don't contact them first"** with "If they reach out, help them normally."
4. **Journey:** the five stages with the date each was reached, "Not yet," or "before opt-in."
5. **What's in the way:** specific blockers, for example "No email service connected," "A campaign is set to display, but no real visitor has seen it in 5 days," "PHP 8.1 stopped getting security updates at the end of 2025," "WordPress 6.8.3 is 3 versions behind 7.1." If none: "Nothing blocking that we can see."
6. **Suggested next step:** a title, why it matters, and a message to start from that's filled in with this customer's details and meant to be edited. Buttons: **Copy message**, then the contact form.
7. **Results per week:** the last 8 weeks (for Leads, new leads). If none: "No new leads in the last 8 weeks."
8. **Timeline:** milestones reached, activation and deactivation, contacts logged, pilot assignment.
9. **Site profile:** every profile field, with "Latest values only. Updated in place when they change; no history is kept."
10. **Thrive products on this site,** each with its stage and health, and **Other sites on this account.**

#### Logging a contact

| Field | Type | Required | Options |
|---|---|---|---|
| Channel | Select | Yes | Email (default), Chat, Call, Ticket reply |
| Outcome | Select | Yes | Sent (default), Replied, Call booked, No response, Not interested |
| Note | Text | No | Up to 2,000 characters. Placeholder: "Optional, e.g. sent the display rules checklist" |

Button: **Log contact.** On success: toast "Contact logged," and the entry appears at the top of the timeline.

#### States

| State | What the user sees |
|---|---|
| Loading | The current view stays on screen, slightly faded, until the new data arrives. No spinners, no layout jump. |
| Empty list | "Nobody is stuck right now. Every contactable account is within the usual time for its stage." |
| No filter matches | "No sites match these filters. Try a different stage or health, or clear the filters." with **Clear filters** |
| No results chart | "No new leads in the last 8 weeks." |
| Server unreachable | Error toast: "Can't reach the server," and the last view stays on screen |
| Contact logged | Toast: "Contact logged" |
| Message copied | Toast: "Message copied" |
| Export | Toast: "Exported. The file has account IDs and stages, no contact details." |

#### Error messages

| When | Message |
|---|---|
| Logging contact for a holdout account | "This account is in the pilot holdout. Help them if they reach out, but don't contact them first." |
| The account holder didn't opt in | "The account holder hasn't agreed to be contacted." |
| Product role tries to log contact | "Only the support role can log outreach." |
| Channel or outcome missing | "Pick a channel and an outcome." |
| Note too long | "Keep the note under 2,000 characters." |

#### Permissions and access

| Role | Sees | Can |
|---|---|---|
| Support | Names, emails, site addresses | Everything: log contacts, export, view the access log |
| Product | Pseudonymous site IDs and account IDs only, the same as Metabase. A note explains this. Search is off. | Read everything else, including Insights and Activations; can't log contacts |

* Every look at a customer's details and every export goes into the **Access log**, once per person, per site, per 30 minutes.
* Customers who withdraw consent disappear from the console. Only a count remains.

#### Micro-interactions

* Hovering a funnel bar or a week's result shows its exact numbers. Every number in a tooltip is also on the page somewhere.
* With **Live** on, a row that moves up a stage briefly highlights, with a toast: "Lumen Pottery moved to 3. First campaign live."
* Keyboard: **/** focuses search, **Enter** opens a row, **Esc** closes the panel or the access log.

#### Mobile and smaller screens

The console works on a laptop first. On narrower screens the summary stacks, the Setup column moves into Site detail, and the list scrolls sideways inside its card rather than the whole page.

---

### Part 4: The pilot

The pilot answers one question before we invest in outreach at scale: does contacting stuck customers actually move them forward?

| | |
|---|---|
| Product and stage | Thrive Leads, Live to First value |
| Who's randomized | Accounts (so an agency's sites never end up in both groups) |
| When | The first time an account appears in Today's focus at that stage |
| Split | 50/50, Contact or Holdout |
| Measured from | The moment of assignment, for both groups, whether or not the contact happened |
| Result | Share that reached First value within 30 days |
| Size | About 250 accounts per group, to detect a jump from 15% to 25% |
| Read | Once, at the planned size |

Holdout accounts still get full support when they reach out. Only proactive outreach is withheld.

---

### Part 5: Product insights

For product managers: what the install base runs and what it uses. Totals only. No one, in any role, sees a single site here.

Phase 1 builds these views as Metabase dashboards on pre-built tables. A custom page in the console comes later, only if product managers use the views every week. The demo console shows the layout either way.

The design follows one pattern: an Overview, then a page per topic, then detail on demand. The principles behind each choice, with their lecture sources, come from a set of HCI lectures, summarized in an internal brief.

#### Page layout (the same on every page)

1. **Breadcrumb, title and purpose:** "Insights / PHP", then "PHP", then one line on what the page answers.
2. **Filter bar, in one row:** **Product** first, then **Segment** or the page's own choice (for example **Break down by**), then **Period** on Features, Integrations and Activations. **Copy link** and **Export table** sit on the right.
3. **The sample line, always visible:** "Based on about 410 opted-in production sites. Opted-in sites run newer PHP and update faster than the rest, so read these as a best case." **Who's in the data** expands the consent funnel behind it.
4. **Tabs,** when the topic asks more than one question.
5. **Cards,** each titled with the question it answers.

* **Product scope follows you.** Choosing a product anywhere sets it for every page. A page that can't show **All products** uses the last single product and says so: "Showing Thrive Leads. This page is per product."
* **Every view has its own link,** with product, segment, tab, sort and other choices in it. **Copy link** confirms with "Link copied." A shared link always opens exactly what it shows, whatever the reader last chose.
* **"How is this counted?"** A small **?** next to every measure opens its definition in place, from one glossary, so a term means the same thing everywhere. Esc closes it.
* **Export table** downloads the page's main table as CSV, exactly as shown (rounded, small groups already hidden), and confirms "Exported 12 rows."

#### The Period control

Features, Integrations and Activations share one **Period** control.

| | |
|---|---|
| Options | **Last 4 weeks, Last 12 weeks, Last 26 weeks, Last 12 months.** No custom range. |
| Weeks | Complete weeks, Monday to Sunday, ending last Sunday; refreshed each Wednesday. The weeks covered show under the control: "Aug 31 to Nov 22." |
| Default | The period the page's Overview card uses, so a number never changes on the way in: Features **Last 4 weeks**, Integrations **Last 12 months**, Activations **Last 12 weeks** |
| Links | The period is part of the link. A service's or feature's page keeps it, and **← Back** restores it. It never carries from one page to another. |
| Too little data | A period with no data at all is disabled, with the reason: "Last 12 months (Counted for 26 weeks so far)." A measure with less data than the period says how much it covers: "Volume counted for 4 months so far." |

* **Every column header and tile names its time:** "Set up now," "In use, last 12 weeks," "Sites where it's failing, last week," "Retirement check, 12 months." What doesn't follow the period says "now," "last week" or "12 months," and the Overview cards name theirs too ("the most used feature in the last 4 weeks," "on a live form now").
* **Longer periods aren't a trend.** They add sites that used something less recently, so they only grow. "How is this counted?" on **Period** says so.

**Rationale:** fixed periods nest (4 inside 12 inside 26 inside 52), so the smallest difference between two is 8 weeks. Two overlapping custom ranges, such as Jan 1 to Mar 31 and Jan 1 to Mar 24, subtract to one week, which can be a group of fewer than 10 sites. Metabase is locked to the same periods.
* **Rows that open something** highlight on hover and are clickable across their whole width. Rows that open nothing don't highlight.
* **A disabled control says why,** under the control: "Segments are per product.", "By product always shows every product."

#### The sample line and Who's in the data

* How many active production sites the numbers come from, and the skew warning above, on every page.
* **Who's in the data** adds the share that chose Help me succeed and the consent answers: asked, product data only, Help me succeed, no thanks. Once the update-check census exists, it shows the census coverage too.

#### Segment

* A select, default "All active sites," available on per-product pages only. One segment at a time, grouped: release ("On 11.5"), PHP ("PHP 8.3"), site language, dashboard language, theme, started ("Started in the last 90 days", "Started earlier"). A segment only appears once it has at least 50 active sites.
* **A segment narrows the lists only:** release versions, PHP and WordPress versions, features and integrations. Adoption curves, the release check, the "what if" check, By product, end-of-life dates and every detail page always cover all active sites. On those, the segment control is disabled with that reason.

#### Overview

The Insights home, for all products, each site counted once.

* **Needs attention:** at most three callouts, only for things that are dated or that changed. Each links to its evidence with **See why →**.
  1. A Leads or Quiz Builder service was failing on 10 or more sites last week, at least twice the usual: "Mailchimp is failing on about 10 Thrive Leads sites (usually none). Most often: the service rejected the sign-in." At most one such callout, for the service furthest above its usual, with "1 other service is failing too" when more qualify. It comes first, because customers lose leads for as long as it lasts.
  2. A PHP version loses security fixes within 60 days: "PHP 8.2 loses security fixes on Dec 31, 2026. Sites on unsupported PHP go from 19% to 44%."
  3. A product's newest release is more than 10 points behind the previous release's share at the same age: "Thrive Quiz Builder 11.4 is on 46% of sites 9 days after release. 11.3 was on 57% at the same age."
  4. A product's deactivation rate over the last 4 weeks is above its 26-week rate, and the two ranges don't overlap.

  When none apply: "All clear. Nothing changed that needs a decision this week." Standing facts (a poorly translated language, a rarely used integration) live on their own pages, not here.
* **One card per topic,** two across on desktop, in this order: Releases, PHP, WordPress, Languages, Features, Integrations, Activations, Onboarding, Themes and plugins. Each card has **one headline number** with its label, **three rows**, and **View all →** to the topic page.

| Card | Question | Headline |
|---|---|---|
| Releases | Are sites on the latest release? | "59% on the latest release (Thrive Leads 11.5)," then one row per product |
| PHP | How many sites run PHP without security fixes? | "19% on PHP with no security fixes," then the top three versions |
| WordPress | How old are the WordPress versions sites run? | "13% on a WordPress release older than a year" |
| Languages | Which languages do people use? | "25% use a dashboard language other than English," with translation gaps marked |
| Features | Which features do sites use? | "29% of Thrive Leads sites use Popup, the most used feature" |
| Integrations | Which services do sites connect? | "15% of Thrive Leads sites use Mailchimp on a live form, the most used email service" |
| Activations | Are people switching our plugins off? | The 4-week deactivation rate, with the 26-week rate for comparison |
| Onboarding | Do new sites reach First value? | The share of new sites reaching First value within 30 days, per product |
| Themes and plugins | What else is on these sites? | The share on Thrive Theme Builder. No detail page: the lists are short and fixed. |

* The Features and Integrations cards have their own **Product** dropdown inside the card, because features don't add up across products. Switching it changes only that card.

![Overview](screenshots/04-insights-overview.jpg)

#### Releases (per product)

Tabs: **Versions**, **Adoption**, **Release check**.

* **Versions:** tiles for the share on the latest release, active sites and auto-updates on. Then one bar per release, newest first, each marked "Latest" or "2 behind," with its release date. Patch releases count toward their release (11.4.1 is 11.4).
* **Adoption:**
  * a line per recent release (up to three), showing the share of active sites on that release or newer, by weeks since it shipped; labeled at the line ends, with **Chart** / **Table**; the last point is today;
  * **How long does a release take to reach a quarter, half and three quarters of sites?** A table of release, release date, age, and weeks to reach 25%, 50% and 75% ("Not yet" when it hasn't).
* **Release check:** "Did a release hurt anyone?" A smoke alarm, not proof.
  * It covers sites that updated in the first days after each release, with the same number of days for every release compared, followed for 14 days.
  * Columns: deactivated (not counting reactivations within 48 hours), went quiet, and moved back to an older release, each with a range.
  * Releases too new to compare are left out, and the note says so.

![Releases: how fast new releases are adopted](screenshots/05-releases-adoption.jpg)

#### PHP and WordPress (all products or one)

The same three tabs on both pages, so they work alike: **Versions**, **What if we raise the minimum?**, **By product**.

* **Versions:**
  * **PHP:** one bar per version, newest first, each with php.net's status as icon and label (Active support, Security fixes only, End of life). Tiles show the share on PHP with no security fixes, today's minimum (8.1) and the sites in view. A callout names the next end of life: "PHP 8.2 loses security fixes on Dec 31, 2026. Sites on unsupported PHP go from 19% to 44%," linking to the "What if" tab.
  * **WordPress:** one bar per version, newest first, with the latest marked, and the share on a release older than a year.
* **What if we raise the minimum?** The same tool on both pages:
  * **Minimum PHP** and **Minimum WordPress** selects, with today's minimum labeled;
  * the share and approximate number of active sites that would stop getting updates;
  * their share of visitor views, in words ("about the same as their share of sites");
  * the number of sites across all products, and how many Help me succeed accounts we could tell in advance;
  * the note that every pair is worked out ahead of time.
* **By product:** one bar chart per product, side by side, on the same scale (small multiples). The product filter is disabled here: "By product always shows every product."

![PHP: versions, support status and the next end of life](screenshots/06-php-versions.jpg)
![What if we raise the minimum?](screenshots/07-php-whatif.jpg)
![WordPress by product, on one scale](screenshots/08-wordpress-by-product.jpg)

#### Languages (all products or one)

* **Which languages do sites use, and are they translated?** One sortable table: language, share as the **dashboard language** (what our screens must speak), share as the **site language** (what visitors see), **strings translated** for the chosen product, and a **Translation gap** marker. With All products, the strings column says "Pick a product to see strings translated."
* **Translation gap:** a language is the dashboard language on 2% or more of sites, and under 80% of the product's strings are translated.
* Each language opens its own page:
  * **Which products have sites using Spanish?** As the dashboard language and as the site language, per product, on one scale;
  * **How often do the two languages differ?** The share of sites where they differ, with the most common pairs;
  * **How much of each product is translated into Spanish?** Strings translated per product, with the date of the last update.
  * **← All languages** goes back with the same product and sort.
* Strings translated comes from our translation files, not from sites. It measures coverage, not quality.

![Languages](screenshots/09-languages.jpg)
![A language's own page](screenshots/10-language-detail.jpg)

#### Features (per product)

* **Product** first, then Segment, **Period** (opens on **Last 4 weeks**) and a **Search features** box.
* The in-use rule in one line, for the period: "In use means: set up on a form that real visitors saw in the last 28 days" (or "...in the last 26 weeks"). "Set up is always now."
* One sortable table per catalog group (Form types, Triggers, Tools), with these columns:
  * feature;
  * **set up now** (share and about how many sites);
  * **in use, last 4 weeks** (the period): set up now, with real visitor activity in the period. A site that has removed the feature since doesn't count;
  * in use of those set up;
  * a small bar where the light part is set up and the dark part is in use.
* Every catalog entry is listed by name. "None" means nobody uses it, "fewer than 10" means a small group, and "set up only" marks features with no in-use measure.
* Each feature opens its own page:
  * tiles for set up now, and in use and in use of those set up for the period;
  * the cards below the tiles stay "now" (set up now, in use in the last 28 days), whatever the period, and say so;
  * **How many does each site set up?** Items per site, in bands (1, 2 to 4, 5 or more);
  * **What is it used alongside?** The three features most often set up on the same sites;
  * **How do newer and older sites compare?** Sites activated in the last 90 days against sites 91 to 365 days old, as context only, with "Older sites have had longer to set things up";
  * **← Back to Features** restores the product, segment, period and search.

![Features](screenshots/11-features.jpg)
![A feature's own page](screenshots/12-feature-detail.jpg)

#### Integrations (per product)

* A summary above the table: "5 services cover 80% of live use. ActiveCampaign has the largest share of volume we can show (24%). 1 is a candidate to retire," naming them. A hidden share might be larger, so the words say "we can show." The volume leader follows the period: over the last 4 weeks it's Mailchimp.
* **Period** sits after Segment and opens on **Last 12 months**, the retirement check's window.
* **Which email services do sites use?** One sortable table of every catalog entry, by name:
  * connected now;
  * used by a live form now;
  * **used on a live form in the period** ("Used by a live form, last 12 months"), including services a site has disconnected since;
  * **share of volume** in the period: of everything the product sent to services, the share sent to this one (Leads and Quiz Builder);
  * **sites where it's failing, last week:** sites where more than half of what the product sent to it failed, as "None," "fewer than 10" or "about 15";
  * relied on alone now (the only service a site uses on a live form);
  * the retirement check, always over 12 months.

  The default sort is used by a live form, highest first: how many sites use a service, not how much they send, because a few big sites can carry most of the volume. The two read best together. Many sites and high volume is a core service. Few sites and high volume is a few big customers, so talk to them before changing anything. Sorting the other way lists the least used first.
* Choosing a segment hides the two volume columns, with the reason: they always cover all active sites.
* Apprentice shows payment and membership services, without the volume columns: "Apprentice doesn't count volume yet. Its services take payments."
* Each integration opens its own page:
  * tiles for the same measures, plus used of those connected; the period tiles follow the period. Under the share of volume: "Its 10 largest sites send about 89% of it," when at least 20 sites send to it;
  * the cards below the tiles keep their own time: "Is it working?" is last week and the 12 weeks before, the retirement check is 12 months, and the others are now;
  * **Is it working?** "Last week, it was failing on about 10 sites. Usually none." When 10 or more sites are failing, the most common kind: "Most often: the service rejected the sign-in." Below it, the last 12 weeks as a strip of weekly counts, with weeks of 10 or more highlighted. Counts under 10 can't be drawn, so there's no chart;
  * **Is it a candidate to retire?** (below);
  * **Which products use it?** Each product whose catalog has it;
  * **What is it used alongside?** The services sites use with it;
  * newer vs older sites, as context.

![Integrations](screenshots/13-integrations.jpg)
![Is it working? on an integration's own page](screenshots/20-integration-working.jpg)

#### The retirement check

For integrations only in this iteration. A service is **a candidate to retire** only when all three hold:

1. used on a live form in the last 12 months by under 2% of active sites;
2. under 2% of the product's volume in the last 12 months went to it. Until volume has been counted for 12 months, it uses what there is, and the verdict says how many months: "Volume counted for 4 months so far." Under 3 months it shows **Too soon to know**, and the service can't be a candidate yet. "Doesn't apply" for Apprentice;
3. relied on alone by fewer than 10 sites.

* Each criterion shows **Met**, **Not met**, **Too soon to know** or **Doesn't apply**, with an icon and a label, never color alone.
* **Volume protects big customers.** A service on very few sites that carries a real share of the volume, such as a few large stores, is "Not a candidate." Criterion 2 shows Met or Not met even when fewer than 10 sites use the service: it's one yes or no, never a number, and it's the only way the check can protect them.
* The verdict is **"A candidate to retire."** or **"Not a candidate."**, with the sample beside it: "Based on opted-in sites, about 40% of those asked."
* **Who would be affected:** "About 25 sites used it in the last 12 months. About 10 Help me succeed accounts could be told in advance." "None" and "fewer than 10" where the numbers are small.
* **What usage cannot see:** "Usage data can't see partner contracts, support load or the agencies that would leave."
* **Check these before deciding:**
  * support tickets about it in the last 12 months;
  * partner or contract terms;
  * a migration path to another service;
  * how much notice the affected accounts get.
* The page never says "safe to discontinue."
* "Used in the last 12 months" is reported by each site about itself, so it catches seasonal services and sites that cleared their reports, which a 28-day window would miss.

![The retirement check: Klaviyo is on fewer than 10 sites but carries over 2% of the volume, so it isn't a candidate](screenshots/14-integration-retirement.jpg)

#### Onboarding (per product)

* **Where does onboarding fail, and for whom?** The overall line: "26% (21 to 33%) of about 225 new activations reached First value within 30 days."
* **Break down by** (in the filter bar): release at activation, PHP at activation, site language, theme, page builder, activation month.
* The table has these columns:
  * group;
  * new activations;
  * the rate with its range;
  * **Compared with the rest**, which shows **Higher than the rest** or **Lower than the rest** only when the difference holds up after allowing for every comparison on the page.
* Groups with fewer than 100 activations say "Not enough data yet."

![Onboarding](screenshots/15-onboarding.jpg)

#### Privacy rules

1. **Counts and shares:** counts are rounded to the nearest 5, shares to whole percent.
2. **Small groups:** any group under 10 sites shows as "fewer than 10." In a breakdown it folds into "Other," along with the next smallest group, so it can't be worked out by subtraction.
3. **Catalog lists aren't folded.** Every feature and integration is listed by name, with "None" for nobody and "fewer than 10" for a small group. Sites can use several at once, so no hidden entry can be worked out from a total.
4. **All products counts each site once, from opted-in sites only.** Where the sites behind a value that run more than one product number 1 to 9, the all-products value is hidden, so it can't be subtracted from the per-product values.
5. **Detail pages cover all active sites only;** the segment control is disabled there.
6. **Used alongside** shows a pair only when at least 10 sites have both and at least 10 have one without the other. **Newer vs older** shows both sides or neither.
7. **The "what if" results** are worked out ahead of time for every pair of minimums; nothing is added up on the screen.
8. **One segment at a time,** and only segments of 50 or more sites.
9. **Rates** need 100 in the group and always show a range.
10. **Accounts we could tell** is a rounded count ("None," "fewer than 10," or "about 10"), never names.
11. **Metabase** reads the same pre-built tables, with the same rules.
12. **Volume is never shown as a count.** Shares are whole percents with no range, and failures are counted in sites, rounded to 5, so nothing on screen gives a site's volume away.
13. **A share of volume needs 10 sending sites and no one site sending more than half.** Otherwise it shows "fewer than 10" or "Hidden," and the concentration line goes too.
14. **Hidden shares can't be worked out by subtraction.** The shares add up to 100%, so the hidden ones together must pass the same two tests. If they don't, the next smallest share is hidden too. Hidden and "fewer than 10" cells sort below every shown share.
15. **Segments hide the volume columns,** and the concentration line needs 20 sending sites, so the 10 largest are never all of them.
16. **Fixed, nested periods only.** No custom date range, in the console or in Metabase.
17. **A share of volume hidden in any period is hidden in every period,** so switching periods can't show when one site dominated. The hidden shares together pass rule 14 in each period.
18. **Last used is a period, never a date,** and every other rule applies to each period on its own.
19. **Accepted exceptions,** written down rather than hidden: a count in one period minus the same count in a shorter one can be 1 to 9 sites, as "connected" minus "used by a live form" already can; and each site's four volume counts, never shown, could be subtracted into coarse bands. Both join the legal question.

#### States

| State | What the user sees |
|---|---|
| Loading | Only the part that's changing fades while the new numbers arrive; the page never goes blank |
| Group too small | "fewer than 10" in place of the number; no bar |
| Nobody uses it | "None" |
| Rate not ready | "Not enough data yet" |
| Every reason or name under 10 | "Not enough answers yet," with the threshold |
| Nothing needs attention | "All clear. Nothing changed that needs a decision this week." |
| No release old enough for the release check | "No release is old enough to compare yet." |
| Nothing to export | **Export table** is disabled, with "There is nothing to export yet." |
| Server unreachable | Error toast with **Try again**; the last view stays on screen |

#### Error messages

| When | Message |
|---|---|
| A segment link points to a segment that's too small or gone | "That segment isn't available. Segments need at least 50 active sites." The page drops the segment and shows all active sites. |
| A link names a feature, integration or language that doesn't exist | "Feature not found," "Integration not found" or "No page for this language," with a link back to the list |
| A link names a page that doesn't exist | "Page not found," with a link to the Overview |

#### Permissions

Support and Product see the same Insights, because nothing in it identifies anyone. It isn't written to the access log, which records looks at personal data.

#### Micro-interactions

* Hovering a bar shows its share and approximate count; every number in a tooltip is also on the page.
* The adoption chart has a crosshair that lists each release's share at that week.
* Changing a filter keeps the page in place, keeps focus where it was, and updates the link.
* Sorting keeps focus on the heading that was selected, so it works from the keyboard.
* Tabs move with the arrow keys.

#### Mobile and smaller screens

* The sidebar becomes a **Menu** button; cards stack in one column; tiles go two across.
* Bar rows put the label and value on one line and the bar underneath.
* Wide tables scroll sideways inside their card, never the page. No page scrolls sideways at 375px.
* Dark mode is designed, not inverted: the same layout with its own colors, and the chart colors chosen for a dark surface.

![The Overview on a phone, in dark mode](screenshots/18-overview-phone-dark.jpg)

### Part 6: Activations and deactivations

For product managers: how many sites switch each product on and off, week by week, how products compare, and why people deactivate. Totals only, like Insights.

Phase 1 builds these views as Metabase dashboards on pre-built tables, the same as Insights. The demo console shows the layout.

#### Entry

* **Activations** in the sidebar, under Product insights.
* Its **Product** picker includes **All products**, and the period is part of the link.
* It opens on All products and the last 12 weeks, and remembers the last choice. The Overview card's link opens it on the last 4 weeks, the card's own period.

#### Controls

| Control | Type | Default | Options |
|---|---|---|---|
| Product | Select | All products | All products, then each tracked product |
| Period | Select (the shared Period control) | Last 12 weeks | Last 4 weeks, Last 12 weeks, Last 26 weeks, Last 12 months (complete weeks), with the weeks covered underneath |
| Show as | Segmented control, on the chart | Chart | Chart, Table |
| When | Segmented control, on the reasons | Any time | Any time, First week, Later |
| Reason | Select, on the comments | All reasons | All reasons, then the eleven reasons |

The periods are fixed, so every table on this page is worked out in advance.

#### Coverage

The first card says where the numbers come from, in plain words:

* **Counts** come from opted-in production sites that had the product on when the period began. Local and staging sites are left out.
* **Reasons** come from everyone who answered the deactivation question, opted in or not, with the share from opted-in sites.
* Weeks run Monday to Sunday and are written each Wednesday, once a switch-off has stayed off for 48 hours.

#### Definitions

| Term | Means |
|---|---|
| Activated | Switched on in the week, on a site that hadn't had it on in the 48 hours before. Activated = first seen + came back. |
| First seen | The first activation we've seen of this product on this site. A reinstall that wiped its settings counts again. |
| Came back | Activated again after being off for more than 48 hours |
| Deactivated | Switched off, and still off 48 hours later. Updates don't count. |
| Net change | Activated minus deactivated. Active sites also change when sites opt in or out, so this isn't the change in active sites. |
| 4-week deactivation rate | Each week, switch-offs by sites that were active at the start of that week, as a share of those sites; averaged over the period and multiplied by 4 |
| Off within 7 days, Off within 30 days | Of the first-seen activations in the period, the share switched off within 7 (or 30) days. Activations too recent to know are left out. |
| Answered | On opted-in sites, answers as a share of the times the question was shown |

#### Headline numbers

Six tiles for the chosen product and period:

| Tile | Value | Note under it |
|---|---|---|
| Activated | Count | "1,040 first seen, 340 came back" |
| Deactivated | Count | "Still off 48 hours later" |
| Net change | Signed count, for example +475 | "Activated minus deactivated" |
| 4-week deactivation rate | Rate | "95% range 4.0 to 4.6%" |
| Off within 7 days | Rate | "Of first-seen activations. 30 days: 18%" |
| Answered the question | Share | "Of about 785 times it was shown on opted-in sites" |

#### Week by week

* **Chart:** one column per week, activations above the line and deactivations below, on one scale. Labeled "Activated" and "Deactivated" at the right, with a legend above.
* **Releases:** with one product chosen, a dashed line marks each release (11.4, not 11.4.1) where it shipped. With All products, the subtitle says "Pick one product to see its releases."
* **Hover:** the week's activations (first seen and came back), deactivations, net change, and any release that week.
* **Table:** week, activated, first seen, came back, deactivated, net change.

![Activations: coverage, headline numbers and the week-by-week chart](screenshots/16-activations.jpg)

#### Compare products

Every product in one table, whatever the Product picker says, with an **All products** row at the bottom.

| Column | Shows |
|---|---|
| Product | The name. Selecting it shows that product across the page; selecting it again goes back to All products. |
| Active at start | Count |
| Activated | Count, with "first seen" under it |
| Deactivated | Count |
| Net change | Signed count |
| 4-week deactivation rate | Rate, with its range under it |
| Off within 7 days | Rate, with its range |
| Off within 30 days | Rate, with its range, or "Too soon to know" for short periods |
| Top reason (not counting temporary) | The reason, with its share of answers |
| Answered the question | Share |

* **Sorting:** select any column heading. The first click sorts numbers highest first and names A to Z; the next click reverses. Empty cells always sort last. The heading shows the direction.
* The chosen product's row is highlighted.
* **Read the rates, not the counts.** Products differ in size, so the table leads with rates and their ranges.

#### Why they deactivate

* Bars for each reason, as a share of the answers that weren't "It's temporary." The subtitle gives the number of answers and the share that said temporary.
* **When:** Any time, First week (within 7 days of activating), or Later.
* **Show as table:** for All products, one column per product; for one product, one column each for Any time, First week and Later. A reason folded into "Other reasons" in a column shows "in Other."
* A note under the bars: "People answer when they click Deactivate, so reasons include some switch-offs that were undone within 48 hours and never counted as deactivations."
* **See the question** opens the question as people see it.

#### Clashes named and Switching to

* Two small bar lists: which theme or plugin people named for "It clashes with my theme or another plugin," and which tool for "I'm switching to another tool."
* The subtitle gives the share of people who picked that reason and named one.
* Names under 10 fold into "Something else."

#### What people wrote

* The five newest comments for the chosen product, period, reason and When filter, newest first.
* Each shows the comment, then the product and release, the reason, "First week" if it applies, and the week ("Week of Nov 9"). Nothing else.
* Identical comments for the same product show once.
* **Remove:** for a comment that still has personal details. One click hides it at once and shows a toast, "Comment removed," with **Undo** for 10 seconds. Only then is it deleted for everyone, along with any identical copy for that product, and written to the access log. Leaving the page before the 10 seconds end sends the removal right away. Undo brings it back: "Comment restored." This replaces a confirmation step, because routine confirmations get clicked through, while undo lets people recover.
* Under the list: "Cleaned of emails, links, phone numbers and license keys when they arrive, and deleted after 12 months. If one still has personal details, remove it."

![Activations: every product side by side, why people deactivate, and what they wrote](screenshots/17-activations-compare-reasons.jpg)

#### Privacy rules

The Insights rules apply, plus:

1. **Reasons** under 10 answers fold into "Other reasons" with the next smallest. Named themes, plugins and tools under 10 fold into "Something else."
2. **Rates** are worked out from rounded counts. They need 100 sites, always show a range, and show one decimal place only for groups of 1,000 sites or more.
3. **Comments** only show when the current filter has at least 10 answers, with the product, release, reason and week only.
4. **Answers** carry no site address, install ID, account, IP address or time of day, so they can't be matched to a site.

#### States

| State | What the user sees |
|---|---|
| Loading | The page stays on screen, slightly faded, until the new numbers arrive |
| A week under 10 | "fewer than 10" in the table and tooltip; no column |
| Rate not ready | "Not enough data yet," or "Too soon to know" when the activations are too recent |
| Every reason under 10 | "Not enough answers yet. Each reason needs 10 answers to show, and at least one has to." |
| Comments filter under 10 answers | "Not enough answers yet. Comments only show once this filter has 10 answers." |
| No comments for the filter | "No comments for this reason yet." |
| Server unreachable | Error toast; the last view stays on screen |

#### Error messages

| When | Message |
|---|---|
| A link asks for a period that isn't offered | "The period is 4, 12 or 26 weeks, or 12 months." |
| A saved choice names a product that no longer exists | No message; the page falls back to All products |
| Someone removes a comment that's already gone | "That comment has already been removed." |

#### Permissions

Support and Product see the same page. Both can remove a comment, and every removal is written to the access log. Whether both roles should read comments is an open question.

#### Micro-interactions

* Hovering a week highlights it and shows its tooltip; every number in a tooltip is also in the table view.
* Sorting keeps focus on the heading that was selected, so it works from the keyboard.
* Changing the product or period keeps the page in place and refreshes the numbers.

#### Mobile and smaller screens

* Tiles go two across; cards stack in one column.
* The chart redraws at the screen's width and drops the side labels; the legend stays.
* The comparison table scrolls sideways inside its card.

### Part 7: The deactivation question

Shown in WordPress when someone clicks **Deactivate** on a Thrive product's row on the Plugins screen. It's optional, and one choice only.

#### When it's shown, and when it isn't

* **Never for:** bulk deactivation, WP-CLI, or another plugin switching the product off.
* **Never on:** local and staging sites.
* **At most once a month per site,** across all Thrive products. If the site answered or skipped in the last 30 days, the product deactivates straight away. After "It's temporary," it's asked again next time.
* **If the question can't load,** the product deactivates straight away.

#### The question

* **Title:** "Quick question before Thrive Leads turns off" (the product's name).
* **Lead:** "Why are you deactivating it? It's optional, and it helps us fix the right things."
* **Reasons,** as radio buttons. "It's temporary" is always first and "Something else" always last. The nine between them are shown in a random order for each person, so no reason wins by being near the top.

| # | Reason | Follow-up |
|---|---|---|
| 1 | It's temporary. I'm troubleshooting or testing something. | None, and no comment box |
| 2 | I couldn't get it working. | |
| 3 | It's too hard to use. | |
| 4 | It stopped working after an update. | |
| 5 | It clashes with my theme or another plugin. | "Which one? (optional)": Divi, Elementor, Astra, GeneratePress, Kadence, WP Rocket, LiteSpeed Cache, Autoptimize, WooCommerce, Another Thrive product, Something else |
| 6 | It slowed my site down. | |
| 7 | It's missing something I need. | |
| 8 | I'm switching to another tool. | "Which one? (optional)", from a fixed list per product. Thrive Leads: OptinMonster, ConvertBox, Bloom, Convert Pro, Elementor popups, Popup Maker, My email service's own forms, Something else. |
| 9 | It's too expensive, or my license ended. | |
| 10 | I don't need it anymore. The project or site is finished. | |
| 11 | Something else. | |

* **Comment,** optional, up to 500 characters, with a counter. The label is "What happened? (optional)" for reasons 2 to 6, "What do you need? (optional)" for reason 7, and "Tell us more (optional)" otherwise. Placeholder: "Please don't include names, links or contact details."
* **Help me succeed sites only,** for the five problem reasons (2 to 6): an unticked checkbox, "Ask Thrive support to contact me about this," with "We'll reply to your Thrive account's email. The ticket includes this site's address, the product and release, and your answer. Nothing else."
* **The privacy line** under the form depends on the site:

| Site | Line |
|---|---|
| Not opted in | "We get your answer, the product version, and whether you've had it for less than a week. Not your site address or account. Nothing is sent if you skip." |
| Shares product data | The same, ending "This site shares product data, so if you skip, we count the skip with the product version only." |
| Help me succeed | "Your account is on Help me succeed, so this answer is added to your site's record and our support team can see it." |

![The deactivation question, on a Help me succeed site](screenshots/19-deactivation-question.jpg)

#### Actions

| Action | What happens |
|---|---|
| **Skip and deactivate** | Deactivates. On opted-in sites, a skip is counted with the product and release only. Same size and style as Send, so nobody is pushed into answering. |
| **Send and deactivate** | Enabled once a reason is picked. Deactivates, and sends the answer in the background. |
| × , Esc, or a click outside | Cancels. The product stays on. |

#### What's sent

* **Sent:** the product and release (two numbers), the reason, the optional follow-up, the comment, whether it's within 7 days of activating, and whether the site is opted in (yes or no).
* **Not sent:** the site address, install ID, account, IP address or time of day. Answers are stored by week.
* **The deactivation event itself carries no reason.** On Help me succeed sites the answer is added to the site's timeline as its own entry ("Answered the deactivation question: …").
* **Comments are cleaned when they arrive:** emails, links, phone numbers, long numbers and license keys are removed. They're kept for 12 months, then deleted; the totals stay.
* Shown in the WordPress admin's language, like the rest of the product.

#### Accessibility

* Focus moves to the first reason when the question opens, stays inside it while it's open, and goes back to the Deactivate link if it's cancelled.
* Every control works from the keyboard. The follow-up appears right under the reason it belongs to.

## Validation & Edge Cases

### ⚠️ Owners testing their own product

When the site owner previews their own campaign while logged in:
→ It doesn't count as Live.

When the owner tests their own form while logged out:
→ It counts as one person. First value needs two different people.

**Rationale:**
Almost everyone tests their own setup. Counting it would make First value meaningless.

### ⚠️ Existing customers who opt in

When a site that's been using the product for a while opts in:
→ It reports where it already is, marked "before opt-in." Those dates show in the journey but are never used to work out how long stages usually take.

When a site opts in within a day of activating, with nothing built yet:
→ It counts as a new activation, with its real date.

**Rationale:**
Consent is always asked after activation. Without the second rule, no new activation would ever be timed.

### ⚠️ The same milestone reported twice

When a site sends a milestone it already sent (a retry, a reinstall, a restored backup):
→ Nothing changes. The site keeps its first date, and the timeline shows it once.

**Rationale:**
"First" has to mean first, even when the site itself has forgotten.

### ⚠️ Staging and cloned sites

When a site is copied to a new address (a staging copy, a migration):
→ The copy is treated as a new site.

When a site is marked or looks like staging or local:
→ It's left out of every number and every list.

**Rationale:**
A staging copy shouldn't claim the real site's first conversion.

### ⚠️ PHP or WordPress changes

When a site upgrades PHP or WordPress:
→ The profile shows the new version within a day (right away for WordPress updates). The old value is overwritten, not kept.

**Rationale:**
What the team needs is what the customer is running now. History was considered and left out on purpose; see Open Questions.

### ⚠️ Consent withdrawn

When a customer turns off "Help me succeed":
→ Collection stops immediately, their identified data is deleted, and they disappear from the console. Only a count of withdrawals remains.

### ⚠️ Agencies and many-site accounts

When one account has many sites:
→ The list shows one row per account, with "+N more stuck sites on this account." The account holder is who gets contacted, not the agency's clients.

### ⚠️ Holdout accounts

When support opens a holdout account:
→ No ready-to-send message is shown, and **Log contact** is disabled with "Holdout accounts are not contacted first."

When a holdout customer writes in:
→ Support helps them normally.

**Rationale:**
Copying a ready message is the easiest way to contaminate the experiment by accident.

### ⚠️ Duplicated, imported and draft campaigns

When a campaign is duplicated, imported from a template, or never published:
→ It still counts as Built. All three are real first-time use of the campaign builder.

### ⚠️ Quiet, low-traffic sites

When a site gets so little traffic that its scheduled tasks rarely run:
→ Admin visits to the dashboard also trigger sending, and every weekly check-in repeats the milestones reached, so a lost one is recovered.

### ⚠️ Wrong clocks

When a site's clock is far off:
→ We also record when we received each event, and flag big gaps as a data-quality issue rather than dropping the event.

### ⚠️ Small groups in Insights

When a group has fewer than 10 sites, in any view, after the segment is chosen:
→ It shows as "fewer than 10," and in a breakdown it folds into "Other" with the next smallest group.

When the "what if" check would describe fewer than 10 sites:
→ It says "Fewer than 10 active sites," with no share.

**Rationale:**
Combining small numbers is how one site becomes visible. Rounding to 5 also stops the "what if" check from revealing a hidden group when the threshold moves by one version.

### ⚠️ Opted-in sites aren't the whole install base

When install-base numbers come only from opted-in sites:
→ The coverage note says so on every view, and the "what if" check notes that it understates old PHP.

**Rationale:**
Old PHP looks about half as common in WooCommerce's opt-in data as across all WordPress sites. A minimum PHP set from opt-in data alone strands more customers than the chart shows.

### ⚠️ A site in both tiers

When a site moves from anonymous to Help me succeed, or back:
→ Its old ID is retired, so it's counted once.

### ⚠️ Releases that don't count

When a release is a beta, a pre-release, or was pulled:
→ It's never "latest," and it doesn't count toward "releases behind."

### ⚠️ A site cleared its reports

When a site clears its Leads or Quiz Builder reports:
→ "In use" for that site is unknown, not zero, until 28 days of new activity exist.

### ⚠️ A feature definition changes

When the meaning of "set up" or "in use" changes for a feature:
→ Numbers under the old and new definitions are never mixed on one chart, and the chart marks the change.

### ⚠️ Switched off and back on within 48 hours

When a product is switched off and on again within 48 hours:
→ It's neither a deactivation nor an activation. Any answer to the question still counts, because the person answered at the click.

**Rationale:**
Troubleshooting means switching things off and on. Counting it would make every conflict hunt look like churn.

### ⚠️ The last Thrive product on a site is switched off

When the last Thrive product on a site is switched off:
→ Its deactivation is sent right then. If that fails, the site counts as "went quiet," not as a deactivation.

### ⚠️ Reasons and counts come from different groups

When reading reasons next to counts:
→ Counts are opted-in sites; reasons are everyone who answered. The coverage card says so, with the share of answers from opted-in sites.

**Rationale:**
Asking every site gives more answers, but a product manager comparing "30% clashes" with "500 deactivations" needs to know they aren't the same people.

### ⚠️ Someone switches off several Thrive products

When someone deactivates more than one Thrive product within a month:
→ They're asked once. The other products deactivate straight away.

### ⚠️ A comment still has personal details

When a comment has a name, a business name or a domain the cleaning missed:
→ Anyone reading it can remove it for everyone, and the removal is written to the access log.

### ⚠️ Small products and short periods

When a product or period is too small for a rate:
→ "Not enough data yet," and the row sorts below the products that have one.

**Rationale:**
Sorting a small product to the top on noise is how a team ends up chasing a problem that isn't there.

### ⚠️ "All products" next to one product

When a value is shown for all products and for each product, and the sites behind it that run more than one product number 1 to 9:
→ The all-products value shows as "fewer than 10."

**Rationale:**
Otherwise, adding up the per-product values and subtracting the all-products one would reveal how many sites run two products on, say, PHP 7.4.

### ⚠️ One site with a broken connection

When one site's key expires and everything it sends to a service fails:
→ It counts as one site where the service is failing. "Sites where it's failing" shows "fewer than 10," and Needs attention stays quiet.

When the same service fails on 10 or more sites, at least twice the usual:
→ Needs attention names it, with the most common kind of failure.

**Rationale:**
One broken site is a support case; a break across many sites (a service changing its sign-in, say) is ours to fix. Counting sites rather than failed sends also stops one big site from swinging the number, and keeps its volume private.

### ⚠️ A few big sites carry a service

When one site sends more than half of a service's volume:
→ Its share shows "Hidden," with "Hidden to protect a small group."

When a few sites carry most of it:
→ The service's page says "Its 10 largest sites send about 89% of it."

**Rationale:**
Volume favours big sites. Without the rule, a share would describe one customer; without the concentration line, a high share could be mistaken for broad use.

### ⚠️ A period longer than the data

When a page has no data at all for a period:
→ That period is disabled, with the reason: "Last 12 months (Counted for 26 weeks so far)."

When one measure has less data than the period, but others have it all:
→ The period stays, and that measure says how much it covers: "Volume counted for 4 months so far."

**Rationale:**
Last-used periods come from each product's own records, so they cover 12 months from the first report. Volume and the weekly totals start when a site first reports, so early on they cover less, and the page says so instead of showing a quietly low number.

### ⚠️ A candidate to retire isn't a decision

When an integration meets all three retirement criteria:
→ The page says "A candidate to retire," shows the sample beside it, and lists what usage can't see. It never says "safe to discontinue."

**Rationale:**
Usage data can't see partner contracts, support load, or the agency with forty sites on it. The check narrows the list; people decide.

### ⚠️ Newer vs older sites

When comparing sites activated in the last 90 days with sites 91 to 365 days old:
→ It's shown as context only, with "Older sites have had longer to set things up," and never as a trend or a criterion.

### ⚠️ A link to something that's gone

When a shared link names a segment, feature, integration or language that no longer exists:
→ The page says so ("Feature not found," "That segment isn't available...") and offers the way back, instead of showing an empty page.

## Success Criteria

### Tracking

- [ ] A site shares nothing until someone opts in, and nothing identified until the account holder opts in to "Help me succeed."
- [ ] Each Thrive Leads milestone is recorded exactly once per site, even after retries, reinstalls and restored backups.
- [ ] The owner previewing their campaign doesn't make it Live; one test sign-up doesn't make it First value.
- [ ] Upgrading PHP or WordPress updates the existing profile within a day, with no duplicate record.
- [ ] Turning off "Help me succeed" removes the site from the console and deletes its identified data.
- [ ] Nothing about tracking adds any load time for the customer's visitors.

### Console

- [ ] Support can open Today's focus, open a customer, copy a message, and log a contact in under a minute.
- [ ] Every "stuck" number in the funnel matches the number of rows in the filtered list.
- [ ] The Product role never sees a name, email or site address anywhere, including exports.
- [ ] Every look at a customer's details and every export appears in the access log.
- [ ] Holdout accounts can't be logged as contacted, and show no outbound message.

### Insights

- [ ] A product manager can answer "how many active sites are on 11.4, on PHP 8.1, or in German" for any tracked product, without SQL.
- [ ] No view, segment, tooltip or export shows a group under 10 sites, and no hidden group can be worked out by subtracting two shown numbers.
- [ ] "What if we raise the minimum" gives the share of active sites affected for every pair of minimums offered.
- [ ] Every feature in the Leads and Quiz Builder catalogs shows set up and in use (or "set up only"), and counts match a manual check on 10 test sites.
- [ ] First value by release uses the release at activation, and no group under 100 shows a rate.
- [ ] No site is counted twice across the two tiers.
- [ ] Every Insights page uses the same layout: breadcrumb, title, purpose, one filter bar, the sample line, then cards titled as questions.
- [ ] From the Overview, every topic is one click away (**View all →**), and every view can be shared as a link that reopens exactly that view.
- [ ] A product manager can find, without help, the least-used email service for a product and what dropping it would affect.
- [ ] For any Leads or Quiz Builder service, a product manager sees how many sites use it and its share of volume side by side, and can sort by either.
- [ ] No screen or export shows a count of what was sent, and no hidden share can be worked out from the others.
- [ ] One site with a broken connection never raises Needs attention; a break on 10 or more sites does, in the next weekly totals.
- [ ] Features, Integrations and Activations share one Period control with the same four options and the weeks covered shown underneath; each opens on its Overview card's period, and the period survives links, detail pages and Back.
- [ ] Every column header and tile on those pages names its time ("now," a period, "last week" or "12 months").
- [ ] Features at 4 weeks and Integrations at 12 months show exactly the numbers the pages showed before the Period control.
- [ ] PHP and WordPress offer the same "what if" check, and By product shows every product on one scale.
- [ ] Every feature and integration in a catalog is listed by name, with "None" distinct from "fewer than 10."
- [ ] No all-products value can be subtracted from per-product values to reveal a group under 10.
- [ ] Three product managers each finish at least five of six set tasks within two minutes each (the usability check: three product managers, six set tasks).
- [ ] No page scrolls sideways at 375px, and every page reads in light and dark mode.

### Activations

- [ ] A product manager can see activations and deactivations week by week for any product or all of them, as a chart or a table, for 4, 12 or 26 weeks or 12 months.
- [ ] Every product appears in one table, sortable by any column, and selecting a product shows it across the page.
- [ ] A switch-off undone within 48 hours is never counted as a deactivation, and an update is never counted as one.
- [ ] No count, reason, name or comment shows for a group under 10, and no rate shows for a group under 100.
- [ ] The question never appears for bulk deactivation, WP-CLI, staging, or a second time in a month on the same site, except after "It's temporary."
- [ ] Skipping or failing to load never delays the deactivation, and closing the question leaves the product on.
- [ ] A site that hasn't opted in sends nothing unless the person clicks Send.
- [ ] No answer can be matched to a site: no address, install ID, account, IP address or time of day is stored with it.
- [ ] A removed comment can be undone for 10 seconds; after that it disappears for everyone, along with identical copies, and appears in the access log.

### Outcomes

- [ ] The share of new activations reaching First value within 30 days is visible per product, and is the main number we report.
- [ ] The pilot gives a clear yes or no on outreach for Live to First value, at the planned size.

## Out of Scope

* A custom Insights page inside the console, until the 8-week review shows product managers use the views weekly. Phase 1 uses Metabase dashboards with the same layout.
* Feature vs. First value comparisons. They come later, with a dated "first set up" moment, among sites that reached Live.
* Error and crash reporting, beyond whether each integration is working.
* Counting every licensed site's switches on and off, rather than opted-in sites only. Needs its own legal basis (open question).
* Uninstalls as a separate measure, and reasons by release.
* Translating comments. They show as written.
* Alerts when a product's deactivation rate jumps, beyond the Overview's Needs attention.
* Retirement checks for features, until their criteria are defined.
* Apprentice volume per payment service (purchases and enrollments), and Thrive Architect's own lead forms, until decided.
* Telling support when a Help me succeed site's service keeps failing. A later Customers flag, if wanted.
* Per-feature trend lines, which need history we don't keep.
* Saved views. A copied link does the job for now.
* Custom date ranges, anywhere. Fixed periods only.
* The Period control on Releases, PHP, WordPress, Languages and Customers. Those pages show what sites run now; a "Compare with N weeks ago" view would need weekly totals for them.
* Sending email from the console, and syncing lists to an email tool. Export is the hand-off for now.
* Showing stage inside the helpdesk sidebar. Planned once the pilot shows outreach works.
* Automated nudges (in-product or email) for the long tail. Same condition.
* Products other than Thrive Leads, until each owner signs off its stages.
* History of profile values.

## Open Questions

- [ ] **Legal:** does the draft "Help me succeed" copy cover collecting and contacting? What are the retention periods for raw events, stages and identified data, and after withdrawal?
- [ ] **Awesome Motive:** does a shared usage service already exist (behind WPForms' and MonsterInsights' tracking) that we should join instead of building our own?
- [ ] **Thrive Leads owner:** do shortcodes, ThriveBoxes and one-click signups count as campaigns for Built and Live?
- [ ] **Thrive Leads owner:** is "leads from two different people" the right First value, or is one real lead enough?
- [ ] **Support lead:** who works the pilot, and how many contacts a day is realistic?
- [ ] **Everyone:** will we want PHP and WordPress history later, for example to check whether upgrading correlates with reaching First value? The profile keeps only the latest values today.
- [ ] **Thrive Automator:** it's listed on WordPress.org, has its own consent screens, and isn't part of the shared consent today. How does it join?
- [ ] **Legal:** do earlier "anonymous data" opt-ins carry over to the new consent version, or are they asked again?
- [ ] **Legal and engineering:** can every licensed site send its product versions, PHP, WordPress and site language with its update check (the census)?
- [ ] **Legal:** how long are activation records and update history kept, and per-site records after a site goes silent?
- [ ] **Leads and Quiz Builder owners:** sign off the feature catalogs, including each feature's in-use rule.
- [ ] **Engineering:** how many older Leads forms keep their email service inside the form, and so can't report "used by a live form" until they're edited?
- [ ] **Engineering and product:** does a multisite network count as one site?
- [ ] **Legal:** should the census also report whether each product is on or off, so Activations covers every licensed site? It isn't needed to serve updates, so it needs its own basis.
- [ ] **Legal:** is sending an answer enough consent for the deactivation question on sites that never opted in, including Thrive Automator on WordPress.org? Are 12 months right for comments?
- [ ] **Product and support leads:** who reads comments, Product and Support or Product only? Decide before launch.
- [ ] **Support lead:** which queue gets "contact me" tickets, and how fast do we reply?
- [ ] **Each product owner:** sign off the "I'm switching to another tool" list, and review it each quarter. A "Something else" share above 20% triggers a review.
- [ ] **Product owners:** are the retirement thresholds (2% of sites, 2% of volume, fewer than 10 relying on it alone) and the failing rule (10 sites, twice the usual) one rule for every product, or each owner's call?
- [ ] **Localization:** who owns the strings-translated numbers, and how often are they refreshed?
- [ ] **Leads and Quiz Builder owners:** sort each service's error replies into the kinds (couldn't reach it, sign-in rejected, refused, the person's own reason).
- [ ] **Legal:** does counting integration volume (counts only, never who) fit both consent tiers as worded? Do the last-used period per feature and service, and each site's four volume counts, need anything more?
- [ ] **Product:** should Apprentice count purchases and enrollments per payment service, and should support see a site whose service keeps failing?
- [ ] **Product managers:** run the usability check before Phase 2, and who takes part?
- [ ] **Supply:** today's opt-in rate is unknown. If it's low, the pilot will take too long to be useful. Can we measure it before building, and plan a re-invite for already-connected customers?
