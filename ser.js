// server.js - Railway System with FIXED CONSISTENT PRICING
const express = require('express');
const mysql = require('mysql');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const app = express();

// Middleware
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// MySQL Connection
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

// Cleanup function
function cleanupExpiredBookings() {
  db.query(`
    DELETE sb FROM seat_bookings sb
    JOIN bookings b ON sb.booking_id = b.id
    WHERE b.status = 'pending'
    AND b.booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE)
  `, (err, result) => {
    if (!err && result.affectedRows > 0) {
      console.log(`Cleaned ${result.affectedRows} expired bookings`);
    }
  });
  
  db.query(`
    UPDATE bookings SET status = 'expired'
    WHERE status = 'pending'
    AND booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE)
  `);
}

// Run on server start
db.connect((err) => {
  if (err) {
    console.log('Error connecting to database:', err);
  } else {
    console.log('MySQL Connected Successfully');
    cleanupExpiredBookings();
    setInterval(cleanupExpiredBookings, 5 * 60 * 1000);
  }
});

// Session Middleware
app.use(session({
  secret: 'railway_secret_key_2024',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 1000 * 60 * 60 * 24 }
}));

// DYNAMIC PRICING CALCULATOR
// ====================
// Realistic IRCTC-style Pricing Function
// ====================
function calculateDynamicPrice(coachClass, bookedSeats, totalSeats, travelDate, distance) {
  // 1️⃣ Base fare per km for each class (approx. IRCTC averages)
  const farePerKm = {
    'General': 0.6,
    'SL': 1.0,     // Sleeper
    '3AC': 1.8,
    '2AC': 2.5,
    '1AC': 4.0
  };

  const baseFarePerKm = farePerKm[coachClass] || 1.0; // default 1.0 if class not found
  let finalPrice = distance * baseFarePerKm;

  // 2️⃣ Occupancy adjustment (gentle scaling)
  const occupancyRate = (bookedSeats / totalSeats) * 100;
  if (occupancyRate > 90) finalPrice *= 1.25;
  else if (occupancyRate > 75) finalPrice *= 1.15;
  else if (occupancyRate > 50) finalPrice *= 1.05;
  else if (occupancyRate < 20) finalPrice *= 0.9;

  // 3️⃣ Date-based adjustment (days before travel)
  const today = new Date();
  const tripDate = new Date(travelDate);
  const daysUntilTrip = Math.floor((tripDate - today) / (1000 * 60 * 60 * 24));

  if (daysUntilTrip <= 1) finalPrice *= 1.1;     // last-minute slightly higher
  else if (daysUntilTrip <= 3) finalPrice *= 1.05;
  else if (daysUntilTrip >= 30) finalPrice *= 0.95; // early booking small discount

  // 4️⃣ Weekend premium (5% bump)
  const dayOfWeek = tripDate.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) finalPrice *= 1.05;

  // 5️⃣ Service charge and rounding
  finalPrice += 15; // standard small service charge
  finalPrice = Math.round(finalPrice);

  // 6️⃣ Safety cap for realism (avoid excessive fares)
  if (finalPrice > distance * baseFarePerKm * 2) {
    finalPrice = Math.round(distance * baseFarePerKm * 2);
  }

  return finalPrice;
}


// Calculate duration
function calculateDuration(depTime, arrTime) {
  try {
    const [depH, depM] = depTime.split(':').map(Number);
    const [arrH, arrM] = arrTime.split(':').map(Number);
    let arrMin = arrH * 60 + arrM;
    let depMin = depH * 60 + depM;
    if (arrMin < depMin) arrMin += 24 * 60;
    const diff = arrMin - depMin;
    return `${Math.floor(diff / 60)}h ${diff % 60}m`;
  } catch {
    return 'N/A';
  }
}

// Routes
app.get('/', (req, res) => res.render('index'));

// Register
app.get('/register', (req, res) => res.render('register', { message: '' }));

