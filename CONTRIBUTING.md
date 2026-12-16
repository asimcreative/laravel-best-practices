# Contributing to Laravel Best Practices

Thank you for helping improve this guide. Corrections, clearer examples and new practices are all welcome.

## Before you start

- **Found a mistake or something outdated?** Open an issue or a pull request. Please link to the relevant page of the [Laravel documentation](https://laravel.com/docs) or the [PHP manual](https://www.php.net/manual/en/) so the change is easy to verify.
- **Want to add a practice?** Open an issue first if you are not sure it fits. A good practice prevents a real, common problem and can be shown with a short bad and good example.

## Writing a practice

Add the practice to the chapter where it belongs and follow this format exactly, because `npm test` checks it:

````markdown
### 75. Short imperative title that says what to do

**Rule:** One or two sentences: what to do.

**Why:** The problem it prevents, in plain words.

❌ **Bad**

```php
// realistic code that shows the problem
```

✅ **Good**

```php
// the fix, using built-in Laravel features where possible
```

Optional short note after the examples.
````

Guidelines:

- Target **Laravel 12 and 13** and PHP 8.3+ (Laravel 13's minimum; Laravel 12 also runs on 8.2). If a feature is only available from a specific version, say so.
- Keep examples short. Show only the method or lines that matter and name the file in a comment when it helps (`// app/Models/Post.php`).
- Every `php` block must be valid PHP: a complete file, one or more methods, statements, or array entries.
- Prefer built-in Laravel features over packages. If a package is the standard solution, name it without a version-specific install guide.
- Write in plain, direct English. Explain *why*, not just *what*.

## Numbering

Practices are numbered continuously across all chapters. If you insert a practice in the middle, renumber the following practices and update the links that point to them (the checker will tell you which ones broke), the chapter's contents list, the chapter table and the full index in the README.

## Checks

Run the checks before opening a pull request:

```bash
npm test
```

It verifies links and anchors, the practice format and numbering, and runs `php -l` on every PHP block. No `npm install` is needed.

## License of contributions

By contributing, you agree that your text is licensed under [CC BY 4.0](LICENSE) and your code under the [MIT License](LICENSE-CODE), the same as the rest of the repository.
