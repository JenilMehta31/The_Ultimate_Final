// checkPassengerTable.js - Check if passenger_details table exists
const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

console.log('\n🔍 CHECKING PASSENGER_DETAILS TABLE\n================================\n');

db.connect((err) => {
  if (err) {
    console.log('❌ Database connection failed:', err.message);
    process.exit(1);
  }

  console.log('✅ Database connected\n');

  // Check if table exists
  db.query("SHOW TABLES LIKE 'passenger_details'", (err, results) => {
    if (err) {
      console.log('❌ Error checking table:', err.message);
      db.end();
      process.exit(1);
    }

    if (results.length === 0) {
      console.log('❌ passenger_details table does NOT exist!\n');
      console.log('Creating the table now...\n');
      
      const createTableQuery = `
        CREATE TABLE passenger_details (
          id INT AUTO_INCREMENT PRIMARY KEY,
          booking_id INT NOT NULL,
          seat_id INT NOT NULL,
          passenger_name VARCHAR(100) NOT NULL,
          age INT NOT NULL,
          gender ENUM('Male', 'Female', 'Other') NOT NULL,
          berth_preference VARCHAR(20),
          meal_preference VARCHAR(20),
          id_type ENUM('Aadhar', 'PAN', 'Passport', 'Voter ID', 'Driving License') NOT NULL,
          id_number VARCHAR(50) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
          FOREIGN KEY (seat_id) REFERENCES seats(id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `;

      db.query(createTableQuery, (err) => {
        if (err) {
          console.log('❌ Error creating table:', err.message);
          db.end();
          process.exit(1);
        }

        console.log('✅ passenger_details table created successfully!\n');
        showTableStructure();
      });
    } else {
      console.log('✅ passenger_details table exists\n');
      showTableStructure();
    }
  });
});

function showTableStructure() {
  db.query('DESCRIBE passenger_details', (err, results) => {
    if (err) {
      console.log('❌ Error describing table:', err.message);
      db.end();
      process.exit(1);
    }

    console.log('📋 Table Structure:\n');
    console.log('Column Name          Type                  Null    Key');
    console.log('─────────────────────────────────────────────────────────');
    results.forEach(col => {
      console.log(
        `${col.Field.padEnd(20)} ${col.Type.padEnd(20)} ${col.Null.padEnd(7)} ${col.Key}`
      );
    });

    console.log('\n================================');
    console.log('✅ TABLE IS READY!');
    console.log('================================\n');

    // Check if bookings table has coach_class column
    db.query("SHOW COLUMNS FROM bookings LIKE 'coach_class'", (err, results) => {
      if (results && results.length === 0) {
        console.log('⚠️  Adding coach_class column to bookings table...\n');
        db.query('ALTER TABLE bookings ADD COLUMN coach_class VARCHAR(20) AFTER to_station_order', (err) => {
          if (err) {
            console.log('❌ Error adding coach_class:', err.message);
          } else {
            console.log('✅ coach_class column added to bookings\n');
          }
          db.end();
          process.exit(0);
        });
      } else {
        console.log('✅ bookings table has coach_class column\n');
        db.end();
        process.exit(0);
      }
    });
  });
}