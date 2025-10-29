// mysql-test.js - Test MySQL connection with different credentials
const mysql = require('mysql');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('\n🔐 MySQL Connection Troubleshooter\n' + '='.repeat(50) + '\n');

// Test connection function
function testConnection(user, password, callback) {
  const connection = mysql.createConnection({
    host: 'localhost',
    user: user,
    password: password
  });

  connection.connect((err) => {
    if (err) {
      callback(false, err);
    } else {
      callback(true, null);
      connection.end();
    }
  });
}

console.log('Let\'s find your MySQL credentials...\n');

// Try common scenarios
console.log('Trying common MySQL setups...\n');

// Test 1: root with no password
console.log('1️⃣  Testing: root with NO password...');
testConnection('root', '', (success) => {
  if (success) {
    console.log('✅ SUCCESS! Your MySQL credentials are:');
    console.log('   User: root');
    console.log('   Password: (empty/blank)\n');
    console.log('📝 Update your server.js:');
    console.log(`
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '', // ← Empty password
  database: 'railway_system'
});
    `);
    rl.close();
    process.exit(0);
  } else {
    console.log('❌ Failed\n');
    
    // Test 2: root with common passwords
    console.log('2️⃣  Testing: root with common passwords...');
    const commonPasswords = ['root', 'password', 'admin', 'mysql', '123456'];
    let found = false;
    let tested = 0;
    
    commonPasswords.forEach((pass, index) => {
      testConnection('root', pass, (success) => {
        tested++;
        if (success && !found) {
          found = true;
          console.log(`✅ SUCCESS! Your MySQL credentials are:`);
          console.log(`   User: root`);
          console.log(`   Password: ${pass}\n`);
          console.log('📝 Update your server.js:');
          console.log(`
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '${pass}', // ← Your password
  database: 'railway_system'
});
          `);
          rl.close();
          process.exit(0);
        } else if (tested === commonPasswords.length && !found) {
          console.log('❌ Common passwords failed\n');
          promptManualEntry();
        }
      });
    });
  }
});

function promptManualEntry() {
  console.log('3️⃣  Manual entry needed\n');
  
  rl.question('Enter your MySQL root password (or press Enter for blank): ', (password) => {
    console.log('\n🔍 Testing your password...');
    
    testConnection('root', password, (success, err) => {
      if (success) {
        console.log('\n✅ SUCCESS! Connection works!\n');
        console.log('📝 Update your server.js with:');
        console.log(`
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '${password}',
  database: 'railway_system'
});
        `);
        
        // Offer to update automatically
        rl.question('\nWould you like me to create a config file? (y/n): ', (answer) => {
          if (answer.toLowerCase() === 'y') {
            const fs = require('fs');
            const config = `module.exports = {
  host: 'localhost',
  user: 'root',
  password: '${password}',
  database: 'railway_system'
};`;
            fs.writeFileSync('db-config.js', config);
            console.log('\n✅ Created db-config.js');
            console.log('📝 Update server.js to use:');
            console.log(`
const dbConfig = require('./db-config');
const db = mysql.createConnection(dbConfig);
            `);
          }
          rl.close();
          process.exit(0);
        });
      } else {
        console.log('\n❌ Still failed!');
        console.log('Error:', err.code);
        console.log('\n💡 Solutions:\n');
        
        if (err.code === 'ER_ACCESS_DENIED_ERROR') {
          console.log('🔐 Password is wrong. Try these steps:\n');
          console.log('**Option 1: Reset MySQL Password**');
          console.log('   1. Stop MySQL service');
          console.log('   2. Start MySQL with: mysqld --skip-grant-tables');
          console.log('   3. Connect: mysql -u root');
          console.log('   4. Run: ALTER USER \'root\'@\'localhost\' IDENTIFIED BY \'newpassword\';');
          console.log('   5. Restart MySQL normally\n');
          
          console.log('**Option 2: Create new MySQL user**');
          console.log('   mysql -u root -p');
          console.log('   CREATE USER \'railway_user\'@\'localhost\' IDENTIFIED BY \'railway123\';');
          console.log('   GRANT ALL PRIVILEGES ON railway_system.* TO \'railway_user\'@\'localhost\';');
          console.log('   FLUSH PRIVILEGES;\n');
        } else if (err.code === 'ECONNREFUSED') {
          console.log('🔌 MySQL is not running!');
          console.log('   Windows: services.msc → Start MySQL');
          console.log('   Mac: brew services start mysql');
          console.log('   Linux: sudo systemctl start mysql\n');
        } else {
          console.log('Unknown error:', err.message);
        }
        
        rl.close();
        process.exit(1);
      }
    });
  });
}
