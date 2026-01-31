const http = require('http');

// Create task
const data = JSON.stringify({
  platformId: 'tiktok',
  action: 'scrape-detail',
  target: { url: 'https://www.tiktok.com/@debuguser' }
});

const opts = {
  hostname: '127.0.0.1',
  port: 4000,
  path: '/api/v1/scraping/tasks',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
    'X-API-Key': 'sk-test-integration-1234567890'
  }
};

const req = http.request(opts, (res) => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    console.log('✅ Task created:', d.substring(0, 300));

    const j = JSON.parse(d);
    const tid = j.task?.id || j.id;
    console.log('Task ID:', tid);

    // Start task
    setTimeout(() => {
      const sopts = {
        hostname: '127.0.0.1',
        port: 4000,
        path: `/api/v1/scraping/tasks/${tid}/start`,
        method: 'POST',
        headers: { 'X-API-Key': 'sk-test-integration-1234567890' }
      };

      const sreq = http.request(sopts, (sr) => {
        let sd = '';
        sr.on('data', c => sd += c);
        sr.on('end', () => {
          console.log('✅ Task started:', sd.substring(0, 200));

          // Submit result after 500ms
          setTimeout(() => {
            const rdata = JSON.stringify({
              taskId: tid,
              platformId: 'tiktok',
              success: true,
              data: {
                items: [{
                  id: `tiktok-debuguser-${Date.now()}`,
                  title: 'Debug User',
                  description: 'Debug test user',
                  url: 'https://www.tiktok.com/@debuguser',
                  metadata: {
                    username: 'debuguser',
                    displayName: 'Debug User',
                    bio: 'Test bio for debugging',
                    stats: {
                      followers: 5000000,
                      likes: 10000000,
                      following: 500
                    },
                    engagement: { rate: 2.0 }
                  }
                }],
                pageInfo: { currentPage: 1, totalPages: 1 }
              },
              timestamp: new Date().toISOString(),
              executionTime: 1200
            });

            const ropts = {
              hostname: '127.0.0.1',
              port: 4000,
              path: `/api/v1/scraping/tasks/${tid}/result`,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(rdata),
                'X-API-Key': 'sk-test-integration-1234567890'
              }
            };

            const rreq = http.request(ropts, (rr) => {
              let rd = '';
              rr.on('data', c => rd += c);
              rr.on('end', () => {
                console.log('✅ Result submitted:', rd.substring(0, 200));
                console.log('\n🎉 Test result created successfully!');
              });
            });

            rreq.on('error', e => console.error('❌ Result error:', e));
            rreq.write(rdata);
            rreq.end();
          }, 500);
        });
      });

      sreq.on('error', e => console.error('❌ Start error:', e));
      sreq.end();
    }, 500);
  });
});

req.on('error', e => console.error('❌ Create error:', e));
req.write(data);
req.end();
