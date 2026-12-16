# Laravel and PHP Code Style Best Practices

Consistent, modern PHP that reads well and lets your editor and static analysis help you.

[Back to the full list](../README.md#table-of-contents) | Previous: [Naming Conventions](11-naming-conventions.md)

## Contents

- [69. Format code automatically with Laravel Pint](#69-format-code-automatically-with-laravel-pint)
- [70. Declare parameter, property and return types](#70-declare-parameter-property-and-return-types)
- [71. Return early instead of nesting conditions](#71-return-early-instead-of-nesting-conditions)
- [72. Use match instead of switch to map values](#72-use-match-instead-of-switch-to-map-values)
- [73. Use constructor property promotion and readonly properties](#73-use-constructor-property-promotion-and-readonly-properties)
- [74. Remove dd(), dump() and commented-out code before committing](#74-remove-dd-dump-and-commented-out-code-before-committing)

---

### 69. Format code automatically with Laravel Pint

**Rule:** Use Laravel Pint, which is included in new Laravel applications, to format code. Run it before committing and agree on one configuration for the team.

**Why:** Arguing about spaces and brace positions in code review wastes everyone's time, and formatting changes mixed into feature commits make diffs hard to read. A formatter makes style a non-issue.

❌ **Bad**

```php
class invoiceService{
  public function Total( $items ){
    $t=0;
      foreach($items as $i){ $t+=$i['price']*$i['qty']; }
    return $t;
  }
}
```

✅ **Good**

```bash
./vendor/bin/pint          # fix all files
./vendor/bin/pint --test   # only report, useful in CI
./vendor/bin/pint --dirty  # only files with uncommitted changes
```

```php
class InvoiceService
{
    public function total(array $items): int
    {
        $total = 0;

        foreach ($items as $item) {
            $total += $item['price'] * $item['qty'];
        }

        return $total;
    }
}
```

Pint uses the `laravel` preset by default. Put any team preferences in a `pint.json` file in the project root so everyone gets the same result.

---

### 70. Declare parameter, property and return types

**Rule:** Add types to method parameters, return values and class properties. Use PHPDoc only for what PHP's type system cannot express, such as the type of items in an array or collection.

**Why:** Types document the code, make the editor's autocompletion useful, let static analysis tools (such as PHPStan with Larastan) find bugs before runtime, and make PHP throw a clear `TypeError` instead of failing somewhere later with a confusing message.

❌ **Bad**

```php
class DiscountCalculator
{
    private $rate;

    public function __construct($rate)
    {
        $this->rate = $rate;
    }

    public function apply($amount, $user = null)
    {
        // returns int? float? null?
    }
}
```

✅ **Good**

```php
class DiscountCalculator
{
    public function __construct(private float $rate)
    {
    }

    public function apply(int $amount, ?User $user = null): int
    {
        if ($user?->isVip()) {
            return (int) round($amount * (1 - $this->rate));
        }

        return $amount;
    }

    /**
     * @param  Collection<int, OrderItem>  $items
     */
    public function applyToItems(Collection $items): int
    {
        return $items->sum(fn (OrderItem $item) => $this->apply($item->subtotal()));
    }
}
```

Storing money as an integer number of the smallest unit (paisa, cents) avoids floating point rounding errors in totals.

---

### 71. Return early instead of nesting conditions

**Rule:** Handle invalid cases and edge cases first with guard clauses that return (or throw), so the main logic is not buried inside nested `if` blocks.

**Why:** Deep nesting forces the reader to keep every condition in their head. Guard clauses flatten the code, put the "happy path" at the lowest indentation level and usually remove the need for `else`.

❌ **Bad**

```php
public function canDownload(User $user, Document $document): bool
{
    if ($user->isActive()) {
        if ($document->isPublished()) {
            if ($user->id === $document->owner_id || $user->isAdmin()) {
                return true;
            } else {
                return false;
            }
        } else {
            return false;
        }
    } else {
        return false;
    }
}
```

✅ **Good**

```php
public function canDownload(User $user, Document $document): bool
{
    if (! $user->isActive() || ! $document->isPublished()) {
        return false;
    }

    return $user->id === $document->owner_id || $user->isAdmin();
}
```

---

### 72. Use match instead of switch to map values

**Rule:** When you map one value to another, use a `match` expression instead of `switch`.

**Why:** `match` uses strict comparison (`===`), returns a value, has no fall-through, and throws an `UnhandledMatchError` when no arm matches, so a new, unhandled value cannot slip through silently. `switch` compares loosely and a forgotten `break` is a classic bug.

❌ **Bad**

```php
switch ($order->status) {
    case 'pending':
        $color = 'yellow';
        break;
    case 'shipped':
        $color = 'green';
    case 'cancelled': // missing break above: shipped orders turn red
        $color = 'red';
        break;
    default:
        $color = 'gray';
}
```

✅ **Good**

```php
$color = match ($order->status) {
    OrderStatus::Pending => 'yellow',
    OrderStatus::Shipped => 'green',
    OrderStatus::Cancelled => 'red',
};
```

With an enum, the `match` above covers every case. Add a new case to the enum and you get an `UnhandledMatchError` (or a static analysis warning) instead of a gray badge that nobody notices.

---

### 73. Use constructor property promotion and readonly properties

**Rule:** Declare and assign constructor dependencies in one place with constructor property promotion. Mark properties `readonly` when they should not change after construction, which is the case for injected services and value objects.

**Why:** It removes three lines of boilerplate per property and makes intent clear: a `readonly` property cannot be reassigned by accident after the object is built.

❌ **Bad**

```php
class ReportGenerator
{
    private ReportRepository $reports;

    private Filesystem $files;

    public function __construct(ReportRepository $reports, Filesystem $files)
    {
        $this->reports = $reports;
        $this->files = $files;
    }
}
```

✅ **Good**

```php
class ReportGenerator
{
    public function __construct(
        private readonly ReportRepository $reports,
        private readonly Filesystem $files,
    ) {
    }
}

final readonly class Money
{
    public function __construct(
        public int $amount,
        public string $currency = 'PKR',
    ) {
    }

    public function add(Money $other): self
    {
        return new self($this->amount + $other->amount, $this->currency);
    }
}
```

`readonly` classes (where every property is readonly) need PHP 8.2 or newer, which Laravel 12 and 13 already require.

---

### 74. Remove dd(), dump() and commented-out code before committing

**Rule:** Do not commit debugging calls (`dd()`, `dump()`, `var_dump()`, `print_r()`, `Log::info('here')`) or large blocks of commented-out code.

**Why:** A forgotten `dd()` stops a request dead in production and may print data to the user. Commented-out code confuses the next reader ("is this needed?") and is never deleted later. Git already remembers the old version.

❌ **Bad**

```php
public function update(UpdatePostRequest $request, Post $post): RedirectResponse
{
    // dd($request->all());
    $post->update($request->validated());
    dump($post);

    // $post->tags()->sync($request->tags);
    // Cache::forget('posts');
    // if ($post->wasChanged('title')) {
    //     event(new PostRenamed($post));
    // }

    return back();
}
```

✅ **Good**

```php
public function update(UpdatePostRequest $request, Post $post): RedirectResponse
{
    $post->update($request->validated());

    return back();
}
```

Use Xdebug breakpoints, Laravel Telescope or the log while debugging, and search for `dd(` and `dump(` before you commit, or let a CI check or Git pre-commit hook do it for you.

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Naming Conventions](11-naming-conventions.md)
