// importMultiStationRoutes.js
const fs = require('fs');
const mysql = require('mysql2/promise');
const readline = require('readline');

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
};

async function importRoutes() {
  const csvFile = process.argv[2];
  if (!csvFile || !fs.existsSync(csvFile)) {
    console.log('Usage: node importMultiStationRoutes.js <csv_file>');
    process.exit(1);
  }

  const connection = await mysql.createConnection(dbConfig);
  const rl = readline.createInterface({
    input: fs.createReadStream(csvFile),
    crlfDelay: Infinity
  });

  let lineNumber = 0;
  let currentTrain = null;
  const trains = new Map();

  for await (const line of rl) {
    lineNumber++;
    if (lineNumber === 1) continue; // skip header

    const [trainNo, trainName, stationName, stationOrder, arrTime, depTime, distance] = line.split(',');

    if (!trains.has(trainNo)) {
      // Create train
      const [result] = await connection.execute(
        'INSERT INTO trains (train_number, train_name, departure_date, base_price, total_seats) VALUES (?, ?, CURDATE(), 500, 100)',
        [trainNo, trainName]
      );
      
      trains.set(trainNo, result.insertId);
      
      // Create seats for this train
      const trainId = result.insertId;
      const rows = ['A', 'B', 'C', 'D', 'E'];
      for (const row of rows) {
        for (let col = 1; col <= 20; col++) {
          await connection.execute(
            'INSERT INTO seats (train_id, seat_number, seat_class, base_price) VALUES (?, ?, ?, ?)',
            [trainId, row + col, 'Economy', 500]
          );
        }
      }
      
      console.log(`✅ Created train: ${trainNo} - ${trainName}`);
    }

    const trainId = trains.get(trainNo);

    // Insert route station
    await connection.execute(
      'INSERT INTO train_routes (train_id, station_name, station_order, arrival_time, departure_time, distance_from_start) VALUES (?, ?, ?, ?, ?, ?)',
      [trainId, stationName.toUpperCase(), parseInt(stationOrder), arrTime || null, depTime || null, parseInt(distance)]
    );

    console.log(`   Station ${stationOrder}: ${stationName}`);
  }

  console.log('\n✅ Import completed!');
  await connection.end();
  process.exit(0);
}

importRoutes().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});