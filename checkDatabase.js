// checkDatabase.js - Diagnostic script to check your database
const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',  // Add your password if needed
  database: 'railway_system'
});

console.log('\n🔍 RAILWAY DATABASE DIAGNOSTIC\n================================\n');

db.connect((err) => {
  if (err) {
    console.log('❌ Database connection failed!');
    console.log('   Error:', err.message);
    console.log('\n💡 Solution: Check your MySQL credentials in this script\n');
    process.exit(1);
  }
  
  console.log('✅ Database connected successfully!\n');
  
  // Check if tables exist
  const tables = ['users', 'trains', 'train_routes', 'seats', 'seat_bookings', 'bookings', 'payments'];
  let checkedTables = 0;
  
  console.log('📊 Checking Tables:\n');
  
  tables.forEach(table => {
    db.query(`SELECT COUNT(*) as count FROM ${table}`, (err, results) => {
      if (err) {
        console.log(`❌ Table "${table}": NOT FOUND`);
        console.log(`   Error: ${err.message}`);
      } else {
        const count = results[0].count;
        if (count > 0) {
          console.log(`✅ Table "${table}": ${count} rows`);
        } else {
          console.log(`⚠️  Table "${table}": EXISTS but EMPTY`);
        }
      }
      
      checkedTables++;
      
      if (checkedTables === tables.length) {
        // Check stations specifically
        console.log('\n📍 Checking Stations:\n');
        
        db.query('SELECT DISTINCT UPPER(TRIM(station_name)) as station FROM train_routes ORDER BY station', (err, results) => {
          if (err) {
            console.log('❌ Cannot query stations:', err.message);
          } else if (results.length === 0) {
            console.log('⚠️  NO STATIONS FOUND IN train_routes TABLE!');
            console.log('\n💡 Solution: Run the sample data script:');
            console.log('   mysql -u root -p railway_system < sample_data.sql\n');
          } else {
            console.log(`✅ Found ${results.length} stations:\n`);
            results.forEach(row => {
              console.log(`   - ${row.station}`);
            });
          }
          
          // Check trains
          console.log('\n🚂 Checking Trains:\n');
          
          db.query('SELECT train_number, train_name FROM trains', (err, results) => {
            if (err) {
              console.log('❌ Cannot query trains:', err.message);
            } else if (results.length === 0) {
              console.log('⚠️  NO TRAINS FOUND!');
              console.log('\n💡 Solution: Load sample data or import your CSV\n');
            } else {
              console.log(`✅ Found ${results.length} trains:\n`);
              results.forEach(train => {
                console.log(`   - ${train.train_number}: ${train.train_name}`);
              });
            }
            
            // Check train routes detail
            console.log('\n🛤️  Checking Train Routes:\n');
            
            db.query(`
              SELECT t.train_number, t.train_name, 
                     COUNT(r.id) as station_count,
                     GROUP_CONCAT(r.station_name ORDER BY r.station_order SEPARATOR ' → ') as route
              FROM trains t
              LEFT JOIN train_routes r ON t.id = r.train_id
              GROUP BY t.id
            `, (err, results) => {
              if (err) {
                console.log('❌ Cannot query routes:', err.message);
              } else {
                results.forEach(train => {
                  if (train.station_count > 0) {
                    console.log(`✅ ${train.train_number}: ${train.station_count} stations`);
                    console.log(`   Route: ${train.route}\n`);
                  } else {
                    console.log(`⚠️  ${train.train_number}: NO ROUTE DATA\n`);
                  }
                });
              }
              
              // Final summary
              console.log('\n================================');
              console.log('DIAGNOSTIC COMPLETE');
              console.log('================================\n');
              
              db.query('SELECT COUNT(*) as count FROM train_routes', (err, results) => {
                const routeCount = results ? results[0].count : 0;
                
                if (routeCount === 0) {
                  console.log('⚠️  ISSUE FOUND: No data in train_routes table');
                  console.log('\n📝 QUICK FIX:\n');
                  console.log('1. Make sure you created the new database schema');
                  console.log('2. Run: mysql -u root -p railway_system < sample_data.sql');
                  console.log('3. Restart your server: node server.js');
                  console.log('4. Refresh the browser\n');
                } else {
                  console.log('✅ Database looks good!');
                  console.log('\n💡 If dropdowns are still empty:');
                  console.log('1. Open browser console (F12)');
                  console.log('2. Check for errors');
                  console.log('3. Make sure server is running');
                  console.log('4. Try: http://localhost:3000/api/stations directly\n');
                }
                
                db.end();
                process.exit(0);
              });
            });
          });
        });
      }
    });
  });
});