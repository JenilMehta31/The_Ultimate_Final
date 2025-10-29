// checkDates.js - Check departure_date values
const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

console.log('\n📅 CHECKING TRAIN DATES\n================================\n');

db.connect((err) => {
  if (err) {
    console.log('❌ Connection failed:', err.message);
    process.exit(1);
  }

  // Check departure_date column
  db.query('SELECT train_number, train_name, departure_date, DATE(departure_date) as date_only FROM trains LIMIT 10', (err, results) => {
    if (err) {
      console.log('❌ Query error:', err.message);
      db.end();
      process.exit(1);
    }

    console.log('Sample train dates:\n');
    results.forEach(train => {
      console.log(`${train.train_number}: ${train.train_name}`);
      console.log(`  departure_date: ${train.departure_date}`);
      console.log(`  date_only: ${train.date_only}\n`);
    });

    // Check date range
    db.query('SELECT MIN(departure_date) as min_date, MAX(departure_date) as max_date, COUNT(*) as total FROM trains', (err, results) => {
      if (err) {
        console.log('❌ Error:', err.message);
      } else {
        console.log('================================');
        console.log('Date Range in Database:\n');
        console.log(`  Earliest date: ${results[0].min_date}`);
        console.log(`  Latest date: ${results[0].max_date}`);
        console.log(`  Total trains: ${results[0].total}`);
        console.log('================================\n');

        const today = new Date().toISOString().split('T')[0];
        console.log(`Today's date: ${today}`);
        console.log(`Date you're searching: 2025-10-23\n`);

        // Check how many trains match the search date
        db.query('SELECT COUNT(*) as count FROM trains WHERE DATE(departure_date) >= ?', ['2025-10-23'], (err, results) => {
          if (err) {
            console.log('❌ Error:', err.message);
          } else {
            console.log(`Trains with departure_date >= 2025-10-23: ${results[0].count}`);
            
            if (results[0].count === 0) {
              console.log('\n❌ PROBLEM FOUND: All trains have past dates!');
              console.log('\n💡 SOLUTION: Update all train dates to current/future dates\n');
              console.log('Run this SQL command:');
              console.log('UPDATE trains SET departure_date = CURDATE();');
            } else {
              console.log('\n✅ Trains with valid dates exist');
            }
          }
          db.end();
          process.exit(0);
        });
      }
    });
  });
});