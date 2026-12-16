# Laravel Naming Conventions

Laravel relies on naming conventions to wire things together automatically: table names, foreign keys, policies, route model binding and component tags. Following them means less configuration and code that every Laravel developer can read.

[Back to the full list](../README.md#table-of-contents) | Previous: [Blade and Frontend](10-blade-and-frontend.md) | Next: [Code Style](12-code-style.md)

## Contents

- [Naming conventions cheat sheet](#naming-conventions-cheat-sheet)
- [63. Name models in singular and tables in plural](#63-name-models-in-singular-and-tables-in-plural)
- [64. Use snake_case columns and conventional foreign keys](#64-use-snake_case-columns-and-conventional-foreign-keys)
- [65. Name relationships after what they return](#65-name-relationships-after-what-they-return)
- [66. Name controllers after a resource and use named routes](#66-name-controllers-after-a-resource-and-use-named-routes)
- [67. Name events in the past tense and jobs as commands](#67-name-events-in-the-past-tense-and-jobs-as-commands)
- [68. Name Blade components and views in kebab-case](#68-name-blade-components-and-views-in-kebab-case)

---

## Naming conventions cheat sheet

| What | Convention | ✅ Good | ❌ Bad |
| --- | --- | --- | --- |
| Model | singular, PascalCase | `OrderItem` | `OrderItems`, `order_item` |
| Table | plural, snake_case | `order_items` | `OrderItems`, `order_item` |
| Pivot table | both models singular, alphabetical order | `post_tag` | `posts_tags`, `tag_post` |
| Column | snake_case | `published_at` | `publishedAt`, `PublishedAt` |
| Foreign key | singular model name + `_id` | `user_id` | `userId`, `users_id`, `uid` |
| Primary key | `id` | `id` | `post_id` on the `posts` table |
| Controller | singular resource + `Controller` | `PostController` | `PostsController`, `Posts` |
| Route URL | plural, kebab-case | `/blog-posts` | `/blogPosts`, `/blog_posts` |
| Route name | resource name, dot notation | `posts.index`, `blog-posts.show` | `postsIndex`, `showPost` |
| Method | camelCase | `markAsPaid()` | `mark_as_paid()` |
| Variable / property | camelCase | `$activeUsers` | `$active_users`, `$au` |
| Config key | snake_case | `config('shop.admin_email')` | `config('shop.adminEmail')` |
| Blade component | kebab-case file, `<x-...>` tag | `primary-button.blade.php` | `PrimaryButton.blade.php` |
| Enum | singular, PascalCase cases | `OrderStatus::Shipped` | `OrderStatuses::SHIPPED_STATUS` |
| Event | past tense | `OrderShipped` | `ShipOrder`, `OrderShipEvent` |
| Job | imperative command | `SendInvoiceReminder` | `InvoiceReminderJob` |
| Form Request | action + model + `Request` | `StorePostRequest` | `PostValidation` |
| Policy | model + `Policy` | `PostPolicy` | `PostsPermissions` |
| Migration | describes the change | `add_sku_to_products_table` | `update_products`, `fix` |

These are the conventions the framework expects or that its generators and documentation use. Some teams prefer variations (for example snake_case view names); what matters most is that a project picks one style and uses it everywhere.

---

### 63. Name models in singular and tables in plural

**Rule:** A model is a singular PascalCase noun (`Invoice`, `OrderItem`). Its table is the plural snake_case form (`invoices`, `order_items`). A pivot table joins the two singular names in alphabetical order (`post_tag`, `role_user`).

**Why:** Eloquent derives the table name from the model, and `belongsToMany()` derives the pivot table from the two models. Follow the convention and you never need `$table` or extra relationship arguments.

❌ **Bad**

```php
class Orders extends Model
{
    protected $table = 'tbl_order';
}

class Post extends Model
{
    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'posts_tags_map', 'postid', 'tagid');
    }
}
```

✅ **Good**

```php
class Order extends Model
{
    // uses the "orders" table automatically
}

class Post extends Model
{
    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class); // uses "post_tag" with post_id and tag_id
    }
}
```

When you work with a legacy database you cannot rename, setting `$table` and the keys explicitly is the right call. Just do not invent non-standard names in a new project.

---

### 64. Use snake_case columns and conventional foreign keys

**Rule:** Name columns in snake_case. Foreign keys are the singular related model name plus `_id` (`customer_id`). Booleans read as a yes/no question (`is_active`, `has_paid`), and timestamps end in `_at` (`published_at`, `cancelled_at`).

**Why:** `belongsTo()` and `hasMany()` guess foreign keys from these names, `foreignId()->constrained()` guesses the table, and consistent suffixes tell the reader the type of a column without opening the migration.

❌ **Bad**

```php
Schema::create('orders', function (Blueprint $table) {
    $table->id();
    $table->unsignedBigInteger('custID');
    $table->boolean('active');
    $table->timestamp('cancelDate')->nullable();
    $table->decimal('TotalAmount', 10, 2);
});
```

✅ **Good**

```php
Schema::create('orders', function (Blueprint $table) {
    $table->id();
    $table->foreignId('customer_id')->constrained();
    $table->boolean('is_active')->default(true);
    $table->timestamp('cancelled_at')->nullable();
    $table->decimal('total', 10, 2);
    $table->timestamps();
});
```

---

### 65. Name relationships after what they return

**Rule:** `belongsTo` and `hasOne` relationships use a singular name (`author()`, `profile()`). `hasMany` and `belongsToMany` use a plural name (`comments()`, `roles()`). Always add the return type.

**Why:** `$post->author->name` and `$post->comments->count()` read naturally and tell you whether you get one model or a collection. A singular name for a collection (or the reverse) causes confusing bugs.

❌ **Bad**

```php
public function comment(): HasMany // returns many
{
    return $this->hasMany(Comment::class);
}

public function users() // returns one, no return type
{
    return $this->belongsTo(User::class, 'user_id');
}
```

✅ **Good**

```php
public function comments(): HasMany
{
    return $this->hasMany(Comment::class);
}

public function author(): BelongsTo
{
    return $this->belongsTo(User::class, 'user_id');
}
```

The name `author` is more meaningful than `user` here, so the foreign key is passed explicitly. That is a good reason to break the default; a typo is not.

---

### 66. Name controllers after a resource and use named routes

**Rule:** Controllers are a singular resource name plus `Controller` (`PostController`, `PostCommentController`). Give every route a name and generate URLs with `route()`, never by concatenating strings.

**Why:** When a URL changes, named routes mean you update one line in the routes file instead of every link, redirect and test. Resource routes give you conventional names (`posts.index`, `posts.show`) automatically.

❌ **Bad**

```php
Route::get('/posts/{id}', [PostsController::class, 'show']);

return redirect('/posts/'.$post->id);
```

```blade
<a href="/posts/{{ $post->id }}/edit">Edit</a>
```

✅ **Good**

```php
Route::resource('posts', PostController::class);

return redirect()->route('posts.show', $post);
```

```blade
<a href="{{ route('posts.edit', $post) }}">Edit</a>
```

---

### 67. Name events in the past tense and jobs as commands

**Rule:** An event describes something that happened (`OrderShipped`, `UserRegistered`). A job or listener describes what it does, as a command (`SendShipmentNotification`, `GenerateInvoicePdf`). Do not add redundant suffixes like `Event` or `Job`.

**Why:** Events are facts that other parts of the system react to; jobs are instructions. Naming them this way makes event-driven code read like a sentence: when `OrderShipped`, `SendShipmentNotification`.

❌ **Bad**

```php
class ShipOrderEvent
{
}

class OrderShippedJob implements ShouldQueue
{
}

class EmailListener
{
}
```

✅ **Good**

```php
class OrderShipped
{
    use Dispatchable, SerializesModels;

    public function __construct(public Order $order)
    {
    }
}

class SendShipmentNotification implements ShouldQueue
{
    public function handle(OrderShipped $event): void
    {
        $event->order->customer->notify(new ShipmentSent($event->order));
    }
}
```

---

### 68. Name Blade components and views in kebab-case

**Rule:** Name Blade component files in kebab-case (`primary-button.blade.php`, used as `<x-primary-button>`), and use dot notation with lowercase folders for views (`view('orders.show')`). Pick one style for multi-word view files and keep it.

**Why:** Laravel maps the `<x-primary-button>` tag to `resources/views/components/primary-button.blade.php` (or the `PrimaryButton` class). A name whose casing differs between your code and the disk works on Windows and macOS, whose file systems are usually case-insensitive, and then breaks on a Linux server. Lowercase names avoid the problem entirely.

❌ **Bad**

```php
// resources/views/Orders/ShowOrder.blade.php
return view('Orders.ShowOrder', compact('order'));
```

```blade
{{-- resources/views/components/PrimaryButton.blade.php --}}
<x-PrimaryButton>Save</x-PrimaryButton>
```

✅ **Good**

```php
// resources/views/orders/show.blade.php
return view('orders.show', compact('order'));
```

```blade
{{-- resources/views/components/primary-button.blade.php --}}
<x-primary-button>Save</x-primary-button>

{{-- resources/views/components/forms/input.blade.php --}}
<x-forms.input name="email" />
```

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Blade and Frontend](10-blade-and-frontend.md) | Next: [Code Style](12-code-style.md)
