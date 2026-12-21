# Laravel API Best Practices

Build JSON APIs that are predictable for the people who consume them: stable response shapes, correct status codes, pagination and proper authentication.

[Back to the full list](../README.md#table-of-contents) | Previous: [Testing](06-testing.md) | Next: [Queues and Jobs](08-queues-and-jobs.md)

## Contents

- [40. Return API Resources, not raw models](#40-return-api-resources-not-raw-models)
- [41. Use whenLoaded and conditional attributes in resources](#41-use-whenloaded-and-conditional-attributes-in-resources)
- [42. Use the correct HTTP status codes](#42-use-the-correct-http-status-codes)
- [43. Paginate collection endpoints](#43-paginate-collection-endpoints)
- [44. Version your API from the first release](#44-version-your-api-from-the-first-release)
- [45. Always return JSON errors from API routes](#45-always-return-json-errors-from-api-routes)

---

### 40. Return API Resources, not raw models

**Rule:** Transform models into JSON with API Resource classes (`php artisan make:resource PostResource`) instead of returning Eloquent models or arrays straight from the controller.

**Why:** Returning a model exposes every column, including ones added later that you never meant to publish (internal notes, cost price, tokens). Renaming a database column also silently breaks every client. A resource is an explicit contract between your database and your API.

❌ **Bad**

```php
public function show(User $user)
{
    return $user; // every visible column, current and future
}
```

✅ **Good**

```php
<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'avatar_url' => $this->avatar_url,
            'joined_at' => $this->created_at->toIso8601String(),
        ];
    }
}
```

```php
public function show(User $user): UserResource
{
    return new UserResource($user);
}
```

---

### 41. Use whenLoaded and conditional attributes in resources

**Rule:** Include relationships in a resource with `whenLoaded()` and sensitive or optional fields with `when()`, so the resource never triggers extra queries or leaks data on its own.

**Why:** Accessing `$this->author` inside a resource lazy loads the relationship for every item in a collection, which is an N+1 problem hidden in your API layer. `whenLoaded()` includes the relationship only when the controller eager loaded it.

❌ **Bad**

```php
public function toArray(Request $request): array
{
    return [
        'id' => $this->id,
        'title' => $this->title,
        'author' => new UserResource($this->author),     // query per post
        'comments' => CommentResource::collection($this->comments), // another one
        'internal_notes' => $this->internal_notes,       // shown to everyone
    ];
}
```

✅ **Good**

```php
public function toArray(Request $request): array
{
    return [
        'id' => $this->id,
        'title' => $this->title,
        'author' => new UserResource($this->whenLoaded('author')),
        'comments' => CommentResource::collection($this->whenLoaded('comments')),
        'comments_count' => $this->whenCounted('comments'),
        'internal_notes' => $this->when($request->user()?->isAdmin(), $this->internal_notes),
    ];
}
```

```php
// Controller decides what to load
return PostResource::collection(
    Post::with('author')->withCount('comments')->paginate()
);
```

---

### 42. Use the correct HTTP status codes

**Rule:** Respond with status codes that describe what happened: `201` when something was created, `204` for a successful response with no body, `404` when not found, `403` when not allowed, `422` for validation errors. Never return `200` with `"success": false`.

**Why:** HTTP clients, monitoring tools, caches and frontend libraries all make decisions based on the status code. A `200` that actually means "error" breaks retries, error tracking and every `if (response.ok)` in the frontend.

❌ **Bad**

```php
public function store(StorePostRequest $request)
{
    $post = Post::create($request->validated());

    return response()->json(['success' => true, 'data' => $post], 200);
}

public function destroy(Post $post)
{
    if ($post->user_id !== auth()->id()) {
        return response()->json(['success' => false, 'message' => 'Not allowed'], 200);
    }

    $post->delete();

    return response()->json(['success' => true]);
}
```

✅ **Good**

```php
public function store(StorePostRequest $request): JsonResponse
{
    $post = $request->user()->posts()->create($request->validated());

    return (new PostResource($post))
        ->response()
        ->setStatusCode(201);
}

public function destroy(Post $post): Response
{
    Gate::authorize('delete', $post); // throws, rendered as 403

    $post->delete();

    return response()->noContent(); // 204
}
```

Laravel already returns `422` with the error messages for failed validation and `404` for missing route model bindings when the request expects JSON.

---

### 43. Paginate collection endpoints

**Rule:** List endpoints should return paginated resource collections, never an unbounded array.

**Why:** An unpaginated `/api/orders` gets slower every day and eventually times out or exhausts memory. Paginated resource collections also include `links` and `meta` keys, so clients know how to fetch the next page.

❌ **Bad**

```php
public function index()
{
    return OrderResource::collection(Order::all());
}
```

✅ **Good**

```php
public function index(Request $request): AnonymousResourceCollection
{
    $orders = $request->user()
        ->orders()
        ->latest()
        ->paginate(max(1, min($request->integer('per_page', 20), 100)));

    return OrderResource::collection($orders);
}
```

Cap the page size the client can request (here at 100) so nobody can ask for a million rows in one call. Set a lower bound too: with `min()` alone, `?per_page=-1` passes a negative limit, which the query builder ignores, so the query runs without a `LIMIT`. Depending on the database that is a 500 error or the whole table. For infinite scroll or very large tables, `cursorPaginate()` avoids slow `OFFSET` queries.

---

### 44. Version your API from the first release

**Rule:** Put a version in the URL (or a header) from the first public release, for example `/api/v1/...`, and keep the controllers and resources for each version separate.

**Why:** Mobile apps and third-party integrations cannot all update on the day you deploy. A version prefix lets you ship breaking changes in `v2` while `v1` keeps working until clients migrate.

❌ **Bad**

```php
// routes/api.php
Route::get('/orders', [OrderController::class, 'index']);
```

✅ **Good**

```php
// routes/api.php
use App\Http\Controllers\Api\V1;

Route::prefix('v1')->name('v1.')->group(function () {
    Route::apiResource('orders', V1\OrderController::class);
});
```

New Laravel applications do not include `routes/api.php` by default. Run `php artisan install:api` to create it and install Laravel Sanctum for token authentication. Routes in that file are automatically prefixed with `/api`.

---

### 45. Always return JSON errors from API routes

**Rule:** Make sure every error on an API route (validation, authentication, not found, server errors) is returned as JSON, even when the client forgets the `Accept: application/json` header.

**Why:** By default Laravel decides between HTML and JSON based on whether the request expects JSON. A client that does not send the header gets an HTML error page or a redirect to `/login`, which is confusing and hard to debug.

❌ **Bad**

```php
// Every API controller wraps everything in try/catch and invents its own format.
public function show($id)
{
    try {
        return new OrderResource(Order::findOrFail($id));
    } catch (\Exception $e) {
        return response()->json(['error' => $e->getMessage()], 500); // leaks internals
    }
}
```

✅ **Good**

```php
// bootstrap/app.php
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    // ->withRouting(...) and ->withMiddleware(...) as in the default file
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(function (Request $request, Throwable $e) {
            return $request->is('api/*') || $request->expectsJson();
        });
    })
    ->create();
```

```php
// The controller only handles the happy path.
public function show(Order $order): OrderResource
{
    Gate::authorize('view', $order);

    return new OrderResource($order);
}
```

With `APP_DEBUG=false`, Laravel's JSON error responses hide exception details from clients, and the exception is still reported to your logs.

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Testing](06-testing.md) | Next: [Queues and Jobs](08-queues-and-jobs.md)
