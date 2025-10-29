// fixPaymentsTable.js - Run this to fix your payments table structure
// Save as: fixPaymentsTable.js
// Run with: node fixPaymentsTable.js

const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

db.connect((err) => {
  if (err) {
    console.error('❌ Database connection failed:', err);
    process.exit(1);
  }
  
  console.log('✅ Connected to database\n');
  
  // Step 1: Check current table structure
  console.log('📋 Checking payments table structure...');
  db.query('SHOW COLUMNS FROM payments', (err, columns) => {
    if (err) {
      console.error('❌ Error:', err.message);
      db.end();
      return;
    }
    
    console.log('Current columns:');
    columns.forEach(col => {
      console.log(`   - ${col.Field} (${col.Type})`);
    });
    
    // Step 2: Check if payment_date exists
    const hasPaymentDate = columns.some(c => c.Field === 'payment_date');
    const hasCreatedAt = columns.some(c => c.Field === 'created_at');
    
    if (hasPaymentDate) {
      console.log('\n✅ payment_date column already exists!');
      db.end();
      return;
    }
    
    console.log('\n⚠️  payment_date column is missing. Adding it now...');
    
    // Step 3: Add payment_date column
    const alterQuery = `
      ALTER TABLE payments 
      ADD COLUMN payment_date DATETIME DEFAULT CURRENT_TIMESTAMP
    `;
    
    db.query(alterQuery, (err) => {
      if (err) {
        console.error('❌ Failed to add column:', err.message);
        
        // If column exists error, ignore it
        if (err.code === 'ER_DUP_FIELDNAME') {
          console.log('✅ Column already exists (concurrent add)');
        }
      } else {
        console.log('✅ Successfully added payment_date column');
      }
      
      // Step 4: Verify the change
      db.query('SHOW COLUMNS FROM payments', (err, newColumns) => {
        if (err) {
          console.error('❌ Verification failed:', err.message);
        } else {
          console.log('\n📋 Updated table structure:');
          newColumns.forEach(col => {
            console.log(`   - ${col.Field} (${col.Type})`);
          });
        }
        
        console.log('\n🎉 Database update complete!');
        console.log('You can now run your server again.\n');
        db.end();
      });
    });
  });
});