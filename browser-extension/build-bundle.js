const esbuild = require('esbuild');
const path = require('path');

async function build() {
  try {
    // Build background service worker as a bundle
    await esbuild.build({
      entryPoints: ['src/background.ts'],
      bundle: true,
      outfile: 'dist/background.js',
      format: 'iife', // Immediately Invoked Function Expression
      target: 'es2020',
      sourcemap: true,
      platform: 'browser',
      external: ['chrome'], // Don't bundle chrome APIs
      define: {
        'chrome': 'chrome'
      },
      loader: {
        '.ts': 'ts'
      }
    });

    console.log('✅ Background service worker bundled successfully');
    console.log('   Output: dist/background.js');
  } catch (error) {
    console.error('❌ Build failed:', error);
    process.exit(1);
  }
}

build();