app.post('/register', (req, res) => {
  const { email, password, passwordConfirm } = req.body;
  
  if (!email || !password || !passwordConfirm) {
    return res.status(400).render('register', { message: 'Please provide all fields' });
  }
  
  if (password !== passwordConfirm) {
    return res.status(400).render('register', { message: 'Passwords do not match' });
  }
  
  if (password.length < 6) {
    return res.status(400).render('register', { message: 'Password must be at least 6 characters' });
  }
  
  let hashedPassword = bcrypt.hashSync(password, 8);
  
  db.query('SELECT email FROM users WHERE email = ?', [email], (error, results) => {
    if (error) {
      return res.status(500).render('register', { message: 'Database error' });
    }
    
    if (results && results.length > 0) {
      return res.status(400).render('register', { message: 'Email already in use' });
    }
    
    db.query('INSERT INTO users SET ?', { email: email, password: hashedPassword }, (error) => {
      if (error) {
        return res.status(400).render('register', { message: 'Registration failed' });
      }
      return res.status(201).render('register', { message: 'User registered successfully! Redirecting to login...' });
    });
  });
});

// Login
app.get('/login', (req, res) => res.render('login', { message: '' }));

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).render('login', { message: 'Please provide email and password' });
  }
  
  db.query('SELECT * FROM users WHERE email = ?', [email], (error, results) => {
    if (error || !results || results.length === 0) {
      return res.status(401).render('login', { message: 'Email or password is incorrect' });
    }
    
    const passwordMatch = bcrypt.compareSync(password, results[0].password);
    if (!passwordMatch) {
      return res.status(401).render('login', { message: 'Email or password is incorrect' });
    }
    
    req.session.userId = results[0].id;
    req.session.user = results[0];
    return res.status(200).redirect('/search');
  });
});

// Get all stations
app.get('/api/stations', (req, res) => {
  const query = 'SELECT DISTINCT UPPER(TRIM(station_name)) as station FROM train_routes ORDER BY station ASC';
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    const stations = results.map(row => row.station).filter(s => s && s.trim());
    res.json(stations);
  });
});

// Search Page
app.get('/search', (req, res) => {
  if (req.session.userId) {
    res.render('search', { user: req.session.user });
  } else {
    res.redirect('/login');
  }
});

