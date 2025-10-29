// fixAllTables.js - Comprehensive database schema fix
// Save as: fixAllTables.js
// Run with: node fixAllTables.js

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
  console.log('🔧 Starting comprehensive schema fix...\n');
  
  // Define all required updates
  const updates = [
    {
      table: 'bookings',
      column: 'payment_method',
      query: `ALTER TABLE bookings ADD COLUMN payment_method VARCHAR(50) DEFAULT NULL`,
      description: 'Adding payment_method to bookings'
    },
    {
      table: 'bookings',
      column: 'base_amount',
      query: `ALTER TABLE bookings ADD COLUMN base_amount DECIMAL(10,2) DEFAULT 0`,
      description: 'Adding base_amount to bookings'
    },
    {
      table: 'bookings',
      column: 'meal_amount',
      query: `ALTER TABLE bookings ADD COLUMN meal_amount DECIMAL(10,2) DEFAULT 0`,
      description: 'Adding meal_amount to bookings'
    },
    {
      table: 'bookings',
      column: 'gst_amount',
      query: `ALTER TABLE bookings ADD COLUMN gst_amount DECIMAL(10,2) DEFAULT 0`,
      description: 'Adding gst_amount to bookings'
    },
    {
      table: 'payments',
      column: 'payment_date',
      query: `ALTER TABLE payments ADD COLUMN payment_date DATETIME DEFAULT CURRENT_TIMESTAMP`,
      description: 'Adding payment_date to payments'
    },
    {
      table: 'payments',
      column: 'status',
      query: `ALTER TABLE payments ADD COLUMN status VARCHAR(20) DEFAULT 'success'`,
      description: 'Adding status to payments'
    }
  ];
  
  let completed = 0;
  let added = 0;
  let skipped = 0;
  
  // Process each update
  updates.forEach((update) => {
    // Check if column exists
    db.query(`SHOW COLUMNS FROM ${update.table} LIKE '${update.column}'`, (err, results) => {
      if (err) {
        console.error(`❌ Error checking ${update.table}.${update.column}:`, err.message);
        completed++;
        checkCompletion();
        return;
      }
      
      if (results.length > 0) {
        console.log(`✅ ${update.table}.${update.column} - Already exists`);
        skipped++;
        completed++;
        checkCompletion();
      } else {
        console.log(`⚙️  ${update.description}...`);
        db.query(update.query, (err) => {
          if (err) {
            console.error(`❌ Failed: ${err.message}`);
          } else {
            console.log(`   ✅ Successfully added ${update.table}.${update.column}`);
            added++;
          }
          completed++;
          checkCompletion();
        });
      }
    });
  });
  
  function checkCompletion() {
    if (completed === updates.length) {
      console.log('\n' + '='.repeat(50));
      console.log('📊 Summary:');
      console.log(`   ✅ Added: ${added} column(s)`);
      console.log(`   ⏭️  Skipped: ${skipped} column(s) (already existed)`);
      console.log('='.repeat(50));
      
      // Verify final structure
      console.log('\n📋 Verifying table structures...\n');
      
      verifyTable('bookings', () => {
        verifyTable('payments', () => {
          verifyTable('passenger_details', () => {
            console.log('\n🎉 Database schema update complete!');
            console.log('You can now restart your server.\n');
            db.end();
          });
        });
      });
    }
  }
  
  function verifyTable(tableName, callback) {
    db.query(`SHOW COLUMNS FROM ${tableName}`, (err, columns) => {
      if (err) {
        console.error(`❌ Error verifying ${tableName}:`, err.message);
      } else {
        console.log(`📋 ${tableName.toUpperCase()} table structure:`);
        columns.forEach(col => {
          const nullable = col.Null === 'YES' ? '(nullable)' : '(required)';
          console.log(`   - ${col.Field}: ${col.Type} ${nullable}`);
        });
        console.log('');
      }
      callback();
    });
  }
});