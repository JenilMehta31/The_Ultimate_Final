// importCompleteRoutes.js - Complete fix with all required fields
const fs = require('fs');
const mysql = require('mysql2/promise');
const readline = require('readline');

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
};

// Parse CSV line properly (handles commas in quotes)
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// Calculate duration between two times
function calculateDuration(departureTime, arrivalTime) {
  try {
    const [depH, depM] = departureTime.split(':').map(Number);
    const [arrH, arrM] = arrivalTime.split(':').map(Number);
    let arrMin = arrH * 60 + arrM;
    let depMin = depH * 60 + depM;
    if (arrMin < depMin) arrMin += 24 * 60; // Next day arrival
    const diff = arrMin - depMin;
    return `${Math.floor(diff / 60)}h ${diff % 60}m`;
  } catch {
    return '2h 0m';
  }
}

async function importTrains() {
  const csvFile = process.argv[2] || 'trains.csv';
  
  if (!fs.existsSync(csvFile)) {
    console.log('❌ CSV file not found!');
    console.log('Usage: node importCompleteRoutes.js <csv_file>');
    process.exit(1);
  }

  console.log('\n🚂 COMPLETE ROUTE IMPORT\n================================\n');
  console.log('📁 File:', csvFile);

  const connection = await mysql.createConnection(dbConfig);
  
  // Get table structure to know what columns exist
  console.log('🔍 Analyzing database schema...');
  const [columns] = await connection.execute("SHOW COLUMNS FROM trains");
  const columnNames = columns.map(col => col.Field);
  console.log('📋 Trains table columns:', columnNames.join(', '));
  
  const [seatColumns] = await connection.execute("SHOW COLUMNS FROM seats");
  const seatColumnNames = seatColumns.map(col => col.Field);
  console.log('📋 Seats table columns:', seatColumnNames.join(', '));
  
  // Clear existing data
  console.log('\n🗑️  Clearing old data...');
  await connection.execute('SET FOREIGN_KEY_CHECKS = 0');
  await connection.execute('TRUNCATE TABLE payments');
  await connection.execute('TRUNCATE TABLE seat_bookings');
  await connection.execute('TRUNCATE TABLE bookings');
  await connection.execute('TRUNCATE TABLE seats');
  await connection.execute('TRUNCATE TABLE train_routes');
  await connection.execute('TRUNCATE TABLE trains');
  await connection.execute('SET FOREIGN_KEY_CHECKS = 1');
  console.log('✅ Old data cleared\n');

  const rl = readline.createInterface({
    input: fs.createReadStream(csvFile),
    crlfDelay: Infinity
  });

  let lineNumber = 0;
  let trainCount = 0;
  let routeCount = 0;
  let seatCount = 0;
  let skippedRows = 0;
  
  const trainMap = new Map(); // trainNumber -> {trainId, source, destination, firstDep, lastArr}
  const trainRoutes = new Map(); // trainNumber -> array of route stations

  // First pass: Collect all route data for each train
  console.log('📖 Reading CSV file...\n');
  
  for await (const line of rl) {
    lineNumber++;
    if (lineNumber === 1) continue; // Skip header

    const fields = parseCSVLine(line);
    
    if (fields.length < 12) {
      skippedRows++;
      continue;
    }

    // CSV columns: 0:TrainNo, 1:TrainName, 2:islno, 3:StationCode, 
    // 4:StationName, 5:Arrival, 6:Departure, 7:Distance,
    // 8:SourceCode, 9:SourceName, 10:DestCode, 11:DestName
    
    const trainNo = fields[0].trim();
    const trainName = fields[1].trim().toUpperCase();
    const stationOrder = parseInt(fields[2].trim()) || 0;
    const stationName = fields[4].trim().toUpperCase();
    const arrivalTime = fields[5].trim();
    const departureTime = fields[6].trim();
    const distance = parseInt(fields[7].trim()) || 0;
    const sourceName = fields[9].trim().toUpperCase();
    const destName = fields[11].trim().toUpperCase();

    if (!trainNo || !trainName || !stationName) {
      skippedRows++;
      continue;
    }

    // Store route data
    if (!trainRoutes.has(trainNo)) {
      trainRoutes.set(trainNo, []);
    }
    
    trainRoutes.get(trainNo).push({
      trainName,
      stationOrder,
      stationName,
      arrivalTime: arrivalTime === '00:00:00' ? null : arrivalTime,
      departureTime: departureTime === '00:00:00' ? null : departureTime,
      distance,
      sourceName,
      destName
    });
  }

  console.log(`✅ Found ${trainRoutes.size} unique trains\n`);
  console.log('💾 Importing trains and routes...\n');

  const today = new Date().toISOString().split('T')[0];

  // Second pass: Insert trains and routes
  for (const [trainNo, routes] of trainRoutes.entries()) {
    if (routes.length === 0) continue;

    // Sort routes by station order
    routes.sort((a, b) => a.stationOrder - b.stationOrder);

    // Remove duplicate station orders (keep first occurrence)
    const uniqueRoutes = [];
    const seenOrders = new Set();
    for (const route of routes) {
      if (!seenOrders.has(route.stationOrder)) {
        uniqueRoutes.push(route);
        seenOrders.add(route.stationOrder);
      }
    }

    if (uniqueRoutes.length === 0) continue;

    const firstStation = uniqueRoutes[0];
    const lastStation = uniqueRoutes[uniqueRoutes.length - 1];
    const trainName = firstStation.trainName;
    const source = firstStation.sourceName || firstStation.stationName;
    const destination = lastStation.destName || lastStation.stationName;
    const departureTime = firstStation.departureTime || '00:00:00';
    const arrivalTime = lastStation.arrivalTime || '23:59:00';
    const totalDistance = lastStation.distance;
    const duration = calculateDuration(departureTime, arrivalTime);

    try {
      // Build INSERT query based on available columns
      let insertQuery = 'INSERT INTO trains (train_number, train_name';
      let insertValues = [trainNo, trainName];
      
      if (columnNames.includes('source')) {
        insertQuery += ', source';
        insertValues.push(source);
      }
      if (columnNames.includes('destination')) {
        insertQuery += ', destination';
        insertValues.push(destination);
      }
      if (columnNames.includes('departure_time')) {
        insertQuery += ', departure_time';
        insertValues.push(departureTime);
      }
      if (columnNames.includes('arrival_time')) {
        insertQuery += ', arrival_time';
        insertValues.push(arrivalTime);
      }
      if (columnNames.includes('duration')) {
        insertQuery += ', duration';
        insertValues.push(duration);
      }
      if (columnNames.includes('departure_date')) {
        insertQuery += ', departure_date';
        insertValues.push(today);
      }
      if (columnNames.includes('departure')) {
        insertQuery += ', departure';
        insertValues.push(today);
      }
      if (columnNames.includes('base_price')) {
        insertQuery += ', base_price';
        insertValues.push(500);
      }
      if (columnNames.includes('price')) {
        insertQuery += ', price';
        insertValues.push(500);
      }
      if (columnNames.includes('total_seats')) {
        insertQuery += ', total_seats';
        insertValues.push(100);
      }
      
      insertQuery += ') VALUES (' + insertValues.map(() => '?').join(', ') + ')';

      const [result] = await connection.execute(insertQuery, insertValues);
      const trainId = result.insertId;
      trainCount++;

      // Generate seats for this train
      const rows = ['A', 'B', 'C', 'D', 'E'];
      const seatsPerRow = 20;
      
      for (const row of rows) {
        for (let col = 1; col <= seatsPerRow; col++) {
          const seatCode = row + col;
          
          let seatQuery = 'INSERT INTO seats (train_id, seat_number';
          let seatValues = [trainId, seatCode];
          
          if (seatColumnNames.includes('seat_class')) {
            seatQuery += ', seat_class';
            seatValues.push('Economy');
          }
          if (seatColumnNames.includes('base_price')) {
            seatQuery += ', base_price';
            seatValues.push(500);
          }
          if (seatColumnNames.includes('price')) {
            seatQuery += ', price';
            seatValues.push(500);
          }
          if (seatColumnNames.includes('is_booked')) {
            seatQuery += ', is_booked';
            seatValues.push(false);
          }
          
          seatQuery += ') VALUES (' + seatValues.map(() => '?').join(', ') + ')';
          
          await connection.execute(seatQuery, seatValues);
          seatCount++;
        }
      }

      // Insert all route stations (skip duplicates)
      for (const route of routes) {
        try {
          await connection.execute(
            `INSERT INTO train_routes 
             (train_id, station_name, station_order, arrival_time, departure_time, distance_from_start)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [trainId, route.stationName, route.stationOrder, route.arrivalTime, route.departureTime, route.distance]
          );
          routeCount++;
        } catch (err) {
          if (!err.message.includes('Duplicate entry')) {
            throw err; // Re-throw if it's not a duplicate error
          }
          // Silently skip duplicate station orders
        }
      }

      if (trainCount % 100 === 0) {
        console.log(`✅ Processed ${trainCount} trains, ${routeCount} routes...`);
      }

    } catch (err) {
      console.log(`⚠️  Train ${trainNo}: ${err.message}`);
      skippedRows++;
    }
  }

  console.log('\n================================');
  console.log('✅ IMPORT COMPLETED!');
  console.log('================================');
  console.log(`🚂 Trains imported: ${trainCount}`);
  console.log(`🛤️  Route stations: ${routeCount}`);
  console.log(`💺 Seats created: ${seatCount}`);
  console.log(`⚠️  Trains skipped: ${skippedRows}`);
  console.log('================================\n');

  // Show summary
  console.log('📊 SUMMARY:\n');
  
  const [stations] = await connection.execute(
    'SELECT COUNT(DISTINCT station_name) as count FROM train_routes'
  );
  console.log(`✅ Unique stations: ${stations[0].count}`);

  console.log('\n📍 Sample Stations (first 20):\n');
  const [stationList] = await connection.execute(
    'SELECT DISTINCT station_name FROM train_routes ORDER BY station_name LIMIT 20'
  );
  stationList.forEach(s => console.log(`   - ${s.station_name}`));

  console.log('\n🚂 Sample Trains (first 5 with routes):\n');
  const [trainList] = await connection.execute(`
    SELECT t.train_number, t.train_name,
           GROUP_CONCAT(r.station_name ORDER BY r.station_order SEPARATOR ' → ') as route
    FROM trains t
    JOIN train_routes r ON t.id = r.train_id
    GROUP BY t.id
    LIMIT 5
  `);
  trainList.forEach(t => {
    console.log(`   ${t.train_number}: ${t.train_name}`);
    console.log(`   Route: ${t.route}\n`);
  });

  console.log('================================');
  console.log('🎉 READY TO USE!');
  console.log('================================');
  console.log('Next steps:');
  console.log('1. Start server: node server.js');
  console.log('2. Visit: http://localhost:3000');
  console.log('3. Try booking between ANY two stations!');
  console.log('================================\n');

  await connection.end();
  process.exit(0);
}

importTrains().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});