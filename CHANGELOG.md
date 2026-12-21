# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.2] - 2026-12-21

### Added

- `npm test` now checks the README against the chapters: the practice range of each chapter in the table, the number, title and chapter of every entry in the one-line list, and every "74 practices" count (title, badge and headings). Adding, renaming or moving a practice can no longer leave the README out of date.

### Fixed

- Practice 43 (API pagination): the example capped `per_page` at 100 but let a negative value through, which removes the `LIMIT` from the query. It now has a lower bound of 1 as well.
- Practice 26 (caching): the example cached an Eloquent collection, which comes back as `__PHP_Incomplete_Class` in a new Laravel 13 application, where `serializable_classes` is `false`. It now caches an array, and the text explains the setting.

## [1.0.1] - 2026-12-16

### Fixed

- The PHP badge said 8.2+, but Laravel 13, which this guide targets, needs PHP 8.3 or newer. The badge now says 8.3+, and the README explains the PHP requirement for Laravel 12 and 13. CONTRIBUTING says the same.

### Changed

- README: added a "See also" section and a short note near the top that acknowledge [alexeymezenin/laravel-best-practices](https://github.com/alexeymezenin/laravel-best-practices), the older and better-known project with a similar name, and state that this guide is independent and not affiliated with it.

## [1.0.0] - 2026-12-16

### Added

- 74 Laravel best practices in 12 chapters, each with a rule, a short explanation and bad vs good code examples: architecture and controllers, validation and Form Requests, Eloquent and database, performance, security, testing, APIs, queues and jobs, configuration and environment, Blade and frontend, naming conventions and code style.
- A naming conventions cheat sheet table.
- README with a chapter table and an index linking to every practice.
- `scripts/check.mjs`: validates relative links and heading anchors, required files, practice numbering and the Rule / Why / Bad / Good structure.
- `scripts/lint-php.mjs`: runs `php -l` on every PHP code block.
- Contributing guide.
- Text licensed under CC BY 4.0; code examples and scripts under MIT.
