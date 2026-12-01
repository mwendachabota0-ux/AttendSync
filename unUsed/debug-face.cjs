// Simple test script to debug face enrollment
const http = require('http');

const testData = {
  userId: 'test-user-123',
  userName: 'Test User',
  faceDescriptors: [
    [0.1, 0.2, 0.3, 0.4, 0.5], // Sample descriptor (normally 128 numbers)
    [0.6, 0.7, 0.8, 0.9, 1.0]  // Another sample descriptor
  ],
  participantId: 'TEST-001',
  formData: { name: 'Test User' },
  photo: null
};

const postData = JSON.stringify(testData);

const options = {
  hostname: 'localhost',
  port: 3001,
  path: '/api/face/enroll',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData)
  }
};

console.log('Testing face enrollment...');

const req = http.request(options, (res) => {
  console.log(`Status: ${res.statusCode}`);
  console.log(`Headers: ${JSON.stringify(res.headers)}`);
  
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  
  res.on('end', () => {
    console.log('Response:', data);
    
    // Now test verification
    console.log('\nTesting face verification...');
    testVerification();
  });
});

req.on('error', (e) => {
  console.error(`Problem with request: ${e.message}`);
});

req.write(postData);
req.end();

function testVerification() {
  const verifyData = {
    descriptor: [0.1, 0.2, 0.3, 0.4, 0.5], // Use first descriptor
    expectedUserId: 'test-user-123'
  };
  
  const verifyPostData = JSON.stringify(verifyData);
  
  const verifyOptions = {
    hostname: 'localhost',
    port: 3001,
    path: '/api/face/verify',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(verifyPostData)
    }
  };
  
  const verifyReq = http.request(verifyOptions, (res) => {
    console.log(`Verify Status: ${res.statusCode}`);
    
    let data = '';
    res.on('data', (chunk) => {
      data += chunk;
    });
    
    res.on('end', () => {
      console.log('Verify Response:', data);
    });
  });
  
  verifyReq.on('error', (e) => {
    console.error(`Problem with verify request: ${e.message}`);
  });
  
  verifyReq.write(verifyPostData);
  verifyReq.end();
}