// Search Trains - Calculate price ONCE here
app.post('/search-trains', (req, res) => {
  const { from, to, date } = req.body;
  
  if (!from || !to || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  
  const fromStation = from.trim().toUpperCase();
  const toStation = to.trim().toUpperCase();
  
  const query = `
    SELECT DISTINCT
      t.id,
      t.train_number,
      t.train_name,
      t.base_price,
      t.total_seats,
      r1.station_name as from_station,
      r1.station_order as from_order,
      r1.departure_time as departure_time,
      r1.distance_from_start as from_distance,
      r2.station_name as to_station,
      r2.station_order as to_order,
      r2.arrival_time as arrival_time,
      r2.distance_from_start as to_distance,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id
    JOIN train_routes r2 ON t.id = r2.train_id
    WHERE UPPER(TRIM(r1.station_name)) = ?
    AND UPPER(TRIM(r2.station_name)) = ?
    AND r1.station_order < r2.station_order
    ORDER BY r1.departure_time
  `;
  
  db.query(query, [fromStation, toStation], (err, trains) => {
    if (err) {
      console.log('Search error:', err);
      return res.status(500).json({ error: err.message });
    }
    
    if (trains.length === 0) {
      return res.json([]);
    }
    
    let processed = 0;
    const results = [];
    
    trains.forEach(train => {
      const coachQuery = `
        SELECT 
          s.coach_class,
          COUNT(DISTINCT s.id) as total_seats,
          s.price as base_seat_price,
          COUNT(DISTINCT CASE 
            WHEN NOT EXISTS (
              SELECT 1 FROM seat_bookings sb
              JOIN bookings b ON sb.booking_id = b.id
              WHERE sb.seat_id = s.id
              AND b.journey_date = ?
              AND NOT (sb.to_station_order <= ? OR sb.from_station_order >= ?)
            ) THEN s.id 
          END) as available_seats
        FROM seats s
        WHERE s.train_id = ?
        GROUP BY s.coach_class, s.price
        ORDER BY FIELD(s.coach_class, '1AC', '2AC', '3AC', 'SL', 'General')
      `;
      
      db.query(coachQuery, [date, train.from_order, train.to_order, train.id], (err, coachResults) => {
        if (!err) {
          train.duration = calculateDuration(train.departure_time, train.arrival_time);
          
          // Calculate THE price that will be used everywhere
          train.classes = coachResults.map(coach => {
            const bookedSeats = coach.total_seats - coach.available_seats;
            const dynamicPrice = calculateDynamicPrice(
  coach.coach_class,
  bookedSeats,
  coach.total_seats,
  date,
  train.distance
);

            
            return {
              coach_class: coach.coach_class,
              total_seats: coach.total_seats,
              available_seats: coach.available_seats,
              price: dynamicPrice  // THIS price is used throughout the system
            };
          });
          
          results.push(train);
        }
        
        processed++;
        if (processed === trains.length) {
          res.json(results);
        }
      });
    });
  });
});

// Seats Page - Accept and USE the price from URL
app.get('/seats/:trainId/:date/:fromStation/:toStation/:coachClass/:price?', (req, res) => {
  if (!req.session.userId) {
    return res.redirect('/login');
  }
  
  const { trainId, date, fromStation, toStation, coachClass, price } = req.params;
  const selectedClass = coachClass || 'SL';
  
  const trainQuery = `
    SELECT t.*, 
      r1.station_order as from_order, r1.departure_time,
      r2.station_order as to_order, r2.arrival_time,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id AND UPPER(TRIM(r1.station_name)) = ?
    JOIN train_routes r2 ON t.id = r2.train_id AND UPPER(TRIM(r2.station_name)) = ?
    WHERE t.id = ?
  `;
  
  db.query(trainQuery, [fromStation.toUpperCase(), toStation.toUpperCase(), trainId], (err, trainResults) => {
    if (err || !trainResults.length) {
      return res.status(404).send('Train not found');
    }
    
    const train = trainResults[0];
    
    const seatsQuery = `
      SELECT * FROM seats 
      WHERE train_id = ? 
      AND coach_class = ?
      ORDER BY seat_number
    `;
    
    db.query(seatsQuery, [trainId, selectedClass], (err, seats) => {
      if (err) {
        return res.status(500).send('Database error');
      }
      
      if (seats.length === 0) {
        return res.status(404).send('No seats found for this coach class');
      }
      
      let checkedSeats = 0;
      seats.forEach((seat, index) => {
        const checkQuery = `
          SELECT COUNT(*) as conflicts 
          FROM seat_bookings sb
          JOIN bookings b ON sb.booking_id = b.id
          WHERE sb.seat_id = ? 
          AND b.journey_date = ?
          AND NOT (sb.to_station_order <= ? OR sb.from_station_order >= ?)
        `;
        
        db.query(checkQuery, [seat.id, date, train.from_order, train.to_order], (err, results) => {
          seats[index].is_booked = (results && results[0].conflicts > 0);
          checkedSeats++;
          
          if (checkedSeats === seats.length) {
            // USE THE PRICE FROM URL (calculated on search page)
            if (price) {
              train.price = parseInt(price);
            } else {
              // Fallback: calculate if price not in URL
              const availableCount = seats.filter(s => !s.is_booked).length;
              const bookedCount = seats.length - availableCount;
              train.price = calculateDynamicPrice(
                seats[0].price,
                bookedCount,
                seats.length,
                date,
                train.distance
              );
            }
            
            train.selectedClass = selectedClass;
            
            const classNames = {
              '1AC': 'First AC',
              '2AC': 'Second AC', 
              '3AC': 'Third AC',
              'SL': 'Sleeper',
              'General': 'General'
            };
            train.className = classNames[selectedClass] || selectedClass;
            
            res.render('seats', { 
              seats, 
              trainId, 
              date, 
              user: req.session.user,
              train,
              fromStation,
              toStation,
              fromOrder: train.from_order,
              toOrder: train.to_order,
              coachClass: selectedClass
            });
          }
        });
      });
    });
  });
});

// Book Seats - Use the price sent from frontend
app.post('/book-seats', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const {
    seatIds,
    trainId,
    date,
    fromStation,
    toStation,
    fromOrder,
    toOrder,
    coachClass,
    pricePerSeat
  } = req.body;

  const userId = req.session.userId;

  if (!seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
    return res.status(400).json({ error: 'No seats selected' });
  }

  const totalAmount = pricePerSeat * seatIds.length;

  const bookingQuery = `
    INSERT INTO bookings (
      user_id, train_id, from_station, to_station,
      from_station_order, to_station_order,
      coach_class, booking_date, journey_date,
      status, total_amount
    ) VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, ?)
  `;

  const params = [
    userId,
    trainId,
    fromStation,
    toStation,
    fromOrder,
    toOrder,
    coachClass,
    date,
    'pending',
    totalAmount
  ];

  db.query(bookingQuery, params, (err, result) => {
    if (err) {
      console.error('Booking error:', err);
      return res.status(500).json({ error: 'Booking failed. Check console for details.' });
    }

    const bookingId = result.insertId;

    let inserted = 0;
    seatIds.forEach(seatId => {
      const seatBookingQuery = `
        INSERT INTO seat_bookings (seat_id, booking_id, from_station_order, to_station_order)
        VALUES (?, ?, ?, ?)
      `;
      db.query(seatBookingQuery, [seatId, bookingId, fromOrder, toOrder], (err) => {
        if (err) {
          console.error('Seat booking error:', err);
        }
        inserted++;
        if (inserted === seatIds.length) {
          // ✅ Redirect to passenger details page
          return res.json({ bookingId, redirect: `/passenger-details/${bookingId}` });
        }
      });
    });
  });
}); // ✅ make sure this closing brace exists


