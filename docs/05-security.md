# Laravel Security Best Practices

Laravel protects you from many attacks by default (CSRF tokens, escaped Blade output, prepared statements, hashed passwords). Most security bugs in Laravel apps come from switching those protections off or working around them. These practices keep them on.

[Back to the full list](../README.md#table-of-contents) | Previous: [Performance](04-performance.md) | Next: [Testing](06-testing.md)

## Contents

- [27. Protect models against mass assignment](#27-protect-models-against-mass-assignment)
- [28. Escape output in Blade and never print raw user input](#28-escape-output-in-blade-and-never-print-raw-user-input)
- [29. Use parameter bindings in raw SQL](#29-use-parameter-bindings-in-raw-sql)
- [30. Authorize every action with policies](#30-authorize-every-action-with-policies)
- [31. Validate file uploads and store them with generated names](#31-validate-file-uploads-and-store-them-with-generated-names)
- [32. Rate limit login and other sensitive endpoints](#32-rate-limit-login-and-other-sensitive-endpoints)
- [33. Use signed URLs for links that must not be tampered with](#33-use-signed-urls-for-links-that-must-not-be-tampered-with)

---

### 27. Protect models against mass assignment

**Rule:** List the attributes that may be mass assigned in `$fillable`. Do not set `$guarded = []` and then pass request data to `create()` or `update()`.

**Why:** Mass assignment lets a user set any column you did not intend, for example by adding `is_admin=1` or `balance=999999` to a form submission. A precise `$fillable` (together with [validated data](02-validation-and-form-requests.md#8-use-only-validated-data-never-request-all)) closes that hole.

❌ **Bad**

```php
class User extends Authenticatable
{
    protected $guarded = [];
}

// Controller
$user->update($request->all()); // the client can send is_admin=1
```

✅ **Good**

```php
class User extends Authenticatable
{
    protected $fillable = [
        'name',
        'email',
        'password',
    ];
}

// Controller
$user->update($request->validated());

// Sensitive columns are set explicitly, after an authorization check:
$user->forceFill(['is_admin' => true])->save();
```

`Model::preventSilentlyDiscardingAttributes()` (also enabled by `Model::shouldBeStrict()`) throws an exception in development when you try to fill an attribute that is not fillable, so mistakes do not go unnoticed.

---

### 28. Escape output in Blade and never print raw user input

**Rule:** Print data with `{{ }}`, which escapes HTML. Use `{!! !!}` only for HTML you generated or sanitised yourself, never for raw user input.

**Why:** `{!! $comment->body !!}` renders whatever the user typed, including `<script>` tags. That is a stored XSS vulnerability: the attacker's script runs in the browser of every visitor, including admins.

❌ **Bad**

```blade
<div class="comment">{!! $comment->body !!}</div>

<a href="{{ $user->website }}">Website</a> {{-- allows javascript: URLs --}}
```

✅ **Good**

```blade
<div class="comment">{{ $comment->body }}</div>

{{-- Keep line breaks without allowing HTML: escape first, then add <br> --}}
<div class="comment">{!! nl2br(e($comment->body)) !!}</div>

{{-- Rich text: sanitise on save with an HTML purifier library, then output --}}
<div class="post-body">{!! $post->sanitized_body !!}</div>
```

For user-supplied URLs, validate them with the `url` rule (optionally restricted with `url:http,https`) before saving, because escaping alone does not block a `javascript:` link.

---

### 29. Use parameter bindings in raw SQL

**Rule:** When you must write raw SQL (`whereRaw`, `selectRaw`, `orderByRaw`, `DB::select`), pass user values as bindings. Never concatenate them into the SQL string. Whitelist column names and sort directions.

**Why:** The query builder and Eloquent use prepared statements and are safe by default. Raw expressions bypass that protection. Concatenating `$request->input('search')` into SQL is a classic SQL injection.

❌ **Bad**

```php
$users = DB::select("SELECT * FROM users WHERE email = '".$request->input('email')."'");

$products = Product::whereRaw("name LIKE '%".$request->search."%'")->get();

$products = Product::orderByRaw($request->input('sort'))->get();
```

✅ **Good**

```php
$users = DB::select('SELECT * FROM users WHERE email = ?', [$request->input('email')]);

$products = Product::where('name', 'like', '%'.$request->input('search').'%')->get();

$products = Product::whereRaw('LOWER(name) LIKE ?', ['%'.strtolower($request->input('search')).'%'])->get();

// Column names cannot be bound, so whitelist them:
$sort = in_array($request->input('sort'), ['name', 'price', 'created_at'], true)
    ? $request->input('sort')
    : 'created_at';

$direction = $request->input('direction') === 'asc' ? 'asc' : 'desc';

$products = Product::orderBy($sort, $direction)->get();
```

---

### 30. Authorize every action with policies

**Rule:** Check that the current user may perform the action on the specific record, using a policy, for every route that reads or changes data. Being logged in is not the same as being allowed.

**Why:** The most common real-world Laravel vulnerability is an insecure direct object reference: `/invoices/42` works for any logged-in user who changes the number in the URL. A policy method per action makes the rule explicit and testable.

❌ **Bad**

```php
public function show(Invoice $invoice): View
{
    // Any authenticated user can view any invoice.
    return view('invoices.show', compact('invoice'));
}
```

✅ **Good**

```php
<?php

// app/Policies/InvoicePolicy.php (php artisan make:policy InvoicePolicy --model=Invoice)
namespace App\Policies;

use App\Models\Invoice;
use App\Models\User;

class InvoicePolicy
{
    public function view(User $user, Invoice $invoice): bool
    {
        return $invoice->user_id === $user->id;
    }

    public function update(User $user, Invoice $invoice): bool
    {
        return $invoice->user_id === $user->id && ! $invoice->isPaid();
    }
}
```

```php
// In the controller
public function show(Invoice $invoice): View
{
    Gate::authorize('view', $invoice);

    return view('invoices.show', compact('invoice'));
}
```

```php
// Or on the route
Route::get('/invoices/{invoice}', [InvoiceController::class, 'show'])
    ->can('view', 'invoice');
```

Laravel discovers the policy automatically when it follows the naming convention (`App\Models\Invoice` and `App\Policies\InvoicePolicy`). In Blade, hide buttons with `@can('update', $invoice)`, but always enforce the check on the server as well.

---

### 31. Validate file uploads and store them with generated names

**Rule:** Validate the type and size of every upload, store files with a generated name, and keep private files on a non-public disk.

**Why:** Trusting the client's file name and extension lets attackers upload a `shell.php` into your public folder or overwrite another user's file. Private documents stored in `public/` can be downloaded by anyone who guesses the URL.

❌ **Bad**

```php
$file = $request->file('document');

$file->move(public_path('uploads'), $file->getClientOriginalName());
```

✅ **Good**

```php
$request->validate([
    'avatar' => ['required', 'image', 'mimes:jpg,png,webp', 'max:2048'], // max in kilobytes
    'document' => ['required', File::types(['pdf'])->max(5 * 1024)],
]);

// Public file, unique generated name, on the "public" disk:
$avatarPath = $request->file('avatar')->store('avatars', 'public');

// Private file on the default "local" disk (storage/app/private in new apps):
$documentPath = $request->file('document')->store('documents');
```

```php
// Serve private files only after an authorization check
public function download(Document $document): StreamedResponse
{
    Gate::authorize('view', $document);

    return Storage::download($document->path, $document->original_name);
}
```

`File` here is `Illuminate\Validation\Rules\File`. The `mimes` and `File::types()` rules inspect the file contents to guess the MIME type, not just the extension.

---

### 32. Rate limit login and other sensitive endpoints

**Rule:** Apply rate limits to login, registration, password reset, OTP verification, contact forms and any public API.

**Why:** Without a limit, an attacker can try thousands of passwords or OTP codes per minute, or flood your contact form and mail server. Laravel's rate limiter is built in and takes a few lines to set up.

❌ **Bad**

```php
Route::post('/login', [LoginController::class, 'store']);
Route::post('/otp/verify', [OtpController::class, 'verify']);
```

✅ **Good**

```php
// app/Providers/AppServiceProvider.php
public function boot(): void
{
    RateLimiter::for('login', function (Request $request) {
        return Limit::perMinute(5)->by(Str::lower($request->input('email')).'|'.$request->ip());
    });

    RateLimiter::for('otp', function (Request $request) {
        return Limit::perMinute(3)->by($request->user()?->id ?: $request->ip());
    });
}
```

```php
// routes/web.php
Route::post('/login', [LoginController::class, 'store'])->middleware('throttle:login');
Route::post('/otp/verify', [OtpController::class, 'verify'])->middleware('throttle:otp');
```

When the limit is exceeded, Laravel responds with HTTP 429 Too Many Requests. The official starter kits already throttle login attempts; check yours before adding a second limiter.

---

### 33. Use signed URLs for links that must not be tampered with

**Rule:** For links sent by email or shared outside the app (unsubscribe, download, invitation, approve), generate a signed (and usually temporary) URL and protect the route with the `signed` middleware.

**Why:** A plain `/unsubscribe/42` link lets anyone unsubscribe user 43 by editing the number. A signed URL contains a hash of the full URL, so any change to it is rejected with a 403.

❌ **Bad**

```php
Route::get('/unsubscribe/{user}', [UnsubscribeController::class, 'store']);

$url = url('/unsubscribe/'.$user->id);
```

✅ **Good**

```php
Route::get('/unsubscribe/{user}', [UnsubscribeController::class, 'store'])
    ->name('unsubscribe')
    ->middleware('signed');

$url = URL::signedRoute('unsubscribe', ['user' => $user]);

// Expires after 7 days:
$url = URL::temporarySignedRoute('unsubscribe', now()->addDays(7), ['user' => $user]);
```

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Performance](04-performance.md) | Next: [Testing](06-testing.md)
