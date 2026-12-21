---
title: Design with Reuse
layout: sebook
---
<link rel="stylesheet" href="/css/song-video.css">

# Design with Reuse

Software reuse means designing a solution so that useful parts can serve more than one context without being copied and re-edited by hand. Reuse saves typing, but its main value is that shared behavior can be improved, tested, and documented in one place.

Good reuse starts with a stable responsibility. A module that hides a clear decision, exposes a small interface, and depends on few accidental details is much easier to reuse than code that only happens to work in one screen, one assignment, or one data shape.

## Why Reuse Matters

Reuse helps a team when it reduces repeated reasoning, not merely repeated code.

| Reuse goal | Design pressure |
|---|---|
| Avoid duplicated fixes | Put shared behavior behind one tested implementation. |
| Support multiple clients | Keep the public interface small and explicit. |
| Allow independent change | Hide implementation decisions that callers do not need. |
| Preserve readability | Reuse concepts, not tangled convenience shortcuts. |

Poor reuse has the opposite effect. A shared helper with too many parameters, hidden global state, or caller-specific branches becomes harder to change than two straightforward implementations. Therefore, the goal is to recognize the parts of the design that stay stable across contexts, rather than to make everything generic.

## Reuse and Other Design Principles

Design with reuse builds directly on the other design principles in this chapter:

* [Separation of Concerns](/SEBook/designprinciples/soc.html) helps identify which part of the system is reusable and which part is specific to the current UI, workflow, or environment.
* [Information Hiding](/SEBook/designprinciples/informationhiding.html) lets callers depend on what a component promises, not how it happens to work internally.
* [SOLID](/SEBook/designprinciples/solid.html) gives object-oriented techniques for extension, substitution, and dependency control when reuse spans multiple implementations.

## A Practical Test

Before extracting reusable code, ask three questions:

1. **What decision is this module hiding?** If the answer is vague, the abstraction is probably premature.
2. **Who will depend on this interface?** Reuse across real clients is more trustworthy than reuse imagined for a hypothetical future.
3. **What should be allowed to change later?** A reusable component should protect callers from likely internal change, not freeze the first implementation forever.

The best reusable designs are boring at the boundary: clear names, small inputs, predictable outputs, and no surprising dependencies.

## A Motivating Story: 11 Lines That Broke the Internet

On March 22, 2016, a JavaScript developer named Azer Koçulu had a dispute with npm (over a trademark conflict with the messaging-app company Kik) and decided to unpublish all of his packages. One of them, **`left-pad`**, was 11 lines of code that prepended characters to the front of a string for alignment. It had been downloaded about **2.5 million times** in the month before it was removed, because React, Babel, and most modern web build pipelines depended on it transitively, that is, through other packages that depended on it.

When the package vanished from the registry, build processes across the internet started failing with `npm ERR! 404 'left-pad' is not in the npm registry`. Anyone whose pipeline transitively pulled left-pad (including Facebook, Netflix, and Spotify) was suddenly broken. Most developers had no idea they were even *using* it. Two hours later, npm took the unprecedented step of "un-unpublishing" the package to stop the build failures.

Eleven lines of code and one person's decision were enough to break builds across the JavaScript ecosystem.

This story illustrates **Design with Reuse**, the practice of building new software mostly by composing existing modules. Reuse can save a team a lot of work, but it is also risky when applied without judgment.

## The Vision vs. The Reality of Reuse

The **vision** of reuse goes back to Malcolm Douglas McIlroy's famous 1968 NATO conference paper, *["Mass Produced Software Components"](https://www.cs.dartmouth.edu/~doug/components.txt)*. McIlroy imagined a future where software engineering would resemble hardware engineering: developers would shop in a catalog of pre-built, well-documented, mutually compatible components and snap them together to build new systems.

