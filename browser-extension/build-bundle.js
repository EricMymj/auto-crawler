const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

async function build() {
  try {
    // Build background service worker as a bundled ES module
    await esbuild.build({
      entryPoints: ['src/background.ts'],
      bundle: true,
      outfile: 'dist/background.js',
      format: 'esm', // ES Module format for Manifest V3
      target: 'es2020',
      sourcemap: true,
      platform: 'browser',
      external: ['chrome'], // Don't bundle chrome APIs
      loader: {
        '.ts': 'ts'
      },
      // Ensure chrome is available as global
      banner: {
        js: '// Background service worker - ES Module format\n',
      },
    });

    console.log('✅ Background service worker bundled successfully');
    console.log('   Output: dist/background.js');

    // Build popup-config script (also needs bundling)
    await esbuild.build({
      entryPoints: ['src/popup-config.ts'],
      bundle: true,
      outfile: 'dist/popup-config.js',
      format: 'iife', // IIFE for popup script
      target: 'es2020',
      sourcemap: true,
      platform: 'browser',
      external: ['chrome'],
      loader: {
        '.ts': 'ts'
      },
    });

    console.log('✅ Popup config script bundled successfully');
    console.log('   Output: dist/popup-config.js');

    // Build content scripts (without bundling - they need to be standalone)
    const contentScripts = [
      'src/content/hot100ai/scrape.ts',
      'src/content/producthunt/scrape.ts',
      'src/content/tiktok/scrape.ts',
      'src/content/tiktok/explore.ts',
      'src/content/tiktok/explore-integrated.ts',
    ];

    for (const script of contentScripts) {
      const outPath = script.replace('src/', 'dist/').replace('.ts', '.js');

      // Create output directory if needed
      const outDir = path.dirname(outPath);
      if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
      }

      await esbuild.build({
        entryPoints: [script],
        outfile: outPath,
        format: 'iife', // IIFE for content scripts
        target: 'es2020',
        sourcemap: true,
        platform: 'browser',
        loader: {
          '.ts': 'ts'
        },
        // Remove export statements from content scripts
        banner: {
          js: '// Content script for platform scraping\n',
        },
        // Don't bundle to keep imports minimal
        bundle: false,
      });

      console.log(`✅ Content script built: ${outPath}`);
    }

    // Build lib files (for internal use)
    await esbuild.build({
      entryPoints: ['src/lib/api-client.ts'],
      bundle: true,
      outfile: 'dist/lib/api-client.js',
      format: 'iife',
      target: 'es2020',
      sourcemap: true,
      platform: 'browser',
      loader: {
        '.ts': 'ts'
      },
    });

    await esbuild.build({
      entryPoints: ['src/lib/task-queue.ts'],
      bundle: true,
      outfile: 'dist/lib/task-queue.js',
      format: 'iife',
      target: 'es2020',
      sourcemap: true,
      platform: 'browser',
      loader: {
        '.ts': 'ts'
      },
    });

    console.log('✅ All library files built successfully');
    console.log('\n🎉 Build complete!');
  } catch (error) {
    console.error('❌ Build failed:', error);
    process.exit(1);
  }
}

build();
