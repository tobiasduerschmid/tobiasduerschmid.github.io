---
title: "RegEx Tutorial: Basics"
layout: sebook
---


<div class="rt-progress-label" id="rt-progress-label">0 / 16 exercises completed</div>
<div class="rt-progress">
  <div class="rt-progress-fill" id="rt-progress-fill"></div>
</div>

This hands-on tutorial will walk you through Regular Expressions step by step. Each section builds on the last. Each exercise you complete counts toward the progress bar at the top. Don't worry about memorizing everything. Focus on understanding the **patterns**.

Every exercise runs Python's built-in `re` engine in your browser. Enter only the pattern, such as `\d+`, without quotes or slash delimiters. In Python code, write that pattern as a raw string: `r'\d+'`. Previews show every non-overlapping match, as `re.finditer()` does. You can stop a pending preview or check with **Stop**.

Regular expressions look intimidating at first. Even experienced developers regularly look up regex syntax. Break patterns into small, logical pieces. By the end of this tutorial, you'll be able to read and write patterns that would have looked unreadable an hour ago. If you get stuck, remove parts of your pattern until the preview matches what you expect, then add the parts back one at a time.

**Three exercise types** appear throughout:
- **Build it:** drag and drop regex fragments into the correct order.
- **Write it:** type a regex from scratch.
- **Fix it:** debug and repair a given broken regex.

Your progress is saved in your browser automatically.

# Literal Matching

The simplest regex is just the text you want to find. The pattern `cat` matches the exact characters **c**, **a**, **t**, in that order, wherever they appear. This means it matches inside words too: `cat` appears in "edu**cat**ion" and "s**cat**ter".

Key points:
- RegEx is **case-sensitive** by default: `cat` does not match "Cat" or "CAT".
- The engine scans left-to-right, reporting every non-overlapping match.

<div class="rt-section" data-section="Literal Matching"></div>


# Character Classes

A **character class** `[...]` matches any **single character** listed inside the brackets. For example, `[aeiou]` matches any one lowercase vowel.

You can also use **ranges**: `[a-z]` matches any lowercase ASCII letter, `[0-9]` matches any ASCII digit, and `[A-Za-z]` matches any ASCII letter regardless of case.

To **negate** a class, place `^` right after the opening bracket: `[^a-z]` matches any character that is **not** a lowercase ASCII letter (e.g., digits, punctuation, and spaces).

<div class="rt-section" data-section="Character Classes"></div>


# Meta Characters

Writing out full character classes every time gets tedious. RegEx provides **meta character** escape sequences:

| Meta character | Meaning in Python string patterns |
|-----------|---------|
| `\d` | Any Unicode decimal digit, including `0`–`9`, `١`, and `３` |
| `\D` | Any character that is not a Unicode decimal digit |
| `\w` | Any Unicode alphanumeric character or underscore |
| `\W` | Any character outside `\w` |
| `\s` | Any Unicode whitespace, including space, tab, and newline |
| `\S` | Any character outside `\s` |

To restrict these classes to ASCII, put `(?a)` at the start of the pattern. For example, `(?a)\d` matches the same characters as `[0-9]`. Other inline flags include `(?i)` for case-insensitive matching and `(?s)` to let the dot match newlines.

The **dot** `.` is a wildcard that matches **any single character** (except newline). Because the dot matches almost everything, it is powerful but easy to overuse. When you actually need to match a literal period, **escape it**: `\.`

<div class="rt-section" data-section="Meta Characters"></div>


# Anchors

**Before reading this section**, try the first exercise below. Use what you already know to write a regex that matches *only* if the entire string is digits. You'll find that the tools you know so far are not enough. This section adds the missing tool.

So far every pattern matches **anywhere** inside a string. **Anchors** constrain *where* a match can occur without consuming characters:

| Anchor | Meaning |
|--------|---------|
| `^` | Start of string (or line in multiline mode) |
| `$` | End of string, or just before a final newline; also before each newline in multiline mode |
| `\A` | Start of the complete string, even in multiline mode |
| `\Z` | Strict end of the complete string, even in multiline mode |
| `\b` | Word boundary: the point between a "word" character (`\w`) and a "non-word" character (`\W`), or vice versa |

Anchors are essential for **validation**. Without them, the pattern `\d+` would match the `42` inside `"hello42world"`. Adding anchors (`^\d+\Z`) requires the entire string to be digits in the default mode. Unlike `$`, `\Z` rejects a trailing newline. In Python code, `re.fullmatch(r'\d+', text)` checks the whole string directly; `\A\d+\Z` also stays strict if multiline mode is enabled.

Word boundaries (`\b`) let you match whole words. `\bgo\b` matches the standalone word "go" but not "goal" or "cargo".

<div class="rt-section" data-section="Anchors"></div>


# Quantifiers

Quantifiers control **how many times** the preceding element must appear:

| Quantifier | Meaning |
|------------|---------|
| `*` | Zero or more times |
| `+` | One or more times |
| `?` | Zero or one time (optional) |
| `{n}` | Exactly *n* times |
| `{n,}` | *n* or more times |
| `{n,m}` | Between *n* and *m* times |

**Common misconception: `*` vs `+`**

Students frequently confuse these two. The key difference:
- `a*b` matches `b`, `ab`, `aab`, `aaab`, and so on. The `a` is **optional** (zero or more).
- `a+b` matches `ab`, `aab`, `aaab`, and so on. At least **one** `a` is required.

If you want "one or more", use `+`. If you genuinely mean "zero or more", use `*`. If you use `*` by mistake, the pattern also matches strings without the required character: `a*b` matches a plain `b`.

<div class="rt-section" data-section="Quantifiers"></div>


# Alternation & Combining

The **pipe** `|` works like a logical OR: `cat|dog` matches either "cat" or "dog". Alternation has low precedence, so `gray|grey` matches the full words. You don't need parentheses for simple cases.

When you combine multiple regex features, patterns become expressive:
- `gr[ae]y`: a character class for the spelling variant.
- `\d{2}:\d{2}`: two digits, a colon, two digits (time format).
- `^(0[1-9]|1[0-2])/(0[1-9]|[12][0-9]|3[01])\Z`: an ASCII month/day format validator. (It accepts impossible combinations like `02/30` and `04/31`; month-specific limits and leap-year rules can be encoded in a much more complex pattern, but a date parser is usually clearer and easier to maintain.)

Start simple and add complexity only when tests demand it.

<div class="rt-section" data-section="Alternation & Combining"></div>

---

You've completed the basics! You now know how to match literal text and use character classes, meta characters, anchors, quantifiers, and alternation.

**Ready for more?** Continue to the [Advanced RegEx Tutorial](/SEBook/tools/regex-tutorial-advanced.html) to learn greedy vs. lazy matching, groups, and lookaheads, and to solve exercises that combine them.

<script src="/js/python-regex-client.js"></script>
<script src="/js/regex-tutorial-python.js"></script>
<script src="/js/regex-tutorial.js"></script>
