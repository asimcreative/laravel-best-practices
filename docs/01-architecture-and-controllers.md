# Laravel Architecture and Controller Best Practices

How to structure controllers, routes and business logic in a Laravel 12 / 13 application so that it stays easy to read, test and change.

[Back to the full list](../README.md#table-of-contents) | Next: [Validation and Form Requests](02-validation-and-form-requests.md)

## Contents

- [1. Keep controllers thin and move business logic into action classes](#1-keep-controllers-thin-and-move-business-logic-into-action-classes)
- [2. Use resource controllers and conventional route definitions](#2-use-resource-controllers-and-conventional-route-definitions)
- [3. Use single action controllers for endpoints that do one thing](#3-use-single-action-controllers-for-endpoints-that-do-one-thing)
- [4. Use route model binding instead of manual lookups](#4-use-route-model-binding-instead-of-manual-lookups)
- [5. Inject dependencies instead of creating them inside methods](#5-inject-dependencies-instead-of-creating-them-inside-methods)
- [6. Use enums instead of magic strings for statuses and types](#6-use-enums-instead-of-magic-strings-for-statuses-and-types)

---

### 1. Keep controllers thin and move business logic into action classes

**Rule:** A controller method should receive the request, call the code that does the work, and return a response. Put the business logic in an action (or service) class.

**Why:** Fat controllers mix HTTP concerns with business rules. Logic inside a controller cannot be reused from an Artisan command, a queued job or a test without going through HTTP. A small class with one public method is easy to name, test and reuse.

❌ **Bad**

```php
public function store(Request $request)
{
    $request->validate([
        'items' => ['required', 'array'],
        'items.*.product_id' => ['required', 'exists:products,id'],
        'items.*.quantity' => ['required', 'integer', 'min:1'],
    ]);

    $order = new Order();
    $order->user_id = auth()->id();
    $order->status = 'pending';
    $order->save();

    $total = 0;
    foreach ($request->items as $item) {
        $product = Product::find($item['product_id']);
        $order->items()->create([
            'product_id' => $product->id,
            'quantity' => $item['quantity'],
            'price' => $product->price,
        ]);
        $total += $product->price * $item['quantity'];
        $product->decrement('stock', $item['quantity']);
    }

    $order->update(['total' => $total]);
    Mail::to($request->user())->send(new OrderPlaced($order));

    return redirect()->route('orders.show', $order);
}
```

✅ **Good**

```php
// app/Http/Controllers/OrderController.php
public function store(StoreOrderRequest $request, PlaceOrder $placeOrder): RedirectResponse
{
    $order = $placeOrder->handle($request->user(), $request->validated('items'));

    return redirect()->route('orders.show', $order);
}
```

```php
<?php

// app/Actions/PlaceOrder.php
namespace App\Actions;

use App\Mail\OrderPlaced;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

class PlaceOrder
{
    /**
     * @param  array<int, array{product_id: int, quantity: int}>  $items
     */
    public function handle(User $user, array $items): Order
    {
        $order = DB::transaction(function () use ($user, $items) {
            $order = $user->orders()->create(['status' => 'pending', 'total' => 0]);

            foreach ($items as $item) {
                $product = Product::lockForUpdate()->findOrFail($item['product_id']);

                $order->items()->create([
                    'product_id' => $product->id,
                    'quantity' => $item['quantity'],
                    'price' => $product->price,
                ]);

                $product->decrement('stock', $item['quantity']);
            }

            $order->update(['total' => $order->items()->sum(DB::raw('price * quantity'))]);

            return $order;
        });

        Mail::to($user)->queue(new OrderPlaced($order));

        return $order;
    }
}
```

The validation moved to a Form Request (see [practice 7](02-validation-and-form-requests.md#7-validate-in-form-requests-not-in-controllers)) and the action can now be called from anywhere.

---

### 2. Use resource controllers and conventional route definitions

**Rule:** For CRUD, use `Route::resource()` (or `Route::apiResource()`) and the seven standard method names: `index`, `create`, `store`, `show`, `edit`, `update`, `destroy`.

**Why:** Every Laravel developer already knows what `PostController@update` does and which URL and route name it has. Custom names like `savePost` or `deletePostNow` make the codebase harder to navigate, and the resource helper gives you consistent route names (`posts.index`, `posts.store`, ...) for free.

❌ **Bad**

```php
Route::get('/posts/all', [PostController::class, 'getAllPosts']);
Route::get('/posts/new', [PostController::class, 'newPostForm']);
Route::post('/posts/save', [PostController::class, 'savePost']);
Route::get('/posts/view/{id}', [PostController::class, 'viewPost']);
Route::post('/posts/update/{id}', [PostController::class, 'updatePost']);
Route::get('/posts/delete/{id}', [PostController::class, 'deletePost']);
```

✅ **Good**

```php
Route::resource('posts', PostController::class);

// Only some actions:
Route::resource('photos', PhotoController::class)->only(['index', 'show']);

// JSON API without the create/edit form routes:
Route::apiResource('comments', CommentController::class);
```

Note the bad example also deletes a record with a `GET` request, which can be triggered by a link preview or a crawler. Resource routes use `DELETE`.

If you need an extra action, it is often a sign of a missing resource. "Publish a post" can be a `PostPublicationController` with `store` and `destroy`, instead of `PostController@publish` and `PostController@unpublish`.

---

### 3. Use single action controllers for endpoints that do one thing

**Rule:** When a controller would only ever have one method, make it an invokable controller with `__invoke()`.

**Why:** Dumping unrelated endpoints (dashboard, export, webhook) into a "misc" controller makes it grow forever. An invokable controller has an obvious name, a single responsibility and a short route definition.

❌ **Bad**

```php
class PageController extends Controller
{
    public function dashboard() { /* ... */ }

    public function exportUsers() { /* ... */ }

    public function stripeWebhook() { /* ... */ }

    public function sitemap() { /* ... */ }
}
```

✅ **Good**

```php
<?php

namespace App\Http\Controllers;

use App\Exports\UsersExport;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportUsersController extends Controller
{
    public function __invoke(UsersExport $export): StreamedResponse
    {
        return $export->download('users.csv');
    }
}
```

```php
Route::get('/users/export', ExportUsersController::class)->name('users.export');
```

Create one with `php artisan make:controller ExportUsersController --invokable`.

---

### 4. Use route model binding instead of manual lookups

**Rule:** Type-hint the model in the controller method and let Laravel resolve it from the route parameter. Use a custom key or scoped bindings when you need them.

**Why:** Manual `find()` calls repeat the same code in every method and are easy to get wrong (forgetting the 404, forgetting to scope a child to its parent). Route model binding returns a 404 automatically when the record does not exist.

❌ **Bad**

```php
// Route::get('/users/{userId}/posts/{postId}', ...)
public function show($userId, $postId)
{
    $user = User::find($userId);

    if (! $user) {
        abort(404);
    }

    // Any post id works here, even one that belongs to another user.
    $post = Post::find($postId);

    return view('posts.show', compact('user', 'post'));
}
```

✅ **Good**

```php
// routes/web.php
Route::get('/users/{user}/posts/{post:slug}', [UserPostController::class, 'show'])
    ->scopeBindings();
```

```php
// app/Http/Controllers/UserPostController.php
public function show(User $user, Post $post): View
{
    return view('posts.show', compact('user', 'post'));
}
```

`{post:slug}` resolves the post by its `slug` column, and `scopeBindings()` makes Laravel look the post up through `$user->posts()`, so a post that belongs to someone else returns a 404. When a nested binding uses a custom key, Laravel scopes it automatically; `scopeBindings()` makes that explicit and also covers `{post}` without a custom key.

---

### 5. Inject dependencies instead of creating them inside methods

**Rule:** Ask for your own services through the constructor (or the method signature) and let the service container build them. Register anything that needs configuration in a service provider.

**Why:** `new` inside a method hides the dependency, hard-codes its configuration and makes it impossible to swap for a fake in tests. Injection makes dependencies visible and replaceable.

❌ **Bad**

```php
class InvoiceController extends Controller
{
    public function send(Invoice $invoice)
    {
        $sms = new SmsClient('hard-coded-api-key', 'https://api.example-sms.com');
        $sms->send($invoice->customer->phone, "Invoice {$invoice->number} is ready.");

        return back();
    }
}
```

✅ **Good**

```php
<?php

// app/Providers/AppServiceProvider.php
namespace App\Providers;

use App\Services\SmsClient;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(SmsClient::class, fn () => new SmsClient(
            apiKey: config('services.sms.key'),
            baseUrl: config('services.sms.url'),
        ));
    }
}
```

```php
<?php

// app/Http/Controllers/InvoiceNotificationController.php
namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Services\SmsClient;
use Illuminate\Http\RedirectResponse;

class InvoiceNotificationController extends Controller
{
    public function __construct(private readonly SmsClient $sms)
    {
    }

    public function store(Invoice $invoice): RedirectResponse
    {
        $this->sms->send($invoice->customer->phone, "Invoice {$invoice->number} is ready.");

        return back();
    }
}
```

In a test you can now replace the client with `$this->mock(SmsClient::class)` or bind a fake implementation. Classes with no configuration (like the `PlaceOrder` action above) need no registration at all; the container builds them automatically.

---

### 6. Use enums instead of magic strings for statuses and types

**Rule:** Represent a fixed set of values (order status, user role, payment method) with a backed PHP enum and cast the model attribute to it.

**Why:** Strings like `'pending'` and `'shiped'` are scattered through the code and a typo is a silent bug. An enum gives you autocompletion, a single list of allowed values, a place for related behaviour (labels, colours) and works with validation and casting.

❌ **Bad**

```php
if ($order->status == 'shiped') { // typo, never true
    // ...
}

$order->update(['status' => 'canceled']); // or was it 'cancelled'?
```

✅ **Good**

```php
<?php

// app/Enums/OrderStatus.php
namespace App\Enums;

enum OrderStatus: string
{
    case Pending = 'pending';
    case Shipped = 'shipped';
    case Cancelled = 'cancelled';

    public function label(): string
    {
        return match ($this) {
            self::Pending => 'Pending',
            self::Shipped => 'Shipped',
            self::Cancelled => 'Cancelled',
        };
    }
}
```

```php
// app/Models/Order.php
protected function casts(): array
{
    return [
        'status' => OrderStatus::class,
    ];
}
```

```php
if ($order->status === OrderStatus::Shipped) {
    // ...
}

$order->update(['status' => OrderStatus::Cancelled]);
```

Validate incoming values with `Rule::enum(OrderStatus::class)` (see [practice 10](02-validation-and-form-requests.md#10-validate-enum-values-with-ruleenum)).

---

[Back to the full list](../README.md#table-of-contents) | Next: [Validation and Form Requests](02-validation-and-form-requests.md)
