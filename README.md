# Laravel Best Practices: Good vs Bad Code Examples

Laravel Best Practices is a free, open-source guide for Laravel developers with **74 practical Laravel best practices for Laravel 12 and Laravel 13**, each with the rule, a short explanation of why it matters, a ❌ bad example and a ✅ good example you can copy into your project. Written by [Muhammad Asim Saleem](https://www.asimsaleem.dev).

**Start reading:** [Architecture and Controllers](docs/01-architecture-and-controllers.md) · **All practices:** [one-line list](#all-74-laravel-best-practices)

[![CI](https://github.com/asimcreative/laravel-best-practices/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/laravel-best-practices/actions/workflows/ci.yml) [![Content: CC BY 4.0](https://img.shields.io/badge/content-CC%20BY%204.0-lightgrey.svg)](LICENSE) [![Code: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE-CODE) [![Laravel 12 | 13](https://img.shields.io/badge/Laravel-12%20%7C%2013-FF2D20.svg?logo=laravel&logoColor=white)](https://laravel.com/docs) [![PHP 8.3+](https://img.shields.io/badge/PHP-8.3%2B-777BB4.svg?logo=php&logoColor=white)](https://laravel.com/docs/13.x/upgrade) [![Practices: 74](https://img.shields.io/badge/practices-74-success.svg)](#table-of-contents) [![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

Covers architecture and controllers, validation and Form Requests, Eloquent and database design, performance, security, testing, REST APIs, queues and jobs, configuration and `.env`, Blade and frontend, naming conventions and code style. The examples use the current Laravel application structure (middleware, exceptions and routing configured in `bootstrap/app.php`) and modern PHP: enums, readonly properties, constructor promotion and `match`.

**PHP version:** Laravel 13 needs PHP 8.3 or newer and Laravel 12 needs PHP 8.2 or newer, so PHP 8.3+ covers both. The code blocks are syntax-checked with `php -l` on PHP 8.3 and 8.4 in CI.

> **Looking for alexeymezenin/laravel-best-practices?** That is a different, much older and more widely used project with a similar name. This guide is independent and not affiliated with it. See [See also](#see-also).

## Table of contents

- [Who this is for](#who-this-is-for)
- [Features](#features)
- [How each practice is written](#how-each-practice-is-written)
- [Chapters](#chapters)
- [All 74 Laravel best practices](#all-74-laravel-best-practices)
- [How to use this guide](#how-to-use-this-guide)
- [FAQ](#faq)
- [Checks](#checks)
- [Contributing](#contributing)
- [See also](#see-also)
- [License](#license)
- [Author](#author)

## Who this is for

- **Junior and mid-level Laravel developers** who know the basics and want to write code that a senior developer would approve in code review.
- **Team leads** who want a shared reference to link to in pull request comments ("see practice 20").
- **Developers coming from plain PHP or another framework** who want to learn the Laravel way of doing things.

## Features

- **74 practices in 12 chapters**: architecture, validation, Eloquent, performance, security, testing, APIs, queues, configuration, Blade, naming and code style.
- **Same format every time**: rule, why, ❌ bad code and ✅ good code.
- **Current Laravel structure**: middleware, exceptions and routing configured in `bootstrap/app.php`, plus enums, readonly properties, constructor promotion and `match`.
- **Syntax-checked code**: every PHP block passes `php -l`, on PHP 8.3 and 8.4 in CI.
- **Stable anchors** for every practice, so you can link to one in a code review comment.

## How each practice is written

Every practice follows the same format:

- **Rule:** what to do, in one or two sentences.
- **Why:** the problem it prevents.
- ❌ **Bad:** realistic code that shows the problem.
- ✅ **Good:** the fix, using built-in Laravel features wherever possible.

The PHP examples are short and focused. Snippets that show a single method belong inside the class named in the comment above them, and `use` imports are left out when they are obvious. Every PHP block in this repository passes `php -l` (see [Checks](#checks)).

## Chapters

| # | Chapter | Practices | Topics |
| --- | --- | --- | --- |
| 1 | [Architecture and Controllers](docs/01-architecture-and-controllers.md) | 1-6 | Thin controllers, action classes, resource and invokable controllers, route model binding, dependency injection, enums |
| 2 | [Validation and Form Requests](docs/02-validation-and-form-requests.md) | 7-12 | Form Requests, `validated()`, `Rule` objects, `Rule::enum`, `Password::defaults`, custom rule classes |
| 3 | [Eloquent and Database](docs/03-eloquent-and-database.md) | 13-19 | Casts, scopes, transactions, foreign keys and indexes, migrations, `updateOrCreate` and `upsert`, relationships |
| 4 | [Performance](docs/04-performance.md) | 20-26 | N+1 queries, eager loading, `preventLazyLoading`, `withCount`, chunking, pagination, caching, `optimize` |
| 5 | [Security](docs/05-security.md) | 27-33 | Mass assignment, XSS, SQL injection, policies, file uploads, rate limiting, signed URLs |
| 6 | [Testing](docs/06-testing.md) | 34-39 | Feature tests, factories and states, fakes, `Http::fake`, authorization tests, time travel |
| 7 | [APIs](docs/07-apis.md) | 40-45 | API Resources, `whenLoaded`, status codes, pagination, versioning, JSON errors |
| 8 | [Queues and Jobs](docs/08-queues-and-jobs.md) | 46-51 | Queued work, job payloads, idempotency, retries and backoff, `afterCommit`, Supervisor |
| 9 | [Configuration and Environment](docs/09-config-and-env.md) | 52-56 | `env()` vs `config()`, `.env.example`, secrets, environment checks, `APP_DEBUG` |
| 10 | [Blade and Frontend](docs/10-blade-and-frontend.md) | 57-62 | Logic-free views, Blade components, `@class`, `Js::from`, forms, Vite |
| 11 | [Naming Conventions](docs/11-naming-conventions.md) | 63-68 | Cheat sheet table, models and tables, columns, relationships, controllers and routes, events and jobs, views |
| 12 | [Code Style](docs/12-code-style.md) | 69-74 | Laravel Pint, types, early returns, `match`, constructor promotion, debugging leftovers |

## All 74 Laravel best practices

### 1. Architecture and Controllers

- [1. Keep controllers thin and move business logic into action classes](docs/01-architecture-and-controllers.md#1-keep-controllers-thin-and-move-business-logic-into-action-classes)
- [2. Use resource controllers and conventional route definitions](docs/01-architecture-and-controllers.md#2-use-resource-controllers-and-conventional-route-definitions)
- [3. Use single action controllers for endpoints that do one thing](docs/01-architecture-and-controllers.md#3-use-single-action-controllers-for-endpoints-that-do-one-thing)
- [4. Use route model binding instead of manual lookups](docs/01-architecture-and-controllers.md#4-use-route-model-binding-instead-of-manual-lookups)
- [5. Inject dependencies instead of creating them inside methods](docs/01-architecture-and-controllers.md#5-inject-dependencies-instead-of-creating-them-inside-methods)
- [6. Use enums instead of magic strings for statuses and types](docs/01-architecture-and-controllers.md#6-use-enums-instead-of-magic-strings-for-statuses-and-types)

### 2. Validation and Form Requests

- [7. Validate in Form Requests, not in controllers](docs/02-validation-and-form-requests.md#7-validate-in-form-requests-not-in-controllers)
- [8. Use only validated data, never $request->all()](docs/02-validation-and-form-requests.md#8-use-only-validated-data-never-request-all)
- [9. Use array syntax and Rule objects for complex rules](docs/02-validation-and-form-requests.md#9-use-array-syntax-and-rule-objects-for-complex-rules)
- [10. Validate enum values with Rule::enum](docs/02-validation-and-form-requests.md#10-validate-enum-values-with-ruleenum)
- [11. Define password rules once with Password::defaults](docs/02-validation-and-form-requests.md#11-define-password-rules-once-with-passworddefaults)
- [12. Write reusable custom rules as rule classes](docs/02-validation-and-form-requests.md#12-write-reusable-custom-rules-as-rule-classes)

### 3. Eloquent and Database

- [13. Use the casts method for dates, booleans, enums and JSON](docs/03-eloquent-and-database.md#13-use-the-casts-method-for-dates-booleans-enums-and-json)
- [14. Put reusable query constraints in local scopes](docs/03-eloquent-and-database.md#14-put-reusable-query-constraints-in-local-scopes)
- [15. Wrap related writes in a database transaction](docs/03-eloquent-and-database.md#15-wrap-related-writes-in-a-database-transaction)
- [16. Add foreign key constraints and indexes in migrations](docs/03-eloquent-and-database.md#16-add-foreign-key-constraints-and-indexes-in-migrations)
- [17. Never edit a migration that has already run in production](docs/03-eloquent-and-database.md#17-never-edit-a-migration-that-has-already-run-in-production)
- [18. Use firstOrCreate, updateOrCreate and upsert instead of check-then-insert](docs/03-eloquent-and-database.md#18-use-firstorcreate-updateorcreate-and-upsert-instead-of-check-then-insert)
- [19. Create related records through the relationship](docs/03-eloquent-and-database.md#19-create-related-records-through-the-relationship)

### 4. Performance

- [20. Eager load relationships to avoid N+1 queries](docs/04-performance.md#20-eager-load-relationships-to-avoid-n1-queries)
- [21. Prevent lazy loading in development](docs/04-performance.md#21-prevent-lazy-loading-in-development)
- [22. Count and sum in the database with withCount and withSum](docs/04-performance.md#22-count-and-sum-in-the-database-with-withcount-and-withsum)
- [23. Filter in the database, not in PHP collections](docs/04-performance.md#23-filter-in-the-database-not-in-php-collections)
- [24. Process large tables in chunks or lazily](docs/04-performance.md#24-process-large-tables-in-chunks-or-lazily)
- [25. Paginate lists instead of loading every row](docs/04-performance.md#25-paginate-lists-instead-of-loading-every-row)
- [26. Cache expensive results and cache the framework on deploy](docs/04-performance.md#26-cache-expensive-results-and-cache-the-framework-on-deploy)

### 5. Security

- [27. Protect models against mass assignment](docs/05-security.md#27-protect-models-against-mass-assignment)
- [28. Escape output in Blade and never print raw user input](docs/05-security.md#28-escape-output-in-blade-and-never-print-raw-user-input)
- [29. Use parameter bindings in raw SQL](docs/05-security.md#29-use-parameter-bindings-in-raw-sql)
- [30. Authorize every action with policies](docs/05-security.md#30-authorize-every-action-with-policies)
- [31. Validate file uploads and store them under random names](docs/05-security.md#31-validate-file-uploads-and-store-them-under-random-names)
- [32. Rate limit login and other sensitive endpoints](docs/05-security.md#32-rate-limit-login-and-other-sensitive-endpoints)
- [33. Use signed URLs for links that must not be tampered with](docs/05-security.md#33-use-signed-urls-for-links-that-must-not-be-tampered-with)

### 6. Testing

- [34. Write feature tests for your HTTP endpoints](docs/06-testing.md#34-write-feature-tests-for-your-http-endpoints)
- [35. Build test data with factories and states](docs/06-testing.md#35-build-test-data-with-factories-and-states)
- [36. Fake mail, queues, notifications and events](docs/06-testing.md#36-fake-mail-queues-notifications-and-events)
- [37. Fake external HTTP calls and block stray requests](docs/06-testing.md#37-fake-external-http-calls-and-block-stray-requests)
- [38. Test the unhappy paths: validation, authorization and edge cases](docs/06-testing.md#38-test-the-unhappy-paths-validation-authorization-and-edge-cases)
- [39. Control time in tests instead of depending on the clock](docs/06-testing.md#39-control-time-in-tests-instead-of-depending-on-the-clock)

### 7. APIs

- [40. Return API Resources, not raw models](docs/07-apis.md#40-return-api-resources-not-raw-models)
- [41. Use whenLoaded and conditional attributes in resources](docs/07-apis.md#41-use-whenloaded-and-conditional-attributes-in-resources)
- [42. Use the correct HTTP status codes](docs/07-apis.md#42-use-the-correct-http-status-codes)
- [43. Paginate collection endpoints](docs/07-apis.md#43-paginate-collection-endpoints)
- [44. Version your API from the first release](docs/07-apis.md#44-version-your-api-from-the-first-release)
- [45. Always return JSON errors from API routes](docs/07-apis.md#45-always-return-json-errors-from-api-routes)

### 8. Queues and Jobs

- [46. Move slow work out of the request into queued jobs](docs/08-queues-and-jobs.md#46-move-slow-work-out-of-the-request-into-queued-jobs)
- [47. Pass models or IDs to jobs, not large payloads](docs/08-queues-and-jobs.md#47-pass-models-or-ids-to-jobs-not-large-payloads)
- [48. Make jobs idempotent so a retry is safe](docs/08-queues-and-jobs.md#48-make-jobs-idempotent-so-a-retry-is-safe)
- [49. Configure tries, backoff and timeout, and handle failures](docs/08-queues-and-jobs.md#49-configure-tries-backoff-and-timeout-and-handle-failures)
- [50. Dispatch jobs after the database transaction commits](docs/08-queues-and-jobs.md#50-dispatch-jobs-after-the-database-transaction-commits)
- [51. Run workers with queue:work under a process monitor](docs/08-queues-and-jobs.md#51-run-workers-with-queuework-under-a-process-monitor)

### 9. Configuration and Environment

- [52. Only call env() inside config files](docs/09-config-and-env.md#52-only-call-env-inside-config-files)
- [53. Never commit .env, keep .env.example up to date](docs/09-config-and-env.md#53-never-commit-env-keep-envexample-up-to-date)
- [54. Put credentials and app settings in config files, not in code](docs/09-config-and-env.md#54-put-credentials-and-app-settings-in-config-files-not-in-code)
- [55. Check the environment with app()->environment(), not env()](docs/09-config-and-env.md#55-check-the-environment-with-app-environment-not-env)
- [56. Never run production with APP_DEBUG=true](docs/09-config-and-env.md#56-never-run-production-with-app_debugtrue)

### 10. Blade and Frontend

- [57. Do not run queries or business logic in Blade views](docs/10-blade-and-frontend.md#57-do-not-run-queries-or-business-logic-in-blade-views)
- [58. Reuse markup with Blade components](docs/10-blade-and-frontend.md#58-reuse-markup-with-blade-components)
- [59. Use @class and @style for conditional classes](docs/10-blade-and-frontend.md#59-use-class-and-style-for-conditional-classes)
- [60. Pass data to JavaScript with Js::from or @json](docs/10-blade-and-frontend.md#60-pass-data-to-javascript-with-jsfrom-or-json)
- [61. Use @csrf, @method, old() and @error in every form](docs/10-blade-and-frontend.md#61-use-csrf-method-old-and-error-in-every-form)
- [62. Load assets with @vite instead of hard-coded paths](docs/10-blade-and-frontend.md#62-load-assets-with-vite-instead-of-hard-coded-paths)

### 11. Naming Conventions

- [63. Name models in singular and tables in plural](docs/11-naming-conventions.md#63-name-models-in-singular-and-tables-in-plural)
- [64. Use snake_case columns and conventional foreign keys](docs/11-naming-conventions.md#64-use-snake_case-columns-and-conventional-foreign-keys)
- [65. Name relationships after what they return](docs/11-naming-conventions.md#65-name-relationships-after-what-they-return)
- [66. Name controllers after a resource and use named routes](docs/11-naming-conventions.md#66-name-controllers-after-a-resource-and-use-named-routes)
- [67. Name events in the past tense and jobs as commands](docs/11-naming-conventions.md#67-name-events-in-the-past-tense-and-jobs-as-commands)
- [68. Name Blade components and views in kebab-case](docs/11-naming-conventions.md#68-name-blade-components-and-views-in-kebab-case)

### 12. Code Style

- [69. Format code automatically with Laravel Pint](docs/12-code-style.md#69-format-code-automatically-with-laravel-pint)
- [70. Declare parameter, property and return types](docs/12-code-style.md#70-declare-parameter-property-and-return-types)
- [71. Return early instead of nesting conditions](docs/12-code-style.md#71-return-early-instead-of-nesting-conditions)
- [72. Use match instead of switch to map values](docs/12-code-style.md#72-use-match-instead-of-switch-to-map-values)
- [73. Use constructor property promotion and readonly properties](docs/12-code-style.md#73-use-constructor-property-promotion-and-readonly-properties)
- [74. Remove dd(), dump() and commented-out code before committing](docs/12-code-style.md#74-remove-dd-dump-and-commented-out-code-before-committing)

## How to use this guide

- **Learning:** read one chapter at a time and compare the bad examples with code you have written. Most developers recognise a few of their own habits.
- **Code review:** link to a specific practice in a pull request comment. Every practice has a stable heading anchor, for example [`docs/04-performance.md#20-eager-load-relationships-to-avoid-n1-queries`](docs/04-performance.md#20-eager-load-relationships-to-avoid-n1-queries).
- **Onboarding:** ask new team members to read the [Security](docs/05-security.md) and [Performance](docs/04-performance.md) chapters in their first week.
- **Refactoring an older project:** start with the [Security](docs/05-security.md) chapter, then turn on `Model::preventLazyLoading()` in development to find N+1 queries.

These are guidelines, not laws. Each practice explains *why*, so you can decide when breaking it is the right call. When in doubt, the [official Laravel documentation](https://laravel.com/docs) is the source of truth.

## FAQ

### Which Laravel and PHP versions does the guide cover?

Laravel 12 and Laravel 13. Laravel 13 needs PHP 8.3 or newer and Laravel 12 needs PHP 8.2 or newer, so PHP 8.3+ covers both, and the code blocks are checked with `php -l` on PHP 8.3 and 8.4.

### How do I fix N+1 queries in Laravel?

When you access a relationship for every model in a list, load it up front with `with()` (or `load()` on an existing collection). With 50 posts that turns 51 queries into 2. See [practice 20](docs/04-performance.md#20-eager-load-relationships-to-avoid-n1-queries), and [practice 21](docs/04-performance.md#21-prevent-lazy-loading-in-development) to catch them in development.

### Why should I only call `env()` inside config files?

After `php artisan config:cache` (which `php artisan optimize` also runs), Laravel stops loading `.env` and `env()` returns `null` outside the config files. Read the value with `config()` everywhere else. See [practice 52](docs/09-config-and-env.md#52-only-call-env-inside-config-files).

### Is this the same as alexeymezenin/laravel-best-practices?

No. That is a different, much older and more widely used project with a similar name. This guide is independent, with its own text, structure and examples, and is not affiliated with it. See [See also](#see-also).

### Can I use the code examples in my own project?

Yes. The code examples and scripts are MIT licensed, so you can use them without attribution. The text is CC BY 4.0, so you can share and adapt it with credit.

## Checks

The repository has two dependency-free Node.js scripts (Node 18+):

```bash
npm test
```

- `scripts/check.mjs` verifies that every relative link and `#anchor` in the Markdown files resolves, that the required files exist, that practices are numbered without gaps, that each practice has a rule, a why, a bad and a good example, and that this README's chapter table, one-line list and practice counts match the chapters.
- `scripts/lint-php.mjs` extracts every fenced `php` code block and runs `php -l` on it. Snippets that only contain methods are linted inside a wrapper class, and snippets that only contain array entries (rules, casts, config) inside an array. If PHP is not installed, this step is skipped with a warning.

## Contributing

Corrections, better examples and new practices are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. In short: keep the Rule / Why / Bad / Good format, target Laravel 12 and 13, link to the official documentation when you correct something, and run `npm test` before opening a pull request.

## See also

- [alexeymezenin/laravel-best-practices](https://github.com/alexeymezenin/laravel-best-practices): the well-known list of Laravel good and bad practices, with many community translations. It existed long before this repository and is much more widely used.

The two share a similar name and topic, but this repository is an independent guide with its own text, structure and examples. It is not a fork, translation or continuation of that project, and it is not affiliated with or endorsed by its author.

## License

The text of this guide is licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE). You may share and adapt it, including commercially, as long as you give appropriate credit and link to this repository.

The code examples and scripts are licensed under the [MIT License](LICENSE-CODE), so you can use the snippets freely in your own projects without attribution.

Copyright © 2026 Muhammad Asim Saleem.

## Author

Written by **[Muhammad Asim Saleem](https://www.asimsaleem.dev)**, a full-stack Laravel and PHP developer from Karachi, Pakistan, with more than nine years of experience building web applications. Find more open-source work on [GitHub @asimcreative](https://github.com/asimcreative).

If this guide helped you, consider giving it a star so other Laravel developers can find it.
