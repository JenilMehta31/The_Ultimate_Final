// setup.js - Run this to set up your project
const mysql = require('mysql');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('\n🚂 RAILWAY MANAGEMENT SYSTEM - SETUP\n' + '='.repeat(50) + '\n');

// Ask for database credentials
rl.question('MySQL root password (press Enter if no password): ', (password) => {
  const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: password || '',
    multipleStatements: true
  });

  db.connect((err) => {
    if (err) {
      console.error('\n❌ Cannot connect to MySQL:', err.message);
      console.log('\n💡 Make sure MySQL is running:');
      console.log('   Windows: Start MySQL service from Services');
      console.log('   Mac: brew services start mysql');
      console.log('   Linux: sudo systemctl start mysql\n');
      process.exit(1);
    }

    console.log('✅ Connected to MySQL\n');
    console.log('📦 Setting up database...');

    // Create database and tables
    const setupSQL = `
      CREATE DATABASE IF NOT EXISTS railway_system;
      USE railway_system;

      -- Users table
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );

      -- Trains table
      CREATE TABLE IF NOT EXISTS trains (
        id INT AUTO_INCREMENT PRIMARY KEY,
        train_number VARCHAR(20) UNIQUE NOT NULL,
        train_name VARCHAR(100) NOT NULL,
        base_price DECIMAL(10,2) DEFAULT 500,
        total_seats INT DEFAULT 100,
        departure_date DATE DEFAULT (CURDATE()),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      -- Train routes table
      CREATE TABLE IF NOT EXISTS train_routes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        train_id INT NOT NULL,
        station_name VARCHAR(100) NOT NULL,
        station_order INT NOT NULL,
        arrival_time TIME,
        departure_time TIME,
        distance_from_start INT DEFAULT 0,
        day_offset INT DEFAULT 0,
        FOREIGN KEY (train_id) REFERENCES trains(id) ON DELETE CASCADE,
        UNIQUE KEY unique_train_station (train_id, station_order),
        INDEX idx_station (station_name),
        INDEX idx_train_route (train_id, station_order)
      );

      -- Seats table
      CREATE TABLE IF NOT EXISTS seats (
        id INT AUTO_INCREMENT PRIMARY KEY,
        train_id INT NOT NULL,
        seat_number VARCHAR(10) NOT NULL,
        coach_class VARCHAR(20) DEFAULT 'SL',
        seat_class VARCHAR(20) DEFAULT 'Economy',
        base_price DECIMAL(10,2) DEFAULT 500,
        price DECIMAL(10,2) DEFAULT 500,
        is_booked BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (train_id) REFERENCES trains(id) ON DELETE CASCADE,
        INDEX idx_train_seat (train_id, is_booked)
      );

      -- Bookings table
      CREATE TABLE IF NOT EXISTS bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        train_id INT NOT NULL,
        from_station VARCHAR(100) NOT NULL,
        to_station VARCHAR(100) NOT NULL,
        from_station_order INT NOT NULL,
        to_station_order INT NOT NULL,
        coach_class VARCHAR(20),
        booking_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        journey_date DATE NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        total_amount DECIMAL(10,2) DEFAULT 0,
        base_amount DECIMAL(10,2) DEFAULT 0,
        meal_amount DECIMAL(10,2) DEFAULT 0,
        gst_amount DECIMAL(10,2) DEFAULT 0,
        payment_method VARCHAR(50),
        passenger_details_completed BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (train_id) REFERENCES trains(id),
        INDEX idx_user (user_id),
        INDEX idx_status (status)
      );

      -- Seat bookings table
      CREATE TABLE IF NOT EXISTS seat_bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        seat_id INT NOT NULL,
        booking_id INT,
        from_station_order INT NOT NULL,
        to_station_order INT NOT NULL,
        FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE CASCADE,
        FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
        INDEX idx_seat_booking (seat_id, from_station_order, to_station_order)
      );

      -- Passenger details table
      CREATE TABLE IF NOT EXISTS passenger_details (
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
        FOREIGN KEY (seat_id) REFERENCES seats(id),
        INDEX idx_booking (booking_id)
      );

      -- Payments table
      CREATE TABLE IF NOT EXISTS payments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booking_id INT NOT NULL,
        payment_method VARCHAR(50),
        amount DECIMAL(10,2) NOT NULL,
        status VARCHAR(20) DEFAULT 'success',
        payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
      );

      -- Enable event scheduler for auto-cleanup
      SET GLOBAL event_scheduler = ON;

      -- Create auto-cleanup event
      DROP EVENT IF EXISTS auto_cleanup_expired_bookings;
      CREATE EVENT auto_cleanup_expired_bookings
      ON SCHEDULE EVERY 5 MINUTE
      DO
      BEGIN
        DELETE sb FROM seat_bookings sb
        JOIN bookings b ON sb.booking_id = b.id
        WHERE b.status = 'pending'
        AND b.booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE);

        UPDATE bookings 
        SET status = 'expired'
        WHERE status = 'pending'
        AND booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE);
      END;
    `;

    db.query(setupSQL, (err) => {
      if (err) {
        console.error('❌ Setup failed:', err.message);
        db.end();
        process.exit(1);
      }

      console.log('✅ Database and tables created successfully!');
      console.log('✅ Auto-cleanup event scheduled');

      // Check if sample data exists
      db.query('USE railway_system; SELECT COUNT(*) as count FROM trains', (err, result) => {
        if (err || result[0].count === 0) {
          console.log('\n📊 No sample data found.');
          console.log('💡 Next steps:');
          console.log('   1. Import your CSV: node importCompleteRoutesWithClasses_FIXED.js trains.csv');
          console.log('   2. Or manually add trains via the application');
        } else {
          console.log(`\n✅ Found ${result[0].count} trains in database`);
        }

        console.log('\n' + '='.repeat(50));
        console.log('🎉 SETUP COMPLETE!');
        console.log('='.repeat(50));
        console.log('\n🚀 To start the server:');
        console.log('   npm start\n');
        console.log('Then visit: http://localhost:3000\n');

        db.end();
        rl.close();
        process.exit(0);
      });
    });
  });
});