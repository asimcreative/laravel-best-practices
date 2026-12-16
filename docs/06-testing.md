# Laravel Testing Best Practices

Good tests let you upgrade Laravel, refactor and deploy on a Friday without fear. The examples use PHPUnit syntax; every practice applies equally to Pest.

[Back to the full list](../README.md#table-of-contents) | Previous: [Security](05-security.md) | Next: [APIs](07-apis.md)

## Contents

- [34. Write feature tests for your HTTP endpoints](#34-write-feature-tests-for-your-http-endpoints)
- [35. Build test data with factories and states](#35-build-test-data-with-factories-and-states)
- [36. Fake mail, queues, notifications and events](#36-fake-mail-queues-notifications-and-events)
- [37. Fake external HTTP calls and block stray requests](#37-fake-external-http-calls-and-block-stray-requests)
- [38. Test the unhappy paths: validation, authorization and edge cases](#38-test-the-unhappy-paths-validation-authorization-and-edge-cases)
- [39. Control time in tests instead of depending on the clock](#39-control-time-in-tests-instead-of-depending-on-the-clock)

---

### 34. Write feature tests for your HTTP endpoints

**Rule:** Test your application through its routes with Laravel's HTTP testing helpers, using a real database (usually SQLite in memory or a dedicated test database) and the `RefreshDatabase` trait.

**Why:** A feature test exercises routing, middleware, validation, authorization, the database and the response in one go. It catches the bugs users actually see and survives refactoring of the internals. Pure unit tests are still useful for isolated logic (a price calculator, a rule class), but feature tests give the most confidence per line in a typical Laravel app.

❌ **Bad**

```php
public function test_store(): void
{
    $controller = new PostController();
    $request = new Request(['title' => 'Hello']);

    $controller->store($request); // bypasses routing, middleware, validation and auth

    $this->assertTrue(true);
}
```

✅ **Good**

```php
<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CreatePostTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_author_can_create_a_post(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post('/posts', [
            'title' => 'Hello Karachi',
            'body' => 'First post.',
        ]);

        $response->assertRedirect();
        $this->assertDatabaseHas('posts', [
            'user_id' => $user->id,
            'title' => 'Hello Karachi',
        ]);
    }
}
```

---

### 35. Build test data with factories and states

**Rule:** Create models in tests with factories. Describe meaningful variations (unpaid, admin, suspended) as factory states instead of overriding the same attributes in every test.

**Why:** Manual `Model::create([...])` calls in every test break whenever a required column is added. Factories give valid defaults in one place, and named states make tests read like requirements.

❌ **Bad**

```php
$user = User::create([
    'name' => 'Test',
    'email' => 'test@example.com',
    'password' => bcrypt('password'),
]);

$invoice = Invoice::create([
    'user_id' => $user->id,
    'number' => 'INV-1',
    'total' => 5000,
    'paid_at' => null,
    'due_at' => now()->subDays(3),
]);
```

✅ **Good**

```php
// database/factories/InvoiceFactory.php
public function definition(): array
{
    return [
        'user_id' => User::factory(),
        'number' => 'INV-'.fake()->unique()->numberBetween(1000, 9999),
        'total' => fake()->numberBetween(1000, 100000),
        'due_at' => now()->addDays(14),
        'paid_at' => null,
    ];
}

public function overdue(): static
{
    return $this->state(fn (array $attributes) => [
        'due_at' => now()->subDays(3),
    ]);
}

public function paid(): static
{
    return $this->state(fn (array $attributes) => [
        'paid_at' => now(),
    ]);
}
```

```php
// In a test
$invoice = Invoice::factory()->overdue()->create();

$user = User::factory()->has(Invoice::factory()->paid()->count(3))->create();
```

---

### 36. Fake mail, queues, notifications and events

**Rule:** Use `Mail::fake()`, `Queue::fake()`, `Notification::fake()`, `Event::fake()` and `Storage::fake()` and assert on what was sent or dispatched.

**Why:** Tests should not send real emails or depend on a running queue worker. The fakes record what your code tried to do, so you can assert the right thing happened, to the right recipient, without side effects.

❌ **Bad**

```php
public function test_order_confirmation(): void
{
    // Sends a real email (or fails without SMTP) and asserts nothing about it.
    $this->actingAs($user)->post('/orders', $payload);

    $this->assertTrue(true);
}
```

✅ **Good**

```php
public function test_placing_an_order_queues_the_confirmation_email(): void
{
    Mail::fake();
    Queue::fake();

    $user = User::factory()->create();
    $product = Product::factory()->create(['stock' => 5]);

    $this->actingAs($user)->post('/orders', [
        'items' => [['product_id' => $product->id, 'quantity' => 1]],
    ])->assertRedirect();

    Mail::assertQueued(OrderPlaced::class, function (OrderPlaced $mail) use ($user) {
        return $mail->hasTo($user->email);
    });

    Queue::assertPushed(SyncOrderToErp::class);
}
```

---

### 37. Fake external HTTP calls and block stray requests

**Rule:** Fake every outgoing HTTP call made with Laravel's `Http` client, and call `Http::preventStrayRequests()` so any unfaked request fails the test.

**Why:** Tests that call real APIs are slow, flaky, can cost money and may even change real data (charging a card, sending an SMS). Preventing stray requests guarantees nothing slips through.

❌ **Bad**

```php
public function test_exchange_rate_is_saved(): void
{
    // Calls the real rates API on every test run.
    $this->artisan('rates:sync')->assertSuccessful();

    $this->assertDatabaseCount('exchange_rates', 1);
}
```

✅ **Good**

```php
public function test_exchange_rate_is_saved(): void
{
    Http::preventStrayRequests();

    Http::fake([
        'api.example-rates.com/*' => Http::response(['base' => 'USD', 'rates' => ['PKR' => 280.5]]),
    ]);

    $this->artisan('rates:sync')->assertSuccessful();

    $this->assertDatabaseHas('exchange_rates', ['currency' => 'PKR']);

    Http::assertSent(fn ($request) => str_contains($request->url(), 'api.example-rates.com'));
}
```

You can call `Http::preventStrayRequests()` once in the `setUp()` method of your base `TestCase` to apply it to the whole suite.

---

### 38. Test the unhappy paths: validation, authorization and edge cases

**Rule:** For each important endpoint, test that invalid input is rejected and that users without permission are blocked, not only that the happy path works.

**Why:** Authorization bugs are security bugs, and they rarely show up in manual testing because you usually test as an admin. A two-line test per policy rule keeps them from coming back.

❌ **Bad**

```php
// The only test for invoices: the owner can view their invoice.
public function test_owner_can_view_invoice(): void
{
    $invoice = Invoice::factory()->create();

    $this->actingAs($invoice->user)->get("/invoices/{$invoice->id}")->assertOk();
}
```

✅ **Good**

```php
public function test_owner_can_view_invoice(): void
{
    $invoice = Invoice::factory()->create();

    $this->actingAs($invoice->user)->get("/invoices/{$invoice->id}")->assertOk();
}

public function test_other_users_cannot_view_invoice(): void
{
    $invoice = Invoice::factory()->create();

    $this->actingAs(User::factory()->create())
        ->get("/invoices/{$invoice->id}")
        ->assertForbidden();
}

public function test_guests_are_redirected_to_login(): void
{
    $invoice = Invoice::factory()->create();

    $this->get("/invoices/{$invoice->id}")->assertRedirect('/login');
}

public function test_title_is_required(): void
{
    $this->actingAs(User::factory()->create())
        ->post('/posts', ['title' => '', 'body' => 'Text'])
        ->assertInvalid(['title']);
}
```

---

### 39. Control time in tests instead of depending on the clock

**Rule:** When behaviour depends on the current time (expiry, trials, scheduled posts, "overdue"), set the time explicitly with `$this->travelTo()` or `$this->travel()`.

**Why:** Tests that depend on the real clock pass today and fail at midnight, at the end of the month or in a different timezone. Freezing time makes them deterministic.

❌ **Bad**

```php
public function test_trial_expires(): void
{
    $user = User::factory()->create(['trial_ends_at' => now()->addDays(14)]);

    sleep(2); // and hope the boundary works out

    $this->assertTrue($user->onTrial());
}
```

✅ **Good**

```php
public function test_trial_expires_after_fourteen_days(): void
{
    $this->travelTo(now()->startOfDay());

    $user = User::factory()->create(['trial_ends_at' => now()->addDays(14)]);

    $this->assertTrue($user->onTrial());

    $this->travel(15)->days();

    $this->assertFalse($user->fresh()->onTrial());
}
```

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Security](05-security.md) | Next: [APIs](07-apis.md)
