// One runner per language of the Code view, each with the same shape: `missing()` names the tool that is not
// installed (null when it is), `pipelines(cases)` and `roleClasses(classNames)` read facts from the running framework,
// and `build(designs)` prints each design's code, compiles it with the framework and builds its system on a fake
// platform, returning `{ design name: error }` for the ones that failed.
module.exports = {
  python: require('./python.js'),
  typescript: require('./typescript.js'),
  java: require('./java.js'),
  cpp: require('./cpp.js'),
};
