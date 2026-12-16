# Laravel Configuration and Environment Best Practices

Keep secrets out of the code, make settings easy to change per environment, and make sure configuration still works after `php artisan config:cache`.

[Back to the full list](../README.md#table-of-contents) | Previous: [Queues and Jobs](08-queues-and-jobs.md) | Next: [Blade and Frontend](10-blade-and-frontend.md)

## Contents

- [52. Only call env() inside config files](#52-only-call-env-inside-config-files)
- [53. Never commit .env, keep .env.example up to date](#53-never-commit-env-keep-envexample-up-to-date)
- [54. Put credentials and app settings in config files, not in code](#54-put-credentials-and-app-settings-in-config-files-not-in-code)
- [55. Check the environment with app()->environment(), not env()](#55-check-the-environment-with-app-environment-not-env)
- [56. Never run production with APP_DEBUG=true](#56-never-run-production-with-app_debugtrue)

---

### 52. Only call env() inside config files

**Rule:** Read environment variables with `env()` only in files under `config/`. Everywhere else, use `config()`.

**Why:** When you run `php artisan config:cache` (which `php artisan optimize` also does), Laravel stops loading the `.env` file and `env()` returns `null` outside the config files. Code that works locally then breaks in production, often in a way that is hard to spot, like an empty API key.

❌ **Bad**

```php
// app/Services/SmsClient.php
$response = Http::withToken(env('SMS_API_KEY'))->post(env('SMS_API_URL').'/send', $payload);
```

✅ **Good**

```php
// config/services.php
return [
    // ...
    'sms' => [
        'key' => env('SMS_API_KEY'),
        'url' => env('SMS_API_URL', 'https://api.example-sms.com'),
    ],
];
```

```php
// app/Services/SmsClient.php
$response = Http::withToken(config('services.sms.key'))
    ->post(config('services.sms.url').'/send', $payload);
```

---

### 53. Never commit .env, keep .env.example up to date

**Rule:** `.env` stays out of version control (it is in Laravel's default `.gitignore`). Every variable the app needs is listed in `.env.example` with a safe placeholder value.

**Why:** A committed `.env` leaks database passwords, API keys and your `APP_KEY` to everyone with access to the repository, forever, because it stays in the Git history. A complete `.env.example` is how a new teammate, or you on a new server, knows which variables to set.

❌ **Bad**

```bash
git add .env
git commit -m "add config"
```

✅ **Good**

```bash
# .env.example (committed)
APP_NAME="My App"
APP_ENV=local
APP_KEY=
APP_DEBUG=true
APP_URL=http://localhost

SMS_API_KEY=
SMS_API_URL=https://api.example-sms.com
```

```bash
# New machine or server
cp .env.example .env
php artisan key:generate
```

If a secret was ever committed, removing the file is not enough: rotate the secret (new password, new API key), because the old value remains in the history.

---

### 54. Put credentials and app settings in config files, not in code

**Rule:** Values that change between environments or that you may want to tweak (API URLs, limits, feature switches, email addresses) belong in a config file backed by `env()`. Never hard-code secrets, and never put a real secret as the default value of `env()`.

**Why:** Hard-coded values require a code change and deploy to adjust, and secrets in code end up in Git, logs and screenshots. A real key as an `env()` default means the secret is committed even though it "comes from env".

❌ **Bad**

```php
// config/services.php
return [
    'stripe' => [
        'secret' => env('STRIPE_SECRET', 'sk_live_51H...'), // real secret committed as a default
    ],
];
```

```php
// app/Http/Controllers/ContactController.php
Mail::to('owner@example.com')->send(new ContactMessage($data));

// app/Services/Exporter.php
if ($rows > 5000) { /* ... */ }
```

✅ **Good**

```php
<?php

// config/shop.php
return [
    'admin_email' => env('SHOP_ADMIN_EMAIL'),
    'export_row_limit' => (int) env('SHOP_EXPORT_ROW_LIMIT', 5000),
];
```

```php
Mail::to(config('shop.admin_email'))->send(new ContactMessage($data));

if ($rows > config('shop.export_row_limit')) {
    // ...
}
```

Note the `(int)` cast. Values from `.env` are strings, except that `env()` converts `true` and `false` to booleans, `null` to `null` and `empty` to an empty string (the `(true)`-style variants work too). Numbers stay strings unless you cast them.

---

### 55. Check the environment with app()->environment(), not env()

**Rule:** Use `app()->environment('local')`, `app()->isProduction()` or `App::environment()` to branch on the environment.

**Why:** `env('APP_ENV')` returns `null` after `config:cache` outside config files (see [practice 52](#52-only-call-env-inside-config-files)), so the check silently goes the wrong way in production. The application methods read the cached configuration.

❌ **Bad**

```php
if (env('APP_ENV') == 'production') {
    URL::forceScheme('https');
}
```

✅ **Good**

```php
// app/Providers/AppServiceProvider.php
public function boot(): void
{
    if ($this->app->isProduction()) {
        URL::forceScheme('https');
    }

    if ($this->app->environment(['local', 'testing'])) {
        // local-only behaviour
    }
}
```

---

### 56. Never run production with APP_DEBUG=true

**Rule:** Set `APP_ENV=production` and `APP_DEBUG=false` on every production server. Use logging and an error tracker to see errors instead.

**Why:** With debug mode on, any exception shows a detailed error page with a stack trace, file paths, SQL queries and parts of your configuration. Attackers deliberately trigger errors to read it.

❌ **Bad**

```bash
# .env on the production server
APP_ENV=production
APP_DEBUG=true
```

✅ **Good**

```bash
# .env on the production server
APP_ENV=production
APP_DEBUG=false
LOG_CHANNEL=daily
LOG_LEVEL=error
```

Run `php artisan about` on the server to confirm the environment and debug mode that the application actually sees.

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Queues and Jobs](08-queues-and-jobs.md) | Next: [Blade and Frontend](10-blade-and-frontend.md)
