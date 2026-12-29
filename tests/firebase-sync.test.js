'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadCloud(configured = false) {
  const appendedScripts = [];
  const listeners = {};
  const fakeFirebase = {
    apps: [],
    initializeApp() { this.apps.push({}); }
  };
  const document = {
    scripts: [],
    head: {
      appendChild(script) {
        appendedScripts.push(script.src);
        if (script.src.includes('firebase-app-compat')) {
          global.window.firebase = fakeFirebase;
          context.firebase = fakeFirebase;
        }
        if (script.src.includes('firebase-auth-compat')) fakeFirebase.auth = () => ({ onAuthStateChanged() {} });
        if (script.src.includes('firebase-firestore-compat')) fakeFirebase.firestore = () => ({});
        queueMicrotask(() => script.onload());
      }
    },
    createElement() { return { dataset: {}, remove() {} }; }
  };
  global.window = {
    addEventListener(name, callback) { listeners[name] = callback; },
    setInterval() {}
  };
  const app = {
    state: { currentView: 'study' },
    db: {},
    refreshCurrentView() {},
    updateGlobalLiveIndicators() {}
  };
  global.window.StudyApp = app;
  const context = { window: global.window, document, navigator: { onLine: false }, console, queueMicrotask };
  let source = fs.readFileSync(path.join(__dirname, '../www/js/firebase-sync.js'), 'utf8');
  if (configured) source = source.replace("apiKey: 'COLE_AQUI_apiKey'", "apiKey: 'test-api-key'");
  vm.runInNewContext(source, context);
  return { cloud: app.cloud, appendedScripts };
}

test('Firebase SDK is not requested until cloud initialization is explicitly called', async () => {
  const { cloud, appendedScripts } = loadCloud(true);
  assert.equal(appendedScripts.length, 0);
  await cloud.initialize();
  assert.equal(appendedScripts.length, 3);
  assert.match(appendedScripts[0], /firebase-app-compat/);
  assert.match(appendedScripts[1], /firebase-auth-compat/);
  assert.match(appendedScripts[2], /firebase-firestore-compat/);
});
