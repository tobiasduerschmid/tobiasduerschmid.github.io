/**
 * TutorialCode — Unified interactive tutorial engine
 *
 * Supports pluggable execution backends, selected via the YAML field
 * `backend`. The browser-native workers include:
 *
 *   backend: v86          (default) Full Linux VM via v86 emulator
 *   backend: pyodide      Python in-browser via Pyodide + Web Worker.
 *                         Uses an output panel instead of a terminal.
 *   backend: webcontainer Node.js via StackBlitz WebContainers.
 *                         Requires Cross-Origin Isolation (COOP/COEP).
 *   backend: haskell      Haskell via MicroHs compiled to WebAssembly.
 *   backend: cpp          C++17 via a browser Clang compiler and WASI worker.
 *                         Uses an output panel instead of a terminal.
 *
 * The UI (Monaco editor, split panels, step navigation, quizzes, tests) is
 * identical across backends. Only the execution layer differs.
 *
 * This file is the single tutorial runtime, including the v86 backend.
 */
(function () {
  'use strict';

  // URL of this script — used to resolve sibling worker URLs (uml-worker.js)
  // even when tutorial-code.js is served from a non-standard path.
  var SCRIPT_URL = (typeof document !== 'undefined'
    && document.currentScript && document.currentScript.src) || '';

  // ---------------------------------------------------------------------------
  // Pinned third-party assets. Every cross-origin script/style loaded by this
  // runtime must have a matching Subresource Integrity value below.
  // ---------------------------------------------------------------------------
  var CDN = {
    XTERM_JS: 'https://cdn.jsdelivr.net/npm/xterm@4.19.0/lib/xterm.min.js',
    XTERM_CSS: 'https://cdn.jsdelivr.net/npm/xterm@4.19.0/css/xterm.css',
    XTERM_FIT: 'https://cdn.jsdelivr.net/npm/xterm-addon-fit@0.5.0/lib/xterm-addon-fit.min.js',
    MARKED: 'https://cdn.jsdelivr.net/npm/marked@9.1.6/marked.min.js',
    WEBCONTAINER: '/js/vendor/webcontainer/api-1.6.4.js',
  };

  var CDN_INTEGRITY = Object.freeze({
    'https://cdn.jsdelivr.net/npm/xterm@4.19.0/lib/xterm.min.js':
      'sha384-oCDPyKUktjqfdFkt4w+d4Xr8sx5BY4V7jTID+/uOABIuJY5jvybHK9I2Y97Bys9D',
    'https://cdn.jsdelivr.net/npm/xterm@4.19.0/css/xterm.css':
      'sha384-CAUJ9lBaihiKDjVUl2YiWXGJPJ9WjsWZlyqblkhJU3lFzIQb368x0Ns1jDFrFJrW',
    'https://cdn.jsdelivr.net/npm/xterm-addon-fit@0.5.0/lib/xterm-addon-fit.min.js':
      'sha384-6M2z0GY6uKJvy5qdiP4Rg/fF4YNh3IF7X9j/iEEiFk707OW9nVCUNdOun47YwDyp',
    'https://cdn.jsdelivr.net/npm/marked@9.1.6/marked.min.js':
      'sha384-odPBjvtXVM/5hOYIr3A1dB+flh0c3wAT3bSesIOqEGmyUA4JoKf/YTWy0XKOYAY7',
  });

  function crossOriginIntegrity(url) {
    var resolved = new URL(url, window.location.href);
    if (resolved.origin === window.location.origin) return '';
    var integrity = CDN_INTEGRITY[resolved.href];
    if (!integrity) {
      throw new Error('Refusing to load cross-origin asset without integrity metadata: ' + resolved.href);
    }
    return integrity;
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      if (document.querySelector('script[src="' + url + '"]')) { resolve(); return; }
      var s = document.createElement('script');
      try {
        var integrity = crossOriginIntegrity(url);
        if (integrity) s.integrity = integrity;
      } catch (error) {
        reject(error);
        return;
      }
      s.src = url; s.onload = resolve;
      s.onerror = function () { reject(new Error('Failed to load: ' + url)); };
      // For cross-origin scripts, request CORS so the response works under
      // COEP=credentialless (used by webcontainer + debugger tutorials). Public
      // CDNs (jsdelivr, unpkg, cdnjs) all serve `Access-Control-Allow-Origin: *`,
      // so this is safe everywhere — including non-COEP pages where the
      // attribute is simply ignored.
      try {
        var u = new URL(url, window.location.href);
        if (u.origin !== window.location.origin) s.crossOrigin = 'anonymous';
      } catch (e) { /* invalid URL — let load attempt fail naturally */ }
      document.head.appendChild(s);
    });
  }

  function loadCSS(url) {
    if (document.querySelector('link[href="' + url + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = url;
    var integrity = crossOriginIntegrity(url);
    if (integrity) l.integrity = integrity;
    try {
      var u = new URL(url, window.location.href);
      if (u.origin !== window.location.origin) l.crossOrigin = 'anonymous';
    } catch (e) { /* ignore */ }
    document.head.appendChild(l);
  }

  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function shellQuote(s) {
    return "'" + String(s).replace(/'/g, "'\\''") + "'";
  }

  function normalizeTutorialAbsolutePath(value) {
    var raw = String(value || '');
    if (raw.charAt(0) !== '/' || raw.indexOf('\0') !== -1) return null;
    var segments = [];
    raw.split('/').forEach(function (segment) {
      if (!segment || segment === '.') return;
      if (segment === '..') {
        segments.pop();
        return;
      }
      segments.push(segment);
    });
    var normalized = '/' + segments.join('/');
    return /^\/tutorial(?:\/|$)/.test(normalized) ? normalized : null;
  }

  function b64EncodeUtf8(s) {
    var bytes = new TextEncoder().encode(String(s));
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64DecodeUtf8(s) {
    var bin = atob(String(s || ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  // Keep the whole operation on one Readline history entry, including heredocs.
  // eval preserves interactive-shell state such as cd, exports, and prompt hooks.
  function interactiveShellCommand(command) {
    return 'eval "$(printf %s ' + shellQuote(b64EncodeUtf8(command)) + ' | base64 -d)"';
  }

  // Login shells reload runtime-owned hooks after init restarts the learner's
  // shell. Keep the serial command on one line so its history marker covers
  // the whole update; .new files are excluded from /etc/profile's *.sh glob.
  function installShellProfile(name, commands) {
    const profile = '/etc/profile.d/tutorial-' + name + '.sh';
    const temporary = shellQuote(profile + '.new');
    return 'printf %s ' + shellQuote(b64EncodeUtf8(commands + '\n')) +
      ' | base64 -d > ' + temporary + ' && mv ' + temporary + ' ' + shellQuote(profile) +
      ' && . ' + shellQuote(profile);
  }

  function tutorialShellBatch(commands) {
    return (commands || [])
      .map(function (cmd) { return String(cmd).replace(/^git /, 'git --no-pager '); })
      .join('\n');
  }

  /** Repository-owned harness executed inside an opaque-origin data Worker. */
  function browserRunnerWorkerMain() {
    'use strict';

    var runId = 0;
    var serverHandler = null;
    var jsFiles = {};
    var fsFiles = {};
    var moduleCache = {};

    self.window = self;
    self.global = self;

    function send(type, text, extra) {
      var message = { __jsrun: true, __rid: runId, type: type, text: text || '' };
      Object.keys(extra || {}).forEach(function (key) { message[key] = extra[key]; });
      self.postMessage(message);
    }

    function format(args) {
      return Array.prototype.map.call(args, function (value) {
        if (typeof value !== 'object' || value === null) return String(value);
        try { return JSON.stringify(value, null, 2); }
        catch (error) { return String(value); }
      }).join(' ');
    }

    self.console = {
      log: function () { send('stdout', format(arguments) + '\n'); },
      info: function () { send('stdout', format(arguments) + '\n'); },
      warn: function () { send('stdout', '[warn] ' + format(arguments) + '\n'); },
      error: function () { send('stderr', format(arguments) + '\n'); },
    };
    self.addEventListener('error', function (event) {
      var error = event && event.error;
      send('stderr', String(error && (error.stack || error.message) || event.message || 'Worker error') + '\n');
      if (event && event.preventDefault) event.preventDefault();
    });
    self.addEventListener('unhandledrejection', function (event) {
      var reason = event && event.reason;
      send('stderr', 'UnhandledPromiseRejection: ' +
        String(reason && (reason.stack || reason.message) || reason || 'Unknown') + '\n');
    });

    function resolveRelative(specifier) {
      var normalized = String(specifier)
        .replace(/^(\.\.\/)+/, '')
        .replace(/^\.\//, '');
      if (Object.prototype.hasOwnProperty.call(jsFiles, normalized)) return normalized;
      if (Object.prototype.hasOwnProperty.call(jsFiles, normalized + '.js')) return normalized + '.js';
      var base = normalized.split('/').pop();
      if (Object.prototype.hasOwnProperty.call(jsFiles, base)) return base;
      if (Object.prototype.hasOwnProperty.call(jsFiles, base + '.js')) return base + '.js';
      return null;
    }

    function matchRoute(pattern, url) {
      if (!pattern || pattern === '*') return {};
      var patternParts = pattern.split('/');
      var urlParts = url.split('/');
      if (patternParts.length !== urlParts.length) return null;
      var params = {};
      for (var i = 0; i < patternParts.length; i++) {
        if (patternParts[i] && patternParts[i].charAt(0) === ':') {
          params[patternParts[i].slice(1)] = decodeURIComponent(urlParts[i]);
        } else if (patternParts[i] !== urlParts[i]) {
          return null;
        }
      }
      return params;
    }

    function makeRouter() {
      var routes = [];
      return {
        get: function (path, handler) { routes.push({ m: 'GET', p: path, h: handler }); },
        post: function (path, handler) { routes.push({ m: 'POST', p: path, h: handler }); },
        put: function (path, handler) { routes.push({ m: 'PUT', p: path, h: handler }); },
        delete: function (path, handler) { routes.push({ m: 'DELETE', p: path, h: handler }); },
        use: function (path, handler) {
          if (typeof path === 'function') { handler = path; path = '*'; }
          if (handler) routes.push({ m: 'USE', p: path, h: handler });
        },
        __routes: routes,
      };
    }

    function makeExpress() {
      var express = function () {
        var routes = [];
        var app = {
          get: function (path, handler) { routes.push({ m: 'GET', p: path, h: handler }); },
          post: function (path, handler) { routes.push({ m: 'POST', p: path, h: handler }); },
          put: function (path, handler) { routes.push({ m: 'PUT', p: path, h: handler }); },
          delete: function (path, handler) { routes.push({ m: 'DELETE', p: path, h: handler }); },
          all: function (path, handler) {
            ['GET', 'POST', 'PUT', 'DELETE'].forEach(function (method) {
              routes.push({ m: method, p: path, h: handler });
            });
          },
          use: function (path, handler) {
            if (typeof path === 'function') { handler = path; path = '*'; }
            if (!handler) return;
            routes.push(handler.__routes
              ? { m: 'MOUNT', p: path, router: handler.__routes }
              : { m: 'USE', p: path, h: handler });
          },
          listen: function (port, host, callback) {
            var ready = typeof host === 'function' ? host : callback;
            console.log('Express server listening on port ' + port);
            if (ready) ready();
            serverHandler = function (req, res) {
              res.status = function (status) { this._status = status; this.writeHead(status); return this; };
              res.json = function (object) {
                this.writeHead(this._status || 200);
                this.end(JSON.stringify(object, null, 2));
              };
              res.send = function (body) {
                if (typeof body === 'object') return this.json(body);
                this.end(String(body));
              };
              var found = null;
              var foundParams = {};
              outer: for (var routeIndex = 0; routeIndex < routes.length; routeIndex++) {
                var route = routes[routeIndex];
                if (route.m === 'MOUNT') {
                  var nestedUrl = req.url;
                  if (nestedUrl === route.p) nestedUrl = '/';
                  else if (nestedUrl.indexOf(route.p + '/') === 0) nestedUrl = nestedUrl.slice(route.p.length);
                  else continue;
                  for (var nestedIndex = 0; nestedIndex < route.router.length; nestedIndex++) {
                    var nested = route.router[nestedIndex];
                    if (nested.m !== req.method) continue;
                    var nestedParams = matchRoute(nested.p, nestedUrl);
                    if (nestedParams !== null) {
                      found = nested.h;
                      foundParams = nestedParams;
                      break outer;
                    }
                  }
                } else if (route.m === req.method) {
                  var params = matchRoute(route.p, req.url);
                  if (params !== null) { found = route.h; foundParams = params; break; }
                }
              }
              if (found) { req.params = foundParams; found(req, res); }
              else { res.writeHead(404); res.end('404 Not Found'); }
            };
          },
        };
        return app;
      };
      express.Router = makeRouter;
      express.json = function () {
        return function (req, res, next) { if (next) next(); };
      };
      return express;
    }

    function requireModule(specifier) {
      if (specifier === 'http') {
        return {
          createServer: function (handler) {
            serverHandler = handler;
            return {
              listen: function (port, host, callback) {
                var ready = typeof host === 'function' ? host : callback;
                console.log('HTTP server listening on port ' + port);
                if (ready) ready();
              },
            };
          },
        };
      }
      if (specifier === 'express') return makeExpress();
      if (specifier === 'fs') {
        return {
          readFile: function (path, encoding, callback) {
            if (typeof encoding === 'function') callback = encoding;
            setTimeout(function () {
              var data = fsFiles[path];
              if (data === undefined) callback(new Error("ENOENT: no such file or directory, open '" + path + "'"), null);
              else callback(null, data);
            }, 0);
          },
          readFileSync: function (path) {
            var data = fsFiles[path];
            if (data === undefined) throw new Error("ENOENT: no such file: '" + path + "'");
            return data;
          },
          writeFile: function (path, data, encoding, callback) {
            if (typeof encoding === 'function') callback = encoding;
            fsFiles[path] = String(data);
            setTimeout(function () { if (callback) callback(null); }, 0);
          },
          promises: {
            readFile: function (path) {
              return new Promise(function (resolve, reject) {
                setTimeout(function () {
                  var data = fsFiles[path];
                  if (data === undefined) reject(new Error("ENOENT: no such file or directory, open '" + path + "'"));
                  else resolve(data);
                }, 0);
              });
            },
          },
        };
      }
      if (typeof specifier === 'string' &&
          (specifier.indexOf('./') === 0 || specifier.indexOf('../') === 0 || specifier.indexOf('/') < 0)) {
        var key = resolveRelative(specifier);
        if (key === null) throw new Error('Cannot find module: ' + specifier);
        if (Object.prototype.hasOwnProperty.call(moduleCache, key)) return moduleCache[key];
        var module = { exports: {} };
        moduleCache[key] = module.exports;
        (new Function('require', 'module', 'exports', jsFiles[key]))(
          requireModule,
          module,
          module.exports
        );
        moduleCache[key] = module.exports;
        return module.exports;
      }
      throw new Error('Module not found: ' + specifier);
    }

    function startRun(message) {
      runId = message.runId;
      serverHandler = null;
      jsFiles = message.jsFiles || {};
      fsFiles = message.fsFiles || {};
      moduleCache = {};
      self.module = { exports: {} };
      self.exports = self.module.exports;
      self.require = requireModule;
      self.process = {
        argv: ['node', message.scriptPath || ''].concat(message.argv || []),
        env: {},
        platform: 'browser',
        version: 'v18.0.0',
        cwd: function () { return '/tutorial'; },
        exit: function () { throw new Error('__PROCESS_EXIT__'); },
        on: function () {},
        stdout: { write: function (text) { send('stdout', String(text)); } },
        stderr: { write: function (text) { send('stderr', String(text)); } },
      };
      try {
        (new Function(String(message.code || '')))();
      } catch (error) {
        if (!error || error.message !== '__PROCESS_EXIT__') {
          console.error(error && (error.stack || error.message) || error);
        }
      }
      send('sync_done', '');
      setTimeout(function () { send('done', ''); }, Math.max(1, Number(message.timeoutMs) || 5500));
    }

    function handleHttpRequest(message) {
      if (!serverHandler) return;
      var rawUrl = message.url;
      if (rawUrl.indexOf('http') === 0) {
        try {
          var parsed = new URL(rawUrl);
          rawUrl = parsed.pathname + parsed.search;
        } catch (error) { /* use the raw path */ }
      }
      var urlParts = rawUrl.split('?');
      var query = {};
      if (urlParts[1]) {
        urlParts[1].split('&').forEach(function (part) {
          var pair = part.split('=');
          query[decodeURIComponent(pair[0])] = decodeURIComponent(pair[1] || '');
        });
      }
      var body = message.body;
      try {
        if (typeof body === 'string' && /^[\[{]/.test(body.trim())) body = JSON.parse(body);
      } catch (error) { /* preserve the original string */ }
      var request = {
        method: message.method,
        url: urlParts[0],
        query: query,
        params: {},
        body: body,
        headers: {},
      };
      var response = {
        _body: '',
        _status: 200,
        writeHead: function (status) { this._status = status; },
        end: function (responseBody) {
          this._body = responseBody || this._body;
          send('http_response', '', { status: this._status, body: this._body });
        },
      };
      try {
        serverHandler(request, response);
      } catch (error) {
        response.writeHead(500);
        response.end(error && (error.stack || error.message) || String(error));
      }
    }

    self.addEventListener('message', function (event) {
      var message = event.data || {};
      if (message.type === 'run') startRun(message);
      else if (message.type === 'http_request') handleHttpRequest(message);
    });
  }

  // Exclude snapshots with leaked setup history or serial input still queued
  // after the old echoed-marker completion check. Learner progress is separate.
  var V86_SNAPSHOT_CACHE_VERSION = 8;
  var V86_SILENT_COMMAND_TIMEOUT_MS = 240000;
  // Instructor solution batches can contain multi-command Git workflows; keep
  // applySolution() pending until those scripts have a real chance to finish.
  var V86_VISIBLE_COMMAND_TIMEOUT_MS = 240000;
  // Worker messages are RPCs even though the transport is postMessage.  Every
  // request needs a finite lifetime so a crashed or wedged runtime cannot
  // retain callbacks forever.  Execution gets the shorter bound because a
  // timed-out learner program is recoverable by restarting its disposable
  // worker; initialization and authored setup receive more time for first-load
  // dependency work.
  var WORKER_BOOT_TIMEOUT_MS = 120000;
  var WORKER_REQUEST_TIMEOUT_MS = 60000;
  var WORKER_EXECUTION_TIMEOUT_MS = 30000;
  var WORKER_FILE_TIMEOUT_MS = 15000;
  // WebContainer is a remote-backed runtime. Neither its boot handshake nor a
  // spawned command is allowed to leave tutorial readiness pending forever.
  var WEBCONTAINER_BOOT_TIMEOUT_MS = 120000;
  var WEBCONTAINER_COMMAND_TIMEOUT_MS = 120000;
  var HASKELL_BOOT_TIMEOUT_MS = 30000;
  var HASKELL_EXECUTION_TIMEOUT_MS = 30000;
  var REACT_PREVIEW_READY = 'sebook-react-preview-ready';
  var REACT_ASSERTION_BROKER_READY = 'sebook-react-assertion-broker-ready';
  var REACT_ASSERTION_TIMEOUT_MS = 15000;

  function hashString(s) {
    var h = 2166136261;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function responseValidatorId(response) {
    if (!response || !response.headers) return '';
    return [
      response.headers.get('ETag') || '',
      response.headers.get('Last-Modified') || '',
      response.headers.get('Content-Length') || ''
    ].join('|');
  }

  var LANG_MAP = {
    sh: 'shell-sebook', bash: 'shell-sebook', zsh: 'shell-sebook',
    py: 'python', js: 'javascript', jsx: 'jsx', json: 'json',
    ts: 'typescript', tsx: 'jsx',
    yml: 'yaml', yaml: 'yaml', md: 'markdown',
    css: 'css', txt: 'plaintext', c: 'c', h: 'c', cpp: 'cpp',
    cc: 'cpp', cxx: 'cpp', 'c++': 'cpp', hpp: 'cpp', hh: 'cpp', hxx: 'cpp',
    makefile: 'makefile', Makefile: 'makefile',
    pl: 'prolog', pro: 'prolog',
    java: 'java', tla: 'tlaplus', aadl: 'aadl',
    hs: 'haskell', lhs: 'haskell',
  };

  function detectLanguage(filename) {
    if (/^[Mm]akefile$/.test(filename)) return 'makefile';
    if (/\.C$/.test(filename)) return 'cpp';
    var ext = filename.split('.').pop().toLowerCase();
    return LANG_MAP[ext] || 'plaintext';
  }

  var READ_ONLY_FILE_MESSAGE = 'This file is read-only in this tutorial.';

  /**
   * Give every step that declares no `files` key the tutorial's top-level
   * `shared_files` list. Steps share the one array, so the page data holds
   * the codebase once. An explicit `files: []` still means "no files".
   */
  function applySharedFiles(steps, sharedFiles) {
    if (!Array.isArray(sharedFiles)) return;
    steps.forEach(function (step) {
      if (step && step.files == null) step.files = sharedFiles;
    });
  }

  var MIXED_BACKEND_SUPPORTED = {
    pyodide: true,
    cpp: true,
    react: true,
    webcontainer: true,
    browser: true,
    // v86 participates in mixed tutorials so a single tutorial can pair a
    // compiled-language step (Linux VM + terminal) with an interpreted one.
    // Unlike the other mixed backends it needs an xterm terminal panel, which
    // _buildUI adds as a third runtime panel — see _mixedNeedsTerminal.
    v86: true,
  };

  var WORKER_BACKENDS = { pyodide: true, cpp: true, prolog: true, sql: true, haskell: true };

  function normalizeBackendName(name) {
    return String(name || 'v86').trim().toLowerCase();
  }

  function backendLabel(name) {
    var backend = normalizeBackendName(name);
    if (backend === 'pyodide') return 'Python';
    if (backend === 'cpp') return 'C++';
    if (backend === 'react') return 'React';
    if (backend === 'webcontainer') return 'Node.js';
    if (backend === 'browser') return 'Browser Node sandbox';
    if (backend === 'haskell') return 'Haskell';
    if (backend === 'compiler') return 'Compiler lab';
    if (backend === 'tla') return 'TLA+ / PlusCal';
    if (backend === 'aadl') return 'AADL';
    if (backend === 'c4') return 'C4 model';
    if (backend === 'none') return 'No runtime';
    if (backend === 'shell-pipeline') return 'Shell pipeline';
    if (backend === 'v86') return 'Linux VM';
    return backend;
  }

  // ---------------------------------------------------------------------------
  // TutorialCode — constructor
  // ---------------------------------------------------------------------------
  function TutorialCode(element, options) {
    options = options || {};
    this.root = typeof element === 'string'
      ? document.querySelector(element) : element;
    if (!this.root) throw new Error('TutorialCode: container element not found');

    var backend = normalizeBackendName(options.backend || 'v86');
    var steps = options.steps || [];
    applySharedFiles(steps, options.sharedFiles);
    var declaredBackendMap = {};
    var declaredBackends = [];
    var hasStepBackend = false;
    steps.forEach(function (step) {
      var stepBackend = normalizeBackendName((step && step.backend) || backend);
      if (step && step.backend) hasStepBackend = true;
      if (!declaredBackendMap[stepBackend]) {
        declaredBackendMap[stepBackend] = true;
        declaredBackends.push(stepBackend);
      }
    });
    var explicitMultipleBackend = backend === 'multiple';
    if (!explicitMultipleBackend && !declaredBackendMap[backend]) declaredBackends.push(backend);
    var mixedBackendMode = explicitMultipleBackend || (hasStepBackend && (
      declaredBackends.length > 1 ||
      normalizeBackendName(declaredBackends[0]) !== backend
    ));
    if (mixedBackendMode && declaredBackends.includes('tla')) throw new Error('TLA+ uses a single-backend tutorial workspace.');
    if (mixedBackendMode && declaredBackends.includes('aadl')) throw new Error('AADL uses a single-backend tutorial workspace.');
    if (mixedBackendMode && declaredBackends.includes('c4')) throw new Error('C4 uses a single-backend tutorial workspace.');
    if (mixedBackendMode && declaredBackends.includes('none')) throw new Error('A tutorial without a runtime cannot mix backends.');
    var hasReactStep = declaredBackends.indexOf('react') !== -1;
    var hasV86Step = declaredBackends.indexOf('v86') !== -1;
    var useTerminal = !mixedBackendMode &&
      (backend === 'v86' || (backend === 'webcontainer' && options.terminal === true));

    this.config = {
      backend: backend,
      ai_tutor: options.ai_tutor === true,
      ai_tutor_mode: options.ai_tutor_mode,
      shellManuals: options.shellManuals || {},
      tla: options.tla || {},
      aadl: options.aadl || {},
      c4: options.c4 || {},
      defaultBackend: backend,
      v86Path: options.v86Path || '/assets/v86',
      vmPath: options.vmPath || '/vm/dist',
      // 192 MB strikes the right balance: enough headroom for Linux to
      // unpack the ~30 MB-compressed initramfs into tmpfs (which expands to
      // ~120 MB) without panicking, while still saving ~25% on save_state /
      // restore_state cost vs 256. 128 MB triggers "Initramfs unpacking
      // failed: write error" → kernel panic; don't lower further without
      // also slimming the rootfs.
      memoryMB: options.memoryMB || 192,
      fontSize: options.fontSize || 16,
      // Restore from a pre-booted snapshot (gzipped) if available, skipping
      // the kernel boot. Set useSnapshot: false to force a fresh boot.
      useSnapshot: options.useSnapshot !== false,
      snapshotName: options.snapshotName || 'state.bin.gz',
      workerPath: options.workerPath || '/js/pyodide-worker.js',
      sqlWorkerPath: options.sqlWorkerPath || '/js/sql-worker.js',
      prologWorkerPath: options.prologWorkerPath || '/js/prolog-worker.js',
      cppWorkerPath: options.cppWorkerPath || '/js/cpp-worker.js',
      haskellFramePath: options.haskellFramePath || '/haskell-runtime-frame.html',
      // Derived flags
      useTerminal: useTerminal,
      usePreview: (backend === 'react' || hasReactStep),    // live iframe preview for React tutorials
      umlPopupUrl: options.umlPopupUrl || '/uml-popup.html',
      // Editor IDE features (opt-in via YAML).
      //   linter: true / "pyflakes"  → live diagnostics in Monaco gutter
      //   gitGutter: true            → +/-/~ markers next to changed lines
      //                                (requires git_graph; auto-disabled if absent)
      enableLinter:  options.linter === true || options.linter === 'pyflakes' ||
                     options.linter === 'on'  || options.linter === 'enabled',
      enableGitGutter: !!options.gitGutter && !!options.gitGraph,
      // Opt-in Pyodide run options, set only by the tutorials Architecture Studio generates
      // (js/architecture-studio/code-run-tutorial.mjs); every other tutorial keeps the default path.
      //   syncFilesOnRun    → Run writes every editor file to the worker first, not only run_file
      //   testDetails       → a failed check's row shows the last line of its error
      //   interruptibleRuns → Stop raises KeyboardInterrupt through a shared interrupt buffer, and
      //                       restarts the worker only when that does not end the run
      //   onRunComplete     → called after each Run with { exitCode, readFile(path) }
      syncFilesOnRun: options.syncFilesOnRun === true,
      testDetails: options.testDetails === true,
      interruptibleRuns: options.interruptibleRuns === true,
      onRunComplete: typeof options.onRunComplete === 'function' ? options.onRunComplete : null,
    };

    this.steps = backend === 'prolog'
      ? steps.map(this._normalizePrologStep.bind(this))
      : steps;
    // Opt-in navigation for multi-folder steps (top-level `file_tree` and
    // `project_search`). With the tree on, the tab strip lists only the
    // files the learner opened; every step file still has a Monaco model.
    this.fileTreeEnabled = options.fileTree === true;
    this.projectSearchEnabled = options.projectSearch === true;
    this._openTabs = this.fileTreeEnabled ? new Set() : null;
    // Aborted by destroy(); owns listeners added by optional workspace
    // components (file tree, project search, authored-diagram pane).
    this._lifecycleEvents = new AbortController();
    this.progressVersion = options.progressVersion || null;
    this.legacyStepKeys = options.legacyStepKeys || [];
    this._progressMigrationNotice = '';
    if (this.progressVersion) {
      const keys = this.steps.map(step => step.key);
      if (keys.some(key => typeof key !== 'string' || !key) || new Set(keys).size !== keys.length) {
        throw new Error('Versioned tutorial progress requires a unique key on every step.');
      }
    }
    this.setupCommandsByBackend = options.setupCommandsByBackend || {};
    this.setupCommands = mixedBackendMode ? [] : (options.setupCommands || []);
    this._declaredBackends = declaredBackends;
    this._mixedBackendMode = mixedBackendMode;
    // Mixed tutorials keep config.useTerminal false (it drives the
    // single-backend layout branches). This flag is the mixed-mode
    // equivalent: build the terminal panel, load xterm, and start the
    // terminal even while a non-v86 step is showing.
    this._mixedNeedsTerminal = mixedBackendMode && hasV86Step;
    this._backendInitPromises = {};
    this._backendReady = {};
    this._activeRequestedBackend = backend;
    this.requireTests = options.requireTests || false;
    this.requireQuiz = options.requireQuiz !== false;
    this.allowSkipSteps = options.allowSkipSteps === true;
    this.instructorMode = options.instructorMode || false;
    this.disableQuiz = options.disableQuiz || false;
    this.lectureMode = options.lectureMode || false;
    this.tutorialId = options.tutorialId || 'default';
    this._stepsPassed = new Set();
    this._quizPassed = new Set();
    this._stepsUnlocked = new Set(this.allowSkipSteps
      ? this.steps.map(function (_, index) { return index; })
      : [0]);
    this._stepsVisited = new Set();      // tracks first-time entry
    this.currentStep = -1;
    // autosaveType: falsy = disabled, "files" = save/restore files only (default),
    //              "commands-and-files" = replay solution commands on restore
    var autosaveType = options.autosaveType === 'none' ? null : options.autosaveType;
    this.autosaveType = autosaveType || null;           // tutorial-level mode
    this.allowAutosave = !!this.autosaveType;            // computed convenience flag
    // resetType: "files" = reset only starter files (default),
    //            "commands" = replay all prior solutions + setup_commands (like autosave restore)
    this.resetType = options.resetType || 'files';
    this.autoSaveEnabled = this.allowAutosave;             // toggled from navbar
    this._sessionDrafts = { files: {}, stepFiles: {} };
    // Diagram challenge records by _draftStepKey, saved as `diagramChallenges`.
    this._diagramChallengeRecords = {};
    // Design review records by _draftStepKey, saved as `designReviews`.
    this._designReviewRecords = {};
    this._originalContent = {};           // tracks original file content for dirty detection
    this.booted = false;
    this._httpEnabled = this.steps.some(function (s) { return s.http_client; });

    // v86 state
    this.emulator = null;
    this._muteCount = 0;           // >0 ⇒ suppress serial→xterm output
    this._executableFiles = new Set();
    this._inputLine = '';
    this._silentQueue = [];          // queued _runSilent Promises
    this._silentRunning = false;      // true while a silent cmd is in-flight
    this._silentListeners = [];       // in-flight _runSilent listener registrations
    this._silentFailure = null;       // unknown shell state after a command deadline
    this._resetInProgress = false;    // guard against concurrent resetStep() calls
    // Resolves when the active step's files, setup commands, and derived
    // visible files are ready. Solution application and callers of loadStep()
    // use this as the single step-readiness barrier.
    this._stepSetupPromise = null;
    this._stepLoadSequence = 0;
    this._latestStepLoadRequestId = 0;
    this._activeStepLoadRequest = null;
    this._pendingStepLoadRequest = null;
    this._visFilterMarker = null;     // string to suppress from xterm output
    this._visFilterBuf = '';       // partial-match buffer for _visFilterMarker
    this._rpcPending = {};            // virtio-console RPC id -> callbacks
    this._rpcBuf = '';                // partial virtio-console line buffer
    this._rpcSeq = 0;
    this._rpcAvail = undefined;
    this._rpcAvailPromise = null;
    this._rpcNegativeUntil = 0;
    this._rpcListenerInstalled = false;
    this._backgroundShellCwd = null;
    this._snapshotDBPromise = null;
    this._snapshotCacheIdentity = null;
    this._vmSnapshotAssetId = '';

    // xterm state
    this.term = null;
    this.fitAddon = null;
    this._terminalReadyForInput = false; // true once the prompt is visible to the student
    this._terminalSetupInProgress = false;
    this._terminalPromptRevealAttempted = false;
    this._terminalReadinessTimer = null;
    this._legacySerialBackgroundSkipLogged = false;

    // Monaco state
    this.editor = null;
    this.editorModels = {};
    this.activeFileName = null;
    this._suppressAutoSave = false;

    // Split-editor state (two Monaco editors side-by-side: tests left, code right).
    // Enabled per-tutorial via `editor_split: true` in YAML. Students can toggle
    // between split and unified-tabs view; the preference is persisted per tutorial.
    this.editorSplitSupported = !!options.editorSplit;
    this._splitActive = this.editorSplitSupported;
    if (this.editorSplitSupported) {
      try {
        var _splitPref = localStorage.getItem('tutorial-editor-split-' + this.tutorialId);
        if (_splitPref === 'true') this._splitActive = true;
        else if (_splitPref === 'false') this._splitActive = false;
      } catch (e) { /* localStorage unavailable — keep default */ }
    }
    this.editor2 = null;                // secondary Monaco editor (right pane)
    this._leftActiveFile = null;         // file shown in left pane
    this._rightActiveFile = null;        // file shown in right pane
    this._filePaneOverrides = {};        // filename → 'left'|'right' (from YAML `pane:`)

    // Per-tutorial override for the output/terminal panel's height (e.g. "40%",
    // "320px"). When set, the bottom panel uses this as its flex-basis and the
    // editor panel fills the rest. Tutorials that want more runtime output
    // visible (like TDD, which shows multiple passing/failing tests) opt in.
    this.outputHeight = options.outputHeight || null;

    // Reverse sync (v86 / webcontainer)
    this._reverseSyncTimer = null;
    this._reverseSyncBusy = false;

    // Test runner
    this._testListening = false;
    this._testBuffer = '';
    this._testResults = [];
    this._testCallbacks = [];

    // Test cooldown — `cooldown_seconds` in YAML triggers a per-step waiting
    // period after every "Test My Work" run before the visible test button can
    // be clicked again. During cooldown the user can still re-run the tests
    // via an "I'm sure" button that hides the result panel; if those silent
    // tests pass, the next step still unlocks. The remaining time persists
    // across reloads (localStorage) so refreshing can't bypass it. See
    // _renderTestButton, _runTests({silent}), _startTestCooldown.
    this._testCooldownSeconds = options.cooldownSeconds || 0;
    this._testCooldownTimer = null;
    this._testRunInFlight = false;
    this._silentTestRun = false;
    this._testRunSequence = 0;
    this._activeTestRun = null;
    if (this._testCooldownSeconds > 0) {
      this._testCooldownStorageKey = 'tutorial-cooldown-' + this.tutorialId;
    }

    // Timed practice state is opt-in per step via `max-time` (minutes).
    // Deadlines and lockout windows persist so refreshes cannot reset the
    // clock for an active attempt.
    this._timedPracticeStorageKey = 'tutorial-time-practice-' + this.tutorialId;
    this._timedPracticeTimer = null;
    this._timedPracticeCurrentStep = null;
    // The practice break the instructions view shows while a step is locked.
    this._timedPracticeLockoutView = null;

    // Worker/executor state for browser-native backends. The Haskell backend
    // uses a sandboxed iframe behind the same postMessage-shaped interface
    // because the upstream MicroHs build exceeds Chrome Worker's call stack.
    this._worker = null;
    this._workerBackend = null;
    this._multipleWorkerBackends = declaredBackends.filter(function (name) {
      return WORKER_BACKENDS[name];
    }).length > 1;
    this._workerMsgId = 0;
    this._workerCallbacks = {};
    // Last content acknowledged by a disposable worker for every workspace
    // file, including files whose Monaco tabs were later closed. A worker
    // restart loses its in-memory filesystem, so the restart transaction
    // replays this map before restoring the currently-open editor models.
    this._workerWorkspaceFiles = Object.create(null);
    this._workerRestartPromise = null;
    this._workerRestartBackend = null;
    this._destroyed = false;
    this._runSequence = 0;
    this._activeRunTransaction = null;
    this._haskellRestartPromise = null;
    this._haskellExecutionTimeoutMs = HASKELL_EXECUTION_TIMEOUT_MS;

    // WebContainers state
    this._webcontainer = null;
    this._shellProcess = null;
    this._shellWriter = null;
    this._shellInputWriter = null;
    this._shellOutputReader = null;
    this._shellInputDispose = null;
    this._webcontainerRunProcess = null;
    this._webcontainerRunFinish = null;
    this._webcontainerServerUrls = {};
    this._webcontainerServerReadyUnsub = null;
    this._webcontainerUnavailableReason = null;
    this._webcontainerCommandQueue = Promise.resolve();
    this._webcontainerCwd = '/tutorial';
    this._webcontainerBootTimeoutMs = WEBCONTAINER_BOOT_TIMEOUT_MS;

    // Git graph state
    this.gitGraphPath = options.gitGraphPath || null;
    this.gitSetupCommands = options.gitSetupCommands || [];
    this._gitGraph = null;
    this._currentView = 'editor';
    this._gitGraphAutoRefreshTimer = null;
    this._gitGraphRefreshing = false;
    this._lastGitGraphStateText = null;
    this._gitGraphStateDirty = false;
    this._gitGraphRefreshPending = false;
    this._gitGraphRefreshGeneration = 0;
    this._gitGraphHookInstalled = false;
    this._gitGraphHookMode = null;

    // Make DAG state — enabled when YAML sets `make_dag: /path/to/dir`.
    // Mirrors the git-graph lifecycle: a parallel SVG pane that visualizes
    // the dependency graph Make would walk, refreshed on file save and
    // shell-command completion. See js/make-graph.js for the renderer.
    this.makeDagPath = options.makeDagPath || null;
    this.makeDagOptions = options.makeDagOptions || {};
    this._makeDag = null;
    this._makeDagAutoRefreshTimer = null;
    this._makeDagRefreshing = false;
    this._lastMakeDagStateText = null;
    this._lastMakeDagStatePath = null;
    this._promptDetectBuf = '';
    this._promptRedrawTimer = null;
    this._backgroundSyncPauseCount = 0;
    this._restartFileWatchOnResume = false;

    // User-command listener (git-playground pattern). When configured globally
    // or per-step, each user-typed terminal command is piped (as stdin) to
    // the listener shell expression via a PROMPT_COMMAND hook installed in
    // _setupFilesystem — backend-run commands are excluded by HISTIGNORE so
    // only real user input flows through.
    this.userCommandListener = options.userCommandListener || null;
    this._activeUserCmdListener = '';

    // Post-fileload setup commands. Run silently AFTER a step's files have
    // been synced to the VM (first-visit, reset, and autosave-restore paths).
    // Lets a tutorial like git-playground replay a saved script on top of a
    // freshly-restored VM.
    this.postFileloadSetupCommands = options.postFileloadSetupCommands || [];

    // Per-step VM snapshot cache (v86 only, in-memory for this session).
    // Keyed by step index; value is a v86 save_state() result. Populated
    // whenever we finish producing the "clean entry state" of a step —
    // first-visit setup_commands completing, or a reset/restore replay
    // finishing. Reset / autosave-restore check this first and restore
    // directly instead of replaying prior steps.
    this._stepEntrySnapshots = {};

    // UML diagram state
    this._umlDiagramEnabled = options.uml_diagram || false;
    this._umlPositionRight = options.uml_position === 'right'; // diagram in right bottom tab
    this._umlPositionBelow = options.uml_position === 'below'; // diagram below instructions (always visible)
    this._umlPositionBottomLeft = options.uml_position === 'bottom-left'; // diagram pane below left panel (always visible)
    // bottom-right SWAPS the UML and Output panels: UML goes below editors (workspace),
    // and Output moves below instructions (left column). Use when the live class
    // diagram is more important than test output during the work cycle.
    // Independent of UML positioning: hoist the Output panel into the left column
    // (below instructions). When combined with `uml_position: 'right'`, the right
    // tabbed panel reduces to UML-only (no Output tab/view), giving you a clean
    // Output-bottom-left / UML-bottom-right layout.
    this._outputPositionBottomLeft = options.output_position === 'bottom-left';
    // Optional override of the Run button label (e.g. "Test" for pytest-driven tutorials).
    this._runLabel = options.run_label || 'Run';
    // `run: false` (tutorials whose files are read, never run): no Run button,
    // no OUTPUT panel, and no Ctrl/Cmd+Enter. Only the standard Output panel
    // is removed; terminal, preview, and tabbed bottom panels ignore it.
    // `backend: none` has nothing to run, so it implies `run: false`.
    this.runEnabled = options.run !== false && backend !== 'none';
    // `instructions_width: narrow` starts the instructions column narrower
    // (css/tutorial.css); a width the learner drags to still wins.
    this._instructionsWidth = options.instructions_width === 'narrow' ? 'narrow' : null;
    // Auto-pytest mode: when true and backend is pyodide, clicking Run on
    // pytest-named file(s) invokes `pytest.main([path, ...paths, "-v"])`
    // instead of exec'ing a file as a script. A step can set `run_files` to
    // run multiple pytest files. The Run button also relabels itself to "Test".
    this._pytestMode = !!options.pytest;
    this.playwrightConfig = options.playwright
      ? (typeof options.playwright === 'object' ? options.playwright : { enabled: true })
      : null;
    this._playwrightMode = !!(this.playwrightConfig && this.playwrightConfig.enabled !== false);
    this._studentPlaywrightRun = null;
    this._playwrightRunController = null;
    this._umlDefaultView = options.uml_default_view || false; // UML tab shown by default instead of Output
    this._umlContainer = null;
    this._umlContentEl = null;
    this._umlRefreshTimer = null;
    this._umlActiveType = options.uml_default_type === 'sequence' ? 'sequence' : 'class'; // 'class' or 'sequence'
    this._umlWatchedFiles = [];         // Set per-step from YAML uml_files
    this._umlRefreshPending = false;    // A refresh was requested while files were loading
    this._umlLanguage = 'python';      // Auto-detected from watched source-file extensions.
    this._umlClassLayoutPreference = options.uml_class_layout || 'compact';
    this._umlClassLayoutDefault = this._umlClassLayoutPreference; // global fallback for per-step overrides
    this._umlHideFlags = [];             // Per-step hide flags: ['visibility'], ['multiplicity'], etc.
    this._umlLastDiagrams = null;       // {classDiagram, sequenceDiagram}
    this._umlDiagramView = 'implementation';
    this._umlViewControls = [];
    this._umlViewEvents = new AbortController();
    this._umlAnalysisRequestId = 0;     // monotonic id; later analyses supersede earlier ones
    this._umlRenderRequestId = 0;       // monotonic id; later renders supersede earlier ones
    this._umlViewActive = false;        // true when UML tab is selected
    this._umlMermaidCounter = 0;        // unique id for mermaid.render calls
    this._umlZoom = 1;                  // current zoom level (inline view)
    this._umlFsZoom = 1;               // current zoom level (fullscreen view)
    this._umlFullscreenEl = null;       // fullscreen overlay element
    this._umlFsContentEl = null;        // fullscreen diagram content element
    this._umlCustomColor = this._loadUMLColorCookie(); // user-chosen accent color (null = default)
    this._umlChannel = null;       // BroadcastChannel for popup sync
    this._umlPopupWindow = null;   // reference to pop-out window

    // React preview state
    this._previewFrame = null;
    this._previewTestBtn = null;
    this._reactRebuildTimer = null;
    this._reactPreviewGeneration = 0;
    this._reactPreviewReady = false;
    this._pendingReactPatch = null;
    this._reactPatchDeferred = false;
    this._reactPreviewReadyWaiters = {};
    this._reactPreviewMessageHandler = null;
    this._reactAssertionRequestId = 0;
    this._reactAssertionRequests = new Map();
    this._reactAssertionPort = null;
    this._reactAssertionPortGeneration = -1;

    // Browser JS runner state
    this._jsRunnerWorker = null;
    this._jsRunnerMsgId = 0;
    this._jsFinish = null;
    this._jsSafetyTimer = null;

    // Time-travel debugger opt-in. Supported backends:
    //   - pyodide (Python, via bdb + sys.settrace, in a Web Worker + SAB)
    //   - webcontainer (Node.js, via in-process V8 inspector + JSON-over-stdio)
    //   - browser (in-page sandboxed JS, via acorn AST instrumentation +
    //     sibling iframe + SAB for sync pause)
    //   - prolog / haskell (cooperative interpreter/evaluation trace messages)
    // When false, no debugger code is loaded — see js/debugger/main.js. When
    // true, _buildUI() lazy-loads the debugger module after the base UI is
    // constructed.
    this.debuggerEnabled = !!options.debugger && (
      backend === 'pyodide' || backend === 'webcontainer' || backend === 'browser' ||
      backend === 'prolog' || backend === 'haskell' || backend === 'java'
    );
    this.debuggerOptions = options.debuggerOptions || {};
  }

  TutorialCode.prototype._stepRequestedBackend = function (step) {
    return normalizeBackendName((step && step.backend) || this.config.defaultBackend || 'v86');
  };

  TutorialCode.prototype._effectiveBackend = function (requestedBackend) {
    var requested = normalizeBackendName(requestedBackend);
    if (requested === 'webcontainer' && this._webcontainerUnavailableReason) return 'browser';
    return requested;
  };

  TutorialCode.prototype._setupCommandsForBackend = function (requestedBackend, effectiveBackend) {
    var requested = normalizeBackendName(requestedBackend);
    var effective = normalizeBackendName(effectiveBackend || requested);
    var byBackend = this.setupCommandsByBackend || {};
    var commands = byBackend[requested] || byBackend[effective] || [];
    return Array.isArray(commands) ? commands : [];
  };

  TutorialCode.prototype._setActiveBackend = function (requestedBackend) {
    var requested = normalizeBackendName(requestedBackend);
    var effective = this._effectiveBackend(requested);
    this._activeRequestedBackend = requested;
    this.config.backend = effective;
    if (!this._mixedBackendMode) {
      this.config.useTerminal = (
        effective === 'v86' ||
        (effective === 'webcontainer' && this.config.useTerminal)
      );
      this.config.usePreview = effective === 'react';
    }
    if (this.root) {
      this.root.setAttribute('data-requested-backend', requested);
      this.root.setAttribute('data-active-backend', effective);
    }
    this._updateRuntimePanelVisibility(effective);
    this._refreshRunButtonLabel();
    this._updatePreviewTestButton();
  };

  TutorialCode.prototype._updateRuntimePanelVisibility = function (backend) {
    if (!this._mixedBackendMode || !this.root) return;
    var effective = normalizeBackendName(backend || this.config.backend);
    var showPreview = effective === 'react';
    var showTerminal = effective === 'v86';
    var outputPanel = this.root.querySelector('.tvm-output-panel');
    var previewPanel = this.root.querySelector('.tvm-preview-panel');
    var terminalPanel = this.root.querySelector('.tvm-terminal-panel');
    if (outputPanel) outputPanel.hidden = showPreview || showTerminal;
    if (previewPanel) previewPanel.hidden = !showPreview;
    if (terminalPanel) terminalPanel.hidden = !showTerminal;
    // xterm measures its container to pick a cell grid. A fit() performed
    // while the panel was hidden yields a 0-column terminal, so re-fit (and
    // re-sync the guest's stty) once the panel is actually laid out.
    if (showTerminal && this.fitAddon) {
      var self = this;
      requestAnimationFrame(function () {
        try { self.fitAddon.fit(); } catch (e) { /* container not laid out yet */ }
        if (self.term) self._syncTerminalSize(self.term.cols, self.term.rows);
      });
    }
  };

  TutorialCode.prototype._ensureBackendReady = function (requestedBackend, opts) {
    var self = this;
    opts = opts || {};
    var requested = normalizeBackendName(requestedBackend);
    if (this._mixedBackendMode && !MIXED_BACKEND_SUPPORTED[requested]) {
      return Promise.reject(new Error(
        'Mixed-backend tutorials currently support cpp, v86, pyodide, react, webcontainer, and browser steps only.'
      ));
    }

    var effective = this._effectiveBackend(requested);
    // Browser compilers share the worker protocol, but never its interpreter
    // instance. Replace the worker when changing languages and restore source
    // files from the host; this also bounds memory in mixed-language lessons.
    if (WORKER_BACKENDS[effective] && this._workerBackend && this._workerBackend !== effective) {
      this._invalidateBackendReadiness(this._workerBackend);
      this._terminateWorker('Switching tutorial language');
    }
    if (!opts.prewarm) this._setActiveBackend(requested);
    if (this._backendReady[requested] || this._backendReady[effective]) {
      if (!opts.prewarm) this._setActiveBackend(requested);
      return Promise.resolve();
    }
    if (this._backendInitPromises[requested]) {
      return this._backendInitPromises[requested].then(function () {
        if (!opts.prewarm) self._setActiveBackend(requested);
      });
    }

    var previousRequested = this._activeRequestedBackend;
    var previousBackend = this.config.backend;
    var setupCommandsForBackend = this._setupCommandsForBackend(requested, effective);
    if (!opts.prewarm) this.config.backend = requested;

    var initPromise = Promise.resolve().then(function () {
      return self._initBackend(requested, setupCommandsForBackend, {
        suppressLoading: !!opts.prewarm,
      });
    }).then(function () {
      if (self._multipleWorkerBackends && WORKER_BACKENDS[effective]) {
        return self._replayWorkerWorkspace(self._workerWorkspaceFiles, effective);
      }
    }).then(function () {
      if (self._backendInitPromises[requested] !== initPromise) {
        throw new Error(backendLabel(requested) + ' initialization was superseded');
      }
      var resolved = self._effectiveBackend(requested);
      self._backendReady[requested] = true;
      self._backendReady[resolved] = true;
      if (opts.prewarm) {
        if (self._activeRequestedBackend === previousRequested) {
          self._setActiveBackend(previousRequested);
        }
      } else {
        self._setActiveBackend(requested);
        // A Run cancelled during a language switch finishes while the next
        // compiler is still booting. Restore its controls only after that
        // replacement worker and its workspace are actually ready.
        if (self._multipleWorkerBackends && WORKER_BACKENDS[resolved] &&
            !self._activeRunTransaction && !self._testRunInFlight) {
          self._setRunTransactionControls('idle');
        }
      }
    }, function (err) {
      if (!opts.prewarm || self._activeRequestedBackend === previousRequested) {
        self.config.backend = previousBackend;
        self._activeRequestedBackend = previousRequested;
        self._updateRuntimePanelVisibility(previousBackend);
      }
      throw err;
    }).then(function () {
      if (self._backendInitPromises[requested] === initPromise) {
        delete self._backendInitPromises[requested];
      }
    }, function (err) {
      if (self._backendInitPromises[requested] === initPromise) {
        delete self._backendInitPromises[requested];
      }
      throw err;
    });

    this._backendInitPromises[requested] = initPromise;
    return initPromise;
  };

  /**
   * Mark one backend unavailable and detach any obsolete readiness promise.
   * A pending initialization that later settles observes that it no longer
   * owns the cache entry and cannot publish stale readiness.
   */
  TutorialCode.prototype._invalidateBackendReadiness = function (requestedBackend) {
    var requested = normalizeBackendName(requestedBackend);
    var effective = this._effectiveBackend(requested);
    delete this._backendReady[requested];
    delete this._backendReady[effective];
    delete this._backendInitPromises[requested];
    if (effective !== requested) delete this._backendInitPromises[effective];
  };

  TutorialCode.prototype._prewarmNextBackend = function (index) {
    if (!this._mixedBackendMode) return;
    var self = this;
    var current = this._stepRequestedBackend(this.steps[index]);
    var queued = {};
    var chain = this._prewarmQueue || Promise.resolve();
    for (var offset = 1; offset < this.steps.length; offset++) {
      var nextIndex = (index + offset) % this.steps.length;
      var nextBackend = this._stepRequestedBackend(this.steps[nextIndex]);
      if (nextBackend !== current &&
          nextBackend !== 'v86' &&
          !(this._multipleWorkerBackends && WORKER_BACKENDS[nextBackend]) &&
          !this._backendReady[nextBackend] &&
          !this._backendInitPromises[nextBackend] &&
          !queued[nextBackend]) {
        queued[nextBackend] = true;
        chain = chain.then((function (backendToWarm) {
          return function () {
            if (self._backendReady[backendToWarm] || self._backendInitPromises[backendToWarm]) return;
            return self._ensureBackendReady(backendToWarm, { prewarm: true });
          };
        })(nextBackend)).catch(function (err) {
          console.warn('[TutorialCode] Failed to prewarm backend:', err);
        });
      }
    }
    this._prewarmQueue = chain;
  };

  TutorialCode.prototype._prefersReducedMotion = function () {
    if (typeof window.__prefersReducedMotion === 'function') {
      return window.__prefersReducedMotion();
    }
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------
  TutorialCode.prototype.start = function () {
    var self = this;
    var restoreErrorMessage = null;
    function handleRestoreFailure(error) {
      var failure = error instanceof Error ? error : new Error(String(error));
      restoreErrorMessage = 'Failed to restore progress: ' + failure.message;
      self._suppressAutoSave = false;
      self._resumeBackgroundSync();
      throw failure;
    }
    this._buildUI();
    this._showLoading('Loading tutorial environment…');

    return this._loadDependencies()
      .then(function () {
        if (self.config.useTerminal || self._mixedNeedsTerminal) {
          self._showLoading('Starting terminal…');
          self._initTerminal();
        }
        return self._initEditor();
      })
      .then(function () {
        if (!self._mixedBackendMode) return self._initBackend();
      })
      .then(function () {
        // Time-travel debugger lazy-load. When `debugger: true` in YAML, fetch
        // the debugger module + stylesheet on demand and let it attach to the
        // already-built UI + Monaco instance + worker. When false, this is a no-op.
        if (self.debuggerEnabled) return self._loadDebuggerModule();
      })
      .then(function () {
        // Watch for dark-mode class changes and re-theme Monaco + terminal (all backends).
        // Only the active React step may rebuild: mixed tutorials retain a
        // hidden preview panel while other languages own the current files.
        if (window.MutationObserver) {
          var mo = new MutationObserver(function () {
            self._applyTheme(self._isDarkMode());
            if (self.config.backend === 'react') self._rebuildReactPreview();
          });
          mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        }
        if (self.steps.length > 0) {
          // URL hash (e.g. #express-routing) is explicit user intent — always honour it
          var hashStep = self._resolveStepFromHash();

          // Respect the user's navbar toggle preference (persisted as 'tutorial-autosave').
          // Default is on; only skip restore when the user has explicitly set it to 'false'.
          var userAutosavePref = localStorage.getItem('tutorial-autosave');
          var userAutosaveOn = userAutosavePref !== 'false';
          if (!userAutosaveOn) self.autoSaveEnabled = false; // keep in sync before navbar wires up
          var saved = ((hashStep < 0 || self.progressVersion) && self.allowAutosave && userAutosaveOn)
            ? self._loadSavedProgress() : null;
          if (saved) {
            // Stable deep links select the destination without discarding saved
            // completion records when the learner reloads a versioned tutorial.
            if (hashStep >= 0) saved.step = hashStep;
            // An older gated save must not restrict a now freely navigable tutorial.
            if (saved.stepsUnlocked && !self.allowSkipSteps) self._stepsUnlocked = new Set(saved.stepsUnlocked);
            // Always ensure all steps up to the saved step are unlocked
            // (handles old saves AND incomplete unlock data)
            for (var si = 0; si <= saved.step; si++) self._stepsUnlocked.add(si);
            if (saved.stepsVisited) {
              self._stepsVisited = new Set(saved.stepsVisited);
            } else {
              // Legacy saves predate stepsVisited. Only those require the old
              // assumption that the persisted current step was fully ready.
              self._stepsVisited.add(saved.step);
            }
            if (saved.stepsPassed) self._stepsPassed = new Set(saved.stepsPassed);
            if (saved.quizPassed) self._quizPassed = new Set(saved.quizPassed);
            if (saved.diagramChallenges && typeof saved.diagramChallenges === 'object') {
              self._diagramChallengeRecords = Object.assign({}, saved.diagramChallenges);
            }
            if (saved.designReviews && typeof saved.designReviews === 'object') {
              self._designReviewRecords = Object.assign({}, saved.designReviews);
            }
            // Suppress autosave for the entire restore sequence so loadStep's
            // end-of-step _autoSaveProgress cannot clobber localStorage with
            // starter-file content before the saved files have been applied.
            self._suppressAutoSave = true;
            self._pauseBackgroundSync();
            var savedStepLoaded = Promise.resolve().then(function () {
              return self.loadStep(saved.step);
            });
            if (self.autosaveType === 'commands-and-files') {
              // _restoreCommandsAndFiles re-enables autosave after _applySavedFiles
              return savedStepLoaded.then(function () {
                return self._restoreCommandsAndFiles(saved);
              }).then(function () {
                var curStep = self.steps[saved.step];
                return self._runStepDir(curStep).then(function () {
                  return self._ensureGitGraphPromptHook();
                }).then(function () {
                  return self._refreshPrompt();
                }).then(function () {
                  self._hideLoading();
                  self._resumeBackgroundSync();
                  self._refreshGitGraph();
                });
              }).catch(handleRestoreFailure);
            } else {
              return savedStepLoaded.then(function () {
                return self._applySavedFiles(saved.files, saved.activeFile);
              }).then(function () {
                self._suppressAutoSave = false;
                // Persist the correctly-restored state immediately
                self._autoSaveProgress();
                var curStep = self.steps[saved.step];
                return self._runStepDir(curStep).then(function () {
                  return self._ensureGitGraphPromptHook();
                }).then(function () {
                  return self._refreshPrompt();
                }).then(function () {
                  self._hideLoading();
                  self._resumeBackgroundSync();
                  self._refreshGitGraph();
                });
              }).catch(handleRestoreFailure);
            }
          } else {
            if (hashStep >= 0) {
              // Unlock all steps up to the hash target so loadStep doesn't reject
              for (var hi = 0; hi <= hashStep; hi++) self._stepsUnlocked.add(hi);
            }
            return Promise.resolve(self.loadStep(hashStep >= 0 ? hashStep : 0)).then(function () {
              return self._refreshPrompt();
            }).then(function () {
              self._hideLoading();
            });
          }
        } else {
          self._hideLoading();
        }
      })
      .catch(function (err) {
        if (self._destroyed) return;
        var message = restoreErrorMessage
          ? restoreErrorMessage
          : 'Failed to start tutorial: ' + (err && err.message || err);
        if (self._smalltalkAdapter) self._smalltalkAdapter.dispose();
        self._showError(message);
        console.error('TutorialCode error:', err);
        throw err;
      });
  };

  // ---------------------------------------------------------------------------
  // v86 snapshot cache (IndexedDB)
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._snapshotCacheKey = function (kind, step) {
    if (this.config.backend !== 'v86') return null;
    if (typeof indexedDB === 'undefined') return null;
    if (!this._snapshotCacheIdentity) {
      var stepShape = (this.steps || []).map(function (s) {
        return {
          title: s.title || '',
          files: (s.files || []).map(function (f) {
            return [f.path, f.content || '', f.language || '', !!f.persistent].join('\u0001');
          }),
          setup: s.setup_commands || [],
          post: s.post_fileload_setup || [],
          solutionFiles: ((s.solution && s.solution.files) || []).map(function (f) {
            return [f.path, f.content || '', f.language || ''].join('\u0001');
          }),
          solutionCommands: (s.solution && s.solution.commands) || [],
        };
      });
      this._snapshotCacheIdentity = hashString(JSON.stringify({
        version: V86_SNAPSHOT_CACHE_VERSION,
        tutorialId: this.tutorialId,
        memoryMB: this.config.memoryMB,
        snapshotName: this.config.snapshotName,
        vmSnapshotAssetId: this._vmSnapshotAssetId || '',
        setupCommands: this.setupCommands,
        steps: stepShape,
      }));
    }
    return [
      'v86',
      V86_SNAPSHOT_CACHE_VERSION,
      this.tutorialId,
      this.config.memoryMB,
      this.config.snapshotName,
      this._snapshotCacheIdentity,
      kind,
      step == null ? '' : step
    ].join('|');
  };

  TutorialCode.prototype._openSnapshotDB = function () {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (this._snapshotDBPromise) return this._snapshotDBPromise;
    this._snapshotDBPromise = new Promise(function (resolve) {
      var req;
      try {
        req = indexedDB.open('sebook-tutorial-vm-snapshots', 1);
      } catch (e) {
        resolve(null);
        return;
      }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'key' });
        }
      };
      req.onerror = function () { resolve(null); };
      req.onsuccess = function () { resolve(req.result); };
    });
    return this._snapshotDBPromise;
  };

  TutorialCode.prototype._packSnapshotState = function (state) {
    if (!state) return Promise.resolve(null);
    if (typeof CompressionStream === 'undefined') {
      return Promise.resolve({ format: 'raw', data: state.slice ? state.slice(0) : state });
    }
    try {
      var stream = new Blob([state]).stream().pipeThrough(new CompressionStream('gzip'));
      return new Response(stream).arrayBuffer().then(function (buf) {
        return { format: 'gzip', data: buf };
      });
    } catch (e) {
      return Promise.resolve({ format: 'raw', data: state.slice ? state.slice(0) : state });
    }
  };

  TutorialCode.prototype._unpackSnapshotState = function (record) {
    if (!record || !record.data) return Promise.resolve(null);
    if (record.format !== 'gzip') return Promise.resolve(record.data);
    if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
    try {
      var stream = new Blob([record.data]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).arrayBuffer();
    } catch (e) {
      return Promise.resolve(null);
    }
  };

  TutorialCode.prototype._loadCachedSnapshot = function (kind, step) {
    var key = this._snapshotCacheKey(kind, step);
    if (!key) return Promise.resolve(null);
    var self = this;
    return this._openSnapshotDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        var tx;
        try { tx = db.transaction('snapshots', 'readonly'); }
        catch (e) { resolve(null); return; }
        var req = tx.objectStore('snapshots').get(key);
        req.onerror = function () { resolve(null); };
        req.onsuccess = function () {
          var rec = req.result;
          if (!rec || rec.version !== V86_SNAPSHOT_CACHE_VERSION) {
            resolve(null);
            return;
          }
          self._unpackSnapshotState(rec).then(resolve, function () { resolve(null); });
        };
      });
    }).catch(function () { return null; });
  };

  TutorialCode.prototype._storeCachedSnapshot = function (kind, step, state) {
    var key = this._snapshotCacheKey(kind, step);
    if (!key || !state) return Promise.resolve();
    var self = this;
    return this._openSnapshotDB().then(function (db) {
      if (!db) return null;
      return self._packSnapshotState(state).then(function (packed) {
        if (!packed || !packed.data) return null;
        return new Promise(function (resolve) {
          var tx;
          try { tx = db.transaction('snapshots', 'readwrite'); }
          catch (e) { resolve(null); return; }
          tx.objectStore('snapshots').put({
            key: key,
            version: V86_SNAPSHOT_CACHE_VERSION,
            tutorialId: self.tutorialId,
            kind: kind,
            step: step,
            format: packed.format,
            data: packed.data,
            createdAt: Date.now()
          });
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(null); };
          tx.onabort = function () { resolve(null); };
        });
      });
    }).catch(function () { return null; });
  };

  TutorialCode.prototype._isBackgroundSyncPaused = function () {
    return this._backgroundSyncPauseCount > 0;
  };

  TutorialCode.prototype._markGitGraphStateDirty = function () {
    if (!this.gitGraphPath) return;
    this._gitGraphStateDirty = true;
    this._gitGraphRefreshPending = true;
    this._gitGraphRefreshGeneration++;
    this._gitGraphRefreshing = false;
    this._lastGitGraphStateText = null;
    if (this.gitGraphContainerEl) this.gitGraphContainerEl.innerHTML = '';
  };

  TutorialCode.prototype._pauseBackgroundSync = function () {
    this._backgroundSyncPauseCount++;
    this._markGitGraphStateDirty();
    clearTimeout(this._gitGraphAutoRefreshTimer);
    clearTimeout(this._gitGutterPromptTimer);
    if (this._reverseSyncTimer) {
      this._restartFileWatchOnResume = true;
      this._stopFileWatch();
    }
    if (this._guestClockTimer) {
      this._restartGuestClockSyncOnResume = true;
      this._stopGuestClockSync();
    }
  };

  TutorialCode.prototype._resumeBackgroundSync = function () {
    if (this._backgroundSyncPauseCount > 0) this._backgroundSyncPauseCount--;
    if (this._backgroundSyncPauseCount !== 0) return;
    var refreshGraph = this._gitGraphRefreshPending || this._gitGraphStateDirty;
    this._gitGraphRefreshPending = false;
    if (this._restartFileWatchOnResume && this.config.backend === 'v86' && this.booted) {
      this._restartFileWatchOnResume = false;
      this._startFileWatch(2000);
    }
    if (this._restartGuestClockSyncOnResume && this.config.backend === 'v86' && this.booted) {
      this._restartGuestClockSyncOnResume = false;
      this._startGuestClockSync(2000);
    }
    if (refreshGraph && this.gitGraphPath && this.booted) {
      this._refreshGitGraph();
    }
  };

  TutorialCode.prototype.destroy = function () {
    if (this.llmAddon) this.llmAddon.destroy();
    this._umlViewControls.forEach(function (controls) { controls.destroy(); });
    this._umlViewEvents.abort();
    this._lifecycleEvents.abort();
    clearTimeout(this._sourceRevealTimer);
    this._destroyed = true;
    this._cancelPlaywrightRun();
    clearTimeout(this._umlRefreshTimer);
    if (this._umlClient) this._umlClient.dispose();
    if (this._javaSession) this._javaSession.destroy();
    if (this._compilerAdapter) this._compilerAdapter.destroy();
    if (this._tlaController) this._tlaController.destroy();
    if (this._aadlController) this._aadlController.destroy();
    if (this._destroyC4) this._destroyC4();
    if (this.config.backend === 'shell-pipeline') this._stopShellPipeline({ silent: true });
    if (this._compilerRulesEditor) this._compilerRulesEditor.destroy();
    if (this._compilerSourceEditor) this._compilerSourceEditor.destroy();
    if (window.ObjectReferenceLab) window.ObjectReferenceLab.destroyWithin(this.root);
    if (window.DiagramChallenge) window.DiagramChallenge.destroyWithin(this.root);
    if (window.DesignReview) window.DesignReview.destroyWithin(this.root);
    (this._splitterObservers || []).forEach(function (observer) { observer.disconnect(); });
    this._splitterObservers = [];
    if (this._smalltalkInitController) this._smalltalkInitController.abort();
    this._disposeSmalltalkViews();
    if (this._smalltalkLayout) this._smalltalkLayout.dispose();
    if (this._smalltalkRecoveryStatus) this._smalltalkRecoveryStatus.remove();
    if (this._smalltalkProgressStatus) this._smalltalkProgressStatus.remove();
    if (this._smalltalkAdapter) this._smalltalkAdapter.dispose();
    if (this._haskellCycles) this._haskellCycles.dispose();
    if (this._haskellInterpreter) this._haskellInterpreter.dispose();
    if (this._prologInterpreter) this._prologInterpreter.dispose();
    if (this._debuggerCtl && this._debuggerCtl.channel) this._debuggerCtl.channel.dispose();
    this._stopFileWatch();
    this._stopGuestClockSync();
    this._clearTimedPracticeTimer();
    clearTimeout(this._terminalReadinessTimer);
    if (this.emulator) { this.emulator.stop(); this.emulator = null; }
    this._terminateWorker('Tutorial runtime was destroyed');
    this._disposeWebContainerRuntime().catch(function () {});
    if (this._jsFinish) this._jsFinish(false, 'destroyed');
    if (this._jsRunnerWorker) {
      try { this._jsRunnerWorker.terminate(); } catch (e) { /* already terminated */ }
      this._jsRunnerWorker = null;
    }
    if (this.editor) { this.editor.dispose(); this.editor = null; }
    if (this.editor2) { this.editor2.dispose(); this.editor2 = null; }
    for (var n in this.editorModels) {
      if (this.editorModels.hasOwnProperty(n)) this.editorModels[n].model.dispose();
    }
    this.editorModels = {};
    if (this.term) { this.term.dispose(); this.term = null; }
    if (this._reactPreviewMessageHandler) {
      window.removeEventListener('message', this._reactPreviewMessageHandler);
      this._reactPreviewMessageHandler = null;
    }
    this._closeReactAssertionBroker();
    this._cancelReactPreviewWaiters(new Error('React preview was destroyed'));
  };

  // ---------------------------------------------------------------------------
  // UML Color Cookie Helpers
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._loadUMLColorCookie = function () {
    try {
      var match = document.cookie.match(/(?:^|;\s*)uml-accent-color=([^;]+)/);
      return match ? decodeURIComponent(match[1]) : null;
    } catch (e) { return null; }
  };

  TutorialCode.prototype._saveUMLColorCookie = function (color) {
    try {
      var maxAge = 60 * 60 * 24 * 365; // 1 year
      document.cookie = 'uml-accent-color=' + encodeURIComponent(color) +
        '; max-age=' + maxAge + '; path=/; SameSite=Lax';
    } catch (e) { }
  };

  TutorialCode.prototype._clearUMLColorCookie = function () {
    try {
      document.cookie = 'uml-accent-color=; max-age=0; path=/; SameSite=Lax';
    } catch (e) { }
  };

  /**
   * Apply the current custom color (or default) to a diagram container by setting
   * CSS custom properties, then re-render by calling the given render function.
   */
  TutorialCode.prototype._applyUMLColors = function (containerEl) {
    if (!containerEl) return;
    var color = this._umlCustomColor;
    if (color) {
      // Derive lighter shades from the chosen hex color for fill / header
      var r = parseInt(color.slice(1, 3), 16);
      var g = parseInt(color.slice(3, 5), 16);
      var b = parseInt(color.slice(5, 7), 16);
      var headerFill = 'rgba(' + r + ',' + g + ',' + b + ',0.18)';
      var secondaryFill = 'rgba(' + r + ',' + g + ',' + b + ',0.09)';
      var labelBg = 'rgba(255,255,255,0.94)';
      var labelStroke = 'rgba(' + r + ',' + g + ',' + b + ',0.25)';
      containerEl.style.setProperty('--uml-stroke', color);
      containerEl.style.setProperty('--uml-line', color);
      containerEl.style.setProperty('--uml-header-fill', headerFill);
      containerEl.style.setProperty('--uml-secondary-fill', secondaryFill);
      containerEl.style.setProperty('--uml-label-stroke', labelStroke);
      containerEl.style.setProperty('--uml-label-fill', labelBg);
    } else {
      containerEl.style.removeProperty('--uml-stroke');
      containerEl.style.removeProperty('--uml-line');
      containerEl.style.removeProperty('--uml-header-fill');
      containerEl.style.removeProperty('--uml-secondary-fill');
      containerEl.style.removeProperty('--uml-label-stroke');
      containerEl.style.removeProperty('--uml-label-fill');
    }
  };

  /** Sync all color inputs in the UI to the current color value */
  TutorialCode.prototype._syncColorInputs = function () {
    var inputs = this.root ? this.root.querySelectorAll('.tvm-diagram-color-input') : [];
    var val = this._umlCustomColor || '#4060a0';
    for (var i = 0; i < inputs.length; i++) inputs[i].value = val;
    // Also sync any that escaped to body (fullscreen overlay)
    var fsInputs = document.querySelectorAll('.tvm-diagram-fs-color-input');
    for (var j = 0; j < fsInputs.length; j++) fsInputs[j].value = val;
  };

  // ---------------------------------------------------------------------------
  // UI Construction
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._buildUI = function () {
    this.root.classList.add('tvm-root');
    if (this.config.backend === 'smalltalk') this.root.classList.add('smalltalk-tutorial');
    if (this.config.backend === 'haskell') this.root.classList.add('haskell-tutorial');
    if (this.editorSplitSupported && this._splitActive) {
      this.root.classList.add('tvm-split-layout-three-col');
    }

    var outputContainerHtml = '<div class="tvm-output-container" tabindex="0" role="region" aria-label="Program output"><pre class="tvm-output-pre"></pre></div>';
    if (this.config.backend === 'compiler') {
      this.root.classList.add('compiler-tutorial');
      outputContainerHtml = '<div class="tvm-output-container" tabindex="0" role="region" aria-label="Compiler results"><pre class="tvm-output-pre"></pre><div class="compiler-tutorial-results"></div></div>';
    }
    if (this.config.backend === 'tla') {
      this.root.classList.add('tla-tutorial');
      outputContainerHtml = '<div class="tvm-output-container" tabindex="0" role="region" aria-label="Model results"><pre class="tvm-output-pre"></pre><div class="tla-tutorial-results"></div></div>';
    }
    if (this.config.backend === 'c4') this.root.classList.add('c4-tutorial');
    if (this.config.backend === 'aadl') {
      this.root.classList.add('aadl-tutorial');
      outputContainerHtml = '<div class="tvm-output-container" tabindex="0" role="region" aria-label="Architecture results"><pre class="tvm-output-pre"></pre><div class="aadl-workspace"></div></div>';
    }
    // tabindex="0" makes this container focusable so keyboard users can pan
    // and zoom the diagram; without role+aria-label the WCAG 4.1.2 audit
    // flags it as an interactive element missing an accessible name.
    var diagramContentHtml = '<div class="tvm-diagram-content" data-uml-fit="off" tabindex="0" role="region" aria-label="Interactive UML diagram viewer"></div>';
    var terminalHtml;
    if (this.config.useTerminal) {
      // Terminal (xterm-backed: v86 / webcontainer) is intentionally NOT
      // popout-able — a true detach would require routing keystrokes back to
      // main and replicating xterm's escape-sequence handling in the popup.
      // Skipping for now; pop the output PRE for non-xterm backends instead.
      terminalHtml = '<div class="tvm-terminal-panel">' +
        '<div class="tvm-terminal-header"><span>Terminal</span></div>' +
        '<div class="tvm-terminal-container"></div>' +
        '</div>';
    } else if (this._mixedBackendMode) {
      var mixedOutputBody =
        '<div class="tvm-output-header">' +
        '<span>Output</span>' +
        '<div class="tvm-output-actions">' +
        '<span class="tvm-args-label">args:</span>' +
        '<input type="text" class="tvm-args-input" placeholder="Program args..." data-original-title="Command-line arguments" aria-label="Command-line arguments" />' +
        '<select class="tvm-stream-filter" data-original-title="Filter output streams" aria-label="Filter output streams">' +
        '<option value="all">All Output</option>' +
        '<option value="stdout">Stdout Only</option>' +
        '<option value="stderr">Stderr Only</option>' +
        '</select>' +
        '<button class="tvm-run-btn" data-original-title="Run current file (Ctrl+Enter)">&#9654; ' + this._runLabel + '</button>' +
        '<button class="tvm-test-run-btn" data-original-title="Run the test file">&#10003; Test</button>' +
        '<button class="tvm-stop-btn" data-original-title="Stop execution">&#9208; Stop</button>' +
        '<button class="tvm-clear-btn" data-original-title="Clear output">Clear</button>' +
        '<button class="tvm-output-popout-btn" data-original-title="Open output in separate window">⧉<span class="sr-only">Open output in separate window</span></button>' +
        '</div></div>' +
        outputContainerHtml;
      var mixedTerminalHtml = this._mixedNeedsTerminal
        ? '<div class="tvm-terminal-panel tvm-runtime-panel" hidden>' +
          '<div class="tvm-terminal-header"><span>Terminal</span></div>' +
          '<div class="tvm-terminal-container"></div>' +
          '</div>'
        : '';
      terminalHtml = '<div class="tvm-runtime-panels">' +
        '<div class="tvm-output-panel tvm-runtime-panel">' + mixedOutputBody + '</div>' +
        mixedTerminalHtml +
        '<div class="tvm-preview-panel tvm-runtime-panel" hidden>' +
        '<div class="tvm-preview-header">' +
        '<span>Live Preview</span>' +
        '<div class="tvm-preview-actions">' +
        (this._playwrightMode ? '<button class="tvm-preview-test-btn" data-original-title="Run Playwright tests from the test files">✓ Test</button>' : '') +
        '<button class="tvm-refresh-btn" data-original-title="Rebuild preview">\u21bb Refresh</button>' +
        '<button class="tvm-output-popout-btn" data-original-title="Open preview in separate window">\u29c9<span class="sr-only">Open preview in separate window</span></button>' +
        '</div></div>' +
        '<div class="tvm-preview-test-panel"></div>' +
        '<div class="tvm-preview-container">' +
        '<iframe class="tvm-preview-frame" title="Live preview" aria-label="Live preview" data-no-tooltip="true" sandbox="allow-scripts"></iframe>' +
        '</div></div>' +
        '</div>';
    } else if (this.config.usePreview) {
      terminalHtml = '<div class="tvm-preview-panel">' +
        '<div class="tvm-preview-header">' +
        '<span>Live Preview</span>' +
        '<div class="tvm-preview-actions">' +
        (this._playwrightMode ? '<button class="tvm-preview-test-btn" data-original-title="Run Playwright tests from the test files">✓ Test</button>' : '') +
        '<button class="tvm-refresh-btn" data-original-title="Rebuild preview">\u21bb Refresh</button>' +
        '<button class="tvm-output-popout-btn" data-original-title="Open preview in separate window">\u29c9<span class="sr-only">Open preview in separate window</span></button>' +
        '</div></div>' +
        '<div class="tvm-preview-test-panel" style="display:none"></div>' +
        '<div class="tvm-preview-container">' +
        '<iframe class="tvm-preview-frame" title="Live preview" aria-label="Live preview" data-no-tooltip="true" sandbox="allow-scripts"></iframe>' +
        '</div></div>';
    } else if (this._umlPositionRight && this._umlDiagramEnabled && !this._outputPositionBottomLeft) {
      // Right-positioned UML, default Output placement: output + UML share a
      // tabbed bottom panel in the workspace. (When `output_position: bottom-left`
      // is ALSO set, this branch is skipped — the simple Output panel below is
      // built for the left column, and a standalone UML pane is rendered in
      // the workspace bottom-pane block further down.)
      var umlRightToolbar =
        '<div class="tvm-diagram-toolbar">' +
        '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'class' ? ' active' : '') + '" data-type="class" aria-pressed="' + (this._umlActiveType === 'class' ? 'true' : 'false') + '">Class Diagram</button>' +
        '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'sequence' ? ' active' : '') + '" data-type="sequence" aria-pressed="' + (this._umlActiveType === 'sequence' ? 'true' : 'false') + '">Sequence Diagram</button>' +
        '<div class="tvm-diagram-zoom-controls">' +
        '<button class="tvm-diagram-zoom-btn" data-zoom="out" data-original-title="Zoom out" aria-label="Zoom out">\u2212</button>' +
        '<span class="tvm-diagram-zoom-label">100%</span>' +
        '<button class="tvm-diagram-zoom-btn" data-zoom="in" data-original-title="Zoom in" aria-label="Zoom in">+</button>' +
        '<button class="tvm-diagram-zoom-btn" data-zoom="reset" data-original-title="Reset zoom" aria-label="Reset zoom">\u2715</button>' +
        '</div>' +
        '<button class="tvm-diagram-fullscreen-btn" data-original-title="Fullscreen" aria-label="Fullscreen">\u26f6</button>' +
        '<button class="tvm-diagram-popout-btn" data-original-title="Open in separate window" aria-label="Open in separate window">\u29c9</button>' +
        '<button class="tvm-diagram-refresh-btn" data-original-title="Re-analyze code">\u21bb Refresh</button>' +
        '<label class="tvm-diagram-color-btn" data-original-title="Diagram accent color"><span class="sr-only">Diagram accent color</span><input type="color" class="tvm-diagram-color-input" aria-label="Diagram accent color"></label>' +
        '<button class="tvm-diagram-color-reset-btn" data-original-title="Reset to default color" aria-label="Reset to default color">\u21bb</button>' +
        '</div>';

      terminalHtml =
        '<div class="tvm-output-panel tvm-right-tabbed-panel">' +
        '<div class="tvm-right-tab-bar">' +
        '<button class="tvm-right-tab active" data-panel="output"><i class="fa fa-terminal"></i> Output</button>' +
        '<button class="tvm-right-tab" data-panel="uml" style="display:none"><i class="fa fa-diagram-project"></i> UML Diagram</button>' +
        '</div>' +
        '<div class="tvm-output-view">' +
        '<div class="tvm-output-header">' +
        '<div class="tvm-output-actions">' +
        '<span class="tvm-args-label" style="display:none; font-size:11px; color:#888; font-family:\'Fira Code\', \'Cascadia Code\', Menlo, monospace;">args:</span>' +
        '<input type="text" class="tvm-args-input" placeholder="Program args..." style="display:none;" data-original-title="Command-line arguments (sys.argv)" aria-label="Command-line arguments (sys.argv)" />' +
        '<select class="tvm-stream-filter" style="display:none;" data-original-title="Filter output streams" aria-label="Filter output streams">' +
        '<option value="all">All Output</option>' +
        '<option value="stdout">Stdout Only</option>' +
        '<option value="stderr">Stderr Only</option>' +
        '</select>' +
        '<button class="tvm-run-btn" data-original-title="Run current file (Ctrl+Enter)">&#9654; ' + this._runLabel + '</button>' +
        '<button class="tvm-test-run-btn" data-original-title="Run the test file" style="display:none;">&#10003; Test</button>' +
        '<button class="tvm-stop-btn" data-original-title="Stop execution" style="display:none;">&#9208; Stop</button>' +
        '<button class="tvm-clear-btn" data-original-title="Clear output">Clear</button>' +
        '<button class="tvm-output-popout-btn" data-original-title="Open output in separate window">⧉<span class="sr-only">Open output in separate window</span></button>' +
        '</div></div>' +
        outputContainerHtml +
        '</div>' +
        '<div class="tvm-uml-right-view" style="display:none">' +
        umlRightToolbar +
        diagramContentHtml +
        '</div>' +
        '</div>';
    } else {
      // Build the standard Output view body (used both standalone and inside
      // the Output↔Terminal tabbed panel for pyodide+git tutorials).
      var outputBody =
        '<div class="tvm-output-header">' +
        '<span>Output</span>' +
        '<div class="tvm-output-actions">' +
        '<span class="tvm-args-label" style="display:none; font-size:11px; color:#888; font-family:\'Fira Code\', \'Cascadia Code\', Menlo, monospace;">args:</span>' +
        '<input type="text" class="tvm-args-input" placeholder="Program args..." style="display:none;" data-original-title="Command-line arguments (sys.argv)" aria-label="Command-line arguments (sys.argv)" />' +
        '<select class="tvm-stream-filter" style="display:none;" data-original-title="Filter output streams" aria-label="Filter output streams">' +
        '<option value="all">All Output</option>' +
        '<option value="stdout">Stdout Only</option>' +
        '<option value="stderr">Stderr Only</option>' +
        '</select>' +
        '<button class="tvm-run-btn" data-original-title="Run current file (Ctrl+Enter)">&#9654; ' + this._runLabel + '</button>' +
        '<button class="tvm-test-run-btn" data-original-title="Run the test file" style="display:none;">&#10003; Test</button>' +
        '<button class="tvm-stop-btn" data-original-title="Stop execution" style="display:none;">&#9208; Stop</button>' +
        '<button class="tvm-clear-btn" data-original-title="Clear output">Clear</button>' +
        (['compiler', 'tla', 'aadl', 'c4'].includes(this.config.backend) ? '' : '<button class="tvm-output-popout-btn" data-original-title="Open output in separate window">⧉<span class="sr-only">Open output in separate window</span></button>') +
        '</div></div>' +
        outputContainerHtml;

      var hasGitTerminal = this.gitGraphPath && this.config.backend !== 'v86';
      if (hasGitTerminal) {
        // Tabbed: Output + Terminal share this panel area. The Terminal tab
        // is the natural default for pyodide+git tutorials, but we open on
        // Output so the run button is immediately visible until students
        // switch to the git workflow.
        terminalHtml =
          '<div class="tvm-output-panel tvm-out-term-tabbed">' +
          '<div class="tvm-out-term-tab-bar">' +
          '<button class="tvm-out-term-tab active" data-panel="output"><i class="fa fa-terminal"></i> Output</button>' +
          '<button class="tvm-out-term-tab" data-panel="terminal"><i class="fa fa-code-branch"></i> Terminal</button>' +
          '</div>' +
          '<div class="tvm-output-view">' + outputBody + '</div>' +
          '<div class="tvm-terminal-view" style="display:none">' +
          '<div class="tvm-git-terminal-container"></div>' +
          '</div>' +
          '</div>';
      } else if (this.runEnabled) {
        terminalHtml = '<div class="tvm-output-panel">' + outputBody + '</div>';
      } else {
        // Editor-only workspace: _initSplitters hides the unused vsplitter.
        terminalHtml = '';
      }
    }

    var useLeftUml = this._umlDiagramEnabled && !this._umlPositionRight && !this._umlPositionBelow && !this._umlPositionBottomLeft;
    var useBelowUml = this._umlDiagramEnabled && this._umlPositionBelow;
    var useBottomLeftUml = this._umlDiagramEnabled && this._umlPositionBottomLeft;
    // Independent: when set, the Output panel is rendered in the left column
    // (below instructions) instead of below the editors in the workspace.
    // Combined with `uml_position: 'right'`, you get the recommended layout:
    // editors top-right, UML bottom-right (no tabs), Output bottom-left.
    var useBottomLeftOutput = this._outputPositionBottomLeft;
    this.root.innerHTML =
      '<div class="tvm-loading" role="status" aria-live="polite" aria-atomic="true">' +
      '<div class="tvm-loading-spinner"></div>' +
      '<div class="tvm-loading-text">Loading\u2026</div>' +
      '</div>' +
      '<div class="tvm-container" style="visibility:hidden">' +
      '<div class="tvm-instructions-panel' + (this._instructionsWidth ? ' tvm-instructions-panel--' + this._instructionsWidth : '') + '">' +
      (useLeftUml
        ? '<div class="tvm-left-tab-bar">' +
          '<button class="tvm-left-tab active" data-panel="steps"><i class="fa fa-book-open"></i> Steps</button>' +
          '<button class="tvm-left-tab" data-panel="uml"><i class="fa fa-diagram-project"></i> UML Diagram</button>' +
          '</div>'
        : '') +
      '<div class="tvm-steps-view">' +
      '<div class="tvm-step-nav-bar">' +
      '<div class="tvm-step-nav"></div>' +
      '<p class="tvm-step-nav-current"></p>' +
      '<div class="tvm-step-timer" role="timer" aria-label="Step timer" hidden></div>' +
      '<div class="tvm-step-timer-controls" hidden>' +
      '<button class="tvm-step-timer-control-btn tvm-step-timer-extend-btn" type="button" data-original-title="Add 5 minutes to this timed step">+5 min</button>' +
      '</div>' +
      '<button class="tvm-instructions-popout-btn" data-original-title="Open instructions in separate window">⧉<span class="sr-only">Open instructions in separate window</span></button>' +
      '</div>' +
      '<div class="tvm-step-content-wrap scrollable-region-focus-target" tabindex="0"><div class="tvm-step-content"></div></div>' +
      (useBelowUml
        ? '<div class="tvm-uml-below-view">' +
          '<div class="tvm-diagram-toolbar">' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'class' ? ' active' : '') + '" data-type="class" aria-pressed="' + (this._umlActiveType === 'class' ? 'true' : 'false') + '">Class Diagram</button>' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'sequence' ? ' active' : '') + '" data-type="sequence" aria-pressed="' + (this._umlActiveType === 'sequence' ? 'true' : 'false') + '">Sequence Diagram</button>' +
          '<div class="tvm-diagram-zoom-controls">' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="out" data-original-title="Zoom out" aria-label="Zoom out">\u2212</button>' +
          '<span class="tvm-diagram-zoom-label">100%</span>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="in" data-original-title="Zoom in" aria-label="Zoom in">+</button>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="reset" data-original-title="Reset zoom" aria-label="Reset zoom">\u2715</button>' +
          '</div>' +
          '<button class="tvm-diagram-fullscreen-btn" data-original-title="Fullscreen" aria-label="Fullscreen">\u26f6</button>' +
          '<button class="tvm-diagram-popout-btn" data-original-title="Open in separate window" aria-label="Open in separate window">\u29c9</button>' +
          '<button class="tvm-diagram-refresh-btn" data-original-title="Re-analyze code">\u21bb Refresh</button>' +
          '<label class="tvm-diagram-color-btn" data-original-title="Diagram accent color"><span class="sr-only">Diagram accent color</span><input type="color" class="tvm-diagram-color-input" aria-label="Diagram accent color"></label>' +
        '<button class="tvm-diagram-color-reset-btn" data-original-title="Reset to default color" aria-label="Reset to default color">\u21bb</button>' +
          '</div>' +
          diagramContentHtml +
          '</div>'
        : '') +
      '<div class="tvm-http-splitter" style="display:none"></div>' +
      '<div class="tvm-http-sidebar-view" style="display:none">' +
      '<div class="tvm-http-toolbar">' +
      '<select class="tvm-http-method-select" aria-label="HTTP request method"><option>GET</option><option>POST</option><option>PUT</option><option>DELETE</option></select>' +
      '<input type="text" class="tvm-http-url-input" placeholder="The path or URL to request" value="/" aria-label="Request URL">' +
      '<button class="tvm-http-send-btn"><i class="fa fa-paper-plane"></i> Send</button>' +
      '</div>' +
      '<div class="tvm-http-content">' +
      '<div class="tvm-http-section-header">Request Body</div>' +
      '<div class="tvm-http-body-editor"></div>' +
      '<div class="tvm-http-response-area">' +
      '<div class="tvm-http-section-header"><span>Response</span><div class="tvm-http-response-meta"></div></div>' +
      '<pre class="tvm-http-response-body"></pre>' +
      '<div class="tvm-http-empty-state"><i class="fa fa-bolt"></i><span>Send a request to see the response</span></div>' +
      '</div>' +
      '</div></div>' +
      '<div class="tvm-quiz-panel" style="display:none"></div>' +
      '<div class="tvm-step-controls-bar"><div class="tvm-step-controls"></div></div>' +
      '</div>' +
      (useLeftUml
        ? '<div class="tvm-uml-left-view" style="display:none">' +
          '<div class="tvm-diagram-toolbar">' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'class' ? ' active' : '') + '" data-type="class" aria-pressed="' + (this._umlActiveType === 'class' ? 'true' : 'false') + '">Class Diagram</button>' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'sequence' ? ' active' : '') + '" data-type="sequence" aria-pressed="' + (this._umlActiveType === 'sequence' ? 'true' : 'false') + '">Sequence Diagram</button>' +
          '<div class="tvm-diagram-zoom-controls">' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="out" data-original-title="Zoom out" aria-label="Zoom out">\u2212</button>' +
          '<span class="tvm-diagram-zoom-label">100%</span>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="in" data-original-title="Zoom in" aria-label="Zoom in">+</button>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="reset" data-original-title="Reset zoom" aria-label="Reset zoom">\u2715</button>' +
          '</div>' +
          '<button class="tvm-diagram-fullscreen-btn" data-original-title="Fullscreen" aria-label="Fullscreen">\u26f6</button>' +
          '<button class="tvm-diagram-popout-btn" data-original-title="Open in separate window" aria-label="Open in separate window">\u29c9</button>' +
          '<button class="tvm-diagram-refresh-btn" data-original-title="Re-analyze code">\u21bb Refresh</button>' +
          '<label class="tvm-diagram-color-btn" data-original-title="Diagram accent color"><span class="sr-only">Diagram accent color</span><input type="color" class="tvm-diagram-color-input" aria-label="Diagram accent color"></label>' +
        '<button class="tvm-diagram-color-reset-btn" data-original-title="Reset to default color" aria-label="Reset to default color">\u21bb</button>' +
          '</div>' +
          diagramContentHtml +
          '</div>'
        : '') +
      (useBottomLeftUml
        ? '<div class="tvm-uml-bottom-left-splitter" data-original-title="Drag to resize"></div>' +
          '<div class="tvm-uml-bottom-left-view">' +
          '<div class="tvm-diagram-toolbar">' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'class' ? ' active' : '') + '" data-type="class" aria-pressed="' + (this._umlActiveType === 'class' ? 'true' : 'false') + '">Class Diagram</button>' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'sequence' ? ' active' : '') + '" data-type="sequence" aria-pressed="' + (this._umlActiveType === 'sequence' ? 'true' : 'false') + '">Sequence Diagram</button>' +
          '<div class="tvm-diagram-zoom-controls">' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="out" data-original-title="Zoom out" aria-label="Zoom out">\u2212</button>' +
          '<span class="tvm-diagram-zoom-label">100%</span>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="in" data-original-title="Zoom in" aria-label="Zoom in">+</button>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="reset" data-original-title="Reset zoom" aria-label="Reset zoom">\u2715</button>' +
          '</div>' +
          '<button class="tvm-diagram-fullscreen-btn" data-original-title="Fullscreen" aria-label="Fullscreen">\u26f6</button>' +
          '<button class="tvm-diagram-popout-btn" data-original-title="Open in separate window" aria-label="Open in separate window">\u29c9</button>' +
          '<button class="tvm-diagram-refresh-btn" data-original-title="Re-analyze code">\u21bb Refresh</button>' +
          '<label class="tvm-diagram-color-btn" data-original-title="Diagram accent color"><span class="sr-only">Diagram accent color</span><input type="color" class="tvm-diagram-color-input" aria-label="Diagram accent color"></label>' +
          '<button class="tvm-diagram-color-reset-btn" data-original-title="Reset to default color" aria-label="Reset to default color">\u21bb</button>' +
          '</div>' +
          diagramContentHtml +
          '</div>'
        : '') +
      // Independent option: when output_position: bottom-left is set, the Output
      // panel is hoisted into the left column (below instructions). It uses the
      // SAME splitter class as the bottom-left UML mode (`.tvm-uml-bottom-left-splitter`)
      // and inserts the Output panel directly — all existing CSS rules and the
      // splitter-resize wiring just work.
      (useBottomLeftOutput
        ? '<div class="tvm-uml-bottom-left-splitter" data-original-title="Drag to resize"></div>' +
          terminalHtml
        : '') +
      '</div>' +
      '<div class="tvm-hsplitter" data-original-title="Drag to resize"></div>' +
      '<div class="tvm-workspace' + (this._umlPositionRight ? ' tvm-uml-right' : '') + '">' +
      this._viewToggleHtml() +
      '<div class="tvm-editor-panel' +
        (this.editorSplitSupported ? ' tvm-editor-split-supported' : '') +
        (this.editorSplitSupported && this._splitActive ? ' tvm-editor-split-active' : '') + '">' +
      (this.config.backend === 'compiler'
        ? '<section class="compiler-tutorial-source compiler-lab" aria-label="Source and parsing controls"><label>Source program<textarea rows="2" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea></label><div class="compiler-tutorial-actions"></div></section>'
        : '') +
      '<div class="tvm-editor-body">' +
      this._fileSidebarHtml() +
      '<div class="tvm-editor-pane tvm-editor-pane-left">' +
      (this.editorSplitSupported
        ? '<div class="tvm-editor-pane-tab-row">' +
          '<div class="tvm-editor-pane-label" data-pane="left">' +
            '<span class="tvm-editor-pane-label-text">Code</span>' +
            '<button class="tvm-editor-pane-popout-btn" data-pane="left" data-original-title="Open this pane in separate window">⧉<span class="sr-only">Open code pane in separate window</span></button>' +
          '</div>' +
          '<div class="tvm-editor-tabs" role="group" aria-label="Code file tabs"></div>' +
          '</div>'
        : '<div class="tvm-editor-tabs" role="group" aria-label="File tabs"></div>') +
      (this.config.backend === 'haskell'
        ? '<div class="sr-only" data-haskell-cycle-announcement role="status" aria-live="polite"></div>' +
          '<section class="haskell-cycle-diagnostics" data-haskell-diagnostics hidden tabindex="0" aria-label="Haskell cycle diagnostics"><p></p><ul></ul></section>'
        : '') +
      '<div class="tvm-editor-container"></div>' +
      (this.config.backend === 'compiler' ? '<div class="compiler-tutorial-rules compiler-lab" hidden></div>' : '') +
      '</div>' +
      (this.editorSplitSupported
        ? '<div class="tvm-editor-pane-divider" data-original-title="Drag to resize"></div>' +
          '<div class="tvm-editor-pane tvm-editor-pane-right">' +
          '<div class="tvm-editor-pane-tab-row">' +
          '<div class="tvm-editor-pane-label" data-pane="right">' +
            '<span class="tvm-editor-pane-label-text">Tests</span>' +
            '<button class="tvm-editor-pane-popout-btn" data-pane="right" data-original-title="Open this pane in separate window">⧉<span class="sr-only">Open tests pane in separate window</span></button>' +
          '</div>' +
          '<div class="tvm-editor-tabs tvm-editor-tabs-right" role="group" aria-label="Test file tabs"></div>' +
          '</div>' +
          '<div class="tvm-editor-container tvm-editor-container-right"></div>' +
          '</div>'
        : '') +
      '</div>' +
      (this.editorSplitSupported
        ? '<div class="tvm-editor-mode-toggle" role="group" aria-label="Editor layout">' +
          '<button class="tvm-editor-mode-btn' + (!this._splitActive ? ' active' : '') +
            '" data-mode="tabs" aria-pressed="' + (!this._splitActive ? 'true' : 'false') + '" data-original-title="Tab view — single editor, tabs for every file">' +
            '<i class="fa fa-window-maximize"></i> Tabs</button>' +
          '<button class="tvm-editor-mode-btn' + (this._splitActive ? ' active' : '') +
            '" data-mode="split" aria-pressed="' + (this._splitActive ? 'true' : 'false') + '" data-original-title="Split view — code on the left, tests on the right">' +
            '<i class="fa fa-columns"></i> Split</button>' +
          '</div>'
        : '') +
      '</div>' +
      '<div class="tvm-diagram-fullscreen-overlay" style="display:none">' +
      '<div class="tvm-diagram-fs-toolbar">' +
      '<button class="tvm-diagram-fs-type-btn' + (this._umlActiveType === 'class' ? ' active' : '') + '" data-type="class" aria-pressed="' + (this._umlActiveType === 'class' ? 'true' : 'false') + '">Class Diagram</button>' +
      '<button class="tvm-diagram-fs-type-btn' + (this._umlActiveType === 'sequence' ? ' active' : '') + '" data-type="sequence" aria-pressed="' + (this._umlActiveType === 'sequence' ? 'true' : 'false') + '">Sequence Diagram</button>' +
      '<div class="tvm-diagram-zoom-controls">' +
      '<button class="tvm-diagram-fs-zoom-btn" data-zoom="out" data-original-title="Zoom out" aria-label="Zoom out">\u2212</button>' +
      '<span class="tvm-diagram-fs-zoom-label">100%</span>' +
      '<button class="tvm-diagram-fs-zoom-btn" data-zoom="in" data-original-title="Zoom in" aria-label="Zoom in">+</button>' +
      '<button class="tvm-diagram-fs-zoom-btn" data-zoom="reset" data-original-title="Reset zoom" aria-label="Reset zoom">\u2715</button>' +
      '</div>' +
      '<button class="tvm-diagram-fs-close" data-original-title="Exit fullscreen">\u2715 Close</button>' +
      '<label class="tvm-diagram-color-btn" data-original-title="Diagram accent color"><span class="sr-only">Diagram accent color</span><input type="color" class="tvm-diagram-color-input tvm-diagram-fs-color-input" aria-label="Diagram accent color"></label>' +
      '<button class="tvm-diagram-color-reset-btn" data-original-title="Reset to default color" aria-label="Reset to default color">\u21bb</button>' +
      '</div>' +
      '<div class="tvm-diagram-fs-content" data-uml-fit="off"></div>' +
      '</div>' +
      (this.gitGraphPath
        ? '<div class="tvm-git-graph-panel" style="display:none">' +
          '<div class="tvm-git-graph-header">' +
          '<span>Git Graph</span>' +
          '<div class="tvm-git-graph-header-actions">' +
          '<button class="tvm-git-graph-refresh" data-original-title="Refresh graph">&#x21bb; Refresh</button>' +
          '<button class="tvm-git-graph-popout-btn" data-original-title="Pop out git graph to a new window">&#x29c9;</button>' +
          '</div>' +
          '</div>' +
          '<div class="tvm-git-graph-container"></div>' +
          // For non-v86 backends the embedded git terminal lives in the
          // shared Output↔Terminal tabbed panel below the editor (same
          // place as Output) — see the `hasGitTerminal` branch above.
          '</div>'
        : '') +
      (this.makeDagPath
        ? '<div class="tvm-make-dag-panel" style="display:none">' +
          '<div class="tvm-make-dag-header">' +
          '<span>Make DAG <small>(what <code>make -n</code> would walk)</small></span>' +
          '<div class="tvm-make-dag-header-actions">' +
          '<button class="tvm-make-dag-refresh" data-original-title="Refresh dependency graph">&#x21bb; Refresh</button>' +
          '</div>' +
          '</div>' +
          '<div class="tvm-make-dag-container" aria-live="polite"></div>' +
          '</div>'
        : '') +
      '<div class="tvm-vsplitter" data-original-title="Drag to resize"></div>' +
      // Workspace bottom-pane:
      //   - If Output was hoisted to bottom-left AND uml_position is 'right',
      //     render the SAME UML pane that the bottom-left mode uses (same
      //     class `.tvm-uml-bottom-left-view`, same HTML, same wiring). Only
      //     the parent container differs — that's the entire point of using
      //     the same class: every CSS rule, every JS handler (popout,
      //     fullscreen, zoom, splitter resolution) works automatically.
      //   - If Output was hoisted to bottom-left WITHOUT a right-mode UML,
      //     leave the workspace editor-only.
      //   - Otherwise render the regular Output panel (which may itself be
      //     a right-tabbed panel containing UML, see the `_umlPositionRight`
      //     branch above).
      ((useBottomLeftOutput && this._umlPositionRight && this._umlDiagramEnabled)
        ? '<div class="tvm-uml-bottom-left-view">' +
          '<div class="tvm-diagram-toolbar">' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'class' ? ' active' : '') + '" data-type="class" aria-pressed="' + (this._umlActiveType === 'class' ? 'true' : 'false') + '">Class Diagram</button>' +
          '<button class="tvm-diagram-type-btn' + (this._umlActiveType === 'sequence' ? ' active' : '') + '" data-type="sequence" aria-pressed="' + (this._umlActiveType === 'sequence' ? 'true' : 'false') + '">Sequence Diagram</button>' +
          '<div class="tvm-diagram-zoom-controls">' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="out" data-original-title="Zoom out" aria-label="Zoom out">−</button>' +
          '<span class="tvm-diagram-zoom-label">100%</span>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="in" data-original-title="Zoom in" aria-label="Zoom in">+</button>' +
          '<button class="tvm-diagram-zoom-btn" data-zoom="reset" data-original-title="Reset zoom" aria-label="Reset zoom">✕</button>' +
          '</div>' +
          '<button class="tvm-diagram-fullscreen-btn" data-original-title="Fullscreen" aria-label="Fullscreen">⛶</button>' +
          '<button class="tvm-diagram-popout-btn" data-original-title="Open in separate window" aria-label="Open in separate window">⧉</button>' +
          '<button class="tvm-diagram-refresh-btn" data-original-title="Re-analyze code">↻ Refresh</button>' +
          '<label class="tvm-diagram-color-btn" data-original-title="Diagram accent color"><span class="sr-only">Diagram accent color</span><input type="color" class="tvm-diagram-color-input" aria-label="Diagram accent color"></label>' +
          '<button class="tvm-diagram-color-reset-btn" data-original-title="Reset to default color" aria-label="Reset to default color">↻</button>' +
          '</div>' +
          diagramContentHtml +
          '</div>'
        : useBottomLeftOutput
        ? ''
        : terminalHtml) +
      '</div>' +
      '</div>';

    this.loadingEl = this.root.querySelector('.tvm-loading');
    this.containerEl = this.root.querySelector('.tvm-container');
    this.stepNavEl = this.root.querySelector('.tvm-step-nav');
    this.stepNavCurrentEl = this.root.querySelector('.tvm-step-nav-current');
    this.stepTimerEl = this.root.querySelector('.tvm-step-timer');
    this.stepTimerControlsEl = this.root.querySelector('.tvm-step-timer-controls');
    this.stepTimerExtendBtn = this.root.querySelector('.tvm-step-timer-extend-btn');
    this.stepContentEl = this.root.querySelector('.tvm-step-content');
    this.stepContentWrapEl = this.root.querySelector('.tvm-step-content-wrap');
    this.quizPanelEl = this.root.querySelector('.tvm-quiz-panel');
    this.stepControlsEl = this.root.querySelector('.tvm-step-controls');
    this.editorTabsEl = this.root.querySelector('.tvm-editor-tabs');
    this.editorContainerEl = this.root.querySelector('.tvm-editor-container');
    this.editorPanelEl = this.root.querySelector('.tvm-editor-panel');
    this.editorTabsElRight = this.root.querySelector('.tvm-editor-tabs-right');
    this.editorContainerElRight = this.root.querySelector('.tvm-editor-container-right');
    this.gitGraphPanelEl = this.root.querySelector('.tvm-git-graph-panel');
    this.gitGraphContainerEl = this.root.querySelector('.tvm-git-graph-container');
    this.makeDagPanelEl = this.root.querySelector('.tvm-make-dag-panel');
    this.makeDagContainerEl = this.root.querySelector('.tvm-make-dag-container');
    this._umlContainer = this._umlPositionRight
      // Right mode normally uses .tvm-uml-right-view (inside the right-tabbed
      // panel). When `output_position: bottom-left` is also set, the right
      // tabbed panel is suppressed and a standalone UML pane is rendered in
      // the workspace using the SAME class (`.tvm-uml-bottom-left-view`) that
      // bottom-left mode uses — same HTML, same wiring, same CSS, only the
      // parent container differs.
      ? (this.root.querySelector('.tvm-uml-right-view') ||
         this.root.querySelector('.tvm-uml-bottom-left-view'))
      : this._umlPositionBelow
        ? this.root.querySelector('.tvm-uml-below-view')
        : this._umlPositionBottomLeft
          ? this.root.querySelector('.tvm-uml-bottom-left-view')
          : this.root.querySelector('.tvm-uml-left-view');
    this._umlContentEl = this.root.querySelector('.tvm-diagram-content');
    this._umlFullscreenEl = this.root.querySelector('.tvm-diagram-fullscreen-overlay');
    this._umlFsContentEl = this.root.querySelector('.tvm-diagram-fs-content');
    this._mountUMLViewControls();
    this._mountFileNavigator();
    this._stepsViewEl = this.root.querySelector('.tvm-steps-view');
    this._leftTabBarEl = this.root.querySelector('.tvm-left-tab-bar');
    this._rightTabBarEl = this.root.querySelector('.tvm-right-tab-bar');
    this._httpViewEl = this.root.querySelector('.tvm-http-sidebar-view');
    this._outputViewEl = this.root.querySelector('.tvm-output-view');
    var self = this;

    if (this.stepTimerExtendBtn) {
      this.stepTimerExtendBtn.addEventListener('click', function () {
        self._extendTimedPracticeStep(self.currentStep, 5);
      });
    }

    // Lecture mode: hide the step numbers (the nav bar keeps only "Hide
    // instructions", css/tutorial.css) and the step controls bar entirely
    if (this.lectureMode) {
      var stepNavBar = this.root.querySelector('.tvm-step-nav-bar');
      if (stepNavBar) stepNavBar.classList.add('tvm-step-nav-bar--lecture');
      var stepControlsBar = this.root.querySelector('.tvm-step-controls-bar');
      if (stepControlsBar) stepControlsBar.style.display = 'none';
    }

    // HTTP Client initialization
    if (this._httpViewEl) {
      this._httpMethodEl = this._httpViewEl.querySelector('.tvm-http-method-select');
      this._httpUrlEl = this._httpViewEl.querySelector('.tvm-http-url-input');
      this._httpSendBtn = this._httpViewEl.querySelector('.tvm-http-send-btn');
      this._httpBodyContainerEl = this._httpViewEl.querySelector('.tvm-http-body-editor');
      this._httpBodyHeaderEl = this._httpViewEl.querySelector('.tvm-http-content > .tvm-http-section-header');
      this._httpResponseMetaEl = this._httpViewEl.querySelector('.tvm-http-response-meta');
      this._httpResponseBodyEl = this._httpViewEl.querySelector('.tvm-http-response-body');
      this._httpEmptyEl = this._httpViewEl.querySelector('.tvm-http-empty-state');

      this._httpSendBtn.addEventListener('click', function () { self._sendHttpRequest(); });

      this._httpSplitterEl = this._stepsViewEl.querySelector('.tvm-http-splitter');
      // HTTP splitter is horizontal (splits top/bottom)
      this._makeDraggable(this._httpSplitterEl, 'horizontal', this.stepContentWrapEl, this._httpViewEl);

      // Tab bar events
      if (this._rightTabBarEl) {
        var rtabs = this._rightTabBarEl.querySelectorAll('.tvm-right-tab');
        for (var ri = 0; ri < rtabs.length; ri++) {
          (function (btn) {
            btn.addEventListener('click', function () {
              var panel = btn.getAttribute('data-panel');
              self._showRightPanel(panel);
            });
          })(rtabs[ri]);
        }
      }
    }

    var self = this;

    // UML diagram toolbar events
    if (this._umlContainer) {
      var typeBtns = this._umlContainer.querySelectorAll('.tvm-diagram-type-btn');
      for (var ti = 0; ti < typeBtns.length; ti++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            self._umlActiveType = btn.getAttribute('data-type');
            for (var j = 0; j < typeBtns.length; j++) {
              typeBtns[j].classList.toggle('active', typeBtns[j] === btn);
              typeBtns[j].setAttribute('aria-pressed', typeBtns[j] === btn ? 'true' : 'false');
            }
            self._renderCurrentUMLDiagram();
          });
        })(typeBtns[ti]);
      }
      var refreshBtn = this._umlContainer.querySelector('.tvm-diagram-refresh-btn');
      if (refreshBtn) refreshBtn.addEventListener('click', function () { self._refreshUMLDiagram(); });

      // Inline zoom controls
      var zoomLabel = this._umlContainer.querySelector('.tvm-diagram-zoom-label');
      var zoomBtns = this._umlContainer.querySelectorAll('.tvm-diagram-zoom-btn');
      for (var zi = 0; zi < zoomBtns.length; zi++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var dir = btn.getAttribute('data-zoom');
            if (dir === 'in') self._umlZoom = Math.min(4, parseFloat((self._umlZoom + 0.1).toFixed(2)));
            else if (dir === 'out') self._umlZoom = Math.max(0.1, parseFloat((self._umlZoom - 0.1).toFixed(2)));
            else self._umlZoom = 1;
            self._applyUMLZoom(self._umlContentEl, self._umlZoom, zoomLabel);
          });
        })(zoomBtns[zi]);
      }
      // Mouse-wheel zoom on the inline diagram area
      if (this._umlContentEl) {
        this._umlContentEl.addEventListener('wheel', function (e) {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          self._umlZoom = e.deltaY < 0
            ? Math.min(4, parseFloat((self._umlZoom + 0.05).toFixed(2)))
            : Math.max(0.1, parseFloat((self._umlZoom - 0.05).toFixed(2)));
          self._applyUMLZoom(self._umlContentEl, self._umlZoom, zoomLabel);
        }, { passive: false });
        self._installUMLPan(this._umlContentEl);
      }

      // Fullscreen button
      var fsBtn = this._umlContainer.querySelector('.tvm-diagram-fullscreen-btn');
      if (fsBtn) {
        fsBtn.addEventListener('click', function () { self._openUMLFullscreen(); });
      }

      // Popout button
      var popoutBtn = this._umlContainer.querySelector('.tvm-diagram-popout-btn');
      if (popoutBtn) {
        popoutBtn.addEventListener('click', function () { self._openUMLPopout(); });
      }
    }

    // Fullscreen overlay controls
    if (this._umlFullscreenEl) {
      var fsTypeBtns = this._umlFullscreenEl.querySelectorAll('.tvm-diagram-fs-type-btn');
      for (var fti = 0; fti < fsTypeBtns.length; fti++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            self._umlActiveType = btn.getAttribute('data-type');
            for (var j = 0; j < fsTypeBtns.length; j++) {
              fsTypeBtns[j].classList.toggle('active', fsTypeBtns[j] === btn);
              fsTypeBtns[j].setAttribute('aria-pressed', fsTypeBtns[j] === btn ? 'true' : 'false');
            }
            // Sync inline type buttons too
            var inlineBtns = self._umlContainer ? self._umlContainer.querySelectorAll('.tvm-diagram-type-btn') : [];
            for (var k = 0; k < inlineBtns.length; k++) {
              inlineBtns[k].classList.toggle('active', inlineBtns[k].getAttribute('data-type') === self._umlActiveType);
              inlineBtns[k].setAttribute('aria-pressed', inlineBtns[k].getAttribute('data-type') === self._umlActiveType ? 'true' : 'false');
            }
            // Re-render in fullscreen view
            self._renderUMLInFullscreen();
          });
        })(fsTypeBtns[fti]);
      }

      var fzLabel = this._umlFullscreenEl.querySelector('.tvm-diagram-fs-zoom-label');
      var fzBtns = this._umlFullscreenEl.querySelectorAll('.tvm-diagram-fs-zoom-btn');
      for (var fzi = 0; fzi < fzBtns.length; fzi++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var dir = btn.getAttribute('data-zoom');
            if (dir === 'in') self._umlFsZoom = Math.min(4, parseFloat((self._umlFsZoom + 0.1).toFixed(2)));
            else if (dir === 'out') self._umlFsZoom = Math.max(0.1, parseFloat((self._umlFsZoom - 0.1).toFixed(2)));
            else self._umlFsZoom = 1;
            self._applyUMLZoom(self._umlFsContentEl, self._umlFsZoom, fzLabel);
          });
        })(fzBtns[fzi]);
      }
      if (this._umlFsContentEl) {
        this._umlFsContentEl.addEventListener('wheel', function (e) {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          self._umlFsZoom = e.deltaY < 0
            ? Math.min(4, parseFloat((self._umlFsZoom + 0.05).toFixed(2)))
            : Math.max(0.1, parseFloat((self._umlFsZoom - 0.05).toFixed(2)));
          self._applyUMLZoom(self._umlFsContentEl, self._umlFsZoom, fzLabel);
        }, { passive: false });
        self._installUMLPan(this._umlFsContentEl);
      }

      var fsClose = this._umlFullscreenEl.querySelector('.tvm-diagram-fs-close');
      if (fsClose) fsClose.addEventListener('click', function () { self._closeUMLFullscreen(); });

      this._umlFullscreenEl.setAttribute('role', 'dialog');
      this._umlFullscreenEl.setAttribute('aria-modal', 'true');
      this._umlFullscreenEl.setAttribute('aria-label', 'Fullscreen UML diagram');
      // Keep keyboard navigation inside the open diagram; Escape restores focus.
      document.addEventListener('keydown', function (e) {
        if (e.target.closest('dialog[open]')) return;
        var dialog = self._umlFullscreenEl;
        if (!dialog || dialog.style.display === 'none') return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          self._closeUMLFullscreen();
        } else if (e.key === 'Tab') {
          var controls = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]'))
            .filter(function (element) { return element.getClientRects().length; });
          var first = controls[0], last = controls[controls.length - 1];
          var outside = !dialog.contains(document.activeElement);
          if (outside || e.shiftKey && document.activeElement === first || !e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
          }
        }
      }, { capture: true, signal: this._umlViewEvents.signal });
    }

    // Wire all color pickers (inline + fullscreen share a single handler via event delegation)
    if (this._umlDiagramEnabled) {
      var self2 = self;
      function onColorChange(e) {
        if (!e.target || e.target.className.indexOf('tvm-diagram-color-input') === -1) return;
        self2._umlCustomColor = e.target.value;
        self2._saveUMLColorCookie(e.target.value);
        self2._syncColorInputs();
        self2._renderCurrentUMLDiagram();
        if (self2._umlFullscreenEl && self2._umlFullscreenEl.style.display !== 'none') {
          self2._renderUMLInFullscreen();
        }
      }
      function onColorReset(e) {
        var target = e.target && e.target.closest && e.target.closest('.tvm-diagram-color-reset-btn');
        if (!target) return;
        self2._umlCustomColor = null;
        self2._clearUMLColorCookie();
        self2._syncColorInputs();
        self2._renderCurrentUMLDiagram();
        if (self2._umlFullscreenEl && self2._umlFullscreenEl.style.display !== 'none') {
          self2._renderUMLInFullscreen();
        }
      }
      if (this.root) {
        this.root.addEventListener('change', onColorChange);
        this.root.addEventListener('click', onColorReset);
      }
      // Also catch events from the fs overlay once it's moved to body
      document.addEventListener('change', function (e) {
        if (!e.target || e.target.className.indexOf('tvm-diagram-color-input') === -1) return;
        if (self2.root && self2.root.contains(e.target)) return;
        self2._umlCustomColor = e.target.value;
        self2._saveUMLColorCookie(e.target.value);
        self2._syncColorInputs();
        self2._renderCurrentUMLDiagram();
        self2._renderUMLInFullscreen();
      });
      document.addEventListener('click', function (e) {
        var target = e.target && e.target.closest && e.target.closest('.tvm-diagram-color-reset-btn');
        if (!target) return;
        if (self2.root && self2.root.contains(target)) return;
        self2._umlCustomColor = null;
        self2._clearUMLColorCookie();
        self2._syncColorInputs();
        self2._renderCurrentUMLDiagram();
        self2._renderUMLInFullscreen();
      });
      // Set initial value from cookie
      this._syncColorInputs();
    }

    // Left-panel tab switcher (Steps ↔ UML Diagram)
    if (this._leftTabBarEl) {
      var leftTabs = this._leftTabBarEl.querySelectorAll('.tvm-left-tab');
      for (var lti = 0; lti < leftTabs.length; lti++) {
        (function (tab) {
          tab.addEventListener('click', function () {
            var panel = tab.getAttribute('data-panel');
            for (var j = 0; j < leftTabs.length; j++) {
              leftTabs[j].classList.toggle('active', leftTabs[j] === tab);
            }
            if (panel === 'uml') {
              self._umlViewActive = true;
              if (self._stepsViewEl) self._stepsViewEl.style.display = 'none';
              if (self._umlContainer) self._umlContainer.style.display = 'flex';
              self._refreshUMLDiagram();
            } else {
              self._umlViewActive = false;
              if (self._umlContainer) self._umlContainer.style.display = 'none';
              if (self._stepsViewEl) self._stepsViewEl.style.display = 'flex';
            }
          });
        })(leftTabs[lti]);
      }
    }

    // Right-panel tab switcher (Output ↔ UML Diagram) — used when uml_position: right
    var rightTabBarEl = this.root.querySelector('.tvm-right-tab-bar');
    if (rightTabBarEl) {
      var rightTabs = rightTabBarEl.querySelectorAll('.tvm-right-tab');
      for (var rti = 0; rti < rightTabs.length; rti++) {
        (function (tab) {
          tab.addEventListener('click', function () {
            var panel = tab.getAttribute('data-panel');
            for (var j = 0; j < rightTabs.length; j++) {
              rightTabs[j].classList.toggle('active', rightTabs[j] === tab);
            }
            var outputView = self.root.querySelector('.tvm-output-view');
            var umlRightView = self.root.querySelector('.tvm-uml-right-view');
            if (panel === 'uml') {
              self._umlViewActive = true;
              if (outputView) outputView.style.display = 'none';
              if (umlRightView) umlRightView.style.display = 'flex';
              self._refreshUMLDiagram();
            } else {
              self._umlViewActive = false;
              if (umlRightView) umlRightView.style.display = 'none';
              if (outputView) outputView.style.display = 'flex';
            }
          });
        })(rightTabs[rti]);
      }
    }

    // Editor layout mode toggle (Tabs ↔ Split) — only when editor_split is enabled
    if (this.editorSplitSupported) {
      var modeBtns = this.root.querySelectorAll('.tvm-editor-mode-btn');
      for (var mi = 0; mi < modeBtns.length; mi++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var mode = btn.getAttribute('data-mode');
            self._setSplitActive(mode === 'split');
          });
        })(modeBtns[mi]);
      }
    }

    // Workspace view toggle (Editor / Git Graph / Make DAG / Diagram). One
    // delegated listener also covers views added after the UI is built.
    var viewToggle = this.root.querySelector('.tvm-view-toggle');
    if (viewToggle) this._wireViewToggle(viewToggle);

    // Git graph refresh button
    var gitRefreshBtn = this.root.querySelector('.tvm-git-graph-refresh');
    if (gitRefreshBtn) gitRefreshBtn.addEventListener('click', function () { self._refreshGitGraph(); });
    var gitGraphPopoutBtn = this.root.querySelector('.tvm-git-graph-popout-btn');
    if (gitGraphPopoutBtn) gitGraphPopoutBtn.addEventListener('click', function () { self._popoutGraph(); });

    // Output ↔ Terminal tab toggle (pyodide tutorials with git_graph).
    var outTermTabs = this.root.querySelectorAll('.tvm-out-term-tab');
    for (var ti = 0; ti < outTermTabs.length; ti++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          self._showOutputTermPanel(btn.getAttribute('data-panel'));
        });
      })(outTermTabs[ti]);
    }

    if (this.config.useTerminal || this._mixedNeedsTerminal) {
      this.terminalContainerEl = this.root.querySelector('.tvm-terminal-container');
    }

    if (this.config.usePreview) {
      this._previewFrame = this.root.querySelector('.tvm-preview-frame');
      if (this._previewFrame && !this._previewFrame.getAttribute('title')) {
        this._previewFrame.setAttribute('title', 'Live preview');
      }
      if (this._previewFrame && !this._previewFrame.getAttribute('aria-label')) {
        this._previewFrame.setAttribute('aria-label', 'Live preview');
      }
      if (this._previewFrame) {
        this._previewFrame.setAttribute('data-no-tooltip', 'true');
        this._reactPreviewMessageHandler = function (event) {
          if (event.source !== self._previewFrame.contentWindow) return;
          var message = event.data;
          if (!message) return;
          if (message.type === REACT_ASSERTION_BROKER_READY) {
            self._acceptReactAssertionBroker(event, message);
          } else if (message.type === REACT_PREVIEW_READY) {
            self._markReactPreviewReady(message.generation);
          }
        };
        window.addEventListener('message', this._reactPreviewMessageHandler);
      }
      this._previewTestBtn = this.root.querySelector('.tvm-preview-test-btn');
      var refreshBtn = this.root.querySelector('.tvm-refresh-btn');
      if (refreshBtn) refreshBtn.addEventListener('click', function () { self._rebuildReactPreview(); });
      if (this._previewTestBtn) {
        this._previewTestBtn.addEventListener('click', function () { self._runStudentPlaywrightTests(); });
      }
    }

    if (!this.config.useTerminal || this._mixedBackendMode) {
      this.outputPre = this.root.querySelector('.tvm-output-pre');
      this.outputPanel = this.root.querySelector('.tvm-output-panel');
      if (this.config.backend === 'shell-pipeline') this._mountShellCommand();
      var runBtn = this.root.querySelector('.tvm-run-btn');
      var testRunBtn = this.root.querySelector('.tvm-test-run-btn');
      var stopBtn = this.root.querySelector('.tvm-stop-btn');
      var clearBtn = this.root.querySelector('.tvm-clear-btn');
      if (this.config.backend === 'smalltalk' && runBtn) {
        this._renderRunButtonLabel(runBtn, '\u25b6 ' + this._effectiveRunLabel());
        runBtn.setAttribute('data-original-title', 'Run accepted entry in the live image');
        var acceptRunBtn = document.createElement('button');
        acceptRunBtn.type = 'button'; acceptRunBtn.className = 'tvm-run-btn tvm-smalltalk-accept-run-btn';
        acceptRunBtn.textContent = 'Accept and Run';
        acceptRunBtn.addEventListener('click', function () { self._runCurrentFile({ acceptDrafts: true }); });
        runBtn.after(acceptRunBtn);
      }
      if (runBtn) runBtn.addEventListener('click', function () { self._runCurrentFile(); });
      if (testRunBtn) testRunBtn.addEventListener('click', function () { self._runTestFile(); });
      if (stopBtn) stopBtn.addEventListener('click', function () { self._stopExecution(); });
      if (clearBtn) clearBtn.addEventListener('click', function () { self._clearOutput(); });

      var filterSel = this.root.querySelector('.tvm-stream-filter');
      if (filterSel) {
        filterSel.addEventListener('change', function () {
          var c = self.root.querySelector('.tvm-output-container');
          if (c) {
            c.classList.remove('tvm-filter-stdout-only', 'tvm-filter-stderr-only');
            if (this.value === 'stdout') c.classList.add('tvm-filter-stdout-only');
            if (this.value === 'stderr') c.classList.add('tvm-filter-stderr-only');
          }
        });
      }
    }
    this._updateRuntimePanelVisibility(this.config.backend);

    this._initSplitters();
  };

  TutorialCode.prototype._showLoading = function (msg, options) {
    if (options && options.suppressLoading) return;
    if (this.loadingEl) {
      this.loadingEl.style.display = 'flex';
      this.loadingEl.querySelector('.tvm-loading-text').textContent = msg;
    }
    if (this.containerEl) {
      this.containerEl.style.display = '';
      this.containerEl.style.visibility = 'hidden';
    }
  };

  TutorialCode.prototype._hideLoading = function () {
    var self = this;
    if (this.loadingEl) this.loadingEl.style.display = 'none';
    if (this.containerEl) {
      this.containerEl.style.display = '';
      this.containerEl.style.visibility = '';
    }
    requestAnimationFrame(function () {
      if (self.fitAddon) { try { self.fitAddon.fit(); } catch (e) { } }
      if (self.editor) self.editor.layout();
    });
  };

  /**
   * Terminal-scoped loading overlay. Covers only the terminal panel so
   * instructions and git-graph remain visible and interactive. Used while
   * step setup_commands are running silently — the terminal should be inert
   * and the commands should not flash by.
   */
  TutorialCode.prototype._showTerminalLoading = function (msg) {
    var panel = this.root && this.root.querySelector('.tvm-terminal-panel');
    if (!panel) return;
    var overlay = panel.querySelector('.tvm-terminal-loading');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'tvm-terminal-loading';
      overlay.innerHTML =
        '<div class="tvm-loading-spinner" aria-hidden="true"></div>' +
        '<div class="tvm-loading-text"></div>';
      overlay.setAttribute('role', 'status');
      overlay.setAttribute('aria-live', 'polite');
      overlay.setAttribute('aria-atomic', 'true');
      panel.appendChild(overlay);
    }
    overlay.querySelector('.tvm-loading-text').textContent = msg || 'Loading\u2026';
    panel.classList.add('is-loading');
    if (this.terminalContainerEl) this.terminalContainerEl.inert = true;
  };

  TutorialCode.prototype._hideTerminalLoading = function () {
    if (this._terminalSetupInProgress) return;
    var panel = this.root && this.root.querySelector('.tvm-terminal-panel');
    if (!panel) return;
    panel.classList.remove('is-loading');
    if (this.terminalContainerEl) this.terminalContainerEl.inert = false;
  };

  /**
   * Save a v86 snapshot of the VM at the clean "entry state" of a step —
   * the state right after that step's setup_commands have completed on top
   * of a fresh VM + all prior steps' solution commands. Subsequent Reset
   * or autosave-restore operations targeting this step can restore this
   * snapshot directly, skipping the replay entirely.
   * No-op for non-v86 backends or if save_state is unavailable.
   */
  TutorialCode.prototype._saveStepEntrySnapshot = function (idx, opts) {
    var self = this;
    opts = opts || {};
    if (self.resetType !== 'commands') return Promise.resolve();
    if (!self.emulator || !self.emulator.save_state) return Promise.resolve();
    if (idx == null || idx < 0) return Promise.resolve();
    return self.emulator.save_state().then(function (state) {
      self._stepEntrySnapshots[idx] = state;
      if (opts.persist !== false) {
        self._storeCachedSnapshot('step-entry', idx, state);
      }
    }).catch(function () { /* ignore snapshot failures */ });
  };

  TutorialCode.prototype._canCacheLiveStepEntrySnapshot = function (idx) {
    if (this.resetType !== 'commands') return true;
    if (idx == null || idx <= 0) return true;
    if (!this.requireTests) return false;
    for (var i = 0; i < idx; i++) {
      var step = this.steps[i];
      if (this._stepHasTests(step) && !this._stepsPassed.has(i)) {
        return false;
      }
    }
    return true;
  };

  /**
   * Restore a cached step-entry snapshot. Returns a Promise that resolves
   * to true on success, false if no snapshot is cached (caller should fall
   * back to the replay path).
   */
  TutorialCode.prototype._restoreStepEntrySnapshot = function (idx) {
    var self = this;
    var state = self._stepEntrySnapshots[idx];
    if (!self.emulator || !self.emulator.restore_state) {
      return Promise.resolve(false);
    }
    var statePromise = state
      ? Promise.resolve(state)
      : self._loadCachedSnapshot('step-entry', idx).then(function (cached) {
          if (cached) self._stepEntrySnapshots[idx] = cached;
          return cached;
        });
    return statePromise.then(function (snapshot) {
      if (!snapshot) return false;
      return self.emulator.restore_state(snapshot).then(function () {
        self._resetSerialState();
        // Defensive: if the snapshot was taken with residual input in-flight
        // (unterminated quote, heredoc, or PS2 continuation), sending Ctrl-C
        // clears it before any caller queues new commands. Harmless on a
        // clean prompt. One byte, no round-trip wait.
        if (self.emulator && self.emulator.serial0_send) {
          self.emulator.serial0_send('\x03');
        }
        return true;
      }).catch(function () { return false; });
    }).catch(function () { return false; });
  };

  TutorialCode.prototype._showError = function (msg) {
    // Worker/setup errors can contain learner-authored source and exception
    // text. Build this state with text nodes so an error can never inject
    // markup or script into the tutorial page's origin.
    var errorState = document.createElement('div');
    errorState.className = 'tvm-error';
    errorState.setAttribute('role', 'alert');
    errorState.setAttribute('aria-live', 'assertive');

    var heading = document.createElement('h3');
    heading.textContent = 'Tutorial Error';
    errorState.appendChild(heading);

    var detail = document.createElement('p');
    detail.textContent = String(msg == null ? 'Unknown tutorial error' : msg);
    errorState.appendChild(detail);

    var retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry';
    retry.addEventListener('click', function () { window.location.reload(); });
    errorState.appendChild(retry);

    this.root.replaceChildren(errorState);
  };

  // ---------------------------------------------------------------------------
  // Splitters
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._initSplitters = function () {
    var hsplitter = this.root.querySelector('.tvm-hsplitter');
    var instructions = this.root.querySelector('.tvm-instructions-panel');
    var workspace = this.root.querySelector('.tvm-workspace');
    this._makeDraggable(hsplitter, this.config.backend === 'compiler' ? 'horizontal' : 'vertical', instructions, workspace);

    // Workspace vsplitter — sits between the editor panel (top) and whatever
    // happens to be in the workspace bottom slot. Find that bottom element by
    // checking actual children of the workspace, not by guessing class names.
    // This way the splitter just works regardless of whether the bottom is an
    // Output panel, a terminal, a preview, or a UML pane (re-using the same
    // .tvm-uml-bottom-left-view class as everywhere else).
    var vsplitter = this.root.querySelector('.tvm-vsplitter');
    var editorPanel = this.root.querySelector('.tvm-editor-panel');
    var workspaceEl = this.root.querySelector('.tvm-workspace');
    var workspaceBottom = null;
    if (workspaceEl && vsplitter) {
      var sibling = vsplitter.nextElementSibling;
      while (sibling) {
        if (sibling.matches(
              '.tvm-output-panel, .tvm-terminal-panel, .tvm-preview-panel, .tvm-runtime-panels,' +
              ' .tvm-uml-bottom-left-view, .tvm-uml-below-view')) {
          workspaceBottom = sibling;
          break;
        }
        sibling = sibling.nextElementSibling;
      }
    }
    if (vsplitter && editorPanel && workspaceBottom) {
      this._makeDraggable(vsplitter, this.config.backend === 'compiler' ? 'vertical' : 'horizontal', editorPanel, workspaceBottom);
    } else if (workspaceEl) {
      // No bottom panel exists (workspace is editor-only because Output was
      // hoisted away or `run: false` removed it, and no UML pane took its
      // place): the editor fills the height, and the vsplitter is hidden so
      // it can't be dragged into a broken state (css/tutorial.css).
      workspaceEl.classList.add('tvm-workspace--editor-only');
    }

    // Bottom-left splitter — sits in the left column between the steps view
    // and the always-visible UML pane (when uml_position: bottom-left) OR the
    // hoisted Output panel (when output_position: bottom-left). The same
    // splitter element handles both: it just resizes whatever sibling sits
    // beneath it.
    var umlBottomLeftSplitter = this.root.querySelector('.tvm-uml-bottom-left-splitter');
    if (umlBottomLeftSplitter) {
      var stepsView = this.root.querySelector('.tvm-steps-view');
      // The element directly after the splitter is what gets resized.
      var resizeTarget = umlBottomLeftSplitter.nextElementSibling;
      if (stepsView && resizeTarget) {
        this._makeDraggable(umlBottomLeftSplitter, 'horizontal', stepsView, resizeTarget);
      }
    }

    // Split-editor divider — drag to resize the two panes
    var editorPaneDivider = this.root.querySelector('.tvm-editor-pane-divider');
    if (editorPaneDivider) {
      var leftPane = this.root.querySelector('.tvm-editor-pane-left');
      var rightPane = this.root.querySelector('.tvm-editor-pane-right');
      this._makeDraggable(editorPaneDivider, 'vertical', leftPane, rightPane);
    }

    // Per-tutorial output-panel height override (YAML `output_height: "50%"`).
    // Set the bottom panel's flex-basis and let the editor panel absorb the rest.
    if (this.outputHeight) {
      var bottomPanel = this.root.querySelector(
        this.config.useTerminal ? '.tvm-terminal-panel' :
          this._mixedBackendMode ? '.tvm-runtime-panels' :
            this.config.usePreview ? '.tvm-preview-panel' : '.tvm-output-panel');
      var editorPanelEl = this.root.querySelector('.tvm-editor-panel');
      if (bottomPanel) bottomPanel.style.flex = '0 0 ' + this.outputHeight;
      if (editorPanelEl) editorPanelEl.style.flex = '1 1 auto';
    }

    this._initUMLBroadcastChannel();
    this._initPopoutManager();
    this._mountInstructionsRail();
    this._wireInstructionsPopoutButton();
    this._wirePanePopoutButtons();
    this._wireOutputPopoutButton();
  };

  TutorialCode.prototype._makeDraggable = function (splitter, direction, beforeEl, afterEl) {
    var self = this;
    var startPos, startSizeBefore;
    splitter.setAttribute('role', 'separator');
    splitter.setAttribute('tabindex', '0');
    splitter.setAttribute('aria-orientation', direction === 'vertical' ? 'vertical' : 'horizontal');
    splitter.setAttribute('aria-valuemin', '0');
    splitter.setAttribute('aria-valuemax', '100');
    splitter.setAttribute('aria-label', direction === 'vertical'
      ? 'Resize editor panes'
      : 'Resize tutorial panels');
    function updateSeparatorValue() {
      var parentRect = beforeEl.parentElement.getBoundingClientRect();
      var beforeRect = beforeEl.getBoundingClientRect();
      var total = direction === 'vertical' ? parentRect.width : parentRect.height;
      var current = direction === 'vertical' ? beforeRect.width : beforeRect.height;
      if (total > 0) splitter.setAttribute('aria-valuenow', String(Math.round((current / total) * 100)));
    }
    function applySize(sz) {
      var parent = beforeEl.parentElement;
      var parentRect = parent.getBoundingClientRect();
      var otherSpace = 0;
      Array.prototype.forEach.call(parent.children, function(child) {
        if (child !== beforeEl && child !== afterEl &&
            window.getComputedStyle(child).display !== 'none' &&
            window.getComputedStyle(child).position !== 'absolute') {
          otherSpace += (direction === 'vertical' ? child.offsetWidth : child.offsetHeight);
        }
      });
      var totalAvailable = (direction === 'vertical' ? parentRect.width : parentRect.height) - otherSpace;
      var minSZ = 80;
      var maxSZ = totalAvailable - 100;
      var clamped = Math.min(maxSZ, Math.max(minSZ, sz));
      beforeEl.style.flex = '0 0 ' + clamped + 'px';
      afterEl.style.flex = '1 1 0';
      updateSeparatorValue();
      if (self.fitAddon) self.fitAddon.fit();
      if (self.editor) self.editor.layout();
      if (self.editor2) self.editor2.layout();
    }
    updateSeparatorValue();
    if (window.ResizeObserver) {
      var observer = new window.ResizeObserver(function () {
        if (self._destroyed || !splitter.isConnected) { observer.disconnect(); return; }
        updateSeparatorValue();
      });
      observer.observe(beforeEl);
      observer.observe(beforeEl.parentElement);
      if (!self._splitterObservers) self._splitterObservers = [];
      self._splitterObservers.push(observer);
    }
    function onMouseDown(e) {
      e.preventDefault();
      startPos = direction === 'vertical' ? e.clientX : e.clientY;
      startSizeBefore = direction === 'vertical'
        ? beforeEl.getBoundingClientRect().width
        : beforeEl.getBoundingClientRect().height;
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
      splitter.classList.add('active');
      document.body.style.cursor = direction === 'vertical' ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';
    }
    function onMouseMove(e) {
      var cur = direction === 'vertical' ? e.clientX : e.clientY;
      applySize(startSizeBefore + (cur - startPos));
    }
    function onMouseUp() {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      splitter.classList.remove('active');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    splitter.addEventListener('mousedown', onMouseDown);
    splitter.addEventListener('keydown', function (e) {
      var beforeRect = beforeEl.getBoundingClientRect();
      var current = direction === 'vertical' ? beforeRect.width : beforeRect.height;
      var step = e.shiftKey ? 50 : 20;
      var handled = true;
      if (direction === 'vertical' && e.key === 'ArrowLeft') applySize(current - step);
      else if (direction === 'vertical' && e.key === 'ArrowRight') applySize(current + step);
      else if (direction !== 'vertical' && e.key === 'ArrowUp') applySize(current - step);
      else if (direction !== 'vertical' && e.key === 'ArrowDown') applySize(current + step);
      else if (e.key === 'Home') applySize(80);
      else if (e.key === 'End') applySize(100000);
      else handled = false;
      if (handled) e.preventDefault();
    });
  };

  // ---------------------------------------------------------------------------
  // Dependency Loading
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._loadDependencies = function () {
    var self = this;
    self._showLoading('Loading dependencies\u2026');

    // xterm must load before Monaco's AMD loader or its UMD bundle breaks.
    // Also needed for the embedded git terminal that pyodide tutorials with
    // git_graph render below the gitgraph panel.
    var needsXterm = this.config.useTerminal
      || this._mixedNeedsTerminal
      || (this.gitGraphPath && this.config.backend !== 'v86');
    var prereqPromise;
    if (needsXterm) {
      loadCSS(CDN.XTERM_CSS);
      prereqPromise = loadScript(CDN.XTERM_JS)
        .then(function () { return loadScript(CDN.XTERM_FIT); })
        .then(function () { return loadScript(CDN.MARKED); });
    } else {
      prereqPromise = loadScript(CDN.MARKED);
    }

    return prereqPromise.then(function () {
      // v86 and Monaco can load in parallel
      var v86Promise = (self.config.backend === 'v86')
        ? loadScript(self.config.v86Path + '/libv86.js')
        : Promise.resolve();

      var monacoPromise = window.SEBookMonaco.load().then(function () {
        self._registerMonacoLanguages();
        if (self.config.backend === 'aadl') return self._registerAADLLanguage();
      });

      var playwrightPromise = self._playwrightMode
        ? loadScript('/js/playwright-compat/runner.js')
        : Promise.resolve();

      var haskellAnalysis = self.config.backend === 'haskell'
        ? loadScript('/js/haskell/syntax.js').then(function () {
            return loadScript('/js/haskell/cycle-analysis.js');
          }).then(function () {
            return loadScript('/js/haskell/cycle-diagnostics.js');
          }).then(function () {
            return loadScript('/js/haskell/interpreter.js');
          })
        : Promise.resolve();
      if (self.config.backend === 'haskell') {
        loadCSS('/css/haskell-diagnostics.css');
      }
      var prologInterpreter = self.config.backend === 'prolog'
        ? loadScript('/js/prolog/interpreter.js') : Promise.resolve();
      var compilerRuntime = self.config.backend === 'compiler'
        ? loadScript('/js/compiler-lab-client.js')
          .then(function () { return loadScript('/js/compiler-lab-view.js'); })
          .then(function () { return loadScript('/js/compiler-tutorial-adapter.js'); })
          .then(function () { return loadScript('/js/compiler-tutorial-editor.js'); })
        : Promise.resolve();
      if (self.config.backend === 'haskell' || self.config.backend === 'prolog') {
        loadCSS('/css/tutorial-interpreter.css');
      }
      var smalltalkRuntime = self.config.backend === 'smalltalk'
        ? loadScript('/js/smalltalk/protocol.js').then(function () {
            return loadScript('/js/smalltalk/runtime-host.js');
          }).then(function () { return loadScript('/js/smalltalk/fresh-runner.js'); })
          .then(function () { return loadScript('/js/smalltalk/progress.js'); })
          .then(function () { return loadScript('/js/smalltalk/workspace.js'); })
          .then(function () { return loadScript('/js/smalltalk/popup.js'); })
          .then(function () { return loadScript('/js/smalltalk/tutorial-adapter.js'); })
          .then(function () { return loadScript('/js/smalltalk/source-views.js'); })
          .then(function () {
            if (!window.SEBookSmalltalk.FEATURES.refactorings) return;
            return loadScript('/js/smalltalk/refactorings.js').then(function () { return loadScript('/js/smalltalk/refactoring-view.js'); });
          })
          .then(function () { return loadScript('/js/smalltalk/browser.js'); })
          .then(function () { return loadScript('/js/smalltalk/inspector.js'); })
          .then(function () { return loadScript('/js/smalltalk/layout.js'); })
        : Promise.resolve();
      return Promise.all([v86Promise, monacoPromise, playwrightPromise, haskellAnalysis, prologInterpreter, smalltalkRuntime, compilerRuntime]);
    });
  };

  TutorialCode.prototype._registerMonacoLanguages = function () {
    // Delegated to js/monaco-sebook-langs.js so popup windows can register
    // the same languages/themes against their own Monaco instance.
    if (window.SebookMonacoLangs) {
      window.SebookMonacoLangs.register(monaco);
      return;
    }
    // Fallback: keep the inline registration below if the shared file
    // didn't load for some reason.
    monaco.languages.register({ id: 'shell-sebook' });
    monaco.languages.setLanguageConfiguration('shell-sebook', {
      brackets: [['{', '}'], ['[', ']']],
      autoClosingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' },
      { open: '(', close: ')' }, { open: '"', close: '"' }, { open: "'", close: "'" }],
      surroundingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }],
    });
    monaco.languages.setMonarchTokensProvider('shell-sebook', {
      keywords: ['if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'case', 'esac', 'while', 'until', 'function'],
      builtins: ['echo', 'set', 'cd', 'pwd', 'export', 'local', 'read', 'return', 'exit', 'grep', 'wc',
        'head', 'sort', 'uniq', 'cut', 'cat', 'mkdir', 'touch', 'rm', 'cp', 'mv', 'whoami', 'date', 'sleep', 'which'],
      tokenizer: {
        root: [
          [/^#!.*$/, 'comment.shell-sebook'],
          [/\b(if|then|else|elif|fi|for|in|do|done|case|esac|while|until|function)\b/, 'keyword.shell-sebook'],
          [/[\[\]]/, 'keyword.shell-sebook'],
          [/[a-zA-Z_][\w]*(?==)/, 'variable.shell-sebook'],
          [/[a-zA-Z_][\w]*/, { cases: { '@builtins': 'command.shell-sebook', '@default': 'command.shell-sebook' } }],
          [/\$([#?@$!*0-9]|\{?[\w]+\}?)/, 'variable.shell-sebook'],
          [/\$\(/, { token: 'variable.shell-sebook', next: '@interpolation' }],
          [/#.*$/, 'comment.shell-sebook'],
          [/"/, { token: 'string.shell-sebook', next: '@string' }],
          [/'/, { token: 'string.shell-sebook', next: '@sstring' }],
          [/\d+/, 'command.shell-sebook'],
          [/;;/, 'command.shell-sebook'],
          [/[ \t\r\n]+/, 'white'],
          [/[{}()]/, 'command.shell-sebook'],
          [/[<>|&;$]/, 'operator.shell-sebook'],
          [/-[\w-]+/, 'attribute.name.shell-sebook'],
          [/\+[\w-]+/, 'attribute.name.shell-sebook'],
        ],
        string: [
          [/\$\(/, { token: 'variable.shell-sebook', next: '@interpolation' }],
          [/\$([#?@$!*0-9]|\{?[\w]+\}?)/, 'variable.shell-sebook'],
          [/[^\\"$]+/, 'string.shell-sebook'],
          [/\\./, 'string.shell-sebook'],
          [/"/, { token: 'string.shell-sebook', next: '@pop' }],
        ],
        sstring: [
          [/[^\\']+/, 'string.shell-sebook'],
          [/\\./, 'string.shell-sebook'],
          [/'/, { token: 'string.shell-sebook', next: '@pop' }],
        ],
        interpolation: [
          [/\)/, { token: 'variable.shell-sebook', next: '@pop' }],
          { include: 'root' },
        ],
      },
    });

    // ---- Prolog Monarch tokenizer ----
    monaco.languages.register({ id: 'prolog' });
    monaco.languages.setLanguageConfiguration('prolog', {
      comments: { lineComment: '%', blockComment: ['/*', '*/'] },
      brackets: [['(', ')'], ['{', '}'], ['[', ']']],
      autoClosingPairs: [
        { open: '(', close: ')' }, { open: '[', close: ']' }, { open: '{', close: '}' },
        { open: '"', close: '"' }, { open: "'", close: "'" }
      ],
      surroundingPairs: [
        { open: '(', close: ')' }, { open: '[', close: ']' }, { open: '{', close: '}' }
      ],
    });
    monaco.languages.setMonarchTokensProvider('prolog', {
      keywords: ['is', 'not', 'true', 'fail', 'halt', 'assert', 'retract', 'asserta', 'assertz',
        'retractall', 'findall', 'bagof', 'setof', 'forall', 'between', 'succ', 'plus',
        'length', 'append', 'member', 'last', 'reverse', 'msort', 'sort', 'nth0', 'nth1',
        'write', 'writeln', 'nl', 'read', 'atom', 'number', 'var', 'nonvar', 'integer', 'float',
        'atom_string', 'atom_chars', 'atom_length', 'number_chars', 'number_codes',
        'char_code', 'sub_atom', 'atom_concat', 'copy_term', 'functor', 'arg',
        'ground', 'compound', 'callable', 'throw', 'catch'],
      operators: [':-', '?-', '-->', '->', ';', '\\+', '=', '\\=', '==', '\\==', '=:=', '=\\=',
        '<', '>', '>=', '=<', '@<', '@>', '@>=', '@=<', '+', '-', '*', '/', '//', 'mod',
        'rem', '**', 'is', '=..', '\\'],
      tokenizer: {
        root: [
          [/%.*$/, 'comment'],
          [/\/\*/, 'comment', '@blockComment'],
          [/\?-/, 'keyword'],
          [/:-/, 'keyword'],
          [/!/, 'keyword'],           // cut
          [/_[A-Za-z0-9_]*/, 'variable'], // anonymous / underscore vars
          [/[A-Z_][A-Za-z0-9_]*/, 'variable'], // variables
          [/'/, 'string', '@quotedAtom'],
          [/"/, 'string', '@string'],
          [/\d+(\.\d+)?([eE][+-]?\d+)?/, 'number'],
          [/0[xX][0-9a-fA-F]+/, 'number'],
          [/0[oO][0-7]+/, 'number'],
          [/0[bB][01]+/, 'number'],
          [/0'[^\s]/, 'number'],      // character code 0'a
          [/[a-z][A-Za-z0-9_]*/, {
            cases: {
              '@keywords': 'keyword',
              '@default': 'atom'
            }
          }],
          [/[+\-*/\\^<>=~:.?@#$&]+/, 'operator'],
          [/[\[\](){}|,;.]/, 'delimiter'],
          [/\s+/, 'white'],
        ],
        blockComment: [
          [/[^/*]+/, 'comment'],
          [/\*\//, 'comment', '@pop'],
          [/./, 'comment'],
        ],
        quotedAtom: [
          [/\\./, 'string'],
          [/[^'\\]+/, 'string'],
          [/'/, 'string', '@pop'],
        ],
        string: [
          [/\\./, 'string'],
          [/[^"\\]+/, 'string'],
          [/"/, 'string', '@pop'],
        ],
      },
    });

    // ---- Makefile Monarch tokenizer ----
    monaco.languages.register({ id: 'makefile' });
    monaco.languages.setLanguageConfiguration('makefile', {
      comments: { lineComment: '#' },
      brackets: [['(', ')'], ['{', '}']],
      autoClosingPairs: [
        { open: '(', close: ')' }, { open: '{', close: '}' },
        { open: '"', close: '"' }, { open: "'", close: "'" },
      ],
      surroundingPairs: [
        { open: '(', close: ')' }, { open: '{', close: '}' },
        { open: '"', close: '"' }, { open: "'", close: "'" },
      ],
    });
    monaco.languages.setMonarchTokensProvider('makefile', {
      defaultToken: '',
      directives: [
        'include', 'sinclude', '-include',
        'ifeq', 'ifneq', 'ifdef', 'ifndef',
        'else', 'endif',
        'define', 'endef',
        'override', 'export', 'unexport',
        'vpath', 'undefine', 'private',
      ],
      builtinFunctions: [
        'subst', 'patsubst', 'strip', 'findstring', 'filter', 'filter-out',
        'sort', 'word', 'words', 'wordlist', 'firstword', 'lastword',
        'dir', 'notdir', 'suffix', 'basename', 'addsuffix', 'addprefix',
        'join', 'wildcard', 'realpath', 'abspath',
        'if', 'or', 'and', 'foreach', 'call', 'value', 'eval',
        'origin', 'flavor', 'shell', 'error', 'warning', 'info',
        'guile', 'file',
      ],
      tokenizer: {
        root: [
          [/^\t/, { token: 'white', next: '@recipe' }],
          [/#.*$/, 'comment'],
          [/^(\.[A-Z_]+)(\s*)(:)/, ['tag', '', 'delimiter']],
          [/^\s*(ifeq|ifneq|ifdef|ifndef|else|endif|define|endef|override|export|unexport|include|-include|sinclude|vpath|undefine|private)\b/, 'keyword'],
          [/^([A-Za-z_][\w.-]*)(\s*)([:+?!]?=)/, ['variable', '', 'operator']],
          [/^([\w%.\-\/]+)(\s*)(:)(?!=)/, ['type', '', 'delimiter']],
          { include: '@common' },
        ],
        recipe: [
          [/$/, { token: '', next: '@pop' }],
          [/^[@\-+]+/, 'operator'],
          [/#.*$/, 'comment'],
          { include: '@common' },
          [/\\./, 'string.escape'],
          [/[^#"'$\\\n]+/, ''],
        ],
        common: [
          [/\$[@<^?*+|%]/, 'variable.predefined'],
          [/\$\([@<^?*+|%][DF]\)/, 'variable.predefined'],
          [/\$\$/, 'string.escape'],
          [/\$\(/, { token: 'variable', next: '@varParen' }],
          [/\$\{/, { token: 'variable', next: '@varBrace' }],
          [/\$[A-Za-z_]/, 'variable'],
          [/"/, { token: 'string', next: '@dstring' }],
          [/'/, { token: 'string', next: '@sstring' }],
        ],
        varParen: [
          [/\)/, { token: 'variable', next: '@pop' }],
          [/[A-Za-z][\w.-]*/, {
            cases: {
              '@builtinFunctions': 'support.function',
              '@default': 'variable',
            },
          }],
          { include: '@common' },
          [/\(/, { token: 'variable', next: '@varParen' }],
          [/[^)$"'(]+/, ''],
        ],
        varBrace: [
          [/\}/, { token: 'variable', next: '@pop' }],
          [/[A-Za-z][\w.-]*/, 'variable'],
          { include: '@common' },
          [/[^}$"']+/, ''],
        ],
        dstring: [
          [/"/, { token: 'string', next: '@pop' }],
          [/\\./, 'string.escape'],
          [/\$\(/, { token: 'variable', next: '@varParen' }],
          [/[^"\\$]+/, 'string'],
        ],
        sstring: [
          [/'/, { token: 'string', next: '@pop' }],
          [/[^']+/, 'string'],
        ],
      },
    });

    // ---- Python Monarch tokenizer with f-string interpolation support ----
    monaco.languages.setMonarchTokensProvider('python', {
      defaultToken: '',
      tokenizer: {
        root: [
          // f-strings — rf/fr prefixes included, triple-quoted first
          [/[fF][rR]?"""/, { token: 'string.fstring', next: '@fstr_tdq' }],
          [/[rR][fF]"""/, { token: 'string.fstring', next: '@fstr_tdq' }],
          [/[fF][rR]?'''/, { token: 'string.fstring', next: '@fstr_tsq' }],
          [/[rR][fF]'''/, { token: 'string.fstring', next: '@fstr_tsq' }],
          [/[fF][rR]?"/, { token: 'string.fstring', next: '@fstr_dq' }],
          [/[rR][fF]?"/, { token: 'string.fstring', next: '@fstr_dq' }],
          [/[fF][rR]?'/, { token: 'string.fstring', next: '@fstr_sq' }],
          [/[rR][fF]?'/, { token: 'string.fstring', next: '@fstr_sq' }],
          // Regular strings
          [/[bBrRuU]{0,2}"""/, { token: 'string', next: '@str_tdq' }],
          [/[bBrRuU]{0,2}'''/, { token: 'string', next: '@str_tsq' }],
          [/[bBrRuU]{0,2}"/, { token: 'string', next: '@str_dq' }],
          [/[bBrRuU]{0,2}'/, { token: 'string', next: '@str_sq' }],
          // Comments
          [/#.*$/, 'comment'],
          // Decorators
          [/@[A-Za-z_][\w.]*/, 'tag'],
          // Keywords
          [/\b(?:False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b/, 'keyword'],
          // Built-in functions
          [/\b(?:abs|all|any|ascii|bin|bool|breakpoint|bytearray|bytes|callable|chr|classmethod|compile|complex|delattr|dict|dir|divmod|enumerate|eval|exec|filter|float|format|frozenset|getattr|globals|hasattr|hash|help|hex|id|input|int|isinstance|issubclass|iter|len|list|locals|map|max|memoryview|min|next|object|oct|open|ord|pow|print|property|range|repr|reversed|round|set|setattr|slice|sorted|staticmethod|str|sum|super|tuple|type|vars|zip)\b/, 'support.function'],
          // self / cls
          [/\b(?:self|cls)\b/, 'variable.language'],
          // Numbers
          [/\b0[xX][0-9a-fA-F_]+\b/, 'number.hex'],
          [/\b0[bBoO][01_]+\b/, 'number'],
          [/\b\d[\d_]*\.[\d_]*(?:[eE][+-]?[\d_]+)?\b/, 'number.float'],
          [/\b\d[\d_]*[eE][+-]?[\d_]+\b/, 'number.float'],
          [/\b\d[\d_]*\b/, 'number'],
          // Identifiers
          [/[A-Za-z_]\w*/, 'identifier'],
          // Operators
          [/[+\-*/%&|^~<>=!@]+/, 'operator'],
          [/[,;:.]/, 'delimiter'],
          [/[(){}\[\]]/, '@brackets'],
          [/\s+/, ''],
        ],

        // f-string body states — {{ and }} are escaped literal braces
        fstr_dq: [
          [/"/, { token: 'string.fstring', next: '@pop' }],
          [/\\./, 'string.escape'],
          [/\{\{|\}\}/, 'string.fstring'],
          [/\{/, { token: 'string.fstring.delimiter', next: '@fstr_expr' }],
          [/[^"\\{]+/, 'string.fstring'],
        ],
        fstr_sq: [
          [/'/, { token: 'string.fstring', next: '@pop' }],
          [/\\./, 'string.escape'],
          [/\{\{|\}\}/, 'string.fstring'],
          [/\{/, { token: 'string.fstring.delimiter', next: '@fstr_expr' }],
          [/[^'\\{]+/, 'string.fstring'],
        ],
        fstr_tdq: [
          [/"""/, { token: 'string.fstring', next: '@pop' }],
          [/\\./, 'string.escape'],
          [/\{\{|\}\}/, 'string.fstring'],
          [/\{/, { token: 'string.fstring.delimiter', next: '@fstr_expr' }],
          [/"(?!"")/, 'string.fstring'],
          [/[^"\\{]+/, 'string.fstring'],
        ],
        fstr_tsq: [
          [/'''/, { token: 'string.fstring', next: '@pop' }],
          [/\\./, 'string.escape'],
          [/\{\{|\}\}/, 'string.fstring'],
          [/\{/, { token: 'string.fstring.delimiter', next: '@fstr_expr' }],
          [/'(?!'')/, 'string.fstring'],
          [/[^'\\{]+/, 'string.fstring'],
        ],

        // Inside {expression} — highlight as code
        fstr_expr: [
          [/}/, { token: 'string.fstring.delimiter', next: '@pop' }],
          // Track nested parens/brackets so inner } doesn't close the expression
          [/\(/, { token: '@brackets', next: '@fstr_paren' }],
          [/\[/, { token: '@brackets', next: '@fstr_bracket' }],
          // Inline strings in format spec
          [/"[^"]*"/, 'string'],
          [/'[^']*'/, 'string'],
          // Code tokens inside expression
          [/\b(?:not|and|or|in|is|if|else|for|lambda|None|True|False)\b/, 'keyword'],
          [/[A-Za-z_]\w*/, 'identifier'],
          [/\d[\d_]*\.[\d_]*(?:[eE][+-]?[\d_]+)?/, 'number.float'],
          [/\d[\d_]*/, 'number'],
          [/[+\-*/%&|^~<>=!@,.: ]+/, 'operator'],
        ],
        fstr_paren: [
          [/\)/, { token: '@brackets', next: '@pop' }],
          [/\(/, { token: '@brackets', next: '@push' }],
          [/[^()]*/, 'identifier'],
        ],
        fstr_bracket: [
          [/\]/, { token: '@brackets', next: '@pop' }],
          [/\[/, { token: '@brackets', next: '@push' }],
          [/[^[\]]*/, 'identifier'],
        ],

        // Regular string body states
        str_dq: [
          [/"/, { token: 'string', next: '@pop' }], [/\\./, 'string.escape'], [/[^"\\]+/, 'string'],
        ],
        str_sq: [
          [/'/, { token: 'string', next: '@pop' }], [/\\./, 'string.escape'], [/[^'\\]+/, 'string'],
        ],
        str_tdq: [
          [/"""/, { token: 'string', next: '@pop' }], [/\\./, 'string.escape'],
          [/"(?!"")/, 'string'], [/[^"\\]+/, 'string'],
        ],
        str_tsq: [
          [/'''/, { token: 'string', next: '@pop' }], [/\\./, 'string.escape'],
          [/'(?!'')/, 'string'], [/[^'\\]+/, 'string'],
        ],
      },
    });

    // JSX / TSX — custom Monarch tokenizer for JavaScript + JSX syntax
    monaco.languages.register({ id: 'jsx' });
    monaco.languages.setLanguageConfiguration('jsx', {
      comments: { lineComment: '//', blockComment: ['/*', '*/'] },
      brackets: [['{', '}'], ['[', ']'], ['(', ')'], ['<', '>']],
      autoClosingPairs: [
        { open: '{', close: '}' }, { open: '[', close: ']' },
        { open: '(', close: ')' }, { open: '"', close: '"' },
        { open: "'", close: "'" }, { open: '`', close: '`' },
      ],
      surroundingPairs: [
        { open: '{', close: '}' }, { open: '[', close: ']' },
        { open: '(', close: ')' }, { open: '"', close: '"' },
        { open: "'", close: "'" }, { open: '`', close: '`' },
        { open: '<', close: '>' },
      ],
      indentationRules: {
        increaseIndentPattern: /^.*(\{[^}"']*|\([^)"']*)$/,
        decreaseIndentPattern: /^\s*[}\)]/,
      },
    });
    monaco.languages.setMonarchTokensProvider('jsx', {
      defaultToken: '',
      tokenPostfix: '.jsx',
      keywords: [
        'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
        'default', 'delete', 'do', 'else', 'enum', 'export', 'extends',
        'false', 'finally', 'for', 'from', 'function', 'get', 'if',
        'implements', 'import', 'in', 'instanceof', 'interface', 'let',
        'new', 'null', 'of', 'package', 'private', 'protected', 'public',
        'return', 'set', 'static', 'super', 'switch', 'this', 'throw',
        'true', 'try', 'typeof', 'undefined', 'var', 'void', 'while',
        'with', 'yield', 'async', 'await',
      ],
      typeKeywords: ['any', 'boolean', 'number', 'object', 'string', 'symbol'],
      operators: [
        '<=', '>=', '==', '!=', '===', '!==', '=>', '+', '-', '**',
        '*', '/', '%', '++', '--', '<<', '>>', '>>>', '&', '|', '^',
        '!', '~', '&&', '||', '??', '?', ':', '=', '+=', '-=', '*=',
        '**=', '/=', '%=', '<<=', '>>=', '>>>=', '&=', '|=', '^=',
        '&&=', '||=', '??=', '...', '?.', 'as',
      ],
      symbols: /[=><!~?:&|+\-*\/\^%]+/,
      escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})/,
      digits: /\d+(_+\d+)*/,

      tokenizer: {
        root: [
          // JSX self-closing: <Component ... />
          [/(<)(\/?)([A-Z][a-zA-Z0-9.]*)/, ['delimiter.tag', 'delimiter.tag', { token: 'type.identifier.tag', next: '@jsxTag' }]],
          // JSX HTML tags: <div ...>
          [/(<)(\/?)([a-z][a-zA-Z0-9\-]*)/, ['delimiter.tag', 'delimiter.tag', { token: 'tag', next: '@jsxTag' }]],
          // JSX fragment: <> or </>
          [/<\/>/, 'delimiter.tag'],
          [/<>/, 'delimiter.tag'],
          // identifiers and keywords
          [/[a-zA-Z_$][\w$]*/, {
            cases: {
              '@keywords': 'keyword',
              '@typeKeywords': 'type',
              '@default': 'identifier',
            },
          }],
          // whitespace & comments
          { include: '@whitespace' },
          // numbers
          [/(@digits)[eE]([\-+]?(@digits))?/, 'number.float'],
          [/(@digits)\.(@digits)([eE][\-+]?(@digits))?/, 'number.float'],
          [/0[xX][\da-fA-F]+/, 'number.hex'],
          [/0[oO][0-7]+/, 'number.octal'],
          [/0[bB][01]+/, 'number.binary'],
          [/@digits/, 'number'],
          // strings
          [/"([^"\\]|\\.)*$/, 'string.invalid'],
          [/'([^'\\]|\\.)*$/, 'string.invalid'],
          [/"/, 'string', '@string_dq'],
          [/'/, 'string', '@string_sq'],
          [/`/, 'string.template', '@string_bt'],
          // delimiter/operators
          [/[{}()\[\]]/, '@brackets'],
          [/@symbols/, {
            cases: {
              '@operators': 'operator',
              '@default': '',
            },
          }],
          [/[;,.]/, 'delimiter'],
        ],

        // Inside a JSX tag (attributes)
        jsxTag: [
          [/\s+/, ''],
          [/([\w\-]+)(\s*)(=)/, ['attribute.name', '', 'delimiter']],
          [/"[^"]*"/, 'attribute.value'],
          [/'[^']*'/, 'attribute.value'],
          [/\{/, { token: 'delimiter.bracket', next: '@jsxExpr' }],
          [/\/?>/, { token: 'delimiter.tag', next: '@pop' }],
          [/[\w\-]+/, 'attribute.name'],
        ],

        // JSX expression { ... } inside tags
        jsxExpr: [
          [/\{/, 'delimiter.bracket', '@push'],
          [/\}/, 'delimiter.bracket', '@pop'],
          { include: 'root' },
        ],

        whitespace: [
          [/[ \t\r\n]+/, ''],
          [/\/\*/, 'comment', '@comment'],
          [/\/\/.*$/, 'comment'],
        ],

        comment: [
          [/[^\/*]+/, 'comment'],
          [/\*\//, 'comment', '@pop'],
          [/[\/*]/, 'comment'],
        ],

        string_dq: [
          [/[^\\"]+/, 'string'],
          [/@escapes/, 'string.escape'],
          [/\\./, 'string.escape.invalid'],
          [/"/, 'string', '@pop'],
        ],

        string_sq: [
          [/[^\\']+/, 'string'],
          [/@escapes/, 'string.escape'],
          [/\\./, 'string.escape.invalid'],
          [/'/, 'string', '@pop'],
        ],

        string_bt: [
          [/\$\{/, { token: 'string.template.delimiter', next: '@templateExpr' }],
          [/[^\\`$]+/, 'string.template'],
          [/@escapes/, 'string.escape'],
          [/\\./, 'string.escape.invalid'],
          [/`/, 'string.template', '@pop'],
        ],

        templateExpr: [
          [/\{/, 'delimiter.bracket', '@push'],
          [/\}/, { token: 'string.template.delimiter', next: '@pop' }],
          { include: 'root' },
        ],
      },
    });

    monaco.editor.defineTheme('sebook-light', {
      base: 'vs', inherit: true,
      rules: [
        { token: 'keyword.shell-sebook', foreground: '0000ff' },
        { token: 'command.shell-sebook', foreground: '267f99' },
        { token: 'variable.shell-sebook', foreground: '001080' },
        { token: 'attribute.name.shell-sebook', foreground: 'a31515' },
        { token: 'string.shell-sebook', foreground: 'a31515' },
        { token: 'comment.shell-sebook', foreground: '008000' },
        // f-string interpolation delimiters — blue to signal "code zone"
        { token: 'string.fstring.delimiter', foreground: '0451a5' },
        // Prolog tokens
        { token: 'atom', foreground: 'a31515' },
        // JSX tokens
        { token: 'tag.jsx', foreground: '800000' },
        { token: 'type.identifier.tag.jsx', foreground: '267f99' },
        { token: 'delimiter.tag.jsx', foreground: '800000' },
        { token: 'attribute.name.jsx', foreground: 'e50000' },
        { token: 'attribute.value.jsx', foreground: '0451a5' },
        // Makefile automatic vars ($@ $< $^) and built-in functions ($(shell), $(wildcard)).
        { token: 'variable.predefined', foreground: '0070c1', fontStyle: 'bold' },
        { token: 'support.function', foreground: '795e26' },
        // Class and type names. Inherited vs color #008080 is only 4.8:1 on white.
        { token: 'type.identifier', foreground: '04383c' },
      ],
      colors: {},
    });
    monaco.editor.defineTheme('sebook-dark', {
      base: 'vs-dark', inherit: true,
      rules: [
        // Plain text / identifiers / operators: pure white. Against #08090c
        // background that's a 19.6:1 contrast — well past WCAG-AAA.
        { token: '', foreground: 'ffffff' },
        // Override the common vs-dark token colors with high-saturation,
        // high-luminance values so EVERY language (Python, JS, Java, C, …)
        // gets the bumped contrast — not just shell-sebook.
        { token: 'keyword',     foreground: '8ec5ff' },   // was #569cd6
        { token: 'comment',     foreground: 'a8d8a8' },   // was #6a9955
        { token: 'string',      foreground: 'ffb88c' },   // was #ce9178
        { token: 'number',      foreground: 'd4f0b0' },   // was #b5cea8
        { token: 'type',        foreground: '7eecd0' },   // was #4ec9b0
        { token: 'function',    foreground: 'fff0a0' },
        { token: 'variable',    foreground: 'ffffff' },
        { token: 'identifier',  foreground: 'ffffff' },
        { token: 'delimiter',   foreground: 'd0d0d0' },
        { token: 'operator',    foreground: 'd0d0d0' },
        { token: 'constant',    foreground: 'c8b0ff' },
        { token: 'tag',         foreground: '8ec5ff' },
        { token: 'attribute',   foreground: 'd4f0b0' },
        // Custom shell-sebook tokens.
        { token: 'keyword.shell-sebook',        foreground: '8ec5ff' },
        { token: 'command.shell-sebook',        foreground: '7eecd0' },
        { token: 'variable.shell-sebook',       foreground: 'd4eaff' },
        { token: 'attribute.name.shell-sebook', foreground: 'ff8e8e' },
        { token: 'string.shell-sebook',         foreground: 'ffb88c' },
        { token: 'comment.shell-sebook',        foreground: 'a8d8a8' },
        { token: 'string.fstring.delimiter',    foreground: '8ec5ff' },
        { token: 'atom',                        foreground: 'ffb88c' },
        // JSX
        { token: 'tag.jsx',                     foreground: '8ec5ff' },
        { token: 'type.identifier.tag.jsx',     foreground: '7eecd0' },
        { token: 'delimiter.tag.jsx',           foreground: 'b5b5b5' },
        { token: 'attribute.name.jsx',          foreground: 'd4eaff' },
        { token: 'attribute.value.jsx',         foreground: 'ffb88c' },
        // Makefile automatic vars ($@ $< $^) and built-in functions ($(shell), $(wildcard)).
        { token: 'variable.predefined',         foreground: 'c8b0ff', fontStyle: 'bold' },
        { token: 'support.function',            foreground: 'fff0a0' },
      ],
      colors: {
        // Near-true-black background. Pushed all the way down to #050608 so
        // the new pure-white foreground reads at near-max contrast (~20.4:1).
        'editor.background':                    '#050608',
        'editor.foreground':                    '#ffffff',
        // Gutter / line numbers — visible against the darker background.
        'editorLineNumber.foreground':          '#8a8d96',
        'editorLineNumber.activeForeground':    '#ffffff',
        'editorIndentGuide.background':         '#1c1d22',
        'editorIndentGuide.activeBackground':   '#3e404a',
        // Selection bumped to a slightly brighter blue so it pops on near-black.
        'editor.selectionBackground':           '#3a5a8c',
        'editor.inactiveSelectionBackground':   '#2c3e5e',
        'editor.lineHighlightBackground':       '#0d0e13',
        'editor.lineHighlightBorder':           '#0d0e13',
        'editorCursor.foreground':              '#ffffff',
        // Bracket pair colorization stays distinct against pure black.
        'editorBracketHighlight.foreground1':   '#ffe066',
        'editorBracketHighlight.foreground2':   '#ff8c66',
        'editorBracketHighlight.foreground3':   '#a78bfa',
        // Find/replace match highlight visible without washing out.
        'editor.findMatchBackground':           '#5e4a18',
        'editor.findMatchHighlightBackground':  '#3a2e10',
      },
    });
  };

  // ---------------------------------------------------------------------------
  // Terminal (xterm.js) — v86 + webcontainer only
  // ---------------------------------------------------------------------------
  var THEMES = {
    dark: {
      monaco: 'sebook-dark',
      xterm: {
        background: '#1e1e1e', foreground: '#d4d4d4', cursor: '#d4d4d4', selectionBackground: '#264f78',
        black: '#1e1e1e', red: '#f44747', green: '#6a9955', yellow: '#d7ba7d', blue: '#569cd6',
        magenta: '#c586c0', cyan: '#4ec9b0', white: '#d4d4d4',
        brightBlack: '#808080', brightRed: '#f44747', brightGreen: '#b5cea8',
        brightYellow: '#d7ba7d', brightBlue: '#9cdcfe', brightMagenta: '#c586c0',
        brightCyan: '#4fc1ff', brightWhite: '#e6e6e6'
      }
    },
    light: {
      monaco: 'sebook-light',
      xterm: {
        background: '#ffffff', foreground: '#383a42', cursor: '#383a42', selectionBackground: '#add6ff',
        black: '#383a42', red: '#e45649', green: '#50a14f', yellow: '#986801', blue: '#4078f2',
        magenta: '#a626a4', cyan: '#0184bc', white: '#fafafa',
        brightBlack: '#4f525e', brightRed: '#e06c75', brightGreen: '#98c379',
        brightYellow: '#e5c07b', brightBlue: '#61afef', brightMagenta: '#c678dd',
        brightCyan: '#56b6c2', brightWhite: '#ffffff'
      }
    },
  };

  TutorialCode.prototype._isDarkMode = function () {
    return document.documentElement.classList.contains('dark-mode');
  };

  TutorialCode.prototype._applyTheme = function (isDark) {
    var theme = isDark ? THEMES.dark : THEMES.light;
    if (this.editor || this._smalltalkBrowser || this._smalltalkInspector) monaco.editor.setTheme(theme.monaco);
    if (this.term) {
      if (typeof this.term.setOption === 'function') this.term.setOption('theme', theme.xterm);
      else this.term.options.theme = theme.xterm;
    }
    if (this.gitTerm) {
      if (typeof this.gitTerm.setOption === 'function') this.gitTerm.setOption('theme', theme.xterm);
      else this.gitTerm.options.theme = theme.xterm;
    }
  };

  // xterm 4's textarea-paste path drops Ctrl+V on Windows; route through the async clipboard API instead.
  TutorialCode.prototype._handleClipboardPasteShortcut = function (term, ev) {
    if (!term || !ev || ev.type !== 'keydown') return false;
    if (!ev.ctrlKey || ev.metaKey || ev.altKey) return false;
    if (ev.key !== 'v' && ev.key !== 'V') return false;
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      return false;
    }
    navigator.clipboard.readText().then(function (text) {
      if (!text) return;
      if (typeof term.paste === 'function') {
        try { term.paste(text); return; } catch (e) { }
      }
      if (term._coreService && typeof term._coreService.triggerDataEvent === 'function') {
        try { term._coreService.triggerDataEvent(text, true); } catch (e) { }
      }
    }).catch(function () { });
    ev.preventDefault();
    return true;
  };

  TutorialCode.prototype._initTerminal = function () {
    var self = this;
    var isDark = this._isDarkMode();
    var TermClass = window.Terminal;
    this.term = new TermClass({
      cursorBlink: true,
      fontSize: this.config.fontSize,
      fontFamily: "'Fira Code', 'Cascadia Code', Menlo, monospace",
      theme: isDark ? THEMES.dark.xterm : THEMES.light.xterm,
      scrollback: 5000,
      convertEol: true,
    });
    var FitAddonClass = (window.FitAddon && window.FitAddon.FitAddon)
      ? window.FitAddon.FitAddon : window.FitAddon;
    this.fitAddon = new FitAddonClass();
    this.term.loadAddon(this.fitAddon);
    this.term.open(this.terminalContainerEl);
    this.term.focus();
    var focusTerminal = function () {
      requestAnimationFrame(function () {
        if (self.term && typeof self.term.focus === 'function') {
          try { self.term.focus(); } catch (e) { }
        }
      });
    };
    if (this.terminalContainerEl) {
      this.terminalContainerEl.addEventListener('pointerdown', focusTerminal);
      this.terminalContainerEl.addEventListener('click', focusTerminal);
    }
    var terminalPanel = this.root && this.root.querySelector('.tvm-terminal-panel');
    if (terminalPanel) {
      terminalPanel.addEventListener('pointerdown', function (event) {
        if (event.target && event.target.closest &&
            event.target.closest('button, a, input, select, textarea')) return;
        focusTerminal();
      });
    }
    if (typeof this.term.attachCustomKeyEventHandler === 'function') {
      this.term.attachCustomKeyEventHandler(function (ev) {
        if (self._handleClipboardPasteShortcut(self.term, ev)) return false;
        return true;
      });
    }
    // Sync terminal size to the backend whenever xterm reports a resize
    this.term.onResize(function (size) {
      self._syncTerminalSize(size.cols, size.rows);
    });
    setTimeout(function () { self.fitAddon.fit(); }, 100);
    if (window.ResizeObserver) {
      var t; var ro = new ResizeObserver(function () {
        clearTimeout(t); t = setTimeout(function () {
          if (self.fitAddon) { try { self.fitAddon.fit(); } catch (e) { } }
        }, 50);
      });
      ro.observe(this.terminalContainerEl);
    }
  };

  // Send terminal dimensions to the active backend so readline/bash wrap correctly.
  TutorialCode.prototype._syncTerminalSize = function (cols, rows) {
    // Skip if dimensions haven't changed
    if (this._lastStty && this._lastStty.cols === cols && this._lastStty.rows === rows) return;
    this._lastStty = { cols: cols, rows: rows };
    var backend = this.config.backend;
    if (backend === 'v86') {
      if (this.emulator && this.booted) {
        this._runSilent('stty cols ' + cols + ' rows ' + rows).catch(function () {
          // Terminal readiness owns recovery; resizing must not bypass it.
        });
      } else {
        // Store so _setupFilesystem can apply it after boot
        this._pendingStty = { cols: cols, rows: rows };
      }
    } else if (backend === 'webcontainer') {
      if (this._shellProcess && typeof this._shellProcess.resize === 'function') {
        try { this._shellProcess.resize({ cols: cols, rows: rows }); } catch (e) { }
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Backend Initialisation — routes to v86 / pyodide / webcontainer
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._initBackend = function (backendOverride, setupCommandsOverride, loadingOptions) {
    var backend = normalizeBackendName(backendOverride || this.config.backend);
    if (WORKER_BACKENDS[backend]) this._workerBackend = backend;
    if (backend === 'v86') return this._initV86(setupCommandsOverride, loadingOptions);
    if (backend === 'pyodide') return this._initPyodide(setupCommandsOverride, loadingOptions);
    if (backend === 'webcontainer') {
      var self = this;
      const initialization = this._initWebContainer(setupCommandsOverride, loadingOptions);
      const generation = this._webcontainerGeneration;
      return initialization.catch(function (err) {
        // A cancelled initialization no longer owns the runtime. In particular,
        // it must not dispose a replacement or revive a destroyed tutorial.
        if (self._destroyed || self._webcontainerGeneration !== generation ||
            (err && err.reason === 'terminated')) throw err;
        const disposal = self._disposeWebContainerRuntime();
        const disposedGeneration = self._webcontainerGeneration;
        return disposal.then(function () {
          if (self._destroyed || self._webcontainerGeneration !== disposedGeneration) {
            throw webContainerCancellationError();
          }
          // An authored setup command is part of the tutorial contract. Falling
          // back to the browser shim would silently skip that contract, so only
          // dependency/boot failures are eligible for fallback.
          if (err && err.webContainerSetupFailure) throw err;

          self._webcontainerUnavailableReason =
            err && (err.message || String(err)) || 'unknown error';
          console.warn('[TutorialCode] WebContainer unavailable; falling back to browser backend:', err);
          if (!backendOverride) {
            self.config.backend = 'browser';
            self.config.useTerminal = false;
          }
          self._showLoading(
            'WebContainer unavailable — using browser Node sandbox…',
            loadingOptions
          );
          return self._initBrowserBackend();
        });
      });
    }
    if (backend === 'react') return this._initReactBackend();
    if (backend === 'browser') return this._initBrowserBackend();
    if (backend === 'sql') return this._initSQL();
    if (backend === 'prolog') return this._initProlog();
    if (backend === 'java') return this._initJava();
    if (backend === 'cpp') return this._initCPP(setupCommandsOverride, loadingOptions);
    if (backend === 'haskell') return this._initHaskell();
    if (backend === 'smalltalk') return this._initSmalltalk();
    if (backend === 'compiler') return this._initCompiler();
    if (backend === 'tla') return this._initTLA();
    if (backend === 'aadl') return this._initAADL();
    if (backend === 'c4') return this._initC4();
    if (backend === 'none') return this._initNoRuntime();
    if (backend === 'shell-pipeline') return this._initShellPipeline();
    return Promise.reject(new Error('Unknown backend: ' + backend));
  };

  // `backend: none`: a workspace without a runtime, for steps that show
  // diagrams or read-only files (design reviews). Nothing boots.
  TutorialCode.prototype._initNoRuntime = function () {
    if (this.setupCommands.length) return Promise.reject(new Error('A tutorial without a runtime cannot run setup_commands.'));
    this.booted = true;
    return Promise.resolve();
  };

  // Compiler files stay in Monaco; each request uses a disposable worker.
  TutorialCode.prototype._initCompiler = function () {
    if (this.setupCommands.length) return Promise.reject(new Error('Compiler labs use files, not setup_commands.'));
    this._compilerResultHost = this.root.querySelector('.compiler-tutorial-results');
    this._compilerRulesEditor = new window.CompilerTutorialEditor(
      this.root.querySelector('.compiler-tutorial-rules'), this.editorContainerEl
    );
    this._compilerSourceEditor = new window.CompilerTutorialSource(this.root.querySelector('.compiler-tutorial-source textarea'));
    const actions = this.root.querySelector('.compiler-tutorial-actions');
    this.root.querySelectorAll('.tvm-run-btn, .tvm-stop-btn, .tvm-clear-btn').forEach(button => actions.append(button));
    this.root.querySelector('.tvm-run-btn').setAttribute('data-original-title', 'Parse the source using the current tokenizer and grammar');
    const outputTitle = this.root.querySelector('.tvm-output-header > span');
    if (outputTitle) outputTitle.textContent = 'Syntax trees';
    this._compilerAdapter = new window.CompilerTutorial.Adapter({
      getFile: path => this.editorModels[path] && this.editorModels[path].model.getValue(),
      client: new window.CompilerLabClient(),
    });
    this.booted = true;
    return Promise.resolve();
  };

  TutorialCode.prototype._runCompiler = async function (run) {
    this._clearOutput();
    const loadSequence = this._stepLoadSequence;
    const { config, result } = await this._compilerAdapter.run(run.step);
    if (this._destroyed || this.currentStep !== run.stepIndex || this._stepLoadSequence !== loadSequence) return false;
    if (!this._compilerAdapter.isCurrent(run.step, config)) {
      this._appendOutput('Files changed during parsing. Run again to visualize the current files.\n', 'info');
      return false;
    }
    if (!result.cancelled) window.CompilerLabView.render(this._compilerResultHost, result, { focus: run.step.compiler_focus });
    return result.ok;
  };

  TutorialCode.prototype._runTestsCompiler = async function (run) {
    const step = this.steps[run.stepIndex];
    const tests = step.tests;
    const loadSequence = this._stepLoadSequence;
    this._clearOutput();
    this._showTestPanel('<div class="tvm-test-running">Checking compiler rules…</div>');
    this._setRunTransactionControls('running', 'Checking…');
    let results = new Array(tests.length).fill(null);
    try {
      const checked = await this._compilerAdapter.check(step, tests);
      if (this._stepLoadSequence === loadSequence && this._compilerAdapter.isCurrent(step, checked.config)) {
        results = checked.results;
        checked.diagnostics.forEach((diagnostic, index) => {
          if (results[index] === false && diagnostic) this._appendOutput(tests[index].description + ': ' + diagnostic + '\n', 'err');
        });
      } else if (this.currentStep === run.stepIndex && !this._destroyed) {
        this._appendOutput('Files changed during the checks. Test again to check the current files.\n', 'info');
      }
    } catch (error) {
      if (this.currentStep === run.stepIndex && !this._destroyed) this._appendOutput(error.message + '\n', 'err');
    } finally {
      if (!this._destroyed) {
        this._renderTestResults(tests, results, run);
        if (!this._activeRunTransaction) this._setRunTransactionControls('idle');
      }
    }
  };

  // One live Workspace backs Run, Browser and terminal. FreshRunner isolates checks.
  TutorialCode.prototype._initSmalltalk = function () {
    var self = this;
    if (self._destroyed) return Promise.reject(new Error('Tutorial was destroyed'));
    self._showLoading('Loading verified Smalltalk image…');
    self._smalltalkInitController = new AbortController();
    return window.SEBookSmalltalk.TutorialAdapter.create({ signal: self._smalltalkInitController.signal, onEvent: function (event) {
      if (self._destroyed) return;
      if (event.type === 'program') self._invalidateSmalltalkCredit();
      if (event.type === 'program' || event.type === 'drafts') self._autoSaveProgress();
      if (event.type === 'progressWarning') self._smalltalkProgressWarnings = event.detail.warnings;
      if (event.type === 'recoveryFailed') {
        var message = 'Session recovery failed: ' + event.detail.message + '. Select Restart session to retry.';
        if (self._smalltalkLayout) self._smalltalkLayout.showOutput();
        self._appendOutput(message + '\n', 'err');
        self._smalltalkRecoveryStatus.textContent = message;
      }
      if (event.type === 'runtime' && event.detail.type === 'recovered' && self._smalltalkRecoveryStatus) self._smalltalkRecoveryStatus.textContent = '';
      if (event.type === 'runtime' && event.detail.type === 'output' && self._activeRunTransaction) {
        self._appendOutput(event.detail.payload.text, event.detail.payload.stream === 'stderr' ? 'err' : 'out');
      }
    } }).then(function (adapter) {
      if (self._destroyed) { adapter.dispose(); throw new Error('Tutorial was destroyed'); }
      self._smalltalkAdapter = adapter;
      self.booted = true;
    });
  };
  TutorialCode.prototype._disposeSmalltalkViews = function () {
    if (this._popoutManager) this._popoutManager.disconnectSmalltalk();
    if (this._smalltalkBrowser) this._smalltalkBrowser.dispose();
    if (this._smalltalkInspector) this._smalltalkInspector.dispose();
    this._smalltalkBrowser = null; this._smalltalkInspector = null;
  };
  TutorialCode.prototype._mountSmalltalkViews = function (workspace, step) {
    var self = this;
    self._disposeSmalltalkViews();
    self.editorContainerEl.replaceChildren();
    self.editorContainerEl.classList.add('smalltalk-tutorial-workspace');
    var browserRoot = document.createElement('section');
    var inspectorRoot = document.createElement('section');
    self.editorContainerEl.append(browserRoot);
    self.outputPanel.classList.add('smalltalk-tutorial-output');
    if (!self._smalltalkProgressStatus) {
      self._smalltalkProgressStatus = document.createElement('div');
      self._smalltalkProgressStatus.className = 'sr-only';
      self._smalltalkProgressStatus.setAttribute('role', 'alert');
      self._smalltalkProgressStatus.setAttribute('aria-label', 'Smalltalk progress restoration');
      self.outputPanel.append(self._smalltalkProgressStatus);
    }
    self._smalltalkProgressStatus.textContent = '';
    if (self._smalltalkProgressWarnings && self._smalltalkProgressWarnings.length) {
      var warning = self._smalltalkProgressWarnings.join('\n');
      self._appendOutput(warning + '\n', 'err');
      self._smalltalkProgressStatus.textContent = warning;
    }
    if (!self._smalltalkRecoveryStatus) {
      self._smalltalkRecoveryStatus = document.createElement('div');
      self._smalltalkRecoveryStatus.className = 'sr-only';
      self._smalltalkRecoveryStatus.setAttribute('role', 'alert');
      self._smalltalkRecoveryStatus.setAttribute('aria-label', 'Smalltalk session recovery');
      self._smalltalkRecoveryStatus.setAttribute('aria-atomic', 'true');
      self.outputPanel.append(self._smalltalkRecoveryStatus);
    }
    if (!self._smalltalkInspectorRoot) { self._smalltalkInspectorRoot = inspectorRoot; self.outputPanel.append(inspectorRoot); }
    else inspectorRoot = self._smalltalkInspectorRoot;
    inspectorRoot.replaceChildren();
    if (!self._smalltalkLayout) self._smalltalkLayout = window.SEBookSmalltalk.Layout.mount({ root: self.root, outputPanel: self.outputPanel });
    function createEditor(options) {
      var opts = self._monacoEditorOptions();
      opts.value = options.value || ''; opts.language = options.language || 'smalltalk';
      opts.ariaLabel = options.ariaLabel + '. ' + opts.ariaLabel;
      var style = getComputedStyle(options.element);
      var inheritedFontSize = parseFloat(style.fontSize) || 16;
      opts.fontSize = Math.max(16, self.config.fontSize, inheritedFontSize);
      // Monaco otherwise chooses different row heights from the browser's OS.
      opts.lineHeight = Math.round(parseFloat(style.lineHeight) * opts.fontSize / inheritedFontSize) || 0;
      var editor = monaco.editor.create(options.element, opts);
      window.SebookMonacoFocusExit.attach(editor);
      var settingValue = false;
      var changes = editor.onDidChangeModelContent(function () { if (!settingValue && options.onChange) options.onChange(editor.getValue()); });
      return {
        focus: function () { editor.focus(); },
        getValue: function () { return editor.getValue(); },
        setValue: function (value) { settingValue = true; try { editor.setValue(value); } finally { settingValue = false; } },
        getSelection: function () {
          var selection = editor.getSelection(); var model = editor.getModel();
          return { start: model.getOffsetAt(selection.getStartPosition()), end: model.getOffsetAt(selection.getEndPosition()) };
        },
        dispose: function () { changes.dispose(); var model = editor.getModel(); editor.dispose(); if (model) model.dispose(); },
      };
    }
    self._smalltalkBrowser = window.SEBookSmalltalk.Browser.mount({ root: browserRoot, workspace: workspace, createEditor: createEditor, compact: true, lessonTarget: step.smalltalk_target, focusControl: self._smalltalkLayout.focusControl, refactorings: window.SEBookSmalltalk.FEATURES.refactorings ? window.SEBookSmalltalk.Refactorings.create(workspace) : null,
      onDetach: function (target) { if (self._popoutManager) self._popoutManager.detachPane('smalltalk', { target: target }); },
      onDetachFile: function (path) { if (self._popoutManager) self._popoutManager.detachFile(path, { language: 'smalltalk' }); },
    });
    self._smalltalkInspector = window.SEBookSmalltalk.Inspector.mount({ root: inspectorRoot, workspace: workspace, createEditor: createEditor, compact: true, onInspect: self._smalltalkLayout.revealDetails });
    return Promise.resolve(self._smalltalkBrowser.ready).then(function () {
      if (step.smalltalk_target) return self._smalltalkBrowser.navigate(step.smalltalk_target);
    });
  };
  TutorialCode.prototype._invalidateSmalltalkCredit = function () {
    this._stepsPassed.delete(this.currentStep);
    this._testResults = [];
    var panel = this.stepContentEl && this.stepContentEl.querySelector('.tvm-test-panel');
    if (panel) panel.replaceChildren();
    this._renderStepNav();
  };
  TutorialCode.prototype._runSmalltalk = function (run) {
    var self = this;
    return Promise.resolve(this._stepSetupPromise).then(function () {
      if (self.currentStep !== run.stepIndex || self._destroyed) return false;
      self._smalltalkLayout.showOutput();
      self._clearOutput();
      var workspace = self._smalltalkAdapter.getWorkspace();
      if (!run.acceptDrafts && self._smalltalkAdapter.workspace.getDrafts().length) self._appendOutput('Draft changes excluded; Run uses accepted source.\n', 'info');
      return self._smalltalkAdapter.run({ acceptDrafts: run.acceptDrafts }).then(function (result) {
        var value = result.result && result.result.value;
        // This output is text-only; the terminal owns its separately inspectable
        // results. Release this receipt even when navigation discards its text.
        var release = value && value.handle ? workspace.releaseHandles([value.handle]).catch(function (error) {
          if (!self._destroyed && self._smalltalkAdapter.getWorkspace() === workspace) throw error;
        }) : Promise.resolve();
        return release.then(function () {
          if (self.currentStep !== run.stepIndex || self._destroyed) return false;
          self._appendOutput(value ? 'Result: ' + value.text + '\n' : 'Program loaded successfully; no run_command configured.\n', 'out');
          return true;
        });
      });
    });
  };
  TutorialCode.prototype._replaceSmalltalkFiles = function (files) {
    var self = this;
    var step = this.steps[this.currentStep];
    return Promise.resolve(self._stepSetupPromise).then(function () { return self._smalltalkAdapter.replaceFiles(files); }).then(function () {
      self._invalidateSmalltalkCredit();
      return self._mountSmalltalkViews(self._smalltalkAdapter.workspace, step);
    }).catch(function (error) {
      if (self._smalltalkLayout) self._smalltalkLayout.showOutput();
      self._appendOutput('Acceptance failed: ' + error.message + '\n', 'err');
    });
  };
  TutorialCode.prototype._runTestsSmalltalk = function (run) {
    var self = this;
    var tests = this.steps[run.stepIndex].tests;
    run.smalltalkProgram = null;
    run.smalltalkLoad = this._stepLoadSequence;
    this._setRunTransactionControls('running', 'Checking…');
    Promise.resolve(this._stepSetupPromise).then(function () {
      if (run.smalltalkStopped) throw window.SEBookSmalltalk.runtimeError('CANCELLED', 'Checks stopped');
      if (self.currentStep !== run.stepIndex || self._stepLoadSequence !== run.smalltalkLoad) throw new Error('Step changed');
      run.smalltalkProgram = self._smalltalkAdapter.getProgram();
      run.smalltalkEpoch = self._smalltalkAdapter.programEpoch;
      var drafts = self._smalltalkAdapter.workspace.getDrafts().length;
      run.smalltalkNotice = 'Accepted source (revision ' + run.smalltalkProgram.revision + '). Each check uses an independent image. ' +
        (drafts ? drafts + (drafts === 1 ? ' draft excluded. ' : ' drafts excluded. ') + 'Use Review drafts to inspect unaccepted edits.' : 'No drafts excluded.');
      self._showTestPanel(self._smalltalkCheckPanel(run, '<p role="status" aria-label="Smalltalk check progress">Preparing checks…</p>'));
      return self._smalltalkAdapter.runTests(tests, { program: run.smalltalkProgram, onProgress: function (event) {
        if (run.silent || event.phase !== 'running' || self._activeTestRun !== run || self.currentStep !== run.stepIndex || self._smalltalkChecksStale(run)) return;
        var status = self.stepContentEl.querySelector('[aria-label="Smalltalk check progress"]');
        if (status) status.textContent = 'Checking ' + (event.index + 1) + ' of ' + event.total + ': ' + tests[event.index].description;
      } });
    }).then(function (result) {
      run.smalltalkResults = result.results;
      self._renderTestResults(tests, result.results.map(function (item) { return item.passed; }), run);
    }, function (error) {
      run.smalltalkFailure = run.smalltalkStopped || error.code === 'CANCELLED'
        ? 'Checks stopped. No completion credit awarded.'
        : 'Checks could not finish: ' + error.message + '. No completion credit awarded.';
      self._renderTestResults(tests, new Array(tests.length).fill(null), run);
    }).finally(function () {
      if (!self._activeRunTransaction && !self._destroyed) self._setRunTransactionControls('idle');
      if (run.smalltalkRestoreFocus && !self._destroyed && self.currentStep === run.stepIndex) {
        var button = self.stepControlsEl.querySelector('.tvm-btn-test');
        if (button) button.focus();
      }
    });
  };
  TutorialCode.prototype._smalltalkChecksStale = function (run) {
    return this._destroyed || this._stepLoadSequence !== run.smalltalkLoad ||
      (run.smalltalkProgram && (this._smalltalkAdapter.programEpoch !== run.smalltalkEpoch ||
        this._smalltalkAdapter.getProgram().revision !== run.smalltalkProgram.revision ||
        this._smalltalkAdapter.getProgram().stepKey !== run.smalltalkProgram.stepKey));
  };
  TutorialCode.prototype._smalltalkCheckPanel = function (run, content) {
    return '<section role="region" aria-label="Smalltalk check results">' +
      (run.smalltalkNotice ? '<p class="smalltalk-check-notice">' + this._escapeHtml(run.smalltalkNotice) + '</p>' : '') + content + '</section>';
  };
  TutorialCode.prototype._smalltalkCheckDetails = function (results) {
    return results.map(function (result) {
      if (result.error) return 'Check error (' + result.error.code + '): ' + result.error.message;
      var value = result.value;
      if (value && typeof value.booleanValue === 'boolean') return value.booleanValue ? 'Returned true.' : 'Returned false; the described behavior is not satisfied.';
      return 'Returned ' + (value ? value.text + ' (' + value.className + ')' : 'no value') + '; expected Boolean true.';
    });
  };

  // ---- v86 backend ----------------------------------------------------------
  TutorialCode.prototype._loadSnapshot = function () {
    if (!this.config.useSnapshot) return Promise.resolve(null);
    if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
    var self = this;
    var url = this.config.vmPath + '/' + this.config.snapshotName;
    return fetch(url).then(function (r) {
      if (!r.ok) return null;
      self._vmSnapshotAssetId = responseValidatorId(r);
      var stream = r.body.pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).arrayBuffer();
    }).then(function (buf) {
      // Feed v86 the ArrayBuffer directly. A blob URL makes v86 fetch the
      // already-decompressed state a second time, adding avoidable copy/IO
      // overhead on the startup path.
      return buf || null;
    }).catch(function () { return null; });
  };

  TutorialCode.prototype._initV86 = function (setupCommandsOverride, loadingOptions) {
    var self = this;
    // Mixed-backend tutorials only reach a v86 step partway through, so
    // libv86.js is not preloaded by _loadDependencies for them.
    var libPromise = window.V86
      ? Promise.resolve()
      : loadScript(this.config.v86Path + '/libv86.js');
    this._showLoading('Booting Linux \u2014 this may take a few seconds\u2026', loadingOptions);
    return libPromise.then(function () {
      return self._loadSnapshot();
    }).then(function (snapshotBuffer) {
      self._usingSnapshot = !!snapshotBuffer;
      if (snapshotBuffer) {
        self._showLoading('Restoring VM snapshot\u2026', loadingOptions);
      }
      return new Promise(function (resolve, reject) {
      try {
        var v86Config = {
          wasm_path: self.config.v86Path + '/v86.wasm',
          memory_size: self.config.memoryMB * 1024 * 1024,
          vga_memory_size: 2 * 1024 * 1024,
          bios: { url: self.config.v86Path + '/seabios.bin' },
          vga_bios: { url: self.config.v86Path + '/vgabios.bin' },
          cmdline: 'console=ttyS0 rw quiet',
          autostart: true, disable_keyboard: true,
          disable_mouse: true, disable_speaker: true, screen_dummy: true,
          virtio_console: true,
          filesystem: {},
        };
        if (snapshotBuffer) {
          // Snapshot already contains the kernel + extracted initrd in RAM,
          // so skip the bzImage + rootfs.cpio.gz fetches (~44 MB saved).
          v86Config.initial_state = { buffer: snapshotBuffer };
        } else {
          v86Config.bzimage = { url: self.config.vmPath + '/bzImage' };
          v86Config.initrd  = { url: self.config.vmPath + '/rootfs.cpio.gz' };
        }
        self.emulator = new V86(v86Config);
        if (self._initRPCChannel) self._initRPCChannel();

        // xterm ↔ serial
        self.term.onData(function (data) {
          if (!self._canAcceptTerminalInput()) {
            self._handleTerminalInputBeforeReady();
            return;
          }
          self.emulator.serial0_send(data);
          if (data === '\r' || data === '\n') {
            var m = self._inputLine.match(/chmod\s+\+x\s+(\S+)/);
            if (m) self._executableFiles.add(m[1].replace(/^\.\//, '').replace(/^\/tutorial\//, ''));
            self._inputLine = '';
          } else if (data === '\x7f' || data === '\b') {
            self._inputLine = self._inputLine.slice(0, -1);
          } else { self._inputLine += data; }
        });

        self._muteCount = 1;  // mute all output until _setupFilesystem clears and unmutes
        self.emulator.add_listener('serial0-output-byte', function (byte) {
          var ch = String.fromCharCode(byte);
          var serialMuted = self._muteCount > 0 ||
            (self._silentListeners && self._silentListeners.length > 0);
          if (!serialMuted) {
            if (self._visFilterMarker) {
              // Buffer all bytes until the marker appears somewhere in the stream.
              // Using indexOf lets us find the marker regardless of where it sits
              // in the line (e.g. "git init myproject #__VIS_xxx").
              self._visFilterBuf += ch;
              var mi = self._visFilterBuf.indexOf(self._visFilterMarker);
              if (mi !== -1) {
                // Write everything before the marker, suppress the marker itself
                if (mi > 0) self.term.write(self._visFilterBuf.slice(0, mi));
                self._visFilterBuf = '';
                self._visFilterMarker = null;
              }
              // else: keep buffering
            } else {
              self.term.write(ch);
            }
          }
          if (self._testListening) { self._testBuffer += ch; self._parseTestOutput(); }
          // On every shell prompt: refresh open editor files and (if visible) the git graph.
          if (!serialMuted) {
            self._promptDetectBuf = (self._promptDetectBuf || '') + ch;
            if (self._promptDetectBuf.length > 40) {
              self._promptDetectBuf = self._promptDetectBuf.slice(-40);
            }
            if (/[#$] $/.test(self._promptDetectBuf)) {
              self._promptDetectBuf = '';
              self._pollWatchedFiles();
              if (self._currentView === 'git_graph') {
                self._maybeAutoRefreshGitGraph();
              }
              if (self.makeDagPath) {
                if (self._currentView === 'make_dag') {
                  self._maybeAutoRefreshMakeDag();
                }
              }
              // Git gutter: any user command may have moved HEAD (commit /
              // checkout / reset) or changed the working tree (checkout / mv
              // / external editor). Schedule a debounced refresh so we don't
              // spam the silent-command queue when the user types many
              // commands in quick succession.
              //
              // Skip while a refresh is already in flight — each gutter refresh
              // queues N silent commands (one per open file), and every silent
              // command's marker-detected unmute leaves a fresh prompt visible
              // to this listener. Without the guard, that prompt schedules
              // another refresh in 250ms, which schedules another, forever.
              // Mirrors the !_gitGraphRefreshing check just above.
              if (self.config.enableGitGutter && !self._gitGutterRefreshing && !self._isBackgroundSyncPaused()) {
                clearTimeout(self._gitGutterPromptTimer);
                self._gitGutterPromptTimer = setTimeout(function () {
                  self._refreshAllGitGutters();
                }, 250);
              }
            }
          }
        });

        var bootOutput = '', promptDetected = false;
        function onBoot(byte) {
          bootOutput += String.fromCharCode(byte);
          if (!promptDetected && (bootOutput.includes('$ ') || bootOutput.includes('# ') || bootOutput.includes(':~'))) {
            promptDetected = true; self.booted = true;
            self.emulator.remove_listener('serial0-output-byte', onBoot);
            self._setupFilesystem(setupCommandsOverride).then(resolve, reject);
          }
        }
        self.emulator.add_listener('serial0-output-byte', onBoot);

        // After snapshot restore, the shell is already running and won't
        // re-emit boot output. Nudge with a newline so onBoot can detect
        // the fresh prompt the shell prints in response.
        if (snapshotBuffer) {
          setTimeout(function () {
            if (!promptDetected) self.emulator.serial0_send('\n');
          }, 500);
        }

        setTimeout(function () {
          if (!promptDetected) {
            self.emulator.remove_listener('serial0-output-byte', onBoot);
            self.booted = true;
            console.warn('TutorialCode: boot prompt not detected, continuing anyway.');
            self._setupFilesystem(setupCommandsOverride).then(resolve, reject);
          }
        }, 30000);
      } catch (err) { reject(err); }
      });
    });
  };

  TutorialCode.prototype._setupFilesystem = function (setupCommandsOverride) {
    var self = this;
    if (self._usingSnapshot) {
      self._showLoading('Preparing tutorial\u2026');
    }
    // Sync terminal dimensions so bash/readline wraps at the correct column
    var cols = (this._pendingStty && this._pendingStty.cols) || (this.term && this.term.cols) || 80;
    var rows = (this._pendingStty && this._pendingStty.rows) || (this.term && this.term.rows) || 24;
    this._pendingStty = null;
    this._lastStty = { cols: cols, rows: rows };
    // Batch all init commands into a single _runSilent call so there is only
    // one marker/prompt detection cycle regardless of how many setup commands
    // there are.  Once the shell confirms they have all completed, clear the
    // terminal immediately via xterm so the user always starts with a clean slate.
    // HISTIGNORE pattern matches the marker suffix that every _runSilent /
    // _runVisible call appends (e.g. " #__SIL_a1b2c3d4"), so bash skips those
    // operations at history-insert time. The silent transport keeps even a
    // multiline script on one physical input line, covered by this marker.
    var histIgnore = "'*#__SIL_*:*#__VIS_*'";
    // User-command-listener PROMPT_COMMAND hook. Baked into the boot init so
    // it's captured by the post-boot snapshot used for "commands" resets.
    // Stays idle — the function returns immediately — until a step sets
    // $__USER_CMD_LISTENER via _updateUserCmdListener, so tutorials that
    // don't use this feature pay nothing. HISTIGNORE above excludes every
    // _runSilent / _runVisible call (they carry a #__SIL_* marker), so
    // `history 1` always returns the last USER-typed command.
    var userCmdHook =
      '__USER_CMD_LISTENER=""; __LAST_HISTCMD=""; ' +
      '__record_user_cmd() { ' +
        '[ -z "$__USER_CMD_LISTENER" ] && return; ' +
        'local h num cmd; ' +
        'h=$(HISTTIMEFORMAT= history 1) || return; ' +
        'num=$(printf "%s" "$h" | sed -n "s/^[[:space:]]*\\([0-9][0-9]*\\).*/\\1/p"); ' +
        'cmd=$(printf "%s" "$h" | sed "s/^[[:space:]]*[0-9][0-9]*[[:space:]]*//"); ' +
        '[ -z "$cmd" ] && return; ' +
        '[ "$num" = "$__LAST_HISTCMD" ] && return; ' +
        '__LAST_HISTCMD="$num"; ' +
        'printf "%s\\n" "$cmd" | eval "$__USER_CMD_LISTENER"; ' +
      '}; ' +
      'case ";$PROMPT_COMMAND;" in *";__record_user_cmd;"*) ;; *) PROMPT_COMMAND="__record_user_cmd${PROMPT_COMMAND:+;$PROMPT_COMMAND}";; esac';
    // Mixed tutorials leave self.setupCommands empty and supply per-backend
    // commands through setup_commands_by_backend instead.
    var setupCommands = setupCommandsOverride || self.setupCommands || [];
    var setupBatch = setupCommands.join('\n');
    var startDir = self.gitGraphPath
      ? 'cd ' + shellQuote(self.gitGraphPath) + ' 2>/dev/null || cd /tutorial'
      : 'cd /tutorial';
    // v86 snapshots can carry an old or corrupt guest clock. Files injected
    // through the 9p bridge get host-clock mtimes, while tools running inside
    // the VM (compilers, touch, make) consult the guest clock. Keep both time
    // domains aligned before any tutorial setup or file-load work begins.
    var hostEpoch = Math.floor(Date.now() / 1000);
    var clockSync = 'date -u -s @' + hostEpoch + ' >/dev/null 2>&1 || ' +
      'date -s @' + hostEpoch + ' >/dev/null 2>&1 || true';
    var shellSession = [startDir,
                        'export LANG=C.UTF-8',
                        'export LESSCHARSET=utf-8',
                        'export HISTCONTROL=ignoreboth',
                        'export HISTIGNORE=' + histIgnore,
                        userCmdHook].join('\n');
    var initParts = [installShellProfile('00-session', shellSession),
                     clockSync,
                     'stty cols ' + cols + ' rows ' + rows];
    function runInteractiveInit(extraCommands) {
      var parts = initParts.slice();
      if (extraCommands && extraCommands.length) parts = parts.concat(extraCommands);
      return self._runSilent(parts.join('\n')).then(function () {
        return self._runSilent('history -c');
      });
    }
    function saveInitialState() {
      if (self.resetType === 'commands' && self.emulator && self.emulator.save_state) {
        return self.emulator.save_state().then(function (state) {
          self._initialVMState = state;
          self._storeCachedSnapshot('initial', 0, state);
        });
      }
      return Promise.resolve();
    }
    function installInitialShellHooks() {
      if (self.gitGraphPath) return self._installGitGraphPromptHook();
      return Promise.resolve();
    }
    var cachedInitial = Promise.resolve(false);
    if (self.resetType === 'commands' && self.emulator && self.emulator.restore_state) {
      cachedInitial = self._loadCachedSnapshot('initial', 0).then(function (state) {
        if (!state) return false;
        return self.emulator.restore_state(state).then(function () {
          self._initialVMState = state;
          self._resetSerialState('cached initial VM state');
          return runInteractiveInit()
            .then(installInitialShellHooks)
            .then(function () { return true; });
        }).catch(function () { return false; });
      });
    }
    // Stay muted after setup — _refreshPrompt will clear and unmute once
    // the full restore sequence (files + commands) has finished.
    return cachedInitial.then(function (restoredFromCache) {
      if (restoredFromCache) return Promise.resolve();
      var setupPromise = Promise.resolve(false);
      if (setupBatch && self.config.backend === 'v86') {
        setupPromise = self._probeRPCDaemon().then(function (avail) {
          if (!avail) return false;
          return self._runRPC(setupBatch, { timeout: 60000 }).then(
            function () { return true; },
            function () { return false; }
          );
        });
      }
      return setupPromise.then(function (setupRanOutOfBand) {
        return runInteractiveInit(setupRanOutOfBand ? [] : setupCommands);
      }).then(installInitialShellHooks).then(saveInitialState);
    });
  };

  // Clear the terminal, unmute output, then redraw the bash prompt.
  // Called once the full init + restore sequence is done.
  /**
   * Reset all JS-side serial/queue state after a VM restore_state().
   * The VM is back to its post-boot snapshot, so any in-flight _runSilent
   * listeners will never fire.  We must clear the queue, reset mute count,
   * and mark shell-level hooks (like the git-graph PROMPT_COMMAND) as
   * uninstalled since the shell no longer has them.
   */
  TutorialCode.prototype._resetSerialState = function () {
    var self = this;
    // Remove every in-flight _runSilent listener and its timer BEFORE
    // resetting muteCount. The VM state was restored so their markers will
    // never arrive; left alone their 30s timers would fire later and
    // decrement muteCount below zero, permanently muting the terminal (and
    // causing silent commands like the periodic stty to echo visibly).
    // We do NOT call entry.resolve() — the chained .then() callbacks
    // (e.g. _saveStepEntrySnapshot after a setup_commands batch) were
    // designed for the pre-restore VM and would do the wrong thing now.
    if (self._silentListeners && self._silentListeners.length > 0) {
      self._silentListeners.forEach(function (reg) {
        reg.cleaned = true;
        if (self.emulator && reg.onByte) {
          try { self.emulator.remove_listener('serial0-output-byte', reg.onByte); } catch (e) { }
        }
        if (reg.timer) clearTimeout(reg.timer);
      });
    }
    self._silentListeners = [];
    // Keep output muted until the restore sequence finishes. _refreshPrompt
    // will set this back to 0 and redraw the prompt exactly once.
    this._muteCount = 1;
    this._silentQueue = [];
    this._silentRunning = false;
    this._silentFailure = null;
    this._gitGraphHookInstalled = false;
    this._gitGraphHookMode = null;
    this._activeUserCmdListener = '';
    this._resetRPCState('VM restored');
    // Clear the in-flight refresh guard. An active _refreshGitGraph chain
    // was waiting on a _runSilent(dumpCmd) whose listener we just removed,
    // so its .then that would have cleared this flag will never fire —
    // without this, the reveal's _refreshGitGraph() returns early for up
    // to 10s (the safety timeout) and the graph never re-renders.
    this._gitGraphRefreshing = false;
    // _lastStty is a JS-side cache of the last stty dimensions pushed to the
    // VM. After restore_state the VM's actual stty is whatever was captured
    // in the snapshot — if xterm has since resized, _syncTerminalSize will
    // skip the re-send because it thinks dimensions match. Clear the cache
    // so the next fit() re-syncs.
    this._lastStty = null;
  };

  TutorialCode.prototype._hasPendingSilentSerialWork = function () {
    return !!(this._silentRunning ||
      (this._silentQueue && this._silentQueue.length > 0) ||
      (this._silentListeners && this._silentListeners.length > 0));
  };

  TutorialCode.prototype._focusTerminalSoon = function () {
    var self = this;
    requestAnimationFrame(function () {
      if (self.term && typeof self.term.focus === 'function') {
        try { self.term.focus(); } catch (e) { }
      }
    });
  };

  TutorialCode.prototype._canAcceptTerminalInput = function () {
    if (this._terminalSetupInProgress) return false;
    if (this.config.backend !== 'v86') return true;
    return !!(this.emulator &&
      this._terminalReadyForInput &&
      this._muteCount === 0 &&
      !this._hasPendingSilentSerialWork());
  };

  TutorialCode.prototype._handleTerminalInputBeforeReady = function () {
    if (this._terminalSetupInProgress) return;
    if (this.config.backend !== 'v86') return;
    this._showTerminalLoading('Preparing terminal\u2026');
    this._scheduleTerminalReadinessRecovery(500);
  };

  TutorialCode.prototype._scheduleTerminalReadinessRecovery = function (delayMs) {
    if (this.config.backend !== 'v86') return;
    if (this._silentFailure) return;
    if (this._terminalReadinessTimer) return;
    var self = this;
    this._terminalReadinessTimer = setTimeout(function () {
      self._terminalReadinessTimer = null;
      Promise.resolve(self._refreshPrompt()).then(function (visible) {
        if (!visible && self.config.backend === 'v86') {
          self._scheduleTerminalReadinessRecovery(1000);
        }
      });
    }, delayMs || 1000);
  };

  TutorialCode.prototype._refreshPrompt = function () {
    if (this._silentFailure) return Promise.resolve(false);
    if (this._terminalSetupInProgress) return Promise.resolve(false);
    if (this.config.backend === 'v86') {
      var self = this;
      this._terminalPromptRevealAttempted = true;
      this._terminalReadyForInput = false;
      if (this._hasPendingSilentSerialWork()) {
        return this._waitForSilentIdle(2500).then(function (idle) {
          if (idle) return self._refreshPrompt();
          self._showTerminalLoading('Preparing terminal\u2026');
          self._scheduleTerminalReadinessRecovery(1000);
          return false;
        });
      }
      if (this.term) this.term.clear();
      this._muteCount = 0;
      this._promptDetectBuf = '';
      clearTimeout(this._promptRedrawTimer);
      if (this.emulator) {
        this.emulator.serial0_send('\n');
        this._schedulePromptRedrawFallback();
      }
      return this._waitForTerminalText(2500).then(function (visible) {
        if (visible) return true;
        if (self.emulator) {
          self.emulator.serial0_send('\n');
          self._schedulePromptRedrawFallback();
        }
        return self._waitForTerminalText(1500);
      }).then(function (visible) {
        self._terminalReadyForInput = !!visible;
        if (visible) {
          self._hideTerminalLoading();
          self._focusTerminalSoon();
        } else {
          self._showTerminalLoading('Preparing terminal\u2026');
          self._scheduleTerminalReadinessRecovery(1000);
        }
        return visible;
      });
    } else if (this.config.backend === 'webcontainer') {
      if (this._shellWriter) this._shellWriter.write('\n');
    }
    return Promise.resolve();
  };

  TutorialCode.prototype._canRunLegacyBackgroundSerial = function () {
    return this.config.backend === 'v86' &&
      ((!this._terminalPromptRevealAttempted && !this._terminalReadyForInput) ||
        this._isBackgroundSyncPaused());
  };

  TutorialCode.prototype._logLegacyBackgroundSerialSkip = function (feature) {
    if (this._legacySerialBackgroundSkipLogged) return;
    this._legacySerialBackgroundSkipLogged = true;
    console.info(
      '[TutorialCode] Skipping legacy serial fallback for ' + feature +
      ' because the interactive terminal is ready. Background git features ' +
      'will retry through the daemon or use cached state instead.'
    );
  };

  TutorialCode.prototype._terminalHasVisibleText = function () {
    if (!this.term || !this.term.buffer || !this.term.buffer.active) return false;
    var buffer = this.term.buffer.active;
    for (var i = 0; i < buffer.length; i++) {
      var line = buffer.getLine(i);
      if (line && line.translateToString(true).trim()) return true;
    }
    return false;
  };

  TutorialCode.prototype._schedulePromptRedrawFallback = function () {
    var self = this;
    clearTimeout(this._promptRedrawTimer);
    this._promptRedrawTimer = setTimeout(function () {
      if (self.config.backend !== 'v86') return;
      if (!self.emulator || !self.term) return;
      if (self._muteCount !== 0) return;
      if (self._terminalHasVisibleText()) return;
      self.emulator.serial0_send('\n');
    }, 250);
  };

  TutorialCode.prototype._waitForTerminalText = function (timeoutMs) {
    var self = this;
    var started = Date.now();
    return new Promise(function (resolve) {
      function check() {
        if (self._terminalHasVisibleText()) {
          resolve(true);
          return;
        }
        if (Date.now() - started >= (timeoutMs || 0)) {
          resolve(false);
          return;
        }
        setTimeout(check, 50);
      }
      check();
    });
  };

  TutorialCode.prototype._waitForSilentIdle = function (timeoutMs) {
    var self = this;
    var started = Date.now();
    return new Promise(function (resolve) {
      function check() {
        var pending = self._silentRunning ||
          (self._silentQueue && self._silentQueue.length > 0) ||
          (self._silentListeners && self._silentListeners.length > 0);
        if (!pending) {
          resolve(true);
          return;
        }
        if (Date.now() - started >= (timeoutMs || 0)) {
          resolve(false);
          return;
        }
        setTimeout(check, 50);
      }
      check();
    });
  };

  TutorialCode.prototype.sendCommand = function (cmd) {
    if (this.config.backend === 'v86') {
      if (this.emulator) this.emulator.serial0_send(cmd + '\n');
    } else if (this.config.backend === 'webcontainer') {
      if (this._shellWriter) this._shellWriter.write(cmd + '\n');
    }
    // pyodide: no interactive shell command
  };

  // ---------------------------------------------------------------------------
  // RPC daemon — out-of-band channel for background sync queries
  //
  // Why: v86 has one serial port shared by user input, user output, and (until
  // now) every "silent" sync command we ran from JS. Muting the terminal while
  // a silent command was in flight ate the user's keystroke echoes if they
  // typed concurrently. The daemon (vm/overlay/gg-daemon, started by /init)
  // runs in a separate process, communicating with JS via virtio-console:
  //
  //   JS      → daemon: R <id> <base64 shell script>
  //   daemon  → JS:     D <id> <exit-code> <base64 stdout+stderr>
  //   daemon  → JS:     G <base64 repo path> <base64 git graph state>
  //
  // No serial traffic. No muting. Zero interference with user typing.
  //
  // Old snapshots (without the daemon or virtio console) still work during
  // boot/setup: probe failures can fall back to _runSilent while the terminal
  // is hidden. Once the interactive prompt is visible, background git features
  // must not use serial fallback; they retry the daemon or use cached state.
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._initRPCChannel = function () {
    if (!this.emulator || this._rpcListenerInstalled) return;
    var self = this;
    this._rpcListenerInstalled = true;
    this.emulator.add_listener('virtio-console0-output-bytes', function (bytes) {
      var chunk = '';
      try { chunk = new TextDecoder('utf-8').decode(bytes); }
      catch (e) { return; }
      self._rpcBuf += chunk;
      var idx;
      while ((idx = self._rpcBuf.indexOf('\n')) !== -1) {
        var line = self._rpcBuf.slice(0, idx).replace(/\r$/, '');
        self._rpcBuf = self._rpcBuf.slice(idx + 1);
        if (line) self._handleRPCLine(line);
      }
      if (self._rpcBuf.length > 1024 * 1024) self._rpcBuf = '';
    });
  };

  TutorialCode.prototype._handleRPCLine = function (line) {
    var parts = line.split(' ');
    var kind = parts[0];
    if (kind === 'D') {
      var id = parts[1];
      var status = parseInt(parts[2] || '0', 10);
      var payload = parts.slice(3).join('');
      var pending = this._rpcPending && this._rpcPending[id];
      if (!pending) return;
      delete this._rpcPending[id];
      clearTimeout(pending.timer);
      var text = '';
      try { text = b64DecodeUtf8(payload); }
      catch (e) { text = ''; }
      pending.resolve({ status: isNaN(status) ? 0 : status, text: text });
      return;
    }
    if (kind === 'G') {
      var repo = '';
      var state = '';
      try {
        repo = b64DecodeUtf8(parts[1] || '');
        state = b64DecodeUtf8(parts.slice(2).join(''));
      } catch (e2) { return; }
      var currentRepo = this.gitGraphPath || '/tutorial';
      if (repo && repo !== currentRepo) return;
      if (this._isBackgroundSyncPaused() || this._gitGraphStateDirty) {
        this._gitGraphRefreshPending = true;
        return;
      }
      clearTimeout(this._gitGraphAutoRefreshTimer);
      this._lastGitGraphStateText = state;
      if (this._currentView === 'git_graph' && this.booted && window.GitGraph) {
        this._renderGitGraphFromText(state);
      }
    }
  };

  TutorialCode.prototype._resetRPCState = function (reason) {
    Object.keys(this._rpcPending || {}).forEach(function (id) {
      var p = this._rpcPending[id];
      clearTimeout(p.timer);
      p.reject(new Error(reason || 'RPC reset'));
    }, this);
    this._rpcPending = {};
    this._rpcBuf = '';
    this._rpcAvail = undefined;
    this._rpcAvailPromise = null;
    this._rpcNegativeUntil = 0;
    this._backgroundShellCwd = null;
  };

  TutorialCode.prototype._pingRPCDaemon = function (timeoutMs) {
    var self = this;
    if (!this.emulator || !this.emulator.bus || !this.emulator.bus.send) {
      return Promise.resolve(false);
    }
    self._initRPCChannel();
    var id = 'p' + (++self._rpcSeq).toString(36) + Date.now().toString(36);
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        delete self._rpcPending[id];
        resolve(false);
      }, timeoutMs || 500);
      self._rpcPending[id] = {
        timer: timer,
        resolve: function (result) { resolve(result.status === 0 && result.text === 'PONG'); },
        reject: function () { resolve(false); },
      };
      try {
        self.emulator.bus.send('virtio-console0-input-bytes', new TextEncoder().encode('P ' + id + '\n'));
      } catch (e) {
        clearTimeout(timer);
        delete self._rpcPending[id];
        resolve(false);
      }
    });
  };

  TutorialCode.prototype._runRPCResult = function (cmd, opts) {
    opts = opts || {};
    var timeoutMs = opts.timeout || 30000;
    if (this.config.backend !== 'v86') {
      return Promise.reject(new Error('RPC: only available on v86 backend'));
    }
    if (!this.emulator || !this.emulator.bus || !this.emulator.bus.send) {
      return Promise.reject(new Error('RPC: virtio console not ready'));
    }
    var self = this;
    self._initRPCChannel();
    var id = 'r' + (++self._rpcSeq).toString(36) + Date.now().toString(36);
    var line = 'R ' + id + ' ' + b64EncodeUtf8(cmd) + '\n';
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        delete self._rpcPending[id];
        reject(new Error('RPC timeout: ' + cmd.slice(0, 60)));
      }, timeoutMs);
      self._rpcPending[id] = { timer: timer, resolve: resolve, reject: reject };
      try {
        self.emulator.bus.send('virtio-console0-input-bytes', new TextEncoder().encode(line));
      } catch (e) {
        clearTimeout(timer);
        delete self._rpcPending[id];
        reject(e);
      }
    });
  };

  // Keep _runRPC's public behavior as "resolve stdout text". Internally,
  // _runRPCResult can inspect exit status for probes or future callers.
  TutorialCode.prototype._runRPC = function (cmd, opts) {
    return this._runRPCResult(cmd, opts).then(function (result) {
      return result.text;
    });
  };

  TutorialCode.prototype._runRPCShellWithCwd = function (cmd, opts) {
    var self = this;
    var marker = '__TVM_CWD_' + Math.random().toString(36).substr(2, 10) + '__';
    var cwd = self._backgroundShellCwd || '/tutorial';
    var wrapped = [
      'cd ' + shellQuote(cwd) + ' 2>/dev/null || cd /tutorial',
      cmd,
      'printf "\\n' + marker + '%s\\n" "$PWD"'
    ].join('\n');
    return self._runRPCResult(wrapped, opts).then(function (result) {
      var text = result.text || '';
      var idx = text.lastIndexOf(marker);
      if (idx !== -1) {
        var before = text.slice(0, idx).replace(/\n$/, '');
        var after = text.slice(idx + marker.length);
        var nextCwd = (after.split(/\r?\n/)[0] || '').trim();
        if (/^\/tutorial(?:\/|$)/.test(nextCwd)) {
          self._backgroundShellCwd = nextCwd;
        }
        return before;
      }
      return text;
    });
  };

  TutorialCode.prototype._runBackgroundShell = function (cmd, opts) {
    var self = this;
    if (this.config.backend === 'v86') {
      return this._probeRPCDaemon().then(function (avail) {
        return avail ? self._runRPCShellWithCwd(cmd, opts || { timeout: 60000 }) : self._runSilent(cmd);
      });
    }
    if (this.config.backend === 'webcontainer') {
      return this._runSilent(cmd);
    }
    return Promise.resolve();
  };

  TutorialCode.prototype._runStepSetupCommands = function (step, opts) {
    if (!step || !step.setup_commands || step.setup_commands.length === 0) {
      return Promise.resolve();
    }
    if (this.config.backend !== 'v86' && this.config.backend !== 'webcontainer') {
      return Promise.resolve();
    }
    return this._runBackgroundShell(tutorialShellBatch(step.setup_commands), opts || { timeout: 120000 });
  };

  TutorialCode.prototype._runStepDir = function (step) {
    if (!step || !step.step_dir) return Promise.resolve();
    if (this.config.backend !== 'v86' && this.config.backend !== 'webcontainer') {
      return Promise.resolve();
    }
    if (this.config.backend === 'webcontainer') {
      var self = this;
      var cwd = normalizeTutorialAbsolutePath(step.step_dir);
      if (!cwd) {
        return Promise.reject(new Error(
          'WebContainer step_dir must stay inside /tutorial: ' + step.step_dir
        ));
      }
      // Spawning in the requested directory is an awaited existence/access
      // check. Once it succeeds, subsequent background commands inherit that
      // working directory. If an interactive shell exists, restart it there so
      // the prompt and the command API agree about the active directory.
      return this._runWebContainerCommand(':', {
        cwd: cwd,
        label: 'WebContainer step directory',
      }).then(function () {
        self._webcontainerCwd = cwd;
        if (!self.config.useTerminal) return;
        return self._restartWebContainerShell(cwd);
      });
    }
    return this._runSilent(installShellProfile('30-step-dir',
      '[ "$(pwd)" = ' + shellQuote(step.step_dir) + ' ] || cd ' + shellQuote(step.step_dir)));
  };

  TutorialCode.prototype._probeRPCDaemon = function () {
    if (this.config.backend !== 'v86') return Promise.resolve(false);
    if (this._rpcAvail === true) return Promise.resolve(true);
    if (this._rpcAvailPromise) return this._rpcAvailPromise;
    if (Date.now() < (this._rpcNegativeUntil || 0)) return Promise.resolve(false);

    var self = this;
    var attempts = 0;
    function tryProbe() {
      attempts++;
      return self._pingRPCDaemon(400).then(function (ok) {
        if (ok) return true;
        if (attempts >= 5) return false;
        return delay(100).then(tryProbe);
      });
    }
    this._rpcAvailPromise = tryProbe().then(function (ok) {
      self._rpcAvailPromise = null;
      if (ok) {
        self._rpcAvail = true;
        console.info('[gg-daemon] alive on virtio console');
        return true;
      }
      self._rpcNegativeUntil = Date.now() + 1000;
      console.info('[gg-daemon] not available yet — using legacy _runSilent path');
      return false;
    });
    return this._rpcAvailPromise;
  };

  /**
   * Run a command without visible output. v86 uses its prompt-marker queue;
   * WebContainer uses a bounded, serialized child process. Both return only
   * after the command has actually completed.
   */
  TutorialCode.prototype._runSilent = function (cmd) {
    var self = this;
    if (this.config.backend === 'webcontainer') {
      return this._runWebContainerCommand(cmd, { label: 'WebContainer command' });
    }
    if (this.config.backend !== 'v86') return Promise.resolve();
    if (this._silentFailure) return Promise.reject(this._silentFailure);
    return new Promise(function (resolve, reject) {
      self._silentQueue.push({ cmd: cmd, resolve: resolve, reject: reject });
      if (!self._silentRunning) self._drainSilentQueue();
    });
  };

  TutorialCode.prototype._drainSilentQueue = function () {
    if (this._silentQueue.length === 0) { this._silentRunning = false; return; }
    this._silentRunning = true;
    var self = this;
    var entry = this._silentQueue.shift();
    var marker = '__SIL_' + Math.random().toString(36).substr(2, 8);
    var buf = '';
    var completion = new RegExp('(?:^|\\n)' + marker + ':(\\d+)\\r?\\n');
    // Tracked registration so _resetSerialState can clean up in-flight
    // listeners after a VM restore_state(). Without this, orphaned listeners
    // would time out later and decrement muteCount below zero,
    // permanently muting the terminal (and making stty echoes visible).
    var reg = { onByte: null, timer: null, cleaned: false };

    self._muteCount++;
    function finish(error, shellReady) {
      if (reg.cleaned) return;
      reg.cleaned = true;
      self.emulator.remove_listener('serial0-output-byte', onByte);
      clearTimeout(reg.timer);
      var idx = self._silentListeners.indexOf(reg);
      if (idx >= 0) self._silentListeners.splice(idx, 1);
      if (shellReady) self._muteCount = Math.max(0, self._muteCount - 1);
      else self._silentFailure = error;
      if (error) entry.reject(error);
      else entry.resolve();
      if (shellReady) self._drainSilentQueue();
      else {
        // A deadline does not mean the shell stopped. Never send queued input
        // into that unknown state or report unfinished work as successful.
        self._silentRunning = false;
        self._silentQueue.splice(0).forEach(function (pending) { pending.reject(error); });
      }
    }
    function onByte(byte) {
      if (reg.cleaned) return;  // defensive: listener should already be removed
      buf += String.fromCharCode(byte);
      var match = completion.exec(buf);
      if (match && /[#$] $/.test(buf.slice(match.index + match[0].length))) {
        var status = Number(match[1]);
        finish(status === 0 ? null : new Error('Tutorial shell command failed with exit status ' + status + '.'), true);
      }
    }
    self.emulator.add_listener('serial0-output-byte', onByte);
    reg.timer = setTimeout(function () {
      finish(new Error('Tutorial shell command timed out before returning to the prompt.'), false);
    }, V86_SILENT_COMMAND_TIMEOUT_MS);
    reg.onByte = onByte;
    self._silentListeners.push(reg);
    // Split the printed marker so only execution can emit the completion
    // record. An echoed command or prompt-looking output cannot finish it.
    self.sendCommand(' ' + interactiveShellCommand(entry.cmd) +
      '; printf "\\n%s%s:%s\\n" "__SIL_" ' + shellQuote(marker.slice(6)) + ' "$?" #' + marker);
  };

  /**
   * Run a command in the v86/webcontainer terminal with full visible output.
   * Returns a Promise that resolves when the shell prompt returns.
   * Uses the same marker-after-command technique as _runSilent, but without
   * muting, so the command and its output appear in the terminal.
   */
  TutorialCode.prototype._runVisible = function (cmd) {
    var self = this;
    if (this.config.backend === 'v86') {
      var useScript = (/<<|\n/.test(cmd) || String(cmd).length > 160);
      if (useScript && this.emulator && this.emulator.create_file) {
        var scriptTag = Math.random().toString(36).substr(2, 10);
        var scriptRel = '.tvm-visible-' + scriptTag + '.sh';
        var scriptVMPath = '/tutorial/' + scriptRel;
        var bytes = new TextEncoder().encode(String(cmd).replace(/\s+$/, '') + '\n');
        return this.emulator.create_file('/' + scriptRel, bytes).then(function () {
          return self._runVisible('. ' + shellQuote(scriptVMPath) + '; rm -f ' + shellQuote(scriptVMPath));
        }).catch(function () {
          return self._runVisibleInline(cmd);
        });
      }
      return self._runVisibleInline(cmd);
    } else if (this.config.backend === 'webcontainer') {
      return self._runWebContainerCommand(cmd, {
        label: 'WebContainer command',
        echoOutput: true,
      });
    }
    return Promise.resolve();
  };

  TutorialCode.prototype._runVisibleInline = function (cmd) {
    var self = this;
    if (this.config.backend === 'v86') {
      return new Promise(function (resolve) {
        var marker = '__VIS_' + Math.random().toString(36).substr(2, 8);
        var buf = '';
        function onByte(byte) {
          buf += String.fromCharCode(byte);
          var mi = buf.indexOf(marker);
          if (mi !== -1) {
            var tail = buf.substring(mi + marker.length);
            if (tail.includes('# ') || tail.includes('$ ')) {
              self.emulator.remove_listener('serial0-output-byte', onByte);
              clearTimeout(timer);
              resolve();
            }
          }
        }
        self.emulator.add_listener('serial0-output-byte', onByte);
        var timer = setTimeout(function () {
          self.emulator.remove_listener('serial0-output-byte', onByte);
          // Flush any partially-buffered filter content on timeout
          if (self._visFilterBuf) { self.term.write(self._visFilterBuf); }
          self._visFilterMarker = null;
          self._visFilterBuf = '';
          resolve();
        }, V86_VISIBLE_COMMAND_TIMEOUT_MS);
        // Arm the filter before sending so the echo is suppressed immediately
        var multiline = /<<|\n/.test(cmd);
        self._visFilterMarker = (multiline ? ': #' : ' #') + marker;
        self._visFilterBuf = '';
        if (multiline) {
          self.sendCommand(' ' + cmd);
          self.sendCommand(': #' + marker);
        } else {
          self.sendCommand(' ' + cmd + ' #' + marker);
        }
      });
    }
    return Promise.resolve();
  };

  // A boot transaction belongs to one disposable worker. Termination must
  // settle it immediately, including its timer, before a replacement starts.
  TutorialCode.prototype._trackWorkerInitialization = function (worker, resolve, reject) {
    var self = this;
    var initialization = {
      worker: worker,
      timer: null,
      settled: false,
      finish: function (error) {
        if (initialization.settled) return;
        initialization.settled = true;
        clearTimeout(initialization.timer);
        if (self._workerInitialization === initialization) self._workerInitialization = null;
        if (error) reject(error);
        else resolve();
      },
      cancel: function (reason) {
        var error = new Error(reason || 'Worker initialization was cancelled');
        error.reason = 'terminated';
        initialization.finish(error);
      },
    };
    this._workerInitialization = initialization;
    return initialization;
  };

  // ---- Pyodide backend -------------------------------------------------------

  /** How long Stop lets an interrupted Pyodide run end before it restarts the worker (`interruptibleRuns`). */
  var PYODIDE_INTERRUPT_GRACE_MS = 2000;

  /**
   * `interruptibleRuns` only: share a one-byte buffer with a new Python worker (Pyodide's setInterruptBuffer), so
   * that Stop can raise KeyboardInterrupt in a run that blocks the worker. It needs cross-origin isolation.
   */
  TutorialCode.prototype._shareInterruptBuffer = function (worker) {
    this._interruptBuffer = null;
    if (!this.config.interruptibleRuns || typeof SharedArrayBuffer === 'undefined' || !window.crossOriginIsolated) return;
    this._interruptBuffer = new Uint8Array(new SharedArrayBuffer(1));
    worker.postMessage({ type: 'interruptBuffer', buffer: this._interruptBuffer });
  };

  /**
   * `interruptibleRuns` only: interrupt the Run in flight. When the run ends within the grace period the worker is
   * kept and its traceback (or the program's own message) stays in the output; otherwise `restart` runs.
   * @returns {boolean} False when there is no run to interrupt, so the caller stops the old way.
   */
  TutorialCode.prototype._interruptPyodideRun = function (restart) {
    var running = this._pyodideRunInFlight;
    if (!this._interruptBuffer || !running) return false;
    var self = this;
    this._interruptBuffer[0] = 2;
    var timer;
    var ended = running.then(function () { return true; }, function () { return true; });
    var waited = new Promise(function (resolve) {
      timer = setTimeout(function () { resolve(false); }, PYODIDE_INTERRUPT_GRACE_MS);
    });
    Promise.race([ended, waited]).then(function (stopped) {
      clearTimeout(timer);
      if (stopped) self._appendOutput('Execution stopped.\n', 'info');
      else if (self._pyodideRunInFlight === running) restart();
    });
    return true;
  };

  /** Read a file of the worker's /tutorial folder: its text, or null when it has none. */
  TutorialCode.prototype._readWorkerFile = function (filename) {
    return this._requestWorker({ type: 'read', path: '/tutorial/' + filename }, { timeoutMs: WORKER_REQUEST_TIMEOUT_MS })
      .then(function (reply) { return reply && reply.type === 'read_ok' ? reply.content : null; }, function () { return null; });
  };

  TutorialCode.prototype._initPyodide = function (setupCommandsOverride, loadingOptions) {
    var self = this;
    var setupCommands = Array.isArray(setupCommandsOverride)
      ? setupCommandsOverride
      : (self.setupCommands || []);
    this._showLoading(
      'Loading Python runtime\u2026 (first load may take a moment)',
      loadingOptions
    );
    return new Promise(function (resolve, reject) {
      var initialized = false;
      var worker = new Worker(self.config.workerPath);
      self._worker = worker;
      var initialization = self._trackWorkerInitialization(worker, resolve, reject);
      function requireCurrentWorker() {
        if (self._worker === worker) return;
        const error = new Error('Python initialization was superseded');
        error.reason = 'terminated';
        throw error;
      }
      initialization.timer = setTimeout(function () {
        if (self._worker !== worker || initialized) return;
        var message = 'Pyodide runtime initialization timed out';
        initialization.finish(new Error(message));
        self._terminateWorker(message);
      }, WORKER_BOOT_TIMEOUT_MS);

      worker.onmessage = function (e) {
        if (self._worker !== worker) return;
        var msg = e.data;
        if (msg.type === 'loading') {
          self._showLoading(msg.message, loadingOptions);
          return;
        }
        if (msg.type === 'ready') {
          self._shareInterruptBuffer(worker);
          // Run global setup (treated as Python code for pyodide backend)
          var setupCmds = setupCommands;
          var pythonSetup = setupCmds.length > 0
            ? self._runWorkerCommand(
                { type: 'runCode', code: setupCmds.join('\n'), silent: true },
                'Python global setup',
                { timeoutMs: WORKER_REQUEST_TIMEOUT_MS }
              )
            : Promise.resolve();
          // Git bring-up runs after Python setup so user-supplied imports
          // can't race with the FS adapter being attached. The git terminal
          // is created on the main thread; the worker side only needs the
          // iso-git module loaded and dir registered.
          var gitSetup = self.gitGraphPath
            ? pythonSetup.then(function () {
                requireCurrentWorker();
                return self._requestWorker(
                  { type: 'gitInit', dir: self.gitGraphPath },
                  { timeoutMs: WORKER_REQUEST_TIMEOUT_MS }
                ).then(function (response) {
                  if (response && response.type === 'git_init_ok') return;
                  throw new Error(
                    'Python git initialization failed: ' +
                    (response && (response.message || response.error) || 'unknown error')
                  );
                });
              }).then(function () {
                requireCurrentWorker();
                self._initGitTerminal();
                if (self.gitSetupCommands && self.gitSetupCommands.length) {
                  return self._runGitSetup(self.gitSetupCommands);
                }
              }).then(function () {
                requireCurrentWorker();
                // First paint of the gitgraph (in case the user lands on
                // graph view from a step's `view: git_graph`).
                if (window.GitGraph) self._lightRefreshGitGraph();
                // Now that git is initialised, retry any gutter refreshes
                // that landed early and got the "notReady" reply.
                if (self.config.enableGitGutter) {
                  setTimeout(function () {
                    if (self._worker === worker) self._refreshAllGitGutters();
                  }, 50);
                }
              })
            : pythonSetup;
          gitSetup.then(function () {
            if (self._worker !== worker) return;
            initialized = true;
            self.booted = true;
            initialization.finish();
          }, function (error) {
            if (self._worker !== worker) return;
            initialization.finish(error);
            self._terminateWorker(error && error.message || 'Python initialization failed');
          });
          return;
        }
        if (msg.type === 'stdout') {
          self._appendOutput(msg.text, 'stdout');
          return;
        }
        if (msg.type === 'stderr') {
          self._appendOutput(msg.text, 'stderr');
          return;
        }
        if (msg.type === 'error') {
          if (!initialized) initialization.finish(new Error(msg.message || 'Pyodide runtime failed'));
          self._handleWorkerFailure(
            msg.message || 'Pyodide runtime failed',
            initialized,
            reject,
            'pyodide'
          );
          return;
        }
        self._routeWorkerResponse(msg);
      };

      worker.onerror = function (err) {
        if (self._worker !== worker) return;
        var message = 'Pyodide worker error: ' + (err.message || err);
        if (!initialized) initialization.finish(new Error(message));
        self._handleWorkerFailure(message, initialized, reject, 'pyodide');
      };
    });
  };

  // SQL and Prolog share the ready/setup/message worker protocol.
  // Keep ownership and deadline handling together so obsolete events cannot
  // settle a newer boot transaction or send its setup to the wrong worker.
  TutorialCode.prototype._initRuntimeWorker = function (options) {
    const self = this;
    const { backend, label, workerPath, setupMessage } = options;
    this._showLoading('Loading ' + label + ' runtime\u2026 (first load may take a moment)');
    return new Promise(function (resolve, reject) {
      let initialized = false;
      let readyReceived = false;
      const worker = new Worker(workerPath);
      self._worker = worker;
      const initialization = self._trackWorkerInitialization(worker, resolve, reject);

      function fail(message) {
        if (self._worker !== worker) return;
        if (!initialized) initialization.finish(new Error(message));
        self._handleWorkerFailure(message, initialized, reject, backend);
      }

      initialization.timer = setTimeout(function () {
        fail(label + ' runtime initialization timed out');
      }, WORKER_BOOT_TIMEOUT_MS);

      worker.onmessage = function (event) {
        if (self._worker !== worker) return;
        const message = event.data;
        if (message.type === 'loading') { self._showLoading(message.message); return; }
        if (message.type === 'ready') {
          if (readyReceived) return;
          readyReceived = true;
          const setup = setupMessage
            ? self._runWorkerCommand(setupMessage, label + ' global setup', {
                timeoutMs: WORKER_REQUEST_TIMEOUT_MS,
              })
            : Promise.resolve();
          setup.then(function () {
            if (self._worker !== worker) return;
            initialized = true;
            self.booted = true;
            initialization.finish();
          }, function (error) {
            if (self._worker !== worker) return;
            initialization.finish(error);
            self._terminateWorker(error && error.message || label + ' initialization failed');
          });
          return;
        }
        if (message.type === 'stdout' || message.type === 'stderr') {
          self._appendOutput(message.text, message.type);
          return;
        }
        if (backend === 'sql' && message.type === 'table') {
          self._appendTable(message.columns, message.rows);
          return;
        }
        if (message.type === 'error') {
          fail(message.message || label + ' runtime failed');
          return;
        }
        self._routeWorkerResponse(message);
      };
      worker.onerror = function (error) {
        fail(label + ' worker error: ' + (error.message || error));
      };
    });
  };

  // ---- SQL backend -----------------------------------------------------------
  TutorialCode.prototype._initSQL = function () {
    const commands = this.setupCommands || [];
    return this._initRuntimeWorker({
      backend: 'sql', label: 'SQL', workerPath: this.config.sqlWorkerPath,
      setupMessage: commands.length
        ? { type: 'runSQL', sql: commands.join('\n'), silent: true }
        : null,
    });
  };

  // ---- Prolog backend (Tau Prolog via Web Worker) ----------------------------
  TutorialCode.prototype._initProlog = function () {
    const commands = this.setupCommands || [];
    return this._initRuntimeWorker({
      backend: 'prolog', label: 'Prolog', workerPath: this.config.prologWorkerPath,
      setupMessage: commands.length
        ? { type: 'runProlog', code: commands.join('\n'), silent: true }
        : null,
    });
  };

  // The editor is ready before the browser JVM starts. The first settled
  // lesson snapshot warms compiler analysis in the background.
  TutorialCode.prototype._initJava = async function () {
    const { JavaTutorialSession } = await import('./java/tutorial.mjs');
    if (this._destroyed) return;
    this._javaSession = new JavaTutorialSession(this);
    this._javaWorkspace = this._javaSession.workspace;
    this.booted = true;
  };

  // ---- C++ backend (Clang/WASI in a disposable module worker) ---------------
  TutorialCode.prototype._initCPP = function (setupCommandsOverride, loadingOptions) {
    var self = this;
    var commands = setupCommandsOverride === undefined ? this.setupCommands : setupCommandsOverride;
    if (commands && commands.length) {
      return Promise.reject(new Error('C++ does not support setup_commands; provide starter files instead.'));
    }
    this._showLoading('Loading C++ compiler… (first load may take a moment)', loadingOptions);
    return new Promise(function (resolve, reject) {
      var initialized = false;
      var worker = new Worker(self.config.cppWorkerPath, { type: 'module' });
      self._worker = worker;
      var initialization = self._trackWorkerInitialization(worker, resolve, reject);
      initialization.timer = setTimeout(function () {
        if (self._worker !== worker || initialized) return;
        initialization.finish(new Error('C++ compiler initialization timed out'));
        self._handleWorkerFailure('C++ compiler initialization timed out', false, reject, 'cpp');
      }, WORKER_BOOT_TIMEOUT_MS);
      worker.onmessage = function (event) {
        if (self._worker !== worker) return;
        var message = event.data;
        if (message.type === 'loading') {
          self._showLoading(message.message, loadingOptions);
          return;
        }
        if (message.type === 'ready') {
          initialized = true;
          self.booted = true;
          initialization.finish();
          return;
        }
        if (message.type === 'stdout' || message.type === 'stderr') {
          self._appendOutput(message.text, message.type);
          return;
        }
        if (message.type === 'error') {
          if (!initialized) initialization.finish(new Error(message.message || 'C++ runtime failed'));
          self._handleWorkerFailure(message.message || 'C++ runtime failed', initialized, reject, 'cpp');
          return;
        }
        self._routeWorkerResponse(message);
      };
      worker.onerror = function (error) {
        if (self._worker !== worker) return;
        if (!initialized) initialization.finish(new Error('C++ worker error: ' + error.message));
        self._handleWorkerFailure('C++ worker error: ' + error.message, initialized, reject, 'cpp');
      };
    });
  };

  // ---- Haskell backend (MicroHs WebAssembly via sandboxed runtime frame) ----
  TutorialCode.prototype._createHaskellExecutor = function () {
    var namespace = 'sebook-haskell-runtime';
    var frame = document.createElement('iframe');
    var outboundQueue = [];
    var frameLoaded = false;
    var executor = {
      onmessage: null,
      onerror: null,
      postMessage: function (message) {
        if (!frameLoaded || !frame.contentWindow) {
          outboundQueue.push(message);
          return;
        }
        frame.contentWindow.postMessage({ namespace: namespace, message: message }, '*');
      },
      terminate: function () {
        window.removeEventListener('message', handleRuntimeMessage);
        outboundQueue.length = 0;
        frame.remove();
      },
    };

    function handleRuntimeMessage(event) {
      if (event.source !== frame.contentWindow) return;
      var envelope = event.data;
      if (!envelope || envelope.namespace !== namespace || !envelope.message) return;
      if (typeof executor.onmessage === 'function') {
        executor.onmessage({ data: envelope.message });
      }
    }

    window.addEventListener('message', handleRuntimeMessage);
    frame.hidden = true;
    frame.tabIndex = -1;
    frame.title = 'Haskell runtime';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.src = this.config.haskellFramePath;
    frame.addEventListener('load', function () {
      frameLoaded = true;
      while (outboundQueue.length > 0 && frame.contentWindow) {
        frame.contentWindow.postMessage(
          { namespace: namespace, message: outboundQueue.shift() },
          '*'
        );
      }
    });
    frame.addEventListener('error', function () {
      if (typeof executor.onerror === 'function') {
        executor.onerror({ message: 'Failed to load the Haskell runtime frame' });
      }
    });
    this.root.appendChild(frame);
    return executor;
  };

  TutorialCode.prototype._initHaskell = function () {
    var self = this;
    this._showLoading('Loading Haskell runtime\u2026 (first load may take a moment)');
    return new Promise(function (resolve, reject) {
      var initialized = false;
      var worker = self._createHaskellExecutor();
      self._worker = worker;
      var initialization = self._trackWorkerInitialization(worker, resolve, reject);
      function fail(message) {
        if (self._worker !== worker) return;
        if (!initialized) {
          initialization.finish(new Error(message));
          self._terminateWorker(message);
        } else {
          self._appendOutput('\nHaskell runtime error: ' + message + '\n', 'err');
          self._restartHaskellExecutor().catch(function () {});
        }
      }
      initialization.timer = setTimeout(function () {
        if (self._worker !== worker || initialized) return;
        fail('Haskell runtime initialization timed out');
      }, HASKELL_BOOT_TIMEOUT_MS);

      worker.onmessage = function (e) {
        if (self._worker !== worker) return;
        var msg = e.data;
        if (msg.type === 'loading') { self._showLoading(msg.message); return; }
        if (msg.type === 'ready') {
          if (self.setupCommands && self.setupCommands.length > 0) {
            fail('The Haskell backend does not support setup_commands; provide starter files instead.');
            return;
          }
          initialized = true;
          self.booted = true;
          initialization.finish();
          return;
        }
        if (msg.type === 'stdout') { self._appendOutput(msg.text, 'stdout'); return; }
        if (msg.type === 'stderr') { self._appendOutput(msg.text, 'stderr'); return; }
        if (msg.type === 'error') {
          fail(msg.message || 'Haskell runtime failed');
          return;
        }
        self._routeWorkerResponse(msg);
      };

      worker.onerror = function (err) {
        if (self._worker !== worker) return;
        fail('Haskell worker error: ' + (err.message || err));
      };
    });
  };

  TutorialCode.prototype._restartHaskellExecutor = function () {
    if (this._haskellRestartPromise) return this._haskellRestartPromise;
    var self = this;

    this._terminateWorker('Haskell runtime restarting');
    this._setRunTransactionControls('restarting');

    this._haskellRestartPromise = this._initHaskell().then(function () {
      self._hideLoading();
      self._haskellRestartPromise = null;
      self._setRunTransactionControls('idle');
    }, function (error) {
      self._haskellRestartPromise = null;
      self._setRunTransactionControls('unavailable');
      self._showError('Failed to restart Haskell runtime: ' + (error.message || error));
      throw error;
    });
    return this._haskellRestartPromise;
  };

  TutorialCode.prototype._isRestartableWorkerBackend = function (backend) {
    return backend === 'pyodide' || backend === 'cpp' || backend === 'sql' ||
      backend === 'prolog';
  };

  TutorialCode.prototype._setWorkerExecutionControls = function (state) {
    var runBtn = this.root && this.root.querySelector('.tvm-run-btn');
    var stopBtn = this.root && this.root.querySelector('.tvm-stop-btn');
    if (state === 'running') {
      if (stopBtn) stopBtn.style.display = 'inline-block';
      return;
    }
    if (state === 'restarting') {
      if (runBtn) {
        runBtn.disabled = true;
        runBtn.textContent = '\u23f3 Restarting\u2026';
      }
      if (stopBtn) stopBtn.style.display = 'none';
      return;
    }
    if (state === 'unavailable') {
      if (runBtn) {
        runBtn.disabled = true;
        runBtn.textContent = 'Runtime unavailable';
      }
      if (stopBtn) stopBtn.style.display = 'none';
      return;
    }
    if (runBtn && (!this._debuggerCtl || !this._debuggerCtl.session)) {
      runBtn.disabled = false;
      runBtn.textContent = '\u25b6 ' + this._effectiveRunLabel();
    }
    if (stopBtn) stopBtn.style.display = 'none';
    if (this._restoreRunFocusAfterWorkerRestart && runBtn) {
      this._restoreRunFocusAfterWorkerRestart = false;
      runBtn.focus();
    }
  };

  TutorialCode.prototype._runWorkerExecution = function (message, runningLabel) {
    var runBtn = this.root && this.root.querySelector('.tvm-run-btn');
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = runningLabel || '\u23f3 Running\u2026';
    }
    this._setWorkerExecutionControls('running');
    var self = this;
    return this._requestWorker(message, {
      timeoutMs: WORKER_EXECUTION_TIMEOUT_MS,
      restartOnTimeout: true,
    }).then(function (response) {
      self._setWorkerExecutionControls('idle');
      return response;
    }, function (error) {
      // Timeout and termination paths own the control state while the worker
      // is reconstructed.  Other transport errors can return to idle now.
      if (error.reason !== 'timeout' && error.reason !== 'terminated') {
        self._setWorkerExecutionControls('idle');
      }
      throw error;
    });
  };

  /**
   * Handle a fatal worker event according to the runtime phase.
   *
   * Initialization failures reject the active boot transaction. Once boot has
   * completed, the same event is a runtime crash: reconstruct the disposable
   * worker so controls and the learner workspace recover automatically.
   */
  TutorialCode.prototype._handleWorkerFailure = function (
    message,
    initialized,
    rejectInitialization,
    failedBackend
  ) {
    var backend = normalizeBackendName(failedBackend || this.config.backend);
    var activeRequested = this._activeRequestedBackend || this.config.backend;
    var activeBackend = this._effectiveBackend(activeRequested);
    var failedBackendIsActive = activeBackend === backend;

    this._terminateWorker(message);
    this._invalidateBackendReadiness(backend);
    if (!failedBackendIsActive) {
      // `booted` predates mixed-backend readiness and still gates a few
      // active-runtime paths. Preserve the visible backend's state when a
      // parked worker fails in the background.
      this.booted = !!this._backendReady[activeBackend];
    }
    if (!initialized) {
      rejectInitialization(new Error(message));
      return;
    }
    if (this._destroyed) return;
    if (!failedBackendIsActive) {
      console.warn(
        '[TutorialCode] Inactive ' + backendLabel(backend) +
        ' runtime failed; it will restart when next used:',
        message
      );
      return;
    }
    this._restartWorkerBackend(message, backend).catch(function () {});
  };

  /** Replay files acknowledged by the previous disposable worker. */
  TutorialCode.prototype._replayWorkerWorkspace = function (workspace, backend) {
    if (!this._isRestartableWorkerBackend(backend)) return Promise.resolve();
    var self = this;
    var chain = Promise.resolve();
    Object.keys(workspace || {}).forEach(function (filename) {
      chain = chain.then(function () {
        return self._writeFileToWorker(filename, workspace[filename], backend);
      });
    });
    return chain;
  };

  /**
   * Replace a wedged disposable worker and reconstruct the active workspace.
   * Global setup, file sync, and current-step setup form one readiness chain;
   * Run stays disabled until all three complete.
   */
  TutorialCode.prototype._restartWorkerBackend = function (reason, backendOverride) {
    var backend = normalizeBackendName(backendOverride || this.config.backend);
    if (this._workerRestartPromise) {
      if (!this._workerRestartBackend || this._workerRestartBackend === backend) {
        return this._workerRestartPromise;
      }
      return Promise.reject(new Error(
        'Cannot restart ' + backend + ' while ' + this._workerRestartBackend + ' is restarting'
      ));
    }
    if (this._destroyed) return Promise.reject(new Error('Tutorial runtime was destroyed'));

    if (!this._isRestartableWorkerBackend(backend)) {
      return Promise.reject(new Error('Backend cannot be restarted: ' + backend));
    }

    var self = this;
    var requestedBackend = backendOverride
      ? backend
      : normalizeBackendName(this._activeRequestedBackend || backend);
    var activeBackend = this._effectiveBackend(
      this._activeRequestedBackend || this.config.backend
    );
    var restartIsVisible = activeBackend === backend;
    var setupOverride = this._mixedBackendMode
      ? this._setupCommandsForBackend(requestedBackend, backend)
      : undefined;
    var activeStep = restartIsVisible ? (this.steps[this.currentStep] || null) : null;
    var filenames = restartIsVisible ? Object.keys(this.editorModels || {}) : [];
    var workspace = Object.create(null);
    Object.keys(this._workerWorkspaceFiles || {}).forEach(function (filename) {
      workspace[filename] = self._workerWorkspaceFiles[filename];
    });

    this._invalidateBackendReadiness(requestedBackend);
    this._invalidateBackendReadiness(backend);
    if (restartIsVisible) {
      this._setWorkerExecutionControls('restarting');
      this._showLoading('Restarting ' + backendLabel(backend) + ' runtime\u2026');
    }
    this._terminateWorker(reason || backendLabel(backend) + ' runtime restarted');

    function requireCurrentRestart() {
      if (self._workerRestartPromise !== restartPromise ||
          self._backendInitPromises[requestedBackend] !== restartPromise) {
        var error = new Error(backendLabel(backend) + ' restart was superseded');
        error.reason = 'terminated';
        throw error;
      }
    }

    function restartIsStillVisible() {
      return restartIsVisible && self._effectiveBackend(
        self._activeRequestedBackend || self.config.backend
      ) === backend && self._backendInitPromises[requestedBackend] === restartPromise;
    }

    var restartPromise = Promise.resolve().then(function () {
      return self._initBackend(backend, setupOverride, {
        suppressLoading: !restartIsVisible,
      });
    })
      .then(function () {
        requireCurrentRestart();
        return self._replayWorkerWorkspace(workspace, backend);
      })
      .then(function () {
        requireCurrentRestart();
        if (!restartIsStillVisible()) return;
        return self._syncFilesToBackend(filenames);
      })
      .then(function () {
        requireCurrentRestart();
        if (!restartIsStillVisible()) return;
        return self._runStepWorkerSetupCommands(activeStep);
      })
      .then(function () {
        requireCurrentRestart();
        self._backendReady[requestedBackend] = true;
        self._backendReady[backend] = true;
        if (restartIsStillVisible()) {
          self._hideLoading();
          self._setWorkerExecutionControls('idle');
          self._appendOutput(
            '\n' + backendLabel(backend) + ' runtime restarted and ready.\n',
            'info'
          );
        }
      }, function (error) {
        if (error.reason !== 'terminated' && self._workerRestartPromise === restartPromise &&
            restartIsStillVisible()) {
          self._setWorkerExecutionControls('unavailable');
          self._showError(
            'Failed to restart ' + backendLabel(backend) + ' runtime: ' +
            (error && error.message || error)
          );
        }
        throw error;
      }).then(function (value) {
        if (self._workerRestartPromise === restartPromise) {
          self._workerRestartPromise = null;
          self._workerRestartBackend = null;
        }
        if (self._backendInitPromises[requestedBackend] === restartPromise) {
          delete self._backendInitPromises[requestedBackend];
        }
        if (backend !== requestedBackend &&
            self._backendInitPromises[backend] === restartPromise) {
          delete self._backendInitPromises[backend];
        }
        return value;
      }, function (error) {
        if (self._workerRestartPromise === restartPromise) {
          self._workerRestartPromise = null;
          self._workerRestartBackend = null;
        }
        if (self._backendInitPromises[requestedBackend] === restartPromise) {
          delete self._backendInitPromises[requestedBackend];
        }
        if (backend !== requestedBackend &&
            self._backendInitPromises[backend] === restartPromise) {
          delete self._backendInitPromises[backend];
        }
        throw error;
      });

    this._workerRestartPromise = restartPromise;
    this._workerRestartBackend = backend;
    this._backendInitPromises[requestedBackend] = restartPromise;
    if (backend !== requestedBackend) this._backendInitPromises[backend] = restartPromise;
    return restartPromise;
  };

  /** Render a SQL result set as a table inside the output panel. */
  TutorialCode.prototype._appendTable = function (columns, rows) {
    if (!this.outputPre) return;
    var wrapper = document.createElement('div');
    wrapper.className = 'tvm-sql-table-wrapper';

    var table = document.createElement('table');
    table.className = 'tvm-sql-table';

    // Header
    var thead = document.createElement('thead');
    var headerTr = document.createElement('tr');
    (columns || []).forEach(function (col) {
      var th = document.createElement('th');
      th.textContent = col;
      headerTr.appendChild(th);
    });
    thead.appendChild(headerTr);
    table.appendChild(thead);

    // Body
    var tbody = document.createElement('tbody');
    if (rows && rows.length > 0) {
      rows.forEach(function (row) {
        var tr = document.createElement('tr');
        row.forEach(function (cell) {
          var td = document.createElement('td');
          if (cell === null) { td.textContent = 'NULL'; td.classList.add('tvm-sql-null'); }
          else { td.textContent = String(cell); }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    } else {
      var emptyTr = document.createElement('tr');
      var emptyTd = document.createElement('td');
      emptyTd.colSpan = (columns || []).length || 1;
      emptyTd.className = 'tvm-sql-empty';
      emptyTd.textContent = '(0 rows)';
      emptyTr.appendChild(emptyTd);
      tbody.appendChild(emptyTr);
    }
    table.appendChild(tbody);
    wrapper.appendChild(table);

    // Row count
    if (rows && rows.length > 0) {
      var footer = document.createElement('span');
      footer.className = 'tvm-out-info';
      footer.textContent = rows.length + ' row' + (rows.length === 1 ? '' : 's') + '\n';
      wrapper.appendChild(footer);
    }

    this.outputPre.appendChild(wrapper);
    var container = this.outputPre.parentElement;
    if (container) container.scrollTop = container.scrollHeight;
  };

  TutorialCode.prototype._workerRequestError = function (id, message, reason) {
    return {
      type: 'request_error',
      id: id,
      exitCode: 1,
      error: message,
      message: message,
      reason: reason || 'error',
    };
  };

  /** Complete one worker RPC exactly once and release its timeout. */
  TutorialCode.prototype._settleWorkerRequest = function (id, response) {
    var pending = this._workerCallbacks[id];
    if (!pending) return false;
    delete this._workerCallbacks[id];
    if (pending.timeoutId) clearTimeout(pending.timeoutId);
    pending.callback(response);
    return true;
  };

  TutorialCode.prototype._discardWorkerRequest = function (id) {
    var pending = this._workerCallbacks[id];
    if (!pending) return false;
    delete this._workerCallbacks[id];
    if (pending.timeoutId) clearTimeout(pending.timeoutId);
    return true;
  };

  /** Route a response carrying an RPC id to its registered request. */
  TutorialCode.prototype._routeWorkerResponse = function (message) {
    if (!message || message.id === undefined) return false;
    return this._settleWorkerRequest(message.id, message);
  };

  /** Settle every outstanding RPC before a worker is discarded. */
  TutorialCode.prototype._settlePendingWorkerRequests = function (message, reason) {
    var self = this;
    Object.keys(this._workerCallbacks).forEach(function (id) {
      try {
        self._settleWorkerRequest(
          id,
          self._workerRequestError(Number(id), message, reason)
        );
      } catch (error) {
        console.error('[TutorialCode] Worker cancellation callback failed:', error);
      }
    });
  };

  /** Terminate the current worker after releasing every outstanding request. */
  TutorialCode.prototype._terminateWorker = function (reason) {
    var worker = this._worker;
    this._worker = null;
    this._workerBackend = null;
    this.booted = false;
    if (this._workerInitialization && this._workerInitialization.worker === worker) {
      this._workerInitialization.cancel(reason);
    }
    this._settlePendingWorkerRequests(reason || 'Worker terminated', 'terminated');
    if (worker) {
      try { worker.terminate(); } catch (e) { /* already terminated */ }
    }
  };

  /**
   * Post one bounded RPC to the active backend worker.
   *
   * The callback always receives exactly one terminal response: the worker's
   * reply, a timeout response, or a lifecycle cancellation response.
   */
  TutorialCode.prototype._postWorker = function (msg, callback, options) {
    options = options || {};
    var self = this;
    var id = ++this._workerMsgId;
    var timeoutMs = options.timeoutMs === undefined
      ? WORKER_REQUEST_TIMEOUT_MS
      : Math.max(1, Number(options.timeoutMs) || WORKER_REQUEST_TIMEOUT_MS);
    var request = Object.assign({}, msg, { id: id });

    if (!this._worker || this._destroyed) {
      var unavailable = this._destroyed
        ? 'Tutorial runtime was destroyed'
        : 'Worker is not ready';
      if (callback) {
        Promise.resolve().then(function () {
          callback(self._workerRequestError(id, unavailable, 'unavailable'));
        });
      }
      return id;
    }

    const requestWorker = this._worker;
    if (callback) {
      var timeoutId = setTimeout(function () {
        var detail = 'Worker request "' + (msg.type || 'unknown') + '" timed out after ' + timeoutMs + ' ms';
        var settled = !!self._workerCallbacks[id];
        try {
          self._settleWorkerRequest(
            id,
            self._workerRequestError(id, detail, 'timeout')
          );
        } catch (error) {
          console.error('[TutorialCode] Worker timeout callback failed:', error);
        }
        if (settled && options.restartOnTimeout && !self._destroyed &&
            self._worker === requestWorker) {
          self._restartWorkerBackend(detail).catch(function () {});
        }
      }, timeoutMs);
      this._workerCallbacks[id] = { callback: callback, timeoutId: timeoutId };
    }

    try {
      this._worker.postMessage(request);
    } catch (error) {
      if (callback) {
        Promise.resolve().then(function () {
          self._settleWorkerRequest(
            id,
            self._workerRequestError(
              id,
              'Could not send worker request: ' + (error && error.message || error),
              'post-error'
            )
          );
        });
      }
    }
    return id;
  };

  /** Promise facade for a bounded worker RPC. */
  TutorialCode.prototype._requestWorker = function (message, options) {
    var self = this;
    return new Promise(function (resolve, reject) {
      self._postWorker(message, function (response) {
        if (response && response.type === 'request_error') {
          var error = new Error(response.message || 'Worker request failed');
          error.reason = response.reason;
          reject(error);
          return;
        }
        resolve(response);
      }, options);
    });
  };

  /** Run a worker command whose contract is exitCode === 0. */
  TutorialCode.prototype._runWorkerCommand = function (message, label, options) {
    return this._requestWorker(message, options).then(function (response) {
      if (response && response.exitCode === 0) return response;
      var detail = response && (response.error || response.message);
      throw new Error(label + ' failed' + (detail ? ': ' + detail : ''));
    });
  };

  /**
   * Run the current step's worker-backed setup as an awaited command.
   * Worker setup is part of the step-readiness contract: a non-zero exit
   * status rejects loadStep() instead of silently exposing a half-ready step.
   */
  TutorialCode.prototype._runStepWorkerSetupCommands = function (step) {
    var commands = step && step.setup_commands;
    if (!commands || commands.length === 0) return Promise.resolve();

    var message;
    if (this.config.backend === 'java') {
      return this._javaWorkspace.test({ files: this._javaSession.files(), code: commands.join('\n') }).then(function (result) {
        if (result.exitCode !== 0) throw new Error(result.stderr || 'Java step setup failed.');
      });
    }
    if (this.config.backend === 'pyodide') {
      message = { type: 'runCode', code: commands.join('\n'), silent: true };
    } else if (this.config.backend === 'prolog') {
      message = { type: 'runProlog', code: commands.join('\n'), silent: true };
    } else if (this.config.backend === 'sql') {
      message = { type: 'runSQL', sql: commands.join('\n'), silent: true };
    } else if (this.config.backend === 'haskell' || this.config.backend === 'cpp' || this.config.backend === 'compiler' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'c4') {
      return Promise.reject(new Error(
        backendLabel(this.config.backend) + ' does not support setup_commands; provide step files instead.'
      ));
    } else {
      return Promise.resolve();
    }

    if (!this._worker) {
      return Promise.reject(new Error(
        'Cannot prepare step: ' + this.config.backend + ' worker is not ready'
      ));
    }
    return this._runWorkerCommand(
      message,
      backendLabel(this.config.backend) + ' step setup',
      { timeoutMs: WORKER_REQUEST_TIMEOUT_MS }
    );
  };

  /** Append text to the output panel. type: 'stdout' | 'stderr' | 'info' */
  TutorialCode.prototype._appendOutput = function (text, type) {
    // An exclusive interpreter transaction owns its output, including host
    // recovery messages; ordinary Run/test/debug output keeps its own pane.
    if (this._activeRunTransaction && this._activeRunTransaction.onOutput) {
      this._activeRunTransaction.onOutput(text, type);
      return;
    }
    if (!this.outputPre) return;
    var wrapper = document.createElement('span');
    wrapper.className = 'tvm-out-' + (type || 'stdout');
    // Parse ANSI escape codes (used by pytest, rich, click, colorama, etc.)
    // and render as styled child spans.  Plain text without ANSI codes goes
    // straight in via textContent so we don't pay the parsing cost on every
    // print() call.
    if (text && text.indexOf('\x1b[') !== -1) {
      _ansiToDom(text, wrapper, this._isDarkMode());
    } else {
      wrapper.textContent = text;
    }
    this.outputPre.appendChild(wrapper);
    var container = this.outputPre.parentElement;
    if (container) container.scrollTop = container.scrollHeight;
  };

  // ANSI -> DOM parser. Handles SGR (Select Graphic Rendition) sequences:
  //   \x1b[<n>;<n>;…m  set color/style attributes
  //   \x1b[<n>m        single attribute
  //   \x1b[m / \x1b[0m reset all
  // Everything else (cursor moves, clears, etc.) is dropped — we just want
  // colors. This is sufficient for pytest, rich, click, colorama output.
  //
  // Two palettes: a darker "light-theme-friendly" set tuned for readability
  // on white backgrounds, and a brighter "dark-theme" set. Both are taken
  // from VS Code's terminal palette — battle-tested for legibility.
  var _ANSI_LIGHT = {
    fg: {
      30: '#000000', 31: '#cd3131', 32: '#00bc00', 33: '#949800',
      34: '#0451a5', 35: '#bc05bc', 36: '#0598bc', 37: '#555555',
      90: '#666666', 91: '#cd3131', 92: '#14ce14', 93: '#b5ba00',
      94: '#0451a5', 95: '#bc05bc', 96: '#0598bc', 97: '#a5a5a5',
    },
    bg: {
      40: '#000000', 41: '#cd3131', 42: '#00bc00', 43: '#949800',
      44: '#0451a5', 45: '#bc05bc', 46: '#0598bc', 47: '#cccccc',
      100: '#666666', 101: '#cd3131', 102: '#14ce14', 103: '#b5ba00',
      104: '#0451a5', 105: '#bc05bc', 106: '#0598bc', 107: '#dddddd',
    },
  };
  var _ANSI_DARK = {
    fg: {
      30: '#666666', 31: '#f14c4c', 32: '#23d18b', 33: '#f5f543',
      34: '#3b8eea', 35: '#d670d6', 36: '#29b8db', 37: '#e5e5e5',
      90: '#888888', 91: '#ff6b6b', 92: '#5af78e', 93: '#fffd76',
      94: '#5fb3ff', 95: '#ff8aff', 96: '#56d4f0', 97: '#ffffff',
    },
    bg: {
      40: '#000000', 41: '#cd3131', 42: '#0dbc79', 43: '#e5e510',
      44: '#2472c8', 45: '#bc3fbc', 46: '#11a8cd', 47: '#e5e5e5',
      100: '#666666', 101: '#f14c4c', 102: '#23d18b', 103: '#f5f543',
      104: '#3b8eea', 105: '#d670d6', 106: '#29b8db', 107: '#ffffff',
    },
  };

  function _ansiToDom(text, parent, isDark) {
    var palette = isDark ? _ANSI_DARK : _ANSI_LIGHT;
    var fgMap = palette.fg, bgMap = palette.bg;
    // Match SGR escape sequences:  ESC '[' digits/semicolons 'm'
    var re = /\x1b\[([0-9;]*)m/g;
    var lastIdx = 0;
    var style = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false };
    var match;
    function emit(chunk) {
      if (!chunk) return;
      var span = document.createElement('span');
      var css = '';
      if (style.fg) css += 'color:' + style.fg + ';';
      if (style.bg) css += 'background:' + style.bg + ';';
      if (style.bold) css += 'font-weight:bold;';
      if (style.dim) css += 'opacity:0.6;';
      if (style.italic) css += 'font-style:italic;';
      if (style.underline) css += 'text-decoration:underline;';
      if (css) span.style.cssText = css;
      span.textContent = chunk;
      parent.appendChild(span);
    }
    while ((match = re.exec(text)) !== null) {
      emit(text.substring(lastIdx, match.index));
      var codes = match[1] === '' ? [0] : match[1].split(';').map(function (s) { return parseInt(s, 10) || 0; });
      // Walk codes; some are stateful (38;5;N for 256-color, 38;2;R;G;B for truecolor).
      for (var i = 0; i < codes.length; i++) {
        var c = codes[i];
        if (c === 0)               { style = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false }; continue; }
        if (c === 1)               { style.bold = true; continue; }
        if (c === 2)               { style.dim = true; continue; }
        if (c === 3)               { style.italic = true; continue; }
        if (c === 4)               { style.underline = true; continue; }
        if (c === 22)              { style.bold = false; style.dim = false; continue; }
        if (c === 23)              { style.italic = false; continue; }
        if (c === 24)              { style.underline = false; continue; }
        if (c === 39)              { style.fg = null; continue; }
        if (c === 49)              { style.bg = null; continue; }
        if (fgMap[c])              { style.fg = fgMap[c]; continue; }
        if (bgMap[c])              { style.bg = bgMap[c]; continue; }
        // 38;5;N (256-color fg) / 48;5;N (256-color bg)
        if (c === 38 && codes[i + 1] === 5) { style.fg = _xterm256(codes[i + 2]); i += 2; continue; }
        if (c === 48 && codes[i + 1] === 5) { style.bg = _xterm256(codes[i + 2]); i += 2; continue; }
        // 38;2;R;G;B (truecolor)
        if (c === 38 && codes[i + 1] === 2) {
          style.fg = 'rgb(' + codes[i + 2] + ',' + codes[i + 3] + ',' + codes[i + 4] + ')';
          i += 4; continue;
        }
        if (c === 48 && codes[i + 1] === 2) {
          style.bg = 'rgb(' + codes[i + 2] + ',' + codes[i + 3] + ',' + codes[i + 4] + ')';
          i += 4; continue;
        }
        // Unknown — skip
      }
      lastIdx = match.index + match[0].length;
    }
    emit(text.substring(lastIdx));
  }

  // Map xterm 256-color palette index to CSS color.
  function _xterm256(n) {
    if (n < 16) {
      var basic = ['#000','#a00','#0a0','#a50','#00a','#a0a','#0aa','#aaa',
                   '#555','#f55','#5f5','#ff5','#55f','#f5f','#5ff','#fff'];
      return basic[n];
    }
    if (n < 232) {
      n -= 16;
      var r = Math.floor(n / 36), g = Math.floor((n % 36) / 6), b = n % 6;
      var lvl = [0, 95, 135, 175, 215, 255];
      return 'rgb(' + lvl[r] + ',' + lvl[g] + ',' + lvl[b] + ')';
    }
    var v = 8 + (n - 232) * 10;
    return 'rgb(' + v + ',' + v + ',' + v + ')';
  }

  TutorialCode.prototype._clearOutput = function () {
    if (this.outputPre) this.outputPre.innerHTML = '';
    if (this._compilerResultHost) this._compilerResultHost.replaceChildren();
    if (this._tlaController) this._tlaController.reset();
    if (this._aadlController) this._aadlController.reset();
  };

  TutorialCode.prototype._setRunTransactionControls = function (state, label) {
    if (state === 'running' && this._debuggerCtl && this._debuggerCtl.session &&
        this._activeRunTransaction && this._activeRunTransaction.kind === 'interpreter') {
      return;
    }
    var acceptRunBtn = this.root && this.root.querySelector('.tvm-smalltalk-accept-run-btn');
    if (acceptRunBtn) acceptRunBtn.disabled = state === 'running' || state === 'unavailable' || state === 'restarting';
    var runBtn = this.root && this.root.querySelector('.tvm-run-btn');
    var testRunBtn = this.root && this.root.querySelector('.tvm-test-run-btn');
    var stopBtn = this.root && this.root.querySelector('.tvm-stop-btn');
    if (state === 'running' || state === 'restarting') {
      if (this.config.backend === 'shell-pipeline' && document.activeElement === runBtn) this._shellPipelineRestoreRunFocus = true;
      if (this.config.backend === 'tla' && document.activeElement === runBtn) this._tlaRestoreRunFocus = true;
      if (this.config.backend === 'aadl' && document.activeElement === runBtn) this._aadlRestoreRunFocus = true;
      if (runBtn) {
        runBtn.disabled = true;
        this._renderRunButtonLabel(runBtn, label || (state === 'restarting'
          ? '\u23f3 Restarting\u2026'
          : '\u23f3 Running\u2026'));
      }
      if (testRunBtn) {
        testRunBtn.disabled = true;
        if (state === 'running' && this._activeRunTransaction &&
            this._activeRunTransaction.kind === 'test-file') {
          testRunBtn.textContent = '\u23f3 Testing\u2026';
        }
      }
      if (stopBtn) stopBtn.style.display = state === 'running' ? 'inline-block' : 'none';
      return;
    }
    if (state === 'unavailable') {
      if (runBtn) {
        runBtn.disabled = true;
        this._renderRunButtonLabel(runBtn, 'Runtime unavailable');
      }
      if (testRunBtn) testRunBtn.disabled = true;
      if (stopBtn) stopBtn.style.display = 'none';
      return;
    }
    if (runBtn) {
      var debugging = this._debuggerCtl && this._debuggerCtl.session;
      runBtn.disabled = !!debugging;
      this._renderRunButtonLabel(runBtn, '\u25b6 ' + this._effectiveRunLabel());
    }
    if (testRunBtn) {
      testRunBtn.disabled = false;
      testRunBtn.textContent = '\u2713 Test';
    }
    if (stopBtn) stopBtn.style.display = 'none';
    if (this._javaRestoreRunFocus && runBtn && !runBtn.disabled) {
      this._javaRestoreRunFocus = false;
      runBtn.focus();
    }
    if (this._compilerRestoreRunFocus && runBtn && !runBtn.disabled) {
      this._compilerRestoreRunFocus = false;
      runBtn.focus();
    }
    if (this._tlaRestoreRunFocus) {
      this._tlaRestoreRunFocus = false;
      if (runBtn && !runBtn.disabled && (document.activeElement === document.body || document.activeElement === stopBtn || document.activeElement === runBtn)) runBtn.focus();
    }
    if (this._aadlRestoreRunFocus) {
      this._aadlRestoreRunFocus = false;
      if (runBtn && !runBtn.disabled && (document.activeElement === document.body || document.activeElement === stopBtn || document.activeElement === runBtn)) runBtn.focus();
    }
    if (this._shellPipelineRestoreRunFocus) {
      this._shellPipelineRestoreRunFocus = false;
      if (runBtn && !runBtn.disabled && (document.activeElement === document.body || document.activeElement === stopBtn || document.activeElement === runBtn)) runBtn.focus();
    }
  };

  TutorialCode.prototype._handleRunTransactionFailure = function (run, error) {
    var reason = error && error.reason;
    if (reason !== 'terminated' && error?.name !== 'AbortError' && !(error && error.runMessageShown)) {
      var fallback = {
        sql: 'SQL execution failed',
        prolog: 'Prolog execution failed',
        java: 'Java execution failed',
        haskell: 'Haskell execution failed',
        pyodide: 'Could not run Python code',
        webcontainer: 'Node execution failed',
        browser: 'JavaScript execution failed',
      }[run.backend] || 'Execution failed';
      this._appendOutput('\n\u2717 ' + (error && error.message || fallback) + '\n', 'err');
    }
    var recovery = this._workerRestartPromise || this._haskellRestartPromise;
    return recovery ? Promise.resolve(recovery).catch(function () {}) : Promise.resolve();
  };

  TutorialCode.prototype._finalizeRunTransaction = function (run) {
    if (this._activeRunTransaction !== run) return;
    this._activeRunTransaction = null;
    var workerBacked = run.backend === 'pyodide' || run.backend === 'sql' ||
      run.backend === 'prolog' || run.backend === 'cpp' || run.backend === 'haskell';
    this._setRunTransactionControls(workerBacked && !this.booted ? 'unavailable' : 'idle');
  };

  TutorialCode.prototype._startExecutionTransaction = function (run, execute, label) {
    if (this._activeRunTransaction) return this._activeRunTransaction.promise;
    this._activeRunTransaction = run;
    this._setRunTransactionControls('running', label);

    var self = this;
    var execution;
    try {
      execution = execute();
    } catch (error) {
      execution = Promise.reject(error);
    }
    run.promise = Promise.resolve(execution).then(function (result) {
      return result !== false;
    }, function (error) {
      return self._handleRunTransactionFailure(run, error).then(function () { return false; });
    }).then(function (succeeded) {
      self._finalizeRunTransaction(run);
      return succeeded;
    }, function (error) {
      // Failure reporting must never strand the atomic guard or controls.
      self._finalizeRunTransaction(run);
      console.error('TutorialCode run finalization error:', error);
      return false;
    });
    return run.promise;
  };

  TutorialCode.prototype._runCurrentFile = function (options) {
    if (!this.runEnabled) return Promise.resolve(false);
    // The output (and the code it comes from) must be in view.
    this._notifyCodeRequested('run');
    if (this._activeRunTransaction) return this._activeRunTransaction.promise;
    if ((this.config.backend === 'java' || this.config.backend === 'cpp' || this.config.backend === 'haskell' || this.config.backend === 'prolog' || this.config.backend === 'smalltalk' || this.config.backend === 'compiler' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'c4' || this.config.backend === 'shell-pipeline') && this._testRunInFlight) return Promise.resolve(false);
    if ((this.config.backend === 'java' || this.config.backend === 'compiler' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'c4' || this.config.backend === 'shell-pipeline') && this._activeStepLoadRequest) return Promise.resolve(false);
    if (this._javaSession && this._debuggerCtl?.session) return Promise.resolve(false);
    if (this._haskellInterpreter) this._haskellInterpreter.showOutput();
    if (this._prologInterpreter) {
      if (this._activeStepLoadRequest || this._workerRestartPromise || (this._debuggerCtl && this._debuggerCtl.session)) return Promise.resolve(false);
      this._prologInterpreter.showOutput();
    }

    var stepIndex = this.currentStep >= 0 ? this.currentStep : 0;
    var step = this.steps[stepIndex];
    var runFiles = this._stepRunFiles(step);
    if (this.config.backend !== 'smalltalk' && this.config.backend !== 'shell-pipeline' && !this.activeFileName && !runFiles.length) return Promise.resolve(false);
    var run = {
      id: ++this._runSequence,
      kind: 'run-file',
      acceptDrafts: !!(options && options.acceptDrafts),
      tlaOperation: options && options.tlaOperation || 'check',
      stepIndex: stepIndex,
      step: step,
      runFiles: runFiles,
      filename: runFiles[0] || this.activeFileName,
      backend: this.config.backend,
      promise: null,
    };
    var self = this;
    return this._startExecutionTransaction(run, function () {
      return self._executeCurrentFileRun(run);
    });
  };

  TutorialCode.prototype._executeCurrentFileRun = function (run) {
    var self = this;
    var step = run.step;
    if (this._mixedBackendMode) {
      var requestedBackend = this._stepRequestedBackend(step);
      if (this.config.backend !== this._effectiveBackend(requestedBackend)) {
        return this._ensureBackendReady(requestedBackend).then(function () {
          if (self.currentStep !== run.stepIndex) return false;
          run.backend = self.config.backend;
          return self._executeCurrentFileRun(run);
        });
      }
    }
    if (this.currentStep !== run.stepIndex) return Promise.resolve(false);
    var backend = this.config.backend;
    run.backend = backend;
    var runFiles = run.runFiles;
    var filename = run.filename;

    if (backend === 'java') return this._javaSession.run(run);
    if (backend === 'smalltalk') return this._runSmalltalk(run);
    if (backend === 'compiler') return this._runCompiler(run);
    if (backend === 'tla') return this._runTLA(run);
    if (backend === 'aadl') return this._runAADL(run);
    // The C4 workspace has no program to run: Ctrl/Cmd+Enter and Test My Work run the step's checks.
    if (backend === 'c4') return Promise.resolve(false);
    if (backend === 'shell-pipeline') return this._runShellPipeline(run);

    if (backend === 'v86') {
      return this._syncFileToBackend(filename).then(function () { return false; });
    }

    if (backend === 'browser') {
      var code = this.editorModels[filename] ? this.editorModels[filename].model.getValue() : '';
      self._clearOutput();
      self._appendOutput('\u25b6 ' + filename + '\n', 'info');
      // Read argv from the visible args input (when has_args is set on the step)
      // so the browser-sandbox fallback gets the same `process.argv` as the
      // real WebContainer would.
      var browserArgv = [];
      var bArgsInp = self.root.querySelector('.tvm-args-input');
      if (bArgsInp && bArgsInp.style.display !== 'none' && bArgsInp.value.trim() !== '') {
        var bm = bArgsInp.value.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
        browserArgv = bm.map(function (s) { return s.replace(/^"|"$/g, ''); });
      }
      return self._runBrowserCode(code, function (text, kind) {
        self._appendOutput(text, kind === 'stderr' ? 'err' : 'out');
      }, null, undefined, { argv: browserArgv, scriptPath: filename }).then(function (outcome) {
        return !!(outcome && outcome.ok);
      });
    }

    if (backend === 'webcontainer') {
      self._clearOutput();
      self._appendOutput('\u25b6 ' + filename + '\n', 'info');
      return self._runWebContainerNodeFile(filename, {
        serverStep: !!(step && step.http_client),
        timeout: step && step.http_client ? undefined : WORKER_EXECUTION_TIMEOUT_MS,
        echoOutput: true,
      }).then(function (result) {
        if (result && result.exitCode !== 0) {
          self._appendOutput('\n\u2717 Node exited with code ' + result.exitCode + '\n', 'err');
          return false;
        }
        return true;
      });
    }

    if (backend === 'sql') {
      var sqlPath = '/tutorial/' + filename;
      return this._syncFileToBackend(filename).then(function () {
        self._clearOutput();
        self._appendOutput('\u25b6 ' + filename + '\n', 'info');
        return self._runWorkerExecution(
          { type: 'run', path: sqlPath },
          '\u23f3 Running\u2026'
        ).then(function (msg) {
          if (msg.exitCode !== 0) self._appendOutput('\n\u2717 Error\n', 'err');
        });
      });
    }

    if (backend === 'prolog') {
      var plPath = '/tutorial/' + filename;
      return this._syncFileToBackend(filename).then(function () {
        self._clearOutput();
        self._appendOutput('\u25b6 ' + filename + '\n', 'info');
        var query = (step.default_query || '').trim();
        if (query) self._appendOutput('?- ' + query + '\n', 'info');
        return self._runWorkerExecution(
          { type: 'run', path: plPath, query: query },
          '\u23f3 Running\u2026'
        ).then(function (msg) {
          if (msg.exitCode !== 0 && !query) self._appendOutput('\n\u2717 Error\n', 'err');
        });
      });
    }

    if (backend === 'cpp') {
      var compiledPath = '/tutorial/' + filename;
      // Include headers and other translation units from the workspace.
      var allFiles = Object.keys(self.editorModels);
      var syncChain = Promise.resolve();
      allFiles.forEach(function (f) {
        syncChain = syncChain.then(function () { return self._syncFileToBackend(f); });
      });
      return syncChain.then(function () {
        self._clearOutput();
        self._appendOutput('\u25b6 ' + filename + '\n', 'info');
        return self._runWorkerExecution(
          { type: 'run', path: compiledPath },
          '\u23f3 Compiling\u2026'
        ).then(function (msg) {
          if (msg.exitCode === 0) {
            self._appendOutput('\n\u2713 Done\n', 'info');
          } else {
            self._appendOutput('\n\u2717 Exited with error\n', 'err');
          }
        });
      });
    }

    if (backend === 'haskell') {
      if (!self._haskellCycles.check(filename)) return Promise.resolve(false);
      var haskellPath = '/tutorial/' + filename;
      // Sync the complete workspace so imports resolve just as they do in a
      // local Haskell project, even when the active file is not Main.hs.
      var haskellFiles = Object.keys(self.editorModels);
      var haskellSyncChain = Promise.resolve();
      haskellFiles.forEach(function (file) {
        haskellSyncChain = haskellSyncChain.then(function () {
          return self._syncFileToBackend(file);
        });
      });
      return haskellSyncChain.then(function () {
        self._clearOutput();
        self._appendOutput('\u25b6 ' + filename + '\n', 'info');
        self._setRunTransactionControls('running', '\u23f3 Compiling\u2026');
        return self._requestWorker(
          { type: 'run', path: haskellPath },
          { timeoutMs: self._haskellExecutionTimeoutMs }
        ).then(function (msg) {
          if (msg.error) self._appendOutput(msg.error + '\n', 'err');
          if (msg.exitCode === 0) {
            self._appendOutput('\n\u2713 Done\n', 'info');
          } else {
            self._appendOutput('\n\u2717 Exited with error\n', 'err');
          }
          return msg.exitCode === 0;
        }).catch(function (error) {
          if (error && error.reason === 'timeout') {
            self._appendOutput(
              '\n\u2717 Execution timed out; the Haskell runtime was restarted.\n',
              'err'
            );
            error.runMessageShown = true;
            return self._restartHaskellExecutor().then(function () {
              throw error;
            }, function () {
              throw error;
            });
          }
          throw error;
        });
      });
    }

    if (backend !== 'pyodide') return Promise.resolve(false);
    var pytestRunFiles = runFiles.length ? runFiles : [filename];
    var runAsPytest = self._pytestMode && pytestRunFiles.length > 0 &&
      pytestRunFiles.every(function (file) { return self._isPytestFile(file); });
    var path = '/tutorial/' + filename;

    // Sync first, then run
    var syncPromise = runAsPytest || self.config.syncFilesOnRun
      ? self._syncFilesToBackend(Object.keys(self.editorModels || {}))
      : self._syncFileToBackend(filename);

    return syncPromise.then(function () {
      self._clearOutput();
      var runLabel = runAsPytest ? pytestRunFiles.join(', ') : filename;
      self._appendOutput('\u25b6 ' + runLabel + (runAsPytest ? ' (pytest)' : '') + '\n', 'info');

      var runBtn = self.root.querySelector('.tvm-run-btn');
      var runningLabel = runAsPytest ? '\u23f3 Testing\u2026' : '\u23f3 Running\u2026';
      if (runBtn) { runBtn.disabled = true; runBtn.textContent = runningLabel; }

      if (runAsPytest) {
        // Run pytest on the file directly. The pytest module-cache patch from
        // setup_commands ensures fresh source on every invocation.
        var pytestArgs = pytestRunFiles.map(function (file) {
          return '/tutorial/' + self._normalizeRunFilename(file);
        }).concat(['-v']);
        var pyCode = 'import pytest; raise SystemExit(pytest.main(' +
          JSON.stringify(pytestArgs) + '))';
        return self._runWorkerExecution(
          { type: 'runCode', code: pyCode },
          runningLabel
        ).then(function (msg) {
          if (msg.exitCode === 0) {
            self._appendOutput('\n\u2713 All tests passed\n', 'info');
          } else {
            // pytest exits 1 on test failure, 2 on usage error, etc. \u2014 all "not green".
            self._appendOutput('\n\u2717 Tests failed\n', 'err');
          }
        });
      }

      var args = [];
      var argsInp = self.root.querySelector('.tvm-args-input');
      if (argsInp && argsInp.style.display !== 'none' && argsInp.value.trim() !== '') {
        var matches = argsInp.value.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
        args = matches.map(function (s) { return s.replace(/^"|"$/g, ''); });
      }

      if (self._interruptBuffer) self._interruptBuffer[0] = 0;
      var execution = self._runWorkerExecution(
        { type: 'run', path: path, args: args },
        runningLabel
      );
      self._pyodideRunInFlight = execution;
      return execution.then(function (msg) {
        if (msg.exitCode === 0) {
          self._appendOutput('\n\u2713 Done\n', 'info');
        } else {
          self._appendOutput('\n\u2717 Exited with error\n', 'err');
        }
        if (self.config.onRunComplete) {
          self.config.onRunComplete({ exitCode: msg.exitCode, readFile: self._readWorkerFile.bind(self) });
        }
      }).finally(function () {
        if (self._pyodideRunInFlight === execution) self._pyodideRunInFlight = null;
      });
    });
  };

  // Inline Test button — runs `step.test_file` and streams output to the
  // same output panel as Run. Learner-authored test files do not award lesson credit.
  TutorialCode.prototype._runTestFile = function () {
    if (this._activeRunTransaction) return this._activeRunTransaction.promise;
    var stepIndex = this.currentStep >= 0 ? this.currentStep : 0;
    var step = this.steps[stepIndex];
    var testFile = step && step.test_file;
    var backend = this.config.backend;
    if (!testFile || !['webcontainer', 'browser', 'java'].includes(backend) ||
        (backend === 'java' && (this._testRunInFlight || this._activeStepLoadRequest || this._debuggerCtl?.session))) {
      return Promise.resolve(false);
    }

    var transaction = {
      id: ++this._runSequence,
      kind: 'test-file',
      stepIndex: stepIndex,
      step: step,
      filename: testFile,
      backend: backend,
      promise: null,
    };
    var self = this;
    return this._startExecutionTransaction(transaction, function () {
      return self._executeTestFileRun(transaction);
    }, '\u23f3 Testing\u2026');
  };

  TutorialCode.prototype._executeTestFileRun = function (transaction) {
    if (transaction.backend === 'java') return this._javaSession.run(transaction);
    var self = this;
    var testFile = transaction.filename;
    self._clearOutput();
    self._appendOutput('\u25b6 ' + testFile + '\n', 'info');

    if (transaction.backend === 'webcontainer') {
      return self._runWebContainerNodeFile(testFile, {
        echoOutput: true,
        skipArgsInput: true,
        timeout: WORKER_EXECUTION_TIMEOUT_MS,
      }).then(function (result) {
        if (result && result.exitCode === 0) {
          self._appendOutput('\n\u2713 Test run finished\n', 'info');
          return true;
        }
        self._appendOutput(
          '\n\u2717 Test run finished with failures (exit ' +
          (result && result.exitCode != null ? result.exitCode : '?') + ')\n',
          'err'
        );
        return false;
      });
    }

    var code = this.editorModels[testFile]
      ? this.editorModels[testFile].model.getValue()
      : '';
    return self._runBrowserCode(code, function (text, kind) {
      self._appendOutput(text, kind === 'stderr' ? 'err' : 'out');
    }, null, undefined, { argv: [], scriptPath: testFile }).then(function (outcome) {
      return !!(outcome && outcome.ok);
    });
  };

  TutorialCode.prototype._syncAllEditorFilesToWebContainer = function () {
    var self = this;
    var files = Object.keys(this.editorModels || {});
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () { return self._syncFileToBackend(file); });
    });
    return chain;
  };

  TutorialCode.prototype._runWebContainerNodeFile = function (filename, opts) {
    opts = opts || {};
    var self = this;
    if (!this._webcontainer) return Promise.reject(new Error('WebContainer is not ready yet'));
    var normalizedFilename = this._normalizeRunFilename(filename);
    if (!normalizedFilename) {
      return Promise.reject(new Error('Node entry file must stay inside the tutorial workspace'));
    }
    var runCwd = normalizeTutorialAbsolutePath(this._webcontainerCwd || '/tutorial') || '/tutorial';
    var cwdParts = runCwd.replace(/^\/tutorial\/?/, '').split('/').filter(function (part) {
      return !!part;
    });
    var fileParts = normalizedFilename.split('/');
    var commonParts = 0;
    while (commonParts < cwdParts.length && commonParts < fileParts.length &&
           cwdParts[commonParts] === fileParts[commonParts]) {
      commonParts++;
    }
    var entryParts = cwdParts.slice(commonParts).map(function () { return '..'; })
      .concat(fileParts.slice(commonParts));
    var nodeEntryPath = entryParts.join('/') || '.';
    if (nodeEntryPath.charAt(0) === '-') nodeEntryPath = './' + nodeEntryPath;
    if (this._webcontainerRunProcess) {
      try { this._webcontainerRunProcess.kill(); } catch (e) { }
      if (this._webcontainerRunFinish) this._webcontainerRunFinish(130);
      this._webcontainerRunProcess = null;
    }
    // Read user-typed argv from the visible args input. Tests skip this so
    // a stray Run-button arg can't leak into the Test pass-state.
    var nodeArgs = [nodeEntryPath];
    if (!opts.skipArgsInput && self.root) {
      var argsInp = self.root.querySelector('.tvm-args-input');
      if (argsInp && argsInp.style.display !== 'none' && argsInp.value.trim() !== '') {
        var matches = argsInp.value.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
        var extra = matches.map(function (s) { return s.replace(/^"|"$/g, ''); });
        nodeArgs = nodeArgs.concat(extra);
      }
    } else if (Array.isArray(opts.extraArgs) && opts.extraArgs.length) {
      nodeArgs = nodeArgs.concat(opts.extraArgs);
    }
    return this._syncAllEditorFilesToWebContainer()
      .then(function () { return self._ensureWebContainerNodeRuntime(); })
      .then(function () {
        return self._webcontainer.spawn('node', nodeArgs, {
          cwd: runCwd,
        });
      })
      .then(function (proc) {
        self._webcontainerRunProcess = proc;
        var output = '';
        var reader = proc.output.getReader();
        var settled = false;
        var runTimer = null;
        return new Promise(function (resolve) {
          function finish(exitCode) {
            if (settled) return;
            settled = true;
            if (runTimer) clearTimeout(runTimer);
            if (self._webcontainerRunProcess === proc) self._webcontainerRunProcess = null;
            if (self._webcontainerRunFinish === finish) self._webcontainerRunFinish = null;
            try { reader.cancel(); } catch (e) { }
            resolve({ exitCode: exitCode == null ? 0 : exitCode, output: output });
          }
          self._webcontainerRunFinish = finish;
          (function readLoop() {
            reader.read().then(function (result) {
              if (result.done) return;
              var text = result.value || '';
              output += text;
              if (opts.echoOutput) self._appendOutput(text, 'out');
              readLoop();
            }).catch(function () {});
          })();
          proc.exit.then(function (exitCode) {
            finish(exitCode);
          }).catch(function () {
            finish(1);
          });
          if (opts.serverStep) {
            runTimer = setTimeout(function () {
              if (opts.keepAlive) return;
              try { proc.kill(); } catch (e) { }
              finish(0);
            }, opts.serverTimeout || 3600000);
          } else if (opts.timeout) {
            runTimer = setTimeout(function () {
              try { proc.kill(); } catch (e) { }
              finish(124);
            }, opts.timeout);
          }
        });
      });
  };

  // Match `test_*.py` (prefix convention) or `*_test.py` (suffix convention).
  TutorialCode.prototype._isPytestFile = function (filename) {
    if (!filename) return false;
    var base = filename.split('/').pop();
    return /^test_.+\.py$/i.test(base) || /_test\.py$/i.test(base);
  };

  TutorialCode.prototype._normalizeRunFilename = function (filename) {
    var raw = String(filename || '');
    if (raw.charAt(0) === '/') {
      if (!/^\/tutorial(?:\/|$)/.test(raw)) return '';
      raw = raw.replace(/^\/tutorial(?:\/|$)/, '');
    }
    if (!raw || raw.indexOf('\0') !== -1) return '';
    var parts = [];
    var escapedWorkspace = false;
    raw.split('/').forEach(function (part) {
      if (!part || part === '.') return;
      if (part === '..') {
        if (parts.length === 0) escapedWorkspace = true;
        else parts.pop();
        return;
      }
      parts.push(part);
    });
    return escapedWorkspace ? '' : parts.join('/');
  };

  TutorialCode.prototype._stepRunFiles = function (step) {
    var raw = [];
    if (step && Array.isArray(step.run_files) && step.run_files.length) raw = step.run_files;
    else if (step && step.run_file) raw = [step.run_file];
    else if (this.activeFileName) raw = [this.activeFileName];
    return raw.map(this._normalizeRunFilename).filter(function (file) { return !!file; });
  };

  // Authored Prolog paths may be workspace-relative or /tutorial/... absolute.
  // Normalize once so editors, Run, tests, solutions, and save/restore share
  // the same file identity. Clone specs rather than changing the input config.
  TutorialCode.prototype._normalizePrologStep = function (step) {
    var self = this;
    function normalizePath(path) {
      var filename = self._normalizeRunFilename(path);
      if (!filename) throw new Error('Prolog files must be inside /tutorial/: ' + path);
      return filename;
    }
    function normalizeFiles(files) {
      return files.map(function (file) {
        return Object.assign({}, file, { path: normalizePath(file.path) });
      });
    }
    var normalized = Object.assign({}, step);
    if (step.files) normalized.files = normalizeFiles(step.files);
    if (step.open_file) normalized.open_file = normalizePath(step.open_file);
    if (step.run_file) normalized.run_file = normalizePath(step.run_file);
    if (step.solution && step.solution.files) {
      normalized.solution = Object.assign({}, step.solution, {
        files: normalizeFiles(step.solution.files),
      });
    }
    return normalized;
  };

  TutorialCode.prototype._syncFilesToBackend = function (filenames) {
    var self = this;
    var unique = [];
    (filenames || []).forEach(function (filename) {
      var normalized = self._normalizeRunFilename(filename);
      if (normalized && unique.indexOf(normalized) === -1) unique.push(normalized);
    });
    var chain = Promise.resolve();
    unique.forEach(function (filename) {
      chain = chain.then(function () { return self._syncFileToBackend(filename); });
    });
    return chain;
  };

  // The effective label for the Run button \u2014 "Test" when pytest mode is on
  // and the file(s) that would actually run (`run_files`, `run_file`, or
  // activeFileName) are test_*.py / *_test.py. Otherwise the configured
  // `run_label` (default "Run").
  TutorialCode.prototype._effectiveRunLabel = function () {
    if (this._pytestMode) {
      var step = this.steps && this.steps[this.currentStep >= 0 ? this.currentStep : 0];
      var runFiles = this._stepRunFiles(step);
      if (runFiles.length && runFiles.every(this._isPytestFile)) return 'Test';
    }
    return this._runLabel;
  };

  TutorialCode.prototype._renderRunButtonLabel = function (button, text) {
    if (this.config.backend !== 'smalltalk') { button.textContent = text; return; }
    var icon = /^[\u25b6\u23f3]\s*/.exec(text);
    var label = icon ? text.slice(icon[0].length) : text;
    button.setAttribute('aria-label', label);
    if (icon) {
      var decoration = document.createElement('span');
      decoration.setAttribute('aria-hidden', 'true'); decoration.textContent = icon[0].trim();
      button.replaceChildren(decoration, document.createTextNode(' ' + label));
    } else button.textContent = label;
  };

  // Refresh the Run button text in place. Called whenever the active file
  // changes so the label can flip between "Run" and "Test" as the student
  // switches tabs in pytest-mode tutorials.
  TutorialCode.prototype._refreshRunButtonLabel = function () {
    if (!this.root) return;
    var btn = this.root.querySelector('.tvm-run-btn');
    if (!btn || btn.disabled) return; // don't clobber "\u23f3 Running\u2026"
    this._renderRunButtonLabel(btn, '\u25b6 ' + this._effectiveRunLabel());
  };

  // ---- WebContainers backend -------------------------------------------------
  function webContainerCancellationError() {
    const error = new Error('WebContainer initialization was cancelled');
    error.reason = 'terminated';
    return error;
  }

  TutorialCode.prototype._loadWebContainerAPI = function () {
    // Under COEP=credentialless (set by the COI service worker), dynamic
    // `import()` of cross-origin ESM defaults to a no-cors fetch. Preloading
    // with CORS lets the import reuse a response whose integrity and origin
    // policy have already been checked.
    function preloadModule(url) {
      return new Promise(function (resolve, reject) {
        var existing = document.querySelector('link[rel="modulepreload"][href="' + url + '"]');
        if (existing) return resolve();
        var link = document.createElement('link');
        link.rel = 'modulepreload';
        link.href = url;
        link.crossOrigin = 'anonymous';
        var integrity = crossOriginIntegrity(url);
        if (integrity) link.integrity = integrity;
        link.onload = resolve;
        link.onerror = function () { reject(new Error('Failed to preload: ' + url)); };
        document.head.appendChild(link);
      });
    }

    return preloadModule(CDN.WEBCONTAINER)
      .then(function () { return import(CDN.WEBCONTAINER); })
      .catch(function (error) {
        var unavailable = error instanceof Error ? error : new Error(String(error));
        unavailable.webContainerUnavailable = true;
        throw unavailable;
      });
  };

  TutorialCode.prototype._teardownWebContainerInstance = function (instance) {
    if (!instance || typeof instance.teardown !== 'function') return Promise.resolve();
    try {
      return Promise.resolve(instance.teardown()).catch(function (error) {
        console.warn('[TutorialCode] WebContainer teardown failed:', error);
      });
    } catch (error) {
      console.warn('[TutorialCode] WebContainer teardown failed:', error);
      return Promise.resolve();
    }
  };

  /**
   * Bound the remote boot handshake. A promise may resolve after its timeout;
   * that late instance is torn down instead of leaking behind browser fallback.
   */
  TutorialCode.prototype._bootWebContainer = function (WebContainer, timeoutMs, signal) {
    var self = this;
    var limit = Math.max(1, Number(timeoutMs) || WEBCONTAINER_BOOT_TIMEOUT_MS);
    return new Promise(function (resolve, reject) {
      var settled = false;
      function finish(error, instance) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
        if (error) reject(error); else resolve(instance);
      }
      function onAbort() { finish(webContainerCancellationError()); }
      var timer = setTimeout(function () {
        var error = new Error('WebContainer boot timed out after ' + limit + ' ms');
        error.code = 'WEBCONTAINER_BOOT_TIMEOUT';
        error.webContainerUnavailable = true;
        finish(error);
      }, limit);
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
        if (signal.aborted) onAbort();
      }

      Promise.resolve().then(function () {
        if (settled || self._destroyed) throw webContainerCancellationError();
        if (!WebContainer || typeof WebContainer.boot !== 'function') {
          throw new Error('WebContainer API does not expose boot()');
        }
        return WebContainer.boot();
      }).then(function (instance) {
        if (settled || self._destroyed) {
          self._teardownWebContainerInstance(instance);
          if (!settled) finish(webContainerCancellationError());
          return;
        }
        finish(null, instance);
      }, function (reason) {
        if (settled) return;
        var error = reason instanceof Error ? reason : new Error(String(reason));
        error.webContainerUnavailable = true;
        finish(error);
      });
    });
  };

  TutorialCode.prototype._stopWebContainerShell = function () {
    var cleanup = [];
    if (this._shellInputDispose && typeof this._shellInputDispose.dispose === 'function') {
      try { this._shellInputDispose.dispose(); } catch (e) { /* already detached */ }
    }
    this._shellInputDispose = null;
    if (this._shellProcess) {
      try { this._shellProcess.kill(); } catch (e2) { /* already stopped */ }
    }
    if (this._shellOutputReader && typeof this._shellOutputReader.cancel === 'function') {
      try {
        cleanup.push(Promise.resolve(this._shellOutputReader.cancel()).catch(function () {}));
      } catch (e3) { /* already released */ }
    }
    if (this._shellInputWriter && typeof this._shellInputWriter.releaseLock === 'function') {
      try { this._shellInputWriter.releaseLock(); } catch (e4) { /* pending write */ }
    }
    this._shellProcess = null;
    this._shellWriter = null;
    this._shellInputWriter = null;
    this._shellOutputReader = null;
    return Promise.all(cleanup).then(function () {});
  };

  TutorialCode.prototype._disposeWebContainerRuntime = function () {
    this._webcontainerGeneration = (this._webcontainerGeneration || 0) + 1;
    const initialization = this._webcontainerInitController;
    this._webcontainerInitController = null;
    if (initialization) initialization.abort();
    var instance = this._webcontainer;
    this._webcontainer = null;
    if (this._webcontainerRunProcess) {
      try { this._webcontainerRunProcess.kill(); } catch (e) { /* already stopped */ }
      if (this._webcontainerRunFinish) this._webcontainerRunFinish(130);
      this._webcontainerRunProcess = null;
    }
    this._webcontainerRunFinish = null;
    if (typeof this._webcontainerServerReadyUnsub === 'function') {
      try { this._webcontainerServerReadyUnsub(); } catch (e2) { /* already detached */ }
    }
    this._webcontainerServerReadyUnsub = null;
    this._webcontainerServerUrls = {};
    this._webcontainerCwd = '/tutorial';
    this._webcontainerCommandQueue = Promise.resolve();
    this.booted = false;
    var self = this;
    return this._stopWebContainerShell().then(function () {
      return self._teardownWebContainerInstance(instance);
    });
  };

  TutorialCode.prototype._initWebContainer = function (setupCommandsOverride, loadingOptions) {
    var self = this;
    if (this._destroyed) return Promise.reject(webContainerCancellationError());
    const previousDisposal = this._webcontainerInitController
      ? this._disposeWebContainerRuntime() : Promise.resolve();
    const controller = new AbortController();
    const signal = controller.signal;
    this._webcontainerInitController = controller;
    this._webcontainerGeneration = (this._webcontainerGeneration || 0) + 1;
    function requireCurrentInitialization() {
      if (self._destroyed || signal.aborted || self._webcontainerInitController !== controller) {
        throw webContainerCancellationError();
      }
    }
    let rejectCancellation;
    const cancellation = new Promise(function (_resolve, reject) { rejectCancellation = reject; });
    function onAbort() { rejectCancellation(webContainerCancellationError()); }
    signal.addEventListener('abort', onAbort, { once: true });
    var setupCommands = Array.isArray(setupCommandsOverride)
      ? setupCommandsOverride
      : (self.setupCommands || []);
    this._showLoading('Booting WebContainers\u2026', loadingOptions);

    const initialization = previousDisposal.then(function () {
      requireCurrentInitialization();
      return self._loadWebContainerAPI();
    })
      .then(function (module) {
        requireCurrentInitialization();
        return self._bootWebContainer(module.WebContainer, self._webcontainerBootTimeoutMs, signal);
      })
      .then(function (wc) {
        try {
          requireCurrentInitialization();
        } catch (error) {
          // Cancellation may arrive after boot resolves but before this
          // continuation takes ownership of the returned instance.
          self._teardownWebContainerInstance(wc);
          throw error;
        }
        self._webcontainer = wc;
        self._webcontainerCwd = '/tutorial';
        self._webcontainerServerUrls = {};
        if (wc && typeof wc.on === 'function') {
          try {
            self._webcontainerServerReadyUnsub = wc.on('server-ready', function (port, url) {
              if (self._webcontainer !== wc || self._destroyed) return;
              self._webcontainerServerUrls[String(port)] = url;
              if (self._debuggerCtl && self._debuggerCtl.session && typeof self._debuggerCtl.setStatus === 'function') {
                self._debuggerCtl.setStatus('server running');
              }
            });
          } catch (e) { /* older WebContainer API shape */ }
        }

        return wc.fs.mkdir('tutorial', { recursive: true }).then(function () {
          requireCurrentInitialization();
          return self.config.useTerminal
            ? self._startWebContainerShell('/tutorial', signal)
            : Promise.resolve();
        });
      })
      .then(function () {
        requireCurrentInitialization();
        return self._runWebContainerCommands(setupCommands, {
          cwd: '/tutorial',
          label: 'WebContainer global setup',
          signal: signal,
        }).catch(function (error) {
          error.webContainerSetupFailure = true;
          throw error;
        });
      })
      .then(function () {
        requireCurrentInitialization();
        self.booted = true;
      });
    return Promise.race([initialization, cancellation]).finally(function () {
      signal.removeEventListener('abort', onAbort);
      if (self._webcontainerInitController === controller) self._webcontainerInitController = null;
    });
  };

  TutorialCode.prototype._startWebContainerShell = function (cwd, signal) {
    var self = this;
    const instance = this._webcontainer;
    var shellCwd = cwd || this._webcontainerCwd || '/tutorial';
    return instance.spawn('jsh', {
      cwd: shellCwd,
      terminal: { cols: self.term ? self.term.cols : 80, rows: self.term ? self.term.rows : 24 },
    }).then(function (process) {
      if (self._destroyed || self._webcontainer !== instance || (signal && signal.aborted)) {
        try { process.kill(); } catch (error) { /* already stopped */ }
        throw webContainerCancellationError();
      }
      self._shellProcess = process;

      var writer = process.input.getWriter();
      self._shellInputWriter = writer;
      self._shellWriter = { write: function (data) { return writer.write(data); } };
      if (self.term && typeof self.term.onData === 'function') {
        self._shellInputDispose = self.term.onData(function (data) {
          if (!self._canAcceptTerminalInput()) return;
          writer.write(data).catch(function () {});
        });
      }

      var reader = process.output.getReader();
      self._shellOutputReader = reader;
      (function readLoop() {
        reader.read().then(function (result) {
          if (result.done || self._shellOutputReader !== reader) return;
          if (self.term) self.term.write(result.value);
          readLoop();
        }).catch(function () { });
      })();
    });
  };

  TutorialCode.prototype._restartWebContainerShell = function (cwd) {
    var self = this;
    return this._stopWebContainerShell().then(function () {
      return self._startWebContainerShell(cwd);
    });
  };

  TutorialCode.prototype._runWebContainerCommands = function (commands, options) {
    var list = Array.isArray(commands) ? commands : [];
    var normalized = list.map(function (command) {
      return String(command || '').trim();
    }).filter(function (command) { return !!command; });
    if (normalized.length === 0) return Promise.resolve();

    // One shell preserves ordinary list semantics such as `cd project`
    // followed by `npm install`, while the shared primitive still serializes
    // the whole batch against every other background WebContainer command.
    return this._runWebContainerCommand(tutorialShellBatch(normalized), options);
  };

  /**
   * Execute one WebContainer shell command through the shared serialized queue.
   * The timeout covers spawn, output draining, and exit. Every failure rejects
   * with command context; callers never have to inspect an ignored exitCode.
   */
  TutorialCode.prototype._runWebContainerCommand = function (cmd, options) {
    options = options || {};
    var self = this;
    const signal = options.signal;
    var previous = this._webcontainerCommandQueue || Promise.resolve();
    var task = previous.catch(function () {}).then(function () {
      if (signal && signal.aborted) throw webContainerCancellationError();
      var wc = self._webcontainer;
      if (!wc) throw new Error('WebContainer is not ready yet');
      var timeoutMs = Math.max(1, Number(options.timeoutMs) || WEBCONTAINER_COMMAND_TIMEOUT_MS);
      var cwd = options.cwd || self._webcontainerCwd || '/tutorial';
      var label = options.label || 'WebContainer command';
      var command = 'set -e\n' + String(cmd);

      return new Promise(function (resolve, reject) {
        var settled = false;
        var process = null;
        var reader = null;
        var output = '';
        var decoder = new TextDecoder('utf-8');

        function cancelReader() {
          if (!reader || typeof reader.cancel !== 'function') return;
          try { Promise.resolve(reader.cancel()).catch(function () {}); }
          catch (e) { /* already released */ }
        }

        function fail(error, killProcess) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
          if (killProcess && process) {
            try { process.kill(); } catch (e) { /* already stopped */ }
          }
          cancelReader();
          reject(error);
        }
        function onAbort() { fail(webContainerCancellationError(), true); }

        function echo(text) {
          if (!options.echoOutput || !text) return;
          if (self.term) self.term.write(text);
          else self._appendOutput(text, 'out');
        }

        var timer = setTimeout(function () {
          var error = new Error(label + ' timed out after ' + timeoutMs + ' ms');
          error.code = 'WEBCONTAINER_COMMAND_TIMEOUT';
          fail(error, true);
        }, timeoutMs);
        if (signal) {
          signal.addEventListener('abort', onAbort, { once: true });
          if (signal.aborted) onAbort();
        }

        Promise.resolve().then(function () {
          if (settled) return null;
          return wc.spawn('sh', ['-c', command], { cwd: cwd });
        }).then(function (spawned) {
          if (!spawned) return;
          if (settled) {
            try { spawned.kill(); } catch (e) { /* timed out before spawn */ }
            return;
          }
          process = spawned;
          reader = process.output && process.output.getReader
            ? process.output.getReader()
            : null;

          var outputDone = Promise.resolve();
          if (reader) {
            outputDone = new Promise(function (resolveOutput, rejectOutput) {
              (function readLoop() {
                reader.read().then(function (result) {
                  if (result.done) {
                    var trailing = decoder.decode();
                    if (trailing) { output += trailing; echo(trailing); }
                    resolveOutput();
                    return;
                  }
                  var text = typeof result.value === 'string'
                    ? result.value
                    : decoder.decode(result.value, { stream: true });
                  output += text || '';
                  echo(text || '');
                  readLoop();
                }).catch(rejectOutput);
              })();
            });
          }

          return Promise.all([Promise.resolve(process.exit), outputDone]);
        }).then(function (result) {
          if (settled || !result) return;
          var exitCode = result[0];
          if (exitCode !== 0) {
            var detail = output.trim();
            var error = new Error(
              label + ' failed with exit code ' + exitCode +
              (detail ? ': ' + detail.slice(-2000) : '')
            );
            error.code = 'WEBCONTAINER_COMMAND_FAILED';
            error.exitCode = exitCode;
            error.output = output;
            fail(error, false);
            return;
          }
          settled = true;
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
          resolve({ exitCode: exitCode, output: output });
        }).catch(function (error) {
          fail(error instanceof Error ? error : new Error(String(error)), true);
        });
      });
    });

    // A failed command rejects its caller without poisoning later commands.
    this._webcontainerCommandQueue = task.catch(function () {});
    return task;
  };

  TutorialCode.prototype._ensureWebContainerNodeRuntime = function () {
    if (!this._webcontainer) return Promise.resolve();
    var wc = this._webcontainer;
    var expressPath = 'tutorial/node_modules/express/index.js';
    var shim = [
      "'use strict';",
      "const http = require('http');",
      "function parseQuery(search) {",
      "  const out = {};",
      "  if (!search) return out;",
      "  for (const part of search.split('&')) {",
      "    if (!part) continue;",
      "    const pieces = part.split('=');",
      "    const key = decodeURIComponent((pieces.shift() || '').replace(/\\+/g, ' '));",
      "    if (!key) continue;",
      "    out[key] = decodeURIComponent((pieces.join('=') || '').replace(/\\+/g, ' '));",
      "  }",
      "  return out;",
      "}",
      "function matchRoute(pattern, pathname) {",
      "  if (!pattern || pattern === '*') return {};",
      "  const pp = String(pattern).split('/');",
      "  const up = String(pathname).split('/');",
      "  if (pp.length !== up.length) return null;",
      "  const params = {};",
      "  for (let i = 0; i < pp.length; i++) {",
      "    if (pp[i] && pp[i][0] === ':') params[pp[i].slice(1)] = decodeURIComponent(up[i]);",
      "    else if (pp[i] !== up[i]) return null;",
      "  }",
      "  return params;",
      "}",
      "function makeRouter() {",
      "  const routes = [];",
      "  return {",
      "    get: (p, h) => routes.push({ method: 'GET', path: p, handler: h }),",
      "    post: (p, h) => routes.push({ method: 'POST', path: p, handler: h }),",
      "    put: (p, h) => routes.push({ method: 'PUT', path: p, handler: h }),",
      "    delete: (p, h) => routes.push({ method: 'DELETE', path: p, handler: h }),",
      "    all: (p, h) => ['GET', 'POST', 'PUT', 'DELETE'].forEach(method => routes.push({ method, path: p, handler: h })),",
      "    use: function(p, h) { if (typeof p === 'function') { h = p; p = '*'; } if (h && h.__routes) routes.push({ method: 'MOUNT', path: p, router: h.__routes }); else if (h) routes.push({ method: 'USE', path: p, handler: h }); },",
      "    __routes: routes",
      "  };",
      "}",
      "function decorateResponse(res) {",
      "  res.status = function(code) { this.statusCode = code; return this; };",
      "  res.json = function(obj) { if (!this.headersSent) this.setHeader('Content-Type', 'application/json'); this.end(JSON.stringify(obj, null, 2)); return this; };",
      "  res.send = function(body) { if (body && typeof body === 'object') return this.json(body); this.end(String(body)); return this; };",
      "  return res;",
      "}",
      "function dispatch(routes, req, res) {",
      "  const parsed = new URL(req.url, 'http://localhost');",
      "  req.path = parsed.pathname;",
      "  req.query = parseQuery(parsed.search.slice(1));",
      "  for (const route of routes) {",
      "    if (route.method === 'MOUNT') {",
      "      let sub = req.path;",
      "      if (sub === route.path) sub = '/';",
      "      else if (sub.indexOf(route.path + '/') === 0) sub = sub.slice(route.path.length);",
      "      else continue;",
      "      const prevPath = req.path;",
      "      req.path = sub;",
      "      for (const child of route.router) {",
      "        if (child.method !== req.method) continue;",
      "        const params = matchRoute(child.path, sub);",
      "        if (params !== null) { req.params = params; return child.handler(req, res); }",
      "      }",
      "      req.path = prevPath;",
      "    } else if (route.method === req.method) {",
      "      const params = matchRoute(route.path, req.path);",
      "      if (params !== null) { req.params = params; return route.handler(req, res); }",
      "    }",
      "  }",
      "  res.statusCode = 404;",
      "  res.end('Cannot ' + req.method + ' ' + req.path);",
      "}",
      "function express() {",
      "  const routes = [];",
      "  const app = makeRouter();",
      "  app.__routes = routes;",
      "  app.get = (p, h) => routes.push({ method: 'GET', path: p, handler: h });",
      "  app.post = (p, h) => routes.push({ method: 'POST', path: p, handler: h });",
      "  app.put = (p, h) => routes.push({ method: 'PUT', path: p, handler: h });",
      "  app.delete = (p, h) => routes.push({ method: 'DELETE', path: p, handler: h });",
      "  app.all = (p, h) => ['GET', 'POST', 'PUT', 'DELETE'].forEach(method => routes.push({ method, path: p, handler: h }));",
      "  app.use = function(p, h) { if (typeof p === 'function') { h = p; p = '*'; } if (h && h.__routes) routes.push({ method: 'MOUNT', path: p, router: h.__routes }); else if (h) routes.push({ method: 'USE', path: p, handler: h }); };",
      "  app.listen = function(port, host, cb) {",
      "    if (typeof host === 'function') { cb = host; host = undefined; }",
      "    const server = http.createServer((req, res) => {",
      "      decorateResponse(res);",
      "      let raw = '';",
      "      req.on('data', chunk => { raw += chunk; });",
      "      req.on('end', () => {",
      "        try { req.body = raw && /^\\s*[\\[{]/.test(raw) ? JSON.parse(raw) : raw; } catch (e) { req.body = raw; }",
      "        Promise.resolve(dispatch(routes, req, res)).catch(err => { if (!res.writableEnded) res.status(500).send(err && (err.stack || err.message) || String(err)); });",
      "      });",
      "    });",
      "    return server.listen(port, host, cb);",
      "  };",
      "  return app;",
      "}",
      "express.Router = makeRouter;",
      "express.json = () => (req, res, next) => next && next();",
      "module.exports = express;",
      ""
    ].join('\n');
    return wc.fs.readFile(expressPath, 'utf8')
      .then(function () {})
      .catch(function () {
        return wc.fs.mkdir('tutorial/node_modules/express', { recursive: true })
          .then(function () { return wc.fs.writeFile(expressPath, shim); });
      });
  };

  // ---- React backend (in-browser JSX live preview) --------------------------
  TutorialCode.prototype._initReactBackend = function () {
    this.booted = true;
    return Promise.resolve();
  };

  // ---- Browser JS backend (in-browser JS runner with output panel) ----------
  TutorialCode.prototype._initBrowserBackend = function () {
    this.booted = true;
    return Promise.resolve();
  };

  /**
   * Run `code` in a disposable opaque-origin Worker.
   * Console output is forwarded via the Worker's private host channel.
   * `onOutput(text, 'stdout'|'stderr')` is called for each chunk. Completion
   * waits briefly after synchronous code for short async callbacks, while a
   * host-owned deadline can terminate even a Worker blocked in a tight loop.
   */
  TutorialCode.prototype._stopExecution = function () {
    if (this._javaSession) {
      this._javaRestoreRunFocus = document.activeElement === this.root.querySelector('.tvm-stop-btn');
      this._javaSession.stop();
      if (!this._activeTestRun) this._appendOutput('Execution stopped.\n', 'info');
      return;
    }
    if (this._aadlController) {
      this._aadlRestoreRunFocus = document.activeElement === this.root.querySelector('.tvm-stop-btn');
      this._aadlController.stop();
      return;
    }
    if (this._tlaController) {
      this._tlaRestoreRunFocus = document.activeElement === this.root.querySelector('.tvm-stop-btn');
      this._tlaController.stop();
      return;
    }
    if (this.config.backend === 'shell-pipeline') return this._stopShellPipeline();
    if (this._compilerAdapter) {
      this._compilerRestoreRunFocus = document.activeElement === this.root.querySelector('.tvm-stop-btn');
      this._compilerAdapter.cancel();
      this._appendOutput('Compiler run stopped. You can edit the rules and run again.\n', 'info');
      return;
    }
    if (this._smalltalkAdapter) {
      if (this._activeTestRun) {
        this._activeTestRun.smalltalkStopped = true;
        this._activeTestRun.smalltalkRestoreFocus = document.activeElement === this.root.querySelector('.tvm-stop-btn');
      }
      this._smalltalkAdapter.stop();
      this._appendOutput(this._activeTestRun ? 'Checks stopped; live session preserved.\n' : 'Execution stopped; live session resets before its next use.\n', 'info');
      return;
    }
    if (this._prologInterpreter && this._prologInterpreter.busy) {
      this._prologInterpreter.interrupt();
      return;
    }
    if (this.config.backend === 'haskell' && this._worker) {
      this._appendOutput('\nExecution stopped; restarting the Haskell runtime.\n', 'info');
      this._restartHaskellExecutor().catch(function () {});
      return;
    }
    if (this._isRestartableWorkerBackend(this.config.backend) && this._worker) {
      var workerStopBtn = this.root && this.root.querySelector('.tvm-stop-btn');
      var self = this;
      var restart = function () {
        self._restoreRunFocusAfterWorkerRestart = document.activeElement === workerStopBtn;
        self._appendOutput(
          '\nExecution stopped; restarting the ' + backendLabel(self.config.backend) + ' runtime.\n',
          'info'
        );
        self._restartWorkerBackend('Execution stopped by the learner').catch(function () {});
      };
      if (this.config.interruptibleRuns && this._interruptPyodideRun(restart)) return;
      restart();
      return;
    }
    if (this._webcontainerRunProcess) {
      try { this._webcontainerRunProcess.kill(); } catch (e) { }
      if (this._webcontainerRunFinish) this._webcontainerRunFinish(130);
      this._webcontainerRunProcess = null;
    }
    if (this._jsFinish) {
      this._jsFinish(true, 'stopped');
    }
  };

  TutorialCode.prototype._createOpaqueBrowserRunnerWorker = function () {
    var source = '(' + browserRunnerWorkerMain.toString() + ')();\n' +
      '//# sourceURL=/js/tutorial-browser-runner-worker.js';
    var workerUrl = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(source);
    return new Worker(workerUrl, { name: 'SEBook browser learner runtime' });
  };

  TutorialCode.prototype._runBrowserCode = function (code, onOutput, onDone, timeoutOverride, opts) {
    opts = opts || {};
    if (this._jsFinish) this._jsFinish(true, 'replaced');

    var self = this;
    var runId = ++this._jsRunnerMsgId;
    var step = this.steps[this.currentStep >= 0 ? this.currentStep : 0];
    var isServerStep = !!(step && (step.http_client === true || step.terminal === true));
    var hardTimeoutMs = timeoutOverride || (isServerStep ? 3600000 : 5000);
    var workerTimeoutMs = timeoutOverride || (isServerStep ? 3600000 : 5500);
    var worker = null;
    var graceTimer = null;
    var done = false;
    var resolveCompletion;
    var completion = new Promise(function (resolve) { resolveCompletion = resolve; });

    function finish(notifyCaller, reason) {
      if (done) return;
      done = true;
      if (graceTimer) clearTimeout(graceTimer);
      if (self._jsSafetyTimer) {
        clearTimeout(self._jsSafetyTimer);
        self._jsSafetyTimer = null;
      }
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        try { worker.terminate(); } catch (error) { /* already terminated */ }
      }
      if (self._jsRunnerWorker === worker) self._jsRunnerWorker = null;
      if (self._jsFinish === finish) self._jsFinish = null;
      var outcome = { ok: reason === 'complete', reason: reason || 'complete' };
      resolveCompletion(outcome);
      if (notifyCaller !== false && onDone) {
        try { onDone(outcome); }
        catch (error) { console.error('[TutorialCode] Browser completion callback failed:', error); }
      }
    }
    this._jsFinish = finish;

    var jsFiles = {};
    var fsFiles = {};
    Object.keys(this.editorModels || {}).forEach(function (filename) {
      var content = self.editorModels[filename].model.getValue();
      if (/\.js$/.test(filename)) jsFiles[filename] = content;
      else fsFiles[filename] = content;
    });

    try {
      worker = this._createOpaqueBrowserRunnerWorker();
      this._jsRunnerWorker = worker;
    } catch (error) {
      if (onOutput) onOutput(String(error && error.message || error) + '\n', 'stderr');
      finish(true, 'error');
      return completion;
    }

    worker.onmessage = function (event) {
      var message = event.data;
      if (!message || message.__jsrun !== true || message.__rid !== runId) return;
      if (message.type === 'done') {
        finish(true, 'complete');
        return;
      }
      if (message.type === 'sync_done') {
        if (!isServerStep && !graceTimer) {
          graceTimer = setTimeout(function () { finish(true, 'complete'); }, 200);
        }
        return;
      }
      if (message.type === 'http_response') {
        self._handleHttpResponse(message);
        return;
      }
      if (onOutput) {
        onOutput(message.text || '', message.type === 'stderr' ? 'stderr' : 'stdout');
      }
    };
    worker.onerror = function (event) {
      if (event && event.preventDefault) event.preventDefault();
      if (onOutput) onOutput(String(event && event.message || 'Browser worker failed') + '\n', 'stderr');
      finish(true, 'error');
    };
    worker.onmessageerror = function () {
      if (onOutput) onOutput('Browser worker returned an unreadable message\n', 'stderr');
      finish(true, 'error');
    };

    this._jsSafetyTimer = setTimeout(function () {
      if (onOutput) onOutput('\nExecution timed out and was stopped.\n', 'stderr');
      finish(true, 'timeout');
    }, hardTimeoutMs);

    try {
      worker.postMessage({
        type: 'run',
        runId: runId,
        code: String(code || ''),
        argv: opts.argv || [],
        scriptPath: opts.scriptPath || '',
        jsFiles: jsFiles,
        fsFiles: fsFiles,
        timeoutMs: workerTimeoutMs,
      });
    } catch (error) {
      if (onOutput) onOutput(String(error && error.message || error) + '\n', 'stderr');
      finish(true, 'error');
    }
    return completion;
  };

  TutorialCode.prototype._markReactPreviewReady = function (generation) {
    if (generation !== this._reactPreviewGeneration) return;
    this._reactPreviewReady = true;
    this._flushPendingReactPatch();
    this._settleReactPreviewWaiter(generation);
  };

  TutorialCode.prototype._settleReactPreviewWaiter = function (generation, error) {
    var waiter = this._reactPreviewReadyWaiters[generation];
    if (!waiter) return;
    if (!error && (!this._reactPreviewReady ||
        this._reactAssertionPortGeneration !== generation || !this._reactAssertionPort)) return;
    clearTimeout(waiter.timeoutId);
    if (waiter.signal) waiter.signal.removeEventListener('abort', waiter.onAbort);
    delete this._reactPreviewReadyWaiters[generation];
    waiter.callback(error);
  };

  TutorialCode.prototype._cancelReactPreviewWaiters = function (error) {
    Object.keys(this._reactPreviewReadyWaiters).forEach(function (generation) {
      this._settleReactPreviewWaiter(generation, error);
    }, this);
  };

  TutorialCode.prototype._flushPendingReactPatch = function () {
    var payload = this._pendingReactPatch;
    if (!this._reactPreviewReady || !payload) return;
    if (payload.generation !== this._reactPreviewGeneration) {
      this._pendingReactPatch = null;
      return;
    }

    this._pendingReactPatch = null;
    try {
      this._previewFrame.contentWindow.postMessage(payload, '*');
    } catch (error) {
      this._reactPreviewReady = false;
      this._rebuildReactPreview();
    }
  };

  TutorialCode.prototype._closeReactAssertionBroker = function () {
    this._reactAssertionRequests.forEach(function (finish) {
      finish(new Error('React assertion cancelled because its preview was closed'));
    });
    if (this._reactAssertionPort) {
      try { this._reactAssertionPort.close(); } catch (error) { /* already closed */ }
    }
    this._reactAssertionPort = null;
    this._reactAssertionPortGeneration = -1;
  };

  TutorialCode.prototype._acceptReactAssertionBroker = function (event, message) {
    var transferredPort = event.ports && event.ports[0];
    var isCurrentPreview = event.source === this._previewFrame.contentWindow &&
      message.generation === this._reactPreviewGeneration;

    // The repository-owned broker posts first, before learner scripts run.
    // Accepting exactly one port prevents later learner messages from
    // replacing the private assertion capability.
    if (!isCurrentPreview || this._reactAssertionPort || !transferredPort) {
      if (transferredPort) {
        try { transferredPort.close(); } catch (error) { /* already closed */ }
      }
      return;
    }

    this._reactAssertionPort = transferredPort;
    this._reactAssertionPortGeneration = message.generation;
    this._reactAssertionPort.start();
    this._settleReactPreviewWaiter(message.generation);
  };

  TutorialCode.prototype._replaceReactPreviewFrame = function (srcdoc) {
    var oldFrame = this._previewFrame;
    var replacement = oldFrame.cloneNode(false);
    replacement.removeAttribute('src');
    replacement.removeAttribute('srcdoc');
    replacement.srcdoc = srcdoc;

    if (this._previewFrameSync) {
      try { oldFrame.removeEventListener('load', this._previewFrameSync); } catch (error) { /* detached */ }
    }
    oldFrame.parentNode.replaceChild(replacement, oldFrame);
    this._previewFrame = replacement;
    if (this._previewFrameSync) replacement.addEventListener('load', this._previewFrameSync);
  };

  TutorialCode.prototype._reactPreviewHasActiveTest = function () {
    return !!(this._studentPlaywrightRun || this._playwrightRunController ||
      (this._activeTestRun && this.config.backend === 'react'));
  };

  // The callback succeeds only after this generation's initial render and
  // private assertion broker are ready. Cancellation and deadlines are errors.
  TutorialCode.prototype._rebuildReactPreview = function (onReady, stepOverride, fileSnapshot, options) {
    options = options || {};
    if (!this._previewFrame || this._destroyed) {
      if (onReady) onReady(new Error('React preview is unavailable'));
      return;
    }
    if (options.signal && options.signal.aborted) {
      if (onReady) onReady(new Error('React preview preparation was cancelled'));
      return;
    }
    if (!options.testRun && this._reactPreviewHasActiveTest()) this._cancelPlaywrightRun();
    var self = this;
    var generation = ++this._reactPreviewGeneration;
    this._cancelReactPreviewWaiters(new Error('React preview was replaced by a newer preview'));
    var step = stepOverride || this.steps[this.currentStep >= 0 ? this.currentStep : 0];
    this._reactPreviewReady = false;
    this._pendingReactPatch = null;

    if (onReady) {
      var waiter = { callback: onReady, timeoutId: null, signal: options.signal };
      waiter.timeoutId = setTimeout(function () {
        self._settleReactPreviewWaiter(generation, new Error('React preview initialization timed out'));
      }, options.timeoutMs || 10000);
      waiter.onAbort = function () {
        self._settleReactPreviewWaiter(generation, new Error('React preview preparation was cancelled'));
      };
      this._reactPreviewReadyWaiters[generation] = waiter;
      if (waiter.signal) waiter.signal.addEventListener('abort', waiter.onAbort, { once: true });
    }

    // A new iframe element gives each generation a fresh WindowProxy. Code in
    // the previous preview therefore cannot race the next broker handshake.
    this._closeReactAssertionBroker();
    // This rebuild captures the current editors synchronously. A later save
    // during bootstrap can defer a new patch without being cleared on ready.
    if (!fileSnapshot) this._reactPatchDeferred = false;
    this._replaceReactPreviewFrame(this._buildReactSrcdoc(step, generation, fileSnapshot));
  };

  TutorialCode.prototype._getReactPreviewFileOrder = function (step) {
    var self = this;
    var fileOrder;
    var pwCfg = this._playwrightStepConfig ? this._playwrightStepConfig(step) : {};
    var appFiles = pwCfg && (pwCfg.app_files || pwCfg.appFiles);
    if (this._playwrightMode && appFiles && appFiles.length) {
      fileOrder = appFiles.slice();
    } else if (step && step.react_files) {
      fileOrder = step.react_files;
    } else if (step && step.files) {
      fileOrder = step.files.map(function (f) { return f.path; });
    } else {
      fileOrder = Object.keys(self.editorModels);
    }
    if (this._playwrightMode) {
      fileOrder = fileOrder.filter(function (filename) {
        if (self._isPlaywrightTestFile(filename, step)) return false;
        if (/(?:^|\/)playwright\.config\.[cm]?[jt]s$/i.test(filename)) return false;
        if (/(?:^|\/)package(?:-lock)?\.json$/i.test(filename)) return false;
        return true;
      });
    }
    return fileOrder;
  };

  TutorialCode.prototype._reactPreviewBaseCss = function (bodyBg, bodyColor) {
    return '* { box-sizing: border-box; }\n' +
      'body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;' +
      ' padding: 0; margin: 0; background: ' + bodyBg + '; color: ' + bodyColor + '; }\n' +
      '[data-bs-theme="dark"] .text-secondary { color: #9ca3af !important; }\n' +
      '[data-bs-theme="dark"] .btn-outline-secondary { color: #cbd5e1; border-color: #94a3b8; }\n' +
      '[data-bs-theme="dark"] .btn-outline-secondary:hover,\n' +
      '[data-bs-theme="dark"] .btn-outline-secondary:focus { color: #0f172a; background-color: #cbd5e1; border-color: #cbd5e1; }\n' +
      '[data-bs-theme="dark"] .btn-outline-secondary:disabled,\n' +
      '[data-bs-theme="dark"] .btn-outline-secondary.disabled { color: #94a3b8; background-color: transparent; border-color: #64748b; }\n';
  };

  /** Hot-patch the live preview without reaching into its isolated document. */
  TutorialCode.prototype._patchReactPreview = function () {
    if (!this._previewFrame) return;
    if (this._reactPreviewHasActiveTest()) {
      this._reactPatchDeferred = true;
      return;
    }
    this._reactPatchDeferred = false;

    var self = this;
    var step = this.steps[this.currentStep >= 0 ? this.currentStep : 0];
    var fileOrder = this._getReactPreviewFileOrder(step);

    var stepIdx = this.currentStep >= 0 ? this.currentStep : 0;
    var appAlias = 'App_s' + stepIdx;

    var userCss = [];
    var files = fileOrder.map(function (filename) {
      var entry = self.editorModels[filename];
      if (!entry) return null;
      var content = entry.model.getValue();
      if (filename.endsWith('.css')) { userCss.push(content); return null; }
      content = content.replace(/^\s*import\s+.*$/gm, '');
      content = content.replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '');
      content = content.replace(/^\s*export\s+(?:default\s+)?/gm, '');
      content = content.replace(/\bApp\b/g, appAlias);
      return content;
    }).filter(Boolean);

    var isDark = this._isDarkMode();
    var bodyBg = isDark ? '#1e1e1e' : '#fff';
    var bodyColor = isDark ? '#d4d4d4' : '#333';
    var customStyles = ((step && step.preview_styles) || '') + '\n' + userCss.join('\n');
    var css = this._reactPreviewBaseCss(bodyBg, bodyColor) +
      customStyles;

    var payload = {
      type: 'react-hot-reload',
      generation: this._reactPreviewGeneration,
      files: files,
      css: css,
      appAlias: appAlias,
    };
    this._pendingReactPatch = payload;
    this._flushPendingReactPatch();
    // If a preview popout is open, forward the patch over BroadcastChannel
    // so the popup's iframe re-renders too — same hot-reload, near-instant.
    if (this._popoutManager && this._popoutManager.isDetached('output')) {
      this._popoutManager.broadcastReactPatch(payload);
    }
  };

  TutorialCode.prototype._buildReactSrcdoc = function (step, previewGeneration, fileSnapshot) {
    var self = this;
    var fileOrder = this._getReactPreviewFileOrder(step);
    var readyMessageType = JSON.stringify(REACT_PREVIEW_READY);

    // Give the App component a step-unique name so it never collides across
    // steps when Babel compiles all <script type="text/babel"> tags into the
    // same global scope.  e.g. step 0 → App_s0, step 2 → App_s2.
    var stepIdx = this.currentStep >= 0 ? this.currentStep : 0;
    var appAlias = 'App_s' + stepIdx;

    var userCss = [];
    var scripts = fileOrder.map(function (filename) {
      var entry = self.editorModels[filename];
      if (!fileSnapshot && !entry) return '';
      var content = fileSnapshot ? fileSnapshot[filename] : entry.model.getValue();
      if (typeof content !== 'string') return '';
      // CSS files go into a <style> tag, not a script tag
      if (filename.endsWith('.css')) {
        userCss.push(content);
        return '';
      }
      // Strip ES module import/export (global-script approach for browser sandbox)
      content = content.replace(/^\s*import\s+.*$/gm, '');
      content = content.replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '');
      content = content.replace(/^\s*export\s+(?:default\s+)?/gm, '');
      // Rename the top-level App component/class to the step-scoped alias so
      // that re-builds on the same or adjacent steps never hit a "already
      // defined" collision in the shared Babel global scope.
      content = content.replace(/\bApp\b/g, appAlias);
      // Escape </script> closing tags inside content to avoid breaking the outer tag
      content = content.split('<\/script>').join('<\\/script>');
      return '<script type="text/babel">\n' + content + '\n<\/script>';
    }).join('\n');

    var customStyles = ((step && step.preview_styles) || '') + '\n' + userCss.join('\n');

    var isDark = this._isDarkMode();
    var bodyBg = isDark ? '#1e1e1e' : '#fff';
    var bodyColor = isDark ? '#d4d4d4' : '#333';
    var bsTheme = isDark ? 'dark' : 'light';
    var pwCfg = this._playwrightStepConfig ? this._playwrightStepConfig(step) : {};
    var playwrightAgent = '';
    if (this._playwrightMode && window.SEBookPlaywrightCompat && window.SEBookPlaywrightCompat.agentScript) {
      playwrightAgent = '<script>\n' + window.SEBookPlaywrightCompat.agentScript({
        testIdAttribute: pwCfg.test_id_attribute || pwCfg.testIdAttribute || 'data-testid',
      }) + '\n<\/script>\n';
    }

    return '<!DOCTYPE html>\n<html lang="en" data-bs-theme="' + bsTheme + '">\n<head>\n' +
      '<meta charset="UTF-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n' +
      '<script>\n' +
      'window.addEventListener("error", function(e) {\n' +
      '  var r = document.getElementById("root");\n' +
      '  if (!r) return;\n' +
      '  var msg = (e.error ? e.error.message : e.message) || "";\n' +
      '  msg = msg.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");\n' +
      '  r.innerHTML = \'<div style="color:#c0392b;background:#fdf2f2;border-left:4px \' +\n' +
      '    \'solid #c0392b;padding:16px;margin:16px;font-family:monospace;font-size:13px;\' +\n' +
      '    \'border-radius:4px;white-space:pre-wrap"><strong>Error:</strong><br>\' +\n' +
      '    msg + \'</div>\';\n' +
      '});\n' +
      '<\/script>\n' +
      playwrightAgent +
      '<script crossorigin="anonymous" integrity="sha384-hD6/rw4ppMLGNu3tX5cjIb+uRZ7UkRJ6BPkLpg4hAu/6onKUg4lLsHAs9EBPT82L" src="https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.development.js"><\/script>\n' +
      '<script crossorigin="anonymous" integrity="sha384-u6aeetuaXnQ38mYT8rp6sbXaQe3NL9t+IBXmnYxwkUI2Hw4bsp2Wvmx4yRQF1uAm" src="https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.development.js"><\/script>\n' +
      '<script>\n' +
      '/* Hot-reload: cache createRoot + listen for file patches from the tutorial host */\n' +
      '(function(){\n' +
      '  var previewGeneration=' + Number(previewGeneration || 0) + ';\n' +
      '  var pendingPatch=null;\n' +
      '  var initialScriptsComplete=false;\n' +
      '  var settleScheduled=false;\n' +
      '  if(window.ReactDOM&&typeof ReactDOM.createRoot==="function"){\n' +
      '    var _oCR=ReactDOM.createRoot.bind(ReactDOM);\n' +
      '    ReactDOM.createRoot=function(el){if(!window.__rr)window.__rr=_oCR(el);return window.__rr;};\n' +
      '  }\n' +
      '  function applyPatch(payload){\n' +
      '    var s=document.getElementById("__user-styles__");\n' +
      '    if(s&&payload.css!==undefined)s.textContent=payload.css;\n' +
      '    var files=payload.files||[];\n' +
      '    var alias=payload.appAlias;\n' +
      '    var rootEl=document.getElementById("root");\n' +
      '    try{\n' +
      '      for(var i=0;i<files.length;i++){\n' +
      '        var t=Babel.transform(files[i],{presets:[["react",{runtime:"classic"}]],filename:"hot.jsx"}).code;\n' +
      '        (0,eval)(t);\n' +
      '      }\n' +
      '      if(window.__rr&&alias&&window[alias]){\n' +
      '        window.__rr.render(React.createElement(window[alias],null));\n' +
      '      }\n' +
      '    }catch(err){\n' +
      '      var m=(err.message||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");\n' +
      '      rootEl.innerHTML=\'<div style="color:#c0392b;background:#fdf2f2;border-left:4px solid \'+\n' +
      '        \'#c0392b;padding:16px;margin:16px;font-family:monospace;font-size:13px;\'+\n' +
      '        \'border-radius:4px;white-space:pre-wrap"><strong>Error:</strong><br>\'+m+\'</div>\';\n' +
      '    }\n' +
      '  }\n' +
      '  function flushPendingPatch(){\n' +
      '    if(!initialScriptsComplete||!window.Babel||!pendingPatch)return;\n' +
      '    var payload=pendingPatch;\n' +
      '    pendingPatch=null;\n' +
      '    applyPatch(payload);\n' +
      '  }\n' +
      '  function markInitialScriptsComplete(){\n' +
      '    if(initialScriptsComplete||settleScheduled)return;\n' +
      '    settleScheduled=true;\n' +
      '    var settle=function(){\n' +
      '      initialScriptsComplete=true;\n' +
      '      parent.postMessage({type:' + readyMessageType + ',generation:previewGeneration},"*");\n' +
      '      flushPendingPatch();\n' +
      '    };\n' +
      '    if(typeof requestAnimationFrame==="function"){\n' +
      '      requestAnimationFrame(function(){requestAnimationFrame(settle);});\n' +
      '    }else{setTimeout(settle,0);}\n' +
      '  }\n' +
      '  window.addEventListener("message",function(e){\n' +
      '    if(e.source!==parent||!e.data||e.data.type!=="react-hot-reload")return;\n' +
      '    if(e.data.generation!==previewGeneration)return;\n' +
      '    pendingPatch=e.data;\n' +
      '    flushPendingPatch();\n' +
      '  });\n' +
      '  window.__sebookReactPreviewBabelReady=flushPendingPatch;\n' +
      '  window.__sebookReactPreviewInitialScriptsComplete=markInitialScriptsComplete;\n' +
      '})();\n' +
      '<\/script>\n' +
      '<script src="/js/react-assertion-broker.js" data-preview-generation="' +
      Number(previewGeneration || 0) + '"><\/script>\n' +
      '<script crossorigin="anonymous" integrity="sha384-ezQ6HS3FLspd9te19o2McUV6FAK091+GG7KO54f/R8DKgCDi7fULhapNrd5LY+vG" src="https://cdn.jsdelivr.net/npm/@babel/standalone@7.29.7/babel.min.js" onload="window.__sebookReactPreviewBabelReady&&window.__sebookReactPreviewBabelReady()"><\/script>\n' +
      '<link crossorigin="anonymous" integrity="sha384-QWTKZyjpPEjISv5WaRU9OFeRpok6YctnYmDr5pNlyT2bRjXh0JMhjY6hW+ALEwIH" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">\n' +
      '<script crossorigin="anonymous" integrity="sha384-ZXFmpIouTtWEZYH3HibV/bvRMl4Ofw42uKArYibKyfmjlawNFX+/AeYXEv1UyZ/R" src="https://cdn.jsdelivr.net/npm/react-bootstrap@2.10.7/dist/react-bootstrap.min.js"><\/script>\n' +
      '<style id="__user-styles__">\n' +
      this._reactPreviewBaseCss(bodyBg, bodyColor) +
      customStyles + '\n</style>\n</head>\n<body>\n<div id="root"></div>\n' +
      scripts + '\n' +
      '<script type="text/babel">window.__sebookReactPreviewInitialScriptsComplete();<\/script>\n' +
      '</body>\n</html>';
  };

  // ---------------------------------------------------------------------------
  // Monaco Editor
  // ---------------------------------------------------------------------------
  var BACKEND_EDITOR_LANGUAGES = {
    pyodide: { id: 'python', label: 'Python' },
    none: { id: 'plaintext', label: 'Text' },
    react: { id: 'jsx', label: 'JSX' },
    browser: { id: 'javascript', label: 'JavaScript' },
    webcontainer: { id: 'javascript', label: 'JavaScript' },
    prolog: { id: 'prolog', label: 'Prolog' },
    java: { id: 'java', label: 'Java' },
    cpp: { id: 'cpp', label: 'C++' },
    haskell: { id: 'haskell', label: 'Haskell' },
    compiler: { id: 'plaintext', label: 'Compiler rules' },
    tla: { id: 'tlaplus', label: 'TLA+ / PlusCal' },
    aadl: { id: 'aadl', label: 'AADL' },
    c4: { id: 'yaml', label: 'C4 design YAML' },
    smalltalk: { id: 'smalltalk', label: 'Smalltalk' },
    sql: { id: 'sql', label: 'SQL' },
    v86: { id: 'shell-sebook', label: 'Shell' },
  };

  TutorialCode.prototype._monacoEditorOptions = function (paneAriaLabel) {
    var language = BACKEND_EDITOR_LANGUAGES[this.config.backend] || BACKEND_EDITOR_LANGUAGES.v86;
    var opts = {
      language: language.id,
      theme: this._isDarkMode() ? THEMES.dark.monaco : THEMES.light.monaco,
      fontSize: this.config.fontSize,
      fontFamily: "'Fira Code', 'Cascadia Code', Menlo, monospace",
      minimap: { enabled: false },
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      automaticLayout: true,
      tabSize: 2,
      wordWrap: 'on',
      padding: { top: 8 },
      // Glyph margin is the click-target column for breakpoints. Only enable
      // when the time-travel debugger is opted in — otherwise an empty grey
      // column would appear next to line numbers in non-debugger tutorials.
      glyphMargin: !!this.debuggerEnabled,
      // Reserve a wider line-decorations gutter when the git-gutter feature
      // is on so our 4px-wide bar with 4px margin always fits.
      lineDecorationsWidth: this.config.enableGitGutter ? 14 : 10,
      // Accessibility:
      //  * `ariaLabel` is Monaco's hidden textarea label — without it, NVDA /
      //    VoiceOver announce the editor as just "edit" / "textbox". The
      //    suffix tells AT users the editor IS accessible (Monaco auto-
      //    detects screen readers but the detection is unreliable) and
      //    documents the Esc-to-exit / Ctrl+F1-for-help conventions so
      //    keyboard users aren't trapped on Tab.
      //  * `accessibilitySupport: 'auto'` (Monaco default, explicit here)
      //    swaps the canvas-painted lines for a textarea-backed view when
      //    a screen reader is detected. `'on'` would force-enable but
      //    degrade smooth scrolling / multi-cursor for sighted users.
      //  * `accessibilityPageSize: 25` enlarges screen-reader page-up /
      //    page-down jumps from the default 10 lines so navigation through
      //    long files isn't molasses.
      ariaLabel:
        (paneAriaLabel ? paneAriaLabel + ', ' : '') +
        language.label +
        ' code editor. Press Control F1 (Command F1 on macOS) for accessibility help. Press Escape to release focus to the surrounding page.',
      accessibilitySupport: 'auto',
      accessibilityPageSize: 25,
    };
    if (this.debuggerEnabled) {
      opts.lineHeight = Math.max(24, Math.ceil(this.config.fontSize * 1.5));
    }
    return opts;
  };

  // Lazy-load the time-travel debugger module. Inserts <script> + <link> for
  // js/debugger/{main.js,debugger.css}, then awaits `window.SEBookDebugger`
  // global and calls its `attach(this)` hook. No-op when debuggerEnabled is
  // false — the `start()` chain skips this method entirely. See plan file at
  // .claude/plans/what-would-be-options-temporal-ritchie.md for architecture.
  TutorialCode.prototype._loadDebuggerModule = function () {
    var self = this;
    var needsNodeChannel = false;
    var needsBrowserChannel = self.config.backend === 'browser' || self.config.backend === 'webcontainer';
    var needsLanguageChannel = self.config.backend === 'prolog' || self.config.backend === 'haskell' || self.config.backend === 'java';
    return new Promise(function (resolve, reject) {
      var dbgAssetVersion = String(Date.now());
      function ensureCss() {
        var existing = document.querySelector('link[data-sebook-debugger-css="true"]');
        if (existing) return;
        var css = document.createElement('link');
        css.rel = 'stylesheet';
        css.setAttribute('data-sebook-debugger-css', 'true');
        css.href = '/js/debugger/debugger.css?v=' + dbgAssetVersion;
        document.head.appendChild(css);
        var controlsCss = document.createElement('link');
        controlsCss.rel = 'stylesheet';
        controlsCss.href = '/css/debugger-controls.css?v=' + dbgAssetVersion;
        document.head.appendChild(controlsCss);
        var printPolicy = document.querySelector('link[href*="/css/print-light.css"]');
        if (printPolicy) document.head.appendChild(printPolicy);
      }
      function loadScriptOnce(src) {
        return new Promise(function (res, rej) {
          var s = document.createElement('script');
          s.src = src;
          s.onload = res;
          s.onerror = function () { rej(new Error('Failed to load: ' + src)); };
          document.head.appendChild(s);
        });
      }
      function attach() {
        ensureCss();
        if (window.SEBookDebugger && typeof window.SEBookDebugger.attach === 'function') {
          try { window.SEBookDebugger.attach(self); } catch (e) { return reject(e); }
          resolve();
        } else {
          reject(new Error('SEBookDebugger global not found after script load'));
        }
      }
      ensureCss();
      // Load shared modules (sync bus, editor-attach, ui-render) in parallel
      // BEFORE main.js — main.js wires them together in install(). The same
      // modules are also loaded by tutorial-debugger-popup.html so popouts
      // share the exact same code path.
      var sharedScripts = Promise.all([
        window.SEBookHaskellEquationSearch ? null : loadScriptOnce('/js/debugger/haskell/equation-search.js?v=' + dbgAssetVersion),
        window.DebuggerSync ? null : loadScriptOnce('/js/debugger/sync.js?v=' + dbgAssetVersion),
        window.SEBookDebuggerEditor ? null : loadScriptOnce('/js/debugger/editor-attach.js?v=' + dbgAssetVersion),
        window.SEBookDebuggerUI ? null : loadScriptOnce('/js/debugger/ui-render.js?v=' + dbgAssetVersion),
      ]);
      var p = sharedScripts.then(function () {
        if (window.SEBookDebugger) return null;
        return loadScriptOnce('/js/debugger/main.js?v=' + dbgAssetVersion);
      });
      // The WebContainer runtime is used for Run/Test, but its in-browser Node
      // inspector does not reliably support CDP pause/step commands. Debugging
      // webcontainer JavaScript therefore uses the same instrumented browser
      // channel as the browser backend.
      if (needsNodeChannel) {
        p = p.then(function () {
          if (window.SEBookNodeChannel) return null;
          return loadScriptOnce('/js/debugger/node-channel.js?v=' + dbgAssetVersion);
        });
      }
      // Browser-backend tutorials use the terminable browser worker channel
      // with acorn AST instrumentation + SAB for synchronous step pause.
      if (needsBrowserChannel) {
        p = p.then(function () {
          if (window.SEBookBrowserChannel) return null;
          return loadScriptOnce('/js/debugger/browser-channel.js?v=' + dbgAssetVersion);
        });
      }
      if (needsLanguageChannel) {
        p = p.then(function () {
          if (window.SEBookLanguageChannel) return null;
          return loadScriptOnce('/js/debugger/language-channel.js?v=' + dbgAssetVersion);
        });
      }
      p.then(attach).catch(reject);
    });
  };

  TutorialCode.prototype._initEditor = function () {
    var self = this;
    if (this.config.backend === 'smalltalk') {
      this.editorTabsEl.hidden = true;
      return Promise.resolve();
    }
    // Pane labels passed to Monaco so screen-reader users know which editor
    // they're in when there's a left/right split (the right pane is
    // typically tests, the left typically code).
    var opts = this._monacoEditorOptions('Code pane');
    opts.value = '// Follow the tutorial steps on the left.\n';
    this.editor = monaco.editor.create(this.editorContainerEl, opts);
    this._attachEditorCommands(this.editor);

    // Clicking/focusing inside the left editor promotes its file to "active" —
    // this drives Run, Save, and test-runner actions on the focused pane.
    this.editor.onDidFocusEditorText(function () {
      if (self._leftActiveFile) self.activeFileName = self._leftActiveFile;
    });

    if (this.editorSplitSupported) {
      var opts2 = this._monacoEditorOptions('Tests pane');
      opts2.value = '';
      this.editor2 = monaco.editor.create(this.editorContainerElRight, opts2);
      this._attachEditorCommands(this.editor2);
      this.editor2.onDidFocusEditorText(function () {
        if (self._rightActiveFile) self.activeFileName = self._rightActiveFile;
      });
    }

    this._initRefactorings();
    return Promise.resolve();
  };

  TutorialCode.prototype._attachEditorCommands = function (editor) {
    var self = this;
    window.SebookMonacoFocusExit.attach(editor);
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS,
      function () { self._saveCurrentFile(); }
    );
    if (this.runEnabled && (this._mixedBackendMode || this.config.backend === 'pyodide' || this.config.backend === 'browser' || this.config.backend === 'java' || this.config.backend === 'cpp' || this.config.backend === 'haskell' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'shell-pipeline')) {
      editor.addCommand(
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
        function () { self._runCurrentFile(); }
      );
    }
    if (this.config.backend === 'c4') {
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, function () { self._c4RequestTests(); });
    }
  };

  TutorialCode.prototype._initRefactorings = function () {
    if (!window.SebookRefactorings || this._refactoringController) return;
    var self = this;
    var editors = [this.editor];
    if (this.editor2) editors.push(this.editor2);
    this._refactoringController = window.SebookRefactorings.attach({
      monaco: monaco,
      editors: editors,
      getActiveFileName: function (editor) {
        if (editor === self.editor2) return self._rightActiveFile || self.activeFileName;
        return self._leftActiveFile || self.activeFileName;
      },
      getWorkspace: function (ctx) {
        return self._buildRefactoringWorkspace({
          activeFile: ctx && ctx.activeFile,
        });
      },
      applyEdits: function (edits, plan) {
        return self._applyRefactoringEdits(edits, plan);
      },
    });
  };

  /**
   * Classify a file as 'left' (code / implementation) or 'right' (tests).
   * Explicit `pane:` overrides from YAML file specs take precedence; otherwise
   * match common test-file naming conventions across Python, JS/TS, and Java.
   */
  TutorialCode.prototype._paneForFile = function (filename) {
    if (this._filePaneOverrides && this._filePaneOverrides[filename]) {
      return this._filePaneOverrides[filename];
    }
    if (/(?:^|\/)test_[^\/]+\.[a-z]+$/i.test(filename)) return 'right';
    if (/_test\.[a-z]+$/i.test(filename)) return 'right';
    if (/\.test\.[a-z]+$/i.test(filename)) return 'right';
    if (/\.spec\.[a-z]+$/i.test(filename)) return 'right';
    if (/Test\.java$/i.test(filename)) return 'right';
    if (/(?:^|\/)tests?\//i.test(filename)) return 'right';
    return 'left';
  };

  TutorialCode.prototype.openFile = function (filename, content, language, fileSpec) {
    // If a JSX/TSX file is explicitly tagged "javascript"/"typescript", use the
    // JSX Monarch tokenizer so tags like <div> get proper syntax highlighting.
    if (language === 'javascript' && /\.jsx$/i.test(filename)) language = 'jsx';
    if ((language === 'javascript' || language === 'typescript') && /\.tsx$/i.test(filename)) language = 'jsx';
    language = language || detectLanguage(filename);
    // Record per-file pane override (e.g. YAML: `pane: left`) before classification
    if (fileSpec && fileSpec.pane && (fileSpec.pane === 'left' || fileSpec.pane === 'right')) {
      this._filePaneOverrides[filename] = fileSpec.pane;
    }
    if (!this.editorModels[filename]) {
      var uri = monaco.Uri.file('/' + filename.replace(/^\/+/, ''));
      var existing = monaco.editor.getModel(uri);
      if (existing) existing.dispose();
      var model = monaco.editor.createModel(content || '', language, uri);
      // The backend has not acknowledged this model yet. _syncFileToBackend
      // records the exact content only after the write succeeds.
      this.editorModels[filename] = { model: model, filename: filename, lastSyncContent: null };
      var self = this;
      var saveTimer;
      var lintTimer;
      var gutterTimer;
      if (this.config.backend === 'haskell' && !this._haskellCycles) {
        this._haskellCycles = new window.SEBookHaskellCycleDiagnostics(this);
        this._haskellInterpreter = new window.SEBookHaskellInterpreter(this);
      }
      if (this.config.backend === 'prolog' && !this._prologInterpreter) {
        this._prologInterpreter = new window.SEBookPrologInterpreter(this);
        this.root.querySelectorAll('.tvm-args-input, .tvm-args-label').forEach(function (element) { element.remove(); });
        this._refreshOutputDetachedState();
      }
      model.onDidChangeContent(function () {
        if (self._javaSession) {
          self._javaSession.changed();
          if (!self._suppressAutoSave && self._umlWatchedFiles.includes(filename)) {
            ++self._umlAnalysisRequestId;
            ++self._umlRenderRequestId;
            self._scheduleUMLRefresh();
          }
        }
        if (self._haskellCycles) self._haskellCycles.schedule();
        // Lint + gutter reflect CURRENT content, regardless of who changed
        // it — so they run even during programmatic edits (step transitions,
        // Apply Solution, popup-driven setValue) when _suppressAutoSave is on.
        // Save is the only thing gated by _suppressAutoSave, since we don't
        // want programmatic changes to cascade back to disk.
        if (self.config.enableLinter && self._isPythonFile(filename)) {
          clearTimeout(lintTimer);
          lintTimer = setTimeout(function () { self._lintFile(filename); }, 400);
        }
        if (self.config.enableGitGutter) {
          clearTimeout(gutterTimer);
          gutterTimer = setTimeout(function () { self._refreshGitGutter(filename); }, 300);
        }
        if (self.config.backend === 'aadl') {
          self._aadlEditorChanged();
          return;
        }
        if (self.config.backend === 'c4') {
          self._c4EditorChanged(filename);
          return;
        }
        if (self.config.backend === 'tla') {
          // Restoring persisted files must retain their saved completion record.
          // User edits invalidate grading; all edits invalidate an open trace.
          if (self._suppressAutoSave) self._tlaController?.markStale();
          else { self._invalidateTLA(); self._autoSaveProgress(); }
          return;
        }
        if (self._suppressAutoSave) return;
        if (self.config.backend === 'shell-pipeline') {
          self._invalidateShellCommandCredit();
          self._autoSaveProgress();
          return;
        }
        if (self.config.backend === 'compiler') {
          // Table, source field, and Monaco edits share these persisted models.
          // This backend has no filesystem to sync and its forms have no Save key.
          window.CompilerLabView.markStale(self._compilerResultHost);
          self._autoSaveProgress();
          return;
        }
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
          self._syncFileToBackend(filename).then(function () {
            // Make DAG refresh: if this file is the active Makefile (or a file
            // referenced by it), the dependency graph may have changed.
            // Cheap to re-run; gated on the pane being open.
            if (self.makeDagPath && self._currentView === 'make_dag' && /\bMakefile\b/i.test(filename)) {
              self._maybeAutoRefreshMakeDag();
            }
          }).catch(function (error) {
            self._appendOutput(
              '\n\u2717 Could not sync ' + filename + ': ' +
              (error && error.message || error) + '\n',
              'err'
            );
          });
        }, 800);
        // Other tutorial UML backends refresh on explicit Save.
        // React preview is also save-only — popups send a request-save via Ctrl+S.
      });
      // Initial diagnostics include newly added Java files.
      if (this._javaSession && !this._suppressAutoSave) this._javaSession.changed();
      if (this._haskellCycles) this._haskellCycles.schedule();
      if (this.config.enableLinter && this._isPythonFile(filename)) {
        var initSelf = self;
        setTimeout(function () { initSelf._lintFile(filename); }, 100);
      }
      if (this.config.enableGitGutter) {
        var ggSelf = self;
        setTimeout(function () { ggSelf._refreshGitGutter(filename); }, 200);
      }
    } else if (content !== undefined) {
      this.editorModels[filename].model.setValue(content);
    }
    this._setActiveFile(filename);
    this._renderTabs();
    // Push fresh snapshots to any popups that reference this file. Covers
    // step-load, Reset Step, Apply Solution, autosave-restore — without
    // this, a popup would keep displaying stale content after the user
    // resets a step in main.
    if (this._popoutManager) {
      // Tab popup: deterministic role 'tab:<filename>'.
      if (this._popoutManager.isDetached('tab:' + filename)) {
        var fmeta = this._fileMeta(filename);
        if (fmeta) this._popoutManager._sendFileSnapshot(filename, fmeta);
      }
      // Pane popup: split-mode tutorials only.
      if (this._splitActive) {
        var pane = this._paneForFile(filename);
        if (this._isPaneDetached(pane)) {
          var meta = this._paneMeta(pane);
          if (meta) this._popoutManager._sendPaneSnapshot(pane, meta);
        }
      }
    }
  };

  TutorialCode.prototype._setActiveFile = function (filename) {
    var entry = this.editorModels[filename];
    if (!entry) return;
    this.activeFileName = filename;
    if (this._compilerRulesEditor) {
      if (this._isCompilerRulesFile(filename)) this._compilerRulesEditor.activate(entry.model);
      else this._compilerRulesEditor.hide();
    }
    var hostEditor = this.editor;
    if (this._splitActive && this.editor2) {
      var pane = this._paneForFile(filename);
      if (pane === 'left') {
        this._leftActiveFile = filename;
        this.editor.setModel(entry.model);
      } else {
        this._rightActiveFile = filename;
        this.editor2.setModel(entry.model);
        hostEditor = this.editor2;
      }
    } else {
      // Tabs mode: single editor hosts every file
      this._leftActiveFile = filename;
      this.editor.setModel(entry.model);
    }
    this._applyFileReadOnly(hostEditor, filename);
    if (this.debuggerEnabled && window.SEBookDebugger &&
        typeof window.SEBookDebugger.refreshBreakpoints === 'function') {
      window.SEBookDebugger.refreshBreakpoints(this);
    }
    if (this.config.backend === 'c4' && this._c4Session && filename !== this._c4Session.file) this._showC4Surface('yaml');
    this._refreshRunButtonLabel();
    this._scheduleFileTreeSync();
  };

  /**
   * True when the current step declares `path` read-only, through the
   * file's own `readonly: true` or the step's `readonly: true`. Derived from
   * the step specs, so spec-less reopen paths (saved drafts, solutions,
   * watched files) can never clear the flag. Run and tests still use the file.
   */
  TutorialCode.prototype._isReadOnlyFile = function (path) {
    var step = this.steps[this.currentStep];
    if (!step || !Array.isArray(step.files)) return false;
    return step.files.some(function (file) {
      return !!file && file.path === path && (step.readonly === true || file.readonly === true);
    });
  };

  TutorialCode.prototype._hasReadOnlyFiles = function () {
    if (this._declaresReadOnlyFiles == null) {
      this._declaresReadOnlyFiles = this.steps.some(function (step) {
        return !!step && (step.readonly === true || (step.files || []).some(function (file) {
          return !!file && file.readonly === true;
        }));
      });
    }
    return this._declaresReadOnlyFiles;
  };

  /**
   * Lock the editor showing `filename` when the step marks it read-only. A
   * running debug session keeps every file locked; the debugger restores
   * this per-file state when it ends. Tutorials without read-only files keep
   * the editor options untouched.
   */
  TutorialCode.prototype._applyFileReadOnly = function (editor, filename) {
    if (!editor || typeof editor.updateOptions !== 'function' || !this._hasReadOnlyFiles()) return;
    var readOnly = this._isReadOnlyFile(filename);
    var debugging = !!(this._debuggerCtl && this._debuggerCtl.session);
    editor.updateOptions({
      readOnly: readOnly || debugging,
      readOnlyMessage: { value: readOnly ? READ_ONLY_FILE_MESSAGE : 'Stop the debugger to edit this file.' },
    });
  };

  TutorialCode.prototype._isCompilerRulesFile = function (filename) {
    if (this.config.backend !== 'compiler') return false;
    const step = this.steps[this.currentStep];
    return !!step && filename === ((step.compiler_files && step.compiler_files.tokens) || 'tokens.json');
  };

  TutorialCode.prototype._compilerFileLabel = function (filename) {
    if (this.config.backend !== 'compiler') return filename;
    const step = this.steps[this.currentStep];
    const files = (step && step.compiler_files) || {};
    if (filename === (files.tokens || 'tokens.json')) return 'Tokenizer rules';
    if (filename === (files.grammar || 'grammar.ebnf')) return 'Grammar (EBNF)';
    if (filename === (files.source || 'source.txt')) return 'Source';
    return filename;
  };

  TutorialCode.prototype._renderTabs = function () {
    var self = this;
    this.editorTabsEl.innerHTML = '';
    if (this.editorTabsElRight) this.editorTabsElRight.innerHTML = '';
    if (this.editorTabsElRight) {
    }

    var splitMode = !!(this._splitActive && this.editor2);
    var tabPaths = this._tabPaths();
    // With the Files tree, tabs can close; the last open tab stays.
    var closableTabs = !!this._openTabs && tabPaths.length > 1;

    function makeTab(filename, isActive) {
      var detached = self._popoutManager && self._popoutManager.isDetached('tab:' + filename);
      var fileLabel = self._compilerFileLabel(filename);
      var tab = document.createElement('div');
      tab.className = 'tvm-tab'
        + (isActive && !detached ? ' active' : '')
        + (detached ? ' detached' : '');
      tab.setAttribute('role', 'presentation');
      tab.setAttribute('data-original-title', detached ? fileLabel + ' (open in popup window \u2014 click to focus)' : fileLabel);
      tab.removeAttribute('title');
      var label = document.createElement('button');
      label.type = 'button';
      label.className = 'tvm-tab-label';
      label.textContent = detached ? (fileLabel + ' \u2937') : fileLabel;
      label.setAttribute('tabindex', isActive && !detached ? '0' : '-1');
      label.setAttribute('aria-current', isActive && !detached ? 'true' : 'false');
      tab.appendChild(label);

      function activateTab() {
        if (detached) {
          // Focus the popup window
          var entry = self._popoutManager._popups['tab:' + filename];
          if (entry && entry.window && !entry.window.closed) {
            try { entry.window.focus(); } catch (e) { /* ignore */ }
          }
          return;
        }
        const tabGroup = tab.parentElement;
        self._pinTabsForSwitch(filename);
        self._setActiveFile(filename);
        self._renderTabs();
        // Rendering replaces the label that received activation. Keep focus
        // on its replacement so the next Tab continues from this file group.
        const activeLabel = tabGroup.querySelector('.tvm-tab-label[aria-current="true"]');
        if (activeLabel) activeLabel.focus({ preventScroll: true });
      }

      tab.addEventListener('click', activateTab);
      label.addEventListener('click', function (e) {
        e.stopPropagation();
        activateTab();
      });
      label.addEventListener('keydown', function (e) {
        var tabs = Array.prototype.slice.call(tab.parentElement.querySelectorAll('.tvm-tab-label'));
        var idx = tabs.indexOf(label);
        var nextIdx = idx;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          activateTab();
          return;
        }
        if (e.key === 'ArrowRight') nextIdx = Math.min(tabs.length - 1, idx + 1);
        else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;
        else return;
        e.preventDefault();
        if (tabs[nextIdx]) {
          tabs.forEach(function (button, index) {
            button.tabIndex = index === nextIdx ? 0 : -1;
          });
          tabs[nextIdx].focus();
        }
      });

      // In split mode, the pane-level \u29c9 button replaces per-tab popout \u2014 the
      // user pops out the whole pane, not individual files. Three cases below:
      //   detached \u2192 badge + reattach
      //   non-detached + non-split \u2192 popout button + drag handlers
      //   non-detached + split \u2192 no extra controls (pane button handles it)
      if (detached) {
        var badgeOnly = document.createElement('span');
        badgeOnly.className = 'tvm-tab-detached-badge';
        badgeOnly.textContent = '(detached)';
        tab.appendChild(badgeOnly);
        var reattachOnly = document.createElement('button');
        reattachOnly.type = 'button';
        reattachOnly.className = 'tvm-tab-reattach';
        var reattachIcon = document.createElement('span');
        reattachIcon.setAttribute('aria-hidden', 'true');
        reattachIcon.textContent = '\u21a9';
        reattachOnly.appendChild(reattachIcon);
        reattachOnly.setAttribute('data-original-title', 'Bring file back to this window');
        reattachOnly.removeAttribute('title');
        reattachOnly.setAttribute('aria-label', 'Bring ' + fileLabel + ' back to this window');
        reattachOnly.addEventListener('click', function (e) {
          e.stopPropagation();
          self._popoutManager.requestPopupClose('tab:' + filename);
        });
        tab.appendChild(reattachOnly);
      } else if (!splitMode && !self._isCompilerRulesFile(filename) && self.config.backend !== 'c4') {
        // Pop-out button (mirrors UML's \u29c9 control)
        var pop = document.createElement('button');
        pop.type = 'button';
        pop.className = 'tvm-tab-popout';
        var popIcon = document.createElement('span');
        popIcon.setAttribute('aria-hidden', 'true');
        popIcon.textContent = '\u29c9';
        pop.appendChild(popIcon);
        pop.setAttribute('data-original-title', 'Open file in separate window');
        pop.removeAttribute('title');
        pop.setAttribute('aria-label', 'Open ' + fileLabel + ' in a separate window');
        pop.addEventListener('click', function (e) {
          e.stopPropagation();
          self._popoutFile(filename);
        });
        tab.appendChild(pop);

        // Drag-out detach: dragend with no drop target outside the window
        tab.draggable = true;
        tab.addEventListener('dragstart', function (e) {
          try { e.dataTransfer.setData('text/plain', filename); } catch (e2) { /* ignore */ }
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
          tab.classList.add('drag-source');
          self._tabDragState = {
            filename: filename,
            startX: e.clientX,
            startY: e.clientY,
            winW: window.innerWidth,
            winH: window.innerHeight,
          };
        });
        tab.addEventListener('dragend', function (e) {
          tab.classList.remove('drag-source');
          var ds = self._tabDragState;
          self._tabDragState = null;
          if (!ds) return;
          var x = e.clientX, y = e.clientY;
          var outside = (x <= 0 || y <= 0 || x >= ds.winW || y >= ds.winH);
          var dropEffect = e.dataTransfer && e.dataTransfer.dropEffect;
          // Some browsers report 0,0 when drop happens outside the window. Treat
          // a "none" dropEffect with a sufficiently long drag as also outside.
          var dragDist = Math.abs(x - ds.startX) + Math.abs(y - ds.startY);
          if (!outside && dropEffect === 'none' && dragDist > 60) {
            // ambiguous \u2014 only detach if clearly off the tab bar (mouseY above/below)
            outside = (y < 0) || (y > ds.winH - 20);
          }
          if (outside) self._popoutFile(ds.filename);
        });
      }
      if (closableTabs && !detached) {
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'tvm-tab-close';
        var closeIcon = document.createElement('span');
        closeIcon.setAttribute('aria-hidden', 'true');
        closeIcon.textContent = '×';
        close.appendChild(closeIcon);
        close.setAttribute('data-original-title', 'Close tab');
        close.setAttribute('aria-label', 'Close ' + fileLabel);
        close.addEventListener('click', function (e) {
          e.stopPropagation();
          self._closeTab(filename);
        });
        tab.appendChild(close);
      }
      return tab;
    }

    tabPaths.forEach(function (filename) {
      if (self._splitActive && self.editor2) {
        var pane = self._paneForFile(filename);
        // Skip files whose pane is currently detached into a popup window
        if (self._isPaneDetached(pane)) return;
        var active = filename === (pane === 'left' ? self._leftActiveFile : self._rightActiveFile);
        var target = pane === 'left' ? self.editorTabsEl : self.editorTabsElRight;
        if (target) target.appendChild(makeTab(filename, active));
      } else {
        self.editorTabsEl.appendChild(makeTab(filename, filename === self.activeFileName));
      }
    });

    function labelTabGroup(el, fallbackLabel) {
      if (!el) return;
      var labels = Array.prototype.slice.call(el.querySelectorAll('.tvm-tab-label'))
        .map(function (btn) { return btn.textContent.trim(); })
        .filter(Boolean);
      el.setAttribute('aria-label', labels.length ? fallbackLabel + ': ' + labels.join(', ') : fallbackLabel);
    }

    labelTabGroup(this.editorTabsEl, splitMode ? 'Code file tabs' : 'File tabs');
    labelTabGroup(this.editorTabsElRight, 'Test file tabs');

    // Update editor-panel CSS classes for pane-detached state and surface a
    // "(detached) ↩" indicator inside the pane label so the user can click to
    // reattach without finding the popup window.
    var panel = this.root && this.root.querySelector('.tvm-editor-panel');
    var leftDet = this._isPaneDetached('left');
    var rightDet = this._isPaneDetached('right');
    if (panel) {
      panel.classList.toggle('tvm-editor-pane-detached-left', leftDet);
      panel.classList.toggle('tvm-editor-pane-detached-right', rightDet);
      // Both panes detached → editor area shrinks to its labels so the
      // output panel below can use the freed vertical space.
      panel.classList.toggle('tvm-editor-pane-detached-all', leftDet && rightDet);
    }
    ['left', 'right'].forEach(function (p) {
      var paneEl = self.root && self.root.querySelector('.tvm-editor-pane-' + p);
      if (!paneEl) return;
      var label = paneEl.querySelector('.tvm-editor-pane-label');
      if (!label) return;
      var detached = self._isPaneDetached(p);
      // Clear any inline flex/width set by a prior splitter drag so the
      // detached/reattached pane sizes from CSS, not from stale pixels.
      paneEl.style.flex = '';
      paneEl.style.width = '';
      var existing = label.querySelector('.tvm-pane-detached-indicator');
      if (detached) {
        if (!existing) {
          var ind = document.createElement('span');
          ind.className = 'tvm-pane-detached-indicator';
          ind.innerHTML = '<span class="tvm-tab-detached-badge">(detached)</span>'
            + '<button class="tvm-tab-reattach" type="button" data-original-title="Bring this pane back to the main view">↩</button>';
          label.appendChild(ind);
          ind.querySelector('.tvm-tab-reattach').addEventListener('click', function (e) {
            e.stopPropagation();
            self._popoutManager.requestPopupClose('pane:' + p);
          });
        }
      } else if (existing) {
        existing.parentNode.removeChild(existing);
      }
    });
    // After any detach state change, re-fit Monaco / xterm so they pick up the
    // new available size.
    if ((leftDet || rightDet) && this.editor && this.editor.layout) {
      try { this.editor.layout(); } catch (e) { /* ignore */ }
    }
    if ((leftDet || rightDet) && this.editor2 && this.editor2.layout) {
      try { this.editor2.layout(); } catch (e) { /* ignore */ }
    }
    if (this.fitAddon && this.fitAddon.fit) {
      try { this.fitAddon.fit(); } catch (e) { /* ignore */ }
    }

    // Update left-panel UML tab visibility based on whether files are being watched
    if (this._leftTabBarEl) {
      var umlLeftTab = this._leftTabBarEl.querySelector('[data-panel="uml"]');
      if (umlLeftTab) {
        umlLeftTab.style.display = this._umlWatchedFiles.length > 0 ? '' : 'none';
      }
    }

    // Update below-instructions UML view visibility (uml_position: below / bottom-left)
    if ((this._umlPositionBelow || this._umlPositionBottomLeft) && this._umlContainer) {
      var hasFiles = this._umlWatchedFiles.length > 0;
      this._umlContainer.style.display = hasFiles ? '' : 'none';
      if (hasFiles) {
        this._umlViewActive = true;
        this._scheduleUMLRefresh();
      }
    }

    // Update right-panel UML tab visibility (uml_position: right)
    var rightTabBar = this.root ? this.root.querySelector('.tvm-right-tab-bar') : null;
    if (rightTabBar) {
      var umlRightTab = rightTabBar.querySelector('[data-panel="uml"]');
      if (umlRightTab) {
        umlRightTab.style.display = this._umlWatchedFiles.length > 0 ? '' : 'none';
      }
    }

    // Reveal a selected file within its own strip. scrollIntoView also scrolls
    // ancestor containers and would move a narrow page away from the lesson.
    function revealActiveTab(tabStrip) {
      if (!tabStrip) return;
      var activeTab = tabStrip.querySelector('.tvm-tab.active');
      if (!activeTab) return;
      var stripBounds = tabStrip.getBoundingClientRect();
      var tabBounds = activeTab.getBoundingClientRect();
      if (tabBounds.left < stripBounds.left) {
        tabStrip.scrollLeft += tabBounds.left - stripBounds.left;
      } else if (tabBounds.right > stripBounds.right) {
        tabStrip.scrollLeft += tabBounds.right - stripBounds.right;
      }
    }
    revealActiveTab(this.editorTabsEl);
    revealActiveTab(this.editorTabsElRight);
    this._scheduleFileTreeSync();
  };

  /**
   * Switch between unified-tabs view (one editor) and split view (tests left,
   * code right). Persists the preference and re-syncs both Monaco editors so
   * each pane shows the right file.
   */
  TutorialCode.prototype._setSplitActive = function (active) {
    if (!this.editorSplitSupported) return;
    if (!!active === this._splitActive) return;
    // Pulled-out tabs and panes belong to the previous layout — close them
    // so the new layout starts with a clean, consistent view of every file.
    if (this._popoutManager) this._popoutManager.closeEditorPopups();
    this._splitActive = !!active;

    if (this.editorPanelEl) {
      this.editorPanelEl.classList.toggle('tvm-editor-split-active', this._splitActive);
    }
    // Three-column layout (instructions | tests | code) only in split mode.
    // In tabs mode the existing instructions/workspace ratio is preserved.
    if (this.root) {
      this.root.classList.toggle('tvm-split-layout-three-col', this._splitActive);
      // Clear any pixel-based inline flex set by prior splitter drags so the
      // CSS defaults for the new layout take effect.
      var instrPanel = this.root.querySelector('.tvm-instructions-panel');
      if (instrPanel) instrPanel.style.flex = '';
      var leftPane = this.root.querySelector('.tvm-editor-pane-left');
      var rightPane = this.root.querySelector('.tvm-editor-pane-right');
      if (leftPane) leftPane.style.flex = '';
      if (rightPane) rightPane.style.flex = '';
    }
    var btns = this.root.querySelectorAll('.tvm-editor-mode-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-mode') === (this._splitActive ? 'split' : 'tabs'));
      btns[i].setAttribute('aria-pressed', btns[i].classList.contains('active') ? 'true' : 'false');
    }

    try {
      localStorage.setItem('tutorial-editor-split-' + this.tutorialId, this._splitActive ? 'true' : 'false');
    } catch (e) { /* ignore */ }

    if (this._splitActive && this.editor2) {
      // Route the most-recently-active file into its natural pane, then pick a
      // sensible default for the other pane from any already-open files.
      var seed = this.activeFileName;
      var names = Object.keys(this.editorModels);
      var leftPick = null, rightPick = null;
      for (var j = 0; j < names.length; j++) {
        var p = this._paneForFile(names[j]);
        if (p === 'left' && !leftPick) leftPick = names[j];
        else if (p === 'right' && !rightPick) rightPick = names[j];
      }
      if (seed) {
        if (this._paneForFile(seed) === 'left') leftPick = seed;
        else rightPick = seed;
      }
      if (leftPick && this.editorModels[leftPick]) {
        this._leftActiveFile = leftPick;
        this.editor.setModel(this.editorModels[leftPick].model);
      }
      if (rightPick && this.editorModels[rightPick]) {
        this._rightActiveFile = rightPick;
        this.editor2.setModel(this.editorModels[rightPick].model);
      }
    } else if (!this._splitActive) {
      // Back to unified view — show whichever file was most recently active.
      var keep = this.activeFileName || this._leftActiveFile || this._rightActiveFile;
      if (keep && this.editorModels[keep]) {
        this.activeFileName = keep;
        this.editor.setModel(this.editorModels[keep].model);
      }
    }

    this._renderTabs();
    if (this.editor) this.editor.layout();
    if (this.editor2) this.editor2.layout();
  };

  TutorialCode.prototype._closeFile = function (filename) {
    var entry = this.editorModels[filename];
    if (!entry) return;
    entry.model.dispose();
    delete this.editorModels[filename];
    if (this._openTabs) this._openTabs.delete(filename);
    if (this._javaSession && !this._suppressAutoSave) this._javaSession.changed();
    if (this._haskellCycles) this._haskellCycles.schedule();
    if (this._leftActiveFile === filename) this._leftActiveFile = null;
    if (this._rightActiveFile === filename) this._rightActiveFile = null;
    if (this.activeFileName === filename) {
      var remaining = Object.keys(this.editorModels);
      if (remaining.length > 0) this._setActiveFile(remaining[0]);
      else { this.activeFileName = null; this.editor.setModel(monaco.editor.createModel('')); }
    }
    this._renderTabs();
  };

  // Close editor files that are not visible for this step. Visibility can come
  // from starter files, explicit open_file, or watched backend files.
  TutorialCode.prototype._closeNonStepFiles = function (step) {
    var stepPaths = {};
    var visibleFiles = this._getStepVisibleFiles ? this._getStepVisibleFiles(step) : [];
    if (visibleFiles.length > 0) {
      visibleFiles.forEach(function (path) { stepPaths[path] = true; });
    } else if (step && step.files) {
      step.files.forEach(function (f) { stepPaths[f.path] = true; });
    }
    var self = this;
    Object.keys(this.editorModels).forEach(function (path) {
      if (!stepPaths[path]) self._closeFile(path);
    });
  };

  // ---------------------------------------------------------------------------
  // Files tree and open tabs (`file_tree: true`)
  //
  // Every step file keeps a Monaco model (drafts, test sync, and popouts rely
  // on that). The tree is how the learner finds files; the tab strip lists
  // the files they opened plus the step's open_file. A file shown only by a
  // programmatic switch (debugger, restored session) is a transient tab until
  // the learner switches away from it, which keeps it open.
  // ---------------------------------------------------------------------------

  var NARROW_LAYOUT_QUERY = '(max-width: 900px)';

  TutorialCode.prototype._fileSidebarHtml = function () {
    if (!this.fileTreeEnabled && !this.projectSearchEnabled) return '';
    return '<details class="tvm-file-sidebar" open>' +
      '<summary class="tvm-file-sidebar-summary">' + (this.fileTreeEnabled ? 'Files' : 'Search files') + '</summary>' +
      (this.projectSearchEnabled ? '<div class="tvm-project-search-host"></div>' : '') +
      (this.fileTreeEnabled ? '<div class="tvm-file-tree-host"></div>' : '') +
      '</details>';
  };

  function isNarrowLayout() {
    return !!(window.matchMedia && window.matchMedia(NARROW_LAYOUT_QUERY).matches);
  }

  TutorialCode.prototype._mountFileNavigator = function () {
    var sidebar = this.root.querySelector('.tvm-file-sidebar');
    if (!sidebar) return;
    var self = this;
    var signal = this._lifecycleEvents.signal;
    this._fileSidebarEl = sidebar;
    // Desktop shows the sidebar beside the editor, open, unless it is a
    // drawer; narrow screens fold it into a disclosure above the editor
    // that starts closed.
    var narrow = window.matchMedia ? window.matchMedia(NARROW_LAYOUT_QUERY) : null;
    var syncDisclosure = function () {
      sidebar.open = !(narrow && narrow.matches) && !sidebar.classList.contains('tvm-file-sidebar--drawer');
    };
    syncDisclosure();
    if (narrow && narrow.addEventListener) narrow.addEventListener('change', syncDisclosure, { signal: signal });
    var treeHost = sidebar.querySelector('.tvm-file-tree-host');
    if (treeHost && window.TutorialFileTree) {
      var tree = window.TutorialFileTree.mount(treeHost, {
        label: 'Files',
        onOpen: function (path) { self._openFileTab(path); },
      });
      this._fileTree = tree;
      signal.addEventListener('abort', function () { tree.destroy(); });
    }
    this._mountProjectSearch(sidebar.querySelector('.tvm-project-search-host'));
  };

  /**
   * Show the Files sidebar as a drawer (true) or as its usual column. A
   * drawer leaves the width to the editor and the diagram beside it: on
   * wide screens it starts closed, a narrow handle the learner opens when
   * needed, and the column opens again when the drawer ends. Narrow screens
   * keep the disclosure as the learner left it.
   * @param {boolean} asDrawer
   */
  TutorialCode.prototype._setFileNavigatorDrawer = function (asDrawer) {
    var sidebar = this._fileSidebarEl;
    if (!sidebar || sidebar.classList.contains('tvm-file-sidebar--drawer') === asDrawer) return;
    sidebar.classList.toggle('tvm-file-sidebar--drawer', asDrawer);
    if (!isNarrowLayout()) sidebar.open = !asDrawer;
  };

  /**
   * Tell optional workspace components that the learner wants to work with
   * code: a file opened (tree, search result, evidence link), Run, or
   * project search. The diagram pane leaves its maximized layout.
   * @param {'open-file'|'run'|'search'} reason
   */
  TutorialCode.prototype._notifyCodeRequested = function (reason) {
    if (typeof this._onCodeRequested === 'function') this._onCodeRequested(reason);
  };

  /** Paths the tab strip shows: every model, or with the Files tree the
   * tabs the learner opened plus the active file. */
  TutorialCode.prototype._tabPaths = function () {
    var models = this.editorModels;
    if (!this._openTabs) return Object.keys(models);
    var paths = Array.from(this._openTabs).filter(function (path) { return !!models[path]; });
    if (this.activeFileName && models[this.activeFileName] && paths.indexOf(this.activeFileName) === -1) {
      paths.push(this.activeFileName);
    }
    return paths;
  };

  /** Keep the file being left and the file being opened as tabs. */
  TutorialCode.prototype._pinTabsForSwitch = function (path) {
    if (!this._openTabs) return;
    if (this.activeFileName && this.editorModels[this.activeFileName]) this._openTabs.add(this.activeFileName);
    if (this.editorModels[path]) this._openTabs.add(path);
  };

  /** Open a file the learner chose (tree, search result, evidence link). */
  TutorialCode.prototype._openFileTab = function (path) {
    if (!this.editorModels[path]) return false;
    this._pinTabsForSwitch(path);
    this._setActiveFile(path);
    this._renderTabs();
    this._notifyCodeRequested('open-file');
    return true;
  };

  /**
   * The shown file and the cursor's line, for a diagram challenge's
   * "Pin this line"; null when no tutorial file is shown.
   * @returns {{path: string, line: number} | null}
   */
  /** The tutorial file shown in `editor` and its cursor's line, or null. */
  TutorialCode.prototype._editorLocation = function (editor) {
    var model = editor && editor.getModel();
    var position = editor && editor.getPosition();
    if (!model || !position) return null;
    var models = this.editorModels;
    var path = Object.keys(models).filter(function (candidate) { return models[candidate].model === model; })[0];
    return path ? { path: path, line: position.lineNumber } : null;
  };

  /**
   * Add an action for the cursor's line to the code editors: an item in
   * their context menu and, with `keys`, a key binding while an editor has
   * focus. run() gets the editor's {path, line}, or null outside a tutorial
   * file. Diagram challenges use it for "Pin line as evidence".
   * @param {{id: string, label: string, run: function(?{path: string, line: number}): void,
   *          keys?: {ctrlCmd?: boolean, alt?: boolean, shift?: boolean, key: string}}} action
   * @returns {function(): void} removes the action
   */
  TutorialCode.prototype.addEditorLineAction = function (action) {
    var self = this;
    var editors = [this.editor, this.editor2].filter(function (editor) {
      return editor && typeof editor.addAction === 'function';
    });
    var keybindings = [];
    var keys = action.keys;
    var keyCode = keys && window.monaco ? monaco.KeyCode['Key' + String(keys.key).toUpperCase()] : undefined;
    if (keyCode !== undefined) {
      keybindings.push((keys.ctrlCmd ? monaco.KeyMod.CtrlCmd : 0) | (keys.alt ? monaco.KeyMod.Alt : 0) |
        (keys.shift ? monaco.KeyMod.Shift : 0) | keyCode);
    }
    var handles = editors.map(function (editor) {
      return editor.addAction({
        id: action.id,
        label: action.label,
        keybindings: keybindings,
        contextMenuGroupId: 'navigation',
        contextMenuOrder: 0,
        run: function (target) { action.run(self._editorLocation(target)); },
      });
    });
    return function () { handles.forEach(function (handle) { handle.dispose(); }); };
  };

  /**
   * Mark lines in the code editors' margin: one mark per {path, line} of
   * `marks`, kept under `owner` (an empty list removes that owner's marks).
   * The marks live on each file's model, so they stay while the learner
   * switches files. Files without a model yet are skipped; call again once
   * the step's files are open.
   */
  TutorialCode.prototype.setEditorLineMarks = function (owner, marks) {
    if (!window.monaco) return;
    var all = this._editorLineMarks || (this._editorLineMarks = {});
    var previous = all[owner] || {};
    var lines = {};
    (marks || []).forEach(function (mark) { (lines[mark.path] = lines[mark.path] || []).push(mark.line); });
    var next = {};
    var models = this.editorModels;
    Object.keys(previous).concat(Object.keys(lines)).forEach(function (path) {
      var entry = models[path];
      if (!entry || next[path]) return;
      next[path] = entry.model.deltaDecorations(previous[path] || [], (lines[path] || []).map(function (line) {
        return {
          range: new monaco.Range(line, 1, line, 1),
          options: { isWholeLine: true, linesDecorationsClassName: 'tvm-editor-line-mark' },
        };
      }));
    });
    all[owner] = next;
  };

  /** The trimmed text of a project file's line, or null when there is none. */
  TutorialCode.prototype.projectLineText = function (path, line) {
    var entry = this.editorModels[path];
    if (!entry || !(line >= 1 && line <= entry.model.getLineCount())) return null;
    return entry.model.getLineContent(line).trim();
  };

  TutorialCode.prototype.currentEditorLocation = function () {
    var path = this.activeFileName;
    var entry = path && this.editorModels[path];
    if (!entry) return null;
    var editor = [this.editor, this.editor2].filter(function (candidate) {
      return candidate && candidate.getModel() === entry.model;
    })[0];
    var position = editor && editor.getPosition();
    return position ? { path: path, line: position.lineNumber } : null;
  };

  /** Close a tab with the Files tree on. The model and its draft remain. */
  TutorialCode.prototype._closeTab = function (path) {
    if (!this._openTabs) return;
    var paths = this._tabPaths();
    var index = paths.indexOf(path);
    if (index === -1 || paths.length < 2) return;
    this._openTabs.delete(path);
    if (this.activeFileName === path) this._setActiveFile(paths[index + 1] || paths[index - 1]);
    this._renderTabs();
    var activeLabel = this.editorTabsEl && this.editorTabsEl.querySelector('.tvm-tab-label[aria-current="true"]');
    if (activeLabel) activeLabel.focus({ preventScroll: true });
  };

  // Bulk loads switch the active file once per opened model; the tree
  // follows only the final state, once per task.
  TutorialCode.prototype._scheduleFileTreeSync = function () {
    if (!this._fileTree || this._fileTreeSyncPending) return;
    this._fileTreeSyncPending = true;
    var self = this;
    Promise.resolve().then(function () {
      self._fileTreeSyncPending = false;
      if (!self._fileTree || self._destroyed) return;
      var paths = Object.keys(self.editorModels).sort();
      var signature = paths.join('\n');
      if (signature !== self._fileTreeSignature) {
        self._fileTreeSignature = signature;
        self._fileTree.setPaths(paths);
      }
      self._fileTree.setActive(self.activeFileName);
    });
  };

  // ---------------------------------------------------------------------------
  // Project search (`project_search: true`) and source reveal
  // ---------------------------------------------------------------------------

  var SOURCE_REVEAL_MS = 2000;

  function isProjectSearchShortcut(event) {
    return (event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey &&
      (event.code === 'KeyF' || String(event.key).toLowerCase() === 'f');
  }

  TutorialCode.prototype._mountProjectSearch = function (host) {
    if (!host || !window.TutorialProjectSearch) return;
    var self = this;
    var signal = this._lifecycleEvents.signal;
    var search = window.TutorialProjectSearch.mount(host, {
      getFiles: function () { return self._projectSearchFiles(); },
      onOpen: function (path, line, column) { self.revealSource(path, line, column); },
      // The Diagram pane (js/tutorial-diagram-pane.js) owns diagram hits.
      onOpenDiagram: function (diagramId, query, options) {
        if (typeof self.revealDiagramText === 'function') self.revealDiagramText(diagramId, query, options);
      },
      onReset: function () {
        if (typeof self.clearDiagramTextHighlights === 'function') self.clearDiagramTextHighlights();
      },
    });
    this._projectSearch = search;
    signal.addEventListener('abort', function () { search.destroy(); });
    // Ctrl/Cmd+Shift+F works anywhere inside the tutorial, including the code
    // editor (capture runs before Monaco's own key handling).
    this.root.addEventListener('keydown', function (event) {
      if (!isProjectSearchShortcut(event)) return;
      if (event.target && event.target.closest && event.target.closest('dialog[open]')) return;
      event.preventDefault();
      event.stopPropagation();
      self._openProjectSearch();
    }, { capture: true, signal: signal });
  };

  TutorialCode.prototype._openProjectSearch = function () {
    if (!this._projectSearch) return false;
    this._notifyCodeRequested('search');
    if (this._fileSidebarEl && !this._fileSidebarEl.open) this._fileSidebarEl.open = true;
    this._projectSearch.open();
    return true;
  };

  /**
   * Current editor contents of every step file, drafts included, then the
   * diagrams loaded in the Diagram pane (none before a challenge's lock-in).
   */
  TutorialCode.prototype._projectSearchFiles = function () {
    var files = this._buildRefactoringWorkspace({}).files.map(function (file) {
      return { path: file.filename, content: file.content };
    });
    var diagrams = typeof this.authoredDiagramSearchEntries === 'function' ? this.authoredDiagramSearchEntries() : [];
    return files.concat(diagrams);
  };

  /**
   * Whether `path` is a file of the current step's project: an open model
   * (what project search and revealSource read) or a file the step declares
   * and is still loading. `path:line` references link only to these.
   * @param {string} path
   */
  TutorialCode.prototype.hasProjectFile = function (path) {
    if (this.editorModels[path]) return true;
    var step = this.steps && this.steps[this.currentStep];
    return !!(step && Array.isArray(step.files) && step.files.some(function (file) {
      return file && file.path === path;
    }));
  };

  /**
   * Open `path` as a tab, put the cursor at line/column, highlight the line
   * for two seconds, and focus the editor. Search results and evidence links
   * use this. Returns false when the current step has no such file.
   */
  TutorialCode.prototype.revealSource = function (path, line, column) {
    var entry = this.editorModels[path];
    if (!entry || !this.editor) return false;
    this._openFileTab(path);
    // While search is open the sidebar stays put, so its results stay in view.
    var searching = !!(this._projectSearch && this._projectSearch.isOpen());
    if (this._fileTree) this._fileTree.revealPath(path, { scroll: !searching });
    var editor = this._splitActive && this.editor2 && this._paneForFile(path) === 'right' ? this.editor2 : this.editor;
    var lineNumber = Math.min(Math.max(1, Math.floor(Number(line)) || 1), entry.model.getLineCount());
    var columnNumber = Math.max(1, Math.floor(Number(column === undefined ? 1 : column)) || 1);
    editor.setPosition({ lineNumber: lineNumber, column: columnNumber });
    editor.revealLineInCenter(lineNumber);
    this._highlightSourceLine(editor, lineNumber);
    editor.focus();
    return true;
  };

  TutorialCode.prototype._highlightSourceLine = function (editor, lineNumber) {
    clearTimeout(this._sourceRevealTimer);
    if (this._sourceRevealDecorations) this._sourceRevealDecorations.clear();
    var decorations = editor.createDecorationsCollection([{
      range: new monaco.Range(lineNumber, 1, lineNumber, 1),
      options: { isWholeLine: true, className: 'tvm-source-reveal-line', linesDecorationsClassName: 'tvm-source-reveal-gutter' },
    }]);
    this._sourceRevealDecorations = decorations;
    var self = this;
    this._sourceRevealTimer = setTimeout(function () {
      decorations.clear();
      if (self._sourceRevealDecorations === decorations) self._sourceRevealDecorations = null;
    }, SOURCE_REVEAL_MS);
  };

  /**
   * Sync the active file to its backend and, when enabled, browser storage.
   *
   * @returns {Promise<boolean>} true only when every required save completed.
   */
  TutorialCode.prototype._saveCurrentFile = function () {
    if (!this.activeFileName) return Promise.resolve(false);
    if (this._mixedBackendMode) {
      this._setActiveBackend(this._stepRequestedBackend(this.steps[this.currentStep]));
    }
    var self = this;
    var filename = this.activeFileName;
    return this._syncFileToBackend(filename).then(function () {
      var progressSaved = true;
      if (self.autoSaveEnabled) {
        progressSaved = self._saveFile(filename);
        self._reportAutoSaveResult(progressSaved);
      }
      var tab = self.editorTabsEl.querySelector('.tvm-tab.active');
      if (!tab && self.editorTabsElRight) tab = self.editorTabsElRight.querySelector('.tvm-tab.active');
      if (tab && progressSaved) {
        tab.classList.add('saved');
        setTimeout(function () { tab.classList.remove('saved'); }, 1200);
      }
      if (self.config.backend === 'react') self._patchReactPreview();
      // UML: refresh on explicit save if this file is watched
      if (self._umlWatchedFiles.indexOf(filename) !== -1) {
        self._scheduleUMLRefresh(true);
      }
      return progressSaved;
    }).catch(function (error) {
      self._appendOutput(
        '\n\u2717 Could not save ' + filename + ': ' +
        (error && error.message || error) + '\n',
        'err'
      );
      return false;
    });
  };

  // ---------------------------------------------------------------------------
  // UML Popup / BroadcastChannel
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._initUMLBroadcastChannel = function () {
    if (!window.BroadcastChannel || !this._umlDiagramEnabled) return;
    var self = this;
    this._umlChannel = new BroadcastChannel('uml-sync-' + window.location.pathname);
    this._umlChannel.addEventListener('message', function (e) {
      if (e.data.type === 'uml-ready') self._broadcastUMLState();
      if (e.data.type === 'uml-source-reveal') self._revealUMLSource(e.data.source);
      if (e.data.type === 'uml-view-change' && ['design', 'implementation'].indexOf(e.data.view) !== -1) {
        self._setUMLDiagramView(e.data.view);
      }
    });
  };

  TutorialCode.prototype._broadcastUMLState = function () {
    if (!this._umlChannel || !this._umlLastDiagrams) return;
    this._umlChannel.postMessage({
      type: 'uml-update',
      classDiagram: this._umlLastDiagrams.classDiagram
        ? this._applyTutorialClassLayout(this._umlLastDiagrams.classDiagram)
        : null,
      sequenceDiagram: this._umlLastDiagrams.sequenceDiagram || null,
      rawDiagrams: this._umlLastDiagrams,
      language: this._umlAnalysisLanguage,
      diagramView: this._umlDiagramView,
      classLayout: this._umlClassLayoutPreference,
      revealableFiles: Object.keys(this.editorModels),
      activeType: this._umlActiveType,
      color: this._umlCustomColor,
      darkMode: document.documentElement.classList.contains('dark-mode')
    });
  };

  TutorialCode.prototype._openUMLPopout = function () {
    var url = this.config.umlPopupUrl;
    if (!url) return;
    var channelName = 'uml-sync-' + window.location.pathname;
    var fullUrl = url + '?channel=' + encodeURIComponent(channelName);
    if (this._umlPopupWindow && !this._umlPopupWindow.closed) {
      this._umlPopupWindow.focus();
      this._broadcastUMLState();
      return;
    }
    this._umlPopupWindow = window.open(fullUrl, 'uml-popup',
      'width=900,height=700,resizable=yes,scrollbars=yes');
  };

  // ---------------------------------------------------------------------------
  // Tab / Instructions Pop-Out (TutorialPopoutManager bridge)
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._popoutFile = function (filename) {
    if (!this._popoutManager || !this._popoutManager.isAvailable()) return;
    var meta = this._fileMeta(filename);
    if (!meta) return;
    var win = this._popoutManager.detachFile(filename, meta);
    if (!win) {
      this._showPopupBlockedToast('Popup blocked — click to detach ' + filename, (function (self) {
        return function () { self._popoutFile(filename); };
      })(this));
      return;
    }
    this._renderTabs();
    if (this._splitActive) {
      // If the detached file was the active file in its pane, swap to another file
      var pane = this._paneForFile(filename);
      if (pane === 'left' && this._leftActiveFile === filename) this._pickPaneActive('left');
      if (pane === 'right' && this._rightActiveFile === filename) this._pickPaneActive('right');
    } else if (this.activeFileName === filename) {
      var rest = Object.keys(this.editorModels).filter(function (f) {
        return f !== filename;
      });
      if (rest.length) this._setActiveFile(rest[0]);
    }
  };

  TutorialCode.prototype._isPaneDetached = function (pane) {
    if (!this._popoutManager) return false;
    return this._popoutManager.isDetached('pane:' + pane);
  };

  TutorialCode.prototype._popoutPane = function (pane) {
    if (!this._popoutManager || !this._popoutManager.isAvailable()) return;
    if (!this._splitActive) return;
    var self = this;
    var files = Object.keys(this.editorModels)
      .filter(function (f) { return self._paneForFile(f) === pane; });
    if (!files.length) return;
    var meta = files.map(function (f) {
      var entry = self.editorModels[f];
      return {
        filename: f,
        content: entry.model.getValue(),
        language: entry.model.getLanguageId
          ? entry.model.getLanguageId()
          : (entry.model._languageId || ''),
      };
    });
    var activeFile = pane === 'left' ? this._leftActiveFile : this._rightActiveFile;
    if (!activeFile || files.indexOf(activeFile) === -1) activeFile = files[0];
    var win = this._popoutManager.detachPane(pane, {
      files: meta,
      activeFile: activeFile,
      darkMode: document.documentElement.classList.contains('dark-mode'),
    });
    if (!win) {
      this._showPopupBlockedToast('Popup blocked — click to detach ' + pane + ' pane',
        (function (s, p) { return function () { s._popoutPane(p); }; })(this, pane));
      return;
    }
    this._renderTabs();
    // Layout the remaining pane to fill the freed width
    if (this.editor && this.editor.layout) try { this.editor.layout(); } catch (e) {/*ignore*/}
    if (this.editor2 && this.editor2.layout) try { this.editor2.layout(); } catch (e) {/*ignore*/}
  };

  TutorialCode.prototype._wirePanePopoutButtons = function () {
    if (!this.root) return;
    var self = this;
    var btns = this.root.querySelectorAll('.tvm-editor-pane-popout-btn');
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pane = btn.getAttribute('data-pane');
        if (pane) self._popoutPane(pane);
      });
    });
  };

  TutorialCode.prototype._wireOutputPopoutButton = function () {
    if (!this.root) return;
    var self = this;
    var btns = this.root.querySelectorAll('.tvm-output-popout-btn');
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () { self._popoutOutput(); });
    });
  };

  TutorialCode.prototype._popoutOutput = function () {
    if (!this._popoutManager || !this._popoutManager.isAvailable()) return;
    var meta = this._outputMeta();
    if (!meta) return;
    meta.controls = this._collectOutputControlsState();
    var win = this._popoutManager.detachOutput(meta);
    if (!win) {
      this._showPopupBlockedToast('Popup blocked — click to detach output',
        this._popoutOutput.bind(this));
      return;
    }
    this._refreshOutputDetachedState();
    this._installOutputObserver();
  };

  TutorialCode.prototype._graphMeta = function () {
    if (!this.gitGraphContainerEl) return null;
    return {
      html: this.gitGraphContainerEl.innerHTML || '',
      darkMode: document.documentElement.classList.contains('dark-mode'),
    };
  };

  TutorialCode.prototype._isGraphDetached = function () {
    return !!(this._popoutManager && this._popoutManager.isDetached('graph'));
  };

  TutorialCode.prototype._popoutGraph = function () {
    if (!this._popoutManager || !this._popoutManager.isAvailable()) return;
    var meta = this._graphMeta();
    if (!meta) return;
    var win = this._popoutManager.detachGraph(meta);
    if (!win) {
      this._showPopupBlockedToast('Popup blocked — click to detach git graph',
        this._popoutGraph.bind(this));
      return;
    }
    // Trigger a fresh render so the popup gets the latest state, even if
    // nothing has changed since the last refresh.
    if (this._refreshGitGraph) this._refreshGitGraph();
  };

  TutorialCode.prototype._collectOutputControlsState = function () {
    if (!this.root) return {};
    var argsInput = this.root.querySelector('.tvm-args-input');
    var streamSel = this.root.querySelector('.tvm-stream-filter');
    var runBtn = this.root.querySelector('.tvm-run-btn');
    var stopBtn = this.root.querySelector('.tvm-stop-btn');
    return {
      argsVisible: !!(argsInput && argsInput.style.display !== 'none'),
      args: argsInput ? argsInput.value : '',
      streamFilterVisible: !!(streamSel && streamSel.style.display !== 'none'),
      streamFilter: streamSel ? streamSel.value : 'all',
      runDisabled: !!(runBtn && runBtn.disabled),
      stopVisible: !!(stopBtn && stopBtn.style.display !== 'none'),
    };
  };

  TutorialCode.prototype._outputMeta = function () {
    var pre = this.root && this.root.querySelector('.tvm-output-pre');
    var termContainer = this.root && this.root.querySelector('.tvm-terminal-container');
    var previewFrame = this.root && this.root.querySelector('.tvm-preview-frame');
    var kind, content;
    if (previewFrame) {
      // Live preview (react): main renders into iframe.srcdoc (not .src).
      // Broadcast the srcdoc string so the popup's iframe can mount the same
      // bundled HTML. Refreshes/edits in main re-fire the iframe's load
      // event, which re-broadcasts the latest srcdoc to the popup.
      kind = 'preview';
      content = previewFrame.srcdoc || previewFrame.src || '';
    } else if (pre) {
      kind = 'output';
      content = pre.innerHTML;
    } else if (termContainer && this.term && this.term.buffer) {
      kind = 'terminal';
      content = this._serializeTerminal();
    } else {
      return null;
    }
    return {
      kind: kind,
      content: content,
      previewGeneration: kind === 'preview' ? this._reactPreviewGeneration : null,
      darkMode: document.documentElement.classList.contains('dark-mode'),
    };
  };

  TutorialCode.prototype._serializeTerminal = function () {
    if (!this.term || !this.term.buffer || !this.term.buffer.active) return '';
    var buf = this.term.buffer.active;
    var lines = [];
    for (var i = 0; i < buf.length; i++) {
      var line = buf.getLine(i);
      if (line) lines.push(line.translateToString(true));
    }
    return lines.join('\n');
  };

  TutorialCode.prototype._installOutputObserver = function () {
    if (this._outputObserver || this._termRenderDispose || this._previewFrameSync) return;
    var self = this;
    var pre = this.root && this.root.querySelector('.tvm-output-pre');
    var previewFrame = this.root && this.root.querySelector('.tvm-preview-frame');
    if (previewFrame) {
      // Preview: re-broadcast the iframe srcdoc whenever it loads (build /
      // hot-patch / refresh).
      this._previewFrameSync = function () {
        var activePreviewFrame = self._previewFrame;
        if (self._popoutManager && self._popoutManager.isDetached('output')) {
          self._popoutManager.broadcastOutputUpdate({
            kind: 'preview',
            content: activePreviewFrame.srcdoc || activePreviewFrame.src || '',
            previewGeneration: self._reactPreviewGeneration,
          });
        }
      };
      previewFrame.addEventListener('load', this._previewFrameSync);
    }
    if (pre) {
      var debounced;
      this._outputObserver = new MutationObserver(function () {
        clearTimeout(debounced);
        debounced = setTimeout(function () {
          if (self._popoutManager && self._popoutManager.isDetached('output')) {
            self._popoutManager.broadcastOutputUpdate({
              kind: 'output',
              content: pre.innerHTML,
            });
            self._popoutManager.broadcastOutputControlsState(self._collectOutputControlsState());
          }
        }, 60);
      });
      this._outputObserver.observe(pre, { childList: true, characterData: true, subtree: true });
    }
    if (this.term && this.term.onRender) {
      // Terminal: re-serialize on every refresh tick (xterm fires onRender).
      var termDebounced;
      this._termRenderDispose = this.term.onRender(function () {
        clearTimeout(termDebounced);
        termDebounced = setTimeout(function () {
          if (self._popoutManager && self._popoutManager.isDetached('output')) {
            self._popoutManager.broadcastOutputUpdate({
              kind: 'terminal',
              content: self._serializeTerminal(),
            });
          }
        }, 60);
      });
    }
  };

  TutorialCode.prototype._uninstallOutputObserver = function () {
    if (this._outputObserver) {
      this._outputObserver.disconnect();
      this._outputObserver = null;
    }
    if (this._termRenderDispose && this._termRenderDispose.dispose) {
      try { this._termRenderDispose.dispose(); } catch (e) { /* ignore */ }
      this._termRenderDispose = null;
    }
    if (this._previewFrameSync) {
      var pf = this.root && this.root.querySelector('.tvm-preview-frame');
      if (pf) try { pf.removeEventListener('load', this._previewFrameSync); } catch (e) {/*ignore*/}
      this._previewFrameSync = null;
    }
  };

  TutorialCode.prototype._refreshOutputDetachedState = function () {
    var detached = this._popoutManager && this._popoutManager.isDetached('output');
    var panel = this.root && (
      this.root.querySelector('.tvm-output-panel')
      || this.root.querySelector('.tvm-terminal-panel')
      || this.root.querySelector('.tvm-preview-panel')
    );
    if (!panel) return;
    // Prolog's separate Interpreter stays local when ordinary Output detaches.
    var hidePanel = !!detached && !this._prologInterpreter;
    panel.classList.toggle('tvm-output-detached', hidePanel);
    var workspace = this.root.querySelector('.tvm-workspace');
    if (workspace) workspace.classList.toggle('tvm-workspace-output-detached', hidePanel);
    if (this._prologInterpreter) this._prologInterpreter.setOutputDetached(!!detached);

    // Floating reattach chip — anchored to the workspace corner. Replaces
    // the in-panel indicator since the panel itself is now display: none.
    var chip = workspace && workspace.querySelector(':scope > .tvm-output-detached-chip');
    if (hidePanel) {
      if (workspace && !chip) {
        chip = document.createElement('div');
        chip.className = 'tvm-output-detached-chip';
        var label = panel.classList.contains('tvm-preview-panel') ? 'Live preview'
          : panel.classList.contains('tvm-terminal-panel') ? 'Terminal'
          : 'Output';
        chip.innerHTML = '<span class="tvm-tab-detached-badge">' + label + ' detached</span>'
          + '<button class="tvm-tab-reattach" type="button" data-original-title="Bring it back to the main view">↩</button>';
        workspace.appendChild(chip);
        var self = this;
        chip.querySelector('.tvm-tab-reattach').addEventListener('click', function (e) {
          e.stopPropagation();
          self._popoutManager.requestPopupClose('output');
        });
      }
    } else if (chip) {
      chip.parentNode.removeChild(chip);
    }
  };

  TutorialCode.prototype._popoutInstructions = function () {
    if (!this._popoutManager || !this._popoutManager.isAvailable()) return;
    var win = this._popoutManager.detachInstructions();
    if (!win) {
      this._showPopupBlockedToast('Popup blocked — click to detach instructions',
        this._popoutInstructions.bind(this));
      return;
    }
    this._refreshInstructionsDetachedState();
  };

  TutorialCode.prototype._paneMeta = function (pane) {
    var self = this;
    var files = Object.keys(this.editorModels)
      .filter(function (f) { return self._paneForFile(f) === pane; })
      .map(function (f) {
        var entry = self.editorModels[f];
        return {
          filename: f,
          content: entry.model.getValue(),
          language: entry.model.getLanguageId
            ? entry.model.getLanguageId()
            : (entry.model._languageId || ''),
          readOnly: self._isReadOnlyFile(f),
        };
      });
    if (!files.length) return null;
    var activeFile = pane === 'left' ? this._leftActiveFile : this._rightActiveFile;
    if (!activeFile || !files.find(function (f) { return f.filename === activeFile; })) {
      activeFile = files[0].filename;
    }
    return {
      pane: pane,
      files: files,
      activeFile: activeFile,
      darkMode: document.documentElement.classList.contains('dark-mode'),
    };
  };

  TutorialCode.prototype._fileMeta = function (filename) {
    var entry = this.editorModels[filename];
    if (!entry) return null;
    return {
      content: entry.model.getValue(),
      language: entry.model.getLanguageId ? entry.model.getLanguageId()
              : (entry.model._languageId || ''),
      darkMode: document.documentElement.classList.contains('dark-mode'),
      readOnly: this._isReadOnlyFile(filename),
    };
  };

  TutorialCode.prototype._buildRefactoringWorkspace = function (request) {
    request = request || {};
    var step = this.steps[this.currentStep] || {};
    var paths = [];
    if (step.files && step.files.length) {
      paths = step.files.map(function (f) { return f.path; });
    } else {
      paths = Object.keys(this.editorModels);
    }
    var seen = {};
    var files = [];
    for (var i = 0; i < paths.length; i++) {
      var filename = paths[i];
      if (!filename || seen[filename]) continue;
      seen[filename] = true;
      var entry = this.editorModels[filename];
      var spec = null;
      if (step.files) {
        for (var s = 0; s < step.files.length; s++) {
          if (step.files[s].path === filename) { spec = step.files[s]; break; }
        }
      }
      var content = entry ? entry.model.getValue() : ((spec && spec.content) || '');
      if (request.activeFile === filename && typeof request.activeContent === 'string') {
        content = request.activeContent;
      }
      var language = entry && entry.model.getLanguageId
        ? entry.model.getLanguageId()
        : ((spec && spec.language) || detectLanguage(filename));
      files.push({ filename: filename, content: content, language: language });
    }
    return {
      activeFile: request.activeFile || this.activeFileName || (files[0] && files[0].filename) || null,
      files: files,
      stepIndex: this.currentStep,
      tutorialId: this.tutorialId,
    };
  };

  TutorialCode.prototype._applyRefactoringEdits = function (edits, plan, request) {
    request = request || {};
    // Refuse the whole plan: a rename applied to only the writable files
    // would leave the read-only files referring to the old name.
    var self = this;
    var lockedFile = (edits || []).map(function (edit) { return edit && edit.filename; })
      .find(function (filename) { return filename && self._isReadOnlyFile(filename); });
    if (lockedFile) {
      return Promise.reject(new Error('This refactoring would change ' + lockedFile + ', which is read-only in this tutorial.'));
    }
    if (request.activeFile && typeof request.activeContent === 'string' && this.editorModels[request.activeFile]) {
      this._applyFileEditFromPopup(request.activeFile, request.activeContent);
    }
    var self = this;
    var changed = window.SebookRefactorings.applyEditsToModels(monaco, edits, function (filename) {
      var entry = self.editorModels[filename];
      return entry ? entry.model : null;
    });
    var syncs = changed.map(function (filename) {
      return Promise.resolve(self._syncFileToBackend(filename));
    });
    if (this.autoSaveEnabled && changed.length) this._autoSaveProgress();
    if (this._popoutManager) {
      changed.forEach(function (filename) {
        if (self._popoutManager.isDetached('tab:' + filename)) {
          var meta = self._fileMeta(filename);
          if (meta) self._popoutManager._sendFileSnapshot(filename, meta);
        }
      });
      this._rebroadcastDetachedPanes();
    }
    if (this._umlDiagramEnabled && changed.some(function (f) { return self._umlWatchedFiles.indexOf(f) !== -1; })) {
      this._scheduleUMLRefresh(true);
    }
    return Promise.all(syncs).then(function () {
      return { changedFiles: changed };
    });
  };

  TutorialCode.prototype._pickPaneActive = function (pane) {
    var self = this;
    var candidates = Object.keys(this.editorModels).filter(function (f) {
      if (self._popoutManager && self._popoutManager.isDetached('tab:' + f)) return false;
      return self._paneForFile(f) === pane;
    });
    if (pane === 'left') {
      this._leftActiveFile = candidates[0] || null;
      if (this.editor && candidates[0]) this.editor.setModel(this.editorModels[candidates[0]].model);
      else if (this.editor) this.editor.setModel(monaco.editor.createModel(''));
    } else {
      this._rightActiveFile = candidates[0] || null;
      if (this.editor2 && candidates[0]) this.editor2.setModel(this.editorModels[candidates[0]].model);
      else if (this.editor2) this.editor2.setModel(monaco.editor.createModel(''));
    }
    this._renderTabs();
  };

  TutorialCode.prototype._showPopupBlockedToast = function (msg, retry) {
    if (this._popupBlockedToast) {
      try { document.body.removeChild(this._popupBlockedToast); } catch (e) { /* ignore */ }
      this._popupBlockedToast = null;
    }
    var toast = document.createElement('div');
    toast.className = 'tvm-popup-blocked-toast';
    toast.textContent = msg;
    toast.addEventListener('click', function () {
      try { document.body.removeChild(toast); } catch (e) { /* ignore */ }
      retry();
    });
    document.body.appendChild(toast);
    this._popupBlockedToast = toast;
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 8000);
  };

  TutorialCode.prototype._playwrightStepConfig = function (step) {
    var base = this.playwrightConfig || {};
    var local = (step && step.playwright && typeof step.playwright === 'object') ? step.playwright : {};
    var out = {};
    Object.keys(base).forEach(function (key) { out[key] = base[key]; });
    Object.keys(local).forEach(function (key) { out[key] = local[key]; });
    return out;
  };

  TutorialCode.prototype._globToRegExp = function (glob) {
    var s = String(glob || '').replace(/[.+^${}()|[\]\\]/g, '\\$&');
    s = s.replace(/\*\*/g, '\u0000');
    s = s.replace(/\*/g, '[^/]*');
    s = s.replace(/\u0000/g, '.*');
    return new RegExp('^' + s + '$');
  };

  TutorialCode.prototype._isPlaywrightTestFile = function (filename, step) {
    if (!this._playwrightMode || !filename) return false;
    var cfg = this._playwrightStepConfig(step);
    var patterns = cfg.test_files || cfg.testFiles || [];
    if (!Array.isArray(patterns)) patterns = [patterns];
    if (patterns.length > 0) {
      for (var i = 0; i < patterns.length; i++) {
        if (this._globToRegExp(patterns[i]).test(filename)) return true;
      }
      return false;
    }
    return /(?:^|\/)tests?\//i.test(filename) || /\.(spec|test)\.[jt]sx?$/i.test(filename);
  };

  TutorialCode.prototype._getPlaywrightTestFiles = function (step) {
    if (!this._playwrightMode) return [];
    var seen = {};
    var files = [];
    function add(name) {
      if (!name || seen[name]) return;
      seen[name] = true;
      files.push(name);
    }
    if (step && step.files) {
      for (var i = 0; i < step.files.length; i++) {
        if (this._isPlaywrightTestFile(step.files[i].path, step)) add(step.files[i].path);
      }
    }
    Object.keys(this.editorModels || {}).forEach(function (name) {
      if (this._isPlaywrightTestFile(name, step)) add(name);
    }, this);
    return files;
  };

  TutorialCode.prototype._stepHasTests = function (step) {
    return !!(step && step.tests && step.tests.length > 0);
  };

  TutorialCode.prototype._stepHasQuiz = function (step) {
    return !!(!this.disableQuiz && step && step.quiz && step.quiz.questions
      && step.quiz.questions.length);
  };

  TutorialCode.prototype._stepHasStudentPlaywrightTests = function (step) {
    return !!(this._playwrightMode && this._getPlaywrightTestFiles(step).length > 0);
  };

  TutorialCode.prototype._updatePreviewTestButton = function () {
    if (!this._previewTestBtn) return;
    var step = this.steps[this.currentStep];
    var hasStudentTests = this._stepHasStudentPlaywrightTests(step);
    this._previewTestBtn.style.display = hasStudentTests ? '' : 'none';
    this._previewTestBtn.disabled = !hasStudentTests;
  };

  TutorialCode.prototype._clearStudentTestPanel = function () {
    var panel = this.root && this.root.querySelector('.tvm-preview-test-panel');
    if (!panel) return;
    panel.style.display = 'none';
    panel.innerHTML = '';
  };

  // What the instructions view shows for a step: its instructions, or the
  // practice break while the current timed step is locked.
  TutorialCode.prototype._instructionsStepView = function (index) {
    if (index === this.currentStep && this._timedPracticeLockoutView) return this._timedPracticeLockoutView;
    var step = this.steps[index];
    return {
      title: step.title || '',
      titleHTML: this._renderInlineMarkdown(step.title || ''),
      instructionsHTML: this._stepInstructionsHTML(step),
    };
  };

  TutorialCode.prototype._buildInstructionsSnapshot = function () {
    var self = this;
    // A locked timed step offers no tests, knowledge check, or Next.
    var lockedOut = !!this._timedPracticeLockoutView;
    return {
      currentStep: this.currentStep,
      // The popout loads the C4 toolkit only for a C4 tutorial (spec §3.2, §11).
      backend: this.config.backend,
      darkMode: document.documentElement.classList.contains('dark-mode'),
      stepsUnlocked: Array.from(this._stepsUnlocked || []),
      hasTests: !lockedOut && this._stepHasTests(this.steps[this.currentStep]),
      hasQuiz: !lockedOut && this._stepHasQuiz(this.steps[this.currentStep]),
      lockedOut: lockedOut,
      nextLocked: this._isNextStepLocked(),
      nextLockedLabel: this._nextLockedLabel(this.currentStep),
      challengeRecords: this._diagramChallengeRecords,
      reviewRecords: this._designReviewRecords,
      cooldownSeconds: this._testCooldownSeconds || 0,
      cooldownRemaining: this._cooldownRemaining(this.currentStep),
      testGate: this._testGate(),
      steps: this.steps.map(function (_, index) { return self._instructionsStepView(index); }),
    };
  };

  /** Next opens the knowledge check, so only the step's own work locks it. */
  TutorialCode.prototype._isNextStepLocked = function (idx) {
    if (idx == null) idx = this.currentStep;
    return !this._stepGateSatisfied(idx, { quiz: false });
  };

  TutorialCode.prototype._hasUnpassedQuiz = function (index) {
    return this._stepHasQuiz(this.steps[index]) && !this._quizPassed.has(index);
  };

  /**
   * The one completion gate of step `index`, used by Next (here and in the
   * instructions popout) and by every path that unlocks the following step.
   * Under require_tests the step's tests must pass and its diagram challenge
   * must be passed; under require_quiz its knowledge check must be passed,
   * unless options.quiz is false (Next itself opens that check). Steps
   * without tests or a challenge have nothing to pass, and instructor mode
   * never locks. Timed practice asks _timedPracticeStepSolved instead, which
   * reports what was passed whatever require_tests says.
   */
  TutorialCode.prototype._stepGateSatisfied = function (index, options) {
    var step = this.steps[index];
    if (!step) return false;
    var waived = !this.requireTests || this.instructorMode;
    // Numeric legacy saves used the next unlock as completion evidence.
    // Versioned lessons have explicit identities: a later lesson's access
    // must not credit a replacement lesson's required tests.
    var testsOk = !this._stepHasTests(step) || waived || this._stepsPassed.has(index) ||
      (!this.progressVersion && this._stepsUnlocked.has(index + 1));
    var exercisesOk = waived || this._stepExercisesPassed(index);
    var quizOk = (options && options.quiz === false) || !this.requireQuiz || !this._hasUnpassedQuiz(index);
    return testsOk && exercisesOk && quizOk;
  };

  /** Next: open the knowledge check, or unlock and load the following step. */
  TutorialCode.prototype._requestNextStep = function (index) {
    if (this._isNextStepLocked(index)) {
      // A stale popout control may ask; tell it the current lock state.
      this._broadcastNavState();
      return;
    }
    var step = this.steps[index];
    if (this._stepHasQuiz(step)) {
      // _showStepQuiz broadcasts 'quiz-show', so the popout mounts it too.
      this._showStepQuiz(index);
      return;
    }
    // A step with nothing to pass completes timed practice by continuing.
    var nothingToPass = !this._stepHasTests(step) && !this._stepHasExercise(step);
    this._markTimedPracticeCompleteIfSolved(index, { force: nothingToPass });
    this._stepsUnlocked.add(index + 1);
    if (this.autoSaveEnabled) this._autoSaveProgress();
    this.loadStep(index + 1);
  };

  // ---------------------------------------------------------------------------
  // Diagram challenges (js/tutorial-diagram-challenge.js). The widget owns the
  // challenge UI and its rules (DiagramChallengeCore); the runtime owns the
  // records (`diagramChallenges` in the progress record, keyed by
  // _draftStepKey) and gating.
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._stepHasDiagramChallenge = function (step) {
    return !!(step && step.diagram_challenge && typeof step.diagram_challenge === 'object');
  };

  TutorialCode.prototype.currentStepHasDiagramChallenge = function () {
    return this._stepHasDiagramChallenge(this.steps[this.currentStep]);
  };

  TutorialCode.prototype._diagramChallengePassed = function (index) {
    var core = window.DiagramChallengeCore;
    return !!(core && core.isPassed(this._diagramChallengeRecords[this._draftStepKey(index)]));
  };

  TutorialCode.prototype._stepIndexForDraftKey = function (key) {
    for (var i = 0; i < this.steps.length; i++) {
      if (this._draftStepKey(i) === key) return i;
    }
    return -1;
  };

  /** Mount the current step's challenge; joins the step readiness barrier. */
  TutorialCode.prototype._mountDiagramChallenges = function () {
    if (!window.DiagramChallenge || !this.stepContentEl) return Promise.resolve();
    var self = this;
    return window.DiagramChallenge.initFrom(this.stepContentEl, {
      runtime: this,
      instructorMode: this.instructorMode,
      records: this._diagramChallengeRecords,
      onRecord: function (key, record) { self._storeDiagramChallengeRecord(key, record); },
    });
  };

  TutorialCode.prototype._storeDiagramChallengeRecord = function (key, record) {
    var index = this._stepIndexForDraftKey(key);
    if (index < 0 || !record) return;
    var wasPassed = this._diagramChallengePassed(index);
    this._diagramChallengeRecords[key] = record;
    if (!wasPassed && this._diagramChallengePassed(index)) this._recordExercisePass(index);
    else if (this.autoSaveEnabled) this._autoSaveProgress();
    this._broadcastNavState();
  };

  /** A passed exercise completes a step without tests and may unlock the next. */
  TutorialCode.prototype._recordExercisePass = function (index) {
    if (!this._stepHasTests(this.steps[index])) this._stepsPassed.add(index);
    if (this._stepGateSatisfied(index)) this._stepsUnlocked.add(index + 1);
    this._markTimedPracticeCompleteIfSolved(index);
    if (index === this.currentStep) this._refreshStepControls();
    this._renderStepNav();
    if (this.autoSaveEnabled) this._autoSaveProgress();
  };

  /** Reset Step, after its confirmation: the challenge restarts at Part A. */
  TutorialCode.prototype._resetDiagramChallenge = function (index) {
    if (!this._stepHasDiagramChallenge(this.steps[index])) return;
    // The widget's final record arrives as it closes; discard it afterwards.
    if (window.DiagramChallenge) window.DiagramChallenge.destroyWithin(this.stepContentEl);
    delete this._diagramChallengeRecords[this._draftStepKey(index)];
    this._mountDiagramChallenges();
    if (index === this.currentStep) this._refreshStepControls();
    this._broadcastNavState();
    if (this.autoSaveEnabled) this._autoSaveProgress();
  };

  // ---------------------------------------------------------------------------
  // Design reviews (js/tutorial-design-review.js). As for diagram challenges,
  // the widget owns the review UI and DesignReviewCore its rules; the runtime
  // owns the records (`designReviews` in the progress record, keyed by
  // _draftStepKey) and gating.
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._stepHasDesignReview = function (step) {
    return !!(step && step.design_review && typeof step.design_review === 'object');
  };

  TutorialCode.prototype.currentStepHasDesignReview = function () {
    return this._stepHasDesignReview(this.steps[this.currentStep]);
  };

  TutorialCode.prototype._designReviewPassed = function (index) {
    var core = window.DesignReviewCore;
    return !!(core && core.isPassed(this._designReviewRecords[this._draftStepKey(index)]));
  };

  /** A step's own exercise: a diagram challenge or a design review. */
  TutorialCode.prototype._stepHasExercise = function (step) {
    return this._stepHasDiagramChallenge(step) || this._stepHasDesignReview(step);
  };

  TutorialCode.prototype._stepExercisesPassed = function (index) {
    var step = this.steps[index];
    return (!this._stepHasDiagramChallenge(step) || this._diagramChallengePassed(index)) &&
      (!this._stepHasDesignReview(step) || this._designReviewPassed(index));
  };

  /** Mount the current step's review; joins the step readiness barrier. */
  TutorialCode.prototype._mountDesignReviews = function () {
    if (!window.DesignReview || !this.stepContentEl) return Promise.resolve();
    var self = this;
    return window.DesignReview.initFrom(this.stepContentEl, {
      runtime: this,
      instructorMode: this.instructorMode,
      records: this._designReviewRecords,
      onRecord: function (key, record) { self._storeDesignReviewRecord(key, record); },
    });
  };

  TutorialCode.prototype._storeDesignReviewRecord = function (key, record) {
    var index = this._stepIndexForDraftKey(key);
    if (index < 0 || !record) return;
    var wasPassed = this._designReviewPassed(index);
    this._designReviewRecords[key] = record;
    if (!wasPassed && this._designReviewPassed(index)) this._recordExercisePass(index);
    else if (this.autoSaveEnabled) this._autoSaveProgress();
    this._broadcastNavState();
  };

  /** Reset Step, after its confirmation: the review starts empty. */
  TutorialCode.prototype._resetDesignReview = function (index) {
    if (!this._stepHasDesignReview(this.steps[index])) return;
    // The widget's final record arrives as it closes; discard it afterwards.
    if (window.DesignReview) window.DesignReview.destroyWithin(this.stepContentEl);
    delete this._designReviewRecords[this._draftStepKey(index)];
    this._mountDesignReviews();
    if (index === this.currentStep) this._refreshStepControls();
    this._broadcastNavState();
    if (this.autoSaveEnabled) this._autoSaveProgress();
  };

  /** Re-render Prev / Test / Next unless the knowledge check owns the bar. */
  TutorialCode.prototype._refreshStepControls = function () {
    if (this.quizPanelEl && this.quizPanelEl.style.display !== 'none') return;
    this._renderStepControls(this.currentStep);
  };

  /** The review assistant is on the page only when the layout mounted its panel. */
  TutorialCode.prototype._reviewAssistantOffered = function () {
    return !!(typeof document !== 'undefined' && document.getElementById &&
      document.getElementById('tutorial-llm-template'));
  };

  TutorialCode.prototype._nextLockedLabel = function (index) {
    var step = this.steps[index];
    if (this._stepHasTests(step)) return 'Pass all tests to continue';
    if (this._stepHasDesignReview(step) && !this._designReviewPassed(index)) {
      // The layout includes #tutorial-llm-template only while llm: true.
      // That is the same switch the review widget uses for Check my review.
      return this._reviewAssistantOffered()
        ? 'Write your review and compare it with the expert review to continue'
        : 'Write your review and show the expert answer to continue';
    }
    if (this._stepHasDiagramChallenge(step)) return 'Finish the diagram challenge to continue';
    return 'Pass all tests to continue';
  };

  TutorialCode.prototype._broadcastStepState = function () {
    if (!this._popoutManager) return;
    var step = this.steps[this.currentStep];
    if (!step) return;
    var lockedOut = !!this._timedPracticeLockoutView;
    var fileList = (step.files || []).map(function (f) { return f.path; });
    this._popoutManager.broadcastStepChange({
      stepIndex: this.currentStep,
      stepData: this._instructionsStepView(this.currentStep),
      stepsUnlocked: Array.from(this._stepsUnlocked || []),
      hasTests: !lockedOut && this._stepHasTests(step),
      hasQuiz: !lockedOut && this._stepHasQuiz(step),
      lockedOut: lockedOut,
      nextLocked: this._isNextStepLocked(),
      nextLockedLabel: this._nextLockedLabel(this.currentStep),
      challengeRecords: this._diagramChallengeRecords,
      reviewRecords: this._designReviewRecords,
      cooldownSeconds: this._testCooldownSeconds || 0,
      cooldownRemaining: this._cooldownRemaining(this.currentStep),
      testGate: this._testGate(),
      fileList: fileList,
    });
    // Detached pane popups need a fresh file list / contents whenever the
    // step changes — otherwise they show stale files from the previous step.
    this._rebroadcastDetachedPanes();
  };

  TutorialCode.prototype._rebroadcastDetachedPanes = function () {
    if (!this._popoutManager) return;
    var self = this;
    ['left', 'right'].forEach(function (p) {
      if (!self._isPaneDetached(p)) return;
      var meta = self._paneMeta(p);
      if (meta) self._popoutManager._sendPaneSnapshot(p, meta);
    });
  };

  TutorialCode.prototype._broadcastNavState = function () {
    if (!this._popoutManager) return;
    this._popoutManager.broadcastNavState({
      stepsUnlocked: Array.from(this._stepsUnlocked || []),
      nextLocked: this._isNextStepLocked(),
      nextLockedLabel: this._nextLockedLabel(this.currentStep),
      challengeRecords: this._diagramChallengeRecords,
      reviewRecords: this._designReviewRecords,
      hasQuiz: this._stepHasQuiz(this.steps[this.currentStep]),
      cooldownSeconds: this._testCooldownSeconds || 0,
      cooldownRemaining: this._cooldownRemaining(this.currentStep),
      testGate: this._testGate(),
    });
  };

  // A step whose Test My Work waits for a learner action (a C4 after-submit
  // step waits for Submit for review). The popout shows the reason and the
  // action from this, since it cannot reach the main window's controls.
  TutorialCode.prototype._testGate = function () {
    return this.config.backend === 'c4' ? this._c4TestGate() : null;
  };

  TutorialCode.prototype._openTestGate = function () {
    if (this.config.backend === 'c4') this._submitC4ForReview({ keepFocus: true });
  };

  /**
   * The instructions rail (js/tutorial-instructions-rail.js): "Hide
   * instructions" in the step nav bar, and the rail that replaces the panel
   * while the instructions are hidden or popped out.
   */
  TutorialCode.prototype._mountInstructionsRail = function () {
    var panel = this.root && this.root.querySelector('.tvm-instructions-panel');
    if (!panel || !window.TutorialInstructionsRail || this._instructionsRail) return;
    var self = this;
    this._instructionsRail = window.TutorialInstructionsRail.attach(panel, {
      // A UML view or the Output panel below the instructions keeps the column, so the
      // instructions shrink in height. While the instructions are popped out
      // of a debugger tutorial, the column keeps its width for Watch / Call
      // Stack / Variables / History. Otherwise (including Hide, which asks
      // for the width) the whole panel becomes a rail beside the workspace.
      variant: function (state) {
        if (self.debuggerEnabled && state === 'detached') return 'debugger';
        return self._umlPositionBelow || self._umlPositionBottomLeft || self._outputPositionBottomLeft ? 'vertical' : 'horizontal';
      },
      onReattach: function () { self._popoutManager.requestPopupClose('instructions'); },
      onChange: function (state) { self._onInstructionsRailChange(state); },
    });
  };

  TutorialCode.prototype._onInstructionsRailChange = function (state) {
    // With the Steps view popped out, the debugger shows its own tab.
    if (state === 'detached' && this.debuggerEnabled && this._debuggerCtl) {
      var activeTab = this.root.querySelector('.tvm-left-tab.active');
      if (activeTab && activeTab.getAttribute('data-panel') === 'steps') {
        this._debuggerCtl.activateTab('dbg-combined');
      }
    }
    // Re-fit Monaco / xterm after a size change
    if (this.editor && this.editor.layout) try { this.editor.layout(); } catch (e) { /* ignore */ }
    if (this.editor2 && this.editor2.layout) try { this.editor2.layout(); } catch (e) { /* ignore */ }
    if (this.fitAddon && this.fitAddon.fit) try { this.fitAddon.fit(); } catch (e) { /* ignore */ }
  };

  TutorialCode.prototype._refreshInstructionsDetachedState = function () {
    if (!this._instructionsRail) return;
    this._instructionsRail.setDetached(!!(this._popoutManager && this._popoutManager.isDetached('instructions')));
  };

  TutorialCode.prototype._applyFileEditFromPopup = function (filename, content, version) {
    var entry = this.editorModels[filename];
    if (!entry) return;
    if (entry.model.getValue() === content) return;
    if (this._isReadOnlyFile(filename)) {
      // Popout editors are read-only for these files too; a stale or older
      // popup gets the authoritative content back instead of diverging.
      this._resendFileToPopouts(filename);
      return;
    }
    // Apply normally so the model's onDidChangeContent fires — drives the
    // standard syncFileToBackend / autosave / React-patch chain (which then
    // re-broadcasts the rebuilt preview srcdoc to any preview popouts).
    entry.model.setValue(content);
    if (this.autoSaveEnabled) this._autoSaveProgress();
  };

  TutorialCode.prototype._resendFileToPopouts = function (filename) {
    if (!this._popoutManager) return;
    if (this._popoutManager.isDetached('tab:' + filename)) {
      var meta = this._fileMeta(filename);
      if (meta) this._popoutManager._sendFileSnapshot(filename, meta);
    }
    this._rebroadcastDetachedPanes();
  };

  TutorialCode.prototype._handlePopupClosed = function (role, finalContent) {
    if (role && role.indexOf('pane:') === 0) {
      // Pane popup closed — finalContent is a {filename: content} map
      if (finalContent && typeof finalContent === 'object') {
        var self = this;
        Object.keys(finalContent).forEach(function (fn) {
          self._applyFileEditFromPopup(fn, finalContent[fn]);
        });
      }
      this._renderTabs();
      // Restore active files in the now-visible pane
      var pane = role.slice(5);
      if (pane === 'left') this._pickPaneActive('left');
      else if (pane === 'right') this._pickPaneActive('right');
      if (this.editor && this.editor.layout) try { this.editor.layout(); } catch (e) {/*ignore*/}
      if (this.editor2 && this.editor2.layout) try { this.editor2.layout(); } catch (e) {/*ignore*/}
      return;
    }
    if (role && role.indexOf('tab:') === 0) {
      var filename = role.slice(4);
      if (typeof finalContent === 'string') {
        this._applyFileEditFromPopup(filename, finalContent, null);
      }
      this._renderTabs();
      var entry = this.editorModels[filename];
      if (entry) {
        if (this._splitActive && this.editor2) {
          var pane = this._paneForFile(filename);
          if (pane === 'left' && !this._leftActiveFile) {
            this._leftActiveFile = filename;
            this.editor.setModel(entry.model);
          } else if (pane === 'right' && !this._rightActiveFile) {
            this._rightActiveFile = filename;
            this.editor2.setModel(entry.model);
          }
        } else if (!this.activeFileName) {
          this._setActiveFile(filename);
        }
      }
    } else if (role === 'instructions') {
      this._refreshInstructionsDetachedState();
    } else if (role === 'output') {
      this._uninstallOutputObserver();
      this._refreshOutputDetachedState();
    }
  };

  TutorialCode.prototype._wireInstructionsPopoutButton = function () {
    if (!this.root) return;
    var btn = this.root.querySelector('.tvm-instructions-popout-btn');
    if (!btn) return;
    var self = this;
    btn.addEventListener('click', function () { self._popoutInstructions(); });

    // Drag-out detach on the step-nav-bar (the strip above instructions)
    var bar = this.root.querySelector('.tvm-step-nav-bar');
    if (bar && !bar.draggable) {
      bar.draggable = true;
      bar.addEventListener('dragstart', function (e) {
        // Only initiate if drag started on the bar itself (not on a step button)
        if (e.target.closest('.tvm-step-btn')) { e.preventDefault(); return; }
        try { e.dataTransfer.setData('text/plain', 'instructions'); } catch (e2) { /* ignore */ }
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        self._instrDragState = {
          startX: e.clientX, startY: e.clientY,
          winW: window.innerWidth, winH: window.innerHeight,
        };
      });
      bar.addEventListener('dragend', function (e) {
        var ds = self._instrDragState;
        self._instrDragState = null;
        if (!ds) return;
        var x = e.clientX, y = e.clientY;
        var outside = (x <= 0 || y <= 0 || x >= ds.winW || y >= ds.winH);
        if (outside) self._popoutInstructions();
      });
    }
  };

  TutorialCode.prototype._deriveTutorialTitle = function () {
    // Prefer the navbar's tutorial title (cleanest, no "| SE Book" suffix);
    // fall back to splitting <title> on the " | " separator.
    var navTitle = document.querySelector('.navbar-brand[style*="font-weight: 600"]');
    if (navTitle && navTitle.textContent.trim()) return navTitle.textContent.trim();
    var t = (document.title || '').split(' | ')[0];
    return t || '';
  };

  TutorialCode.prototype._initPopoutManager = function () {
    if (!window.TutorialPopoutManager || !window.BroadcastChannel) return;
    var self = this;
    this._popoutManager = new TutorialPopoutManager({
      tutorialId: this.tutorialId,
      pathname: window.location.pathname,
      tabPopupUrl: this.config.tabPopupUrl || '/tutorial-tab-popup.html',
      instructionsPopupUrl: this.config.instructionsPopupUrl || '/tutorial-instructions-popup.html',
      panePopupUrl: this.config.panePopupUrl || '/tutorial-pane-popup.html',
      outputPopupUrl: this.config.outputPopupUrl || '/tutorial-output-popup.html',
      graphPopupUrl: this.config.graphPopupUrl || '/tutorial-graph-popup.html',
      debuggerPopupUrl: this.config.debuggerPopupUrl || '/tutorial-debugger-popup.html',
      tutorialTitle: this.config.tutorialTitle || this._deriveTutorialTitle(),
      hooks: {
        getSmalltalkWorkspace: function () { return self._smalltalkAdapter && self._smalltalkAdapter.workspace; },
        runSmalltalk: function () { return self._runCurrentFile(); },
        onStepChangeRequest: function (idx) {
          if (typeof idx === 'number') self.loadStep(idx);
        },
        onPrevStepRequest: function () {
          if (self.currentStep > 0) self.loadStep(self.currentStep - 1);
        },
        // Same Next as the main window's button, including its lock.
        onNextStepRequest: function () { self._requestNextStep(self.currentStep); },
        onRunTestsRequest: function (opts) { self._runTests(opts || {}); },
        onTestGateActionRequest: function () { self._openTestGate(); },
        onQuizPassedFromPopup: function (stepIndex) {
          if (typeof stepIndex === 'number') self._completeQuiz(stepIndex);
        },
        onQuizSkippedFromPopup: function (stepIndex) {
          if (typeof stepIndex === 'number') self._skipQuiz(stepIndex);
        },
        // The popout's "Back to Step" leaves the knowledge check here too.
        onBackToStepRequest: function () {
          if (self.quizPanelEl && self.quizPanelEl.style.display !== 'none') self._hideStepQuiz();
        },
        onSaveFileRequest: function (filename) {
          // Save the file the popup tells us about — temporarily make it the
          // active file so _saveCurrentFile triggers the right side effects
          // (sync, autosave, react patch, UML refresh).
          if (!filename || !self.editorModels[filename]) {
            console.warn('[popout] request-save for unknown file:', filename);
            return;
          }
          var prev = self.activeFileName;
          self.activeFileName = filename;
          var savePromise;
          try {
            savePromise = self._saveCurrentFile();
          } finally {
            self.activeFileName = prev;
          }
          savePromise.then(function (saved) {
            // Never broadcast a confirmation for a backend or persistence failure.
            if (saved) self._popoutManager._post('save-confirmed', { filename: filename });
          });
        },
        onFileEditFromPopup: function (filename, content) {
          self._applyFileEditFromPopup(filename, content);
        },
        onPopupOpened: function (role) {
          if (role === 'instructions') self._refreshInstructionsDetachedState();
          else self._renderTabs();
        },
        onPopupClosed: function (role, finalContent) {
          self._handlePopupClosed(role, finalContent);
        },
        getFileMeta: function (filename) { return self._fileMeta(filename); },
        getInstructionsSnapshot: function () { return self._buildInstructionsSnapshot(); },
        getPaneMeta: function (pane) { return self._paneMeta(pane); },
        getOutputMeta: function () {
          var m = self._outputMeta();
          if (m) m.controls = self._collectOutputControlsState();
          return m;
        },
        getGraphMeta: function () { return self._graphMeta(); },
        onRunOutputRequest: function (args) {
          if (typeof args === 'string') {
            var argsInput = self.root && self.root.querySelector('.tvm-args-input');
            if (argsInput) argsInput.value = args;
          }
          if (typeof self._runCurrentFile === 'function') self._runCurrentFile();
          else {
            // Fallback: click the in-DOM Run button
            var runBtn = self.root && self.root.querySelector('.tvm-run-btn');
            if (runBtn) runBtn.click();
          }
        },
        onStopOutputRequest: function () {
          var stopBtn = self.root && self.root.querySelector('.tvm-stop-btn');
          if (stopBtn) stopBtn.click();
        },
        onClearOutputRequest: function () {
          var clearBtn = self.root && self.root.querySelector('.tvm-clear-btn');
          if (clearBtn) clearBtn.click();
          else {
            var pre = self.root && self.root.querySelector('.tvm-output-pre');
            if (pre) pre.innerHTML = '';
          }
        },
        onRefreshOutputRequest: function () {
          var rb = self.root && self.root.querySelector('.tvm-refresh-btn');
          if (rb) rb.click();
        },
        onArgsChange: function (args) {
          var argsInput = self.root && self.root.querySelector('.tvm-args-input');
          if (argsInput) argsInput.value = args;
        },
        onStreamFilterChange: function (filter) {
          var sel = self.root && self.root.querySelector('.tvm-stream-filter');
          if (sel) { sel.value = filter; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        },
        getRefactorWorkspace: function (request) {
          return self._buildRefactoringWorkspace(request || {});
        },
        onApplyRefactorEdits: function (edits, meta, request) {
          return self._applyRefactoringEdits(edits, meta, request || {});
        },
      },
    });
    this._popoutManager.init();

    // Mirror dark-mode changes to popups by watching the html class attribute
    if (window.MutationObserver) {
      var lastDark = document.documentElement.classList.contains('dark-mode');
      var mo = new MutationObserver(function () {
        var d = document.documentElement.classList.contains('dark-mode');
        if (d !== lastDark) {
          lastDark = d;
          self._popoutManager.broadcastDarkMode(d);
        }
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
  };

  // ---------------------------------------------------------------------------
  // UML Diagram Methods
  // ---------------------------------------------------------------------------

  /** Show UML diagram — switches left tab (default) or right tab (uml_position: right) */
  TutorialCode.prototype._showDiagramHideEditor = function () {
    // Below / bottom-left mode: diagram is always visible — nothing to toggle
    if (this._umlPositionBelow || this._umlPositionBottomLeft) return;
    if (this._umlPositionRight) {
      // Right mode: switch bottom-right tab to UML; steps panel stays visible
      var outputView = this.root.querySelector('.tvm-output-view');
      var umlRightView = this.root.querySelector('.tvm-uml-right-view');
      if (outputView) outputView.style.display = 'none';
      if (umlRightView) umlRightView.style.display = 'flex';
      if (this._umlContainer) this._umlContainer.style.display = 'flex';
      var rightTabBar = this.root.querySelector('.tvm-right-tab-bar');
      if (rightTabBar) {
        var rtabs = rightTabBar.querySelectorAll('.tvm-right-tab');
        for (var ri = 0; ri < rtabs.length; ri++) {
          rtabs[ri].classList.toggle('active', rtabs[ri].getAttribute('data-panel') === 'uml');
        }
      }
      return;
    }
    if (this._stepsViewEl) this._stepsViewEl.style.display = 'none';
    if (this._umlContainer) this._umlContainer.style.display = 'flex';
    // Sync left tab buttons
    if (this._leftTabBarEl) {
      var tabs = this._leftTabBarEl.querySelectorAll('.tvm-left-tab');
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].classList.toggle('active', tabs[i].getAttribute('data-panel') === 'uml');
      }
    }
  };

  /** Show steps — switches left tab (default) or right tab to Output (uml_position: right) */
  TutorialCode.prototype._showEditorHideDiagram = function () {
    if (this._umlPositionRight) {
      // Right mode: switch bottom-right tab to Output; steps panel stays visible
      var outputView = this.root.querySelector('.tvm-output-view');
      var umlRightView = this.root.querySelector('.tvm-uml-right-view');
      if (umlRightView) umlRightView.style.display = 'none';
      if (outputView) outputView.style.display = 'flex';
      if (this._umlContainer) this._umlContainer.style.display = 'none';
      var rightTabBar = this.root.querySelector('.tvm-right-tab-bar');
      if (rightTabBar) {
        var rtabs = rightTabBar.querySelectorAll('.tvm-right-tab');
        for (var ri = 0; ri < rtabs.length; ri++) {
          rtabs[ri].classList.toggle('active', rtabs[ri].getAttribute('data-panel') === 'output');
        }
      }
      return;
    }
    if (this._umlContainer) this._umlContainer.style.display = 'none';
    if (this._stepsViewEl) this._stepsViewEl.style.display = 'flex';
    // Sync left tab buttons
    if (this._leftTabBarEl) {
      var tabs = this._leftTabBarEl.querySelectorAll('.tvm-left-tab');
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].classList.toggle('active', tabs[i].getAttribute('data-panel') === 'steps');
      }
    }
  };

  /** The tutorial owns files and progress; UMLLive owns source inference and SVGs. */
  TutorialCode.prototype._mountUMLViewControls = function () {
    if (!this._umlDiagramEnabled) return;
    var self = this;
    [this._umlContainer, this._umlFullscreenEl].forEach(function (container) {
      if (!container) return;
      var host = document.createElement('div');
      host.className = 'tvm-uml-view-choice';
      var toolbar = container.querySelector('.tvm-diagram-toolbar, .tvm-diagram-fs-toolbar');
      if (toolbar) toolbar.after(host);
      else container.prepend(host);
      self._umlViewControls.push(window.UMLViewControls.mount(host, {
        view: self._umlDiagramView,
        showHelp: false,
        onChange: function (view) { self._setUMLDiagramView(view); }
      }));
    });
  };

  TutorialCode.prototype._setUMLDiagramView = function (view) {
    this._umlDiagramView = view;
    this._umlViewControls.forEach(function (controls) { controls.setView(view); });
    this._renderCurrentUMLDiagram();
    if (this._umlFullscreenEl && this._umlFullscreenEl.style.display !== 'none') this._renderUMLInFullscreen();
  };

  TutorialCode.prototype._getUMLDisplayDiagrams = function () {
    return this._getUMLClient().project(this._umlLastDiagrams, {
      language: this._umlAnalysisLanguage,
      view: this._umlDiagramView
    });
  };

  TutorialCode.prototype._getUMLClient = function () {
    if (!this._umlClient) {
      this._umlClient = window.UMLLive.createClient({
        pythonAnalyzerPath: this.config.pythonJSAnalyzerPath,
        javaAnalyzerPath: this.config.javaAnalyzerPath,
        jsAnalyzerPath: this.config.jsAnalyzerPath
      });
    }
    return this._umlClient;
  };

  /** Detect whether watched files are JS/TS, Java, C++, or Python. */
  TutorialCode.prototype._detectUMLLanguage = function () {
    var jsExts = /\.(js|jsx|ts|tsx)$/;
    var javaExts = /\.java$/;
    var cppExts = /\.(cpp|cc|cxx|c\+\+|hpp|hh|hxx|h|C)$/;
    var hasJS = this._umlWatchedFiles.some(function (f) { return jsExts.test(f); });
    var hasJava = this._umlWatchedFiles.some(function (f) { return javaExts.test(f); });
    var hasCpp = this._umlWatchedFiles.some(function (f) { return cppExts.test(f); });
    this._umlLanguage = hasJS ? 'js' : hasJava ? 'java' : hasCpp ? 'cpp' : 'python';
    return this._umlLanguage;
  };

  /**
   * Collect watched file sources, send to appropriate analyzer, parse result.
   * Only analyzes files listed in _umlWatchedFiles for the current step.
   */
  TutorialCode.prototype._refreshUMLDiagram = function () {
    if (!this._umlDiagramEnabled) return;
    // Defer while files are being loaded/restored. A step load replays the
    // deferred refresh once the step is ready (_flushPendingUMLRefresh), and
    // _applySavedFiles refreshes after restoring saved files.
    if (this._suppressAutoSave) {
      this._umlRefreshPending = true;
      return;
    }
    this._umlRefreshPending = false;
    var self = this;
    var lang = this._detectUMLLanguage();

    // Collect sources from watched files
    var sources = {};
    var pending = this._umlWatchedFiles.length;
    if (pending === 0) {
      this._showUMLEmpty('No source files to analyze for this step.');
      return;
    }

    function onSourcesReady() {
      self._runUMLAnalysis(lang, sources);
    }

    // Read each watched file's current editor content (or from backend)
    this._umlWatchedFiles.forEach(function (filename) {
      var entry = self.editorModels[filename];
      if (entry) {
        sources[filename] = entry.model.getValue();
        pending--;
        if (pending === 0) onSourcesReady();
      } else if ((lang === 'python' || lang === 'cpp') && self._worker) {
        // Compiled/Python source files: fallback to the backend worker FS.
        self._postWorker({ type: 'read', path: '/tutorial/' + filename }, function (msg) {
          if (msg.type === 'read_ok') {
            sources[filename] = msg.content;
          }
          pending--;
          if (pending === 0) onSourcesReady();
        });
      } else {
        // No available backend file source — skip it.
        pending--;
        if (pending === 0) onSourcesReady();
      }
    });
  };

  /** Ignore analysis from an older edit or a previously visible step. */
  TutorialCode.prototype._runUMLAnalysis = function (lang, sources) {
    var self = this;
    var requestId = ++this._umlAnalysisRequestId;
    var options = {
      hideVisibility: this._umlHideFlags.indexOf('visibility') !== -1,
      hideMultiplicity: this._umlHideFlags.indexOf('multiplicity') !== -1
    };
    function isCurrent() {
      return !self._destroyed && requestId === self._umlAnalysisRequestId;
    }
    if (lang === 'java' && this._javaSession?.bindings) options.javaBindings = this._javaSession.bindings;
    this._getUMLClient().analyze({ language: lang, sources: sources, options: options })
      .then(function (result) {
        if (!isCurrent()) return;
        self._umlLastDiagrams = result;
        self._umlAnalysisLanguage = lang;
        if (result.errors && result.errors.length) console.warn(lang + ' UML analysis warnings:', result.errors);
        requestAnimationFrame(function () {
          if (isCurrent()) self._renderCurrentUMLDiagram();
        });
      }).catch(function (error) {
        if (!isCurrent() || window.UMLLive.isSuperseded(error)) return;
        self._showUMLError('UML analysis failed: ' + error.message);
      });
  };

  /** Render whichever diagram type is currently selected */
  TutorialCode.prototype._renderCurrentUMLDiagram = function () {
    if (!this._umlLastDiagrams) {
      this._showUMLEmpty('Click Refresh or edit a source file to generate diagrams.');
      return;
    }

    var diagrams = this._getUMLDisplayDiagrams();
    if (this._umlActiveType === 'sequence') {
      var seqSyntax = diagrams.sequenceDiagram;
      if (!seqSyntax) {
        this._showUMLEmpty('No method calls detected between classes.');
        return;
      }
      if (window.UMLSequenceDiagram) {
        this._renderSequenceDiagramSVG(seqSyntax);
      } else {
        this._renderMermaidDiagram(seqSyntax);
      }
    } else {
      var classSyntax = diagrams.classDiagram;
      if (!classSyntax) {
        this._showUMLEmpty('No classes found in the watched files.');
        return;
      }
      this._renderClassDiagramSVG(classSyntax);
    }
    this._broadcastUMLState();
  };

  TutorialCode.prototype._applyTutorialClassLayout = function (syntax) {
    return window.UMLLive.withClassLayout(syntax, this._umlClassLayoutPreference);
  };

  /** Render class diagram via the worker (DOM-shimmed bundle). */
  TutorialCode.prototype._renderClassDiagramSVG = function (syntax) {
    if (!this._umlContentEl) {
      this._showUMLError('UML renderer not loaded.');
      return;
    }
    this._renderUMLViaWorker('class', this._applyTutorialClassLayout(syntax));
  };

  /** Render sequence diagram via the worker. */
  TutorialCode.prototype._renderSequenceDiagramSVG = function (syntax) {
    if (!this._umlContentEl) {
      this._showUMLError('UML sequence renderer not loaded.');
      return;
    }
    this._renderUMLViaWorker('sequence', syntax);
  };

  /** Shared rendering leaves tutorial-specific color and zoom controls here. */
  TutorialCode.prototype._renderUMLViaWorker = function (diagramType, syntax) {
    var self = this;
    var el = this._umlContentEl;
    var requestId = ++this._umlRenderRequestId;
    function isCurrent() {
      return !self._destroyed && requestId === self._umlRenderRequestId;
    }
    this._setUMLDiagramAccessibleName();
    this._applyUMLColors(el);
    return this._getUMLClient().render({ type: diagramType, syntax: syntax, target: el, isCurrent: isCurrent })
      .then(function (rendered) {
        if (!rendered || !isCurrent()) return;
        var zoomLabel = self._umlContainer ? self._umlContainer.querySelector('.tvm-diagram-zoom-label') : null;
        self._applyUMLZoom(el, self._umlZoom, zoomLabel);
        self._linkUMLSources(el, diagramType, syntax, self._umlContainer, false);
      }).catch(function (error) {
        if (isCurrent()) self._showUMLError('Render failed: ' + error.message);
      });
  };

  /**
   * Inferred diagram elements reveal the code they came from (see
   * js/uml-source-links.js). Only files open in this step's editor link.
   * The fullscreen viewer closes first, so the highlighted code is visible.
   */
  TutorialCode.prototype._linkUMLSources = function (target, diagramType, syntax, listHost, closesFullscreen) {
    if (!window.UMLSourceLinks || !this._umlLastDiagrams) return;
    var self = this;
    var diagrams = this._getUMLDisplayDiagrams();
    window.UMLSourceLinks.link(target, {
      type: diagramType,
      syntax: syntax,
      sourceSyntax: diagrams[diagramType + 'Diagram'],
      sources: diagrams[diagramType + 'DiagramSources'],
      listHost: listHost,
      canReveal: function (source) { return !!self.editorModels[source.file]; },
      onReveal: function (source) {
        if (closesFullscreen) self._closeUMLFullscreen();
        return self._revealUMLSource(source);
      }
    });
  };

  /** Open source's file as a tab and mark its lines, without moving focus. */
  TutorialCode.prototype._revealUMLSource = function (source) {
    var entry = source && this.editorModels[source.file];
    if (!entry || !this.editor || !window.UMLSourceLinks) return false;
    this._openFileTab(source.file);
    if (this._fileTree) this._fileTree.revealPath(source.file);
    var editor = this._splitActive && this.editor2 && this._paneForFile(source.file) === 'right' ? this.editor2 : this.editor;
    window.UMLSourceLinks.highlightEditor(editor, monaco, source);
    return true;
  };

  /** Render Mermaid syntax into SVG in the diagram content area */
  TutorialCode.prototype._renderMermaidDiagram = function (syntax) {
    if (!this._umlContentEl || !window.mermaid) {
      this._showUMLError('Mermaid.js not loaded.');
      return;
    }
    var self = this;
    var id = 'uml-mermaid-' + (++this._umlMermaidCounter);

    // Detect dark mode for Mermaid theme
    var isDark = document.documentElement.classList.contains('dark-mode');
    mermaid.initialize({
      startOnLoad: false,
      theme: isDark ? 'dark' : 'default',
      sequence: { mirrorActors: false }
    });

    mermaid.render(id, syntax)
      .then(function (result) {
        self._umlContentEl.innerHTML = result.svg;
      })
      .catch(function (err) {
        console.error('Mermaid render error:', err);
        self._showUMLError('Diagram rendering error. ' + (err.message || err));
      });
  };

  TutorialCode.prototype._setUMLDiagramAccessibleName = function (statusText) {
    if (!this._umlContentEl) return;
    var name = 'Interactive UML diagram viewer';
    var status = String(statusText || '').trim();
    if (status) name += ': ' + status;
    this._umlContentEl.setAttribute('aria-label', name);
  };

  /** Render learner-influenced diagram status without interpreting it as HTML. */
  TutorialCode.prototype._renderUMLMessage = function (container, msg, isError) {
    if (!container) return;
    if (window.UMLSourceLinks) {
      window.UMLSourceLinks.unlink(container);
      window.UMLSourceLinks.clearList(container.parentElement);
    }
    var message = document.createElement('div');
    message.className = 'tvm-diagram-empty';
    message.textContent = String(msg == null ? '' : msg);
    message.setAttribute('role', isError ? 'alert' : 'status');
    container.replaceChildren(message);
  };

  /** Show an empty-state message in the diagram area */
  TutorialCode.prototype._showUMLEmpty = function (msg) {
    if (this._umlContentEl) {
      this._setUMLDiagramAccessibleName(msg);
      this._renderUMLMessage(this._umlContentEl, msg, false);
    }
  };

  /** Show an error message in the diagram area */
  TutorialCode.prototype._showUMLError = function (msg) {
    if (this._umlContentEl) {
      this._setUMLDiagramAccessibleName(msg);
      this._renderUMLMessage(this._umlContentEl, msg, true);
    }
  };

  /**
   * Install drag-to-pan (grab hand) on a scrollable diagram content element.
   * Only one listener set is attached per element (guarded by a flag).
   */
  TutorialCode.prototype._installUMLPan = function (contentEl) {
    if (!contentEl || contentEl._umlPanInstalled) return;
    contentEl._umlPanInstalled = true;

    var dragging = false;
    var startX, startY, scrollLeft, scrollTop;

    contentEl.style.cursor = 'grab';

    contentEl.addEventListener('mousedown', function (e) {
      // Only pan with left button; ignore clicks on buttons inside
      if (e.button !== 0 || e.target.tagName === 'BUTTON') return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      scrollLeft = contentEl.scrollLeft;
      scrollTop = contentEl.scrollTop;
      contentEl.style.cursor = 'grabbing';
      contentEl.style.userSelect = 'none';
      e.preventDefault();
    });

    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      contentEl.scrollLeft = scrollLeft - dx;
      contentEl.scrollTop = scrollTop - dy;
    });

    document.addEventListener('mouseup', function () {
      if (!dragging) return;
      dragging = false;
      contentEl.style.cursor = 'grab';
      contentEl.style.userSelect = '';
    });
  };

  /** Apply a zoom level to the SVG inside a content element and update label */
  TutorialCode.prototype._applyUMLZoom = function (contentEl, zoom, labelEl) {
    if (!contentEl) return;
    var svg = contentEl.querySelector('svg');
    if (svg) {
      if (zoom === 1) {
        svg.style.transform = '';
        svg.style.width = '';
        svg.style.height = '';
        svg.style.maxWidth = '';
      } else {
        var baseW = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width
          ? svg.viewBox.baseVal.width
          : (parseFloat(svg.getAttribute('width')) || 400);
        var baseH = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.height
          ? svg.viewBox.baseVal.height
          : (parseFloat(svg.getAttribute('height')) || 300);
        svg.style.width = (baseW * zoom) + 'px';
        svg.style.height = (baseH * zoom) + 'px';
        svg.style.maxWidth = 'none';
        svg.style.transform = '';
      }
    }
    if (labelEl) labelEl.textContent = Math.round(zoom * 100) + '%';
  };

  /** Render the current diagram into the fullscreen content area */
  TutorialCode.prototype._renderUMLInFullscreen = function () {
    if (!this._umlFsContentEl) return;
    var fzLabel = this._umlFullscreenEl ? this._umlFullscreenEl.querySelector('.tvm-diagram-fs-zoom-label') : null;

    this._umlFsContentEl.innerHTML = '';
    if (!this._umlLastDiagrams) {
      this._renderUMLMessage(this._umlFsContentEl, 'No diagram data yet. Refresh first.', false);
      return;
    }
    this._applyUMLColors(this._umlFsContentEl);
    var diagrams = this._getUMLDisplayDiagrams();
    try {
      if (this._umlActiveType === 'sequence') {
        var seqSyntax = diagrams.sequenceDiagram;
        if (seqSyntax && window.UMLSequenceDiagram) {
          UMLSequenceDiagram.render(this._umlFsContentEl, seqSyntax);
          if (window.UMLShared && typeof UMLShared.applySvgAccessibility === 'function') {
            UMLShared.applySvgAccessibility(this._umlFsContentEl, 'sequence', seqSyntax);
          }
          this._linkUMLSources(this._umlFsContentEl, 'sequence', seqSyntax, this._umlFullscreenEl, true);
        } else {
          this._renderUMLMessage(this._umlFsContentEl, 'No sequence diagram available.', false);
        }
      } else {
        var classSyntax = diagrams.classDiagram;
        if (classSyntax && window.UMLClassDiagram) {
          var laidOutClassSyntax = this._applyTutorialClassLayout(classSyntax);
          UMLClassDiagram.render(this._umlFsContentEl, laidOutClassSyntax);
          if (window.UMLShared && typeof UMLShared.applySvgAccessibility === 'function') {
            UMLShared.applySvgAccessibility(this._umlFsContentEl, 'class', laidOutClassSyntax);
          }
          this._linkUMLSources(this._umlFsContentEl, 'class', laidOutClassSyntax, this._umlFullscreenEl, true);
        } else {
          this._renderUMLMessage(this._umlFsContentEl, 'No class diagram available.', false);
        }
      }
    } catch (e) {
      this._renderUMLMessage(this._umlFsContentEl, 'Render error: ' + (e.message || e), true);
    }
    this._applyUMLZoom(this._umlFsContentEl, this._umlFsZoom, fzLabel);
  };

  /** Open the fullscreen overlay and render the current diagram inside it */
  TutorialCode.prototype._openUMLFullscreen = function () {
    if (!this._umlFullscreenEl || !this._umlFsContentEl) return;
    this._umlFullscreenPrevFocus = document.activeElement;

    // Sync type buttons
    var fsTypeBtns = this._umlFullscreenEl.querySelectorAll('.tvm-diagram-fs-type-btn');
    for (var i = 0; i < fsTypeBtns.length; i++) {
      fsTypeBtns[i].classList.toggle('active', fsTypeBtns[i].getAttribute('data-type') === this._umlActiveType);
      fsTypeBtns[i].setAttribute('aria-pressed', fsTypeBtns[i].getAttribute('data-type') === this._umlActiveType ? 'true' : 'false');
    }

    // Reset zoom for new fullscreen session
    this._umlFsZoom = 1;
    var fzLabel = this._umlFullscreenEl.querySelector('.tvm-diagram-fs-zoom-label');
    if (fzLabel) fzLabel.textContent = '100%';

    // Move overlay to body to escape any parent stacking context / transform
    if (this._umlFullscreenEl.parentNode !== document.body) {
      document.body.appendChild(this._umlFullscreenEl);
    }

    this._syncColorInputs();
    this._renderUMLInFullscreen();
    this._umlFullscreenEl.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    var closeBtn = this._umlFullscreenEl.querySelector('.tvm-diagram-fs-close');
    if (closeBtn && typeof closeBtn.focus === 'function') closeBtn.focus();
  };

  /** Close the fullscreen overlay */
  TutorialCode.prototype._closeUMLFullscreen = function () {
    if (!this._umlFullscreenEl) return;
    this._umlFullscreenEl.style.display = 'none';
    document.body.style.overflow = '';
    if (this._umlFsContentEl) this._umlFsContentEl.innerHTML = '';
    if (this._umlFullscreenPrevFocus && typeof this._umlFullscreenPrevFocus.focus === 'function') {
      try { this._umlFullscreenPrevFocus.focus(); } catch (e) { /* ignore */ }
    }
    this._umlFullscreenPrevFocus = null;
  };

  /** Run a UML refresh that was requested while files were still loading. */
  TutorialCode.prototype._flushPendingUMLRefresh = function () {
    if (!this._umlRefreshPending || this._suppressAutoSave) return;
    if (this._umlViewActive) {
      this._refreshUMLDiagram();
    } else {
      // Opening the diagram view refreshes it, so nothing is lost.
      this._umlRefreshPending = false;
    }
  };

  /**
   * Schedule a debounced UML refresh when a watched file changes.
   * Called from the editor onDidChangeContent handler.
   */
  TutorialCode.prototype._scheduleUMLRefresh = function (force) {
    if (!this._umlDiagramEnabled) return;
    if (!force && !this._umlViewActive) return;
    var self = this;
    clearTimeout(this._umlRefreshTimer);
    if (force) {
      self._refreshUMLDiagram();
    } else {
      this._umlRefreshTimer = setTimeout(function () {
        self._refreshUMLDiagram();
      }, this.config.backend === 'java' ? 150 : 1500);
    }
  };

  // ---------------------------------------------------------------------------
  // ---- Live diagnostics (linter feature flag) -------------------------------
  //
  // Wired only when YAML sets `linter: true`. We:
  //   1. Detect Python files (.py / .pyi) for lint dispatch.
  //   2. On debounced model change, send the buffer text to the worker.
  //   3. Worker runs ast.parse + pyflakes, returns marker dicts.
  //   4. Convert to Monaco's MarkerData and apply via setModelMarkers.
  TutorialCode.prototype._isPythonFile = function (filename) {
    return /\.pyi?$/i.test(filename || '');
  };

  // ---- Git gutter (feature flag) -------------------------------------------
  //
  // Wired only when YAML sets `git_gutter: true` AND `git_graph: ...`. We:
  //   1. On debounced model change, ask the worker for HEAD's content.
  //   2. Run a JS line-diff (LCS-based) against the buffer.
  //   3. Apply Monaco line decorations: green for added, blue for modified,
  //      a red wedge between lines for deletion markers.
  //   4. Re-run after every git command (a `commit` should clear the gutter,
  //      a `checkout` should refresh it, etc.).

  TutorialCode.prototype._refreshGitGutter = function (filename) {
    if (!this.config.enableGitGutter) return;
    var entry = this.editorModels[filename];
    if (!entry || !entry.model || entry.model.isDisposed()) return;
    var self = this;

    // Skip files that aren't inside the git repo. editorModels keys are
    // relative to /tutorial; the repo root is gitGraphPath. If the file
    // lives outside the repo root (e.g. /tutorial/notes.md while git_graph
    // is /tutorial/myproject), `git show HEAD:<path>` would never find it.
    var repoRoot = this.gitGraphPath || '/tutorial';
    var absPath = '/tutorial/' + filename;
    if (absPath.indexOf(repoRoot.replace(/\/$/, '') + '/') !== 0 &&
        absPath !== repoRoot) {
      return;
    }

    // Fetch HEAD's content for this file via whichever backend is in play.
    // Both paths resolve to {content, notReady}:
    //   content === <string>  → file is at HEAD; diff against current buffer
    //   content === null      → file is NOT at HEAD (untracked / new file)
    //   notReady === true     → backend isn't ready yet; leave gutter alone
    var headPromise;
    if (this.config.backend === 'pyodide') {
      headPromise = new Promise(function (resolve) {
        // Send the absolute path under /tutorial; the worker strips the
        // repo-root prefix itself to get the iso-git-relative path.
        self._postWorker(
          { type: 'gitReadAtRef', path: absPath, ref: 'HEAD' },
          function (msg) {
            if (!msg || msg.type !== 'git_read_at_ref') {
              return resolve({ content: null, notReady: true });
            }
            resolve({ content: msg.content, notReady: !!msg.notReady });
          }
        );
      });
    } else if (this.config.backend === 'v86') {
      headPromise = this._v86GitFileAtHead(filename);
    } else {
      return;  // other backends (sql, prolog, java, react) have no git
    }

    return headPromise.then(function (result) {
      self._applyGitGutterResult(filename, result);
    });
  };

  TutorialCode.prototype._applyGitGutterResult = function (filename, result) {
    var ent = this.editorModels[filename];
    if (!ent || !ent.model || ent.model.isDisposed()) return;
    if (result.notReady) {
      this._gitGutterPending = this._gitGutterPending || {};
      this._gitGutterPending[filename] = true;
      return;
    }
    var current = ent.model.getValue();
    var head = result.content;
    var diff = (head === null)
      ? { added: _allLineNumbers(current), modified: [], deleted: [] }
      : _gitGutterDiff(head, current);
    var decorations = [];
    diff.added.forEach(function (ln) {
      decorations.push({
        range: new monaco.Range(ln, 1, ln, 1),
        options: { isWholeLine: false, linesDecorationsClassName: 'tvm-gg-added' },
      });
    });
    diff.modified.forEach(function (ln) {
      decorations.push({
        range: new monaco.Range(ln, 1, ln, 1),
        options: { isWholeLine: false, linesDecorationsClassName: 'tvm-gg-modified' },
      });
    });
    diff.deleted.forEach(function (ln) {
      decorations.push({
        range: new monaco.Range(Math.max(1, ln), 1, Math.max(1, ln), 1),
        options: { isWholeLine: false, linesDecorationsClassName: 'tvm-gg-deleted' },
      });
    });
    ent._gitGutterIds = ent.model.deltaDecorations(ent._gitGutterIds || [], decorations);
  };

  TutorialCode.prototype._v86RepoRelForFile = function (filename) {
    var repoRoot = this.gitGraphPath || '/tutorial';
    var absPath = '/tutorial/' + filename;
    var rootPrefix = repoRoot.replace(/\/$/, '') + '/';
    if (absPath.indexOf(rootPrefix) === 0) {
      return absPath.substring(rootPrefix.length);
    }
    return null;
  };

  TutorialCode.prototype._v86GitFilesAtHead = function (filenames) {
    var self = this;
    var repoRoot = this.gitGraphPath || '/tutorial';
    var items = [];
    filenames.forEach(function (filename) {
      var repoRel = self._v86RepoRelForFile(filename);
      if (repoRel) items.push({ filename: filename, repoRel: repoRel });
    });
    if (items.length === 0) return Promise.resolve({});

    var body = [
      'cd ' + shellQuote(repoRoot) + ' || exit 0',
      'GIT_OPTIONAL_LOCKS=0',
      'export GIT_OPTIONAL_LOCKS'
    ];
    items.forEach(function (item) {
      body.push('p=' + shellQuote(item.repoRel));
      body.push('k=$(printf "%s" "$p" | base64 | tr -d "\\n")');
      body.push('tmp="/run/gg/blob-$$"');
      body.push('if git cat-file -e "HEAD:$p" 2>/dev/null && git show "HEAD:$p" > "$tmp" 2>/dev/null; then printf "F %s " "$k"; base64 "$tmp" | tr -d "\\n"; printf "\\n"; else printf "N %s\\n" "$k"; fi');
      body.push('rm -f "$tmp"');
    });
    var cmd = body.join('\n');

    return this._runRPC(cmd, { timeout: 30000 }).then(function (text) {
      var byRel = {};
      items.forEach(function (item) {
        byRel[item.repoRel] = { filename: item.filename, result: { content: null, notReady: false } };
      });
      String(text || '').split(/\n/).forEach(function (line) {
        if (!line) return;
        var m = line.match(/^([FN])\s+(\S+)(?:\s+(\S+))?$/);
        if (!m) return;
        var rel;
        try { rel = b64DecodeUtf8(m[2]); } catch (e) { return; }
        if (!byRel[rel]) return;
        if (m[1] === 'F') {
          try { byRel[rel].result = { content: b64DecodeUtf8(m[3] || ''), notReady: false }; }
          catch (e2) { byRel[rel].result = { content: null, notReady: true }; }
        } else {
          byRel[rel].result = { content: null, notReady: false };
        }
      });
      var out = {};
      Object.keys(byRel).forEach(function (rel) {
        out[byRel[rel].filename] = byRel[rel].result;
      });
      return out;
    });
  };

  // v86 backend: read <filename> at HEAD through the RPC daemon. During
  // boot/setup only, old snapshots without RPC may fall back to shelling
  // `git show` into a temp file on the 9p mount.
  //
  // Returns a Promise of {content, notReady}:
  //   content === <string>   — exact bytes of the blob at HEAD
  //   content === null       — file not at HEAD (untracked / never committed)
  //   notReady === true      — VM not booted / read failed; gutter left alone
  //
  // The legacy temp-file path uses a unique-per-call filename so concurrent
  // refreshes for different files don't race on a shared buffer.
  TutorialCode.prototype._v86GitFileAtHead = function (filename) {
    var self = this;
    if (!this.emulator || !this.emulator.read_file) {
      return Promise.resolve({ content: null, notReady: true });
    }
    var repoRoot = this.gitGraphPath || '/tutorial';
    // editorModels keys are relative to /tutorial; convert to a repo-relative
    // path by stripping the repo-root prefix. e.g.:
    //   gitGraphPath=/tutorial/myproject, filename=myproject/hero_registry.py
    //   → absPath=/tutorial/myproject/hero_registry.py, repoRel=hero_registry.py
    var repoRel = this._v86RepoRelForFile(filename);
    if (!repoRel) {
      // Outside the repo — gutter is meaningless here.
      return Promise.resolve({ content: null, notReady: false });
    }

    // Unique tag avoids collision with anything the user's file might contain.
    var tag = Math.random().toString(36).substr(2, 12);
    var marker = '__GG_END_' + tag + '__';
    var tmpRel = '.git/__gutter_' + tag;
    var tmpVMPath = repoRoot + '/' + tmpRel;
    // 9p mount is rooted at /tutorial in the VM → drop that prefix for JS reads.
    var read9pPath = repoRoot.replace(/^\/tutorial/, '') + '/' + tmpRel;
    if (read9pPath.charAt(0) !== '/') read9pPath = '/' + read9pPath;

    // Single-quote the path for `git show HEAD:'<rel>'`. Tutorial filenames
    // don't contain single quotes; we still escape defensively.
    var safeRel = repoRel.replace(/'/g, "'\\''");

    return self._probeRPCDaemon().then(function (rpcAvail) {
      if (rpcAvail) {
        // RPC path: daemon captures stdout to resp-<id>; JS reads it. No
        // temp file in the user's repo, no muting, no race with user typing.
        // The marker pattern still distinguishes "git show succeeded" from
        // "git show failed" — without it, an empty-file blob and a non-existent
        // blob look identical from the resp content.
        var cmd = '( cd ' + shellQuote(repoRoot) + ' && git show HEAD:\'' + safeRel + '\' 2>/dev/null && echo ' + marker + ' )';
        return self._runRPC(cmd).then(function (text) {
          var idx = text.lastIndexOf(marker);
          if (idx === -1) {
            if (!self._gitGutterDiagLogged) {
              self._gitGutterDiagLogged = true;
              console.info('[git-gutter] (rpc) no marker for', filename, '— file not at HEAD');
            }
            return { content: null, notReady: false };
          }
          // text up to (but not including) the marker. The marker is preceded
          // by '\n' from `echo`, so trim that one newline if present.
          var content = text.substring(0, idx);
          if (content.charAt(content.length - 1) === '\n') content = content.slice(0, -1);
          if (!self._gitGutterDiagLogged) {
            self._gitGutterDiagLogged = true;
            console.info('[git-gutter] (rpc) read', content.length, 'bytes for', filename, 'at HEAD');
          }
          return { content: content, notReady: false };
        }).catch(function (err) {
          if (!self._gitGutterDiagLogged) {
            self._gitGutterDiagLogged = true;
            console.warn('[git-gutter] (rpc) failed for', filename, ':', err && err.message || err);
          }
          return { content: null, notReady: true };
        });
      }

      // Legacy fallback (no daemon): write to a temp file in .git/, read via
      // 9p, parse for the marker. Same behavior as before the RPC migration.
      if (!self._canRunLegacyBackgroundSerial()) {
        self._logLegacyBackgroundSerialSkip('git gutter refresh');
        return { content: null, notReady: true };
      }
      var cmd = '( cd ' + shellQuote(repoRoot) + ' && { git show HEAD:\'' + safeRel + '\' 2>/dev/null && echo ' + marker + '; true; } > ' + shellQuote(tmpVMPath) + ' )';
      return self._runSilent(cmd)
        .then(function () { return new Promise(function (r) { setTimeout(r, 120); }); })
        .then(function () { return self.emulator.read_file(read9pPath); })
        .then(function (buf) {
          // Cleanup (fire-and-forget; cleanup failure is harmless).
          self._runSilent('rm -f ' + shellQuote(tmpVMPath)).catch(function () {});
          if (!buf || buf.length === 0) {
            if (!self._gitGutterDiagLogged) {
              self._gitGutterDiagLogged = true;
              console.info('[git-gutter] empty buf for', filename, '- treating as no HEAD blob');
            }
            return { content: null, notReady: false };
          }
          var text = '';
          try { text = new TextDecoder('utf-8').decode(buf); }
          catch (e) { return { content: null, notReady: true }; }
          var idx = text.lastIndexOf(marker);
          if (idx === -1) {
            if (!self._gitGutterDiagLogged) {
              self._gitGutterDiagLogged = true;
              console.info('[git-gutter] no marker for', filename, '— file not at HEAD');
            }
            return { content: null, notReady: false };
          }
          if (!self._gitGutterDiagLogged) {
            self._gitGutterDiagLogged = true;
            console.info('[git-gutter] read', idx, 'bytes for', filename, 'at HEAD');
          }
          return { content: text.substring(0, idx), notReady: false };
        })
        .catch(function (err) {
          if (!self._gitGutterDiagLogged) {
            self._gitGutterDiagLogged = true;
            console.warn('[git-gutter] read failed for', filename, ':', err && err.message || err);
          }
          self._runSilent('rm -f ' + shellQuote(tmpVMPath)).catch(function () {});
          return { content: null, notReady: true };
        });
    });
  };

  TutorialCode.prototype._refreshAllGitGutters = function () {
    if (!this.config.enableGitGutter) return;
    if (this._isBackgroundSyncPaused()) return;
    if (this._gitGutterRefreshing) return;
    var self = this;
    self._gitGutterRefreshing = true;
    var files = Object.keys(this.editorModels || {});
    var work;
    if (this.config.backend === 'v86') {
      var repoFiles = files.filter(function (fn) { return !!self._v86RepoRelForFile(fn); });
      work = self._probeRPCDaemon().then(function (avail) {
        if (!avail || repoFiles.length === 0) {
          return Promise.all(files.map(function (fn) {
            try { return Promise.resolve(self._refreshGitGutter(fn)); }
            catch (e) { return Promise.resolve(); }
          }));
        }
        return self._v86GitFilesAtHead(repoFiles).then(function (results) {
          repoFiles.forEach(function (fn) {
            self._applyGitGutterResult(fn, results[fn] || { content: null, notReady: true });
          });
        }).catch(function () {
          return Promise.all(files.map(function (fn) {
            try { return Promise.resolve(self._refreshGitGutter(fn)); }
            catch (e) { return Promise.resolve(); }
          }));
        });
      });
    } else {
      work = Promise.all(files.map(function (fn) {
        // _refreshGitGutter is fire-and-forget today; wrap defensively so a
        // future refactor that returns a Promise still settles the gate.
        try { return Promise.resolve(self._refreshGitGutter(fn)); }
        catch (e) { return Promise.resolve(); }
      }));
    }
    // Settle delay: once all gutter queries finish, bash still emits one
    // final prompt that the persistent listener will detect. Hold the gate
    // for an extra 250ms so that prompt doesn't re-schedule us. Real user
    // commands (typed > 250ms after a refresh) still trigger as expected.
    Promise.resolve(work).catch(function () {}).then(function () {
      setTimeout(function () { self._gitGutterRefreshing = false; }, 250);
    });
  };

  // Return [1, 2, ..., N] for an N-line buffer (used when a file has no
  // HEAD counterpart — every line is "added").
  function _allLineNumbers(text) {
    var n = (text || '').split('\n').length;
    if (text && text.charAt(text.length - 1) === '\n') n -= 1;
    var out = [];
    for (var i = 1; i <= n; i++) out.push(i);
    return out;
  }

  // LCS-based line diff; classifies each current-buffer line as
  // unchanged / added / modified, and records positions where head lines were
  // deleted. "Modified" = an ADD that immediately follows a DEL in the edit
  // sequence. Sufficient for tutorial-sized files; not Myers-optimal.
  function _gitGutterDiff(headText, curText) {
    var head = (headText || '').split('\n');
    var cur  = (curText  || '').split('\n');
    if (head.length && head[head.length - 1] === '') head.pop();
    if (cur.length  && cur[cur.length - 1]  === '') cur.pop();

    var n = head.length, m = cur.length;
    // For very large files, bail out — O(n*m) DP is too slow.
    if (n * m > 1000000) return { added: [], modified: [], deleted: [] };

    var dp = [];
    for (var i = 0; i <= n; i++) dp.push(new Int32Array(m + 1));
    for (var i2 = 1; i2 <= n; i2++) {
      var hi = head[i2 - 1];
      for (var j = 1; j <= m; j++) {
        dp[i2][j] = hi === cur[j - 1]
          ? dp[i2 - 1][j - 1] + 1
          : Math.max(dp[i2 - 1][j], dp[i2][j - 1]);
      }
    }
    // Backtrack — produce ops in reverse, then flip.
    var ops = [];
    var i3 = n, j3 = m;
    while (i3 > 0 && j3 > 0) {
      if (head[i3 - 1] === cur[j3 - 1]) { ops.push({ op: 'eq', cur: j3 }); i3--; j3--; }
      else if (dp[i3 - 1][j3] >= dp[i3][j3 - 1]) { ops.push({ op: 'del', atCur: j3 }); i3--; }
      else { ops.push({ op: 'add', cur: j3 }); j3--; }
    }
    while (i3 > 0) { ops.push({ op: 'del', atCur: 0 }); i3--; }
    while (j3 > 0) { ops.push({ op: 'add', cur: j3 }); j3--; }
    ops.reverse();

    var added = {}, modified = {}, deleted = {};
    for (var k = 0; k < ops.length; k++) {
      var o = ops[k];
      if (o.op === 'add') {
        // Pair with an immediately-preceding DEL → mark as modified.
        var prev = ops[k - 1];
        if (prev && prev.op === 'del' && !prev.consumed) {
          modified[o.cur] = true;
          prev.consumed = true;
        } else {
          added[o.cur] = true;
        }
      }
    }
    // Pure DELs (no following ADD) become deletion markers attached to the
    // current-buffer line where the head line would have appeared.
    for (var k2 = 0; k2 < ops.length; k2++) {
      var o2 = ops[k2];
      if (o2.op === 'del' && !o2.consumed) {
        // atCur is the j-index of the position in the current buffer where
        // the deleted head line was relative to. Mark the line that follows
        // (or line 1 if at the very start).
        var ln = o2.atCur > 0 ? o2.atCur : 1;
        deleted[ln] = true;
      }
    }
    return {
      added: Object.keys(added).map(Number).sort(function (a, b) { return a - b; }),
      modified: Object.keys(modified).map(Number).sort(function (a, b) { return a - b; }),
      deleted: Object.keys(deleted).map(Number).sort(function (a, b) { return a - b; }),
    };
  }

  TutorialCode.prototype._lintFile = function (filename) {
    var entry = this.editorModels[filename];
    if (!entry || !entry.model || entry.model.isDisposed()) return;
    if (this.config.backend !== 'pyodide') return;
    var code = entry.model.getValue();
    var self = this;
    this._postWorker(
      { type: 'lint', path: '/tutorial/' + filename, code: code },
      function (msg) {
        if (msg.type !== 'lint_done') return;
        // Surface worker-side linter setup failures so they're visible in
        // the dev console (otherwise empty markers look like "all clean"
        // when really pyflakes never loaded).
        if (msg.error) {
          if (!self._lintErrorLogged) {
            self._lintErrorLogged = true;
            console.warn('[lint] worker error:', msg.error);
          }
        }
        var ent = self.editorModels[filename];
        if (!ent || !ent.model || ent.model.isDisposed()) return;
        var markers = (msg.markers || []).map(function (m) {
          // Map our worker severity strings to Monaco's MarkerSeverity enum.
          var sev = m.severity === 'error' ? 8 :
                    m.severity === 'warning' ? 4 :
                    m.severity === 'info' ? 2 : 1;
          // Make sure end position covers at least one character — Monaco
          // collapses zero-width markers and the squiggle disappears.
          var line = m.line || 1;
          var col = m.col || 1;
          var endLine = m.endLine || line;
          var endCol = m.endCol || col;
          if (endLine === line && endCol <= col) {
            // Extend to the end of the offending word, or just one character.
            var lineText = ent.model.getLineContent(line) || '';
            var match = lineText.substring(col - 1).match(/^[A-Za-z_][A-Za-z0-9_]*/);
            endCol = col + (match ? match[0].length : 1);
          }
          return {
            severity: sev,
            startLineNumber: line,
            startColumn: col,
            endLineNumber: endLine,
            endColumn: endCol,
            message: m.message || '',
            source: 'pyflakes',
            code: m.code || undefined,
          };
        });
        monaco.editor.setModelMarkers(ent.model, 'pyflakes', markers);
      }
    );
  };

  // ---------------------------------------------------------------------------
  // File Sync  (editor → backend)
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._writeFileToWorker = function (filename, content, backend) {
    var effectiveBackend = backend || this.config.backend;
    return this._requestWorker(
      { type: 'write', path: '/tutorial/' + filename, content: content },
      { timeoutMs: WORKER_FILE_TIMEOUT_MS }
    ).then(function (response) {
      if (response && (response.type === 'write_ok' || response.type === 'write_done')) return;
      var detail = response && (response.message || response.error);
      throw new Error(
        'Could not sync "' + filename + '" to the ' + backendLabel(effectiveBackend) +
        ' runtime' + (detail ? ': ' + detail : '')
      );
    });
  };

  TutorialCode.prototype._syncFileToBackend = function (filename, callback) {
    var entry = this.editorModels[filename];
    if (!entry) { if (callback) callback(); return Promise.resolve(); }
    var content = entry.model.getValue();
    var self = this;
    var backend = this.config.backend;

    // UML refresh is triggered from _saveCurrentFile (explicit save only), not here.
    var writePromise;

    if (backend === 'v86') {
      writePromise = this._syncFileToV86(filename, content);
    } else if (backend === 'pyodide' || backend === 'sql' ||
               backend === 'prolog' || backend === 'cpp' ||
               backend === 'haskell') {
      writePromise = this._writeFileToWorker(filename, content, backend);
    } else if (backend === 'webcontainer' && this._webcontainer) {
      var wcPath = 'tutorial/' + filename;
      var wcDir = wcPath.substring(0, wcPath.lastIndexOf('/'));
      var wc = this._webcontainer;
      var doWrite = function () { return wc.fs.writeFile(wcPath, content); };
      writePromise = wcDir && wcDir !== 'tutorial'
        ? wc.fs.mkdir(wcDir, { recursive: true }).then(doWrite)
        : doWrite();
    } else {
      // React rebuilds only on explicit save; browser-only backends execute
      // directly from the Monaco model and have no separate filesystem.
      writePromise = Promise.resolve();
    }

    return Promise.resolve(writePromise).then(function () {
      // Record only the exact content that the backend acknowledged. If the
      // editor changed while the write was in flight, the next flush detects
      // that newer content and writes it separately.
      entry.lastSyncContent = content;
      if (self._isRestartableWorkerBackend(backend)) {
        self._workerWorkspaceFiles[filename] = content;
      }
      if (callback) callback();
    });
  };

  TutorialCode.prototype._syncFileToV86 = function (filename, content) {
    if (!this.emulator || !this.booted) return Promise.resolve();
    var bytes;
    if (typeof TextEncoder !== 'undefined') {
      bytes = new TextEncoder().encode(content);
    } else {
      var utf8 = unescape(encodeURIComponent(content));
      bytes = new Uint8Array(utf8.length);
      for (var i = 0; i < utf8.length; i++) bytes[i] = utf8.charCodeAt(i);
    }
    var self = this;
    var needsChmod = self._executableFiles.has(filename);

    return this.emulator.create_file('/' + filename, bytes)
      .then(function () {
        if (needsChmod) {
          var res = self.emulator.fs9p.SearchPath('/' + filename);
          if (res && res.id !== -1) self.emulator.fs9p.inodes[res.id].mode = 0x81ED;
        }
        if (self.makeDagPath && self._isMakeDagFile(filename)) {
          if (self._currentView === 'make_dag') self._maybeAutoRefreshMakeDag();
        }
        // create_file stamped the inode with the host's Date.now(); pin the
        // guest's wall clock to the same second so make doesn't see the file
        // as in the future when v86's emulated clock has drifted behind.
        // Await it so a make/gcc run that follows the save in the same tick
        // can't race ahead of the resync.
        return self._resyncGuestClock();
      }).catch(function (err) {
        var dirname = filename.indexOf('/') !== -1
          ? filename.substring(0, filename.lastIndexOf('/'))
          : '';
        var mkdirCmd = dirname ? 'mkdir -p /tutorial/' + dirname + ' && ' : '';
        var b64 = btoa(unescape(encodeURIComponent(content)));
        return self._runSilent(mkdirCmd + 'printf "' + b64 + '" | base64 -d > /tutorial/' + filename +
          (needsChmod ? ' && chmod +x /tutorial/' + filename : ''));
      });
  };

  /**
   * True if `filename` (relative to /tutorial) lives inside the make_dag
   * directory. Used to gate Make DAG refreshes so non-make tutorials aren't
   * affected.
   */
  TutorialCode.prototype._isMakeDagFile = function (filename) {
    var activePath = this._activeMakeDagPath();
    if (!activePath || !filename) return false;
    var dir = activePath
      .replace(/^\/tutorial\/?/, '')
      .replace(/^\//, '')
      .replace(/\/$/, '');
    if (!dir) return true;  // make_dag pointing at /tutorial itself
    return filename === dir || filename.indexOf(dir + '/') === 0;
  };

  /**
   * Resolve the directory used by the Make DAG for the current step.
   * `make_dag: step_dir` lets a tutorial keep one graph pane while each
   * step runs in its own isolated project directory.
   */
  TutorialCode.prototype._activeMakeDagPath = function () {
    if (!this.makeDagPath) return null;
    if (this.makeDagPath === 'step_dir' || this.makeDagPath === '$step_dir') {
      var idx = this.currentStep >= 0 ? this.currentStep : 0;
      var step = this.steps && this.steps[idx];
      return step && step.step_dir ? step.step_dir : null;
    }
    return this.makeDagPath;
  };

  // ---------------------------------------------------------------------------
  // Instructor Mode — Apply Solution
  // ---------------------------------------------------------------------------

  /**
   * Apply the solution for the current step. Loads solution files into the
   * editor, syncs them to the backend, runs any solution commands, and shows
   * the explanation. Backend-specific concerns (import cache, preview rebuild)
   * are handled here so the YAML spec stays backend-independent.
   */
  TutorialCode.prototype.applySolution = function () {
    var step = this.steps[this.currentStep];
    // Diagram challenges show their answer keys only from here in instructor mode.
    if (window.DiagramChallenge && this.stepContentEl) window.DiagramChallenge.showAnswerKeysWithin(this.stepContentEl);
    if (window.DesignReview && this.stepContentEl) window.DesignReview.showExpertReviewsWithin(this.stepContentEl);
    if (!step || !step.solution) return;
    if (this.config.backend === 'tla') this._invalidateTLA();
    if (this.config.backend === 'c4') this._invalidateC4();
    if (this.config.backend === 'aadl') {
      this._aadlRootOverride = null;
      this._invalidateAADL();
    }
    var self = this;
    if (this._prologInterpreter && this._prologInterpreter.busy) {
      return this._prologInterpreter.stopForWorkspaceChange().then(function () { return self.applySolution(); });
    }
    if (this._mixedBackendMode) {
      var requestedBackend = this._stepRequestedBackend(step);
      if (this.config.backend !== this._effectiveBackend(requestedBackend)) {
        return this._ensureBackendReady(requestedBackend).then(function () {
          return self.applySolution();
        });
      }
    }
    var solution = step.solution;
    if (this.config.backend === 'shell-pipeline' && typeof solution.command === 'string') {
      this._replaceShellCommand(solution.command);
    }
    if (this.config.backend === 'smalltalk') return this._replaceSmalltalkFiles(solution.files || []);

    var p = this._stepSetupPromise || Promise.resolve();

    // 1. Pyodide: clear Python import cache before writing files. This must be
    // awaited so a following Run/Test click cannot collide with the worker's
    // `_running` guard while the cache-clear snippet is still active.
    if (this.config.backend === 'pyodide' && solution.files) {
      p = p.then(function () {
        return new Promise(function (resolve) {
          self._postWorker({
            type: 'runCode',
            code: [
              'import sys as _sys',
              'for _m in list(_sys.modules):',
              '    _f = getattr(_sys.modules[_m], "__file__", "") or ""',
              '    if "/tutorial/" in _f: del _sys.modules[_m]',
            ].join('\n'),
            silent: true
          }, resolve);
        });
      });
    }

    if (this.config.backend === 'v86') {
      p = p.then(function () { return self._runSilent(':'); });
    }
    // 2. Apply file overrides — reuse existing openFile + _syncFileToBackend
    if (solution.files) {
      p = p.then(function () {
        self._suppressAutoSave = true;
        var syncs = [];
        try {
          solution.files.forEach(function (f) {
            self.openFile(f.path, f.content, f.language, f);
            syncs.push(Promise.resolve(self._syncFileToBackend(f.path)));
          });
        } finally {
          self._suppressAutoSave = false;
        }

        // Activate the step's open_file (the main file the student works on),
        // not the first solution file (which may be a dependency).
        var target = step.open_file ||
          (solution.files.length > 0 ? solution.files[solution.files.length - 1].path : null);
        if (target) {
          self._setActiveFile(target);
          self._renderTabs();
        }
        return Promise.all(syncs);
      });
    }

    // 3. Run solution commands (backend-specific dispatch)
    if (solution.commands && solution.commands.length > 0) {
      if (this.config.backend === 'v86' || this.config.backend === 'webcontainer') {
        // Batch into a single shell invocation so we only pay one marker +
        // prompt-wait round-trip regardless of command count. --no-pager is
        // injected per-command so interactive pagers don't stall the chain.
        var batch = tutorialShellBatch(solution.commands);
        p = p.then(function () { return self._runVisible(batch); });
        if (this.config.backend === 'v86') {
          p = p.then(function () { return self._runSilent(':'); });
        }
      } else if (this.config.backend === 'pyodide') {
        p = p.then(function () {
          return new Promise(function (resolve) {
            self._postWorker({
              type: 'runCode',
              code: solution.commands.join('\n'),
              silent: true
            }, resolve);
          });
        });
      } else if (this.config.backend === 'java') {
        p = p.then(function () {
          return self._javaWorkspace.test({ files: self._javaSession.files(), code: solution.commands.join('\n') });
        }).then(function (result) {
          if (result.exitCode !== 0) throw new Error(result.stderr || 'Java solution commands failed.');
        });
      } else if (this.config.backend === 'prolog' || this.config.backend === 'sql') {
        p = p.then(function () {
          return new Promise(function (resolve) {
            self._postWorker({
              type: 'runCode',
              code: solution.commands.join('\n'),
              silent: true
            }, resolve);
          });
        });
      } else if (this.config.backend === 'haskell' || this.config.backend === 'cpp' || this.config.backend === 'compiler' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'c4') {
        p = p.then(function () {
          return Promise.reject(new Error(
            backendLabel(self.config.backend) + ' solutions support file replacements, not solution commands.'
          ));
        });
      }
    }

    // 4. React: rebuild live preview after file changes
    if (this.config.backend === 'react') {
      p = p.then(function () {
        self._rebuildReactPreview();
      });
    }

    // 5. UML: force refresh after solution files are applied
    p = p.then(function () {
      self._scheduleUMLRefresh(true);
    });

    // 6. Show explanation if present
    p = p.then(function () {
      if (self._aadlController) self._aadlController.schedule();
      if (solution.explanationHTML) {
        self._showSolutionExplanation(solution.explanationHTML);
      }
    });

    return p;
  };

  /**
   * Show the solution explanation below the step instructions.
   */
  TutorialCode.prototype._showSolutionExplanation = function (html) {
    // Remove any previous explanation
    var prev = this.stepContentEl.querySelector('.tvm-solution-explanation');
    if (prev) prev.remove();

    var div = document.createElement('div');
    div.className = 'tvm-solution-explanation';
    div.innerHTML = '<h3>Solution Explanation</h3>' + html;
    this.stepContentEl.appendChild(div);

    // Scroll to explanation
    if (this.stepContentWrapEl) {
      this.stepContentWrapEl.scrollTop = this.stepContentWrapEl.scrollHeight;
    }
  };

  // ---------------------------------------------------------------------------
  // Progress Persistence (localStorage)
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._storageKey = function () {
    return 'tutorial-progress-' + this.tutorialId;
  };

  TutorialCode.prototype._withProgressIdentity = function (data) {
    if (!this.progressVersion) return data;
    return Object.assign({}, data, {
      progressVersion: this.progressVersion,
      stepKeys: this.steps.map(step => step.key)
    });
  };

  // Unversioned previews and the older published tutorial can share one key.
  // Infer an ordering only from evidence that distinguishes those layouts.
  TutorialCode.prototype._inferSavedStepKeys = function (data) {
    const currentKeys = this.steps.map(step => step.key);
    if (Array.isArray(data.stepKeys) && data.stepKeys.length &&
        data.stepKeys.every(key => typeof key === 'string' && key) &&
        new Set(data.stepKeys).size === data.stepKeys.length) return data.stepKeys;
    if (data.progressVersion !== undefined || data.stepKeys !== undefined || !this.legacyStepKeys.length) return null;

    const legacyLength = this.legacyStepKeys.length;
    const legacySteps = this.legacyStepKeys.map(key => this.steps.find(step => step.key === key));
    // A removed lesson has no current file definition. Its missing filename
    // cannot establish that a numeric save came from the newer ordering.
    if (legacySteps.some(step => !step)) return null;
    const legacyFiles = new Set(legacySteps.flatMap(step => (step && step.files || []).map(file => file.path)));
    const currentFiles = new Set(this.steps.flatMap(step => (step.files || []).map(file => file.path)));
    const savedFiles = Object.keys(data.files || {}).concat(data.activeFile || []);
    const hasNewFile = savedFiles.some(name => currentFiles.has(name) && !legacyFiles.has(name));
    const isNewIndex = index => Number.isInteger(index) && index >= legacyLength && index < currentKeys.length;
    const hasNewIndex = isNewIndex(data.step) ||
      ['stepsVisited', 'stepsPassed', 'quizPassed'].some(field =>
        Array.isArray(data[field]) && data[field].some(isNewIndex));
    // Older versions could unlock one sentinel beyond their final step.
    const hasNewUnlock = Array.isArray(data.stepsUnlocked) && data.stepsUnlocked.some(index =>
      Number.isInteger(index) && index > legacyLength && index <= currentKeys.length);
    if (hasNewFile || hasNewIndex || hasNewUnlock) return currentKeys;

    const containsActiveFile = step => !!(data.activeFile && step &&
      (step.files || []).some(file => file.path === data.activeFile));
    const matchesCurrent = containsActiveFile(this.steps[data.step]);
    const matchesLegacy = containsActiveFile(legacySteps[data.step]);
    if (matchesCurrent !== matchesLegacy) return matchesCurrent ? currentKeys : this.legacyStepKeys;
    return null;
  };

  /** Remap lesson records without changing or discarding any saved file. */
  TutorialCode.prototype._remapSavedProgress = function (data) {
    if (!this.progressVersion) return data;
    const currentKeys = this.steps.map(step => step.key);
    const savedKeys = this._inferSavedStepKeys(data);
    // Ambiguous records are trustworthy only where both layouts name the same
    // lesson. Never transfer an old pass just because its number is in range.
    const isUnversioned = data.progressVersion === undefined && data.stepKeys === undefined;
    const trustedKeys = savedKeys || currentKeys.map((key, index) =>
      isUnversioned && key === this.legacyStepKeys[index] ? key : null);
    const remapIndex = index => Number.isInteger(index) && index >= 0
      ? currentKeys.indexOf(trustedKeys[index]) : -1;
    const remapped = Object.assign({}, data);
    // Attribute path-only drafts through the trusted mapping now: the resume
    // fallback below can name a lesson that never contained this code.
    if (data.stepFiles === undefined) this._attributeLegacyDrafts(remapped, remapIndex(data.step));
    ['stepsUnlocked', 'stepsVisited', 'stepsPassed', 'quizPassed'].forEach(field => {
      const indices = Array.isArray(data[field]) ? data[field] : [];
      remapped[field] = [...new Set(indices.map(remapIndex).filter(index => index >= 0))];
    });
    remapped.step = remapIndex(data.step);
    if (remapped.step < 0) {
      const fileMatches = this.steps.map((step, index) => step.open_file === data.activeFile ? index : -1)
        .filter(index => index >= 0);
      remapped.step = fileMatches.length === 1 ? fileMatches[0] : 0;
    }
    const changedOrder = !savedKeys || savedKeys.length !== currentKeys.length ||
      savedKeys.some((key, index) => key !== currentKeys[index]);
    if (!data.stepKeys || changedOrder) {
      this._progressMigrationNotice = savedKeys
        ? 'This tutorial has been updated. Your saved code and progress for matching lessons have been preserved. Use the step navigation to explore the added lessons.'
        : 'This tutorial has been updated. Your saved code has been preserved, but some old completion records could not be matched confidently to lessons. Those lessons need rechecking before their completion can be credited.';
    }
    return this._withProgressIdentity(remapped);
  };

  // Ordinary files share one workspace; reseeded files belong to a lesson.
  // Stable authored keys keep those drafts attached when lessons are reordered.
  TutorialCode.prototype._draftStepKey = function (index) {
    const step = this.steps[index];
    return step && step.key ? 'key:' + step.key : 'index:' + index;
  };

  TutorialCode.prototype._rememberEditorDrafts = function () {
    if (this.currentStep < 0 || this._smalltalkAdapter) return;
    if (this.shellCommandEl) this._rememberShellCommand();
    const step = this.steps[this.currentStep];
    const stepKey = this._draftStepKey(this.currentStep);
    for (const [name, entry] of Object.entries(this.editorModels)) {
      const file = step && (step.files || []).find(file => file.path === name);
      const scope = file && file.reseed
        ? (this._sessionDrafts.stepFiles[stepKey] ||= {}) : this._sessionDrafts.files;
      const content = entry.model.getValue();
      // A null entry remembers an explicit return to the starter, overriding
      // an older disk draft even if persistence is disabled or fails.
      scope[name] = content === this._originalContent[name] ? null
        : { content: content, language: entry.model.getLanguageId() };
    }
  };

  // Old saves had only one version per path. Attribute it solely to the lesson
  // it was saved in, never to every lesson that reuses that path. When that
  // lesson no longer exists, the draft stays preserved under `files`, where no
  // reseeded lesson shows it.
  TutorialCode.prototype._attributeLegacyDrafts = function (data, lessonIndex, mayAttribute = () => true) {
    data.files = Object.assign({}, data.files);
    data.stepFiles = Object.assign({}, data.stepFiles);
    const lesson = this.steps[lessonIndex];
    const key = this._draftStepKey(lessonIndex);
    for (const file of (lesson && lesson.files) || []) {
      if (!file.reseed || !mayAttribute(file) || !Object.hasOwn(data.files, file.path)) continue;
      // A lesson-local draft or explicit reset wins; retain conflicting shared
      // source for recovery rather than silently discarding either version.
      if (Object.hasOwn(data.stepFiles[key] || {}, file.path)) continue;
      data.stepFiles[key] = Object.assign({}, data.stepFiles[key], { [file.path]: data.files[file.path] });
      delete data.files[file.path];
    }
  };

  TutorialCode.prototype._upgradeDraftScopes = function (data) {
    // One-time upgrade for unversioned tutorials whose shared files became
    // lesson-local. This does not establish identities for reordered lessons.
    // Versioned tutorials already attribute through the trusted mapping above;
    // their resume fallback must never acquire an unmatched lesson's source.
    if (this.progressVersion || data.draftScopeVersion >= 1) return;
    const sharedPaths = new Set(this.steps.flatMap(step => (step.files || [])
      .filter(file => !file.reseed).map(file => file.path)));
    this._attributeLegacyDrafts(data, data.step, file => !sharedPaths.has(file.path));
    // Persist even when nothing matched: a later saved step must not acquire
    // a retained orphan/conflict after navigation or an explicit reset.
    data.draftScopeVersion = 1;
  };

  TutorialCode.prototype._draftProgress = function (readStored = this.autoSaveEnabled) {
    const saved = readStored ? this._loadSavedProgress(false) : null;
    const data = saved || {};
    // Versioned tutorials attribute these while remapping lessons.
    if (data.stepFiles === undefined) this._attributeLegacyDrafts(data, data.step);
    this._upgradeDraftScopes(data);
    data.files = Object.assign({}, data.files);
    data.stepFiles = Object.assign({}, data.stepFiles);
    Object.assign(data.files, this._sessionDrafts.files);
    if (this.shellCommandEl) data.shellCommands = Object.assign({}, data.shellCommands, this._shellCommandDrafts);
    for (const [key, files] of Object.entries(this._sessionDrafts.stepFiles)) {
      data.stepFiles[key] = Object.assign({}, data.stepFiles[key], files);
    }
    return data;
  };

  TutorialCode.prototype._draftsForStep = function (data, index) {
    const files = Object.assign({}, data.files);
    const local = (data.stepFiles || {})[this._draftStepKey(index)] || {};
    for (const file of (this.steps[index] || {}).files || []) {
      if (file.reseed) files[file.path] = local[file.path];
    }
    return files;
  };

  /**
   * Full save: persists step, unlock state, and only files changed from original.
   *
   * @returns {boolean} true only when localStorage accepted the complete write.
   */
  TutorialCode.prototype.saveProgress = function () {
    if (!this.autosaveType) return false;
    this._rememberEditorDrafts();
    const prev = this._draftProgress(true);
    const files = prev.files;
    const stepFiles = prev.stepFiles;
    // Starter tombstones are session-only; disk keeps changed source only.
    for (const scope of [files, ...Object.values(stepFiles)]) {
      for (const name of Object.keys(scope)) {
        if (scope[name] === null) delete scope[name];
      }
    }
    var data = {
      step: this.currentStep,
      files: files,
      stepFiles: stepFiles,
      activeFile: this.activeFileName,
      stepsUnlocked: Array.from(this._stepsUnlocked),
      stepsVisited: Array.from(this._stepsVisited),
      stepsPassed: Array.from(this._stepsPassed),
      quizPassed: Array.from(this._quizPassed)
    };
    if (Object.keys(this._diagramChallengeRecords).length) data.diagramChallenges = this._diagramChallengeRecords;
    if (Object.keys(this._designReviewRecords).length) data.designReviews = this._designReviewRecords;
    if (this.shellCommandEl) data.shellCommands = prev.shellCommands;
    if (prev.draftScopeVersion !== undefined) data.draftScopeVersion = prev.draftScopeVersion;
    try {
      if (this._smalltalkAdapter && this._smalltalkAdapter.workspace) {
        data.smalltalk_workspace = this._smalltalkAdapter.encodeProgress(prev && prev.smalltalk_workspace);
        // Remove only original keys whose exact source is represented in the
        // native record. Conflicting aliases and concurrently changed text
        // remain recoverable; the combined write is atomic on quota failure.
        var migrated = this._smalltalkAdapter.getMigratedLegacyFiles();
        Object.keys(migrated).forEach(function (key) {
          if (files[key] && files[key].content === migrated[key]) delete files[key];
        });
      }
      localStorage.setItem(this._storageKey(), JSON.stringify(this._withProgressIdentity(data)));
      return true;
    } catch (e) {
      console.warn('TutorialCode: could not save progress', e);
      return false;
    }
  };

  /**
   * Explicit file save uses the complete draft snapshot, including closed
   * files retained during this session.
   *
   * @returns {boolean} true only when localStorage accepted the write.
   */
  TutorialCode.prototype._saveFile = function (filename) {
    if (this._smalltalkAdapter && this._smalltalkAdapter.workspace) return this.saveProgress();
    if (!this.editorModels[filename]) return false;
    // Use the same snapshot contract for explicit and automatic saves so
    // lesson-local files cannot accidentally be written as shared files.
    return this.saveProgress();
  };

  /**
   * Load saved progress from localStorage. Draft merging can retain files even
   * when a removed lesson makes the stored resume index invalid.
   */
  TutorialCode.prototype._loadSavedProgress = function (requireValidStep = true) {
    try {
      var raw = localStorage.getItem(this._storageKey());
      if (!raw) return null;
      var data = this._remapSavedProgress(JSON.parse(raw));
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      if (requireValidStep && (typeof data.step !== 'number' || data.step < 0 || data.step >= this.steps.length)) return null;
      return data;
    } catch (e) {
      return null;
    }
  };

  /**
   * Apply saved file contents on top of the currently loaded step.
   * Returns a Promise that resolves once every file's VM-side write has
   * landed. Callers that chain VM operations on the restored files
   * (e.g. running post_fileload_setup that reads them) must await this;
   * existing non-awaiting callers still behave correctly because the
   * returned Promise is just ignored.
   */
  TutorialCode.prototype._applySavedFiles = function (files, activeFile) {
    if (!files) {
      if (this._aadlController) this._aadlController.schedule();
      return Promise.resolve();
    }
    files = this._draftsForStep(Object.assign({}, this._draftProgress(), { files: files }), this.currentStep);
    if (this._smalltalkAdapter) {
      // Native accepted source and legacy file drafts were restored together
      // before Workspace creation; generic file restoration must not reapply
      // stale overrides over the accepted/draft representation.
      return Promise.resolve();
    }
    var self = this;
    // Only restore files that belong to the current step. Each step's
    // `files` array defines its visible tabs; saved overrides for files
    // outside that set would re-clutter the editor with content from
    // other steps. The override is still in localStorage and gets
    // re-applied on revisit (see loadStep).
    var step = this.steps[this.currentStep];
    var stepPaths = null;
    if (step && step.files) {
      stepPaths = {};
      step.files.forEach(function (f) { stepPaths[f.path] = true; });
    }
    self._suppressAutoSave = true;
    var syncs = [];
    for (var name in files) {
      if (files.hasOwnProperty(name) && files[name]) {
        if (stepPaths && !stepPaths[name]) continue;
        self.openFile(name, files[name].content, files[name].language);
        syncs.push(Promise.resolve(self._syncFileToBackend(name)));
      }
    }
    self._suppressAutoSave = false;
    if (activeFile && self.editorModels[activeFile]) {
      self._setActiveFile(activeFile);
    }
    self._renderTabs();
    // UML: force refresh after restoring autosaved files
    self._scheduleUMLRefresh(true);
    // React: rebuild preview after restoring autosaved files
    if (self.config.backend === 'react') self._rebuildReactPreview();
    return Promise.all(syncs).then(function () {
      if (self._aadlController) self._aadlController.schedule();
    });
  };

  TutorialCode.prototype._replayPriorStepsForCommands = function (targetStep) {
    if (!targetStep || targetStep <= 0) return Promise.resolve();
    return this._replayPriorStepsViaFrontend(targetStep);
  };

  TutorialCode.prototype._replayPriorStepsViaFrontend = function (targetStep) {
    var self = this;
    var p = Promise.resolve();
    for (var i = 0; i < targetStep; i++) {
      (function (stepIdx) {
        var st = self.steps[stepIdx];
        if (!st) return;

        if (st.files) {
          p = p.then(function () {
            self._suppressAutoSave = true;
            var syncs = [];
            st.files.forEach(function (f) {
              self.openFile(f.path, f.content, f.language, f);
              syncs.push(Promise.resolve(self._syncFileToBackend(f.path)));
              self._originalContent[f.path] = f.content || '';
            });
            self._suppressAutoSave = false;
            return Promise.all(syncs);
          });
        }

        p = p.then(function () {
          return self._runStepSetupCommands(st, { timeout: 120000 });
        });

        if ((self.postFileloadSetupCommands && self.postFileloadSetupCommands.length > 0) ||
            (st.post_fileload_setup && st.post_fileload_setup.length > 0)) {
          p = p.then(function () { return self._runPostFileloadSetup(st); });
        }

        if (st.solution && st.solution.files) {
          p = p.then(function () {
            self._suppressAutoSave = true;
            var syncs = [];
            st.solution.files.forEach(function (f) {
              self.openFile(f.path, f.content, f.language, f);
              syncs.push(Promise.resolve(self._syncFileToBackend(f.path)));
            });
            self._suppressAutoSave = false;
            return Promise.all(syncs);
          });
        }

        if (st.solution && st.solution.commands && st.solution.commands.length > 0) {
          if (self.config.backend === 'v86' || self.config.backend === 'webcontainer') {
            p = p.then(function () {
              return self._runBackgroundShell(tutorialShellBatch(st.solution.commands), { timeout: 120000 });
            });
          }
        }
      })(i);
    }
    return p;
  };

  /**
   * Reset the current step to its original starter-code files.
   * When resetType is "commands", replays all prior solutions + setup_commands
   * (like the autosave restore) before applying the current step's starter files.
   */
  TutorialCode.prototype.deleteSavedProgress = function () {
    localStorage.removeItem(this._storageKey());
    this._shellCommandDrafts = {};
    this._sessionDrafts = { files: {}, stepFiles: {} };
    this._diagramChallengeRecords = {};
    this._designReviewRecords = {};
    if (this._smalltalkAdapter) this._smalltalkAdapter.clearSavedProgress();
    return this.resetStep();
  };

  TutorialCode.prototype.resetStep = function () {
    var step = this.steps[this.currentStep];
    if (!step) return;
    this._resetDiagramChallenge(this.currentStep);
    this._resetDesignReview(this.currentStep);
    if (this.config.backend === 'tla') this._invalidateTLA();
    if (this.config.backend === 'aadl') {
      this._aadlRootOverride = null;
      this._invalidateAADL();
    }
    if (this.config.backend === 'c4') this._invalidateC4();
    if (this.config.backend === 'smalltalk') return this._replaceSmalltalkFiles(step.files || []);
    var self = this;
    // A VM restore abandons pending serial listeners. Wait for preparation
    // before resetting so its readiness promise and loading state can settle.
    if (this._stepSetupPromise) {
      return this._stepSetupPromise.then(function () { return self.resetStep(); });
    }
    if (this._prologInterpreter && this._prologInterpreter.busy) {
      return this._prologInterpreter.stopForWorkspaceChange().then(function () { return self.resetStep(); });
    }
    if (this._mixedBackendMode) {
      var requestedBackend = this._stepRequestedBackend(step);
      if (this.config.backend !== this._effectiveBackend(requestedBackend)) {
        return this._ensureBackendReady(requestedBackend).then(function () {
          return self.resetStep();
        });
      }
    }

    // Guard against re-entrant resets. Clicking Reset twice in quick
    // succession was layering concurrent restore_state + replay chains on
    // top of each other, leaving muteCount and the silent queue in a
    // desynced state.
    if (self._resetInProgress) return;
    if (this.shellCommandEl) this._replaceShellCommand(step.shell_command || '');

    if (self.resetType === 'commands') {
      self._resetInProgress = true;
      self._pauseBackgroundSync();
      var p = self._resetStepWithCommands();
      var clear = function () {
        self._resetInProgress = false;
        self._resumeBackgroundSync();
      };
      if (p && typeof p.then === 'function') {
        p.then(clear, clear);
      } else {
        clear();
      }
      return p;
    }

    // Default "files" reset: just reload starter files (persistent files keep
    // their current editor content and get synced back to the VM).
    if (!step.files) return;
    return self._syncStepFiles(step).then(function () {
      self._renderTabs();
      // UML: force refresh after resetting files
      self._scheduleUMLRefresh(true);
      // React: rebuild preview after resetting files
      if (self.config.backend === 'react') self._rebuildReactPreview();
      // Replay post-fileload setup so e.g. build-git.sh is re-applied to the
      // persistent-file state the student is resetting TO.
      return self._runPostFileloadSetup(step);
    }).then(function () {
      return self._updateUserCmdListener(step);
    }).then(function () {
      self._rememberEditorDrafts();
      self._autoSaveProgress();
      if (self._aadlController) self._aadlController.schedule();
    });
  };

  // ---------------------------------------------------------------------------
  // Timed practice (per-step max-time + lockout)
  // ---------------------------------------------------------------------------
  function timedPracticeMinutes(step, names) {
    if (!step) return null;
    for (var i = 0; i < names.length; i++) {
      var raw = step[names[i]];
      if (raw === undefined || raw === null || raw === '') continue;
      var n = Number(raw);
      if (isFinite(n) && n > 0) return n;
    }
    return null;
  }

  TutorialCode.prototype._timedPracticeConfig = function (step) {
    var maxMinutes = timedPracticeMinutes(step, ['max-time', 'max_time', 'maxTime']);
    if (!maxMinutes) return null;
    var lockoutMinutes = timedPracticeMinutes(step, [
      'lockout-time', 'lockout_time', 'lockoutTime',
      'lock-out-time', 'lock_out_time', 'lockOutTime',
    ]) || 60;
    return {
      maxMs: Math.max(1000, Math.round(maxMinutes * 60000)),
      lockoutMs: Math.max(1000, Math.round(lockoutMinutes * 60000)),
    };
  };

  TutorialCode.prototype._loadTimedPracticeState = function () {
    try {
      var raw = localStorage.getItem(this._timedPracticeStorageKey);
      var parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== 'object') parsed = {};
      if (!parsed.steps || typeof parsed.steps !== 'object') parsed.steps = {};
      return parsed;
    } catch (e) {
      return { steps: {} };
    }
  };

  TutorialCode.prototype._saveTimedPracticeState = function (state) {
    try {
      var steps = state && state.steps ? state.steps : {};
      var hasAny = false;
      for (var k in steps) {
        if (steps.hasOwnProperty(k)) { hasAny = true; break; }
      }
      if (!hasAny) localStorage.removeItem(this._timedPracticeStorageKey);
      else localStorage.setItem(this._timedPracticeStorageKey, JSON.stringify({ steps: steps }));
    } catch (e) { /* storage unavailable — timer still runs for this session */ }
  };

  TutorialCode.prototype._timedPracticeEntry = function (index) {
    var state = this._loadTimedPracticeState();
    var entry = state.steps[String(index)] || {};
    return { state: state, entry: entry };
  };

  TutorialCode.prototype._setTimedPracticeEntry = function (index, entry) {
    var state = this._loadTimedPracticeState();
    if (entry && Object.keys(entry).length) state.steps[String(index)] = entry;
    else delete state.steps[String(index)];
    this._saveTimedPracticeState(state);
  };

  TutorialCode.prototype._formatTimedPracticeDuration = function (ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    if (hours > 0) {
      return hours + ':' + (minutes < 10 ? '0' : '') + minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
    }
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
  };

  TutorialCode.prototype._clearTimedPracticeTimer = function () {
    if (this._timedPracticeTimer) {
      clearInterval(this._timedPracticeTimer);
      this._timedPracticeTimer = null;
    }
    this._timedPracticeCurrentStep = null;
  };

  TutorialCode.prototype._setTimedPracticeControlsMode = function (mode) {
    if (!this.stepTimerControlsEl) return;
    var running = mode === 'running';
    this.stepTimerControlsEl.hidden = !running;
    if (this.stepTimerExtendBtn) this.stepTimerExtendBtn.hidden = !running;
  };

  TutorialCode.prototype._hideTimedPracticeClock = function () {
    this._clearTimedPracticeTimer();
    if (!this.stepTimerEl) return;
    this.stepTimerEl.hidden = true;
    this.stepTimerEl.textContent = '';
    this.stepTimerEl.setAttribute('role', 'timer');
    this.stepTimerEl.classList.remove('is-urgent', 'is-locked', 'is-disabled', 'is-complete');
    this._setTimedPracticeControlsMode('hidden');
  };

  TutorialCode.prototype._renderTimedPracticeClock = function (label, remainingMs, stateClass) {
    if (!this.stepTimerEl) return;
    var text = label + ' ' + this._formatTimedPracticeDuration(remainingMs);
    this.stepTimerEl.hidden = false;
    this.stepTimerEl.textContent = text;
    this.stepTimerEl.setAttribute('role', 'timer');
    this.stepTimerEl.setAttribute('aria-label', text);
    this._setTimedPracticeControlsMode(stateClass === 'running' ? 'running' : 'hidden');
    this.stepTimerEl.classList.toggle('is-locked', stateClass === 'locked');
    this.stepTimerEl.classList.remove('is-disabled', 'is-complete');
    this.stepTimerEl.classList.toggle(
      'is-urgent',
      stateClass !== 'locked' && remainingMs <= 60000 && !this._prefersReducedMotion()
    );
  };

  TutorialCode.prototype._renderTimedPracticeStaticStatus = function (text, stateClass) {
    if (!this.stepTimerEl) return;
    this._clearTimedPracticeTimer();
    this.stepTimerEl.hidden = false;
    this.stepTimerEl.textContent = text;
    this.stepTimerEl.setAttribute('role', 'status');
    this.stepTimerEl.setAttribute('aria-label', text);
    this.stepTimerEl.classList.remove('is-urgent', 'is-locked');
    this.stepTimerEl.classList.remove('is-disabled');
    this.stepTimerEl.classList.toggle('is-complete', stateClass === 'complete');
    this._setTimedPracticeControlsMode('hidden');
  };

  TutorialCode.prototype._timedPracticeStatus = function (index) {
    var step = this.steps[index];
    var cfg = this._timedPracticeConfig(step);
    if (!cfg) return { enabled: false };
    var stateAndEntry = this._timedPracticeEntry(index);
    var entry = stateAndEntry.entry || {};
    var now = Date.now();
    if (entry.timerDisabled) {
      var migrated = {};
      if (entry.completed) migrated.completed = entry.completed;
      if (entry.deadline) migrated.deadline = entry.deadline;
      if (entry.lockoutUntil) migrated.lockoutUntil = entry.lockoutUntil;
      this._setTimedPracticeEntry(index, migrated);
      entry = migrated;
    }
    if (entry.completed) return { enabled: true, completed: true };
    if (entry.lockoutUntil && entry.lockoutUntil > now) {
      return { enabled: true, locked: true, remainingMs: entry.lockoutUntil - now };
    }
    if (entry.lockoutUntil && entry.lockoutUntil <= now) {
      entry = {};
      this._setTimedPracticeEntry(index, entry);
      return { enabled: true, ready: true };
    }
    if (entry.deadline && entry.deadline <= now) {
      return this._lockTimedPracticeStep(index, { render: false });
    }
    return {
      enabled: true,
      ready: true,
      deadline: entry.deadline || null,
      remainingMs: entry.deadline ? entry.deadline - now : cfg.maxMs,
    };
  };

  TutorialCode.prototype._startTimedPractice = function (index) {
    var self = this;
    this._clearTimedPracticeTimer();
    var step = this.steps[index];
    var cfg = this._timedPracticeConfig(step);
    if (!cfg) {
      this._hideTimedPracticeClock();
      return;
    }
    if (this._markTimedPracticeCompleteIfSolved(index)) return;

    var status = this._timedPracticeStatus(index);
    if (status.completed) {
      this._renderTimedPracticeStaticStatus('Practice complete', 'complete');
      return;
    }
    if (status.locked) {
      this._renderTimedPracticeLockout(index);
      return;
    }

    var stateAndEntry = this._timedPracticeEntry(index);
    var entry = stateAndEntry.entry || {};
    if (!entry.deadline) {
      entry.deadline = Date.now() + cfg.maxMs;
      entry.completed = false;
      this._setTimedPracticeEntry(index, entry);
    }

    function tick() {
      var status = self._timedPracticeStatus(index);
      if (status.completed) {
        self._renderTimedPracticeStaticStatus('Practice complete', 'complete');
        return;
      }
      if (status.locked) {
        self._renderTimedPracticeLockout(index);
        return;
      }
      self._renderTimedPracticeClock('Time left', status.remainingMs || 0, 'running');
    }
    this._timedPracticeCurrentStep = index;
    tick();
    this._timedPracticeTimer = setInterval(tick, 1000);
  };

  TutorialCode.prototype._extendTimedPracticeStep = function (index, extraMinutes) {
    var cfg = this._timedPracticeConfig(this.steps[index]);
    if (!cfg) return false;
    var extraMs = Math.max(1000, Math.round((extraMinutes || 5) * 60000));
    var stateAndEntry = this._timedPracticeEntry(index);
    var entry = stateAndEntry.entry || {};
    if (entry.completed || entry.lockoutUntil) return false;
    var base = entry.deadline && entry.deadline > Date.now() ? entry.deadline : Date.now();
    entry.deadline = base + extraMs;
    entry.completed = false;
    this._setTimedPracticeEntry(index, entry);
    if (this.currentStep === index) {
      this._renderTimedPracticeClock('Time left', entry.deadline - Date.now(), 'running');
    }
    return true;
  };

  TutorialCode.prototype._lockTimedPracticeStep = function (index, opts) {
    opts = opts || {};
    var cfg = this._timedPracticeConfig(this.steps[index]);
    if (!cfg) return { enabled: false };
    var entry = {
      completed: false,
      deadline: null,
      lockoutUntil: Date.now() + cfg.lockoutMs,
    };
    this._setTimedPracticeEntry(index, entry);
    var status = { enabled: true, locked: true, remainingMs: cfg.lockoutMs };
    if (opts.render !== false && this.currentStep === index) this._renderTimedPracticeLockout(index);
    return status;
  };

  TutorialCode.prototype._markTimedPracticeComplete = function (index) {
    if (!this._timedPracticeConfig(this.steps[index])) return false;
    this._setTimedPracticeEntry(index, { completed: true });
    if (this.currentStep === index) this._hideTimedPracticeClock();
    return true;
  };

  TutorialCode.prototype._timedPracticeStepSolved = function (index) {
    var step = this.steps[index];
    if (!step) return false;
    var hasTests = this._stepHasTests(step);
    var hasQuiz = !this.disableQuiz && step.quiz && step.quiz.questions && step.quiz.questions.length > 0;
    var hasExercise = this._stepHasExercise(step);
    if (!hasTests && !hasQuiz && !hasExercise) return false;
    // Evidence of completion, whatever require_tests says (see _stepGateSatisfied).
    var testsOk = !hasTests || this._stepsPassed.has(index);
    var exercisesOk = this._stepExercisesPassed(index);
    var quizOk = !hasQuiz || this._quizPassed.has(index);
    return testsOk && exercisesOk && quizOk;
  };

  TutorialCode.prototype._markTimedPracticeCompleteIfSolved = function (index, opts) {
    opts = opts || {};
    if (!this._timedPracticeConfig(this.steps[index])) return false;
    if (opts.force || this._timedPracticeStepSolved(index)) {
      return this._markTimedPracticeComplete(index);
    }
    return false;
  };

  TutorialCode.prototype._renderTimedPracticeLockout = function (index) {
    var self = this;
    var step = this.steps[index];
    if (!step) return;

    this._clearTimedPracticeTimer();
    if (this.llmAddon) this.llmAddon.beforeStepChange();
    if (window.TutorChat) { window.TutorChat.onStepChange(); }
    if (this.debuggerEnabled && window.SEBookDebugger) {
      window.SEBookDebugger.onStepChange(this);
    }
    this.currentStep = index;
    this._stepsVisited.add(index);
    if (this.quizPanelEl) this.quizPanelEl.style.display = 'none';
    if (this.stepContentWrapEl) this.stepContentWrapEl.style.display = '';
    this._renderStepNav();
    this._clearStudentTestPanel();

    Object.keys(this.editorModels || {}).slice().forEach(function (path) {
      self._closeFile(path);
    });
    this.activeFileName = null;
    this._renderTabs();
    this._updateStepHash(index);

    if (window.ObjectReferenceLab) window.ObjectReferenceLab.destroyWithin(this.stepContentEl);
    if (window.DiagramChallenge) window.DiagramChallenge.destroyWithin(this.stepContentEl);
    if (window.DesignReview) window.DesignReview.destroyWithin(this.stepContentEl);
    var titleHTML = this._renderInlineMarkdown(step.title || '');
    var breakHTML = '<h3>Practice break</h3>' +
      '<p>This timed practice attempt has ended. You can return to earlier steps while this one cools down.</p>';
    this.stepContentEl.innerHTML =
      '<h2>' + titleHTML + '</h2>' +
      '<div class="tvm-timed-practice-lockout" role="status" aria-live="polite" aria-atomic="true">' +
      breakHTML +
      '<p class="tvm-timed-practice-lockout-remaining"></p>' +
      '</div>';
    if (this.stepContentWrapEl) this.stepContentWrapEl.scrollTop = 0;
    this.stepControlsEl.innerHTML = index > 0
      ? '<button class="tvm-btn tvm-btn-prev" data-original-title="Previous step">\u2190 Previous</button><span></span><span></span>'
      : '<span></span><span></span><span></span>';
    var prev = this.stepControlsEl.querySelector('.tvm-btn-prev');
    if (prev) prev.addEventListener('click', function () { self.loadStep(index - 1); });

    // A detached instructions window shows the same break, without the
    // countdown that only this window updates, until a step load ends it.
    this._timedPracticeLockoutView = {
      title: step.title || '',
      titleHTML: titleHTML,
      instructionsHTML: '<div class="tvm-timed-practice-lockout">' + breakHTML + '</div>',
    };
    if (this._popoutManager) this._popoutManager._post('quiz-hide');
    this._broadcastStepState();

    function tick() {
      var status = self._timedPracticeStatus(index);
      if (!status.locked) {
        self.loadStep(index);
        return;
      }
      var text = 'Try again in ' + self._formatTimedPracticeDuration(status.remainingMs) + '.';
      self._renderTimedPracticeClock('Try again in', status.remainingMs, 'locked');
      var remainingEl = self.stepContentEl.querySelector('.tvm-timed-practice-lockout-remaining');
      if (remainingEl) remainingEl.textContent = text;
    }
    tick();
    this._timedPracticeCurrentStep = index;
    this._timedPracticeTimer = setInterval(tick, 1000);
  };

  TutorialCode.prototype._invalidateLaterStepSetup = function (targetStep) {
    // A restored workspace contains setup only through its target step.
    // Keep completion credit, but let later visits rebuild their missing state.
    this._stepsVisited = new Set(Array.from(this._stepsVisited).filter(function (index) {
      return index <= targetStep;
    }));
  };

  /**
   * "commands" reset: replay all solution files/commands for steps before the
   * current one, then apply the current step's starter files and run its
   * setup_commands.  Shows the same loading overlay used by autosave restore.
   */
  TutorialCode.prototype._resetStepWithCommands = function () {
    var self = this;
    var targetStep = self.currentStep;
    var totalSteps = targetStep;

    // Fast path: if we already cached a clean entry-state snapshot for this
    // step (from a prior visit or a previous reset), just restore it. One
    // WASM call replaces restoring _initialVMState + replaying every prior
    // step + running this step's setup. This is the common case.
    if (self.config.backend === 'v86' && self.emulator && self.emulator.restore_state) {
      self._showLoading('Resetting step\u2026');
      return self._restoreStepEntrySnapshot(targetStep).then(function (ok) {
        if (!ok) return self._resetStepWithCommandsSlow();
        // Reapply the current step's starter files to the editor + 9p.
        // _syncFileToBackend's v86 path falls back to a silent shell mkdir
        // + printf when create_file errors (subdirectory files). Each
        // fallback enqueues a _runSilent, so we MUST await them before
        // firing the quiesce below — otherwise muteCount gets adjusted by
        // the fallbacks while we've also manually forced it to 0 in the
        // reveal, leaving muteCount stuck at -1 and the terminal muted.
        var curStep = self.steps[targetStep];
        // `persistent: true` on a file makes reset keep the student's current
        // editor content (synced back to the freshly-restored VM) instead of
        // overwriting it with the step's starter content. This is what turns
        // the git-playground into an undo-by-editing-build-git.sh experience.
        return self._syncStepFiles(curStep).then(function () {
          // Await syncs, then quiesce the shell. _restoreStepEntrySnapshot
          // sent a Ctrl-C to clear any stray PS2 continuation; its response
          // (^C plus a fresh prompt) streams in asynchronously. Without the
          // _runSilent(':') the response can arrive after we set muteCount=0
          // and appear in the terminal as a spurious "^C" line.
          return self._runSilent(':');
        }).then(function () {
          // Replay post-fileload setup on the newly-restored VM. The snapshot
          // already contains the result of running this on the STARTER files
          // (e.g. `bash build-git.sh` against an empty script — a no-op), so
          // running it again against persistent editor content is the only
          // effect students observe. Backends without post-fileload setup
          // fall through as a resolved no-op.
          return self._runPostFileloadSetup(curStep);
        }).then(function () {
          return self._refreshStepVisibleFiles(curStep);
        }).then(function () {
          return self._updateUserCmdListener(curStep);
        }).then(function () {
          return self._runStepDir(curStep);
        }).then(function () {
          return self._ensureGitGraphPromptHook();
        }).then(function () {
          self._invalidateLaterStepSetup(targetStep);
          self._autoSaveProgress();
          return self._refreshPrompt();
        }).then(function () {
          self._hideLoading();
          self._refreshGitGraph();
        });
      });
    }

    return self._resetStepWithCommandsSlow();
  };

  /**
   * Slow path for reset: restore the post-boot VM, replay every prior
   * step's solution commands, run the current step's setup_commands. Also
   * caches a snapshot of the final "clean entry state" so that future
   * resets of this step hit the fast path above.
   */
  TutorialCode.prototype._resetStepWithCommandsSlow = function () {
    var self = this;
    var targetStep = self.currentStep;
    var totalSteps = targetStep;

    self._showLoading(
      totalSteps > 0
        ? 'Resetting step\u2026 (replaying ' + totalSteps + ' step' + (totalSteps === 1 ? '' : 's') + ')'
        : 'Resetting step\u2026'
    );

    var p = Promise.resolve();

    // Restore VM to its post-boot state so replayed commands run on a clean filesystem
    if (self._initialVMState && self.emulator && self.emulator.restore_state) {
      p = p.then(function () {
        return self.emulator.restore_state(self._initialVMState).then(function () {
          self._resetSerialState();
        });
      });
    }

    p = p.then(function () { return self._replayPriorStepsForCommands(targetStep); });

    // Apply current step's starter files (honoring `persistent: true` so the
    // student's build-git.sh edits survive reset).
    var curStep = self.steps[targetStep];
    if (curStep && curStep.files) {
      p = p.then(function () { return self._syncStepFiles(curStep, { setActive: false }); });
    }

    p = p.then(function () {
      return self._runStepSetupCommands(curStep, { timeout: 120000 });
    });

    // Quiesce the shell before snapshotting: a no-op silent command forces
    // one more prompt round-trip after the batched replay, guaranteeing the
    // serial output queue is drained to a clean PS1. Without this, the
    // snapshot can freeze bytes still in-flight from the previous batch,
    // and a later restore replays them as a half-typed command. Single
    // cheap round-trip.
    p = p.then(function () { return self._runSilent(':'); });
    // Snapshot the clean post-setup baseline BEFORE running post_fileload_setup
    // so it doesn't bake in the current `bash ../reproduce.sh` execution. A
    // future fast-path reset restores this baseline and re-runs reproduce.sh
    // on top, which is what makes "clear reproduce.sh + Reset" a true full
    // restart and "delete a line + Reset" a real undo.
    p = p.then(function () { return self._saveStepEntrySnapshot(targetStep); });

    // Run post_fileload_setup AFTER the snapshot so e.g. `bash build-git.sh`
    // replays against the final VM state for the user's view.
    p = p.then(function () { return self._runPostFileloadSetup(curStep); });
    p = p.then(function () { return self._refreshStepVisibleFiles(curStep); });
    p = p.then(function () { return self._updateUserCmdListener(curStep); });
    p = p.then(function () { return self._runStepDir(curStep); });

    // Reveal the tutorial
    p = p.then(function () {
      self._suppressAutoSave = false;
      // The replay loop above opened every prior step's files into the editor
      // to sync them to the VM. Clean those tabs so only the current step's
      // files remain visible.
      self._closeNonStepFiles(curStep);
      if (curStep && curStep.open_file) { self._setActiveFile(curStep.open_file); }
      self._renderTabs();
      self._invalidateLaterStepSetup(targetStep);
      self._autoSaveProgress();
      // Clear terminal, unmute, and show a fresh prompt after the silent replay
      return self._ensureGitGraphPromptHook().then(function () {
        return self._refreshPrompt();
      }).then(function () {
        self._hideLoading();
        self._refreshGitGraph();
      });
    });

    return p;
  };

  TutorialCode.prototype._reportAutoSaveResult = function (saved) {
    var status = document.getElementById('tutorialAutosaveStatus');
    var visibleStatus = document.getElementById('tutorialAutosaveVisibleStatus');

    if (!saved) {
      clearTimeout(this._autoSaveStatusTimer);
      this._lastAutoSaveStatusAt = 0;
      if (visibleStatus) {
        visibleStatus.textContent = 'Save failed';
        visibleStatus.classList.remove('is-hidden');
      }
      if (status) {
        status.textContent = 'Auto-save failed. Your latest changes are not saved. Copy them before reloading, then try again.';
      }
      return;
    }

    if (visibleStatus) {
      visibleStatus.textContent = '';
      visibleStatus.classList.add('is-hidden');
    }
    if (!status) return;
    var now = Date.now();
    if (this._lastAutoSaveStatusAt && now - this._lastAutoSaveStatusAt < 5000) return;
    this._lastAutoSaveStatusAt = now;
    status.textContent = 'Saved';
    clearTimeout(this._autoSaveStatusTimer);
    this._autoSaveStatusTimer = setTimeout(function () {
      status.textContent = '';
    }, 1500);
  };

  /**
   * Silently auto-save progress to localStorage (no toast).
   * Bails out when _suppressAutoSave is set so that restore sequences
   * (which call loadStep before the saved files have been applied)
   * cannot overwrite the student's saved content with starter-file content.
   *
   * @returns {boolean} true only when the progress write succeeded.
   */
  TutorialCode.prototype._autoSaveProgress = function () {
    // Reset/replay paths call this helper directly. Honour the user's navbar
    // preference here so disabling autosave and deleting progress cannot be
    // undone by an asynchronous reset completion.
    if (!this.autoSaveEnabled) return false;
    if (this.currentStep < 0) return false;
    if (this._suppressAutoSave) return false;   // never clobber during file-load sequences
    var saved = this.saveProgress();
    this._reportAutoSaveResult(saved);
    return saved;
  };

  /**
   * Restore mode "commands-and-files": replay each step's files + solution
   * commands sequentially until the saved step, then apply the autosave
   * file overrides on top.
   *
   * Order for step i (0 … savedStep-1):
   *   1. step[i].files          → write to editor + backend
   *   2. step[i].solution.files → write to editor + backend
   *   3. step[i].solution.commands → run visibly in terminal
   * Then:
   *   4. step[savedStep].files  → write (starting state for current step)
   *   5. saved.files overrides  → apply autosaved student edits
   */
  TutorialCode.prototype._restoreCommandsAndFiles = function (saved) {
    var self = this;
    var targetStep = saved.step;
    var totalSteps = targetStep; // number of steps to replay

    // Fast path: we already have a cached clean entry-state for this step.
    // (Cached during an earlier reset in this session, or seeded by a prior
    // normal progression.) One WASM call replaces the full replay below.
    if (self.config.backend === 'v86' && self.emulator && self.emulator.restore_state) {
      self._showLoading('Restoring your progress\u2026');
      return self._restoreStepEntrySnapshot(targetStep).then(function (ok) {
        if (!ok) return self._restoreCommandsAndFilesSlow(saved);
        var savedStepObj = self.steps[targetStep];
        return self._syncStepFiles(savedStepObj, { setActive: false }).then(function () {
          // Await the VM-side writes of the autosaved files BEFORE running
          // post-fileload setup — otherwise `bash build-git.sh` could read
          // a stale (empty) script on 9p while the create_file is still
          // in flight.
          return self._applySavedFiles(saved.files, saved.activeFile);
        }).then(function () {
          // Replay post_fileload_setup against the student's restored files
          // (e.g. re-run build-git.sh so the VM matches the autosaved script).
          return self._runPostFileloadSetup(savedStepObj);
        }).then(function () {
          return self._refreshStepVisibleFiles(savedStepObj);
        }).then(function () {
          return self._updateUserCmdListener(savedStepObj);
        }).then(function () {
          self._suppressAutoSave = false;
          self._invalidateLaterStepSetup(targetStep);
          self._autoSaveProgress();
        });
      });
    }

    return self._restoreCommandsAndFilesSlow(saved);
  };

  /**
   * Slow path for autosave restore: cold-replay every prior step's solution
   * commands, then apply the saved step's starter files and the student's
   * saved edits on top. Caches a snapshot of the clean post-replay state
   * so subsequent reset/restore of this step hit the fast path.
   */
  TutorialCode.prototype._restoreCommandsAndFilesSlow = function (saved) {
    var self = this;
    var targetStep = saved.step;
    var totalSteps = targetStep;

    // Show full-screen loading overlay for the entire replay so neither
    // the terminal commands nor intermediate file writes are visible.
    self._showLoading(
      totalSteps > 0
        ? 'Restoring your progress\u2026 (replaying ' + totalSteps + ' step' + (totalSteps === 1 ? '' : 's') + ')'
        : 'Restoring your progress\u2026'
    );

    var p = Promise.resolve();

    // Restore VM to its post-boot state so replayed commands run on a clean filesystem
    if (self._initialVMState && self.emulator && self.emulator.restore_state) {
      p = p.then(function () {
        return self.emulator.restore_state(self._initialVMState).then(function () {
          self._resetSerialState();
        });
      });
    }

    p = p.then(function () { return self._replayPriorStepsForCommands(targetStep); });

    // 4. Apply the saved step's starter files (persistent-aware).
    var savedStepObj = self.steps[targetStep];
    if (savedStepObj && savedStepObj.files) {
      p = p.then(function () { return self._syncStepFiles(savedStepObj, { setActive: false }); });
    }

    p = p.then(function () {
      return self._runStepSetupCommands(savedStepObj, { timeout: 120000 });
    });
    // Cache the clean entry state, not merely "prior steps replayed". This
    // mirrors reset: current-step setup and post-fileload setup run on starter
    // files before the student's autosaved overrides are applied below.
    p = p.then(function () { return self._runPostFileloadSetup(savedStepObj); });
    p = p.then(function () { return self._refreshStepVisibleFiles(savedStepObj); });
    p = p.then(function () { return self._updateUserCmdListener(savedStepObj); });
    p = p.then(function () { return self._runStepDir(savedStepObj); });

    // Quiesce before snapshot — see _resetStepWithCommandsSlow for rationale.
    p = p.then(function () { return self._runSilent(':'); });
    p = p.then(function () { return self._saveStepEntrySnapshot(targetStep); });

    // 5. Apply autosaved student file overrides (awaited — see
    //    _applySavedFiles docstring), run post_fileload_setup against the
    //    final editor state, then reveal the tutorial.
    p = p.then(function () {
      // The replay loop above opened every prior step's files. Clean those
      // tabs so only the current step's files remain visible after restore.
      self._closeNonStepFiles(savedStepObj);
      return self._applySavedFiles(saved.files, saved.activeFile);
    });
    p = p.then(function () {
      self._suppressAutoSave = false;
      // Persist the correctly-restored state immediately so a crash/reload
      // right after restore doesn't revert to starter-file content.
      self._invalidateLaterStepSetup(targetStep);
      self._autoSaveProgress();
    });
    p = p.then(function () { return self._runPostFileloadSetup(savedStepObj); });
    p = p.then(function () { return self._refreshStepVisibleFiles(savedStepObj); });
    p = p.then(function () { return self._updateUserCmdListener(savedStepObj); });

    return p;
  };

  // ---------------------------------------------------------------------------
  // Tutorial Steps
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._prepareInstructionScrollables = function (root) {
    if (!root) return;
    var heading = root.querySelector('h2');
    var headingText = heading && heading.textContent ? heading.textContent.trim() : '';
    var tables = root.querySelectorAll('.tvm-step-instructions table');
    Array.prototype.forEach.call(tables, function (table, index) {
      if (!table.hasAttribute('tabindex')) table.setAttribute('tabindex', '0');
      if (!table.hasAttribute('aria-label') && !table.hasAttribute('aria-labelledby') && !table.caption) {
        table.setAttribute('aria-label', headingText
          ? headingText + ' table' + (tables.length > 1 ? ' ' + (index + 1) : '')
          : 'Tutorial table' + (tables.length > 1 ? ' ' + (index + 1) : ''));
      }
    });
  };

  TutorialCode.prototype.loadStep = function (index) {
    if (index < 0 || index >= this.steps.length) return Promise.resolve();
    if (!this.instructorMode && !this._stepsUnlocked.has(index)) return Promise.resolve();
    if (this.llmAddon) this.llmAddon.beforeStepChange();
    this._cancelPlaywrightRun();
    if (this._tlaController) this._tlaController.reset();
    if (this._aadlController) {
      this._aadlRootOverride = null;
      this._aadlController.reset();
    }
    if (this._compilerAdapter) this._compilerAdapter.cancel();
    if (this.config.backend === 'shell-pipeline') this._stopShellPipeline({ silent: true });

    var resolveRequest;
    var rejectRequest;
    var requestPromise = new Promise(function (resolve, reject) {
      resolveRequest = resolve;
      rejectRequest = reject;
    });
    var request = {
      id: ++this._stepLoadSequence,
      index: index,
      requestedBackend: this._stepRequestedBackend(this.steps[index]),
      waiters: [{ id: this._stepLoadSequence, resolve: resolveRequest, reject: rejectRequest }],
    };
    this._latestStepLoadRequestId = request.id;

    if (this._activeStepLoadRequest) {
      // Keep at most one queued destination. Waiters for an intermediate
      // destination follow the replacement and resolve `false` only after the
      // final destination is ready, so callers never continue in the middle of
      // a different step's setup transaction.
      if (this._pendingStepLoadRequest) {
        request.waiters = this._pendingStepLoadRequest.waiters.concat(request.waiters);
      }
      this._pendingStepLoadRequest = request;
    } else {
      this._startStepLoadRequest(request);
    }
    return requestPromise;
  };

  TutorialCode.prototype._startStepLoadRequest = function (request) {
    var self = this;
    this._activeStepLoadRequest = request;
    var operation;
    try {
      // This call is intentionally synchronous when the backend is already
      // ready. The first idle load therefore updates the visible step before
      // loadStep() returns, preserving the runtime's established UI behavior.
      operation = this._performStepLoad(request);
    } catch (error) {
      operation = Promise.reject(error);
    }
    Promise.resolve(operation).then(function () {
      self._finishStepLoadRequest(request, null);
    }, function (error) {
      self._finishStepLoadRequest(request, error);
    });
  };

  TutorialCode.prototype._finishStepLoadRequest = function (request, error) {
    if (this._activeStepLoadRequest !== request) return;
    this._activeStepLoadRequest = null;

    var pending = this._pendingStepLoadRequest;
    this._pendingStepLoadRequest = null;
    if (pending) {
      pending.waiters = request.waiters.concat(pending.waiters);
      this._startStepLoadRequest(pending);
      return;
    }

    if (error) {
      var prefix = this._mixedBackendMode
        ? 'Failed to prepare ' + backendLabel(request.requestedBackend) + ' step: '
        : 'Failed to prepare step: ';
      this._showError(prefix + (error && error.message || error));
      console.error('TutorialCode step preparation error:', error);
    }
    if (!error && this._aadlController && !this._suppressAutoSave) this._aadlController.schedule();
    request.waiters.forEach(function (waiter) {
      if (error) waiter.reject(error);
      else waiter.resolve(waiter.id === request.id);
    });
  };

  TutorialCode.prototype._performStepLoad = function (request) {
    var index = request.index;
    var self = this;
    var step = this.steps[index];
    var timedStatus = this._timedPracticeStatus(index);
    if (timedStatus.locked) {
      this._renderTimedPracticeLockout(index);
      return Promise.resolve();
    }
    var requestedBackend = request.requestedBackend;
    var load = function () {
      var contentReady = self._loadStepContent(index, request.id);
      return Promise.resolve(contentReady).then(function (committed) {
        if (committed !== false) self._prewarmNextBackend(index);
        return committed;
      });
    };
    // Cancelling a Python specification check replaces its worker. Keep the
    // outgoing models intact until recovery finishes before writing the next step.
    if (this.llmAddon && this._workerRestartPromise) return this._workerRestartPromise.then(load);
    if (this._prologInterpreter && this._prologInterpreter.busy) {
      return this._prologInterpreter.stopForWorkspaceChange().then(load);
    }
    if (!this._mixedBackendMode) return load();

    if (!this._backendReady[requestedBackend]) {
      this._showLoading('Starting ' + backendLabel(requestedBackend) + ' runtime\u2026');
    }
    return this._ensureBackendReady(requestedBackend).then(function () {
      return load();
    }).then(function (committed) {
      if (request.id === self._latestStepLoadRequestId) self._hideLoading();
      return committed;
    });
  };

  TutorialCode.prototype._loadStepContent = function (index, requestId) {
    if (index < 0 || index >= this.steps.length) return Promise.resolve();
    // Block navigation to locked steps (unless instructor mode)
    if (!this.instructorMode && !this._stepsUnlocked.has(index)) return Promise.resolve();

    if (window.TutorChat) { window.TutorChat.onStepChange(); }
    if (this._javaSession) {
      clearTimeout(this._testAnnouncementTimer);
      if (this._testAnnouncer) this._testAnnouncer.textContent = '';
      if (this._javaSession.busy) this._javaSession.stop();
      this._javaSession.changed();
    }
    // Time-travel debugger: clear history + close any active debug session.
    // Breakpoints persist across steps (matches VS Code), but per-run state
    // does not. No-op when debugger is not loaded.
    if (this.debuggerEnabled && window.SEBookDebugger) {
      window.SEBookDebugger.onStepChange(this);
    }

    var firstVisit = !this._stepsVisited.has(index);

    // Save the step the learner is leaving before currentStep changes. The
    // destination is committed only after every file write and setup command
    // succeeds, so a half-prepared step can never become the persisted resume
    // point or suppress its own setup on retry.
    var autoSaveSuppressedBeforeStepLoad = this._suppressAutoSave;
    const previousStep = this.steps[this.currentStep];
    if (!autoSaveSuppressedBeforeStepLoad) this._rememberEditorDrafts();
    if (this.autoSaveEnabled && !autoSaveSuppressedBeforeStepLoad) {
      this._autoSaveProgress();
    }
    this._suppressAutoSave = true;
    this.currentStep = index;
    var step = this.steps[index];

    this._timedPracticeLockoutView = null;
    if (this.quizPanelEl) this.quizPanelEl.style.display = 'none';
    // A detached instructions window closes its mirrored knowledge check only
    // on quiz-hide; the step-change broadcast below leaves it open.
    if (this._popoutManager) this._popoutManager._post('quiz-hide');
    if (this.stepContentWrapEl) this.stepContentWrapEl.style.display = '';

    this._renderStepNav();

    var html = '<h2>' + this._renderInlineMarkdown(step.title || '') + '</h2>';
    html += '<div class="tvm-step-instructions">' +
      this._stepInstructionsHTML(step) + '</div>';
    if (window.ObjectReferenceLab) window.ObjectReferenceLab.destroyWithin(this.stepContentEl);
    if (window.DiagramChallenge) window.DiagramChallenge.destroyWithin(this.stepContentEl);
    if (window.DesignReview) window.DesignReview.destroyWithin(this.stepContentEl);
    this.stepContentEl.innerHTML = html;
    this._prepareInstructionScrollables(this.stepContentEl);
    this._initTooltips(this.stepContentEl);
    if (this.stepContentWrapEl) this.stepContentWrapEl.scrollTop = 0;

    // Render any inline UML diagrams embedded in the instructions markdown
    if (window.UMLShared && UMLShared.renderAll) {
      UMLShared.renderAll({ root: this.stepContentEl, fit: 'readable' });
    }
    this._renderInlineMermaid(this.stepContentEl);
    const instructionLabsReady = window.ObjectReferenceLab
      ? window.ObjectReferenceLab.initFrom(this.stepContentEl)
      : Promise.resolve();
    const diagramChallengesReady = this._mountDiagramChallenges();
    const designReviewsReady = this._mountDesignReviews();
    // Initialize any inline GitCommandLab widgets embedded in the instructions
    if (window.GitCommandLab) {
      if (GitCommandLab.initFrom) GitCommandLab.initFrom(this.stepContentEl);
      if (GitCommandLab.initFromMulti) GitCommandLab.initFromMulti(this.stepContentEl);
    }

    this._renderStepControls(index);
    this._clearStudentTestPanel();
    this._updatePreviewTestButton();

    var self = this;

    var hasSetup = firstVisit && step.setup_commands && step.setup_commands.length > 0;
    var hasPostFileload = firstVisit && (
      (this.postFileloadSetupCommands && this.postFileloadSetupCommands.length > 0) ||
      (step.post_fileload_setup && step.post_fileload_setup.length > 0)
    );
    var preparingTerminal = (hasSetup || hasPostFileload) &&
      !self._isBackgroundSyncPaused() &&
      (this.config.backend === 'v86' || this.config.backend === 'webcontainer');
    if (preparingTerminal) {
      self._terminalSetupInProgress = true;
      self._showTerminalLoading('Preparing step\u2026');
    }

    // Close any open files that aren't part of this step. The underlying VM
    // filesystem is untouched, so terminal commands (`cat`, etc.) can still
    // read those files.
    this._closeNonStepFiles(step);

    const draftProgress = this._draftProgress();
    if (this.shellCommandEl) this._restoreShellCommand(step, draftProgress);
    const savedOverrides = this._draftsForStep(draftProgress, index);
    const smalltalkProgress = draftProgress.smalltalk_workspace;

    var stepFileSyncs = [];
    if (step.files && this.config.backend !== 'smalltalk') {
      var autoSaveSuppressedBeforeFileLoad = self._suppressAutoSave;
      self._suppressAutoSave = true;
      step.files.forEach(function (f) {
        const previousFile = previousStep && (previousStep.files || []).find(file => file.path === f.path);
        if (!self.editorModels[f.path] || f.reseed || (previousFile && previousFile.reseed)) {
          const override = savedOverrides[f.path];
          const content = override && typeof override.content === 'string'
            ? override.content : f.content;
          self.openFile(f.path, content, f.language, f);
          stepFileSyncs.push(Promise.resolve(self._syncFileToBackend(f.path)));
          self._originalContent[f.path] = f.content || '';
        }
      });
      self._suppressAutoSave = autoSaveSuppressedBeforeFileLoad;
    }
    if (step.open_file && this.config.backend !== 'smalltalk') { self._setActiveFile(step.open_file); self._renderTabs(); }
    if (this.config.backend === 'c4') this._loadC4Step(index);
    // With the Files tree, the step's open file starts as an open tab; tabs
    // the learner opened in earlier steps stay open if the file remains.
    if (this._openTabs && this.activeFileName) {
      this._openTabs.add(this.activeFileName);
      this._renderTabs();
    }
    // A file kept open from the previous step takes this step's read-only flag.
    this._applyFileReadOnly(this.editor, this._leftActiveFile || this.activeFileName);
    if (this.editor2) this._applyFileReadOnly(this.editor2, this._rightActiveFile);
    if (self._compilerSourceEditor) {
      const sourcePath = (step.compiler_files && step.compiler_files.source) || 'source.txt';
      const source = self.editorModels[sourcePath];
      if (source) self._compilerSourceEditor.activate(source.model);
      const outputTitle = self.root.querySelector('.tvm-output-header > span');
      if (outputTitle) outputTitle.textContent = step.compiler_focus === 'tokens' ? 'Tokens' : 'Syntax trees';
    }

    // Broadcast step change to any open popups (instructions popup updates content,
    // tab popups detect orphaned files via fileList).
    self._broadcastStepState();

    // File writes define the first phase of step readiness. Setup commands may
    // read those files, so every later preparation phase is chained after this
    // barrier rather than being launched independently.
    var stepReadyPromise = Promise.all(stepFileSyncs.concat([instructionLabsReady, diagramChallengesReady, designReviewsReady]));
    if (self._smalltalkAdapter) {
      self._invalidateSmalltalkCredit();
      stepReadyPromise = stepReadyPromise.then(function () {
        self._disposeSmalltalkViews();
        return self._smalltalkAdapter.loadStep(step, { progress: smalltalkProgress, legacyFiles: savedOverrides });
      }).then(function (workspace) { return self._mountSmalltalkViews(workspace, step); });
    }
    if (!self._isBackgroundSyncPaused()) {
      stepReadyPromise = stepReadyPromise.then(function () {
        return self._updateUserCmdListener(step);
      });
    }

    var visibleFilesRefreshScheduled = false;
    if (self._isBackgroundSyncPaused()) {
      visibleFilesRefreshScheduled = true;
    } else if ((hasSetup || hasPostFileload) &&
        (this.config.backend === 'v86' || this.config.backend === 'webcontainer')) {
      visibleFilesRefreshScheduled = true;
      // Run all setup_commands silently in a single shell invocation. The
      // terminal is covered by a scoped overlay during the run; instructions
      // and the git-graph panel stay interactive. Bash skips this line at
      // history-insert time because _runSilent appends a "#__SIL_<id>"
      // marker that matches the boot-time HISTIGNORE pattern.
      if (hasSetup) {
        if (this.config.backend === 'webcontainer') {
          stepReadyPromise = stepReadyPromise.then(function () {
            return self._runWebContainerCommands(step.setup_commands, {
              label: 'WebContainer step setup',
            });
          });
        } else {
          var setupBatch = tutorialShellBatch(step.setup_commands.map(function (c) { return String(c).trim(); }));
          stepReadyPromise = stepReadyPromise.then(function () { return self._runSilent(setupBatch); });
        }
      }
      // Cache the clean "entry state" BEFORE post_fileload_setup runs, so the
      // snapshot represents the post-setup_commands baseline (no `bash
      // ../reproduce.sh` baked in). Fast-path resets restore this baseline and
      // re-run reproduce.sh on top \u2014 that's what makes "clear reproduce.sh +
      // Reset" a true full restart and "delete a line + Reset" a real undo.
      stepReadyPromise = stepReadyPromise.then(function () {
        var cachePromise = Promise.resolve();
        if (self._canCacheLiveStepEntrySnapshot(index)) {
          cachePromise = self._saveStepEntrySnapshot(index, { persist: false });
        }
        return cachePromise;
      });
      // post_fileload_setup runs AFTER the snapshot. For git-playground this
      // is where `bash build-git.sh` replays the just-synced script on top of
      // the freshly-booted VM for the user's view.
      if (hasPostFileload) {
        stepReadyPromise = stepReadyPromise.then(function () { return self._runPostFileloadSetup(step); });
      }
      stepReadyPromise = stepReadyPromise.then(function () {
        return self._refreshStepVisibleFiles(step, { includeStepFiles: false });
      }).then(function () {
        return self._runStepDir(step);
      }).then(function () {
        self._refreshGitGraph && self._refreshGitGraph();
      });
    } else if (firstVisit && step.setup_commands && step.setup_commands.length > 0) {
      visibleFilesRefreshScheduled = true;
      stepReadyPromise = stepReadyPromise.then(function () {
        return self._runStepWorkerSetupCommands(step);
      }).then(function () {
        return self._refreshStepVisibleFiles(step, { includeStepFiles: false });
      });
    }
    if (!visibleFilesRefreshScheduled) {
      stepReadyPromise = stepReadyPromise.then(function () {
        return self._refreshStepVisibleFiles(step, { includeStepFiles: false });
      });
    }

    if (this.config.backend === 'v86' && !this._isBackgroundSyncPaused()) {
      this._startFileWatch(2000);
      this._startGuestClockSync(2000);
    }

    // step_dir: cd to the configured directory if not already there.
    // Runs visibly in the terminal so the user sees their prompt land in the
    // right place. Skipped when setup_commands already handled the cd above,
    // and skipped when the terminal is paused (background sync / snapshot replay).
    if (step.step_dir && !self._isBackgroundSyncPaused() &&
        (this.config.backend === 'v86' || this.config.backend === 'webcontainer') &&
        !(hasSetup || hasPostFileload)) {
      stepReadyPromise = stepReadyPromise.then(function () {
        return self._runStepDir(step);
      });
    }

    // Configure args and filter visibility
    if (this.config.backend === 'pyodide') {
      var argsInp = this.root.querySelector('.tvm-args-input');
      var argsLbl = this.root.querySelector('.tvm-args-label');
      var filterSel = this.root.querySelector('.tvm-stream-filter');
      if (argsInp) {
        argsInp.style.display = step.has_args ? 'inline-block' : 'none';
        argsInp.value = '';
      }
      if (argsLbl) {
        argsLbl.style.display = step.has_args ? 'inline-block' : 'none';
      }
      if (filterSel) {
        filterSel.style.display = step.has_stderr ? 'inline-block' : 'none';
        filterSel.value = 'all';
        var c = this.root.querySelector('.tvm-output-container');
        if (c) c.classList.remove('tvm-filter-stdout-only', 'tvm-filter-stderr-only');
      }
    }

    // Same args input plumbing for the webcontainer Node backend so a step can
    // expose a Run-button argv field (e.g. `node main.js 124 1 90093 9193`).
    // The browser-sandbox fallback (when WebContainer can't boot) gets the
    // same wiring so the lecture still looks the same — argv is parsed and
    // injected into `process.argv` by the browser Worker shim.
    if (this.config.backend === 'webcontainer' || this.config.backend === 'browser') {
      var wcArgsInp = this.root.querySelector('.tvm-args-input');
      var wcArgsLbl = this.root.querySelector('.tvm-args-label');
      if (wcArgsInp) {
        wcArgsInp.style.display = step.has_args ? 'inline-block' : 'none';
        wcArgsInp.value = step.default_args || '';
        wcArgsInp.placeholder = step.args_placeholder || 'Program args...';
        wcArgsInp.setAttribute('data-original-title', step.args_title || 'Command-line arguments (process.argv)');
        wcArgsInp.removeAttribute('title');
        wcArgsInp.setAttribute('aria-label', wcArgsInp.getAttribute('data-original-title'));
      }
      if (wcArgsLbl) {
        wcArgsLbl.style.display = step.has_args ? 'inline-block' : 'none';
        wcArgsLbl.textContent = step.args_label || 'argv:';
      }
    }

    // Show / hide the inline Test button (next to Run) whenever a step
    // declares `test_file:`. Lectures with run_file + test_file get both
    // buttons; everything else hides it.
    var testRunBtn = this.root.querySelector('.tvm-test-run-btn');
    if (testRunBtn) {
      testRunBtn.style.display = step.test_file ? 'inline-block' : 'none';
      testRunBtn.disabled = false;
      testRunBtn.textContent = '✓ Test';
      testRunBtn.setAttribute(
        'data-original-title',
        step.test_file ? 'Run ' + step.test_file : 'Run the test file'
      );
      testRunBtn.removeAttribute('title');
    }

    // Clear output panel between steps
    if (this.config.backend === 'pyodide' || this.config.backend === 'browser' || this.config.backend === 'webcontainer' || this.config.backend === 'prolog' || this.config.backend === 'java' || this.config.backend === 'cpp' || this.config.backend === 'haskell' || this.config.backend === 'compiler' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'c4' || this.config.backend === 'shell-pipeline') this._clearOutput();
    // Rebuild React preview when a new step is loaded
    if (this.config.backend === 'react') {
      this._rebuildReactPreview();
    }

    // Configure HTTP client visibility (persistent sidebar panel)
    if (this._httpViewEl) {
      this._httpViewEl.style.display = step.http_client ? 'flex' : 'none';
      if (this._httpSplitterEl) {
        this._httpSplitterEl.style.display = step.http_client ? 'block' : 'none';
      }
      if (step.http_client) {
        var showBody = step.http_show_body !== false;
        if (showBody) this._initHttpBodyEditor();
        if (this._httpBodyHeaderEl) this._httpBodyHeaderEl.style.display = showBody ? '' : 'none';
        if (this._httpBodyContainerEl) this._httpBodyContainerEl.style.display = showBody ? '' : 'none';
        // Pre-fill URL and method if specified in the step
        if (this._httpUrlEl) this._httpUrlEl.value = step.http_url || 'http://localhost:3000/';
        if (this._httpMethodEl) this._httpMethodEl.value = step.http_method || 'GET';
      }
    }

    // Per-step UML class layout override (falls back to global setting)
    if (step.uml_class_layout) {
      this._umlClassLayoutPreference = step.uml_class_layout;
    } else {
      this._umlClassLayoutPreference = this._umlClassLayoutDefault;
    }

    // Per-step UML hide flags (e.g. ['visibility', 'multiplicity'])
    this._umlHideFlags = step.uml_hide || [];

    // Update UML watched files for this step
    if (this._umlDiagramEnabled) {
      if (step.uml_files && step.uml_files.length > 0) {
        this._umlWatchedFiles = step.uml_files.slice();
      } else if (step.files) {
        // Fallback: derive from step's source files that UML inference supports.
        this._umlWatchedFiles = step.files
          .filter(function (f) { return f.path && /\.(py|js|jsx|ts|tsx|java)$/.test(f.path); })
          .map(function (f) { return f.path; });
      } else {
        this._umlWatchedFiles = [];
      }
      this._umlLastDiagrams = null;
      this._umlAnalysisRequestId++;  // invalidate any in-flight analysis from the previous step
      this._umlRenderRequestId++;    // and any in-flight render
      this._renderTabs();  // Update tab bar to show/hide UML tab
    }

    // Switch view between editor, git graph, or UML diagram based on step config.
    // If the step explicitly sets `view:`, auto-switch + update toggle.
    // If not, keep whichever view the user was on (manual toggle persists).
    var shouldShowUml = (step.view === 'uml_diagram' && this._umlDiagramEnabled) ||
      (this._umlDefaultView && this._umlDiagramEnabled && this._umlWatchedFiles.length > 0 && !step.view);
    if (shouldShowUml) {
      this._umlViewActive = true;
      this._showDiagramHideEditor();
      this._refreshUMLDiagram();
      this._renderTabs();
    } else if (step.view) {
      this._umlViewActive = false;
      this._showEditorHideDiagram();
      this._setView(step.view);
    } else if (this._umlDefaultView && this._umlDiagramEnabled && this._umlWatchedFiles.length === 0) {
      // Step has no UML files — fall back to output
      this._umlViewActive = false;
      this._showEditorHideDiagram();
    } else if (this._umlViewActive && this._umlDiagramEnabled) {
      // UML view persists across steps — refresh with new watched files
      this._refreshUMLDiagram();
    }

    // Commit navigation only after the complete readiness barrier succeeds.
    // Until then autosave stays suppressed and the step remains unvisited, so
    // retrying a failed first visit re-runs its setup commands.
    var activeStepReady = stepReadyPromise.then(function () {
      if (requestId && requestId !== self._latestStepLoadRequestId) {
        self._suppressAutoSave = autoSaveSuppressedBeforeStepLoad;
        return false;
      }
      self._stepsVisited.add(index);
      self._updateStepHash(index);
      self._suppressAutoSave = autoSaveSuppressedBeforeStepLoad;
      if (self._javaSession) self._javaSession.changed();
      self._flushPendingUMLRefresh();
      if (self.autoSaveEnabled && !self._suppressAutoSave) self._autoSaveProgress();
      self._startTimedPractice(index);
      if (self.llmAddon) self.llmAddon.setStep();
      // Page scripts such as Read Aloud observe navigation through the event
      // the UML tutorial editor also dispatches.
      document.dispatchEvent(new CustomEvent('tvm:stepchange', { detail: { stepIndex: index } }));
      return true;
    }, function (error) {
      self._suppressAutoSave = autoSaveSuppressedBeforeStepLoad;
      throw error;
    });
    this._stepSetupPromise = activeStepReady;
    var clearStepReady = function () {
      if (preparingTerminal) {
        self._terminalSetupInProgress = false;
        self._hideTerminalLoading();
      }
      if (self._stepSetupPromise === activeStepReady) self._stepSetupPromise = null;
    };
    activeStepReady.then(clearStepReady, clearStepReady);

    return activeStepReady;
  };

  // Update the URL hash to the current step's key (or clear it for step 0 without a key)
  TutorialCode.prototype._updateStepHash = function (index) {
    var step = this.steps[index];
    var hash = (step && step.key) ? '#' + encodeURIComponent(step.key) : '';
    if (window.location.hash !== hash) {
      history.replaceState(null, '', hash || window.location.pathname + window.location.search);
    }
  };

  // Resolve a URL hash to a step index. Returns -1 if no match.
  TutorialCode.prototype._resolveStepFromHash = function () {
    var hash = window.location.hash;
    if (!hash || hash.length < 2) return -1;
    var key = decodeURIComponent(hash.substring(1));
    for (var i = 0; i < this.steps.length; i++) {
      if (this.steps[i].key === key) return i;
    }
    return -1;
  };

  TutorialCode.prototype._renderStepNav = function () {
    var self = this;
    this.stepNavEl.innerHTML = '';

    // Communicate progress at every step without stealing focus.
    var totalSteps = this.steps.length;
    var currentStepNumber = this.currentStep + 1;

    var statusEl = document.createElement('output');
    statusEl.className = 'tvm-step-status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');
    statusEl.textContent = 'Step ' + currentStepNumber + ' of ' + totalSteps;
    this.stepNavEl.appendChild(statusEl);

    this.steps.forEach(function (step, i) {
      var btn = document.createElement('button');
      var unlocked = self.instructorMode || self._stepsUnlocked.has(i);
      var completed = self._timedPracticeStepSolved(i);
      btn.className = 'tvm-step-btn' + (i === self.currentStep ? ' active' : '') + (unlocked ? '' : ' locked') +
        (completed ? ' done' : '');
      btn.textContent = i + 1;
      var srLabel = unlocked
        ? 'Step ' + (i + 1) + ': ' + step.title + (completed ? ' (completed)' : '')
        : 'Step ' + (i + 1) + ': ' + step.title + ' (locked, complete the previous step to unlock)';
      btn.setAttribute('data-original-title', unlocked ? step.title : step.title + ' (locked)');
      btn.removeAttribute('title');
      btn.setAttribute('aria-label', srLabel);
      if (i === self.currentStep) btn.setAttribute('aria-current', 'step');
      if (unlocked) {
        btn.addEventListener('click', function () { self.loadStep(i); });
      } else {
        btn.disabled = true;
      }
      self.stepNavEl.appendChild(btn);
    });
    this._renderCurrentStepTitle();
  };

  /** "Event Consumers · about 12 minutes" beside the step buttons. */
  TutorialCode.prototype._renderCurrentStepTitle = function () {
    var el = this.stepNavCurrentEl;
    var step = this.steps[this.currentStep];
    if (!el) return;
    el.hidden = !step;
    if (!step) return;
    el.innerHTML = this._renderInlineMarkdown(step.title || '');
    var minutes = Math.round(Number(step.estimated_minutes));
    if (minutes > 0) {
      el.appendChild(document.createTextNode(' \u00b7 about ' + minutes + (minutes === 1 ? ' minute' : ' minutes')));
    }
  };

  // ---------------------------------------------------------------------------
  // Step Controls
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._renderStepControls = function (index) {
    var self = this;
    var step = this.steps[index];
    var nextLocked = this._isNextStepLocked(index);

    var html = '';
    html += index > 0
      ? '<button class="tvm-btn tvm-btn-prev" data-original-title="Previous step">\u2190 Previous</button>'
      : '<span></span>';
    html += this._stepHasTests(step)
      ? this._buildTestButtonHTML(index)
      : '<span></span>';
    var hasQuiz = this._stepHasQuiz(step);
    var hasNextStep = index < this.steps.length - 1;
    var showNext = hasNextStep || hasQuiz;
    // The reason shows only while Next is disabled (CSS), so callers that
    // toggle next.disabled later keep it in sync.
    html += showNext
      ? '<span class="tvm-next-group"><span class="tvm-next-lock-reason">' + this._nextLockedLabel(index) + '</span>' +
        '<button class="tvm-btn tvm-btn-next"' + (nextLocked ? ' disabled data-original-title="' + this._nextLockedLabel(index) + '"' : ' data-original-title="Next step"') + '>Next \u2192</button></span>'
      : '<span></span>';

    this.stepControlsEl.innerHTML = html;

    var prev = this.stepControlsEl.querySelector('.tvm-btn-prev');
    var next = this.stepControlsEl.querySelector('.tvm-btn-next');
    if (prev) prev.addEventListener('click', function () { self.loadStep(index - 1); });
    if (next) next.addEventListener('click', function () {
      if (!next.disabled) self._requestNextStep(index);
    });
    this._wireTestButtons(this.stepControlsEl);
    this._ensureCooldownTicker(index);
  };

  // ---------------------------------------------------------------------------
  // Test cooldown helpers
  //
  // When `cooldown_seconds` is set in the tutorial YAML, every "Test My Work"
  // run starts a per-step cooldown. While it's active the visible Test button
  // is replaced by a disabled timer-icon button counting down, plus a
  // secondary "I'm sure" button that re-runs the tests silently \u2014 the result
  // panel does not update, but a passing run still unlocks the next step.
  // The cooldown end time persists in localStorage so reloading can't bypass
  // the wait. Both this layout and the popout instructions panel share the
  // same button HTML and behavior.
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._cooldownEnabled = function () {
    return !!(this._testCooldownSeconds && this._testCooldownSeconds > 0);
  };

  TutorialCode.prototype._loadCooldownMap = function () {
    if (!this._cooldownEnabled()) return {};
    try {
      var raw = localStorage.getItem(this._testCooldownStorageKey);
      var parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== 'object') return {};
      // Self-pruning load: drop any entry whose end timestamp is already in
      // the past. Without this, closing the tab before a cooldown expires
      // would leave the entry around forever, since the ticker that normally
      // calls _clearTestCooldown can only run while the page is open.
      var now = Date.now();
      var clean = {};
      var pruned = false;
      for (var k in parsed) {
        if (parsed.hasOwnProperty(k) && parsed[k] > now) clean[k] = parsed[k];
        else if (parsed.hasOwnProperty(k)) pruned = true;
      }
      if (pruned) this._saveCooldownMap(clean);
      return clean;
    } catch (e) { return {}; }
  };

  TutorialCode.prototype._saveCooldownMap = function (map) {
    if (!this._cooldownEnabled()) return;
    try {
      var hasAny = false;
      for (var k in map) { if (map.hasOwnProperty(k)) { hasAny = true; break; } }
      if (!hasAny) localStorage.removeItem(this._testCooldownStorageKey);
      else localStorage.setItem(this._testCooldownStorageKey, JSON.stringify(map));
    } catch (e) { /* quota / private mode \u2014 ignore */ }
  };

  TutorialCode.prototype._cooldownRemaining = function (index) {
    if (!this._cooldownEnabled()) return 0;
    var map = this._loadCooldownMap();
    var endsAt = map[index];
    if (!endsAt) return 0;
    var remaining = Math.ceil((endsAt - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  };

  TutorialCode.prototype._startTestCooldown = function (index) {
    if (!this._cooldownEnabled()) return;
    var map = this._loadCooldownMap();
    map[index] = Date.now() + this._testCooldownSeconds * 1000;
    this._saveCooldownMap(map);
    this._refreshTestButton(index);
    this._ensureCooldownTicker(index);
    if (this._popoutManager) this._broadcastNavState();
  };

  TutorialCode.prototype._clearTestCooldown = function (index) {
    if (!this._cooldownEnabled()) return;
    var map = this._loadCooldownMap();
    if (map[index]) {
      delete map[index];
      this._saveCooldownMap(map);
    }
  };

  TutorialCode.prototype._formatCooldown = function (seconds) {
    var s = Math.max(0, Math.floor(seconds));
    var m = Math.floor(s / 60);
    var rem = s % 60;
    return m + ':' + (rem < 10 ? '0' : '') + rem;
  };

  TutorialCode.prototype._buildTestButtonHTML = function (index) {
    if (this._testRunInFlight || this._studentPlaywrightRun) {
      return '<button class="tvm-btn tvm-btn-test" disabled data-original-title="Wait for the current test run to finish">\u23f3 Running tests\u2026</button>';
    }
    var controls = this._testControlsHTML(index);
    // A C4 after-submit step puts Submit for review in front, and holds these back until it has run.
    var c4Controls = this.config.backend === 'c4' ? this._c4TestControlsHTML(index, controls) : null;
    if (c4Controls) return c4Controls;
    return controls.length === 1 ? controls[0] : '<span class="tvm-test-btn-group">' + controls.join('') + '</span>';
  };

  // The Test My Work button, or during a cooldown the waiting button and the
  // "I'm sure" button: one HTML string per button.
  TutorialCode.prototype._testControlsHTML = function (index) {
    var remaining = this._cooldownRemaining(index);
    if (remaining <= 0) {
      return ['<button class="tvm-btn tvm-btn-test" data-original-title="Run the tests for this step">\u2713 Test My Work</button>'];
    }
    var label = '\u23f1 Test My Work (' + this._formatCooldown(remaining) + ')';
    var aria = 'Test My Work locked, ' + remaining + ' second' + (remaining === 1 ? '' : 's') + ' remaining';
    return [
      '<button class="tvm-btn tvm-btn-test tvm-btn-test-cooldown" disabled aria-label="' + aria + '">' + label + '</button>',
      '<button class="tvm-btn tvm-btn-test-sure" data-original-title="Run tests now without seeing results \u2014 passes still unlock Next">I\u2019m sure</button>',
    ];
  };

  TutorialCode.prototype._wireTestButtons = function (containerEl) {
    if (!containerEl) return;
    var self = this;
    var test = containerEl.querySelector('.tvm-btn-test:not(.tvm-btn-test-cooldown)');
    if (test) {
      test.addEventListener('click', function () { self._runTests(); });
    }
    var sure = containerEl.querySelector('.tvm-btn-test-sure');
    if (sure) {
      sure.addEventListener('click', function () { self._runTests({ silent: true }); });
    }
    if (this.config.backend === 'c4') this._wireC4Review(containerEl);
  };

  TutorialCode.prototype._refreshTestButton = function (index) {
    if (index == null) index = this.currentStep;
    if (!this.stepControlsEl) return;
    var step = this.steps[index];
    if (!step || !this._stepHasTests(step)) return;
    var existing = this.stepControlsEl.querySelector('.tvm-btn-test, .tvm-test-btn-group');
    if (!existing) return;
    var wrapper = document.createElement('div');
    wrapper.innerHTML = this._buildTestButtonHTML(index);
    var replacement = wrapper.firstChild;
    existing.parentNode.replaceChild(replacement, existing);
    this._wireTestButtons(this.stepControlsEl);
  };

  TutorialCode.prototype._ensureCooldownTicker = function (index) {
    if (!this._cooldownEnabled()) return;
    if (this._testCooldownTimer) {
      clearInterval(this._testCooldownTimer);
      this._testCooldownTimer = null;
    }
    var self = this;
    if (this._cooldownRemaining(index) <= 0) return;
    this._testCooldownTimer = setInterval(function () {
      var remaining = self._cooldownRemaining(self.currentStep);
      var label = self.stepControlsEl && self.stepControlsEl.querySelector('.tvm-btn-test-cooldown');
      if (remaining <= 0) {
        clearInterval(self._testCooldownTimer);
        self._testCooldownTimer = null;
        self._clearTestCooldown(self.currentStep);
        self._refreshTestButton(self.currentStep);
        if (self._popoutManager) self._broadcastNavState();
        return;
      }
      if (label) label.textContent = '\u23f1 Test My Work (' + self._formatCooldown(remaining) + ')';
      if (self._popoutManager) self._broadcastCooldownTick();
    }, 1000);
  };

  TutorialCode.prototype._broadcastCooldownTick = function () {
    if (!this._popoutManager) return;
    this._popoutManager._post('cooldown-tick', {
      stepIndex: this.currentStep,
      remaining: this._cooldownRemaining(this.currentStep),
    });
  };

  // ---------------------------------------------------------------------------
  // Quiz — engine lives in js/tutorial-quiz.js (SebookQuiz). Same module
  // drives the popup so quizzes work identically in both windows.
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._showStepQuiz = function (stepIndex) {
    var self = this;
    var step = this.steps[stepIndex];
    var quiz = step && step.quiz;
    if (!quiz || !quiz.questions || !quiz.questions.length) return;
    if (this.stepContentWrapEl) this.stepContentWrapEl.style.display = 'none';

    // Build HTML once and cache so the popup can be sent the *exact* same
    // shuffled rendering if the user clicked Next there.
    var isFinalQuiz = stepIndex === this.steps.length - 1;
    var html = window.SebookQuiz.buildHTML({
      stepIndex: stepIndex, quiz: quiz, isFinalQuiz: isFinalQuiz,
      allowSkip: !this.requireQuiz,
      deckId: 'tutorial-' + this.tutorialId + ':step-' + stepIndex,
      escapeHtml: this._escapeHtml.bind(this),
      renderMarkdown: this._renderMarkdown.bind(this),
    });
    html = this._autoAbbrHtml(html);
    this._lastQuizHTML = { stepIndex: stepIndex, html: html, minScore: quiz.min_score, isFinalQuiz: isFinalQuiz };

    if (this.quizPanelEl) {
      this.quizPanelEl.classList.remove('is-hidden');
      this.quizPanelEl.style.display = '';
      window.SebookQuiz.mount({
        hostEl: this.quizPanelEl,
        controlsEl: this.stepControlsEl,
        stepIndex: stepIndex,
        quizHTML: html,
        minScore: quiz.min_score !== undefined ? quiz.min_score : 0.8,
        isFinalQuiz: isFinalQuiz,
        allowSkip: !this.requireQuiz,
        onPass: function (idx) { self._completeQuiz(idx); },
        onSkip: function (idx) { self._skipQuiz(idx); },
      });
      this._initTooltips(this.quizPanelEl);
    }
    this.stepControlsEl.innerHTML =
      '<button class="tvm-btn tvm-btn-prev tvm-quiz-back" data-original-title="Back to step">\u2190 Back to Step</button>' +
      '<span class="tvm-quiz-status" role="status" aria-live="polite" aria-atomic="true">Question 1\u2009/\u2009' + quiz.questions.length + '</span>' +
      '<span></span>';
    var back = this.stepControlsEl.querySelector('.tvm-quiz-back');
    if (back) back.addEventListener('click', function () { self._hideStepQuiz(); });

    // Mirror the quiz to any open instructions popup so users can take it
    // in either window. Popup mounts SebookQuiz with the same HTML and
    // posts back 'quiz-passed' on completion (handled in main below).
    if (this._popoutManager && this._popoutManager.isAvailable()) {
      this._popoutManager._post('quiz-show', {
        stepIndex: stepIndex,
        quizHTML: html,
        minScore: quiz.min_score !== undefined ? quiz.min_score : 0.8,
        isFinalQuiz: isFinalQuiz,
        allowSkip: !this.requireQuiz,
      });
    }
  };

  TutorialCode.prototype._hideStepQuiz = function () {
    if (this.quizPanelEl) {
      this.quizPanelEl.classList.add('is-hidden');
      this.quizPanelEl.style.display = 'none';
    }
    if (this.stepContentWrapEl) this.stepContentWrapEl.style.display = '';
    this._renderStepControls(this.currentStep);
    if (this._popoutManager) this._popoutManager._post('quiz-hide');
  };

  // Apply the side effects of a passed quiz, regardless of which window the
  // user took it in. Called from main's onPass hook AND from the
  // BroadcastChannel quiz-passed handler when the popup completes one.
  TutorialCode.prototype._completeQuiz = function (stepIndex) {
    if (stepIndex !== this.currentStep) return;
    this._quizPassed.add(stepIndex);
    this._markTimedPracticeCompleteIfSolved(stepIndex);
    this._advanceAfterQuiz(stepIndex);
  };

  TutorialCode.prototype._skipQuiz = function (stepIndex) {
    if (this.requireQuiz || stepIndex !== this.currentStep) return;
    this._advanceAfterQuiz(stepIndex);
  };

  // Navigation is independent of evidence that a knowledge check was passed.
  TutorialCode.prototype._advanceAfterQuiz = function (stepIndex) {
    var hasNextStep = stepIndex + 1 < this.steps.length;
    if (hasNextStep) this._stepsUnlocked.add(stepIndex + 1);
    if (this.autoSaveEnabled) this._autoSaveProgress();
    if (hasNextStep) {
      if (this.quizPanelEl && this.quizPanelEl.style.display !== 'none') this._hideStepQuiz();
      this.loadStep(stepIndex + 1);
    } else if (!this.requireQuiz) {
      window.SebookQuiz.showReviewFinished(this.quizPanelEl, this.stepControlsEl);
      if (this._popoutManager) this._popoutManager._post('quiz-review-finished');
    }
  };

  // Legacy aliases — keep the old method names as thin wrappers so any
  // external caller (or future me grepping) still resolves.
  TutorialCode.prototype._shuffleArray = function (arr) {
    return window.SebookQuiz.shuffle(arr);
  };
  TutorialCode.prototype._buildQuizHTML = function (stepIndex, quiz) {
    return this._autoAbbrHtml(window.SebookQuiz.buildHTML({
      stepIndex: stepIndex, quiz: quiz,
      deckId: 'tutorial-' + this.tutorialId + ':step-' + stepIndex,
      escapeHtml: this._escapeHtml.bind(this),
      renderMarkdown: this._renderMarkdown.bind(this),
    }));
  };

  // ---------------------------------------------------------------------------
  // Markdown + HTML utilities
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._stepInstructionsHTML = function (step) {
    if (!step) return '';
    var html = this._renderSummaryInlineMarkdown(step.instructionsHTML || this._renderMarkdown(step.instructions || ''));
    if (this._progressMigrationNotice) {
      html = '<p role="status" aria-label="Saved progress update">' +
        this._escapeHtml(this._progressMigrationNotice) + '</p>' + html;
    }
    return this._autoAbbrHtml(html);
  };

  TutorialCode.prototype._renderMarkdown = function (text) {
    if (!text) return '';
    return window.marked ? window.marked.parse(text)
      : text.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n\n/g, '<br><br>');
  };

  TutorialCode.prototype._renderInlineMarkdown = function (text) {
    if (window.SebookInlineMarkdown && typeof window.SebookInlineMarkdown.render === 'function') {
      return window.SebookInlineMarkdown.render(text || '');
    }
    return this._escapeHtml(text || '');
  };

  TutorialCode.prototype._renderSummaryInlineMarkdown = function (html) {
    if (!html || html.indexOf('<summary') === -1 ||
        !window.SebookInlineMarkdown ||
        typeof window.SebookInlineMarkdown.renderSummaries !== 'function') {
      return html || '';
    }
    var wrapper = document.createElement('div');
    wrapper.innerHTML = html;
    window.SebookInlineMarkdown.renderSummaries(wrapper);
    return wrapper.innerHTML;
  };

  // Convert ```mermaid fences embedded in instruction markdown into rendered SVG.
  // Delegates to SebookMermaid (js/mermaid-theme.js), which centralizes the
  // theme + renderer used across every page that displays mermaid.
  TutorialCode.prototype._renderInlineMermaid = function (rootEl) {
    if (window.SebookMermaid && window.SebookMermaid.render) {
      window.SebookMermaid.render(rootEl);
    }
  };

  TutorialCode.prototype._autoAbbrHtml = function (html) {
    if (!html) return '';
    var glossary = window.SEBookGlossaryAbbr || [];
    if (!glossary.length) return html;

    if (!this._autoAbbrMatcher) this._autoAbbrMatcher = this._buildAutoAbbrMatcher(glossary);
    var matcher = this._autoAbbrMatcher;
    if (!matcher || !matcher.regex) return html;

    var skipTags = {
      a: true, abbr: true, button: true, code: true, kbd: true, option: true,
      pre: true, samp: true, script: true, select: true, style: true,
      svg: true, textarea: true,
      h1: true, h2: true, h3: true, h4: true, h5: true, h6: true,
    };
    var voidTags = {
      area: true, base: true, br: true, col: true, embed: true, hr: true,
      img: true, input: true, link: true, meta: true, param: true,
      source: true, track: true, wbr: true,
    };
    var skipStack = [];

    function openingName(tag) {
      if (/^<\s*(?:\/|!|\?)/.test(tag)) return null;
      var match = tag.match(/^<\s*([A-Za-z][\w:-]*)/);
      return match ? match[1].toLowerCase() : null;
    }
    function closingName(tag) {
      var match = tag.match(/^<\s*\/\s*([A-Za-z][\w:-]*)/);
      return match ? match[1].toLowerCase() : null;
    }
    function isVoid(name, tag) {
      return !!voidTags[name] || /\/\s*>$/.test(tag);
    }
    function startsSkip(name, tag) {
      return !!skipTags[name] ||
        /\bid\s*=\s*(['"])references\1/i.test(tag) ||
        /\bclass\s*=\s*(['"])[^'"]*\bbibliography\b/i.test(tag);
    }
    function escapeAttr(value) {
      var div = document.createElement('div');
      div.textContent = value == null ? '' : String(value);
      return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function replaceText(text) {
      return text.replace(matcher.regex, function (_, prefix, word) {
        var entry = matcher.forms[word];
        if (!entry) return prefix + word;
        return prefix + '<abbr title="' +
          escapeAttr(entry.definition) + '" data-no-tooltip="true">' + word + '</abbr>';
      });
    }

    return String(html).split(/(<[^>]+>)/g).map(function (token) {
      if (token.charAt(0) !== '<') {
        return skipStack.length ? token : replaceText(token);
      }

      var closing = closingName(token);
      if (closing) {
        if (skipStack[skipStack.length - 1] === closing) skipStack.pop();
        return token;
      }

      var name = openingName(token);
      if (!name || isVoid(name, token)) return token;
      if (skipStack.length) skipStack.push(name);
      else if (startsSkip(name, token)) skipStack.push(name);
      return token;
    }).join('');
  };

  TutorialCode.prototype._buildAutoAbbrMatcher = function (glossary) {
    var forms = {};
    function escapeRegex(value) {
      return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    glossary.forEach(function (entry) {
      if (!entry || !entry.term || !entry.definition) return;
      var term = String(entry.term);
      forms[term] = entry;
      if (!/[sS]$/.test(term)) forms[term + 's'] = entry;
    });

    var alternatives = Object.keys(forms).sort(function (a, b) {
      return b.length - a.length || a.localeCompare(b);
    }).map(escapeRegex);

    if (!alternatives.length) return null;
    return {
      forms: forms,
      regex: new RegExp('(^|[^A-Za-z0-9_])(' + alternatives.join('|') + ')(?=$|[^A-Za-z0-9_])', 'g'),
    };
  };

  TutorialCode.prototype._initTooltips = function (rootEl) {
    if (!rootEl || !window.jQuery || !jQuery.fn || !jQuery.fn.tooltip) return;
    var $triggers = jQuery(rootEl).find('[data-toggle="tooltip"], [data-original-title], [data-tooltip], [title]:not([data-no-tooltip]):not(iframe)');
    if (!$triggers.length) return;
    $triggers.each(function () {
      var $trigger = jQuery(this);
      var nativeTitle = $trigger.attr('title');
      if (nativeTitle && !$trigger.attr('data-original-title')) {
        $trigger.attr('data-original-title', nativeTitle);
      }
      $trigger.removeAttr('title');
    });

    $triggers.tooltip({
      trigger: 'manual',
      delay: 0,
      container: 'body',
      viewport: { selector: 'body', padding: 8 },
      placement: function (_tip, element) {
        var rect = element.getBoundingClientRect();
        return rect.top < 80 ? 'bottom' : 'auto top';
      },
    });

    function getTip($trigger) {
      var data = $trigger.data('bs.tooltip');
      if (data && data.$tip) return data.$tip;
      var id = $trigger.attr('aria-describedby');
      return id ? jQuery('#' + id) : jQuery();
    }

    function clearTimer($trigger, key) {
      var timer = $trigger.data(key);
      if (timer) {
        window.clearTimeout(timer);
        $trigger.removeData(key);
      }
    }

    // :focus-visible isolates genuine keyboard focus. Plain :focus also
    // matches buttons that received focus from a mouse click — those buttons
    // keep :focus after the cursor moves away, which would otherwise pin the
    // tooltip open until the user clicked somewhere else.
    function hasKeyboardFocus($trigger) {
      try { return $trigger.is(':focus-visible'); }
      catch (e) { return false; }
    }

    function scheduleHide($trigger) {
      clearTimer($trigger, 'a11yTooltipHideTimer');
      var timer = window.setTimeout(function () {
        $trigger.removeData('a11yTooltipHideTimer');
        var $tip = getTip($trigger);
        if ($trigger.is(':hover') || hasKeyboardFocus($trigger) || ($tip.length && $tip.is(':hover'))) {
          scheduleHide($trigger);
          return;
        }
        $trigger.tooltip('hide');
      }, 150);
      $trigger.data('a11yTooltipHideTimer', timer);
    }

    function showTooltip(trigger) {
      var $trigger = jQuery(trigger);
      clearTimer($trigger, 'a11yTooltipHideTimer');
      clearTimer($trigger, 'a11yTooltipShowTimer');
      var tooltip = $trigger.data('bs.tooltip');
      if (tooltip) {
        var fullscreen = document.fullscreenElement;
        tooltip.options.container = fullscreen && fullscreen.contains(trigger) ? fullscreen : document.body;
      }
      $trigger.tooltip('show');
      window.setTimeout(function () {
        getTip($trigger)
          .off('.a11yTooltipHover')
          .on('mouseenter.a11yTooltipHover', function () {
            clearTimer($trigger, 'a11yTooltipHideTimer');
          })
          .on('mouseleave.a11yTooltipHover', function () {
            scheduleHide($trigger);
          });
      }, 0);
    }

    // Step content often has dense inline affordances; require a deliberate
    // one-second hover before opening a tooltip, but keep keyboard focus instant.
    var HOVER_SHOW_DELAY = 1000;
    function scheduleShow(trigger) {
      var $trigger = jQuery(trigger);
      clearTimer($trigger, 'a11yTooltipShowTimer');
      var timer = window.setTimeout(function () {
        $trigger.removeData('a11yTooltipShowTimer');
        if ($trigger.is(':hover')) showTooltip(trigger);
      }, HOVER_SHOW_DELAY);
      $trigger.data('a11yTooltipShowTimer', timer);
    }

    $triggers
      .off('.a11yTooltip')
      .on('mouseenter.a11yTooltip', function () {
        scheduleShow(this);
      })
      .on('click.a11yTooltip', function () {
        if (!this.matches('button, [role="button"]')) return;
        var $trigger = jQuery(this);
        clearTimer($trigger, 'a11yTooltipShowTimer');
        clearTimer($trigger, 'a11yTooltipHideTimer');
        // Activation dismisses help before it can cover the next control.
        getTip($trigger).removeClass('fade');
        $trigger.tooltip('hide');
      })
      .on('focusin.a11yTooltip', function () {
        showTooltip(this);
      })
      .on('mouseleave.a11yTooltip', function () {
        var $trigger = jQuery(this);
        clearTimer($trigger, 'a11yTooltipShowTimer');
        scheduleHide($trigger);
      })
      .on('focusout.a11yTooltip', function () {
        var $trigger = jQuery(this);
        clearTimer($trigger, 'a11yTooltipShowTimer');
        clearTimer($trigger, 'a11yTooltipHideTimer');
        var $tip = getTip($trigger);
        if ($trigger.is(':hover') || ($tip.length && $tip.is(':hover'))) {
          scheduleHide($trigger);
          return;
        }
        // A departing focus tooltip must not cover the next keyboard stop.
        // Keep the hover grace period, but skip both it and the fade here.
        $tip.removeClass('fade');
        $trigger.tooltip('hide');
      });

    window.dismissAccessibleTooltips = function () {
      jQuery('[data-original-title]').each(function () {
        var $trigger = jQuery(this);
        clearTimer($trigger, 'a11yTooltipShowTimer');
        clearTimer($trigger, 'a11yTooltipHideTimer');
        var tooltip = $trigger.data('bs.tooltip');
        if (tooltip) {
          if (tooltip.$tip) tooltip.$tip.removeClass('fade');
          $trigger.tooltip('hide');
        }
      });
    };

    jQuery(document)
      .off('keydown.tutorialDynamicTooltips')
      .on('keydown.tutorialDynamicTooltips', function (event) {
        if (event.key === 'Escape' || event.keyCode === 27) {
          window.dismissAccessibleTooltips();
        }
      });
  };

  TutorialCode.prototype._escapeHtml = function (str) {
    var d = document.createElement('div'); d.textContent = str;
    return d.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  // ---------------------------------------------------------------------------
  // Test Runner — dispatches per backend
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._runTests = function (opts) {
    // Re-entrancy guard — a previous "I'm sure" run can fire again before its
    // results return. Without this guard, the second run can replace the
    // pending test buffer/state and produce ghost results in the panel.
    if (this._testRunInFlight || this._llmChecksInFlight || this._studentPlaywrightRun || this._destroyed) return;
    if ((this.config.backend === 'java' || this.config.backend === 'cpp' || this.config.backend === 'haskell' || this.config.backend === 'prolog' || this.config.backend === 'smalltalk' || this.config.backend === 'compiler' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'c4' || this.config.backend === 'shell-pipeline') && this._activeRunTransaction) return;
    if ((this.config.backend === 'java' || this.config.backend === 'compiler' || this.config.backend === 'tla' || this.config.backend === 'aadl' || this.config.backend === 'c4' || this.config.backend === 'shell-pipeline') && this._activeStepLoadRequest) return;
    if (this.config.backend === 'prolog' && (this._activeStepLoadRequest || this._workerRestartPromise || (this._debuggerCtl && this._debuggerCtl.session))) return;
    if (this.config.backend === 'c4' && this._c4RefuseGatedRun()) return;
    if (this._javaSession && this._debuggerCtl?.session) return;
    var stepIndex = this.currentStep;
    var step = this.steps[stepIndex];
    if (!step || !this._stepHasTests(step)) return;
    var self = this;
    if (this._mixedBackendMode) {
      var requestedBackend = this._stepRequestedBackend(step);
      if (this.config.backend !== this._effectiveBackend(requestedBackend)) {
        return this._ensureBackendReady(requestedBackend).then(function () {
          if (self.currentStep !== stepIndex) return;
          return self._runTests(opts);
        });
      }
    }
    var silent = !!(opts && opts.silent);
    // Refuse a non-silent run while cooldown is still active (the disabled
    // button can't be clicked, but a popout could still post 'request-run-tests').
    if (!silent && this._cooldownEnabled() && this._cooldownRemaining(stepIndex) > 0) return;
    var run = {
      id: ++this._testRunSequence,
      stepIndex: stepIndex,
      silent: silent,
      completed: false,
    };
    if (this.config.backend === 'shell-pipeline') run.shellPipelineRestoreTestFocus = document.activeElement === this.stepControlsEl.querySelector('.tvm-btn-test');
    this._activeTestRun = run;
    this._silentTestRun = silent;
    this._testRunInFlight = true;
    this._refreshTestButton(stepIndex);
    if (this._popoutManager && !silent) this._popoutManager.broadcastTestStarted();
    var backend = this.config.backend;
    if (backend === 'v86') this._runTestsV86(run);
    else if (backend === 'pyodide') this._runTestsPyodide(run);
    else if (backend === 'webcontainer') this._runTestsWebContainer(run);
    else if (backend === 'react') this._runTestsReact(run);
    else if (backend === 'browser') this._runTestsBrowser(run);
    else if (backend === 'sql') this._runTestsSQL(run);
    else if (backend === 'prolog') this._runTestsProlog(run);
    else if (backend === 'java') return this._javaSession.grade(run);
    else if (backend === 'cpp') this._runTestsCPP(run);
    else if (backend === 'haskell') this._runTestsHaskell(run);
    else if (backend === 'smalltalk') this._runTestsSmalltalk(run);
    else if (backend === 'compiler') this._runTestsCompiler(run);
    else if (backend === 'tla') this._runTestsTLA(run);
    else if (backend === 'aadl') this._runTestsAADL(run);
    else if (backend === 'c4') this._runTestsC4(run);
    else if (backend === 'shell-pipeline') this._runTestsShellPipeline(run);
    else {
      run.completed = true;
      this._activeTestRun = null;
      this._testRunInFlight = false;
      this._silentTestRun = false;
    }
  };

  // v86 test runner — marker-delimited output from the interactive shell.
  TutorialCode.prototype._runTestsV86 = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;

    // Disable the test button while a run is in-flight.  Without this,
    // rapid clicks each do _muteCount++ but only the last run's callbacks
    // survive (the rest are overwritten), so _muteCount never returns to
    // 0 and the terminal stays permanently muted. The "I'm sure" button is
    // also disabled so a student can't double-click it during cooldown.
    var testBtn = this.stepControlsEl && this.stepControlsEl.querySelector('.tvm-btn-test');
    var sureBtn = this.stepControlsEl && this.stepControlsEl.querySelector('.tvm-btn-test-sure');
    if (testBtn) testBtn.disabled = true;
    if (sureBtn) sureBtn.disabled = true;

    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');
    var parts = [];
    tests.forEach(function (t, i) {
      parts.push('( ' + t.command + ' ) 2>/dev/null; echo "__TRESULT_' + i + '_$?__"');
    });
    parts.push('echo "__T""DONE__"');
    this._testResults = new Array(tests.length).fill(null);
    this._testBuffer = '';
    this._testListening = true;
    this._muteCount++;
    this._testCallbacks = [
      function () { self._muteCount--; },
      function () { self._renderTestResults(tests, self._testResults, run); },
      // Cooldown re-renders the button group; only re-enable when not in cooldown.
      function () {
        if (sureBtn) sureBtn.disabled = false;
        if (testBtn && !self._cooldownEnabled()) testBtn.disabled = false;
      },
    ];
    var safetyTimer = setTimeout(function () {
      if (self._testListening) {
        self._testListening = false; self._testBuffer = ''; self._muteCount--;
        self._renderTestResults(tests, self._testResults, run);
        if (sureBtn) sureBtn.disabled = false;
        if (testBtn && !self._cooldownEnabled()) testBtn.disabled = false;
      }
    }, 15000);
    this._testCallbacks.push(function () { clearTimeout(safetyTimer); });
    this.sendCommand(' ' + parts.join('; '));
  };

  TutorialCode.prototype._parseTestOutput = function () {
    if (!this._testBuffer.includes('__TDONE__')) return;
    var re = /__TRESULT_(\d+)_(\d+)__/g, match;
    while ((match = re.exec(this._testBuffer)) !== null) {
      var idx = parseInt(match[1], 10), code = parseInt(match[2], 10);
      if (idx < this._testResults.length) this._testResults[idx] = (code === 0);
    }
    this._testListening = false; this._testBuffer = '';
    var cbs = this._testCallbacks.splice(0);

    // Stay muted until the shell prompt that follows __TDONE__ has been
    // consumed, then unmute.  This prevents the prompt from leaking an
    // extra line into the terminal.
    var self = this;
    var promptBuf = '';
    function waitForPrompt(byte) {
      promptBuf += String.fromCharCode(byte);
      if (promptBuf.includes('# ') || promptBuf.includes('$ ')) {
        self.emulator.remove_listener('serial0-output-byte', waitForPrompt);
        clearTimeout(promptTimer);
        cbs.forEach(function (cb) { cb(); });
      }
    }
    self.emulator.add_listener('serial0-output-byte', waitForPrompt);
    var promptTimer = setTimeout(function () {
      self.emulator.remove_listener('serial0-output-byte', waitForPrompt);
      cbs.forEach(function (cb) { cb(); });
    }, 3000);
  };

  // SQL — each test.command is a JS snippet with __run_query / assert helpers
  TutorialCode.prototype._runTestsSQL = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');
    var results = [];

    function runNext(i) {
      if (i >= tests.length) { self._renderTestResults(tests, results, run); return; }

      self._requestWorker(
        { type: 'runCode', code: tests[i].command, silent: true },
        { timeoutMs: 15000, restartOnTimeout: true }
      ).then(function (msg) {
        results[i] = (msg.exitCode === 0);
        runNext(i + 1);
      }).catch(function (error) {
        console.warn('SQL test execution stopped:', error && error.message || error);
        self._renderTestResults(tests, new Array(tests.length).fill(null), run);
      });
    }
    runNext(0);
  };

  // C++ — each command is a complete harness, compiled against current files.
  // The harness owns the assertions; compiler output and student logging are
  // never interpreted as evidence that a check passed.
  TutorialCode.prototype._runTestsCPP = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step.tests;
    var worker = this._worker;
    var runFile = this._stepRunFiles(step)[0] || this.activeFileName;
    var results = new Array(tests.length).fill(null);
    var compilerDiagnosticShown = false;
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Compiling and running tests…</div>');
    this._setRunTransactionControls('running', '\u23f3 Testing…');

    function finish() {
      self._renderTestResults(tests, results, run);
      if (!self._activeRunTransaction && !self._workerRestartPromise) {
        self._setRunTransactionControls('idle');
      }
    }

    function runNext(index) {
      // Navigation remains available during checks. Never submit the next
      // C++ harness to a replacement worker for another language or step.
      if (index === tests.length || self.currentStep !== run.stepIndex || self._worker !== worker) {
        finish();
        return;
      }
      return self._requestWorker({
        type: 'runTest', path: '/tutorial/' + runFile,
        code: tests[index].command, silent: true,
      }, {
        timeoutMs: WORKER_EXECUTION_TIMEOUT_MS, restartOnTimeout: true,
      }).then(function (message) {
        results[index] = message.type === 'run_done' && message.phase === 'run' && message.exitCode === 0;
        if (message.phase === 'compile' && message.stderr && !compilerDiagnosticShown &&
            self.currentStep === run.stepIndex) {
          compilerDiagnosticShown = true;
          self._appendOutput('C++ check compiler diagnostics:\n' + message.stderr, 'stderr');
        }
        return runNext(index + 1);
      });
    }

    return this._syncFilesToBackend(Object.keys(this.editorModels)).then(function () {
      return runNext(0);
    }).catch(function (error) {
      if (self.currentStep === run.stepIndex && error.reason !== 'terminated') {
        self._appendOutput(error.reason === 'timeout'
          ? 'C++ checks timed out after 30 seconds. Check for an unintended loop.\n'
          : 'C++ checks stopped: ' + error.message + '\n', 'stderr');
      }
      finish();
    });
  };

  // Haskell — each test.command is a Boolean expression evaluated after the
  // current module is loaded. The runtime reports success only when the
  // expression evaluates to True; False, compile errors, and exceptions fail.
  // The worker checks optional explicit declarations and their compiler-resolved types.
  TutorialCode.prototype._runTestsHaskell = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;
    // Each check batch owns its output; retain every diagnostic within the
    // batch, but do not append failures to output from an earlier check.
    this._clearOutput();
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');

    var runFile = (step && step.run_file) || this.activeFileName ||
      (step.files && step.files[0] && step.files[0].path) || '';
    var runPath = '/tutorial/' + runFile;
    var results = [];
    var testTimeout;
    var activeRequestId = null;
    var finished = false;
    var syncChain = Promise.resolve();

    Object.keys(this.editorModels).forEach(function (filename) {
      syncChain = syncChain.then(function () {
        return self._syncFileToBackend(filename);
      });
    });

    function runNext(i) {
      if (finished) return;
      clearTimeout(testTimeout);
      if (i >= tests.length) {
        finished = true;
        self._renderTestResults(tests, results, run);
        return;
      }

      if (!self._haskellCycles.check(runFile, tests[i].command)) {
        results[i] = false;
        runNext(i + 1);
        return;
      }

      testTimeout = setTimeout(function () {
        if (finished) return;
        finished = true;
        if (activeRequestId !== null) self._discardWorkerRequest(activeRequestId);
        console.warn('Haskell test execution timed out.');
        self._renderTestResults(tests, new Array(tests.length).fill(null), run);
        self._restartHaskellExecutor().catch(function () {});
      }, HASKELL_EXECUTION_TIMEOUT_MS);

      activeRequestId = self._postWorker(
        { type: 'runTest', path: runPath, expression: tests[i].command, signature: tests[i].signature },
        function (msg) {
          if (finished) return;
          activeRequestId = null;
          if (msg.error) self._appendOutput(msg.error + '\n', 'err');
          results[i] = (msg.exitCode === 0);
          runNext(i + 1);
        }
      );
    }

    return syncChain.then(function () {
      runNext(0);
    }).catch(function (error) {
      if (finished) return;
      finished = true;
      clearTimeout(testTimeout);
      if (activeRequestId !== null) self._discardWorkerRequest(activeRequestId);
      console.warn('Haskell test workspace sync failed:', error && error.message || error);
      self._renderTestResults(tests, new Array(tests.length).fill(null), run);
    });
  };

  // Prolog — each test.command is a JS snippet with __query / __consult / assert
  TutorialCode.prototype._runTestsProlog = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');
    var results = [];

    // Match Run's authored entry point even when the learner opens another tab.
    var programFile = this._stepRunFiles(step)[0] || this.activeFileName;
    var program = (programFile && this.editorModels[programFile])
      ? this.editorModels[programFile].model.getValue() : '';

    // Sync files first, then run tests sequentially
    var filenames = Object.keys(this.editorModels);
    var totalFiles = filenames.length;

    function runNext(i) {
      if (i >= tests.length) { self._renderTestResults(tests, results, run); return; }
      // Each test gets a fresh consult of the program + async query execution
      self._requestWorker(
        { type: 'runTest', program: program, code: tests[i].command },
        { timeoutMs: WORKER_EXECUTION_TIMEOUT_MS, restartOnTimeout: true }
      ).then(function (msg) {
        results[i] = (msg.exitCode === 0);
        runNext(i + 1);
      }).catch(function (error) {
        console.warn('Prolog test execution stopped:', error && error.message || error);
        self._renderTestResults(tests, new Array(tests.length).fill(null), run);
      });
    }

    if (totalFiles === 0) { runNext(0); return; }
    Promise.all(filenames.map(function (filename) {
      return self._syncFileToBackend(filename);
    })).then(function () {
      runNext(0);
    }).catch(function (error) {
      console.warn('Prolog test file sync failed:', error && error.message || error);
      self._renderTestResults(tests, new Array(tests.length).fill(null), run);
    });
  };

  // Pyodide — each test.command is run as Python code; exit 0 if no exception
  /** `testDetails`: a failed check's detail, the last line of its error without the `AssertionError: ` prefix. */
  TutorialCode.prototype._checkFailureDetail = function (errorText) {
    var lines = String(errorText || '').split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
    var last = lines.length ? lines[lines.length - 1] : '';
    return last.indexOf('AssertionError: ') === 0 ? last.slice('AssertionError: '.length) : last;
  };

  TutorialCode.prototype._runTestsPyodide = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');
    var results = [];

    function runNext(i) {
      if (i >= tests.length) { self._renderTestResults(tests, results, run); return; }

      var check = { type: 'runCode', code: tests[i].command, silent: true };
      if (self.config.testDetails) check.captureErrors = true;
      // A Stop that came as a run ended must not interrupt a check.
      if (self._interruptBuffer) self._interruptBuffer[0] = 0;
      self._requestWorker(
        check,
        { timeoutMs: WORKER_EXECUTION_TIMEOUT_MS, restartOnTimeout: true }
      ).then(function (msg) {
        results[i] = (msg.exitCode === 0);
        if (self.config.testDetails) {
          run.pyodideDetails = run.pyodideDetails || [];
          run.pyodideDetails[i] = results[i] ? '' : self._checkFailureDetail(msg.errorText);
        }
        runNext(i + 1);
      }).catch(function (error) {
        console.warn('Pyodide test execution stopped:', error && error.message || error);
        self._renderTestResults(tests, new Array(tests.length).fill(null), run);
      });
    }
    // Grade the current editor contents even when the autosync debounce has
    // not fired yet (for example, a quick keyboard edit followed by Test).
    self._syncFilesToBackend(Object.keys(self.editorModels || {})).then(function () {
      runNext(0);
    }).catch(function (error) {
      console.warn('Pyodide test file sync failed:', error && error.message || error);
      self._renderTestResults(tests, new Array(tests.length).fill(null), run);
    });
  };

  // WebContainers — run the current Node file with real Node, then evaluate
  // the same JS assertion snippets used by the browser-backend Node tutorial.
  TutorialCode.prototype._runTestsWebContainer = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');

    // `test_file` (per-step) overrides `run_file` for the Test button so the
    // Run button and the Test button can drive different Node scripts — for
    // example, Run = `node main.js`, Test = `node __tests__/leftpad_test.js`.
    var testFile = (step && step.test_file) ? step.test_file : null;
    var runFile = testFile || ((step && step.run_file) ? step.run_file : this.activeFileName);
    var filename = runFile || (step.files && step.files[0] && step.files[0].path) || '';
    // The "source" asserted against by `tests[].command` is always the
    // editable artifact (run_file or active file), not the test runner itself.
    var sourceFile = (step && step.run_file) ? step.run_file : this.activeFileName;
    var source = this.editorModels[sourceFile] ? this.editorModels[sourceFile].model.getValue() : '';
    var files = {};
    for (var key in this.editorModels) {
      if (this.editorModels.hasOwnProperty(key)) {
        files[key] = this.editorModels[key].model.getValue();
      }
    }

    this._runWebContainerNodeFile(filename, {
      serverStep: !!(step && step.http_client),
      serverTimeout: 1500,
      timeout: 3500,
      echoOutput: false,
      skipArgsInput: true,
    }).then(function (processResult) {
      var output = processResult.output || '';
      var results = [];
      for (var i = 0; i < tests.length; i++) {
        try {
          var code = self._stripCode(source);
          /* jshint evil:true */
          var fn = new Function('output', 'source', 'code', 'assert', 'files', tests[i].command);
          fn(output, source, code, function assertFn(cond, msg) {
            if (!cond) throw new Error(msg || 'Assertion failed');
          }, files);
          results[i] = true;
        } catch (e) {
          results[i] = false;
          console.warn('WebContainer test ' + i + ' failed:', e.message);
        }
      }
      self._renderTestResults(tests, results, run);
    }).catch(function (err) {
      self._renderTestResults(tests, new Array(tests.length).fill(null), run);
      console.error('WC test run failed:', err);
    });
  };

  TutorialCode.prototype._showStudentTestPanel = function (innerHtml) {
    var panel = this.root && this.root.querySelector('.tvm-preview-test-panel');
    if (!panel) {
      this._showTestPanel(innerHtml);
      return;
    }
    panel.style.display = '';
    panel.innerHTML = innerHtml;
  };

  TutorialCode.prototype._captureReactFiles = function () {
    var files = {};
    Object.keys(this.editorModels || {}).forEach(function (filename) {
      files[filename] = this.editorModels[filename].model.getValue();
    }, this);
    return files;
  };

  TutorialCode.prototype._reactFilesMatch = function (files) {
    var current = this._captureReactFiles();
    var filenames = Object.keys(files);
    return filenames.length === Object.keys(current).length && filenames.every(function (filename) {
      return current[filename] === files[filename];
    });
  };

  TutorialCode.prototype._cancelPlaywrightRun = function () {
    if (this._studentPlaywrightRun) this._studentPlaywrightRun.cancelled = true;
    if (this._activeTestRun && this.config.backend === 'react') this._activeTestRun.cancelled = true;
    if (this._playwrightRunController) this._playwrightRunController.abort();
  };

  TutorialCode.prototype._runPlaywrightCompatSpecs = function (step, options) {
    var self = this;
    options = options || {};
    var selectedStep = options.test_files
      ? Object.assign({}, step, { playwright: Object.assign({}, step.playwright, { test_files: options.test_files }) })
      : step;
    var testFiles = this._getPlaywrightTestFiles(selectedStep);
    if (!testFiles.length) {
      return Promise.resolve({
        tests: [{ description: 'At least one Playwright test file is present' }],
        results: [false],
      });
    }
    if (!window.SEBookPlaywrightCompat || !window.SEBookPlaywrightCompat.run) {
      return Promise.resolve({
        tests: [{ description: 'Load Playwright compatibility runner' }],
        results: [false],
      });
    }

    if (this._destroyed || this._playwrightRunController) {
      return Promise.reject(new Error('Playwright runtime is unavailable or already running'));
    }
    var files = options.files || this._captureReactFiles();
    var controller = new AbortController();
    this._playwrightRunController = controller;

    var cfg = this._playwrightStepConfig(step);
    var timeout = Number(cfg.timeout || cfg.expect_timeout || 5000);
    function rebuildPreview() {
      return new Promise(function (resolve, reject) {
        self._rebuildReactPreview(function (error) {
          if (error) { reject(error); return; }
          resolve({ frame: self._previewFrame, port: self._reactAssertionPort });
        }, step, files, { signal: controller.signal, testRun: true });
      });
    }

    return rebuildPreview().then(function (preview) {
      return window.SEBookPlaywrightCompat.run({
        previewFrame: preview.frame,
        port: preview.port,
        files: files,
        testFiles: testFiles,
        timeout: timeout,
        signal: controller.signal,
        freshPreview: true,
        resetBetweenTests: cfg.reset_between_tests !== false && cfg.resetBetweenTests !== false,
        rebuildPreview: rebuildPreview,
      });
    }).finally(function () {
      if (self._playwrightRunController === controller) self._playwrightRunController = null;
    });
  };

  TutorialCode.prototype._runStudentPlaywrightTests = async function () {
    var self = this;
    var step = this.steps[this.currentStep];
    if (this._destroyed || this._studentPlaywrightRun || this._testRunInFlight ||
        !this._stepHasStudentPlaywrightTests(step)) return;
    var run = {
      stepIndex: this.currentStep, loadSequence: this._stepLoadSequence,
      files: this._captureReactFiles(), cancelled: false,
    };
    this._studentPlaywrightRun = run;
    this._refreshTestButton(this.currentStep);
    var btn = this._previewTestBtn || (this.root && this.root.querySelector('.tvm-preview-test-btn'));
    var oldLabel = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = '\u23f3 Testing\u2026';
    }

    function isCurrent() {
      return !self._destroyed && !run.cancelled && self.currentStep === run.stepIndex;
    }

    this._showStudentTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running Playwright tests\u2026</div>');
    try {
      var result = await this._runPlaywrightCompatSpecs(step, { files: run.files });
      if (!isCurrent()) return;
      if (!this._reactFilesMatch(run.files)) {
        var message = 'Code changed during the run. Run Test again to check the current source.';
        this._showStudentTestPanel('<p>' + message + '</p>');
        this._ensureTestAnnouncer().textContent = message;
        return;
      }
      this._renderStudentTestResults(result.tests, result.results, result.details);
    } catch (err) {
      if (isCurrent()) {
        console.error('Playwright compatibility run failed:', err);
        this._renderStudentTestResults([{ description: 'Run Playwright compatibility tests' }], [false],
          [String(err && err.message || err)]);
      }
    } finally {
      if (this._studentPlaywrightRun === run) this._studentPlaywrightRun = null;
      if (run.cancelled && !this._destroyed && this.currentStep === run.stepIndex &&
          this._stepLoadSequence === run.loadSequence) {
        this._showStudentTestPanel('<p>Test run cancelled. Run Test again when the preview is ready.</p>');
        this._ensureTestAnnouncer().textContent = 'Test run cancelled.';
      }
      if (btn) {
        btn.disabled = false;
        btn.textContent = oldLabel || '\u2713 Test';
      }
      if (this._reactPatchDeferred && !this._destroyed && !run.cancelled) this._patchReactPreview();
      if (!this._destroyed) this._refreshTestButton(this.currentStep);
    }
  };

  TutorialCode.prototype._checkPlaywrightExpectation = function (test, run) {
    var cfg = test.playwright || test.student_playwright || test.studentTest || {};
    var expected = cfg.expected || cfg.expect || (cfg.should_fail ? 'fail' : (cfg.should_pass === false ? 'fail' : 'pass'));
    expected = String(expected).toLowerCase();
    if (expected === 'failed') expected = 'fail';
    if (expected === 'passed') expected = 'pass';

    var tests = (run && run.tests) || [];
    var results = (run && run.results) || [];
    if (tests.some(function (item) { return item.skipped; })) {
      throw new Error('Every selected Playwright test must run; skipped tests cannot earn assessment credit');
    }
    const runnableCount = tests.filter(function (item) { return !item.skipped; }).length;
    if (cfg.min_tests && runnableCount < cfg.min_tests) {
      throw new Error('Define at least ' + cfg.min_tests + ' Playwright tests');
    }
    if (expected === 'some_fail') {
      if (!tests.length || !results.some(function (result) { return result === false; })) {
        throw new Error('The suite did not catch this regression');
      }
      return true;
    }
    var targetIndex = -1;
    var hasTitle = cfg.title || cfg.test_title || cfg.name || cfg.description;
    if (cfg.index !== undefined && cfg.index !== null) {
      targetIndex = Number(cfg.index);
    } else if (!hasTitle) {
      // No title/index — check that *all* discovered tests match the expectation.
      // Useful for from-scratch steps where the student names their own tests.
      if (!tests.length) throw new Error('Playwright expectation found no tests in test_files');
      for (var k = 0; k < tests.length; k++) {
        var pass = results[k] === true;
        var lbl = tests[k] && tests[k].description || ('test #' + k);
        if (expected === 'fail' && pass) throw new Error('Expected Playwright test "' + lbl + '" to fail, but it passed');
        if (expected === 'pass' && !pass) throw new Error('Expected Playwright test "' + lbl + '" to pass, but it failed');
      }
      return true;
    } else {
      var title = hasTitle;
      var exact = String(title);
      for (var i = 0; i < tests.length; i++) {
        if (tests[i] && tests[i].description === exact) { targetIndex = i; break; }
      }
      if (targetIndex < 0) {
        for (var j = 0; j < tests.length; j++) {
          if (tests[j] && tests[j].description && tests[j].description.indexOf(exact) !== -1) {
            targetIndex = j;
            break;
          }
        }
      }
    }
    if (targetIndex < 0 || targetIndex >= tests.length) {
      throw new Error('Could not find Playwright test: ' +
        (cfg.title || cfg.test_title || cfg.name || cfg.description || cfg.index));
    }
    var actualPass = results[targetIndex] === true;
    var label = tests[targetIndex] && tests[targetIndex].description || ('test #' + targetIndex);
    if (expected === 'fail') {
      if (actualPass) throw new Error('Expected Playwright test "' + label + '" to fail, but it passed');
      return true;
    }
    if (expected === 'pass') {
      if (!actualPass) throw new Error('Expected Playwright test "' + label + '" to pass, but it failed');
      return true;
    }
    throw new Error('Unknown Playwright expectation: ' + expected);
  };

  // Instructor-authored mutations run on a snapshot; learner editors and drafts
  // are never rewritten. Exact replacement prevents silently stale fixtures.
  TutorialCode.prototype._applyPlaywrightMutations = function (files, mutations) {
    const mutated = Object.assign({}, files);
    (mutations || []).forEach(function (mutation) {
      const source = mutated[mutation.path];
      const needle = mutation.replace;
      if (typeof source !== 'string' || typeof needle !== 'string' || !needle ||
          source.split(needle).length !== 2 || typeof mutation.with !== 'string') {
        throw new Error('Playwright mutation must match exactly once: ' + mutation.path);
      }
      mutated[mutation.path] = source.replace(needle, function () { return mutation.with; });
    });
    return mutated;
  };

  TutorialCode.prototype._runPlaywrightExpectationTest = async function (test, run) {
    const stepIndex = run && typeof run.stepIndex === 'number' ? run.stepIndex : this.currentStep;
    const step = this.steps[stepIndex];
    const cfg = test.playwright || test.student_playwright || test.studentTest || {};
    const options = { test_files: cfg.test_files, files: run && run.reactFiles };
    const frozenApp = cfg.app_source === 'starter' || cfg.mutations || cfg.reference_mutations;
    if (!frozenApp) {
      this._checkPlaywrightExpectation(test, await this._runPlaywrightCompatSpecs(step, options));
      return;
    }

    let files = Object.assign({}, options.files || this._captureReactFiles());
    if (cfg.app_source === 'starter') {
      this._getReactPreviewFileOrder(step).forEach(function (filename) {
        const authored = (step.files || []).find(function (file) { return file.path === filename; });
        if (!authored) throw new Error('Missing authored Playwright app file: ' + filename);
        files[filename] = authored.content;
      });
    }
    files = this._applyPlaywrightMutations(files, cfg.reference_mutations);
    const baselineOptions = Object.assign({}, options, { files: files });
    const baselineTest = { playwright: { expected: 'pass', min_tests: cfg.min_tests } };
    const cache = run && (run.playwrightBaselines || (run.playwrightBaselines = new Map()));
    const cacheKey = JSON.stringify(baselineOptions);
    try {
      // Any mutant credit requires the same complete suite to pass a correct
      // reference first. Syntax errors, empty files and broken setup earn none.
      let baseline;
      if (cache && cache.has(cacheKey)) baseline = cache.get(cacheKey);
      else {
        baseline = await this._runPlaywrightCompatSpecs(step, baselineOptions);
        if (cache) cache.set(cacheKey, baseline);
      }
      this._checkPlaywrightExpectation(baselineTest, baseline);
      if (!cfg.mutations) {
        this._checkPlaywrightExpectation(test, baseline);
        return;
      }
      const candidate = await this._runPlaywrightCompatSpecs(step, Object.assign({}, options, {
        files: this._applyPlaywrightMutations(files, cfg.mutations),
      }));
      if (JSON.stringify(candidate.tests) !== JSON.stringify(baseline.tests)) {
        throw new Error('The same Playwright tests must run on reference and mutant apps');
      }
      this._checkPlaywrightExpectation(test, candidate);
    } finally {
      // A grading batch restores once at completion. Direct callers retain a
      // restored preview; cancelled work must never replace a newer lesson.
      if (!(run && (run.playwrightBatch || run.cancelled)) && !this._destroyed) {
        await new Promise((resolve) => this._rebuildReactPreview(resolve, null, null, { testRun: true }));
      }
    }
  };

  TutorialCode.prototype._getReactAssertionContext = function (step, fileSnapshot) {
    var files = fileSnapshot || this._captureReactFiles();
    var source = this._getReactPreviewFileOrder(step).map(function (filename) {
      if (/\.css$/i.test(filename) || typeof files[filename] !== 'string') return '';
      return files[filename];
    }).filter(Boolean).join('\n');
    return { code: this._stripCode(source), files: files };
  };

  TutorialCode.prototype._runReactAssertionInPreview = function (test, context) {
    var self = this;
    var assertionPort = this._reactAssertionPort;
    if (!assertionPort || this._reactAssertionPortGeneration !== this._reactPreviewGeneration) {
      return Promise.reject(new Error('React assertion broker is unavailable'));
    }
    if (!test || typeof test.command !== 'string') {
      return Promise.reject(new Error('React assertion is missing a command'));
    }

    var requestId = 'react-assertion-' + (++this._reactAssertionRequestId);
    return new Promise(function (resolve, reject) {
      var finished = false;
      var timeoutId = setTimeout(function () {
        finish(new Error('React assertion timed out after ' +
          (REACT_ASSERTION_TIMEOUT_MS / 1000) + ' seconds'));
      }, REACT_ASSERTION_TIMEOUT_MS);

      function finish(error) {
        if (finished) return;
        finished = true;
        clearTimeout(timeoutId);
        assertionPort.removeEventListener('message', handleResult);
        self._reactAssertionRequests.delete(requestId);
        if (error) reject(error); else resolve();
      }

      function handleResult(event) {
        var result = event.data;
        if (!result || result.type !== 'result' || result.id !== requestId) return;
        finish(result.passed === true ? null : new Error(result.error || 'Assertion failed'));
      }

      self._reactAssertionRequests.set(requestId, finish);
      assertionPort.addEventListener('message', handleResult);
      try {
        assertionPort.postMessage({
          type: 'evaluate',
          id: requestId,
          command: test.command,
          code: context.code,
          files: context.files,
        });
      } catch (error) {
        finish(error);
      }
    });
  };

  TutorialCode.prototype._runReactAssertionTests = async function (tests, run) {
    var self = this;
    var stepIndex = run && typeof run.stepIndex === 'number' ? run.stepIndex : this.currentStep;
    var step = this.steps[stepIndex];
    run = run || { stepIndex: stepIndex };
    run.reactFiles = run.reactFiles || this._captureReactFiles();
    run.playwrightBatch = tests.every(function (test) {
      return !!(test.playwright || test.student_playwright || test.studentTest);
    });
    var results = [];
    try {
      // Playwright suites prepare their own isolated previews. Ordinary React
      // assertions instead share one fresh document and one source snapshot.
      if (!run.playwrightBatch) {
        await new Promise(function (resolve, reject) {
          self._rebuildReactPreview(function (error) {
            if (error) reject(error); else resolve();
          }, step, run.reactFiles, { testRun: true });
        });
      }
      var context = this._getReactAssertionContext(step, run.reactFiles);
      for (var i = 0; i < tests.length; i++) {
        if (run.cancelled || this._destroyed || this.currentStep !== stepIndex ||
            !this._reactFilesMatch(run.reactFiles)) break;
        try {
          if (tests[i].playwright || tests[i].student_playwright || tests[i].studentTest) {
            await this._runPlaywrightExpectationTest(tests[i], run);
          } else {
            await this._runReactAssertionInPreview(tests[i], context);
          }
          results[i] = true;
        } catch (error) {
          results[i] = false;
          console.warn('React test ' + i + ' failed:', error.message);
        }
      }
      return tests.map(function (_test, index) { return results[index] === undefined ? null : results[index]; });
    } finally {
      if (run.playwrightBatch && !run.cancelled && !this._destroyed && this.currentStep === stepIndex) {
        await new Promise(function (resolve) { self._rebuildReactPreview(resolve, null, null, { testRun: true }); });
      }
    }
  };

  // React — each test.command is evaluated as JS; `frame` is the preview iframe
  TutorialCode.prototype._runTestsReact = function (run) {
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;
    var self = this;
    run.reactFiles = this._captureReactFiles();
    run.reactLoadSequence = this._stepLoadSequence;
    if (this._previewTestBtn) this._previewTestBtn.disabled = true;
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');
    return this._runReactAssertionTests(tests, run).catch(function (error) {
      run.reactFailure = String(error && error.message || error);
      return new Array(tests.length).fill(null);
    }).then(function (results) {
      self._renderTestResults(tests, results, run);
    }).finally(function () {
      if (self._previewTestBtn && !self._studentPlaywrightRun) self._previewTestBtn.disabled = false;
      if (self._reactPatchDeferred && !self._destroyed && !run.cancelled) self._patchReactPreview();
    });
  };

  // Browser — runs user code, collects output, then evaluates JS assertions
  // test.command receives: output (string), source (string), code (string),
  //   assert(cond, msg), files (object mapping filename -> source)
  TutorialCode.prototype._runTestsBrowser = function (run) {
    var self = this;
    var step = this.steps[run.stepIndex];
    var tests = step && step.tests;
    if (!tests || !tests.length) return;
    this._showTestPanel('<div class="tvm-test-running"><div class="tvm-test-spinner"></div>Running tests\u2026</div>');

    // Use run_file if specified (multi-file steps), otherwise the active editor file
    var runFile = (step && step.run_file) ? step.run_file : this.activeFileName;
    var filename = runFile || (step.files && step.files[0] && step.files[0].path) || '';
    var source = this.editorModels[filename] ? this.editorModels[filename].model.getValue() : '';
    var outputLines = [];

    // Build a files object mapping each open filename -> its editor content.
    // This lets multi-file tests inspect files other than the active one,
    // e.g. assert(files['app.js'].includes('require'))
    var files = {};
    for (var key in this.editorModels) {
      if (this.editorModels.hasOwnProperty(key)) {
        files[key] = this.editorModels[key].model.getValue();
      }
    }

    this._runBrowserCode(source, function (text) {
      outputLines.push(text);
    }, function () {
      var output = outputLines.join('');
      var results = [];

      function runNext(i) {
        if (i >= tests.length) { self._renderTestResults(tests, results, run); return; }
        try {
          var code = self._stripCode(source);
          /* jshint evil:true */
          var fn = new Function('output', 'source', 'code', 'assert', 'files', tests[i].command);
          fn(output, source, code, function assertFn(cond, msg) {
            if (!cond) throw new Error(msg || 'Assertion failed');
          }, files);
          results[i] = true;
        } catch (e) {
          results[i] = false;
          console.warn('Browser test ' + i + ' failed:', e.message);
        }
        runNext(i + 1);
      }
      runNext(0);
    }, 3500);
  };

  // Shared helper: strips JS/JSX string literals and comments so keyword
  // searches in test assertions cannot false-match on string *contents*.
  // Handles: "...", '...', `...` (with ${} expressions preserved), // and /* */
  TutorialCode.prototype._stripCode = function (src) {
    var out = '';
    var i = 0;
    var n = src.length;
    while (i < n) {
      var c = src[i];
      if (c === '/' && i + 1 < n && src[i + 1] === '/') {         // line comment
        i += 2;
        while (i < n && src[i] !== '\n') i++;
      } else if (c === '/' && i + 1 < n && src[i + 1] === '*') {  // block comment
        i += 2;
        while (i < n && !(src[i] === '*' && i + 1 < n && src[i + 1] === '/')) i++;
        if (i < n) i += 2;
      } else if (c === '"' || c === "'") {                         // string literal
        var q = c;
        out += q; i++;
        while (i < n && src[i] !== q) {
          if (src[i] === '\\') i++;   // skip escaped char
          i++;
        }
        out += q; i++;                // closing quote, content blanked
      } else if (c === '`') {         // template literal — strip string parts, keep ${} code
        out += '`'; i++;
        while (i < n && src[i] !== '`') {
          if (src[i] === '\\') { i += 2; continue; }
          if (src[i] === '$' && i + 1 < n && src[i + 1] === '{') {
            // ${...} is executable code — pass it through verbatim
            out += '${'; i += 2;
            var depth = 1;
            while (i < n && depth > 0) {
              if (src[i] === '{') depth++;
              else if (src[i] === '}') { depth--; if (depth === 0) break; }
              out += src[i]; i++;
            }
            out += '}'; i++; // closing }
          } else {
            i++; // string content — skip (blank it out)
          }
        }
        out += '`'; i++;              // closing backtick
      } else {
        out += c; i++;
      }
    }
    return out;
  };

  TutorialCode.prototype._showTestPanel = function (innerHtml) {
    // Silent runs (the cooldown "I'm sure" path) skip the visible panel —
    // students get no feedback at all from those runs, only the silent
    // unlock side effect when every assertion passes.
    if (this._silentTestRun) return;
    var panel = this.stepContentEl.querySelector('.tvm-test-panel');
    if (!panel) {
      // Visible panel: no longer a live region. With aria-live="polite"
      // + aria-atomic="true" the whole results HTML (summary + every
      // test description) was being read on each test run, which was
      // overwhelming. The concise announcement now goes through
      // _announceTestResult() to a separate sr-only live region; the
      // visible panel is still readable on demand by AT users navigating
      // into it.
      panel = document.createElement('div');
      panel.className = 'tvm-test-panel';
      this.stepContentEl.appendChild(panel);
    }
    panel.innerHTML = innerHtml;
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  // Lazy-create a single per-tutorial polite sr-only live region that
  // carries concise test announcements. Reused across runs and across
  // both _renderTestResults and _renderStudentTestResults call sites.
  TutorialCode.prototype._ensureTestAnnouncer = function () {
    if (this._testAnnouncer && this._testAnnouncer.isConnected) return this._testAnnouncer;
    var announcer = document.createElement('div');
    announcer.className = 'sr-only tvm-test-announcer';
    announcer.setAttribute('role', 'status');
    announcer.setAttribute('aria-live', 'polite');
    announcer.setAttribute('aria-atomic', 'true');
    (this.root || document.body).appendChild(announcer);
    this._testAnnouncer = announcer;
    return announcer;
  };

  // Build a concise text-only announcement: "All N tests passed." for the
  // happy path, "P of N tests passed. Failures: <first 3 failing test
  // descriptions, joined by '; '> [and X more]." otherwise. Clamping at
  // three avoids drowning the user in a long failure list — they can
  // navigate into the visible panel for the full breakdown.
  TutorialCode.prototype._announceTestResult = function (tests, results) {
    var passed = 0;
    var failingDescs = [];
    for (var i = 0; i < tests.length; i++) {
      if (results[i] === true) passed++;
      else if (results[i] === false) failingDescs.push(tests[i].description || ('Test ' + (i + 1)));
    }
    var total = tests.length;
    var msg;
    if (failingDescs.length === 0 && passed === total) {
      msg = 'All ' + total + (total === 1 ? ' test passed.' : ' tests passed.');
    } else {
      msg = passed + ' of ' + total + ' tests passed.';
      if (failingDescs.length) {
        var shown = failingDescs.slice(0, 3);
        var rest = failingDescs.length - shown.length;
        msg += ' Failures: ' + shown.join('; ') + (rest > 0 ? '; and ' + rest + ' more' : '') + '.';
      }
    }
    var announcer = this._ensureTestAnnouncer();
    // Clearing first ensures repeated identical-text runs are still
    // announced (some screen readers suppress unchanged live-region text).
    announcer.textContent = '';
    var self = this;
    clearTimeout(this._testAnnouncementTimer);
    this._testAnnouncementTimer = setTimeout(function () { if (!self._destroyed && self._testAnnouncer) self._testAnnouncer.textContent = msg; }, 50);
  };

  TutorialCode.prototype._buildTestResultsHTML = function (tests, results, details) {
    var self = this;
    var passed = results.filter(function (r) { return r === true; }).length;
    var total = tests.length, allPass = passed === total;
    var html = '<div class="tvm-test-results">';
    html += '<div class="tvm-test-summary ' + (allPass ? 'all-pass' : 'partial') + '">';
    html += allPass ? '\u2705 All ' + total + ' tests passed!' : passed + '\u00a0/\u00a0' + total + ' tests passed';
    html += '</div><ul class="tvm-test-list">';
    tests.forEach(function (t, i) {
      var p = results[i];
      var cls = p === true ? 'pass' : (p === false ? 'fail' : 'unknown');
      var icon = p === true ? '\u2713' : (p === false ? '\u2717' : '?');
      html += '<li class="tvm-test-item ' + cls + '"><span class="tvm-test-icon">' + icon + '</span>' +
        '<span class="tvm-test-desc">' + self._escapeHtml(t.description) +
        (details && details[i] ? '<span class="tvm-test-detail">' + self._escapeHtml(details[i]) + '</span>' : '') + '</span></li>';
    });
    html += '</ul></div>';
    return html;
  };

  TutorialCode.prototype._renderStudentTestResults = function (tests, results, details) {
    var html = this._buildTestResultsHTML(tests, results, details);
    this._showStudentTestPanel(html);
    this._announceTestResult(tests, results);
  };

  /**
   * Hints are advice beside the results: a defect while choosing them is logged and must not stop the rest of
   * the result handling (credit, the popout's results, the cooldown), or the popout would stay "Running tests".
   */
  TutorialCode.prototype._showFailureHints = function () {
    try {
      window.TutorChat.onTestFailure(this);
    } catch (error) {
      console.error('The hints for this test run could not be shown:', error);
    }
  };

  TutorialCode.prototype._renderTestResults = function (tests, results, run) {
    run = run || this._activeTestRun;
    if (!run || run.completed) return;

    run.completed = true;
    var isActiveRun = this._activeTestRun === run;
    if (isActiveRun) {
      this._activeTestRun = null;
      this._testRunInFlight = false;
      this._silentTestRun = false;
      this._refreshTestButton(this.currentStep);
    }

    // Navigation is intentionally allowed while a slow test backend finishes.
    // A completion belongs only to the step where the run started; discarding
    // stale results prevents it from painting, passing, or unlocking the step
    // the learner is viewing now. `completed` also makes timeout/worker races
    // idempotent when two completion paths arrive for one run.
    if (!isActiveRun || this.currentStep !== run.stepIndex || this._destroyed) {
      return;
    }
    if (run.javaLoad !== undefined) {
      if (this._stepLoadSequence !== run.javaLoad) return;
      if (run.javaFailure) {
        if (!run.silent) {
          var interrupted = '<p>' + this._escapeHtml(run.javaFailure) + '</p>';
          this._showTestPanel(interrupted);
          this._ensureTestAnnouncer().textContent = run.javaFailure;
          if (this._popoutManager) this._popoutManager.broadcastTestResult({ resultsHTML: interrupted, results: [], allPassed: false, stepIndex: run.stepIndex });
        }
        return;
      }
    }
    if (run.cancelled) {
      if (!run.silent && run.reactLoadSequence === this._stepLoadSequence) {
        this._showTestPanel('<p>Checks cancelled. Run Test My Work again when the preview is ready.</p>');
        this._ensureTestAnnouncer().textContent = 'Checks cancelled.';
      }
      return;
    }
    if (run.reactFiles && !this._reactFilesMatch(run.reactFiles)) {
      var changedMessage = 'Source changed during checks. Results discarded; run Test My Work again.';
      if (!run.silent) {
        var changedHTML = '<p>' + changedMessage + '</p>';
        this._showTestPanel(changedHTML);
        this._ensureTestAnnouncer().textContent = changedMessage;
        if (this._popoutManager) {
          this._popoutManager.broadcastTestResult({ resultsHTML: changedHTML, results: [], allPassed: false, stepIndex: run.stepIndex });
        }
      }
      return;
    }
    if (run.shellPipelineLoad !== undefined && this._stepLoadSequence !== run.shellPipelineLoad) return;
    if (run.tlaLoad !== undefined && this._stepLoadSequence !== run.tlaLoad) return;
    if (run.aadlLoad !== undefined && this._stepLoadSequence !== run.aadlLoad) return;
    if (run.c4Load !== undefined && this._discardStaleC4Run(run)) return;
    if (run.smalltalkLoad !== undefined && (this._smalltalkChecksStale(run) || run.smalltalkFailure)) {
      if (this._stepLoadSequence !== run.smalltalkLoad) return;
      var message = this._smalltalkChecksStale(run)
        ? 'Accepted source changed during checks. Results discarded; run Test My Work again.' : run.smalltalkFailure;
      if (!run.silent) {
        var interruptedHTML = this._smalltalkCheckPanel(run, '<p>' + this._escapeHtml(message) + '</p>');
        this._showTestPanel(interruptedHTML);
        this._ensureTestAnnouncer().textContent = message;
        if (this._popoutManager) {
          this._popoutManager.broadcastTestResult({ resultsHTML: interruptedHTML, results: [], allPassed: false, stepIndex: run.stepIndex });
          this._broadcastNavState();
        }
      }
      return;
    }

    this._testResults = results; // store for hint engine
    var passed = results.filter(function (r) { return r === true; }).length;
    var total = tests.length, allPass = passed === total;
    var silent = run.silent;
    var stepIndex = run.stepIndex;

    var details = run.reactFailure ? tests.map(function () { return run.reactFailure; })
      : run.smalltalkResults ? this._smalltalkCheckDetails(run.smalltalkResults) : run.aadlDetails || run.tlaDetails || run.c4Details || run.javaDetails || run.pyodideDetails;
    var html = this._buildTestResultsHTML(tests, results, details);
    if (run.smalltalkProgram) html = this._smalltalkCheckPanel(run, html);
    if (!silent) {
      this._showTestPanel(html);
      this._announceTestResult(tests, results);
      if (!allPass && window.TutorChat) { this._showFailureHints(); }
      if (allPass && window.TutorChat) { window.TutorChat.onTestPass(); }
      if (allPass && window.SEGymHeroCelebration) {
        window.SEGymHeroCelebration.show({ hostEl: this.stepContentEl });
      }
    }
    if (allPass) {
      this._stepsPassed.add(stepIndex);
      // Next opens the knowledge check; the numbered navigation waits until
      // the whole gate (a required check, a diagram challenge) is satisfied.
      if (this._stepGateSatisfied(stepIndex)) this._stepsUnlocked.add(stepIndex + 1);
      this._renderStepNav();
      var nextBtn = this.stepControlsEl.querySelector('.tvm-btn-next');
      if (nextBtn && !this._isNextStepLocked(stepIndex)) { nextBtn.disabled = false; nextBtn.removeAttribute('title'); }
      if (this.autoSaveEnabled) this._autoSaveProgress();
    }
    if (allPass && this._timedPracticeConfig(this.steps[stepIndex])) {
      this._stepsPassed.add(stepIndex);
      this._markTimedPracticeCompleteIfSolved(stepIndex);
    }
    if (this._popoutManager) {
      if (!silent) {
        this._popoutManager.broadcastTestResult({
          resultsHTML: html,
          results: results,
          allPassed: allPass,
          stepIndex: stepIndex,
        });
      }
      this._broadcastNavState();
    }
    // Cooldown only applies to visible runs; silent "I'm sure" runs don't
    // restart the timer (otherwise students could just spam the silent button
    // and learn nothing — the wait stays anchored to the last visible test).
    if (!silent && this._cooldownEnabled()) {
      this._startTestCooldown(stepIndex);
    }
  };

  // ---------------------------------------------------------------------------
  // Reverse File Sync — v86 only (polls 9p FS)
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._pollWatchedFiles = function () {
    if (!this.emulator || !this.booted || this.config.backend !== 'v86') return;
    if (this._reverseSyncBusy) return;
    var self = this;
    var seen = {};
    var files = [];
    function addFile(filename) {
      if (!filename || seen[filename]) return;
      seen[filename] = true;
      files.push(filename);
    }
    Object.keys(this.editorModels).forEach(addFile);
    var step = this.steps[this.currentStep];
    if (step && step.watch_files) step.watch_files.forEach(addFile);
    if (files.length === 0) return;
    this._reverseSyncBusy = true;
    var promises = files.map(function (filename) {
      return self.emulator.read_file('/' + filename)
        .then(function (buf) {
          var res = self.emulator.fs9p.SearchPath('/' + filename);
          if (res && res.id !== -1) {
            var inode = self.emulator.fs9p.inodes[res.id];
            if (inode.mode & 0x49) {
              self._executableFiles.add(filename);
            } else {
              self._executableFiles.delete(filename);
            }
          }
          var content = new TextDecoder('utf-8').decode(buf);
          var entry = self.editorModels[filename];
          if (!entry) {
            return;
          } else if (entry.lastSyncContent !== content) {
            entry.lastSyncContent = content;
            if (entry.model.getValue() !== content) {
              self._suppressAutoSave = true;
              entry.model.setValue(content);
              self._suppressAutoSave = false;
            }
          }
        }).catch(function () { });
    });
    Promise.all(promises).then(function () { self._reverseSyncBusy = false; })
      .catch(function () { self._reverseSyncBusy = false; });
  };

  TutorialCode.prototype.refreshOpenFiles = function () { this._pollWatchedFiles(); };

  TutorialCode.prototype._startFileWatch = function (intervalMs) {
    var self = this;
    this._stopFileWatch();
    this._reverseSyncTimer = setInterval(function () {
      if (self.booted && !self._isBackgroundSyncPaused()) self._pollWatchedFiles();
    }, intervalMs || 2000);
  };

  TutorialCode.prototype._stopFileWatch = function () {
    if (this._reverseSyncTimer) { clearInterval(this._reverseSyncTimer); this._reverseSyncTimer = null; }
  };

  // File mtimes set via emulator.create_file() and 9p attribute updates use
  // the host's Date.now() (see libv86.js CreateInode), but make / gcc inside
  // the guest read the emulated CMOS clock — which drifts behind real time
  // whenever v86 misses real-time deadlines (idle VM, throttled tab, busy
  // setup like the gcc "sleep 2" wrapper). When the drift exceeds a second,
  // make warns "Makefile modification time N.Ns in the future" and may
  // rebuild targets in a loop. Re-pinning the guest wall clock to the host's
  // current second keeps both domains aligned so every build target has a
  // consistent timestamp.
  TutorialCode.prototype._resyncGuestClock = function () {
    if (this.config.backend !== 'v86' || !this.emulator || !this.booted) {
      return Promise.resolve();
    }
    if (this._guestClockSyncing) return this._guestClockSyncing;
    var self = this;
    var hostEpoch = Math.floor(Date.now() / 1000);
    var cmd = 'date -u -s @' + hostEpoch + ' >/dev/null 2>&1 || ' +
              'date -s @' + hostEpoch + ' >/dev/null 2>&1 || true';
    this._guestClockSyncing = this._probeRPCDaemon().then(function (avail) {
      if (!avail) return null;
      return self._runRPC(cmd, { timeout: 3000 }).catch(function () { return null; });
    }).catch(function () { return null; }).then(function (r) {
      self._guestClockSyncing = null;
      return r;
    });
    return this._guestClockSyncing;
  };

  TutorialCode.prototype._startGuestClockSync = function (intervalMs) {
    if (this.config.backend !== 'v86') return;
    this._stopGuestClockSync();
    var self = this;
    if (this.booted && !this._isBackgroundSyncPaused()) this._resyncGuestClock();
    this._guestClockTimer = setInterval(function () {
      if (self.booted && !self._isBackgroundSyncPaused()) self._resyncGuestClock();
    }, intervalMs || 2000);
  };

  TutorialCode.prototype._stopGuestClockSync = function () {
    if (this._guestClockTimer) { clearInterval(this._guestClockTimer); this._guestClockTimer = null; }
  };

  // ---------------------------------------------------------------------------
  // Workspace views (Editor / Git Graph / Make DAG / Diagram)
  // ---------------------------------------------------------------------------

  var WORKSPACE_VIEW_ICONS = {
    editor: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1 2.5A1.5 1.5 0 012.5 1h11A1.5 1.5 0 0115 2.5v11a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 011 13.5v-11zM2.5 2a.5.5 0 00-.5.5v11a.5.5 0 00.5.5h11a.5.5 0 00.5-.5v-11a.5.5 0 00-.5-.5h-11z"/><path d="M4 5.5a.5.5 0 01.5-.5h7a.5.5 0 010 1h-7a.5.5 0 01-.5-.5zm0 3a.5.5 0 01.5-.5h4a.5.5 0 010 1h-4a.5.5 0 01-.5-.5z"/></svg>',
    make_dag: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<rect x="6" y="1" width="6" height="3" rx="0.7" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      '<rect x="2" y="7" width="5" height="3" rx="0.7" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      '<rect x="10" y="7" width="5" height="3" rx="0.7" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      '<rect x="2" y="12" width="5" height="3" rx="0.7" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      '<path d="M9 4 V5.5 L4.5 7" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '<path d="M9 4 V5.5 L12.5 7" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '<path d="M4.5 10 V12" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '</svg>',
    git_graph: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<line x1="4" y1="3" x2="4" y2="13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M4 6 Q4 9.5 11 9.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="4" cy="3" r="2" fill="currentColor"/>' +
      '<circle cx="4" cy="10" r="2" fill="currentColor"/>' +
      '<circle cx="4" cy="13" r="2" fill="currentColor" opacity="0.5"/>' +
      '<circle cx="11" cy="9.5" r="2" fill="currentColor"/>' +
      '</svg>',
  };

  /** Built-in views; optional components add more with _ensureWorkspaceViewButton. */
  TutorialCode.prototype._workspaceViews = function () {
    var views = [{ id: 'editor', label: 'Editor', className: 'tvm-view-btn-editor', icon: WORKSPACE_VIEW_ICONS.editor }];
    if (this.makeDagPath) {
      views.push({
        id: 'make_dag', label: 'Make DAG', className: 'tvm-view-btn-make-dag', icon: WORKSPACE_VIEW_ICONS.make_dag,
        title: 'Show the dependency graph (what `make -n` would walk)',
      });
    } else if (this.gitGraphPath) {
      views.push({ id: 'git_graph', label: 'Git Graph', className: 'tvm-view-btn-graph', icon: WORKSPACE_VIEW_ICONS.git_graph });
    }
    return views;
  };

  function workspaceViewButtonHtml(view, active) {
    return '<button type="button" class="tvm-view-btn ' + view.className + (active ? ' active' : '') +
      '" data-view="' + view.id + '" aria-pressed="' + (active ? 'true' : 'false') + '"' +
      (view.title ? ' data-original-title="' + view.title + '"' : '') + '>' +
      (view.icon || '') + ' ' + view.label + '</button>';
  }

  /** The toggle renders only when there is more than one view to choose. */
  TutorialCode.prototype._viewToggleHtml = function () {
    var views = this._workspaceViews();
    if (views.length < 2) return '';
    return '<div class="tvm-view-toggle" role="group" aria-label="Workspace view">' +
      views.map(function (view, index) { return workspaceViewButtonHtml(view, index === 0); }).join('') +
      '</div>';
  };

  TutorialCode.prototype._wireViewToggle = function (toggle) {
    var self = this;
    toggle.addEventListener('click', function (event) {
      var button = event.target.closest('.tvm-view-btn');
      if (!button || !toggle.contains(button) || button.getAttribute('aria-disabled') === 'true') return;
      self._setView(button.getAttribute('data-view'));
    });
  };

  /**
   * Return the toggle button for `view` ({id, label, className, icon}),
   * creating the toggle bar on first use. Hidden buttons do not count toward
   * the two views the bar needs before it shows.
   */
  TutorialCode.prototype._ensureWorkspaceViewButton = function (view) {
    var workspace = this.root.querySelector('.tvm-workspace');
    var toggle = this.root.querySelector('.tvm-view-toggle');
    if (!toggle && workspace) {
      var holder = document.createElement('div');
      holder.innerHTML = '<div class="tvm-view-toggle" role="group" aria-label="Workspace view">' +
        workspaceViewButtonHtml(this._workspaceViews()[0], this._currentView === 'editor') + '</div>';
      toggle = holder.firstChild;
      workspace.insertBefore(toggle, workspace.firstChild);
      this._wireViewToggle(toggle);
    }
    if (!toggle) return null;
    var button = toggle.querySelector('[data-view="' + view.id + '"]');
    if (!button) {
      var buttonHolder = document.createElement('div');
      buttonHolder.innerHTML = workspaceViewButtonHtml(view, this._currentView === view.id);
      button = buttonHolder.firstChild;
      toggle.appendChild(button);
    }
    this._refreshViewToggle();
    return button;
  };

  TutorialCode.prototype._refreshViewToggle = function () {
    var toggle = this.root.querySelector('.tvm-view-toggle');
    if (!toggle) return;
    var shown = toggle.querySelectorAll('.tvm-view-btn:not([hidden])').length;
    toggle.hidden = shown < 2;
  };

  /**
   * Switch the workspace view. 'git_graph' and 'make_dag' replace the editor;
   * 'diagram' keeps the editor and shows the authored-diagram pane beside it.
   * @param {string} view - 'editor', 'git_graph', 'make_dag', or 'diagram'
   */
  TutorialCode.prototype._setView = function (view) {
    var editorPanel = this.root.querySelector('.tvm-editor-panel');
    var graphPanel = this.gitGraphPanelEl;
    var dagPanel = this.makeDagPanelEl;
    if (!editorPanel) return;
    var viewButton = this.root.querySelector('.tvm-view-toggle [data-view="' + view + '"]');
    if (viewButton && viewButton.getAttribute('aria-disabled') === 'true') return;

    if (view === 'git_graph' && graphPanel) {
      editorPanel.style.display = 'none';
      graphPanel.style.display = 'flex';
      if (dagPanel) dagPanel.style.display = 'none';
      // For pyodide tutorials, default the bottom panel to the Terminal tab
      // when the user enters graph view (their next action is almost always
      // to type a git command). Editor view leaves the tab as the user left
      // it. xterm.fit() runs inside _showOutputTermPanel after the tab swap.
      var self2 = this;
      if (this.gitGraphPath && this.config.backend !== 'v86') {
        this._showOutputTermPanel('terminal');
      }
      // Immediately show the last cached graph (avoids "No commits yet" flash)
      this._lightRefreshGitGraph();
      // Fetch fresh state immediately; delayed duplicate refreshes add work
      // and can repaint an older state over a newer pushed update.
      this._refreshGitGraph();
    } else if (view === 'make_dag' && dagPanel) {
      editorPanel.style.display = 'none';
      if (graphPanel) graphPanel.style.display = 'none';
      dagPanel.style.display = 'flex';
      // Show last cached graph immediately, then schedule a fresh dump.
      this._lightRefreshMakeDag();
      var selfM = this;
      setTimeout(function () {
        selfM._refreshMakeDag();
        // Second pass to catch the case where the first dump landed before
        // the prompt write completed (slow VMs).
        setTimeout(function () { selfM._refreshMakeDag(); }, 1500);
      }, 600);
    } else {
      editorPanel.style.display = '';
      if (graphPanel) graphPanel.style.display = 'none';
      if (dagPanel) dagPanel.style.display = 'none';
      // Re-layout Monaco after showing
      if (this.editor) {
        var self = this;
        requestAnimationFrame(function () { self.editor.layout(); });
      }
    }
    this._currentView = view;
    if (typeof this._onWorkspaceViewChanged === 'function') this._onWorkspaceViewChanged(view);

    // Sync toggle button active and pressed state
    var btns = this.root.querySelectorAll('.tvm-view-btn');
    for (var i = 0; i < btns.length; i++) {
      var selected = btns[i].getAttribute('data-view') === view;
      btns[i].classList.toggle('active', selected);
      btns[i].setAttribute('aria-pressed', selected ? 'true' : 'false');
    }
  };

  // ---------------------------------------------------------------------------
  // Git Graph Integration
  // ---------------------------------------------------------------------------

  /**
   * Install a PROMPT_COMMAND hook in the VM's bash shell that
   * automatically dumps git state to a file every time a prompt is
   * displayed (i.e. after every command completes).  This is the
   * notification mechanism — the file on the 9p mount is always
   * fresh, so _refreshGitGraph() just reads it without any serial
   * interaction.
   */
  TutorialCode.prototype._installGitGraphPromptHook = function () {
    var p = this.gitGraphPath || '/tutorial';
    var self = this;

    // One stable PROMPT_COMMAND entry: __gg_prompt. Reinstalling only
    // redefines that function, so we can upgrade from legacy to daemon mode
    // later without stacking duplicate prompt hooks.
    return self._probeRPCDaemon().then(function (rpcAvail) {
      var mode = rpcAvail ? 'rpc' : 'legacy';
      if (self._gitGraphHookInstalled && self._gitGraphHookMode === mode) {
        return Promise.resolve();
      }
      if (!rpcAvail && !self._canRunLegacyBackgroundSerial()) {
        self._logLegacyBackgroundSerialSkip('git graph prompt hook');
        return Promise.resolve();
      }
      var hookCmd;
      if (rpcAvail) {
        // Launch from a subshell so the notifier never enters the learner's
        // job table. Redirecting its output alone still lets interactive Bash
        // print "Done" notices. Keep the learner's job-control settings intact.
        hookCmd =
          '__gg_repo=' + shellQuote(p) + '; ' +
          '__gg_fifo=/run/gg/tick.fifo; ' +
          '__gg_kick() ( ' +
          '( [ -p "$__gg_fifo" ] && printf "%s\\n" "$__gg_repo" > "$__gg_fifo" ) >/dev/null 2>&1 & ' +
          '); ' +
          '__gg_prompt() { __gg_kick; }; ' +
          'case ";$PROMPT_COMMAND;" in *";__gg_prompt;"*) ;; *) PROMPT_COMMAND="__gg_prompt${PROMPT_COMMAND:+;$PROMPT_COMMAND}";; esac';
      } else {
        hookCmd =
          '__gg_repo=' + shellQuote(p) + '; ' +
          '__gg_dump() { ' +
          '( cd "$__gg_repo" 2>/dev/null && [ -d .git ] && ' +
          '{ GIT_OPTIONAL_LOCKS=0; export GIT_OPTIONAL_LOCKS; ' +
          'echo "===LOG==="; git log --all --format="%H|%P|%s|%D" --topo-order 2>/dev/null; ' +
          'echo "===BRANCH==="; git branch 2>/dev/null; ' +
          'echo "===HEAD==="; git symbolic-ref HEAD 2>/dev/null || echo detached; ' +
          'echo "===STATUS==="; git status --porcelain=v1 2>/dev/null; ' +
          'echo "===STASH==="; git stash list 2>/dev/null; ' +
          '} > "$__gg_repo/.git/gitgraph_state" 2>/dev/null ); }; ' +
          '__gg_prompt() { __gg_dump; }; ' +
          'case ";$PROMPT_COMMAND;" in *";__gg_prompt;"*) ;; *) PROMPT_COMMAND="__gg_prompt${PROMPT_COMMAND:+;$PROMPT_COMMAND}";; esac';
      }
      return self._runSilent(installShellProfile('20-git-graph', hookCmd)).then(function () {
        self._gitGraphHookInstalled = true;
        self._gitGraphHookMode = mode;
      });
    });
  };

  TutorialCode.prototype._ensureGitGraphPromptHook = function () {
    if (this.config.backend !== 'v86' || !this.gitGraphPath || !this.booted) {
      return Promise.resolve();
    }
    return this._installGitGraphPromptHook().catch(function () {
      // Graph rendering has explicit refresh fallback paths; a failed hook
      // install should never block tutorial restore or terminal reveal.
    });
  };

  // ---------------------------------------------------------------------------
  // User-command listener — per-step switch
  //
  // The shell-side recording hook (__record_user_cmd) is installed once in
  // _setupFilesystem as part of the boot init script. Per-step YAML just
  // switches which shell expression receives the captured commands — we do
  // that by updating the $__USER_CMD_LISTENER variable. Resetting
  // $__LAST_HISTCMD="" ensures the first command after the switch is
  // recorded cleanly even if the history line number hasn't advanced.
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._updateUserCmdListener = function (step) {
    if (this.config.backend !== 'v86') return Promise.resolve();
    var listener = (step && step.user_command_listener) || this.userCommandListener || '';
    if (listener === this._activeUserCmdListener) return Promise.resolve();
    this._activeUserCmdListener = listener;
    return this._runSilent(installShellProfile('10-listener',
      '__USER_CMD_LISTENER=' + shellQuote(listener) + '; __LAST_HISTCMD=""'));
  };

  // ---------------------------------------------------------------------------
  // post_fileload_setup — silent shell commands run AFTER step files are synced
  //
  // Global commands run first, then per-step. Used by tutorials that need to
  // bring the VM into a state derived from freshly-synced files (e.g. the
  // git-playground replays its build-git.sh here, which means the script's
  // content is the current editor value — so a student can "undo" the last
  // recorded command by deleting a line and clicking Reset Current Step).
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._runPostFileloadSetup = function (step) {
    if (this.config.backend !== 'v86' && this.config.backend !== 'webcontainer') {
      return Promise.resolve();
    }
    var globalCmds = this.postFileloadSetupCommands || [];
    var stepCmds = (step && step.post_fileload_setup) || [];
    var all = globalCmds.concat(stepCmds).map(function (c) { return String(c).trim(); }).filter(Boolean);
    if (all.length === 0) return Promise.resolve();
    return this._runSilent(all.join('\n'));
  };

  TutorialCode.prototype._getStepVisibleFiles = function (step, opts) {
    opts = opts || {};
    var includeStepFiles = opts.includeStepFiles !== false;
    var stepFilePaths = {};
    var seen = {};
    var files = [];
    function add(path) {
      if (!path || seen[path]) return;
      if (!includeStepFiles && stepFilePaths[path]) return;
      seen[path] = true;
      files.push(path);
    }
    if (step && step.files) {
      step.files.forEach(function (f) {
        stepFilePaths[f.path] = true;
        if (includeStepFiles) add(f.path);
      });
    }
    if (step) add(step.open_file);
    if (step && step.watch_files) {
      step.watch_files.forEach(function (path) { add(path); });
    }
    return files;
  };

  TutorialCode.prototype._readBackendFile = function (filename) {
    var self = this;
    if (!filename) return Promise.resolve(null);

    if (self.config.backend === 'v86') {
      if (!self.emulator || !self.booted) return Promise.resolve(null);
      return self.emulator.read_file('/' + filename)
        .then(function (buf) { return new TextDecoder('utf-8').decode(buf); })
        .catch(function () { return null; });
    }

    if (self.config.backend === 'webcontainer' && self._webcontainer) {
      return self._webcontainer.fs.readFile('tutorial/' + filename, 'utf8')
        .then(function (content) {
          if (typeof content === 'string') return content;
          return new TextDecoder('utf-8').decode(content);
        })
        .catch(function () { return null; });
    }

    return Promise.resolve(null);
  };

  TutorialCode.prototype._refreshStepVisibleFiles = function (step, opts) {
    var self = this;
    var files = self._getStepVisibleFiles(step, opts);
    if (files.length === 0) return Promise.resolve();

    var p = Promise.resolve();
    self._suppressAutoSave = true;
    files.forEach(function (filename) {
      p = p.then(function () {
        return self._readBackendFile(filename).then(function (content) {
          if (content === null) return;
          self.openFile(filename, content);
          if (self.editorModels[filename]) {
            self.editorModels[filename].lastSyncContent = content;
          }
        });
      });
    });

    return p.then(function () {
      self._suppressAutoSave = false;
      var target = (step && step.open_file) ||
        (step && step.watch_files && step.watch_files[0]) ||
        (step && step.files && step.files[0] && step.files[0].path);
      if (target && self.editorModels[target]) self._setActiveFile(target);
      self._renderTabs();
    }).catch(function () {
      self._suppressAutoSave = false;
    });
  };

  // ---------------------------------------------------------------------------
  // Persistent step-file sync helper
  //
  // `persistent: true` on a step.files entry opts that file out of the usual
  // reset-overwrites-with-starter behavior: its current EDITOR content is
  // synced to the freshly-restored VM instead. This is what makes "delete
  // the last line in build-git.sh + click Reset" act as an undo in the
  // git-playground without any bespoke undo button.
  // ---------------------------------------------------------------------------

  TutorialCode.prototype._syncStepFiles = function (step, opts) {
    opts = opts || {};
    var allowPersist = opts.allowPersist !== false; // default: respect persistent flag
    var setActive = opts.setActive !== false;
    if (!step || !step.files) return Promise.resolve();
    var self = this;
    var syncs = [];
    self._suppressAutoSave = true;
    step.files.forEach(function (f) {
      if (allowPersist && f.persistent && self.editorModels[f.path]) {
        // Keep current editor content; sync it back to the VM so the
        // just-restored filesystem reflects the student's edits.
        syncs.push(Promise.resolve(self._syncFileToBackend(f.path)));
      } else {
        self.openFile(f.path, f.content, f.language, f);
        syncs.push(Promise.resolve(self._syncFileToBackend(f.path)));
        self._originalContent[f.path] = f.content || '';
      }
    });
    self._suppressAutoSave = false;
    if (setActive && step.open_file) self._setActiveFile(step.open_file);
    return Promise.all(syncs);
  };

  /**
   * Read Git state over RPC, without a shared-file handoff or terminal input.
   * Legacy snapshots can still use their state file, but must never inject
   * refresh commands into an interactive learner shell.
   */
  TutorialCode.prototype._dumpGitState = function () {
    var p = this.gitGraphPath || '/tutorial';
    var cmd = '( cd ' + shellQuote(p) + ' 2>/dev/null && git rev-parse --git-dir >/dev/null 2>&1 && { GIT_OPTIONAL_LOCKS=0; export GIT_OPTIONAL_LOCKS; echo "===LOG==="; git log --all --format="%H|%P|%s|%D" --topo-order 2>/dev/null; echo "===BRANCH==="; git branch 2>/dev/null; echo "===HEAD==="; git symbolic-ref HEAD 2>/dev/null || echo detached; echo "===STATUS==="; git status --porcelain=v1 2>/dev/null; echo "===STASH==="; git stash list 2>/dev/null; } )';
    var self = this;
    return self._probeRPCDaemon().then(function (avail) {
      if (avail) return self._runRPC(cmd);
      if (!self._canRunLegacyBackgroundSerial()) {
        self._logLegacyBackgroundSerialSkip('git graph refresh');
        return;
      }
      return self._runSilent(cmd + ' > ' + shellQuote(p + '/.git/gitgraph_state') + ' 2>/dev/null')
        .then(function () { return undefined; });
    });
  };

  /**
   * Parse the .gitgraph_state file content and render the SVG graph.
   *
   * Sections dumped by __gg_dump:
   *   ===LOG===     git log --all --format="%H|%P|%s|%D" --topo-order
   *   ===BRANCH===  git branch
   *   ===HEAD===    git symbolic-ref HEAD (or "detached")
   *   ===STATUS===  git status --porcelain=v1
   *   ===STASH===   git stash list
   */
  TutorialCode.prototype._renderGitGraphFromText = function (text) {
    var logOutput = '';
    var branchOutput = '';
    var headRef = '';
    var statusOutput = '';
    var stashOutput = '';
    var sections = text.split(/^===(\w+)===$\n?/m);
    for (var i = 0; i < sections.length; i++) {
      if (sections[i] === 'LOG') logOutput = (sections[i + 1] || '').trim();
      else if (sections[i] === 'BRANCH') branchOutput = (sections[i + 1] || '').trim();
      else if (sections[i] === 'HEAD') headRef = (sections[i + 1] || '').trim();
      else if (sections[i] === 'STATUS') statusOutput = (sections[i + 1] || '').replace(/^\n+|\n+$/g, '');
      else if (sections[i] === 'STASH') stashOutput = (sections[i + 1] || '').replace(/^\n+|\n+$/g, '');
    }
    var files = _parseStatusAndStash(statusOutput, stashOutput);
    var data = GitGraph.parseGitState(logOutput, branchOutput, headRef, files);
    if (!this._gitGraph) {
      this._gitGraph = new GitGraph(this.gitGraphContainerEl);
    }
    this._gitGraph.render(data);
    if (this._isGraphDetached && this._isGraphDetached()) {
      this._popoutManager.broadcastGraphUpdate({
        html: this.gitGraphContainerEl.innerHTML || '',
      });
    }
  };

  // Map `git status --porcelain=v1` two-column status codes to the workbench's
  // human-readable status strings. Column 1 is the index (staged) status,
  // column 2 is the working-tree (unstaged) status.
  var _PORCELAIN_STATUS = {
    'M': 'modified', 'A': 'new file', 'D': 'deleted',
    'R': 'renamed',  'C': 'copied',   'T': 'typechange',
    'U': 'unmerged'
  };

  function _parseStatusAndStash(statusOutput, stashOutput) {
    var files = { untracked: [], unstaged: [], staged: [], stashed: [] };

    if (statusOutput) {
      var lines = statusOutput.split('\n');
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (!line || line.length < 3) continue;
        var indexCode = line.charAt(0);
        var workCode = line.charAt(1);
        var path = line.substring(3);
        // Untracked — "?? path"
        if (indexCode === '?' && workCode === '?') {
          files.untracked.push(path);
          continue;
        }
        // Ignored — "!! path" — skip.
        if (indexCode === '!') continue;
        // Renames: porcelain v1 prints "old -> new" in the path slot; use the
        // new name as the displayed path.
        var displayPath = path;
        var arrowIdx = path.indexOf(' -> ');
        if (arrowIdx >= 0) displayPath = path.substring(arrowIdx + 4);
        // A file can appear in both zones (index modified AND further working
        // changes). Emit one row per zone so the user sees both.
        if (indexCode !== ' ' && indexCode !== '?' && _PORCELAIN_STATUS[indexCode]) {
          files.staged.push({ status: _PORCELAIN_STATUS[indexCode], path: displayPath });
        }
        if (workCode !== ' ' && workCode !== '?' && _PORCELAIN_STATUS[workCode]) {
          files.unstaged.push({ status: _PORCELAIN_STATUS[workCode], path: displayPath });
        }
      }
    }

    if (stashOutput) {
      var stashLines = stashOutput.split('\n');
      for (var s = 0; s < stashLines.length; s++) {
        var sLine = stashLines[s];
        if (!sLine) continue;
        // Format: "stash@{N}: WIP on <branch>: <hash> <message>"
        //     or: "stash@{N}: On <branch>: <message>"
        var m = sLine.match(/^(stash@\{\d+\}):\s+(?:WIP on|On)\s+([^:]+):\s*(.*)$/);
        if (m) {
          files.stashed.push({ ref: m[1], branch: m[2].trim(), message: m[3].trim() });
        } else {
          // Fall back to raw line if regex doesn't match.
          files.stashed.push({ ref: 'stash@{' + s + '}', branch: '', message: sLine });
        }
      }
    }

    // Returning an empty `files` object (rather than null) means the workbench
    // always renders in tutorial views, matching the "live git status" promise.
    return files;
  }

  /**
   * FULL refresh: producer-driven dump. Used for: Refresh button clicks,
   * initial _setView, step loads. Backend dispatch:
   *   v86       → direct RPC state (legacy snapshots fall back to their state file)
   *   pyodide   → worker.gitGetState → GitGraph.fromStructured
   * Other backends with gitGraphPath unset are no-ops.
   */
  TutorialCode.prototype._refreshGitGraph = function (options) {
    if (this._isBackgroundSyncPaused()) {
      this._gitGraphRefreshPending = true;
      return;
    }
    // Piggy-back: any codepath that refreshes the graph also refreshes the
    // git gutter. Covers step transitions, apply-solution, setup commands,
    // and external Refresh-button clicks — none of which go through
    // _dispatchGitTermLine where the gutter hook used to live.
    if (this.config.enableGitGutter && !(options && options.fromPrompt)) this._refreshAllGitGutters();
    if (!this.booted || !window.GitGraph) return;
    if (this._gitGraphRefreshing) {
      this._gitGraphRefreshPending = true;
      return;
    }
    this._gitGraphRefreshPending = false;
    var backend = this.config.backend;
    if (backend !== 'v86' && backend !== 'pyodide') return;
    this._gitGraphRefreshing = true;
    var self = this;
    var generation = this._gitGraphRefreshGeneration;
    var safetyTimer = setTimeout(function () {
      if (generation === self._gitGraphRefreshGeneration) self._gitGraphRefreshing = false;
    }, 10000);

    if (backend === 'v86') {
      this._ensureGitGraphPromptHook()
        .then(function () { return self._dumpGitState(); })
        .then(function (text) {
          if (typeof text === 'string') return text;
          var statePath = (self.gitGraphPath || '/tutorial').replace(/^\/tutorial/, '') + '/.git/gitgraph_state';
          return self.emulator.read_file(statePath).then(function (buf) {
            return new TextDecoder('utf-8').decode(buf);
          });
        })
        .then(function (text) {
          if (generation !== self._gitGraphRefreshGeneration || self._isBackgroundSyncPaused()) return;
          clearTimeout(safetyTimer);
          self._gitGraphRefreshing = false;
          var refreshPending = self._gitGraphRefreshPending;
          self._lastGitGraphStateText = text;
          self._gitGraphStateDirty = false;
          self._gitGraphRefreshPending = false;
          self._renderGitGraphFromText(text);
          if (refreshPending) self._refreshGitGraph({ fromPrompt: true });
        })
        .catch(function () {
          clearTimeout(safetyTimer);
          if (generation !== self._gitGraphRefreshGeneration) return;
          self._gitGraphRefreshing = false;
          // A failed transport is not evidence of an empty repository.
          // Preserve the last valid graph and retry at the next prompt.
          self._gitGraphRefreshPending = true;
        });
      return;
    }

    // pyodide
    this._pyodideGetGitState().then(function (state) {
      if (generation !== self._gitGraphRefreshGeneration || self._isBackgroundSyncPaused()) return;
      clearTimeout(safetyTimer);
      self._gitGraphRefreshing = false;
      self._gitGraphStateDirty = false;
      self._gitGraphRefreshPending = false;
      self._renderGitGraphFromState(state);
    }).catch(function () {
      clearTimeout(safetyTimer);
      if (generation === self._gitGraphRefreshGeneration) self._gitGraphRefreshing = false;
    });
  };

  /**
   * LIGHT refresh: producer-driven, no expensive setup. Backend dispatch:
   *   v86       → reads cached .gitgraph_state file via 9p (PROMPT_COMMAND keeps it fresh)
   *   pyodide   → identical to full refresh (worker call is already cheap; no separate cache needed)
   */
  TutorialCode.prototype._lightRefreshGitGraph = function () {
    if (this._isBackgroundSyncPaused() || this._gitGraphStateDirty) {
      this._gitGraphRefreshPending = true;
      return;
    }
    if (!this.booted || !window.GitGraph) return;
    var backend = this.config.backend;
    var self = this;
    var generation = this._gitGraphRefreshGeneration;
    if (backend === 'v86') {
      if (this._lastGitGraphStateText) {
        this._renderGitGraphFromText(this._lastGitGraphStateText);
        return;
      }
      var stateReadPath = (this.gitGraphPath || '/tutorial').replace(/^\/tutorial/, '') + '/.git/gitgraph_state';
      this.emulator.read_file(stateReadPath)
        .then(function (buf) {
          if (generation !== self._gitGraphRefreshGeneration || self._isBackgroundSyncPaused() || self._gitGraphStateDirty) return;
          self._renderGitGraphFromText(new TextDecoder('utf-8').decode(buf));
        })
        .catch(function () { /* file doesn't exist yet — ignore */ });
      return;
    }
    if (backend === 'pyodide') {
      this._pyodideGetGitState().then(function (state) {
        if (generation !== self._gitGraphRefreshGeneration || self._isBackgroundSyncPaused() || self._gitGraphStateDirty) return;
        self._renderGitGraphFromState(state);
      }).catch(function () { /* repo not initialized yet — ignore */ });
    }
  };

  // ---------------------------------------------------------------------------
  // Make DAG refresh — analog of git graph but parses `make -pn` output.
  // ---------------------------------------------------------------------------

  function _shellQuoteForMake(s) {
    // Reuse the same shell-quoting logic git_graph uses; falls back to
    // single-quoting if no helper is available.
    return "'" + String(s).replace(/'/g, "'\\''") + "'";
  }

  /**
   * Build the dump command. Captures three sections separated by ===NAME===
   * lines, matching what MakeGraph.parseMakeDb expects:
   *
   *   ===FILES===   Make's parsed dependency database (`make -pn`'s "# Files" block)
   *   ===PHONY===   Lines from the Makefile starting with .PHONY
   *   ===MTIMES===  filename|epoch_seconds, one per regular file in the dir
   *
   * If `make` itself errors out (no Makefile, syntax error, etc.), the
   * FILES section will be empty and the renderer will show an empty-state
   * message instead of a broken graph.
   */
  TutorialCode.prototype._buildMakeDagDumpCommand = function () {
    var p = this._activeMakeDagPath() || '/tutorial';
    var statePath = p.replace(/\/$/, '') + '/.makedag_state';
    return (
      '( cd ' + _shellQuoteForMake(p) + ' 2>/dev/null && ' +
      '{ ' +
      'echo "===FILES==="; ' +
      // -pn dumps the whole database without running anything; --no-builtin-rules
      // strips the noise of GCC's implicit catalog so the graph stays focused.
      // sed extracts only the "# Files" stanza (target-prereq listings).
      'make -pn --no-builtin-rules 2>/dev/null | sed -n "/^# Files$/,/^# files hash-table stats:/p"; ' +
      'echo "===PHONY==="; ' +
      'grep -E "^\\.PHONY" Makefile 2>/dev/null; ' +
      'echo "===MTIMES==="; ' +
      'find . -maxdepth 1 -type f -printf "%f|%T@\\n" 2>/dev/null; ' +
      '} > ' + _shellQuoteForMake(statePath) + ' 2>/dev/null ' +
      ')'
    );
  };

  /**
   * Run the dump command in v86, then re-render. Equivalent of
   * _refreshGitGraph for the Make pane.
   */
  TutorialCode.prototype._refreshMakeDag = function () {
    if (!this.makeDagPath) return Promise.resolve();
    if (!this._activeMakeDagPath()) return Promise.resolve();
    if (this.config.backend !== 'v86') return Promise.resolve();
    if (this._makeDagRefreshing) return Promise.resolve();
    var self = this;
    self._makeDagRefreshing = true;
    var cmd = this._buildMakeDagDumpCommand();
    var done = function () { self._makeDagRefreshing = false; };
    return this._probeRPCDaemon().then(function (avail) {
      var p = avail
        ? self._runRPC(cmd)
        : (self._canRunLegacyBackgroundSerial()
            ? self._runSilent(cmd)
            : Promise.resolve());
      return p.then(function () {
        done();
        return self._lightRefreshMakeDag();
      }, function () { done(); });
    });
  };

  /**
   * Read the cached state file (if any) and re-render without re-running
   * the dump. Called from the view toggle and the auto-refresh hook to
   * avoid the "blank pane on first open" flash.
   */
  TutorialCode.prototype._lightRefreshMakeDag = function () {
    if (!this.makeDagPath || !window.MakeGraph || !this.makeDagContainerEl) return;
    if (this.config.backend !== 'v86') return;
    var self = this;
    var activePath = this._activeMakeDagPath();
    if (!activePath) return;
    var statePath = activePath.replace(/^\/tutorial/, '').replace(/\/$/, '') + '/.makedag_state';
    if (this._lastMakeDagStateText && this._lastMakeDagStatePath === activePath) {
      this._renderMakeDagFromText(this._lastMakeDagStateText);
    }
    if (!this.emulator || typeof this.emulator.read_file !== 'function') return;
    this.emulator.read_file(statePath)
      .then(function (buf) {
        var text = new TextDecoder('utf-8').decode(buf);
        self._lastMakeDagStateText = text;
        self._lastMakeDagStatePath = activePath;
        self._renderMakeDagFromText(text);
      })
      .catch(function () {
        // No state file yet — render empty placeholder.
        if (!self._lastMakeDagStateText || self._lastMakeDagStatePath !== activePath) {
          self._renderMakeDagFromText('');
        }
      });
  };

  /**
   * Parse + render. Wires node clicks to "open Makefile, jump to line".
   */
  TutorialCode.prototype._renderMakeDagFromText = function (text) {
    if (!this.makeDagContainerEl || !window.MakeGraph) return;
    var activePath = this._activeMakeDagPath() || this.makeDagPath || '/tutorial';
    var data = window.MakeGraph.parseMakeDb(text || '');
    if (!this._makeDag) {
      this._makeDag = new window.MakeGraph(this.makeDagContainerEl, {
        dirLabel: activePath || '',
      });
      var self = this;
      this._makeDag.onNodeClick(function (detail) {
        // Open the Makefile and jump to the rule's line, if known.
        if (!detail || !detail.line) return;
        var makefilePath = (self._activeMakeDagPath() || '/tutorial').replace(/\/$/, '') + '/Makefile';
        try {
          if (typeof self.openFile === 'function') self.openFile(makefilePath);
          if (self.editor && self.editor.revealLineInCenter) {
            self.editor.revealLineInCenter(detail.line);
            self.editor.setPosition({ lineNumber: detail.line, column: 1 });
          }
          self._setView('editor');
        } catch (e) { /* non-fatal */ }
      });
    } else {
      this._makeDag.options.dirLabel = activePath || '';
    }
    this._makeDag.render(data);
  };

  /**
   * Developer diagnostic — dumps the v86 VM clock state to the browser
   * console. Call as `window._tutorial._debugMakeDag()` if you suspect the
   * clock-sync fallback is not taking effect.
   */
  TutorialCode.prototype._debugMakeDag = function () {
    if (this.config.backend !== 'v86' || !this.emulator) {
      console.log('[make-dag] not a v86 tutorial, skipping');
      return Promise.resolve();
    }
    var self = this;
    return Promise.resolve()
      .then(function () {
        var p = self._activeMakeDagPath() || '/tutorial';
        var cmd =
          'echo "vm_now=$(date +%s)"; ' +
          'echo "host_via_9p_file_mtime="; find ' + _shellQuoteForMake(p) +
          ' -maxdepth 1 -type f -printf "  %f|%T@|%T+\\n" 2>/dev/null';
        return self._runRPC(cmd).then(function (out) {
          if (out && out.stdout) console.log('[make-dag] live state:\n' + out.stdout);
        }).catch(function () {});
      });
  };

  /**
   * Auto-refresh hook — fires from the shell-prompt detector and from
   * file-save signals so the graph reflects the *current* Makefile state
   * within ~50ms of every change.
   */
  TutorialCode.prototype._maybeAutoRefreshMakeDag = function () {
    if (!this.makeDagPath) return;
    if (!this._activeMakeDagPath()) return;
    if (this._isBackgroundSyncPaused && this._isBackgroundSyncPaused()) return;
    if (this._currentView === 'make_dag' && this.booted) {
      var self = this;
      clearTimeout(this._makeDagAutoRefreshTimer);
      this._makeDagAutoRefreshTimer = setTimeout(function () {
        self._refreshMakeDag();
      }, 80);
    }
  };

  // Render from a pre-built structured state (used by the pyodide path).
  // Mirrors _renderGitGraphFromText's tail half, just bypassing the parser.
  TutorialCode.prototype._renderGitGraphFromState = function (state) {
    var data = window.GitGraph.fromStructured(state || {
      commits: [], branches: [],
      head: { ref: null, hash: null, detached: false },
      files: { untracked: [], unstaged: [], staged: [], stashed: [] },
    });
    if (!this._gitGraph) {
      this._gitGraph = new GitGraph(this.gitGraphContainerEl);
    }
    this._gitGraph.render(data);
    if (this._isGraphDetached && this._isGraphDetached()) {
      this._popoutManager.broadcastGraphUpdate({
        html: this.gitGraphContainerEl.innerHTML || '',
      });
    }
  };

  // Ask the pyodide worker for the current git state. Returns a structured
  // object directly (no text round-trip).
  TutorialCode.prototype._pyodideGetGitState = function () {
    var self = this;
    var dir = this.gitGraphPath || '/tutorial';
    return new Promise(function (resolve, reject) {
      self._postWorker({ type: 'gitGetState', dir: dir }, function (msg) {
        if (msg.type === 'git_state') resolve(msg.state);
        else reject(new Error(msg.message || 'gitGetState failed'));
      });
    });
  };

  // ---------------------------------------------------------------------------
  // Pyodide git terminal — xterm-based, JS-side router → iso-git in worker
  //
  // Lightweight by design: tokenize a line, dispatch on `git`, `cd`, `ls`,
  // `pwd`, `clear`, `help` and reject everything else. No pipes, globs, env
  // vars, or subshells. Monaco edits flow into the FS via _flushAllToFS()
  // before any read-side git command; iso-git's mutated paths come back via
  // worker.git_run_done and we refresh Monaco models from FS.
  // ---------------------------------------------------------------------------

  // Toggle the shared bottom panel between Output and Terminal views.
  // Idempotent — safe to call from view changes or tab clicks.
  TutorialCode.prototype._showOutputTermPanel = function (panel) {
    var tabs = this.root.querySelectorAll('.tvm-out-term-tab');
    if (tabs.length === 0) return; // tutorial without the tabbed panel
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-panel') === panel);
    }
    var outView = this.root.querySelector('.tvm-out-term-tabbed > .tvm-output-view');
    var termView = this.root.querySelector('.tvm-out-term-tabbed > .tvm-terminal-view');
    if (outView)  outView.style.display  = (panel === 'output')   ? 'flex' : 'none';
    if (termView) termView.style.display = (panel === 'terminal') ? 'flex' : 'none';
    // xterm needs a fit() after the container becomes visible.
    if (panel === 'terminal' && this.gitTerm && this.gitTermFitAddon) {
      var self = this;
      setTimeout(function () { try { self.gitTermFitAddon.fit(); self.gitTerm.focus(); } catch (e) {} }, 30);
    }
  };

  TutorialCode.prototype._initGitTerminal = function () {
    if (!this.gitGraphPath || this.config.backend === 'v86') return;
    var container = this.root.querySelector('.tvm-git-terminal-container');
    if (!container || this.gitTerm) return;

    var TermClass = window.Terminal;
    if (!TermClass) return;
    var isDark = this._isDarkMode();
    this.gitTerm = new TermClass({
      cursorBlink: true,
      fontSize: this.config.fontSize - 1,
      fontFamily: "'Fira Code', 'Cascadia Code', Menlo, monospace",
      theme: isDark ? THEMES.dark.xterm : THEMES.light.xterm,
      scrollback: 5000,
      convertEol: true,
      // Treat macOS Option as Meta so Option+B/F/Left/Right/Backspace generate
      // ESC-prefixed sequences that we can interpret as readline word ops.
      macOptionIsMeta: true,
    });
    var FitAddonClass = (window.FitAddon && window.FitAddon.FitAddon)
      ? window.FitAddon.FitAddon : window.FitAddon;
    this.gitTermFitAddon = new FitAddonClass();
    this.gitTerm.loadAddon(this.gitTermFitAddon);
    this.gitTerm.open(container);

    var self = this;
    setTimeout(function () { try { self.gitTermFitAddon.fit(); } catch (e) {} }, 100);
    if (window.ResizeObserver) {
      var t;
      var ro = new ResizeObserver(function () {
        clearTimeout(t);
        t = setTimeout(function () { try { self.gitTermFitAddon.fit(); } catch (e) {} }, 50);
      });
      ro.observe(container);
    }

    // Per-terminal CWD so `cd subdir` then `git add foo.py` resolves correctly.
    this._gitTermCwd = this.gitGraphPath || '/tutorial';
    this._gitTermLineBuf = '';
    this._gitTermCursorPos = 0;
    this._gitTermHistory = [];      // past commands, oldest first
    this._gitTermHistoryIdx = -1;   // -1 = composing new line; 0..N-1 = browsing
    this._gitTermStashedLine = '';  // line being composed when up-arrow grabbed history
    this._gitTermBusy = false;
    // xterm-js can deliver an ESC sequence chunked across calls (\x1b alone,
    // then [A on the next tick). Carry partial sequences across invocations
    // so arrow keys work reliably.
    this._gitTermEscPending = '';
    // Single-slot kill ring populated by Ctrl+W / Ctrl+U / Ctrl+K and the
    // Alt-Backspace / Alt-Delete word kills; consumed by Ctrl+Y (yank).
    this._gitTermKillRing = '';

    this.gitTerm.onData(function (data) { self._gitTermOnData(data); });

    // Translate macOS Cmd+arrow / Cmd+Backspace / Cmd+Delete chords to their
    // readline equivalents. Browsers and the OS would otherwise consume
    // Cmd+Left (back-nav), so we have to intercept at the keydown layer.
    // attachCustomKeyEventHandler returns false to tell xterm.js to drop the
    // event after we've handled it ourselves.
    if (typeof this.gitTerm.attachCustomKeyEventHandler === 'function') {
      this.gitTerm.attachCustomKeyEventHandler(function (ev) {
        if (self._handleClipboardPasteShortcut(self.gitTerm, ev)) return false;
        if (ev.type !== 'keydown') return true;
        if (!ev.metaKey || ev.ctrlKey || ev.altKey) return true;
        // Preserve clipboard / select-all / find-in-page chords.
        var k = ev.key;
        if (k === 'c' || k === 'C' || k === 'v' || k === 'V'
            || k === 'a' || k === 'A' || k === 'f' || k === 'F'
            || k === 'x' || k === 'X' || k === 'z' || k === 'Z'
            || k === '+' || k === '-' || k === '=' || k === '0') {
          return true;
        }
        if (k === 'ArrowLeft')   { self._gitCursorHome();         ev.preventDefault(); return false; }
        if (k === 'ArrowRight')  { self._gitCursorEnd();          ev.preventDefault(); return false; }
        if (k === 'Backspace')   { self._gitKillLine();           ev.preventDefault(); return false; }
        if (k === 'Delete')      { self._gitKillToEnd();          ev.preventDefault(); return false; }
        return true;
      });
    }

    this._writeGitPrompt();
  };

  TutorialCode.prototype._writeGitPrompt = function () {
    if (!this.gitTerm) return;
    var rel = this._gitTermCwd.replace(/^\/tutorial/, '~') || '~';
    this.gitTerm.write('\x1b[1;32mstudent\x1b[0m:\x1b[1;34m' + rel + '\x1b[0m$ ');
  };

  // Readline-style input handling: cursor movement (←/→/Home/End), history
  // (↑/↓), inline insert/delete, Ctrl+U (kill line), Ctrl+L (clear screen).
  // xterm sends multi-byte escape sequences for arrow keys; we scan the
  // incoming `data` chunk and interpret each token before mutating state.
  TutorialCode.prototype._gitTermOnData = function (data) {
    if (!this.gitTerm) return;
    if (this._gitTermBusy) return; // ignore typing while a command is dispatching
    var self = this;
    // Prepend any incomplete escape sequence carried over from the previous
    // delivery — xterm chunks key events arbitrarily.
    if (this._gitTermEscPending) {
      data = this._gitTermEscPending + data;
      this._gitTermEscPending = '';
    }
    var i = 0;
    while (i < data.length) {
      var ch = data.charAt(i);

      // ---- ESC sequences (arrow keys, Home, End, Delete, word ops) -------
      if (ch === '\x1b') {
        // Need at least 2 more bytes (intro + final). If we don't have them,
        // stash everything from `i` and wait for the next chunk.
        if (i + 1 >= data.length) { this._gitTermEscPending = data.substring(i); break; }
        var seq2 = data.charAt(i + 1);
        if (seq2 === '[') {
          if (i + 2 >= data.length) { this._gitTermEscPending = data.substring(i); break; }
          var seq3 = data.charAt(i + 2);
          if (seq3 === 'A') { this._gitHistoryPrev(); i += 3; continue; }
          if (seq3 === 'B') { this._gitHistoryNext(); i += 3; continue; }
          if (seq3 === 'C') { this._gitCursorRight(); i += 3; continue; }
          if (seq3 === 'D') { this._gitCursorLeft(); i += 3; continue; }
          if (seq3 === 'H') { this._gitCursorHome(); i += 3; continue; }
          if (seq3 === 'F') { this._gitCursorEnd(); i += 3; continue; }
          // Delete = `\x1b[3~`. With Ctrl/Alt: `\x1b[3;5~` / `\x1b[3;3~`.
          if (seq3 === '3') {
            if (i + 3 >= data.length) { this._gitTermEscPending = data.substring(i); break; }
            if (data.charAt(i + 3) === '~') { this._gitDeleteForward(); i += 4; continue; }
            if (data.charAt(i + 3) === ';') {
              if (i + 5 >= data.length) { this._gitTermEscPending = data.substring(i); break; }
              var dmod = data.charAt(i + 4);
              if (data.charAt(i + 5) === '~') {
                // 3 = Alt, 5 = Ctrl, 7 = Ctrl+Alt — all forward-delete a word.
                if (dmod === '3' || dmod === '5' || dmod === '7') { this._gitDeleteWordForward(); i += 6; continue; }
                // Plain shift/etc. modifiers — fall through to forward-delete.
                this._gitDeleteForward(); i += 6; continue;
              }
            }
          }
          // Modifier-arrow / modifier-Home / modifier-End: `\x1b[1;<mod><dir>`.
          //   <mod> 2=Shift  3=Alt  4=Alt+Shift  5=Ctrl  6=Ctrl+Shift  7=Ctrl+Alt
          if (seq3 === '1') {
            if (i + 3 >= data.length) { this._gitTermEscPending = data.substring(i); break; }
            if (data.charAt(i + 3) === ';') {
              if (i + 5 >= data.length) { this._gitTermEscPending = data.substring(i); break; }
              var mod = data.charAt(i + 4);
              var dir = data.charAt(i + 5);
              var isWordMod = (mod === '3' || mod === '4' || mod === '5' || mod === '6' || mod === '7');
              if (dir === 'D') {
                if (isWordMod) this._gitWordLeft(); else this._gitCursorLeft();
                i += 6; continue;
              }
              if (dir === 'C') {
                if (isWordMod) this._gitWordRight(); else this._gitCursorRight();
                i += 6; continue;
              }
              if (dir === 'H') { this._gitCursorHome(); i += 6; continue; }
              if (dir === 'F') { this._gitCursorEnd();  i += 6; continue; }
              // Unknown modified function key — skip the whole sequence.
              i += 6; continue;
            }
          }
          // Unknown CSI: skip up to a final byte (letter or '~'). If we run
          // out of bytes, stash and wait.
          var j = i + 2;
          while (j < data.length && !/[a-zA-Z~]/.test(data.charAt(j))) j++;
          if (j >= data.length) { this._gitTermEscPending = data.substring(i); break; }
          i = j + 1;
          continue;
        }
        if (seq2 === 'O') {
          if (i + 2 >= data.length) { this._gitTermEscPending = data.substring(i); break; }
          var seq3b = data.charAt(i + 2);
          if (seq3b === 'H') { this._gitCursorHome(); i += 3; continue; }
          if (seq3b === 'F') { this._gitCursorEnd(); i += 3; continue; }
          i += 3; // unknown SS3
          continue;
        }
        // Alt-prefixed letter / control: readline word-edit family.
        //   ESC b / ESC B          → word backward
        //   ESC f / ESC F          → word forward
        //   ESC d / ESC D          → delete word forward
        //   ESC <DEL> / ESC <BS>   → delete word backward (Option+Backspace)
        //   ESC .  /  ESC _        → yank last arg of previous history entry
        //                              (repeated press cycles further back)
        //   ESC c / ESC u / ESC l  → capitalize / uppercase / lowercase word
        if (seq2 === 'b' || seq2 === 'B')      { this._gitWordLeft();              i += 2; continue; }
        if (seq2 === 'f' || seq2 === 'F')      { this._gitWordRight();             i += 2; continue; }
        if (seq2 === 'd' || seq2 === 'D')      { this._gitDeleteWordForward();     i += 2; continue; }
        if (seq2 === '\x7f' || seq2 === '\b')  { this._gitDeleteWordBackward();    i += 2; continue; }
        if (seq2 === '.' || seq2 === '_')      { this._gitYankLastArg();           i += 2; continue; }
        if (seq2 === 'c' || seq2 === 'C')      { this._gitTransformWord('cap');    i += 2; continue; }
        if (seq2 === 'u' || seq2 === 'U')      { this._gitTransformWord('upper');  i += 2; continue; }
        if (seq2 === 'l' || seq2 === 'L')      { this._gitTransformWord('lower');  i += 2; continue; }
        // Unknown ESC introducer — drop ESC + next byte
        i += 2;
        continue;
      }

      // ---- Control characters --------------------------------------------
      if (ch === '\r' || ch === '\n') {
        var rawLine = this._gitTermLineBuf;
        this.gitTerm.write('\r\n');
        // History expansion: !!, !$, !^, !* are substituted before dispatch.
        // Bash echoes the expanded form; we do the same so learners can see
        // what they actually invoked.
        var expanded = this._gitExpandHistory(rawLine);
        var line = expanded.line;
        if (expanded.changed) {
          this.gitTerm.write(line + '\r\n');
        }
        if (line.trim().length) {
          this._gitTermHistory.push(line);
        }
        this._gitTermLineBuf = '';
        this._gitTermCursorPos = 0;
        this._gitTermHistoryIdx = -1;
        this._gitTermStashedLine = '';
        this._gitYankNthState = null;
        this._dispatchGitTermLine(line).then(function () {
          self._writeGitPrompt();
        });
        return;
      }
      if (ch === '\x7f' || ch === '\b') { this._gitDeleteBackward();    i++; continue; }
      if (ch === '\x09')                { this._gitTermTabComplete();   i++; continue; } // Tab
      if (ch === '\x01')                { this._gitCursorHome();        i++; continue; } // Ctrl+A
      if (ch === '\x05')                { this._gitCursorEnd();         i++; continue; } // Ctrl+E
      if (ch === '\x02')                { this._gitCursorLeft();        i++; continue; } // Ctrl+B
      if (ch === '\x06')                { this._gitCursorRight();       i++; continue; } // Ctrl+F
      if (ch === '\x0b')                { this._gitKillToEnd();         i++; continue; } // Ctrl+K
      if (ch === '\x15')                { this._gitKillLine();          i++; continue; } // Ctrl+U
      if (ch === '\x17')                { this._gitDeleteWordBackward();i++; continue; } // Ctrl+W
      if (ch === '\x14')                { this._gitTransposeChars();    i++; continue; } // Ctrl+T
      if (ch === '\x0e')                { this._gitHistoryNext();       i++; continue; } // Ctrl+N
      if (ch === '\x10')                { this._gitHistoryPrev();       i++; continue; } // Ctrl+P
      if (ch === '\x19')                { this._gitYank();              i++; continue; } // Ctrl+Y
      if (ch === '\x0c')                { this._gitClearScreen();       i++; continue; } // Ctrl+L
      if (ch === '\x04')                { i++; continue; }                                // Ctrl+D (ignore EOF)
      if (ch === '\x03')                { this._gitTermLineBuf = ''; this._gitTermCursorPos = 0; this.gitTerm.write('^C\r\n'); this._writeGitPrompt(); return; } // Ctrl+C
      if (ch < ' ')                     { i++; continue; }                                // ignore other ctrls

      // ---- Printable: insert at cursor -----------------------------------
      this._gitInsertChar(ch);
      i++;
    }
  };

  // ---- Line-edit primitives. Each updates _gitTermLineBuf + cursor and
  // emits the smallest possible xterm escape sequence to keep the visible
  // line in sync.
  TutorialCode.prototype._gitInsertChar = function (ch) {
    var pos = this._gitTermCursorPos;
    var buf = this._gitTermLineBuf;
    var tail = buf.substring(pos);
    this._gitTermLineBuf = buf.substring(0, pos) + ch + tail;
    this._gitTermCursorPos = pos + 1;
    if (tail.length === 0) {
      this.gitTerm.write(ch);
    } else {
      // Print char + tail, then walk cursor back over the tail.
      this.gitTerm.write(ch + tail + this._cursorBack(tail.length));
    }
  };

  TutorialCode.prototype._gitDeleteBackward = function () {
    var pos = this._gitTermCursorPos;
    if (pos === 0) return;
    var buf = this._gitTermLineBuf;
    var tail = buf.substring(pos);
    this._gitTermLineBuf = buf.substring(0, pos - 1) + tail;
    this._gitTermCursorPos = pos - 1;
    // Walk cursor left, rewrite tail, blank the trailing column, walk back.
    this.gitTerm.write('\b' + tail + ' ' + this._cursorBack(tail.length + 1));
  };

  TutorialCode.prototype._gitDeleteForward = function () {
    var pos = this._gitTermCursorPos;
    var buf = this._gitTermLineBuf;
    if (pos >= buf.length) return;
    var newTail = buf.substring(pos + 1);
    this._gitTermLineBuf = buf.substring(0, pos) + newTail;
    // Rewrite tail, blank trailing column, walk back.
    this.gitTerm.write(newTail + ' ' + this._cursorBack(newTail.length + 1));
  };

  TutorialCode.prototype._gitCursorLeft = function () {
    if (this._gitTermCursorPos > 0) {
      this._gitTermCursorPos--;
      this.gitTerm.write('\b');
    }
  };

  TutorialCode.prototype._gitCursorRight = function () {
    if (this._gitTermCursorPos < this._gitTermLineBuf.length) {
      this._gitTermCursorPos++;
      this.gitTerm.write('\x1b[C');
    }
  };

  TutorialCode.prototype._gitCursorHome = function () {
    if (this._gitTermCursorPos > 0) {
      this.gitTerm.write(this._cursorBack(this._gitTermCursorPos));
      this._gitTermCursorPos = 0;
    }
  };

  TutorialCode.prototype._gitCursorEnd = function () {
    var d = this._gitTermLineBuf.length - this._gitTermCursorPos;
    if (d > 0) {
      this.gitTerm.write('\x1b[' + d + 'C');
      this._gitTermCursorPos = this._gitTermLineBuf.length;
    }
  };

  TutorialCode.prototype._gitKillLine = function () {
    var killed = this._gitTermLineBuf;
    this._gitCursorHome();
    this.gitTerm.write('\x1b[K');
    this._gitTermLineBuf = '';
    this._gitTermCursorPos = 0;
    if (killed) this._gitTermKillRing = killed;
  };

  TutorialCode.prototype._gitKillToEnd = function () {
    var buf = this._gitTermLineBuf;
    var pos = this._gitTermCursorPos;
    var killed = buf.substring(pos);
    this._gitTermLineBuf = buf.substring(0, pos);
    this.gitTerm.write('\x1b[K');
    if (killed) this._gitTermKillRing = killed;
  };

  // ---- Word-aware ops -----------------------------------------------------
  // A "word" here is a maximal run of [A-Za-z0-9_]. Mirrors readline's
  // default; matches what bash / zsh / iTerm do for Option+arrow / Alt+B / etc.
  TutorialCode.prototype._gitFindWordStartLeft = function (pos) {
    var buf = this._gitTermLineBuf;
    if (pos <= 0) return 0;
    // Skip non-word chars to the left of the cursor.
    while (pos > 0 && !/\w/.test(buf.charAt(pos - 1))) pos--;
    // Then skip word chars until we hit a boundary.
    while (pos > 0 && /\w/.test(buf.charAt(pos - 1))) pos--;
    return pos;
  };

  TutorialCode.prototype._gitFindWordEndRight = function (pos) {
    var buf = this._gitTermLineBuf;
    var len = buf.length;
    if (pos >= len) return len;
    // Skip non-word chars to the right of the cursor.
    while (pos < len && !/\w/.test(buf.charAt(pos))) pos++;
    // Then skip word chars until we hit a boundary.
    while (pos < len && /\w/.test(buf.charAt(pos))) pos++;
    return pos;
  };

  TutorialCode.prototype._gitWordLeft = function () {
    var target = this._gitFindWordStartLeft(this._gitTermCursorPos);
    var d = this._gitTermCursorPos - target;
    if (d <= 0) return;
    this.gitTerm.write(this._cursorBack(d));
    this._gitTermCursorPos = target;
  };

  TutorialCode.prototype._gitWordRight = function () {
    var target = this._gitFindWordEndRight(this._gitTermCursorPos);
    var d = target - this._gitTermCursorPos;
    if (d <= 0) return;
    this.gitTerm.write('\x1b[' + d + 'C');
    this._gitTermCursorPos = target;
  };

  TutorialCode.prototype._gitDeleteWordBackward = function () {
    var pos = this._gitTermCursorPos;
    var target = this._gitFindWordStartLeft(pos);
    if (target >= pos) return;
    var buf = this._gitTermLineBuf;
    var killed = buf.substring(target, pos);
    var tail = buf.substring(pos);
    this._gitTermLineBuf = buf.substring(0, target) + tail;
    this._gitTermCursorPos = target;
    var del = pos - target;
    // Walk left, rewrite tail, blank the now-vacant columns, walk back.
    this.gitTerm.write(
      this._cursorBack(del) + tail
      + new Array(del + 1).join(' ')
      + this._cursorBack(tail.length + del)
    );
    this._gitTermKillRing = killed;
  };

  TutorialCode.prototype._gitDeleteWordForward = function () {
    var pos = this._gitTermCursorPos;
    var target = this._gitFindWordEndRight(pos);
    if (target <= pos) return;
    var buf = this._gitTermLineBuf;
    var killed = buf.substring(pos, target);
    var tail = buf.substring(target);
    this._gitTermLineBuf = buf.substring(0, pos) + tail;
    var del = target - pos;
    this.gitTerm.write(
      tail + new Array(del + 1).join(' ')
      + this._cursorBack(tail.length + del)
    );
    this._gitTermKillRing = killed;
  };

  // Swap the char before the cursor with the char at the cursor, then advance.
  // At end-of-line, swap the two chars before the cursor (readline behavior).
  TutorialCode.prototype._gitTransposeChars = function () {
    var buf = this._gitTermLineBuf;
    var pos = this._gitTermCursorPos;
    if (buf.length < 2) return;
    if (pos === 0) return;
    var a, b, newPos;
    if (pos >= buf.length) {
      a = buf.charAt(pos - 2); b = buf.charAt(pos - 1);
      this._gitTermLineBuf = buf.substring(0, pos - 2) + b + a;
      newPos = pos;
      this.gitTerm.write('\b\b' + b + a);
    } else {
      a = buf.charAt(pos - 1); b = buf.charAt(pos);
      this._gitTermLineBuf = buf.substring(0, pos - 1) + b + a + buf.substring(pos + 1);
      newPos = pos + 1;
      this.gitTerm.write('\b' + b + a);
    }
    this._gitTermCursorPos = newPos;
  };

  // Insert the most recently killed text at the cursor.
  TutorialCode.prototype._gitYank = function () {
    var s = this._gitTermKillRing;
    if (!s) return;
    for (var k = 0; k < s.length; k++) this._gitInsertChar(s.charAt(k));
  };

  // Bash's Alt+. : insert the last argument of the most recent history entry.
  // Repeated immediate presses cycle further back through history.
  TutorialCode.prototype._gitYankLastArg = function () {
    var hist = this._gitTermHistory;
    if (!hist.length) return;
    var state = this._gitYankNthState;
    var sameSpot = state
      && state.endPos === this._gitTermCursorPos
      && state.lastBuf === this._gitTermLineBuf;
    var idx = sameSpot ? state.idx - 1 : hist.length - 1;
    if (idx < 0) return; // ran out of history
    var prev = hist[idx];
    var args = this._gitTokenize(prev);
    var lastArg = args.length ? args[args.length - 1] : '';
    if (sameSpot && state.insertedLen) {
      // Remove the previous insertion before adding the next candidate.
      for (var d = 0; d < state.insertedLen; d++) this._gitDeleteBackward();
    }
    var startPos = this._gitTermCursorPos;
    for (var k = 0; k < lastArg.length; k++) this._gitInsertChar(lastArg.charAt(k));
    this._gitYankNthState = {
      idx: idx,
      startPos: startPos,
      endPos: this._gitTermCursorPos,
      insertedLen: lastArg.length,
      lastBuf: this._gitTermLineBuf,
    };
  };

  // Alt+U / Alt+L / Alt+C — uppercase, lowercase, or capitalize the next word
  // starting at the cursor (readline behavior).
  TutorialCode.prototype._gitTransformWord = function (mode) {
    var pos = this._gitTermCursorPos;
    var target = this._gitFindWordEndRight(pos);
    if (target <= pos) return;
    var buf = this._gitTermLineBuf;
    // Skip leading non-word chars so the transform applies to the actual word,
    // matching readline.
    var s = pos;
    while (s < target && !/\w/.test(buf.charAt(s))) s++;
    if (s >= target) { this._gitTermCursorPos = target; this.gitTerm.write('\x1b[' + (target - pos) + 'C'); return; }
    var before = buf.substring(0, s);
    var word = buf.substring(s, target);
    var after = buf.substring(target);
    var transformed;
    if (mode === 'upper')      transformed = word.toUpperCase();
    else if (mode === 'lower') transformed = word.toLowerCase();
    else                       transformed = word.charAt(0).toUpperCase() + word.substring(1).toLowerCase();
    this._gitTermLineBuf = before + transformed + after;
    // Redraw from the original cursor position to end of word, then walk
    // cursor to end of word (matches readline placement).
    var redraw = buf.substring(pos, s) + transformed;
    this.gitTerm.write(redraw);
    this._gitTermCursorPos = target;
  };

  // Apply bash-style history expansion to a freshly-typed line: `!!` becomes
  // the previous command, `!$` the last word of the previous command, `!^`
  // the first argument. If anything was substituted, the expanded line is
  // echoed before being dispatched (also matching bash).
  TutorialCode.prototype._gitExpandHistory = function (line) {
    if (line.indexOf('!') === -1) return { line: line, changed: false };
    var hist = this._gitTermHistory;
    var prev = hist.length ? hist[hist.length - 1] : '';
    var prevArgs = prev ? this._gitTokenize(prev) : [];
    var changed = false;
    var out = line.replace(/!!|!\$|!\^|!\*/g, function (m) {
      if (!prev) return m;
      changed = true;
      if (m === '!!') return prev;
      if (m === '!$') return prevArgs.length ? prevArgs[prevArgs.length - 1] : '';
      if (m === '!^') return prevArgs.length > 1 ? prevArgs[1] : '';
      if (m === '!*') return prevArgs.length > 1 ? prevArgs.slice(1).join(' ') : '';
      return m;
    });
    return { line: out, changed: changed };
  };

  // ---- Tab completion -------------------------------------------------------
  //
  // Contexts and candidates:
  //   [empty / first word]          → all known commands
  //   git <Tab>                     → git subcommands
  //   git <sub> ... <Tab>           → file paths in the working tree
  //   <unix-cmd> ... <Tab>          → file paths in the working tree
  //
  // Single match → insert remainder inline.
  // Multiple matches → complete to the common prefix; if already at common
  //   prefix (or second Tab at same position), list all on a new line.

  var _GIT_SUBCOMMANDS = [
    'add','am','annotate','apply','archive','bisect','blame','branch',
    'cat-file','checkout','cherry-pick','clean','clone','commit','config',
    'describe','diff','fetch','for-each-ref','fsck','gc','grep','help',
    'init','log','ls-files','ls-remote','ls-tree','merge','merge-base',
    'mv','notes','prune','pull','push','rebase','reflog','remote',
    'repack','reset','restore','revert','rev-list','rev-parse','revert',
    'rm','show','show-ref','stash','status','submodule','switch','symbolic-ref',
    'tag','update-ref','verify-commit','version','whatchanged',
  ];
  var _ALL_COMMANDS = [
    'git','ls','cat','echo','head','tail','grep','find','wc','diff',
    'sort','uniq','mkdir','rmdir','rm','cp','mv','touch','which',
    'pwd','cd','clear','help','env','printf','date','basename','dirname',
    'realpath','true','false','python','python3','pytest',
  ];

  TutorialCode.prototype._gitTermTabComplete = function () {
    var self = this;
    var buf = this._gitTermLineBuf;
    var cursor = this._gitTermCursorPos;
    var lineUpToCursor = buf.substring(0, cursor);

    // Tokenise the text up to the cursor.
    var tokens = this._gitTokenize(lineUpToCursor);
    var onSpace = lineUpToCursor.length > 0 && /\s$/.test(lineUpToCursor);
    var currentWord = (!onSpace && tokens.length) ? tokens[tokens.length - 1] : '';
    var priorTokens = (!onSpace && tokens.length) ? tokens.slice(0, -1) : tokens;

    var doubleTab = (this._lastTabLine === lineUpToCursor);
    this._lastTabLine = lineUpToCursor;

    var promise;
    if (priorTokens.length === 0) {
      // Completing the command name.
      promise = Promise.resolve(
        _ALL_COMMANDS.filter(function (c) { return c.indexOf(currentWord) === 0; })
      );
    } else if (priorTokens[0] === 'git' && priorTokens.length === 1) {
      // Completing a git subcommand.
      promise = Promise.resolve(
        _GIT_SUBCOMMANDS.filter(function (c) { return c.indexOf(currentWord) === 0; })
      );
    } else if (priorTokens[0] === 'git' && priorTokens[1] === 'remote' && priorTokens.length === 2) {
      // git remote <sub>
      var rsubs = ['add','get-url','prune','remove','rename','set-head','set-url','show','update'];
      promise = Promise.resolve(rsubs.filter(function (c) { return c.indexOf(currentWord) === 0; }));
    } else if (priorTokens[0] === 'git' && priorTokens[1] === 'stash' && priorTokens.length === 2) {
      var ssubs = ['apply','branch','clear','drop','list','pop','push','show'];
      promise = Promise.resolve(ssubs.filter(function (c) { return c.indexOf(currentWord) === 0; }));
    } else {
      // Completing a file/directory path.
      promise = self._gitCompletePathAsync(currentWord);
    }

    promise.then(function (candidates) {
      if (!candidates || !candidates.length) return;

      if (candidates.length === 1) {
        var suffix = candidates[0].substring(currentWord.length);
        if (!suffix) return;
        var newBuf = buf.substring(0, cursor) + suffix + buf.substring(cursor);
        self._gitReplaceLine(newBuf);
        self._lastTabLine = newBuf; // next Tab in same spot won't re-list
        return;
      }

      var common = _commonPrefix(candidates);
      if (common.length > currentWord.length) {
        var suffix2 = common.substring(currentWord.length);
        var newBuf2 = buf.substring(0, cursor) + suffix2 + buf.substring(cursor);
        self._gitReplaceLine(newBuf2);
        self._lastTabLine = newBuf2;
      } else if (doubleTab || common.length === currentWord.length) {
        // Show the list below the current line.
        self.gitTerm.write('\r\n');
        // Print in columns, up to terminal width.
        var cols = (self.gitTerm.cols || 80);
        var maxLen = candidates.reduce(function (m, c) { return Math.max(m, c.length); }, 0);
        var colW = maxLen + 2;
        var perRow = Math.max(1, Math.floor(cols / colW));
        for (var row = 0; row < Math.ceil(candidates.length / perRow); row++) {
          var line = '';
          for (var col = 0; col < perRow; col++) {
            var idx = row * perRow + col;
            if (idx >= candidates.length) break;
            line += candidates[idx] + ' '.repeat(colW - candidates[idx].length);
          }
          self.gitTerm.write(line.trimRight() + '\r\n');
        }
        self._writeGitPrompt();
        self.gitTerm.write(buf);
        if (self._gitTermCursorPos < buf.length) {
          self.gitTerm.write(self._cursorBack(buf.length - self._gitTermCursorPos));
        }
        self._lastTabLine = '';  // reset so next Tab from same spot re-lists
      }
    });
  };

  // Split currentWord into a directory part and basename prefix, list the
  // directory via gitListDir, filter by prefix, and return completions.
  TutorialCode.prototype._gitCompletePathAsync = function (currentWord) {
    var self = this;
    // Strip leading ./ for cleaner display.
    var displayWord = currentWord;
    if (displayWord.indexOf('./') === 0) displayWord = displayWord.substring(2);

    var slashIdx = currentWord.lastIndexOf('/');
    var dirPart, basePart;
    if (slashIdx === -1) {
      dirPart = this._gitTermCwd;
      basePart = currentWord;
    } else {
      var rawDir = currentWord.substring(0, slashIdx + 1); // includes trailing /
      // Resolve relative to cwd.
      dirPart = rawDir.charAt(0) === '/'
        ? rawDir.replace(/\/+$/, '') || '/'
        : (this._gitTermCwd + '/' + rawDir).replace(/\/+$/, '') || '/';
      // Normalise ../ etc. (simple stack-based resolve).
      var parts = dirPart.split('/').filter(Boolean);
      var stack = [];
      parts.forEach(function (p) {
        if (p === '..') stack.pop();
        else if (p !== '.') stack.push(p);
      });
      dirPart = '/' + stack.join('/');
      basePart = currentWord.substring(slashIdx + 1);
    }

    var prefixInResult = slashIdx === -1 ? '' : currentWord.substring(0, slashIdx + 1);

    return new Promise(function (resolve) {
      self._postWorker({ type: 'gitListDir', path: dirPart }, function (msg) {
        if (!msg || !msg.entries) return resolve([]);
        var entries = msg.entries.filter(function (e) {
          return e.name.indexOf(basePart) === 0 && e.name.charAt(0) !== '.';
        });
        // Sort: dirs first, then files.
        entries.sort(function (a, b) {
          if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
          return a.name < b.name ? -1 : 1;
        });
        var completions = entries.map(function (e) {
          return prefixInResult + e.name + (e.isDir ? '/' : '');
        });
        resolve(completions);
      });
    });
  };

  function _commonPrefix(strs) {
    if (!strs.length) return '';
    var prefix = strs[0];
    for (var i = 1; i < strs.length; i++) {
      while (strs[i].indexOf(prefix) !== 0) {
        prefix = prefix.substring(0, prefix.length - 1);
        if (!prefix) return '';
      }
    }
    return prefix;
  }

  TutorialCode.prototype._gitClearScreen = function () {
    this.gitTerm.clear();
    this._writeGitPrompt();
    if (this._gitTermLineBuf.length) {
      this.gitTerm.write(this._gitTermLineBuf + this._cursorBack(this._gitTermLineBuf.length - this._gitTermCursorPos));
    }
  };

  TutorialCode.prototype._gitHistoryPrev = function () {
    var hist = this._gitTermHistory;
    if (hist.length === 0) return;
    if (this._gitTermHistoryIdx === -1) {
      this._gitTermStashedLine = this._gitTermLineBuf;
      this._gitTermHistoryIdx = hist.length - 1;
    } else if (this._gitTermHistoryIdx > 0) {
      this._gitTermHistoryIdx--;
    } else {
      return;
    }
    this._gitReplaceLine(hist[this._gitTermHistoryIdx]);
  };

  TutorialCode.prototype._gitHistoryNext = function () {
    if (this._gitTermHistoryIdx === -1) return;
    var hist = this._gitTermHistory;
    if (this._gitTermHistoryIdx < hist.length - 1) {
      this._gitTermHistoryIdx++;
      this._gitReplaceLine(hist[this._gitTermHistoryIdx]);
    } else {
      this._gitTermHistoryIdx = -1;
      this._gitReplaceLine(this._gitTermStashedLine);
      this._gitTermStashedLine = '';
    }
  };

  // Replace the current visible line text with `s` and put the cursor at end.
  TutorialCode.prototype._gitReplaceLine = function (s) {
    // Move to start, erase to end-of-line, write the new line.
    if (this._gitTermCursorPos > 0) {
      this.gitTerm.write(this._cursorBack(this._gitTermCursorPos));
    }
    this.gitTerm.write('\x1b[K' + (s || ''));
    this._gitTermLineBuf = s || '';
    this._gitTermCursorPos = this._gitTermLineBuf.length;
  };

  TutorialCode.prototype._cursorBack = function (n) {
    if (n <= 0) return '';
    return '\x1b[' + n + 'D';
  };

  // Dispatch a single typed line. Returns a Promise that resolves when the
  // terminal can accept input again.
  TutorialCode.prototype._dispatchGitTermLine = function (line) {
    var self = this;
    var trimmed = String(line || '').trim();
    if (trimmed === '') return Promise.resolve();
    var tokens = this._gitTokenize(trimmed);
    if (tokens.length === 0) return Promise.resolve();
    var verb = tokens[0];

    // Local-only commands handled on the main thread.
    if (verb === 'clear') { this.gitTerm.clear(); return Promise.resolve(); }
    if (verb === 'help')  { this._gitTermWriteHelp(); return Promise.resolve(); }
    if (verb === 'pwd')   { this.gitTerm.write(this._gitTermCwd + '\r\n'); return Promise.resolve(); }
    if (verb === 'cd')    { return this._gitTermCd(tokens.slice(1)); }
    if (verb === 'ls')    { return this._gitTermLs(tokens.slice(1)); }

    // Everything else (git, find, cat, echo, grep, …) → worker.
    // Flush dirty Monaco buffers first so the FS is up to date.
    this._gitTermBusy = true;
    return this._flushAllToFS().then(function () {
      return self._runGitLine(trimmed);
    }).then(function (res) {
      if (res.stdout) self.gitTerm.write(res.stdout.replace(/\n/g, '\r\n'));
      if (res.stderr) self.gitTerm.write('\x1b[31m' + res.stderr.replace(/\n/g, '\r\n') + '\x1b[0m');
      // FS → Monaco: refresh editor models for any path iso-git mutated.
      var mutated = res.mutatedPaths || [];
      var refreshes = mutated.map(function (rel) { return self._refreshMonacoFromFS(rel); });
      return Promise.all(refreshes);
    }).then(function () {
      // Re-render gitgraph after every git command.
      self._refreshGitGraph();
      // Refresh git gutter — HEAD may have moved (commit/checkout/reset/...),
      // changing what the buffer is "modified" relative to.
      if (self.config.enableGitGutter) self._refreshAllGitGutters();
      self._gitTermBusy = false;
    }).catch(function (err) {
      self.gitTerm.write('\x1b[31mfatal: ' + (err && err.message || err) + '\x1b[0m\r\n');
      self._gitTermBusy = false;
    });
  };

  // Run YAML-supplied git_setup lines through the same worker dispatcher,
  // silently (no terminal echo). Used during _initPyodide bring-up.
  TutorialCode.prototype._runGitSetup = function (lines) {
    var self = this;
    const worker = this._worker;
    var dir = this.gitGraphPath || '/tutorial';
    var seq = Promise.resolve();
    lines.forEach(function (line) {
      seq = seq.then(function () {
        if (self._worker !== worker) {
          const error = new Error('Python git setup was superseded');
          error.reason = 'terminated';
          throw error;
        }
        return self._requestWorker(
          { type: 'gitRun', line: String(line), cwd: dir, dir: dir },
          { timeoutMs: WORKER_REQUEST_TIMEOUT_MS }
        ).then(function (message) {
          if (message && message.type === 'git_run_done' && message.exitCode === 0) return;
          var detail = message && (message.stderr || message.message || message.error);
          throw new Error(
            'Python git setup command failed: ' + line +
            (detail ? ' (' + String(detail).trim() + ')' : '')
          );
        });
      });
    });
    return seq;
  };

  TutorialCode.prototype._runGitLine = function (line) {
    var self = this;
    return new Promise(function (resolve, reject) {
      self._postWorker({
        type: 'gitRun', line: line,
        cwd: self._gitTermCwd, dir: self.gitGraphPath || '/tutorial',
      }, function (msg) {
        if (msg.type === 'git_run_done') {
          resolve({ stdout: msg.stdout, stderr: msg.stderr,
                    exitCode: msg.exitCode, mutatedPaths: msg.mutatedPaths || [] });
        } else {
          reject(new Error(msg.message || 'gitRun failed'));
        }
      });
    });
  };

  TutorialCode.prototype._gitTokenize = function (line) {
    var tokens = [], cur = '', inSingle = false, inDouble = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (inSingle) {
        if (ch === "'") inSingle = false; else cur += ch;
      } else if (inDouble) {
        if (ch === '"') inDouble = false; else cur += ch;
      } else if (ch === "'") inSingle = true;
      else if (ch === '"') inDouble = true;
      else if (/\s/.test(ch)) {
        if (cur.length) { tokens.push(cur); cur = ''; }
      } else cur += ch;
    }
    if (cur.length) tokens.push(cur);
    return tokens;
  };

  TutorialCode.prototype._gitTermWriteHelp = function () {
    var lines = [
      'Lightweight terminal — supported commands:',
      '',
      '  git <subcommand>         full git support (init, add, commit, log, …)',
      '',
      '  File system:',
      '    ls [-al] [dir]         list directory',
      '    pwd                    print working directory',
      '    cd <dir>               change directory',
      '    cat [-n] <file>        print file contents',
      '    head/tail [-n N] <f>   first/last N lines',
      '    find [dir] [-name p]   find files',
      '    grep [-rinv] <pat> <f> search text',
      '    wc [-lwc] <file>       word/line/byte count',
      '    diff <a> <b>           compare two files',
      '    sort/uniq <file>       sort or deduplicate',
      '',
      '  File ops:',
      '    touch, mkdir [-p], rmdir, rm [-rf], cp [-r], mv',
      '',
      '  Shell helpers:',
      '    echo [-n] <text>       print text',
      '    printf <fmt> [args]    formatted print',
      '    which <cmd>            locate a command',
      '    basename/dirname <p>   path components',
      '    realpath <p>           absolute path',
      '    date [+<fmt>]          current date/time',
      '    env                    show environment',
      '    true / false / :       exit-code helpers',
      '    clear                  clear the screen',
      '    help                   this message',
      '',
      'Edit files in the editor; git add will see your changes.',
      '',
    ];
    this.gitTerm.write(lines.join('\r\n'));
  };

  TutorialCode.prototype._gitTermCd = function (args) {
    var target = (args && args[0]) || (this.gitGraphPath || '/tutorial');
    var resolved;
    if (target === '~') resolved = this.gitGraphPath || '/tutorial';
    else if (target.charAt(0) === '/') resolved = this._gitResolvePath(target);
    else resolved = this._gitResolvePath(this._gitTermCwd + '/' + target);
    var self = this;
    return new Promise(function (resolve) {
      self._postWorker({ type: 'gitListDir', path: resolved }, function (msg) {
        if (msg.error) {
          self.gitTerm.write('cd: ' + target + ': ' + msg.error + '\r\n');
        } else {
          self._gitTermCwd = resolved;
        }
        resolve();
      });
    });
  };

  TutorialCode.prototype._gitTermLs = function (args) {
    var target = (args && args[0]) || this._gitTermCwd;
    if (target.charAt(0) !== '/') target = this._gitResolvePath(this._gitTermCwd + '/' + target);
    var self = this;
    return new Promise(function (resolve) {
      self._postWorker({ type: 'gitListDir', path: target }, function (msg) {
        if (msg.error) {
          self.gitTerm.write('ls: ' + target + ': ' + msg.error + '\r\n');
        } else {
          var entries = msg.entries || [];
          var lines = entries.map(function (e) {
            return e.isDir ? ('\x1b[1;34m' + e.name + '/\x1b[0m') : e.name;
          });
          if (lines.length) self.gitTerm.write(lines.join('  ') + '\r\n');
        }
        resolve();
      });
    });
  };

  TutorialCode.prototype._gitResolvePath = function (abs) {
    var parts = abs.split('/').filter(Boolean);
    var stack = [];
    parts.forEach(function (p) {
      if (p === '.') return;
      if (p === '..') { stack.pop(); return; }
      stack.push(p);
    });
    return '/' + stack.join('/');
  };

  // Monaco → FS flush: write every dirty editor buffer into Pyodide's FS
  // so the next git command sees the student's latest edits.
  TutorialCode.prototype._flushAllToFS = function () {
    if (this.config.backend !== 'pyodide') return Promise.resolve();
    var self = this;
    var pending = [];
    Object.keys(this.editorModels).forEach(function (filename) {
      var entry = self.editorModels[filename];
      if (!entry) return;
      var content = entry.model.getValue();
      if (entry.lastSyncContent === content) return;
      pending.push(self._syncFileToBackend(filename));
    });
    return Promise.all(pending);
  };

  // FS → Monaco: re-read a path from the worker FS and update the model.
  // Called for each path in mutatedPaths after a git command.
  TutorialCode.prototype._refreshMonacoFromFS = function (relPath) {
    if (this.config.backend !== 'pyodide') return Promise.resolve();
    var self = this;
    var dir = this.gitGraphPath || '/tutorial';
    var abs = dir + '/' + relPath;
    return new Promise(function (resolve) {
      self._postWorker({ type: 'read', path: abs }, function (msg) {
        if (msg.type === 'read_ok') {
          var entry = self.editorModels[relPath];
          if (entry && entry.model.getValue() !== msg.content) {
            self._suppressAutoSave = true;
            entry.model.setValue(msg.content);
            entry.lastSyncContent = msg.content;
            self._suppressAutoSave = false;
          } else if (entry) {
            entry.lastSyncContent = msg.content;
          }
        }
        resolve();
      });
    });
  };

  /**
   * Auto-refresh: called from the serial output listener when a shell
   * prompt is detected. In daemon mode the graph usually updates first via
   * a pushed G frame on virtio-console. Request fresh state as a fallback
   * rather than redrawing the cache when a notification is missed.
   */
  TutorialCode.prototype._maybeAutoRefreshGitGraph = function () {
    if (this._isBackgroundSyncPaused()) return;
    if (this._currentView === 'git_graph' && this.booted) {
      var self = this;
      clearTimeout(this._gitGraphAutoRefreshTimer);
      // Give the pushed update a brief head start; it cancels this fallback.
      // Prompt refreshes already have a separate gutter refresh scheduled.
      this._gitGraphAutoRefreshTimer = setTimeout(function () {
        self._refreshGitGraph({ fromPrompt: true });
      }, 150);
    }
  };

  // ---------------------------------------------------------------------------
  // HTTP Client Methods
  // ---------------------------------------------------------------------------
  TutorialCode.prototype._showRightPanel = function (panel) {
    if (!this._rightTabBarEl) return;
    var tabs = this._rightTabBarEl.querySelectorAll('.tvm-right-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-panel') === panel);
    }
    if (this._outputViewEl) this._outputViewEl.style.display = (panel === 'output' ? 'flex' : 'none');
    if (this._umlContainer && !this._leftTabBarEl) {
      // only toggle if it's actually in the right panel
      this._umlContainer.style.display = (panel === 'uml' ? 'flex' : 'none');
    }
    if (this._httpViewEl) this._httpViewEl.style.display = (panel === 'http' ? 'flex' : 'none');

    if (panel === 'http' && this._httpBodyEditor) {
      this._httpBodyEditor.layout();
    }
  };

  TutorialCode.prototype._initHttpBodyEditor = function () {
    if (this._httpBodyEditor || !this._httpBodyContainerEl) return;
    this._httpBodyEditor = monaco.editor.create(this._httpBodyContainerEl, {
      value: '{\n  "message": "Hello Server"\n}',
      language: 'json',
      theme: this._isDarkMode() ? THEMES.dark.monaco : THEMES.light.monaco,
      fontSize: 16,
      minimap: { enabled: false },
      lineNumbers: 'off',
      scrollBeyondLastLine: false,
      automaticLayout: true,
      tabSize: 2,
      wordWrap: 'on',
    });
  };

  TutorialCode.prototype._sendHttpRequest = function () {
    var self = this;
    var method = this._httpMethodEl.value;
    var url = this._httpUrlEl.value;
    var body = this._httpBodyEditor ? this._httpBodyEditor.getValue() : '';

    this._httpResponseBodyEl.textContent = 'Sending ' + method + ' request...';
    this._httpResponseBodyEl.style.display = 'block';
    this._httpResponseMetaEl.innerHTML = '';
    this._httpEmptyEl.style.display = 'none';

    var dbg = this._debuggerCtl;
    if (dbg && dbg.session && dbg.channel && typeof dbg.channel.sendHttpRequest === 'function' &&
        dbg.channel.sendHttpRequest({ method: method, url: url, body: body })) {
      return;
    }

    if (this.config.backend === 'webcontainer' && this._webcontainer) {
      this._sendWebContainerHttpRequest({ method: method, url: url, body: body });
      return;
    }

    if (this._jsRunnerWorker) {
      this._jsRunnerWorker.postMessage({
        type: 'http_request',
        method: method,
        url: url,
        body: body
      });
    } else {
      this._httpResponseBodyEl.textContent = 'Error: Server is not running. Click "\u25b6 Run" first to start the Node.js process.';
      this._httpResponseBodyEl.style.color = '#e55';
    }
  };

  TutorialCode.prototype._webContainerRequestTarget = function (rawUrl) {
    rawUrl = String(rawUrl || '/');
    var port = '3000';
    var path = rawUrl || '/';
    if (/^https?:\/\//i.test(rawUrl)) {
      try {
        var parsed = new URL(rawUrl);
        port = parsed.port || '3000';
        path = parsed.pathname + parsed.search;
      } catch (e) { /* keep defaults */ }
    }
    if (path.charAt(0) !== '/') path = '/' + path;
    return { port: port, path: path };
  };

  TutorialCode.prototype._sendWebContainerHttpRequest = function (req) {
    var target = this._webContainerRequestTarget(req && req.url);
    if (!this._webcontainer || !target) {
      this._handleHttpResponse({
        status: 503,
        body: 'Error: Server is not running yet. Click Run or Debug, then wait for port 3000 to open.',
      });
      return false;
    }
    var method = String(req.method || 'GET').toUpperCase();
    var payload = {
      method: method,
      port: Number(target.port || 3000),
      path: target.path || '/',
      body: method === 'GET' ? '' : (req.body || ''),
    };
    var clientScript = [
      "const http = require('http');",
      "const reqData = " + JSON.stringify(payload) + ";",
      "const body = reqData.body || '';",
      "const headers = body ? {'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)} : {};",
      "const request = http.request({host:'127.0.0.1', port:reqData.port, path:reqData.path, method:reqData.method, headers}, (res) => {",
      "  let out = '';",
      "  res.setEncoding('utf8');",
      "  res.on('data', chunk => out += chunk);",
      "  res.on('end', () => console.log(JSON.stringify({status:res.statusCode || 0, body:out})));",
      "});",
      "request.on('error', err => console.log(JSON.stringify({status:0, body:'Error: ' + (err && err.message || err)})));",
      "if (body) request.write(body);",
      "request.end();",
    ].join('\n');
    var self = this;
    this._webcontainer.spawn('node', ['-e', clientScript], { cwd: '/tutorial' })
      .then(function (proc) {
        var output = '';
        var reader = proc.output.getReader();
        (function readLoop() {
          reader.read().then(function (result) {
            if (result.done) return;
            output += result.value || '';
            readLoop();
          }).catch(function () {});
        })();
        return proc.exit.then(function () {
          try { reader.cancel(); } catch (e) {}
          var lines = output.trim().split(/\n/).filter(Boolean);
          var last = lines[lines.length - 1] || '';
          try {
            self._handleHttpResponse(JSON.parse(last));
          } catch (e) {
            self._handleHttpResponse({ status: 0, body: output || 'Error: empty HTTP client response' });
          }
        });
      }).catch(function (err) {
        self._handleHttpResponse({
          status: 0,
          body: 'Error: ' + (err && err.message || err),
        });
      });
    return true;
  };

  TutorialCode.prototype._handleHttpResponse = function (data) {
    var status = data.status || 200;
    var body = data.body || '';
    var statusClass = (status >= 200 && status < 300) ? 'tvm-http-status-2xx' : 'tvm-http-status-4xx';

    this._httpResponseMetaEl.innerHTML =
      '<span class="tvm-http-status-badge ' + statusClass + '">' + status + '</span>' +
      '<span class="tvm-http-meta-sep"></span>' +
      '<span>' + body.length + ' bytes</span>';

    this._httpResponseBodyEl.textContent = body;
    this._httpResponseBodyEl.style.display = 'block';
    this._httpResponseBodyEl.style.color = '';
    this._httpEmptyEl.style.display = 'none';
  };

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------
  window.TutorialCode = TutorialCode;

})();