// Payment - Display the stored amount
app.get('/payment/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');
  
  const { bookingId } = req.params;
  const query = 'SELECT * FROM bookings WHERE id = ? AND user_id = ?';
  
  db.query(query, [bookingId, req.session.userId], (err, results) => {
    if (err || !results.length) {
      return res.status(404).send('Booking not found');
    }
    
    res.render('payment', { 
      bookingId, 
      user: req.session.user,
      totalAmount: results[0].total_amount
    });
  });
});

app.post('/process-payment', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  
  const { bookingId, paymentMethod, amount } = req.body;
  
  const paymentQuery = 'INSERT INTO payments (booking_id, payment_method, amount, status) VALUES (?, ?, ?, ?)';
  db.query(paymentQuery, [bookingId, paymentMethod, amount, 'success'], (err) => {
    if (err) return res.status(500).json({ error: 'Payment processing error' });
    
    const updateBookingQuery = 'UPDATE bookings SET status = ? WHERE id = ?';
    db.query(updateBookingQuery, ['confirmed', bookingId], (err) => {
      if (err) return res.status(500).json({ error: 'Booking update error' });
      res.json({ success: true, bookingId });
    });
  });
});

// ==================== PASSENGER DETAILS SECTION ====================

// Show passenger details form
app.get('/passenger-details/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');

  const { bookingId } = req.params;

  const bookingQuery = `
    SELECT b.*, t.train_name, t.train_number
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    WHERE b.id = ? AND b.user_id = ?
  `;

  db.query(bookingQuery, [bookingId, req.session.userId], (err, results) => {
    if (err || !results.length) return res.status(404).send('Booking not found');

    const booking = results[0];

    db.query(`
      SELECT s.id AS seat_id, s.seat_number
      FROM seat_bookings sb
      JOIN seats s ON sb.seat_id = s.id
      WHERE sb.booking_id = ?
    `, [bookingId], (err, seatResults) => {
      if (err) return res.status(500).send('Error loading seats');

      res.render('passenger-details', {
        user: req.session.user,
        train: booking,
        trainId: booking.train_id,
        date: booking.journey_date,
        fromStation: booking.from_station,
        toStation: booking.to_station,
        coachClass: booking.coach_class || 'SL',
        selectedSeats: seatResults.map(s => ({ seat_id: s.seat_id, seat_number: s.seat_number })),
        pricePerSeat: booking.total_amount / seatResults.length,
        bookingId
      });
    });
  });
});

// Save passenger details to DB
// ADD THESE ROUTES TO YOUR server.js FILE

// ==================== PASSENGER DETAILS SECTION ====================

// Show passenger details form after seat selection
app.get('/passenger-details/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');

  const { bookingId } = req.params;

  const bookingQuery = `
    SELECT b.*, t.train_name, t.train_number
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    WHERE b.id = ? AND b.user_id = ?
  `;

  db.query(bookingQuery, [bookingId, req.session.userId], (err, results) => {
    if (err || !results.length) return res.status(404).send('Booking not found');

    const booking = results[0];

    // Get selected seats
    db.query(`
      SELECT s.id AS seat_id, s.seat_number
      FROM seat_bookings sb
      JOIN seats s ON sb.seat_id = s.id
      WHERE sb.booking_id = ?
    `, [bookingId], (err, seatResults) => {
      if (err) return res.status(500).send('Error loading seats');

      res.render('passenger-details', {
        user: req.session.user,
        train: booking,
        trainId: booking.train_id,
        date: booking.journey_date,
        fromStation: booking.from_station,
        toStation: booking.to_station,
        coachClass: booking.coach_class || 'SL',
        selectedSeats: seatResults.map(s => ({ seat_id: s.seat_id, seat_number: s.seat_number })),
        pricePerSeat: booking.total_amount / seatResults.length,
        bookingId
      });
    });
  });
});

