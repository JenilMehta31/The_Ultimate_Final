// debugStations.js - Check if stations are properly loaded
const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

console.log('\n🔍 STATION DIAGNOSTIC\n================================\n');

db.connect((err) => {
  if (err) {
    console.log('❌ Database connection failed:', err.message);
    process.exit(1);
  }
  
  console.log('✅ Database connected\n');
  
  // Check train_routes table
  db.query('SELECT COUNT(*) as count FROM train_routes', (err, results) => {
    if (err) {
      console.log('❌ Error querying train_routes:', err.message);
      db.end();
      process.exit(1);
    }
    
    const routeCount = results[0].count;
    console.log(`📊 Total route entries: ${routeCount}`);
    
    if (routeCount === 0) {
      console.log('\n❌ PROBLEM: train_routes table is EMPTY!');
      console.log('   The import script may have failed.');
      console.log('   Run: node importCompleteRoutes.js trains.csv\n');
      db.end();
      process.exit(1);
    }
    
    // Check distinct stations
    db.query('SELECT COUNT(DISTINCT station_name) as count FROM train_routes', (err, results) => {
      if (err) {
        console.log('❌ Error counting stations:', err.message);
        db.end();
        process.exit(1);
      }
      
      const stationCount = results[0].count;
      console.log(`📍 Unique stations: ${stationCount}\n`);
      
      if (stationCount === 0) {
        console.log('❌ PROBLEM: No stations found!\n');
        db.end();
        process.exit(1);
      }
      
      // Get sample stations (exactly as the API does)
      const apiQuery = 'SELECT DISTINCT UPPER(TRIM(station_name)) as station FROM train_routes ORDER BY station ASC LIMIT 20';
      
      db.query(apiQuery, (err, results) => {
        if (err) {
          console.log('❌ Error getting stations:', err.message);
          db.end();
          process.exit(1);
        }
        
        console.log('📋 Sample stations (first 20):\n');
        
        if (results.length === 0) {
          console.log('❌ API query returned EMPTY results!\n');
        } else {
          results.forEach((row, idx) => {
            console.log(`   ${idx + 1}. ${row.station}`);
          });
          
          console.log('\n✅ Stations are available in database!');
          
          // Transform as the API does
          const stations = results.map(row => row.station).filter(s => s && s.trim());
          console.log(`\n✅ After transformation: ${stations.length} stations`);
          console.log('   Sample JSON output:', JSON.stringify(stations.slice(0, 5)));
        }
        
        console.log('\n================================');
        console.log('DIAGNOSTIC TESTS:\n');
        
        // Test 1: Check for NULL values
        db.query('SELECT COUNT(*) as count FROM train_routes WHERE station_name IS NULL', (err, results) => {
          if (results && results[0].count > 0) {
            console.log(`⚠️  Found ${results[0].count} NULL station names`);
          } else {
            console.log('✅ No NULL station names');
          }
          
          // Test 2: Check for empty strings
          db.query("SELECT COUNT(*) as count FROM train_routes WHERE station_name = '' OR station_name = ' '", (err, results) => {
            if (results && results[0].count > 0) {
              console.log(`⚠️  Found ${results[0].count} empty station names`);
            } else {
              console.log('✅ No empty station names');
            }
            
            // Test 3: Sample train with routes
            db.query(`
              SELECT t.train_number, t.train_name, 
                     GROUP_CONCAT(r.station_name ORDER BY r.station_order) as route
              FROM trains t
              JOIN train_routes r ON t.id = r.train_id
              GROUP BY t.id
              LIMIT 3
            `, (err, results) => {
              console.log('\n📊 Sample trains with routes:\n');
              if (results && results.length > 0) {
                results.forEach(train => {
                  console.log(`   ${train.train_number}: ${train.train_name}`);
                  console.log(`   Route: ${train.route}\n`);
                });
                console.log('✅ Routes are properly linked to trains');
              } else {
                console.log('⚠️  No trains with routes found');
              }
              
              console.log('\n================================');
              console.log('NEXT STEPS:\n');
              console.log('1. Make sure server is running: node server.js');
              console.log('2. Test API directly: http://localhost:3000/api/stations');
              console.log('3. Check browser console (F12) for JavaScript errors');
              console.log('4. If API returns empty [], restart the server');
              console.log('================================\n');
              
              db.end();
              process.exit(0);
            });
          });
        });
      });
    });
  });
});