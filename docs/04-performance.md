# Laravel Performance Best Practices

Most slow Laravel pages are slow because of the database: too many queries, too much data, or work that should happen in the background. These practices fix the common causes.

[Back to the full list](../README.md#table-of-contents) | Previous: [Eloquent and Database](03-eloquent-and-database.md) | Next: [Security](05-security.md)

## Contents

- [20. Eager load relationships to avoid N+1 queries](#20-eager-load-relationships-to-avoid-n1-queries)
- [21. Prevent lazy loading in development](#21-prevent-lazy-loading-in-development)
- [22. Count and sum in the database with withCount and withSum](#22-count-and-sum-in-the-database-with-withcount-and-withsum)
- [23. Filter in the database, not in PHP collections](#23-filter-in-the-database-not-in-php-collections)
- [24. Process large tables in chunks or lazily](#24-process-large-tables-in-chunks-or-lazily)
- [25. Paginate lists instead of loading every row](#25-paginate-lists-instead-of-loading-every-row)
- [26. Cache expensive results and cache the framework on deploy](#26-cache-expensive-results-and-cache-the-framework-on-deploy)

---

### 20. Eager load relationships to avoid N+1 queries

**Rule:** When you will access a relationship for every model in a list, load it up front with `with()` (or `load()` on an existing collection).

**Why:** Accessing `$post->author` inside a loop runs one query per post. With 50 posts that is 51 queries; eager loading makes it 2, no matter how many posts there are.

❌ **Bad**

```php
$posts = Post::latest()->take(50)->get();

foreach ($posts as $post) {
    echo $post->author->name;          // 1 query per post
    echo $post->category->name;        // 1 more query per post
}
```

✅ **Good**

```php
$posts = Post::with(['author:id,name', 'category'])
    ->latest()
    ->take(50)
    ->get();

foreach ($posts as $post) {
    echo $post->author->name;
    echo $post->category->name;
}
```

`author:id,name` loads only the columns you need. When selecting columns this way, always include the primary key (and any foreign key the relationship needs).

---

### 21. Prevent lazy loading in development

**Rule:** Call `Model::preventLazyLoading()` outside production so an accidental N+1 throws an exception while you develop.

**Why:** N+1 problems are invisible on a local database with ten rows and painful in production with ten thousand. Making lazy loading an error locally catches them before they ship. In production it stays off so a missed case slows a page down instead of breaking it.

❌ **Bad**

```php
// Nothing configured: N+1 queries go unnoticed until production is slow.
public function boot(): void
{
    //
}
```

✅ **Good**

```php
// app/Providers/AppServiceProvider.php
public function boot(): void
{
    Model::preventLazyLoading(! $this->app->isProduction());

    // Or enable all strict checks at once (lazy loading, silently discarded
    // attributes when filling, and accessing missing attributes):
    // Model::shouldBeStrict(! $this->app->isProduction());
}
```

---

### 22. Count and sum in the database with withCount and withSum

**Rule:** Use `withCount()`, `withSum()`, `withAvg()` and friends instead of loading a whole relationship just to count or add it up.

**Why:** `$post->comments->count()` loads every comment model into memory to produce one number. `withCount()` adds a sub-select and returns the number as an attribute.

❌ **Bad**

```php
$posts = Post::with('comments')->get();

foreach ($posts as $post) {
    echo $post->comments->count();
}

$total = $order->items->sum(fn ($item) => $item->price * $item->quantity);
```

✅ **Good**

```php
$posts = Post::withCount('comments')->get();

foreach ($posts as $post) {
    echo $post->comments_count;
}

$customers = User::withSum('orders', 'total')->withCount('orders')->get();
// $customer->orders_sum_total, $customer->orders_count

// Conditional count:
$posts = Post::withCount(['comments as approved_comments_count' => function ($query) {
    $query->where('approved', true);
}])->get();
```

The same applies to existence checks: use `exists()` instead of `count() > 0` or `get()->isNotEmpty()`.

```php
if (Order::where('user_id', $user->id)->where('status', 'pending')->exists()) {
    // ...
}
```

---

### 23. Filter in the database, not in PHP collections

**Rule:** Put `where`, `orderBy` and `limit` on the query builder. Do not load a whole table with `all()` or `get()` and then filter the collection.

**Why:** `User::all()->where(...)` transfers every row from the database, hydrates a model for each one and then throws most of them away. The database can use indexes and return only what you need.

❌ **Bad**

```php
$admins = User::all()->where('role', 'admin');

$latest = Order::all()->sortByDesc('created_at')->take(10);

$emails = User::all()->pluck('email');
```

✅ **Good**

```php
$admins = User::where('role', 'admin')->get();

$latest = Order::latest()->take(10)->get();

$emails = User::pluck('email');
```

Collection methods share names with query builder methods, so this mistake is easy to make. If you see `all()` or `get()` followed by `where`, `sortBy`, `filter` or `take`, move that work into the query.

---

### 24. Process large tables in chunks or lazily

**Rule:** When you need to go through thousands of records (exports, backfills, sending emails), use `chunkById()`, `lazyById()` or `cursor()` instead of `get()`.

**Why:** `get()` loads every row into memory at once and will eventually hit the PHP memory limit. Chunking processes a fixed number of rows at a time. Use the `ById` variants when you update rows while iterating, because plain offset-based `chunk()` can skip records when the result set changes.

❌ **Bad**

```php
$users = User::where('newsletter', true)->get(); // 200,000 models in memory

foreach ($users as $user) {
    $user->update(['newsletter_synced_at' => now()]);
}
```

✅ **Good**

```php
User::where('newsletter', true)->chunkById(500, function ($users) {
    foreach ($users as $user) {
        $user->update(['newsletter_synced_at' => now()]);
    }
});

// Or as a lazy collection, one model at a time, fetched in chunks:
User::where('newsletter', true)->lazyById(500)->each(function (User $user) {
    $user->update(['newsletter_synced_at' => now()]);
});

// When the same update applies to every row, skip models completely:
User::where('newsletter', true)->update(['newsletter_synced_at' => now()]);
```

---

### 25. Paginate lists instead of loading every row

**Rule:** Any list that can grow (admin tables, API collections, search results) should use `paginate()`, `simplePaginate()` or `cursorPaginate()`.

**Why:** A list that loads 30 rows today will load 30,000 next year. Pagination keeps response time and memory flat as data grows. `cursorPaginate()` stays fast on very large tables because it does not use `OFFSET`.

❌ **Bad**

```php
public function index(): View
{
    return view('orders.index', [
        'orders' => Order::with('customer')->latest()->get(),
    ]);
}
```

✅ **Good**

```php
public function index(): View
{
    return view('orders.index', [
        'orders' => Order::with('customer')->latest()->paginate(25),
    ]);
}
```

```blade
@foreach ($orders as $order)
    <x-order-row :order="$order" />
@endforeach

{{ $orders->links() }}
```

---

### 26. Cache expensive results and cache the framework on deploy

**Rule:** Cache the results of expensive queries or API calls with `Cache::remember()` and clear the key when the data changes. In production, run `php artisan optimize` during every deploy.

**Why:** A dashboard statistic that takes 800 ms to compute does not need to be recomputed on every page view. Separately, `optimize` caches configuration, routes, events and views so Laravel does not parse them on every request.

❌ **Bad**

```php
public function index(): View
{
    // Runs a heavy aggregate query on every request.
    $stats = Order::selectRaw('DATE(created_at) as day, SUM(total) as revenue')
        ->where('created_at', '>=', now()->subDays(30))
        ->groupBy('day')
        ->get();

    return view('dashboard', compact('stats'));
}
```

✅ **Good**

```php
public function index(): View
{
    $stats = Cache::remember('dashboard:revenue:30d', now()->addMinutes(10), function () {
        return Order::selectRaw('DATE(created_at) as day, SUM(total) as revenue')
            ->where('created_at', '>=', now()->subDays(30))
            ->groupBy('day')
            ->get()
            ->toArray(); // cache plain data, not model objects
    });

    return view('dashboard', compact('stats'));
}
```

```php
// Clear it when the underlying data changes, for example in an observer:
public function created(Order $order): void
{
    Cache::forget('dashboard:revenue:30d');
}
```

Deploy script:

```bash
# ❌ Bad: nothing cached, every request re-reads config and route files
git pull
composer install

# ✅ Good
git pull
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan optimize
```

Cache arrays, strings and numbers rather than models, collections or other objects. New Laravel 13 applications set `'serializable_classes' => false` in `config/cache.php`, so a cached object comes back as an unusable `__PHP_Incomplete_Class`. If you do need to cache an object, list its class there (`'serializable_classes' => [Money::class]`).

After `config:cache` (part of `optimize`), `env()` returns `null` outside config files. See [practice 52](09-config-and-env.md#52-only-call-env-inside-config-files).

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Eloquent and Database](03-eloquent-and-database.md) | Next: [Security](05-security.md)
