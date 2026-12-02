// Test authentication endpoints
import http from 'http';

async function testAuth() {
  console.log('Testing authentication endpoints...');
  
  // Test register
  try {
    const registerData = JSON.stringify({
      username: 'testuser',
      password: 'test123'
    });
    
    const registerOptions = {
      hostname: 'localhost',
      port: 5000,
      path: '/api/auth/register',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(registerData)
      }
    };
    
    const registerReq = http.request(registerOptions, (res) => {
      console.log('Register status:', res.statusCode);
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        console.log('Register response:', data);
        
        // Test login
        const loginData = JSON.stringify({
          username: 'testuser',
          password: 'test123'
        });
        
        const loginOptions = {
          hostname: 'localhost',
          port: 5000,
          path: '/api/auth/login',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(loginData)
          }
        };
        
        const loginReq = http.request(loginOptions, (loginRes) => {
          console.log('Login status:', loginRes.statusCode);
          let loginData = '';
          loginRes.on('data', chunk => loginData += chunk);
          loginRes.on('end', () => {
            console.log('Login response:', loginData);
          });
        });
        
        loginReq.write(loginData);
        loginReq.end();
      });
    });
    
    registerReq.write(registerData);
    registerReq.end();
    
  } catch (error) {
    console.error('Test failed:', error);
  }
}

testAuth();
