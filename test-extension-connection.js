const http = require('http');

// Unset proxy
delete process.env.HTTP_PROXY;
delete process.env.http_proxy;
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;

// Test health
const healthReq = http.get('http://127.0.0.1:4000/health', (res) => {
  console.log('✅ Server is running on port 4000');

  // Create task
  const data = JSON.stringify({
    platformId: 'tiktok',
    action: 'scrape-detail',
    target: { url: 'https://www.tiktok.com/@zachking' }
  });

  const taskReq = http.request({
    hostname: '127.0.0.1',
    port: 4000,
    path: '/api/v1/scraping/tasks',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(data),
      'X-API-Key': 'sk-test-integration-1234567890'
    }
  }, (res) => {
    let body = '';
    res.on('data', d => body += d);
    res.on('end', () => {
      const response = JSON.parse(body);
      console.log('✅ Task created successfully!');
      console.log(`   Task ID: ${response.task?.id || response.id}`);
      console.log(`   Platform: ${response.task?.platformId}`);
      console.log(`   Action: ${response.task?.action}`);
      console.log('\n🔍 Now check the extension Service Worker console for polling activity!');
    });
  });

  taskReq.on('error', (e) => {
    console.error('❌ Error creating task:', e.message);
  });

  taskReq.write(data);
  taskReq.end();
});

healthReq.on('error', (e) => {
  console.error('❌ Server not running:', e.message);
  console.log('\n💡 Start the server with:');
  console.log('   cd /Users/zenglei/Workspace/auto-crawler');
  console.log('   node dist/api/server.js');
});
