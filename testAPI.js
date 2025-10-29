// testAPI.js - Test the /api/stations endpoint
const http = require('http');

console.log('\n🧪 TESTING API ENDPOINT\n================================\n');
console.log('Testing: http://localhost:3000/api/stations\n');

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/stations',
  method: 'GET'
};

const req = http.request(options, (res) => {
  console.log(`✅ Status Code: ${res.statusCode}`);
  console.log(`✅ Headers:`, res.headers);
  console.log('\n📦 Response Body:\n');

  let data = '';

  res.on('data', (chunk) => {
    data += chunk;
  });

  res.on('end', () => {
    try {
      const json = JSON.parse(data);
      console.log(`✅ Valid JSON received`);
      console.log(`✅ Number of stations: ${json.length}`);
      console.log(`\n📋 First 10 stations:\n`);
      json.slice(0, 10).forEach((station, idx) => {
        console.log(`   ${idx + 1}. ${station}`);
      });
      console.log('\n================================');
      console.log('✅ API ENDPOINT IS WORKING!');
      console.log('================================\n');
      console.log('The problem is likely in the browser JavaScript.');
      console.log('Check the browser console (F12) for errors.\n');
    } catch (err) {
      console.log('❌ Invalid JSON response:', data);
      console.log('Error:', err.message);
    }
  });
});

req.on('error', (error) => {
  console.log('❌ Request failed:', error.message);
  console.log('\n💡 Solution: Make sure the server is running!');
  console.log('   Run: node server.js\n');
});

req.end();