The **reality**, more than fifty years later, is messier. David Garlan, Robert Allen, and John Ockerbloom captured it in their 1995 paper *"Architectural Mismatch: Why Reuse Is So Hard"* (and its [2009 retrospective](https://ieeexplore.ieee.org/document/5235971)): real-world modules are only *partially* compatible. They make countless undocumented assumptions about how they will be called, what threading model is in use, where state lives, and who owns memory. To assemble them, developers spend enormous effort writing **glue code** to bridge the mismatches.

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout portrait
class Library1 <<library>>
class Library2 <<library>>
class GlueCode <<glue>>
class YourSystem <<application>>

YourSystem --> Library1 : uses (clean fit)
YourSystem --> GlueCode : uses
GlueCode --> Library2 : adapts to incompatible API

note bottom of GlueCode
  Real systems need adapter code
  to bridge undocumented assumptions
  between modules.
end note
@enduml'></div>

Reuse, then, is not free. It is an engineering decision with **costs, benefits, and risks** that have to be weighed deliberately. How to weigh them depends on whether the code came from inside your own team or from a third party.

## Two Kinds of Reuse: Internal vs. External

| Kind                | Where the code comes from                                  | Examples                                            |
|---------------------|------------------------------------------------------------|-----------------------------------------------------|
| **Internal Reuse**  | Same developer, team, or organization                      | Software product lines, shared internal libraries, component-based development |
| **External Reuse**  | A third party                                              | Commercial off-the-shelf software, open-source libraries, npm/PyPI/Maven packages, frameworks |

These two cases demand **different design strategies**. With internal reuse you usually have access to the source, the original author, and the original test suite. With external reuse you have to treat the module as a partially-known black box that can change, disappear, or turn malicious.

## Why Reuse At All? The Benefits

Done well, reuse delivers two big wins *(Barros-Justo et al., 2018)*:

1. **Higher productivity / faster time-to-market.** You don't re-implement what already exists. Implementation and testing time shrink.
2. **Higher software quality / fewer defects.** A widely-used module has been **tried and tested** by other users; many of its bugs have already been surfaced and fixed.

That second point is the deeper one. A library with 50,000 users is, statistically, *not* a piece of code you can match in correctness by writing your own version on a Tuesday afternoon. This is the strongest argument for the McIlroy vision. Even imperfect reuse usually beats writing your own version from scratch.

> **A flagship "reuse done right" example.** Python's `requests` library has been maintained since 2011, has a friendlier API than the standard library's `http.client`, and is downloaded over 500 million times per month. A team that adopts `requests` instead of writing their own HTTP client typically saves weeks of work. It also inherits years of bug fixes around redirects, timeouts, retries, chunked encoding, certificate verification, and proxy handling that almost no in-house implementation would get right on the first try. The cautionary tales in this chapter are memorable *because* they are exceptions. Most reuse succeeds, but success stories rarely get retold.

## How to Design with External Reuse

### The Python Ecosystem: A Low-Entry-Barrier Reuse Culture

Most modern languages come with a culture of external reuse. In Python:

```python
import requests

response = requests.get("https://api.github.com")
response.status_code        # 200
response.json()             # {'current_user_url': 'https://api.github.com/user', ...}
```

One `pip install requests` and you have a widely used, well-tested HTTP client. This is what the McIlroy vision looks like when it works. However, every dependency you add is a long-term commitment, and the following design principles help you manage it.

### Design Principle 1: Keep Versions of Your Dependencies Fixed

In April 2023, the Python library `urllib3` released version 2.0.0, which changed how its connection pool calls a connection's `request()` method: it now passes a `chunked` keyword argument, which the `docker` library's own connection class did not accept. The `requests` library used `urllib3` internally; the `docker` library used `requests`. Suddenly, code that hadn't been touched in months started failing with:

```
docker.errors.DockerException: Error while fetching server API version:
request() got an unexpected keyword argument 'chunked'
```

That means **a package update you did not ask for can still break you**, because your dependencies' dependencies can auto-resolve to a newer, incompatible version.

The defense is to **pin your dependencies** (fix each one to an exact version). Use a lockfile or a fully pinned resolved dependency set; a virtual environment alone only isolates installed packages:

| Language | Tool & file                                |
|----------|--------------------------------------------|
| Python   | Pipenv → `Pipfile.lock`; pip → fully pinned direct and transitive requirements; Poetry → `poetry.lock` |
| Node.js  | npm → `package-lock.json`; pnpm/yarn lockfiles |
| Java     | Maven → explicitly pin resolved dependency versions in the POM (not a lockfile); Gradle → `gradle.lockfile` |
| Rust     | Cargo → `Cargo.lock`                       |

A Python `Pipfile` example:

```toml
[packages]
urllib3 = "<2.0.0"
docker  = "==7.1.0"

[dev-packages]
pytest = "==5.4.2"
mypy   = "==0.910"

[requires]
python_version = "3.9"
```

Then `pipenv install` resolves *one* set of versions and `pipenv run <program>` runs against them. Anyone cloning the repo gets the exact same dependency tree.

### Design Principle 2: Update Dependencies to Receive Security Patches

Pinning is necessary but not sufficient, because dependencies are not a one-time investment.

**The Heartbleed bug** in OpenSSL (CVE-2014-0160) is the classic cautionary tale. OpenSSL's `Heartbeat` extension shipped with a buffer over-read vulnerability that let an attacker leak up to 64 kB of process memory per request. That memory could include private keys, passwords, and session tokens.

> **Pause and predict.** A *patched* version of OpenSSL was available on the same day the bug was disclosed. How long do you think it took the world to actually apply the patch? Take a guess before reading the table.

| Date           | What happened                                                       |
|----------------|---------------------------------------------------------------------|
| March 2012     | Vulnerable code ships in OpenSSL 1.0.1                              |
| April 1, 2014  | Bug independently discovered by Google's Neel Mehta                 |
| April 7, 2014  | Fixed version 1.0.1g released; **17 %** of secure web servers still vulnerable that day |
| May 20, 2014   | **1.5 %** of the most popular TLS-enabled websites still vulnerable |
| January 2017   | ~**180,000** internet-connected devices still vulnerable            |
| July 2019      | ~**91,000** devices still vulnerable, more than 5 years after the fix |

The story teaches two lessons:

* **Reusable packages can introduce security vulnerabilities you did not write.** You inherit the bug.
* **But the same packages, when well-maintained, give you security fixes for free**, *if* you actually update.

Therefore, **regularly check for security patches and bug fixes**, and be aware that an update might come bundled with API-breaking changes (see urllib3 above). The discipline is to update *intentionally*, on your own schedule, with a test suite that catches breakage early.

### Design Principle 3: Strive for Fewer Package Dependencies

Now back to `left-pad`. The package adds characters to the front of a string in 11 lines of code. Anyone could rewrite it from memory in two minutes. Yet by 2016, React, Babel, and the builds of essentially every major web application depended on this trivial module.

When the author unpublished it, the builds of all of those applications broke. Three rules follow from this story:

* **Avoid reusing trivial code**, especially from unreliable sources. The risks for maintenance, for your reputation, and for your software supply chain (all the third-party code that your project pulls in) can exceed the cost of a five-minute reimplementation.
* **Carefully consider every new dependency.** It can break, stop being maintained, be abandoned, be unpublished, or, worse, be silently replaced by a malicious version. The 2018 `eslint-scope` incident (a malicious version published to npm, [postmortem here](https://eslint.org/blog/2018/07/postmortem-for-malicious-package-publishes/)) showed that attackers actively target the npm supply chain.
* **Analyze your supply chain.** Tools like `npm audit`, `pip-audit`, `cargo audit`, GitHub Dependabot, and Snyk can flag known vulnerabilities and abandoned packages.

There is a tension between this principle and Principle 2 (use well-maintained dependencies to inherit fixes). The resolution is: *prefer the smallest number of well-maintained dependencies that genuinely save you implementation effort.*

### Design Principle 4: Prefer Well-Maintained, Popular Modules, but Fit Beats Popularity {#design-principle-4-prefer-well-maintained-popular-modules--but-fit-beats-popularity}

Two more heuristics for choosing a candidate:

* **Maintenance signals.** Does the team commit often? Are issues triaged and fixed? Is there a security advisory feed? Does it support current platforms and language versions?
* **Popularity signals.** A package with many users is more likely to resolve issues quickly and to have good documentation. (npm's emergency "un-unpublishing" of left-pad happened *because* it was so popular.)

However, **fit to your context is more important than popularity**. The most starred CSV parser on GitHub is useless if it cannot handle the 2 GB files your domain actually produces.

### The Cost-Benefit Scale for External Reuse

When considering whether to take on an external dependency, weigh:

| Effort to **adapt** the reusable module (cost)  | Effort **saved** by reusing it (benefit) |
|-------------------------------------------------|------------------------------------------|
| Integration effort (complexity, context fit)   | Implementation effort                    |
| Finding & evaluating the right module           | Testing effort                           |
| Updating effort over time                       | Free update propagation (incl. security patches) |
| Limits on future **changeability**              |                                          |

That last cost is sneaky: **relying heavily on reused code limits your changeability** once you need behavior the library does not offer. A small piece of glue code is easy to replace. A whole application built around a framework's assumptions is hard to move away from *(Xu et al., 2020)*.

## How to Design with Internal Reuse

Internal reuse looks easier on the surface: you wrote the code, you can read it, and you can ask the author at the next standup meeting. But a well-known internal-reuse failure says otherwise.

### The Ariane 5 Disaster

On June 4, 1996, the European Space Agency's **Ariane 5** rocket lifted off on its first flight. It broke up and triggered its self-destruction about **39 seconds after the main-engine ignition sequence began**, taking roughly **$370 million** in payload with it.

> **Pause and predict.** The flight-control software had run flawlessly on the earlier Ariane 4 rocket for years. What's your hypothesis for why the *same software* destroyed Ariane 5? Take a guess before reading on.

The cause was software reuse done badly.

The **Inertial Reference System (SRI, from its French name)** had been reused directly from Ariane 4, where it had worked perfectly for years. Its alignment software converted an internal horizontal-bias value, related to horizontal velocity, from a 64-bit floating-point number to a **16-bit signed integer**.

Ariane 5's different trajectory pushed that alignment value beyond the assumed range, so it no longer fit into a 16-bit integer. The unprotected conversion therefore failed with an error that shut down both SRIs. The flight computer interpreted diagnostic data as flight data, commanded extreme nozzle deflections, and the resulting breakup triggered self-destruction.

The **[ESA Inquiry Board's Recommendation R5](https://www.esa.int/Newsroom/Press_Releases/Ariane_501_-_Presentation_of_Inquiry_Board_report)** captured the design lesson:

> *"Review all flight software (including embedded software), and in particular: Identify all implicit assumptions made by the code and its justification documents on the values of quantities provided by the equipment. Check these assumptions against the restrictions on use of the equipment."*

### Design Principle 5: Identify Violated Assumptions

Software that worked in one context might not work in another. Therefore, internal reuse demands that you:

1. **Read documentation and code to identify the assumptions** a reuse candidate makes, both explicit and implicit.
2. **Check that the module was designed to operate reliably under the conditions you want.** Different load, different inputs, different timing, different precision.
3. **Don't *assume* the candidate is correct; *test* it** in your new context.

NASA's empirical approach is a good example. Realistic integration and system-level testing of spacecraft software is hard to do on Earth, so NASA has long preferred to reuse **flight-heritage software**: code that has already flown successfully on a prior mission, whose assumptions have been validated by the harshest real-world testing available.

### The Cost-Benefit Scale for Internal Reuse

| Adaptation cost                                | Reuse benefit                            |
|------------------------------------------------|------------------------------------------|
| Identifying implicit assumptions               | Implementation effort                    |
| Effort to create / identify reusable modules   | Testing effort                           |
| Ongoing compatibility checks                   | Free update propagation                  |

## A Special Case: Libraries vs. Frameworks

A particularly important reuse decision is *what kind of thing* you are reusing. Libraries and frameworks look similar on the surface (both bundle reusable code), but the **direction of control** differs:

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout portrait
class YourCodeLib <<your code>> as "Your Code (with library)"
class Library <<library>>
class Framework <<framework>>
class YourCodeFw <<your code>> as "Your Code (with framework)"

YourCodeLib --> Library : calls
Framework --> YourCodeFw : calls (callbacks)

note right of YourCodeLib
  Library: your code is in charge.
  You call library functions when you want.
end note

note right of Framework
  Framework: the framework is in charge.
  You provide callbacks; it decides when to call them.
  "Inversion of Control" / Hollywood Principle.
end note
@enduml'></div>

* **Library**: your code makes **direct calls** to the library's API. You decide when. *Example:* Axios (HTTP requests), as in `const response = await axios.get('/user?ID=12345');`
* **Framework**: the framework calls **your code** through callbacks or lifecycle hooks. The framework decides when. *Example:* Express, as in `app.get('/', (req, res) => { res.send('Hello World!'); });`

This pattern is called the **Hollywood Principle**, or **Inversion of Control**: *"Don't call us, we'll call you."*

For reuse, this difference means that a framework **makes more decisions for you** and gives you **less flexibility**, but in exchange it **hides a lot of complexity** so you write less code. The cost is that decisions to use a framework are **harder to reverse later**, because the framework shapes the structure of your whole application. Choosing Express, React, Spring, or Rails is closer to a marriage than a date.

**Review the cases as a song.** *Not a One-Time Investment* is a five-minute music video that walks through this chapter's cases on the pages of a casebook: urllib3, Heartbleed, left-pad and eslint-scope, Ariane 5, and libraries versus frameworks. Each case shows what happened, why it happened, and the principle it teaches, and the refrain is a checklist you can run on any package before you reuse it. It ends with six new cases. Think of your answer before the singer gives it, or turn on the player's quiz pauses to stop before each answer. Captions are on by default.

Before you press play, write a one-sentence answer to this question. Your code hasn't changed since yesterday. Can your build still break today, and why?

{% include song-video.html song=site.data.songs.not_a_one_time_investment id="reuse-song" %}

## Making Design Decisions Well

This chapter closes with a broader point: reuse decisions are *one kind* of design decision, and the same general design-thinking habits apply.

### Habit 1: Think of Many Design Alternatives

[Petre (2009)](https://oro.open.ac.uk/25994/1/p233-petre.pdf) describes expert designers maintaining alternatives, comparing representations side by side, and exploring possibilities. These observations support considering more than the first idea; they do not establish a fixed number of alternatives that guarantees a better design.

[Tofan, Galster, and Avgeriou (2013)](https://www.cs.rug.nl/~paris/papers/ECSA13a.pdf) surveyed 43 architects about 86 past decisions. Decisions participants judged good were associated with considering more alternatives than those they judged bad. This was a retrospective survey, not an experiment testing prompts for novice designers, so it does not establish that increasing the option count caused the better outcomes.

Practical rule: when you have a "good" design, **try to think of a better one**, and a *different* one. The purpose of idea generation is to *broaden* the set of options; you narrow it down later, during evaluation.

### Habit 2: Delay Decisions That Need More Information

Not every design decision has to be made today. If a decision is likely to change or depends on information you don't yet have:

* Design the system so it does **not** assume a solution for that decision.
* **Keep a list** of delayed decisions and what you need to resolve them.

This keeps your design flexible at exactly the points where it most needs to be flexible.

### Habit 3: Solve Simpler Problems First (Divide and Conquer)

When faced with *"design an interplanetary messaging system for people on Earth and Mars to communicate"*, an expert does not draw a Mars-aware design on the first pass. They solve **messaging on Earth** first, then extend the result to deal with networking over interplanetary distances and different definitions of a day.

Caveat: watch for cases where the simpler problem is **so different** that its solution does not generalize. Sometimes the easy version misleads you.

### Habit 4: Use a Rational Decision Process

*Tang, Tran, Han, and van Vliet (2008)* compared two groups among 20 designers performing a user-interface design task. The group given explicit design-reasoning guidance produced higher-scoring designs, with a larger reported benefit for inexperienced designers. This limited experiment supports making reasoning explicit; it does not establish that any four-step checklist guarantees improvement.

A practical decision process is:

1. **Identify your requirements.** What matters?
2. **Think of many design alternatives.**
3. **Evaluate** how well each alternative meets the requirements.
4. **Consider the trade-offs and make a decision.**

Writing these considerations down makes the reasoning available for review. The quality of the result still depends on the requirements, alternatives, evidence, and judgments used.

### Habit 5: Document Decisions with a Design Doc

At Google, Amazon, Microsoft, Kubernetes, Shopify, and many other organizations, developers write a short **Design Doc** before implementing a non-trivial system. The goals (per [Malte Ubl's *Industrial Empathy* blog post](https://www.industrialempathy.com/posts/design-docs-at-google/)):

* **Early identification of design issues**, when changes are still cheap.
* **Consensus** around a design within the organization.
* **Knowledge transfer** from senior engineers into the wider team.
* **Organizational memory** of why each decision was made.

A typical Design Doc has four parts:

| Section            | What it answers                                                                       |
|--------------------|----------------------------------------------------------------------------------------|
| **Context & Scope** | Background facts the reader needs to understand the document                          |
| **Goals & Non-Goals** | Requirements and quality attributes; what is explicitly *out of scope*               |
| **The Design**     | Models and design descriptions (e.g., context diagram, data model, API, pseudo-code, and constraints) |
| **Alternatives**   | Other designs considered, their trade-offs, and why this one was chosen                |

> *"As software engineers our job is not to produce code per se, but rather to solve problems. Unstructured text … may be the better tool for solving problems early in a project lifecycle."* (Malte Ubl)

## Summary

* **Reuse** = building new software by composing existing modules. The vision is a McIlroy-style component catalog; the reality is glue code over partial mismatches.
* **Why reuse:** higher productivity and higher quality, because reused code has been tried and tested by others.
* **Two kinds, two strategies:** *internal* reuse (your team's code) vs. *external* reuse (third-party code).
* **External reuse principles:**
  1. **Pin versions** of your dependencies (lock files, Pipenv, etc.).
  2. **Update regularly** for security and bug fixes, but expect API-breaking changes.
  3. **Strive for fewer dependencies**, because every one is a risk (e.g., left-pad and eslint-scope).
  4. Prefer **well-maintained, popular** modules, but **fit to your context** beats popularity.
* **Internal reuse principle:** *Identify violated assumptions.* Ariane 5 reused Ariane 4's flight software without re-checking a 16-bit integer assumption, and this reuse contributed to the loss of the launcher shortly after launch.
* **Libraries vs. Frameworks:** frameworks invert control (Hollywood Principle) and are harder to replace later.
* **General design decisions:**
  * Generate plausible alternatives, then evaluate their fit to requirements and trade-offs.
  * Delay decisions that need more information.
  * Solve simpler problems first.
  * Use a rational, four-step decision process.
  * Document decisions in a Design Doc.

## Further Reading

* M. Douglas McIlroy. *"[Mass Produced Software Components](https://www.cs.dartmouth.edu/~doug/components.txt)"*. NATO Software Engineering Conference, 1968.
* David Garlan, Robert Allen, John Ockerbloom. *"[Architectural Mismatch: Why Reuse Is Still So Hard](https://ieeexplore.ieee.org/document/5235971)"*. IEEE Software, 2009 (retrospective on the 1995 original).
* José L. Barros-Justo et al. *"What software reuse benefits have been transferred to the industry? A systematic mapping study"*. Information and Software Technology, vol. 103, 2018.
* ESA. *"[Ariane 501 — Presentation of Inquiry Board Report](https://www.esa.int/Newsroom/Press_Releases/Ariane_501_-_Presentation_of_Inquiry_Board_report)"*. 1996.
* David Haney. *"[NPM & left-pad: Have We Forgotten How To Program?](https://www.davidhaney.io/npm-left-pad-have-we-forgotten-how-to-program/)"* 2016.
* ESLint blog. *"[Postmortem for Malicious Package Publishes](https://eslint.org/blog/2018/07/postmortem-for-malicious-package-publishes/)"*. 2018.
* Marian Petre. *"Insights from Expert Software Design Practice"*. ESEC/FSE 2009.
* Antony Tang, Minh H. Tran, Jun Han, and Hans van Vliet. *"[Design Reasoning Improves Software Design Quality](https://research.vu.nl/en/publications/design-reasoning-improves-software-design-quality)"*. QoSA 2008.
* Dan Tofan, Matthias Galster, Paris Avgeriou. *"Difficulty of Architectural Decisions — A Survey with Professional Architects"*. ECSA 2013.
* Xu, An, Thung, et al. *"Why reinventing the wheels? An empirical study on library reuse and re-implementation"*. Empirical Software Engineering, 2020.
* Malte Ubl. *"[Design Docs at Google](https://www.industrialempathy.com/posts/design-docs-at-google/)"*. Industrial Empathy blog.

## Practice

Answer these questions from memory before you scroll back up, so you can see what you have forgotten. If you get stuck, reread the matching section, then try the question again tomorrow.

### Reflection Questions

1. You're starting a new web app and considering adding a 15-line CSV-parsing helper from a tiny GitHub repo with 8 stars. Walk through the design-with-reuse principles. Take the dependency, or write it yourself?
2. Your team uses an internal library that was written three years ago for batch jobs. You want to reuse it in a new low-latency streaming service. Which of the five design principles applies most directly, and what concrete checks would you perform?
3. Express (a framework) and Axios (a library) both let you "reuse" HTTP behavior. Why is the decision to adopt Express usually harder to reverse than the decision to adopt Axios?
4. Re-read the Ariane 5 story. The 16-bit integer worked perfectly on Ariane 4 for years. Is this a *testing* failure, a *documentation* failure, a *reuse* failure, or all three? Defend your answer.
5. **Design a dependency-management policy** for a new five-person startup that ships a Node.js web service. Write the policy as 5–7 short rules. Each rule must cite one of the five design principles from this chapter, and the policy as a whole must resolve the tension between Principle 2 (update often) and Principle 3 (fewer dependencies).

### Knowledge Quiz

{% include quiz.html id="design_with_reuse" %}

### Retrieval Flashcards

{% include flashcards.html id="design_with_reuse" %}

*Tip: For each flashcard, say the answer **out loud** before you flip the card, because producing an answer yourself helps you remember it better than reading it.*
