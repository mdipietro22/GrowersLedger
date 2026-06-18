// test-webhook.js
const http = require('http');

// Configure the Target Endpoint URL & Key Parameter
const TARGET_API_KEY = "test_grower_token_12345"; 
const options = {
  hostname: 'localhost',
  port: 3000, 
  path: `/api/telemetry/v1?api_key=${TARGET_API_KEY}`,
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  }
};

// Generate a Genuine Grow Tent Environment Packet
const simulatedPayload = JSON.stringify({
  brand: "Vivosun Smart Hub",
  temperatureF: 76.5,  
  humidity: 62.0,      
  vpd: 1.05,
  runoff_ec: 2.8,     
  dry_back: 15            
});

console.log("⚡ Initiating external hardware stream simulation to localized Webhook...");

const req = http.request(options, (res) => {
  let responseData = '';
  res.on('data', (chunk) => { responseData += chunk; });
  res.on('end', () => {
    console.log(`📡 Server Response Status: ${res.statusCode}`);
    console.log(`💬 Response Payload: ${responseData}`);
  });
});

req.on('error', (e) => {
  console.error(`🚨 Network Error: ${e.message}. Is your Next.js app actively running?`);
});

req.setHeader('Content-Length', Buffer.byteLength(simulatedPayload));
req.write(simulatedPayload);
req.end();