// Save passenger details to database
// REPLACE the /save-passenger-details route in server.js with this:

app.post('/save-passenger-details', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { bookingId, passengers } = req.body;

  console.log('📝 Saving passenger details for booking:', bookingId);
  console.log('👥 Number of passengers:', passengers ? passengers.length : 0);

  // Validation
  if (!bookingId) {
    console.log('❌ Missing bookingId');
    return res.status(400).json({ error: 'Booking ID is required' });
  }

  if (!Array.isArray(passengers) || passengers.length === 0) {
    console.log('❌ Invalid passengers data');
    return res.status(400).json({ error: 'At least one passenger is required' });
  }

  // Validate each passenger
  for (let i = 0; i < passengers.length; i++) {
    const p = passengers[i];
    if (!p.seat_id || !p.name || !p.age || !p.gender || !p.id_type || !p.id_number) {
      console.log(`❌ Incomplete data for passenger ${i + 1}:`, p);
      return res.status(400).json({ 
        error: `Incomplete data for passenger ${i + 1}. Please fill all required fields.` 
      });
    }
  }

  // Check if table exists first
  db.query("SHOW TABLES LIKE 'passenger_details'", (err, results) => {
    if (err) {
      console.error('❌ Database error checking table:', err);
      return res.status(500).json({ error: 'Database error: ' + err.message });
    }

    if (results.length === 0) {
      console.error('❌ passenger_details table does not exist!');
      return res.status(500).json({ 
        error: 'Database table missing. Please run: node checkPassengerTable.js' 
      });
    }

    // Prepare insert query
    const insertQuery = `
      INSERT INTO passenger_details
      (booking_id, seat_id, passenger_name, age, gender, berth_preference, meal_preference, id_type, id_number)
      VALUES ?
    `;

    const values = passengers.map(p => [
      parseInt(bookingId),
      parseInt(p.seat_id),
      p.name.trim(),
      parseInt(p.age),
      p.gender,
      p.berth || 'No Preference',
      p.meal || 'None',
      p.id_type,
      p.id_number.trim()
    ]);

    console.log('💾 Inserting passenger data...');

    db.query(insertQuery, [values], (err, result) => {
      if (err) {
        console.error('❌ Database insert error:', err);
        console.error('Query:', insertQuery);
        console.error('Values:', values);
        return res.status(500).json({ 
          error: 'Failed to save passenger details: ' + err.message 
        });
      }

      console.log('✅ Successfully saved', result.affectedRows, 'passenger records');
      res.json({ success: true });
    });
  });
});

// Passenger Details Page
// ADD THESE ROUTES TO YOUR server.js FILE
// Place them after your existing seat selection routes

// Helper function to mask ID numbers
// ============================================
// COMPLETE PASSENGER DETAILS ROUTES
// Add these to your server.js file
// ============================================

// Helper function to mask ID numbers
function maskIdNumber(idType, idNumber) {
  if (!idNumber) return 'XXXX';
  
  const cleanId = idNumber.toString().replace(/\s/g, '');
  
  switch(idType) {
    case 'Aadhar':
      if (cleanId.length >= 12) {
        return 'XXXX-XXXX-' + cleanId.slice(-4);
      }
      return 'XXXX-XXXX-' + cleanId.slice(-4).padStart(4, 'X');
      
    case 'PAN':
      if (cleanId.length >= 10) {
        return 'XXXXX' + cleanId.slice(-4);
      }
      return 'XXXXX' + cleanId.slice(-4).padStart(4, 'X');
      
    case 'Passport':
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');
      
    case 'Voter ID':
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');
      
    case 'Driving License':
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');
      
    default:
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');
  }
}

