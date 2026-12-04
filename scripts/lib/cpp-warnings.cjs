// The warning flags every C++ build of the Studio's code framework and of the design's code uses, in the check script
// (scripts/check-architecture-studio-code-frameworks.mjs) and in the tests (architecture-studio-code-runners/cpp.js):
// every warning is an error, but one.
//
// -Wno-missing-field-initializers: the framework and the printed design code pass settings and parameters as
// designated initializers that name only the fields the design sets (`Buffer({.scope = ..., .capacity = 4})`,
// `connect<Queued>(receiver, {.delay_ms = 10})`); every field left out has its default member initializer. Clang 18,
// which CI uses, reports a designated initializer that leaves a field out under -Wmissing-field-initializers (part of
// -Wextra); Clang 19 moved that report to its own -Wmissing-designated-field-initializers, and GCC never made it.
module.exports = ['-Wall', '-Wextra', '-Werror', '-Wno-missing-field-initializers'];
