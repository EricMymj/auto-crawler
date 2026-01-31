/**
 * Browser Extension Build Verification Test
 * Tests that the extension builds correctly and all required files exist
 */

const fs = require('fs');
const path = require('path');

const EXTENSION_DIR = path.join(__dirname, 'browser-extension');
const DIST_DIR = path.join(EXTENSION_DIR, 'dist');

console.log('🧪 Browser Extension Build Verification\n');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
    passed++;
  } catch (error) {
    console.log(`❌ ${name}`);
    console.log(`   Error: ${error.message}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

// Test 1: Extension directory exists
test('Extension directory exists', () => {
  assert(fs.existsSync(EXTENSION_DIR), 'Extension directory not found');
});

// Test 2: dist directory exists
test('Dist directory exists', () => {
  assert(fs.existsSync(DIST_DIR), 'Dist directory not found');
});

// Test 3: manifest.json exists and is valid
test('manifest.json exists and is valid JSON', () => {
  const manifestPath = path.join(EXTENSION_DIR, 'manifest.json');
  assert(fs.existsSync(manifestPath), 'manifest.json not found');

  const content = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(content);

  assert(manifest.manifest_version === 3, 'manifest_version should be 3');
  assert(manifest.name, 'manifest should have a name');
  assert(manifest.version, 'manifest should have a version');
  assert(manifest.permissions && Array.isArray(manifest.permissions), 'manifest should have permissions array');
  assert(manifest.background, 'manifest should have background config');
  assert(manifest.background.service_worker, 'manifest should have service_worker');
});

// Test 4: Background service worker exists
test('Background service worker exists', () => {
  const backgroundPath = path.join(DIST_DIR, 'background.js');
  assert(fs.existsSync(backgroundPath), 'background.js not found in dist');

  const content = fs.readFileSync(backgroundPath, 'utf8');
  assert(content.length > 0, 'background.js is empty');
  // Check it's bundled (no import/export statements at the top)
  assert(!content.startsWith('import'), 'background.js should be bundled, not raw ES modules');
});

// Test 5: Popup config exists
test('Popup config script exists', () => {
  const popupPath = path.join(DIST_DIR, 'popup-config.js');
  assert(fs.existsSync(popupPath), 'popup-config.js not found in dist');
});

// Test 6: All content scripts exist
test('All content scripts exist', () => {
  const platforms = ['hot100ai', 'producthunt', 'tiktok'];

  platforms.forEach(platform => {
    const scriptPath = path.join(DIST_DIR, 'content', platform, 'scrape.js');
    assert(fs.existsSync(scriptPath), `${platform} scrape.js not found`);

    const content = fs.readFileSync(scriptPath, 'utf8');
    // Check no export statements (content scripts shouldn't have exports)
    const lines = content.split('\n').slice(0, 20).join('\n');
    assert(!lines.includes('export '), `${platform} scrape.js should not have export statements`);
    // Check global registration exists
    assert(content.includes(`__${platform}_scraper__`), `${platform} scrape.js should register globally`);
  });
});

// Test 7: Library files exist
test('Library files exist', () => {
  const libPath = path.join(DIST_DIR, 'lib');
  assert(fs.existsSync(libPath), 'lib directory not found in dist');

  const apiClientPath = path.join(libPath, 'api-client.js');
  const taskQueuePath = path.join(libPath, 'task-queue.js');

  assert(fs.existsSync(apiClientPath), 'api-client.js not found');
  assert(fs.existsSync(taskQueuePath), 'task-queue.js not found');
});

// Test 8: Source maps exist
test('Source maps exist for key files', () => {
  const backgroundMap = path.join(DIST_DIR, 'background.js.map');
  assert(fs.existsSync(backgroundMap), 'background.js.map not found');
});

// Test 9: manifest web_accessible_resources match actual files
test('Web accessible resources match actual files', () => {
  const manifestPath = path.join(EXTENSION_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const resources = manifest.web_accessible_resources[0].resources;

  resources.forEach(resource => {
    const resourcePath = path.join(EXTENSION_DIR, resource);
    assert(fs.existsSync(resourcePath), `Web accessible resource ${resource} not found`);
  });
});

// Test 10: Content scripts have correct global registration pattern
test('Content scripts have correct global registration pattern', () => {
  const platforms = ['hot100ai', 'producthunt', 'tiktok'];

  platforms.forEach(platform => {
    const scriptPath = path.join(DIST_DIR, 'content', platform, 'scrape.js');
    const content = fs.readFileSync(scriptPath, 'utf8');

    // Check for window registration
    assert(content.includes('window.'), `${platform} scrape.js should register on window`);
    assert(content.includes('scraper__'), `${platform} scrape.js should have __scraper__ pattern`);
    // Should NOT have export keyword (already checked but confirming)
    const exportCount = (content.match(/\bexport\b/g) || []).length;
    assert(exportCount === 0, `${platform} scrape.js should not have any export statements (found ${exportCount})`);
  });
});

// Test 11: Icons directory exists (even if icons don't)
test('Icons directory exists', () => {
  const iconsDir = path.join(EXTENSION_DIR, 'icons');
  assert(fs.existsSync(iconsDir), 'icons directory should exist');
});

// Test 12: README exists
test('README documentation exists', () => {
  const readmePath = path.join(EXTENSION_DIR, 'README.md');
  assert(fs.existsSync(readmePath), 'README.md should exist');
});

// Test 13: Check background.js has no syntax errors
test('background.js has no syntax errors', () => {
  const backgroundPath = path.join(DIST_DIR, 'background.js');
  const content = fs.readFileSync(backgroundPath, 'utf8');

  // Try to parse it (will throw if invalid JS)
  try {
    // Just check if it's valid JS by creating a function
    // We can't actually run it in Node because it uses Chrome APIs
    new Function(content);
  } catch (error) {
    throw new Error(`Syntax error in background.js: ${error.message}`);
  }
});

// Test 14: Check dist/content script paths used in background
test('background.js uses correct dist/ paths for content scripts', () => {
  const backgroundPath = path.join(DIST_DIR, 'background.js');
  const content = fs.readFileSync(backgroundPath, 'utf8');

  // Should reference dist/content/ paths
  assert(content.includes('dist/content/'), 'background.js should reference dist/content/ paths');
  // Should NOT reference bare content/ paths (except in comments)
  const nonDistContentPaths = (content.match(/'content\/[^']/g) || [])
    .filter(s => !s.includes('//') && !s.includes('*'));
  assert(nonDistContentPaths.length === 0, 'background.js should not use bare content/ paths');
});

// Test 15: Verify manifest version and name
test('Manifest has correct metadata', () => {
  const manifestPath = path.join(EXTENSION_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert(manifest.name === 'Multi-Platform Scraper', 'Incorrect extension name');
  assert(manifest.version.startsWith('2'), 'Version should be 2.x');
});

// Summary
console.log('\n' + '='.repeat(60));
console.log(`📊 Test Results: ${passed} passed, ${failed} failed`);
console.log('='.repeat(60));

if (failed > 0) {
  console.log('\n⚠️  Some tests failed. Please fix the issues above.');
  process.exit(1);
} else {
  console.log('\n🎉 All tests passed! Extension is ready for testing in Chrome.');

  console.log('\n📋 Next Steps:');
  console.log('   1. Open Chrome and navigate to chrome://extensions/');
  console.log('   2. Enable "Developer mode" (toggle in top right)');
  console.log('   3. Click "Load unpacked"');
  console.log('   4. Select the browser-extension/ directory');
  console.log('   5. Click the extension icon to configure API settings');
  console.log('   6. Check console for any runtime errors');

  console.log('\n🔍 Debugging:');
  console.log('   - Service Worker logs: chrome://extensions/ → Service Worker link');
  console.log('   - Popup: Right-click popup → Inspect');
  console.log('   - Content scripts: DevTools on target page (F12)');

  process.exit(0);
}