// ROUTE 1: Show Passenger Details Form
app.get('/passenger-details/:trainId/:date/:fromStation/:toStation/:coachClass/:price/:seatIds', (req, res) => {
  if (!req.session.userId) {
    return res.redirect('/login');
  }
  
  const { trainId, date, fromStation, toStation, coachClass, price, seatIds } = req.params;
  const { fromOrder, toOrder } = req.query;
  const seatIdArray = seatIds.split(',').map(id => parseInt(id));
  
  console.log('📝 Loading passenger details form...');
  console.log('   Train ID:', trainId);
  console.log('   Seats:', seatIdArray);
  console.log('   Price:', price);
  
  const query = `
    SELECT 
      t.id, t.train_number, t.train_name,
      s.id as seat_id,
      s.seat_number,
      s.coach_class,
      r1.station_order as from_order,
      r1.departure_time,
      r2.station_order as to_order,
      r2.arrival_time,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id AND UPPER(TRIM(r1.station_name)) = ?
    JOIN train_routes r2 ON t.id = r2.train_id AND UPPER(TRIM(r2.station_name)) = ?
    JOIN seats s ON s.train_id = t.id
    WHERE t.id = ?
    AND s.id IN (?)
    ORDER BY s.seat_number
  `;
  
  db.query(query, [fromStation.toUpperCase(), toStation.toUpperCase(), trainId, seatIdArray], (err, results) => {
    if (err) {
      console.error('❌ Query error:', err);
      return res.status(500).send('Database error: ' + err.message);
    }
    
    if (!results || results.length === 0) {
      console.error('❌ No results found');
      return res.status(404).send('Train or seats not found');
    }
    
    const train = results[0];
    const seats = results.map(r => ({
      seat_id: r.seat_id,
      seat_number: r.seat_number,
      coach_class: r.coach_class
    }));
    
    const pricePerSeat = parseInt(price);
    const totalAmount = pricePerSeat * seats.length;
    
    console.log('✅ Rendering passenger form:');
    console.log('   Seats:', seats.length);
    console.log('   Price per seat: ₹', pricePerSeat);
    console.log('   Total: ₹', totalAmount);
    
    res.render('passenger-details', {
      user: req.session.user,
      train: {
        id: train.id,
        train_number: train.train_number,
        train_name: train.train_name,
        departure_time: train.departure_time,
        arrival_time: train.arrival_time,
        distance: train.distance,
        from_order: fromOrder || train.from_order,
        to_order: toOrder || train.to_order
      },
      trainId,
      seats,
      fromStation,
      toStation,
      fromOrder: fromOrder || train.from_order,
      toOrder: toOrder || train.to_order,
      date,
      coachClass,
      price: pricePerSeat,
      totalAmount: totalAmount
    });
  });
});

