// debugSearch.js - Test if trains exist between two stations
const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

const fromStation = process.argv[2] || 'AHMEDABAD JN';
const toStation = process.argv[3] || 'ANAND JN';

console.log('\n🔍 TRAIN SEARCH DIAGNOSTIC\n================================\n');
console.log(`Searching trains from: ${fromStation}`);
console.log(`                   to: ${toStation}\n`);

db.connect((err) => {
  if (err) {
    console.log('❌ Database connection failed:', err.message);
    process.exit(1);
  }

  // Test 1: Check if stations exist in database
  console.log('TEST 1: Checking if stations exist...\n');
  
  const stationCheckQuery = `
    SELECT DISTINCT UPPER(TRIM(station_name)) as station 
    FROM train_routes 
    WHERE UPPER(TRIM(station_name)) IN (?, ?)
  `;
  
  db.query(stationCheckQuery, [fromStation.toUpperCase(), toStation.toUpperCase()], (err, results) => {
    if (err) {
      console.log('❌ Error:', err.message);
      db.end();
      process.exit(1);
    }
    
    console.log(`Found ${results.length} matching stations:`);
    results.forEach(r => console.log(`  - ${r.station}`));
    
    if (results.length < 2) {
      console.log('\n❌ PROBLEM: One or both stations not found in database!');
      console.log('\n💡 Try searching for similar station names:');
      
      const similarQuery = `
        SELECT DISTINCT station_name 
        FROM train_routes 
        WHERE station_name LIKE ? OR station_name LIKE ?
        LIMIT 10
      `;
      
      db.query(similarQuery, [`%${fromStation.split(' ')[0]}%`, `%${toStation.split(' ')[0]}%`], (err, similar) => {
        if (similar && similar.length > 0) {
          console.log('\nSimilar stations found:');
          similar.forEach(s => console.log(`  - ${s.station_name}`));
        }
        db.end();
        process.exit(0);
      });
      return;
    }
    
    console.log('✅ Both stations exist in database\n');
    
    // Test 2: Find trains that pass through both stations
    console.log('TEST 2: Looking for trains between these stations...\n');
    
    const trainSearchQuery = `
      SELECT DISTINCT
        t.id,
        t.train_number,
        t.train_name,
        r1.station_name as from_station,
        r1.station_order as from_order,
        r1.departure_time,
        r2.station_name as to_station,
        r2.station_order as to_order,
        r2.arrival_time,
        (r2.distance_from_start - r1.distance_from_start) as distance
      FROM trains t
      JOIN train_routes r1 ON t.id = r1.train_id
      JOIN train_routes r2 ON t.id = r2.train_id
      WHERE UPPER(TRIM(r1.station_name)) = ?
      AND UPPER(TRIM(r2.station_name)) = ?
      AND r1.station_order < r2.station_order
      LIMIT 10
    `;
    
    db.query(trainSearchQuery, [fromStation.toUpperCase(), toStation.toUpperCase()], (err, trains) => {
      if (err) {
        console.log('❌ Query error:', err.message);
        db.end();
        process.exit(1);
      }
      
      if (trains.length === 0) {
        console.log('❌ NO TRAINS FOUND between these stations!\n');
        console.log('This could mean:');
        console.log('1. No trains travel this route');
        console.log('2. Stations are in reverse order (try swapping them)');
        console.log('3. Station names don\'t match exactly\n');
        
        // Check reverse direction
        console.log('Checking reverse direction...\n');
        db.query(trainSearchQuery, [toStation.toUpperCase(), fromStation.toUpperCase()], (err, reverseTrains) => {
          if (reverseTrains && reverseTrains.length > 0) {
            console.log(`✅ Found ${reverseTrains.length} trains in REVERSE direction!`);
            console.log(`   Try: ${toStation} → ${fromStation}\n`);
          } else {
            console.log('❌ No trains in reverse direction either\n');
          }
          
          // Show trains that stop at FROM station
          console.log('Trains that stop at FROM station:\n');
          db.query(`
            SELECT DISTINCT t.train_number, t.train_name,
                   GROUP_CONCAT(r.station_name ORDER BY r.station_order SEPARATOR ' → ') as route
            FROM trains t
            JOIN train_routes r ON t.id = r.train_id
            WHERE t.id IN (
              SELECT train_id FROM train_routes WHERE UPPER(TRIM(station_name)) = ?
            )
            GROUP BY t.id
            LIMIT 5
          `, [fromStation.toUpperCase()], (err, fromTrains) => {
            if (fromTrains && fromTrains.length > 0) {
              fromTrains.forEach(t => {
                console.log(`  ${t.train_number}: ${t.train_name}`);
                console.log(`  Route: ${t.route}\n`);
              });
            }
            db.end();
            process.exit(0);
          });
        });
        return;
      }
      
      console.log(`✅ Found ${trains.length} trains!\n`);
      trains.forEach(train => {
        console.log(`Train: ${train.train_number} - ${train.train_name}`);
        console.log(`  From: ${train.from_station} (Order: ${train.from_order}) at ${train.departure_time}`);
        console.log(`  To: ${train.to_station} (Order: ${train.to_order}) at ${train.arrival_time}`);
        console.log(`  Distance: ${train.distance} km\n`);
      });
      
      console.log('================================');
      console.log('✅ TRAINS EXIST IN DATABASE!');
      console.log('================================\n');
      console.log('If the website shows "No trains found", the issue is with:');
      console.log('1. Date filtering (check departure_date in trains table)');
      console.log('2. Seat availability calculation');
      console.log('3. Server-side search query\n');
      
      db.end();
      process.exit(0);
    });
  });
});