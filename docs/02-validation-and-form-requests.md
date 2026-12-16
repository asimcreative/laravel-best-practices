# Laravel Validation and Form Request Best Practices

Validate every piece of user input before it reaches your business logic, and keep the rules in one place.

[Back to the full list](../README.md#table-of-contents) | Previous: [Architecture and Controllers](01-architecture-and-controllers.md) | Next: [Eloquent and Database](03-eloquent-and-database.md)

## Contents

- [7. Validate in Form Requests, not in controllers](#7-validate-in-form-requests-not-in-controllers)
- [8. Use only validated data, never $request->all()](#8-use-only-validated-data-never-request-all)
- [9. Use array syntax and Rule objects for complex rules](#9-use-array-syntax-and-rule-objects-for-complex-rules)
- [10. Validate enum values with Rule::enum](#10-validate-enum-values-with-ruleenum)
- [11. Define password rules once with Password::defaults](#11-define-password-rules-once-with-passworddefaults)
- [12. Write reusable custom rules as rule classes](#12-write-reusable-custom-rules-as-rule-classes)

---

### 7. Validate in Form Requests, not in controllers

**Rule:** Create a Form Request (`php artisan make:request StorePostRequest`) for any endpoint that accepts input, and type-hint it in the controller.

**Why:** The rules, the authorization check, custom messages and input preparation live together in one class. The controller only runs when the input is valid, and the same request class can be reused for the web and API endpoint.

❌ **Bad**

```php
public function store(Request $request)
{
    $request->validate([
        'title' => 'required|max:255',
        'body' => 'required',
        'category_id' => 'required|exists:categories,id',
    ]);

    // ...
}
```

✅ **Good**

```php
<?php

namespace App\Http\Requests;

use App\Models\Post;
use Illuminate\Foundation\Http\FormRequest;

class StorePostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Post::class);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'title' => trim((string) $this->input('title')),
        ]);
    }
}
```

```php
public function store(StorePostRequest $request): RedirectResponse
{
    $post = $request->user()->posts()->create($request->validated());

    return redirect()->route('posts.show', $post);
}
```

`prepareForValidation()` is the right place to normalise input (trim, lowercase emails, strip formatting from phone numbers) before the rules run.

---

### 8. Use only validated data, never $request->all()

**Rule:** Pass `$request->validated()` (or `$request->safe()->only([...])`) to your models and actions. Do not use `$request->all()` or `$request->input()` for data you save.

**Why:** `$request->all()` contains every field the client sent, including ones you never validated, such as `is_admin` or `user_id`. Combined with a loose `$fillable` or `$guarded = []`, that is a mass assignment vulnerability. Validated data contains only the keys that have rules.

❌ **Bad**

```php
public function update(UpdateProfileRequest $request)
{
    $request->user()->update($request->all());

    return back();
}
```

✅ **Good**

```php
public function update(UpdateProfileRequest $request): RedirectResponse
{
    $request->user()->update($request->validated());

    // Or only part of it:
    $request->user()->update($request->safe()->only(['name', 'bio']));

    // Or a single validated value:
    $timezone = $request->validated('timezone');

    return back();
}
```

---

### 9. Use array syntax and Rule objects for complex rules

**Rule:** Write rules as arrays and use the `Rule` class for rules that take parameters, such as `unique` with an ignored ID, `exists` with extra conditions, or `in`.

**Why:** Pipe-separated strings are hard to read, break when a value contains a comma or pipe, and make it easy to build an injectable string from user input. `Rule` objects are explicit and escape values for you.

❌ **Bad**

```php
public function rules(): array
{
    return [
        'email' => 'required|email|unique:users,email,'.$this->user->id,
        'role' => 'required|in:admin,editor,author',
        'team_id' => 'required|exists:teams,id',
    ];
}
```

✅ **Good**

```php
public function rules(): array
{
    return [
        'email' => [
            'required',
            'email',
            Rule::unique('users')->ignore($this->route('user')),
        ],
        'role' => ['required', Rule::in(['admin', 'editor', 'author'])],
        'team_id' => [
            'required',
            Rule::exists('teams', 'id')->where('company_id', $this->user()->company_id),
        ],
    ];
}
```

The `exists` rule is also scoped to the current user's company, so a user cannot attach a team from another tenant by guessing its ID.

---

### 10. Validate enum values with Rule::enum

**Rule:** When a field maps to a backed enum, validate it with `Rule::enum()` and read it back as an enum with `$request->enum()`.

**Why:** It keeps the list of allowed values in one place, the enum. Adding a new case updates validation automatically, and there is no hand-maintained `in:` list to forget.

❌ **Bad**

```php
'status' => ['required', 'in:pending,shipped,cancelled'],
```

✅ **Good**

```php
use App\Enums\OrderStatus;
use Illuminate\Validation\Rule;

$rules = [
    'status' => ['required', Rule::enum(OrderStatus::class)],
];

// Allow only some cases:
$rules = [
    'status' => ['required', Rule::enum(OrderStatus::class)->only([OrderStatus::Pending, OrderStatus::Cancelled])],
];

// Get an OrderStatus instance (or null) from the request:
$status = $request->enum('status', OrderStatus::class);
```

---

### 11. Define password rules once with Password::defaults

**Rule:** Configure your password policy once in a service provider with `Password::defaults()`, then use `Password::defaults()` in every rule that accepts a new password.

**Why:** Registration, password reset and "change password" forms must all enforce the same policy. Copying `min:8|regex:...` into three places guarantees they drift apart. The `Password` rule object also supports `uncompromised()`, which checks the password against the Have I Been Pwned breached-password database using k-anonymity.

❌ **Bad**

```php
// RegisterRequest
'password' => 'required|min:6|confirmed',

// ResetPasswordRequest
'password' => 'required|min:8|confirmed|regex:/[0-9]/',
```

✅ **Good**

```php
// app/Providers/AppServiceProvider.php
public function boot(): void
{
    Password::defaults(function () {
        $rule = Password::min(8);

        return $this->app->isProduction()
            ? $rule->letters()->mixedCase()->numbers()->uncompromised()
            : $rule;
    });
}
```

```php
// Any Form Request that sets a password
'password' => ['required', 'confirmed', Password::defaults()],
```

---

### 12. Write reusable custom rules as rule classes

**Rule:** When a validation check is used in more than one place, or is more than one line, put it in a rule class (`php artisan make:rule`) that implements `ValidationRule`.

**Why:** Closures inside `rules()` cannot be reused or tested on their own. A rule class has a name that documents intent (`new PakistaniMobileNumber`), can be unit tested, and keeps Form Requests short.

❌ **Bad**

```php
public function rules(): array
{
    return [
        'phone' => ['required', function (string $attribute, mixed $value, Closure $fail) {
            if (! preg_match('/^(\+92|0)3\d{9}$/', $value)) {
                $fail('The phone number is invalid.');
            }
        }],
    ];
}
```

✅ **Good**

```php
<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class PakistaniMobileNumber implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || ! preg_match('/^(\+92|0)3\d{9}$/', $value)) {
            $fail('The :attribute must be a valid Pakistani mobile number.');
        }
    }
}
```

```php
'phone' => ['required', new PakistaniMobileNumber],
```

Inline closures are fine for a one-off check that will never be reused. Move them into a class as soon as you copy one.

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Architecture and Controllers](01-architecture-and-controllers.md) | Next: [Eloquent and Database](03-eloquent-and-database.md)
