# Laravel Blade and Frontend Best Practices

Keep Blade templates focused on presentation, reuse markup with components, and connect the frontend to Laravel safely.

[Back to the full list](../README.md#table-of-contents) | Previous: [Configuration and Environment](09-config-and-env.md) | Next: [Naming Conventions](11-naming-conventions.md)

## Contents

- [57. Do not run queries or business logic in Blade views](#57-do-not-run-queries-or-business-logic-in-blade-views)
- [58. Reuse markup with Blade components](#58-reuse-markup-with-blade-components)
- [59. Use @class and @style for conditional classes](#59-use-class-and-style-for-conditional-classes)
- [60. Pass data to JavaScript with Js::from or @json](#60-pass-data-to-javascript-with-jsfrom-or-json)
- [61. Use @csrf, @method, old() and @error in every form](#61-use-csrf-method-old-and-error-in-every-form)
- [62. Load assets with @vite instead of hard-coded paths](#62-load-assets-with-vite-instead-of-hard-coded-paths)

---

### 57. Do not run queries or business logic in Blade views

**Rule:** Prepare all data in the controller (or a view model / view composer) and pass it to the view. Views should only display what they receive.

**Why:** Queries hidden in templates are invisible when you look for performance problems, often cause N+1 queries inside loops, and make the view impossible to render without a database. Business rules in templates get duplicated across views.

❌ **Bad**

```blade
@foreach (App\Models\Category::where('active', 1)->get() as $category)
    <h2>{{ $category->name }}</h2>
    <p>{{ $category->products()->count() }} products</p>

    @if (auth()->user()->orders()->where('created_at', '>', now()->subYear())->sum('total') > 100000)
        <span>Gold price: {{ $category->price * 0.9 }}</span>
    @endif
@endforeach
```

✅ **Good**

```php
public function index(Request $request): View
{
    return view('categories.index', [
        'categories' => Category::active()->withCount('products')->get(),
        'isGoldCustomer' => $request->user()->isGoldCustomer(),
    ]);
}
```

```blade
@foreach ($categories as $category)
    <h2>{{ $category->name }}</h2>
    <p>{{ $category->products_count }} products</p>

    @if ($isGoldCustomer)
        <span>Gold price: {{ $category->goldPrice() }}</span>
    @endif
@endforeach
```

---

### 58. Reuse markup with Blade components

**Rule:** Turn repeated pieces of markup (buttons, alerts, cards, form inputs, layouts) into Blade components with `@props`, instead of copy-pasting HTML or using `@include` with many variables.

**Why:** Components give repeated UI one source of truth, declare their inputs explicitly, support default values and slots, and merge extra attributes. Changing the design of every alert becomes a one-file change.

❌ **Bad**

```blade
{{-- Copied into 15 views with small differences --}}
<div class="rounded border border-red-300 bg-red-50 p-4 text-red-800" role="alert">
    <strong>Error!</strong> {{ $message }}
</div>

@include('partials.alert', ['type' => 'error', 'title' => 'Error!', 'message' => $message, 'dismissible' => true])
```

✅ **Good**

```blade
{{-- resources/views/components/alert.blade.php --}}
@props(['type' => 'info', 'title' => null])

<div {{ $attributes->class([
    'rounded border p-4',
    'border-red-300 bg-red-50 text-red-800' => $type === 'error',
    'border-blue-300 bg-blue-50 text-blue-800' => $type === 'info',
]) }} role="alert">
    @if ($title)
        <strong>{{ $title }}</strong>
    @endif

    {{ $slot }}
</div>
```

```blade
<x-alert type="error" title="Error!" class="mb-4">
    {{ $message }}
</x-alert>
```

Anonymous components like this one need only the Blade file. Generate a class-based component with `php artisan make:component` when the component needs PHP logic.

---

### 59. Use @class and @style for conditional classes

**Rule:** Build conditional CSS classes with the `@class` directive (and inline styles with `@style`) instead of string concatenation and inline `@if` blocks.

**Why:** Nested `@if` blocks inside an attribute are hard to read and easy to break with a missing space or quote. `@class` takes an array of always-on classes and `class => condition` pairs.

❌ **Bad**

```blade
<span class="badge @if($order->isPaid()) badge-green @else badge-gray @endif {{ $order->isOverdue() ? 'badge-pulse' : '' }}">
    {{ $order->status->label() }}
</span>
```

✅ **Good**

```blade
<span @class([
    'badge',
    'badge-green' => $order->isPaid(),
    'badge-gray' => ! $order->isPaid(),
    'badge-pulse' => $order->isOverdue(),
])>
    {{ $order->status->label() }}
</span>
```

---

### 60. Pass data to JavaScript with Js::from or @json

**Rule:** When a script needs PHP data, output it with `Js::from()` (or the `@json` directive). Do not build JavaScript with `{!! json_encode() !!}` or by echoing values into quotes.

**Why:** `Js::from()` encodes the value as valid JavaScript and escapes it so that a string containing `</script>` or quotes cannot break out and inject code. Hand-written escaping usually misses a case.

❌ **Bad**

```blade
<script>
    const user = {!! json_encode($user) !!};
    const greeting = '{{ $user->name }}'; // HTML escaping is the wrong context: O'Brien becomes O&#039;Brien
</script>
```

✅ **Good**

```blade
<script>
    const user = {{ Js::from($user->only(['id', 'name'])) }};
    const settings = @json($settings);
</script>

{{-- Or pass data through data attributes --}}
<div id="chart" data-points="{{ json_encode($points) }}"></div>
```

Only pass the fields the script needs. `Js::from($user)` would serialise every visible attribute of the model.

---

### 61. Use @csrf, @method, old() and @error in every form

**Rule:** Every `POST`, `PUT`, `PATCH` or `DELETE` form includes `@csrf`, uses `@method()` for verbs other than `POST`, refills fields with `old()`, and shows validation errors with `@error`.

**Why:** Without the CSRF token Laravel rejects the request with a 419 error, which is what you want for forged requests but confusing when you forget the token. `old()` and `@error` keep the user's input and explain what went wrong after a failed validation.

❌ **Bad**

```blade
<form action="/posts/{{ $post->id }}" method="POST">
    <input type="hidden" name="_method" value="PUT">
    <input name="title" value="{{ $post->title }}">
    <button>Save</button>
</form>
```

✅ **Good**

```blade
<form action="{{ route('posts.update', $post) }}" method="POST">
    @csrf
    @method('PUT')

    <label for="title">Title</label>
    <input id="title" name="title" value="{{ old('title', $post->title) }}"
           @error('title') aria-invalid="true" @enderror>

    @error('title')
        <p class="text-sm text-red-600">{{ $message }}</p>
    @enderror

    <button type="submit">Save</button>
</form>
```

---

### 62. Load assets with @vite instead of hard-coded paths

**Rule:** Use the `@vite` directive with Laravel's Vite plugin to include CSS and JavaScript. Do not hard-code paths to built files.

**Why:** Vite adds a content hash to built file names so browsers never serve a stale cached version after a deploy. `@vite` reads the build manifest to output the right file names in production and connects to the dev server with hot reloading in development.

❌ **Bad**

```blade
<link rel="stylesheet" href="/css/app.css?v=3">
<script src="/js/app.js"></script>
```

✅ **Good**

```blade
<head>
    {{-- ... --}}
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
```

Run `npm run dev` while developing and `npm run build` as part of your deploy. The entry points listed in `@vite` must match the `input` array in `vite.config.js`.

---

[Back to the full list](../README.md#table-of-contents) | Previous: [Configuration and Environment](09-config-and-env.md) | Next: [Naming Conventions](11-naming-conventions.md)
