# Laravel Eloquent and Database Best Practices

Model, query and migrate your data in a way that is safe, readable and keeps the database consistent.

[Back to the full list](../README.md#table-of-contents) | Previous: [Validation and Form Requests](02-validation-and-form-requests.md) | Next: [Performance](04-performance.md)

## Contents

- [13. Use the casts method for dates, booleans, enums and JSON](#13-use-the-casts-method-for-dates-booleans-enums-and-json)
- [14. Put reusable query constraints in local scopes](#14-put-reusable-query-constraints-in-local-scopes)
- [15. Wrap related writes in a database transaction](#15-wrap-related-writes-in-a-database-transaction)
- [16. Add foreign key constraints and indexes in migrations](#16-add-foreign-key-constraints-and-indexes-in-migrations)
- [17. Never edit a migration that has already run in production](#17-never-edit-a-migration-that-has-already-run-in-production)
- [18. Use firstOrCreate, updateOrCreate and upsert instead of check-then-insert](#18-use-firstorcreate-updateorcreate-and-upsert-instead-of-check-then-insert)
- [19. Create related records through the relationship](#19-create-related-records-through-the-relationship)

---

### 13. Use the casts method for dates, booleans, enums and JSON

**Rule:** Declare attribute casts in the model's `casts()` method so values come out of the model with the right PHP type.

**Why:** Without casts, a `tinyint` column comes back as `0`/`1` (or a string, depending on the driver), dates are plain strings and JSON is a string you have to decode everywhere. Casts convert in both directions, so you read and write real types.

❌ **Bad**

```php
$isActive = $user->is_active == '1';
$expires = Carbon::parse($user->subscription_ends_at);
$settings = json_decode($user->settings, true);

$user->settings = json_encode($settings);
$user->save();
```

✅ **Good**

```php
// app/Models/User.php
protected function casts(): array
{
    return [
        'is_active' => 'boolean',
        'subscription_ends_at' => 'datetime',
        'settings' => 'array',
        'role' => UserRole::class,
        'password' => 'hashed',
        'two_factor_secret' => 'encrypted',
    ];
}
```

```php
if ($user->is_active && $user->subscription_ends_at->isFuture()) {
    // ...
}

$user->settings = [...$user->settings, 'theme' => 'dark'];
$user->save();
```

The `hashed` cast hashes a plain-text password when it is assigned, and `encrypted` encrypts the value at rest with your `APP_KEY`.

---

### 14. Put reusable query constraints in local scopes

**Rule:** When the same `where` clauses appear in more than one query, give them a name with a local scope on the model.

**Why:** "Published posts" should mean the same thing everywhere. If the definition changes (say, scheduled posts are added), you change one method instead of hunting through controllers, jobs and views.

❌ **Bad**

```php
// HomeController
$posts = Post::where('status', 'published')->where('published_at', '<=', now())->latest()->get();

// FeedController
$posts = Post::where('status', 'published')->whereNotNull('published_at')->get(); // slightly different!
```

✅ **Good**

```php
// app/Models/Post.php
public function scopePublished(Builder $query): void
{
    $query->where('status', PostStatus::Published)
        ->where('published_at', '<=', now());
}

public function scopeInCategory(Builder $query, Category $category): void
{
    $query->whereBelongsTo($category);
}
```

```php
$posts = Post::published()->latest('published_at')->get();

$posts = Post::published()->inCategory($category)->paginate();
```

---

### 15. Wrap related writes in a database transaction

**Rule:** When one operation writes to several rows or tables that must all succeed or all fail, run it inside `DB::transaction()`.

**Why:** If the second insert throws, the first one is already saved and your data is half-written: an order without items, money taken from one account but not added to the other. A transaction rolls everything back when an exception is thrown.

❌ **Bad**

```php
$from->decrement('balance', $amount);
// If this line throws, the money has disappeared.
$to->increment('balance', $amount);

Transfer::create(['from_id' => $from->id, 'to_id' => $to->id, 'amount' => $amount]);
```

✅ **Good**

```php
DB::transaction(function () use ($from, $to, $amount) {
    $from = Account::lockForUpdate()->findOrFail($from->id);

    if ($from->balance < $amount) {
        throw new InsufficientBalanceException();
    }

    $from->decrement('balance', $amount);
    $to->increment('balance', $amount);

    Transfer::create(['from_id' => $from->id, 'to_id' => $to->id, 'amount' => $amount]);
});
```

`lockForUpdate()` stops two concurrent requests from reading the same balance and both spending it. Keep transactions short and do not make HTTP calls or send emails inside them.

---

### 16. Add foreign key constraints and indexes in migrations

**Rule:** Use `foreignId()->constrained()` for relationships, decide what happens on delete, and add indexes for columns you filter or sort by.

**Why:** Without a constraint the database happily keeps comments that point to a deleted post. Without an index, a `where('status', ...)` on a large table scans every row. The application layer cannot fully protect integrity on its own.

❌ **Bad**

```php
Schema::create('comments', function (Blueprint $table) {
    $table->id();
    $table->integer('post_id');
    $table->integer('user_id');
    $table->string('status');
    $table->text('body');
    $table->timestamps();
});
```

✅ **Good**

```php
Schema::create('comments', function (Blueprint $table) {
    $table->id();
    $table->foreignId('post_id')->constrained()->cascadeOnDelete();
    $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
    $table->string('status')->index();
    $table->text('body');
    $table->timestamps();

    $table->index(['post_id', 'created_at']);
});
```

`foreignId()` creates an unsigned big integer that matches the type of `id()`, and `constrained()` infers the `posts` and `users` tables from the column names. Foreign key columns get an index automatically in MySQL; the composite index supports "latest comments for a post".

---

### 17. Never edit a migration that has already run in production

**Rule:** Once a migration has been deployed, treat it as immutable. Make further changes with a new migration.

**Why:** Laravel records which migrations have run in the `migrations` table and will never run an edited file again. Your change works on your fresh local database, but production (and every teammate's database) never gets it, and the schemas silently diverge.

❌ **Bad**

```php
// Edited 2026_01_10_000000_create_products_table.php after it was deployed
Schema::create('products', function (Blueprint $table) {
    $table->id();
    $table->string('name');
    $table->string('sku')->unique(); // added later, never reaches production
    $table->timestamps();
});
```

✅ **Good**

```php
<?php

// php artisan make:migration add_sku_to_products_table
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('sku')->nullable()->unique()->after('name');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropUnique(['sku']);
            $table->dropColumn('sku');
        });
    }
};
```

The new column is `nullable()` so the migration works on a table that already has rows. Backfill the data, then make it required in a later migration if needed.

---

### 18. Use firstOrCreate, updateOrCreate and upsert instead of check-then-insert

**Rule:** Use Eloquent's built-in "find or create" methods instead of writing the check and the insert yourself.

**Why:** The manual version is longer and, under concurrent requests, two processes can both see "not found" and both insert. The built-in methods are shorter and clearer. For true race safety, pair them with a unique index on the lookup columns.

❌ **Bad**

```php
$tag = Tag::where('slug', $slug)->first();

if (! $tag) {
    $tag = new Tag();
    $tag->slug = $slug;
    $tag->name = $name;
    $tag->save();
}

$setting = Setting::where('key', 'currency')->first();
if ($setting) {
    $setting->update(['value' => 'PKR']);
} else {
    Setting::create(['key' => 'currency', 'value' => 'PKR']);
}
```

✅ **Good**

```php
$tag = Tag::firstOrCreate(['slug' => $slug], ['name' => $name]);

Setting::updateOrCreate(['key' => 'currency'], ['value' => 'PKR']);

// Many rows in one query (requires a unique index on sku):
Product::upsert(
    [
        ['sku' => 'TSHIRT-RED', 'price' => 1500],
        ['sku' => 'TSHIRT-BLUE', 'price' => 1600],
    ],
    uniqueBy: ['sku'],
    update: ['price'],
);
```

Note that `upsert()` is a single query and does not fire model events, while `updateOrCreate()` does.

---

### 19. Create related records through the relationship

**Rule:** Use relationship methods such as `$user->posts()->create()`, `associate()` and `attach()` instead of setting foreign keys by hand.

**Why:** It is shorter, it reads like the domain ("the user creates a post"), and you cannot accidentally set the wrong foreign key column or forget it. It also means `user_id` does not need to be mass assignable.

❌ **Bad**

```php
$post = Post::create([
    'user_id' => $request->user()->id,
    'title' => $request->validated('title'),
    'body' => $request->validated('body'),
]);

DB::table('post_tag')->insert(['post_id' => $post->id, 'tag_id' => $tagId]);
```

✅ **Good**

```php
$post = $request->user()->posts()->create($request->validated());

$post->tags()->attach($tagId);

// Replace all tags with the given list:
$post->tags()->sync($request->validated('tag_ids'));

// belongsTo side:
$comment->author()->associate($request->user());
$comment->save();
```

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Validation and Form Requests](02-validation-and-form-requests.md) | Next: [Performance](04-performance.md)
