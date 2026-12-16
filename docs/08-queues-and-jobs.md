# Laravel Queues and Jobs Best Practices

Queues keep slow work out of the request cycle. Done carelessly they also create duplicate emails, lost jobs and jobs that run against data that does not exist yet. These practices avoid that.

[Back to the full list](../README.md#table-of-contents) | Previous: [APIs](07-apis.md) | Next: [Configuration and Environment](09-config-and-env.md)

## Contents

- [46. Move slow work out of the request into queued jobs](#46-move-slow-work-out-of-the-request-into-queued-jobs)
- [47. Pass models or IDs to jobs, not large payloads](#47-pass-models-or-ids-to-jobs-not-large-payloads)
- [48. Make jobs idempotent so a retry is safe](#48-make-jobs-idempotent-so-a-retry-is-safe)
- [49. Configure tries, backoff and timeout, and handle failures](#49-configure-tries-backoff-and-timeout-and-handle-failures)
- [50. Dispatch jobs after the database transaction commits](#50-dispatch-jobs-after-the-database-transaction-commits)
- [51. Run workers with queue:work under a process monitor](#51-run-workers-with-queuework-under-a-process-monitor)

---

### 46. Move slow work out of the request into queued jobs

**Rule:** Anything that is slow or talks to another service (sending email, generating PDFs, calling third-party APIs, resizing images) should run in a queued job, mailable or notification.

**Why:** The user should not wait several seconds, or see an error, because an SMTP server or payment API is slow. Queued work also gets automatic retries when the remote service has a hiccup.

❌ **Bad**

```php
public function store(StoreOrderRequest $request): RedirectResponse
{
    $order = $this->placeOrder->handle($request->user(), $request->validated('items'));

    Mail::to($request->user())->send(new OrderPlaced($order)); // waits for SMTP
    $pdf = InvoicePdf::generate($order);                       // several seconds
    Http::post('https://erp.example.com/orders', $order->toArray()); // can time out

    return redirect()->route('orders.show', $order);
}
```

✅ **Good**

```php
public function store(StoreOrderRequest $request): RedirectResponse
{
    $order = $this->placeOrder->handle($request->user(), $request->validated('items'));

    Mail::to($request->user())->queue(new OrderPlaced($order));
    GenerateInvoicePdf::dispatch($order);
    SyncOrderToErp::dispatch($order);

    return redirect()->route('orders.show', $order);
}
```

Mailables and notifications that implement `ShouldQueue` are queued automatically, even when you call `send()` or `notify()`.

---

### 47. Pass models or IDs to jobs, not large payloads

**Rule:** Give a job the Eloquent model (with the `SerializesModels` trait, which jobs created with `make:job` include through `Queueable`) or its ID, not big arrays, file contents or whole collections.

**Why:** Everything you pass to the constructor is serialized into the queue payload. Large payloads slow the queue down, can exceed size limits (for example on SQS), and contain stale data by the time the job runs. A serialized model is stored as its class and ID and re-fetched fresh from the database when the job runs.

❌ **Bad**

```php
GenerateReport::dispatch(
    Order::with('items', 'customer')->whereMonth('created_at', 11)->get()->toArray(),
    file_get_contents(storage_path('app/logo.png')),
);
```

✅ **Good**

```php
<?php

namespace App\Jobs;

use App\Models\Report;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class GenerateReport implements ShouldQueue
{
    use Queueable;

    public function __construct(public Report $report)
    {
    }

    public function handle(): void
    {
        $orders = $this->report->orders()->with('items', 'customer')->lazyById();

        // build the report from fresh data...
    }
}
```

```php
GenerateReport::dispatch($report);
```

If the model might be deleted before the job runs, add `public $deleteWhenMissingModels = true;` so the job is discarded instead of failing.

---

### 48. Make jobs idempotent so a retry is safe

**Rule:** Write every job so that running it twice has the same effect as running it once. Check whether the work was already done, and use unique constraints or `ShouldBeUnique` where duplicates would hurt.

**Why:** Queues deliver jobs at least once, not exactly once. A worker can crash after charging a card but before the job is marked complete, a timeout can cause a retry, or the same job can be dispatched twice. A non-idempotent job then charges twice or sends two invoices.

❌ **Bad**

```php
public function handle(PaymentGateway $gateway): void
{
    $gateway->charge($this->order->customer, $this->order->total);

    $this->order->update(['status' => OrderStatus::Paid]);
}
```

✅ **Good**

```php
<?php

namespace App\Jobs;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Services\PaymentGateway;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class ChargeOrder implements ShouldQueue, ShouldBeUnique
{
    use Queueable;

    public function __construct(public Order $order)
    {
    }

    public function uniqueId(): string
    {
        return (string) $this->order->id;
    }

    public function handle(PaymentGateway $gateway): void
    {
        if ($this->order->status === OrderStatus::Paid) {
            return; // already done by an earlier attempt
        }

        // Most gateways accept an idempotency key, so a retried request is not charged twice.
        $gateway->charge(
            $this->order->customer,
            $this->order->total,
            idempotencyKey: 'order-'.$this->order->id,
        );

        $this->order->update(['status' => OrderStatus::Paid]);
    }
}
```

`ShouldBeUnique` prevents a second copy from being queued while the first is still pending or processing. It requires a cache driver that supports atomic locks (Redis, database, Memcached, DynamoDB or file).

---

### 49. Configure tries, backoff and timeout, and handle failures

**Rule:** Set `$tries` (or `retryUntil()`), `backoff` and `$timeout` on jobs that call unreliable services, and implement `failed()` to react when the job gives up.

**Why:** Without limits, a job against a dead API retries immediately and endlessly, or fails silently on the first network blip. Backoff spaces retries out, and `failed()` lets you alert someone or mark the record as failed instead of leaving it stuck.

❌ **Bad**

```php
class SyncOrderToErp implements ShouldQueue
{
    use Queueable;

    public function __construct(public Order $order)
    {
    }

    public function handle(): void
    {
        Http::post('https://erp.example.com/orders', $this->order->toArray());
        // A 500 response is ignored; no retry, no record of failure.
    }
}
```

✅ **Good**

```php
<?php

namespace App\Jobs;

use App\Models\Order;
use App\Notifications\ErpSyncFailed;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Throwable;

class SyncOrderToErp implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    public int $timeout = 30;

    public function __construct(public Order $order)
    {
    }

    /**
     * Seconds to wait before each retry.
     *
     * @return array<int, int>
     */
    public function backoff(): array
    {
        return [10, 60, 300, 900];
    }

    public function handle(): void
    {
        Http::timeout(20)
            ->post('https://erp.example.com/orders', $this->order->only(['id', 'number', 'total']))
            ->throw(); // non-2xx responses throw, so the job is retried
    }

    public function failed(?Throwable $exception): void
    {
        $this->order->update(['erp_sync_failed_at' => now()]);

        Notification::route('slack', config('services.slack.ops_channel'))
            ->notify(new ErpSyncFailed($this->order, $exception));
    }
}
```

Keep the job's `$timeout` a few seconds shorter than the `retry_after` value of your queue connection in `config/queue.php`, otherwise a slow job can be picked up by a second worker while the first is still running it.

---

### 50. Dispatch jobs after the database transaction commits

**Rule:** If you dispatch a job inside a database transaction, chain `afterCommit()` (or set `'after_commit' => true` on the queue connection) so the job is only queued once the data is committed.

**Why:** A fast worker can pick up the job before the transaction commits. The job then cannot find the new order, or sees the old data, and fails or does the wrong thing. If the transaction rolls back, the job should not run at all.

❌ **Bad**

```php
DB::transaction(function () use ($user, $items) {
    $order = $user->orders()->create(['status' => OrderStatus::Pending]);
    $order->items()->createMany($items);

    SendOrderToWarehouse::dispatch($order); // may run before commit
});
```

✅ **Good**

```php
DB::transaction(function () use ($user, $items) {
    $order = $user->orders()->create(['status' => OrderStatus::Pending]);
    $order->items()->createMany($items);

    SendOrderToWarehouse::dispatch($order)->afterCommit();
});
```

The same idea applies to queued listeners, mailables and notifications: they can implement `ShouldQueueAfterCommit` instead of `ShouldQueue`.

---

### 51. Run workers with queue:work under a process monitor

**Rule:** In production, run `php artisan queue:work` under a process monitor such as Supervisor or systemd (or use Laravel Horizon for Redis queues), and run `php artisan queue:restart` on every deploy. Do not use the `sync` driver or `queue:listen` in production.

**Why:** `queue:work` keeps the booted application in memory, so it is fast but does not see new code until it restarts. Without `queue:restart`, workers run your old code after a deploy. Without a process monitor, a worker that dies stays dead and jobs pile up silently. The `sync` driver runs jobs inside the web request, which defeats the point of a queue.

❌ **Bad**

```bash
# .env in production
QUEUE_CONNECTION=sync

# or started by hand in an SSH session that eventually closes
php artisan queue:listen
```

✅ **Good**

```ini
; /etc/supervisor/conf.d/laravel-worker.conf
[program:laravel-worker]
process_name=%(program_name)s_%(process_num)02d
command=php /var/www/app/artisan queue:work database --sleep=3 --tries=3 --max-time=3600
autostart=true
autorestart=true
stopasgroup=true
killasgroup=true
user=www-data
numprocs=2
redirect_stderr=true
stdout_logfile=/var/www/app/storage/logs/worker.log
stopwaitsecs=3600
```

```bash
# In the deploy script, after the new code is in place
php artisan queue:restart
```

`--max-time=3600` makes each worker exit after an hour so Supervisor starts a fresh one, which also limits slow memory growth.

---

[Back to the full list](../README.md#table-of-contents) | Previous: [APIs](07-apis.md) | Next: [Configuration and Environment](09-config-and-env.md)
