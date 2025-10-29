// importTrains.js - Import trains from CSV file (Robust Version)
const fs = require('fs');
const mysql = require('mysql2/promise');
const readline = require('readline');

// MySQL Connection (using promise-based mysql2)
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
};

// Calculate journey duration
function calculateDuration(arrivalTime, departureTime) {
  try {
    const [arrHour, arrMin] = arrivalTime.split(':').map(Number);
    const [depHour, depMin] = departureTime.split(':').map(Number);
    let arrMinutes = arrHour * 60 + arrMin;
    let depMinutes = depHour * 60 + depMin;
    if (arrMinutes < depMinutes) arrMinutes += 24 * 60;
    const diff = arrMinutes - depMinutes;
    return `${Math.floor(diff / 60)}h ${diff % 60}m`;
  } catch {
    return '1h 0m';
  }
}

// Generate price based on distance or fixed default
function generatePrice(distance = 200) {
  return Math.min(Math.max(distance * 1.5, 100), 5000);
}

// Parse CSV line with quotes
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && (i === 0 || line[i - 1] !== '\\')) {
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

// Import trains from CSV
async function importTrains() {
  const csvFile = process.argv[2];
  if (!csvFile || !fs.existsSync(csvFile)) {
    console.log('Usage: node importTrains.js <csv_file_path>');
    process.exit(1);
  }

  console.log('\n🚂 TRAIN DATA IMPORT TOOL\n=========================');

  const connection = await mysql.createConnection(dbConfig);
  const rl = readline.createInterface({
    input: fs.createReadStream(csvFile),
    crlfDelay: Infinity
  });

  let lineNumber = 0;
  let trainCount = 0;
  let seatCount = 0;
  let skippedRows = 0;
  const trainMap = new Map();

  for await (const line of rl) {
    lineNumber++;
    if (lineNumber === 1) continue; // skip header

    const fields = parseCSVLine(line);

    if (fields.length < 12) {
      console.log(`⚠️  Line ${lineNumber}: Insufficient fields (${fields.length}), skipping`);
      skippedRows++;
      continue;
    }

    const clean = (s) => s.replace(/^['"]|['"]$/g, '').trim().toUpperCase();

    const trainNo = clean(fields[0]);
    const trainName = clean(fields[1]);
    const departureTime = fields[6].replace(/^['"]|['"]$/g, '').trim();
    const arrivalTime = fields[5].replace(/^['"]|['"]$/g, '').trim();
    const sourceName = clean(fields[9]);
    const destName = clean(fields[11]);

    if (!trainNo || !trainName || !sourceName || !destName || !departureTime || !arrivalTime) {
      console.log(`⚠️  Line ${lineNumber}: Missing required fields, skipping`);
      skippedRows++;
      continue;
    }

    const trainKey = `${trainNo}_${sourceName}_${destName}`;
    if (trainMap.has(trainKey)) continue;
    trainMap.set(trainKey, true);

    const duration = calculateDuration(arrivalTime, departureTime);
    const price = generatePrice();
    const totalSeats = 100;
    const today = new Date().toISOString().split('T')[0];

    try {
      // Insert train
      const [result] = await connection.execute(
        `INSERT INTO trains 
          (train_number, train_name, source, destination, departure_time, arrival_time, duration, total_seats, price, departure)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [trainNo, trainName, sourceName, destName, departureTime, arrivalTime, duration, totalSeats, price, today]
      );

      const trainId = result.insertId;
      trainCount++;

      // Generate seats
      const rows = ['A', 'B', 'C', 'D', 'E'];
      const seatsPerRow = Math.ceil(totalSeats / rows.length);
      let seatNum = 0;

      for (const row of rows) {
        for (let col = 1; col <= seatsPerRow && seatNum < totalSeats; col++) {
          const seatCode = row + col;
          await connection.execute(
            `INSERT INTO seats (train_id, seat_number, seat_class, price, is_booked)
             VALUES (?, ?, ?, ?, ?)`,
            [trainId, seatCode, 'Economy', price, false]
          );
          seatNum++;
          seatCount++;
        }
      }

      console.log(`✅ Line ${lineNumber}: ${trainNo} - ${trainName} | Seats created: ${totalSeats}`);

    } catch (err) {
      console.log(`✗ Line ${lineNumber}: Error inserting train - ${err.message}`);
      skippedRows++;
    }
  }

  console.log('\n=========================');
  console.log('✅ IMPORT COMPLETED');
  console.log(`Trains imported: ${trainCount}`);
  console.log(`Seats created: ${seatCount}`);
  console.log(`Rows skipped: ${skippedRows}`);
  console.log('=========================');

  await connection.end();
  process.exit(0);
}

// Start import
importTrains().catch(err => {
  console.log('Error:', err.message);
  process.exit(1);
});