// ROUTE 2: Submit Passenger Details
app.post('/submit-passenger-details', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { trainId, date, fromStation, toStation, fromOrder, toOrder, coachClass, pricePerSeat, passengers } = req.body;
  const userId = req.session.userId;

  console.log('=== SUBMIT PASSENGER DETAILS ===');
  console.log('User ID:', userId);
  console.log('Train ID:', trainId);
  console.log('Date:', date);
  console.log('From:', fromStation, '(order:', fromOrder, ')');
  console.log('To:', toStation, '(order:', toOrder, ')');
  console.log('Coach Class:', coachClass);
  console.log('Price per seat:', pricePerSeat);
  console.log('Passengers received:', passengers ? passengers.length : 'NONE');

  // Validation
  if (!passengers || !Array.isArray(passengers) || passengers.length === 0) {
    console.log('❌ No passenger data received');
    return res.status(400).json({ error: 'No passenger details provided' });
  }

  console.log('\n📋 Validating passengers...');

  for (let i = 0; i < passengers.length; i++) {
    const p = passengers[i];
    console.log(`\nPassenger ${i + 1}:`, {
      seatId: p.seatId,
      name: p.name ? p.name.substring(0, 10) + '...' : 'MISSING',
      age: p.age,
      gender: p.gender,
      idType: p.idType,
      idNumber: p.idNumber ? '***' + p.idNumber.slice(-4) : 'MISSING'
    });

    // Validation checks
    if (!p.seatId) return res.status(400).json({ error: `Passenger ${i + 1}: Missing seat ID` });
    if (!p.name || typeof p.name !== 'string' || p.name.trim().length < 2)
      return res.status(400).json({ error: `Passenger ${i + 1}: Please enter a valid name` });
    if (!p.age || isNaN(p.age))
      return res.status(400).json({ error: `Passenger ${i + 1}: Please enter a valid age` });

    const age = parseInt(p.age);
    if (age < 1 || age > 120)
      return res.status(400).json({ error: `Passenger ${i + 1}: Age must be between 1 and 120` });

    if (!p.gender || !['Male', 'Female', 'Other'].includes(p.gender))
      return res.status(400).json({ error: `Passenger ${i + 1}: Please select a valid gender` });

    if (!p.idType || !['Aadhar', 'PAN', 'Passport', 'Voter ID', 'Driving License'].includes(p.idType))
      return res.status(400).json({ error: `Passenger ${i + 1}: Please select a valid ID type` });

    if (!p.idNumber || typeof p.idNumber !== 'string' || p.idNumber.trim().length < 4)
      return res.status(400).json({ error: `Passenger ${i + 1}: Please enter a valid ID number` });

    console.log(`✅ Passenger ${i + 1} validation passed`);
  }

  console.log('\n✅ All passengers validated successfully');

  const totalAmount = pricePerSeat * passengers.length;
  console.log('Total amount:', totalAmount);

  // Create booking
  const bookingQuery = `
    INSERT INTO bookings (
      user_id, train_id, from_station, to_station, 
      from_station_order, to_station_order, 
      coach_class, booking_date, journey_date, status, total_amount, passenger_details_completed
    ) 
    VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, 'pending', ?, 0)
  `;

  console.log('\n💾 Creating booking...');

  db.query(
    bookingQuery,
    [userId, trainId, fromStation, toStation, fromOrder, toOrder, coachClass, date, totalAmount],
    (err, result) => {
      if (err) {
        console.error('❌ Booking creation failed:', err.message);
        return res.status(500).json({ error: 'Booking failed: ' + err.message });
      }

      const bookingId = result.insertId;
      console.log('✅ Booking created with ID:', bookingId);

      let completed = 0;
      const errors = [];

      console.log('\n💾 Saving passenger details...');

      passengers.forEach((passenger, index) => {
        // Insert seat booking
        db.query(
          'INSERT INTO seat_bookings (seat_id, booking_id, from_station_order, to_station_order) VALUES (?, ?, ?, ?)',
          [passenger.seatId, bookingId, fromOrder, toOrder],
          (err) => {
            if (err) {
              console.error(`❌ Seat booking error for passenger ${index + 1}:`, err.message);
              errors.push(`Seat booking failed for passenger ${index + 1}`);
            } else {
              console.log(`✅ Seat booking saved for passenger ${index + 1}`);
            }

            // Insert passenger details
            db.query(
              `INSERT INTO passenger_details 
              (booking_id, seat_id, passenger_name, age, gender, berth_preference, meal_preference, id_type, id_number) 
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                bookingId,
                passenger.seatId,
                passenger.name.trim(),
                parseInt(passenger.age),
                passenger.gender,
                passenger.berthPreference || 'No Preference',
                passenger.mealPreference || 'None',
                passenger.idType,
                passenger.idNumber.trim(),
              ],
              (err) => {
                if (err) {
                  console.error(`❌ Passenger details error for ${passenger.name}:`, err.message);
                  errors.push(`Failed to save passenger ${index + 1} details`);
                } else {
                  console.log(`✅ Passenger details saved for ${passenger.name}`);
                }

                completed++;

                if (completed === passengers.length) {
                  console.log('\n🔁 Updating booking status -> passenger_details_completed = 1...');
                  db.query(
                    'UPDATE bookings SET passenger_details_completed = 1 WHERE id = ?',
                    [bookingId],
                    (updateErr) => {
                      if (updateErr) {
                        console.error('⚠️ Failed to update passenger_details_completed:', updateErr.message);
                      } else {
                        console.log('✅ passenger_details_completed updated successfully');
                      }

                      console.log('\n✅ All operations completed');
                      console.log('=================================\n');
                      res.json({ bookingId, errors });
                    }
                  );
                }
              }
            );
          }
        );
      });
    }
  );
});


// ROUTE 3: Enhanced Confirmation with Boarding Pass
app.get('/confirmation/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');
  
  const { bookingId } = req.params;
  
  console.log('🎫 Loading confirmation for booking:', bookingId);
  
  // Get booking details
  const query = `
    SELECT 
      b.*,
      t.train_name,
      t.train_number,
      r1.departure_time,
      r2.arrival_time,
      pay.amount,
      pay.payment_method
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    JOIN train_routes r1 ON t.id = r1.train_id AND r1.station_order = b.from_station_order
    JOIN train_routes r2 ON t.id = r2.train_id AND r2.station_order = b.to_station_order
    LEFT JOIN payments pay ON pay.booking_id = b.id
    WHERE b.id = ? AND b.user_id = ?
  `;
  
  db.query(query, [bookingId, req.session.userId], (err, bookingResults) => {
    if (err) {
      console.error('❌ Booking query error:', err);
      return res.status(500).send('Database error: ' + err.message);
    }
    
    if (!bookingResults || bookingResults.length === 0) {
      console.error('❌ Booking not found');
      return res.status(404).send('Booking not found');
    }
    
    const booking = {
      id: bookingResults[0].id,
      booking_date: bookingResults[0].booking_date,
      journey_date: bookingResults[0].journey_date,
      status: bookingResults[0].status,
      coach_class: bookingResults[0].coach_class,
      train_name: bookingResults[0].train_name,
      train_number: bookingResults[0].train_number,
      source: bookingResults[0].from_station,
      destination: bookingResults[0].to_station,
      departure_time: bookingResults[0].departure_time,
      arrival_time: bookingResults[0].arrival_time,
      amount: bookingResults[0].total_amount || bookingResults[0].amount,
      payment_method: bookingResults[0].payment_method
    };
    
    // Get passenger details
    const passengerQuery = `
      SELECT 
        pd.passenger_name,
        pd.age,
        pd.gender,
        pd.berth_preference,
        pd.meal_preference,
        pd.id_type,
        pd.id_number,
        s.seat_number,
        s.coach_class
      FROM passenger_details pd
      JOIN seats s ON pd.seat_id = s.id
      WHERE pd.booking_id = ?
      ORDER BY s.seat_number
    `;
    
    db.query(passengerQuery, [bookingId], (err, passengerResults) => {
      if (err) {
        console.error('❌ Passenger query error:', err);
        return res.status(500).send('Error loading passenger details: ' + err.message);
      }
      
      // Mask ID numbers
      const passengers = (passengerResults || []).map(p => ({
        passenger_name: p.passenger_name,
        age: p.age,
        gender: p.gender,
        berth_preference: p.berth_preference,
        meal_preference: p.meal_preference,
        id_type: p.id_type,
        id_masked: maskIdNumber(p.id_type, p.id_number),
        seat_number: p.seat_number,
        coach_class: p.coach_class
      }));
      
      console.log('✅ Rendering confirmation:');
      console.log('   Booking ID:', booking.id);
      console.log('   Passengers:', passengers.length);
      
      res.render('confirmation', { 
        booking, 
        passengers,
        user: req.session.user 
      });
    });
  });
});

// UPDATE the confirmation route to include passenger details
// Updated Confirmation with Boarding Pass
app.get('/confirmation/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');
  
  const { bookingId } = req.params;
  
  const query = `
    SELECT 
      b.*, t.train_name, t.train_number,
      b.from_station as source, b.to_station as destination,
      r1.departure_time, r2.arrival_time,
      p.passenger_name, p.age, p.gender,
      p.berth_preference, p.meal_preference, p.aadhar_number,
      s.seat_number, s.coach_class,
      pay.amount, pay.payment_method
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    JOIN train_routes r1 ON t.id = r1.train_id AND r1.station_order = b.from_station_order
    JOIN train_routes r2 ON t.id = r2.train_id AND r2.station_order = b.to_station_order
    LEFT JOIN passengers p ON p.booking_id = b.id
    LEFT JOIN seats s ON p.seat_id = s.id
    LEFT JOIN payments pay ON pay.booking_id = b.id
    WHERE b.id = ? AND b.user_id = ?
    ORDER BY s.seat_number
  `;
  
  db.query(query, [bookingId, req.session.userId], (err, results) => {
    if (err || !results.length) {
      return res.status(404).send('Booking not found');
    }
    
    const booking = {
      id: results[0].id,
      booking_date: results[0].booking_date,
      journey_date: results[0].journey_date,
      status: results[0].status,
      train_name: results[0].train_name,
      train_number: results[0].train_number,
      source: results[0].source,
      destination: results[0].destination,
      departure_time: results[0].departure_time,
      arrival_time: results[0].arrival_time,
      total_amount: results[0].total_amount,
      amount: results[0].amount,
      payment_method: results[0].payment_method,
      passengers: results.map(r => ({
        passenger_name: r.passenger_name,
        age: r.age,
        gender: r.gender,
        berth_preference: r.berth_preference,
        meal_preference: r.meal_preference,
        aadhar_masked: 'XXXX-XXXX-' + (r.aadhar_number ? r.aadhar_number.slice(-4) : 'XXXX'),
        seat_number: r.seat_number,
        coach_class: r.coach_class
      }))
    };
    
    res.render('confirmation-boarding-pass', { booking, user: req.session.user });
  });
});


// Logout
app.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.send(err);
    res.redirect('/');
  });
});

app.use((req, res) => {
  res.status(404).send('Page not found');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
  console.log(`Visit http://localhost:${PORT} to access the application`);
});