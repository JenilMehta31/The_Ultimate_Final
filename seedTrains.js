const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

db.connect((err) => {
  if (err) {
    console.log('Error connecting to database:', err);
    return;
  }
  console.log('Connected to database');
  
  // Sample trains
  const trains = [
    {
      train_name: 'Express 1',
      train_number: 'EX001',
      source: 'New Delhi',
      destination: 'Mumbai',
      departure_time: '08:00:00',
      arrival_time: '16:30:00',
      duration: '8h 30m',
      total_seats: 100,
      price: 2500.00
    },
    {
      train_name: 'Rajdhani Plus',
      train_number: 'RJ002',
      source: 'New Delhi',
      destination: 'Mumbai',
      departure_time: '15:30:00',
      arrival_time: '06:00:00',
      duration: '14h 30m',
      total_seats: 80,
      price: 3500.00
    },
    {
      train_name: 'Super Fast',
      train_number: 'SF003',
      source: 'New Delhi',
      destination: 'Bangalore',
      departure_time: '12:00:00',
      arrival_time: '04:30:00',
      duration: '16h 30m',
      total_seats: 120,
      price: 2000.00
    }
  ];

  // Insert trains
  trains.forEach((train) => {
    const query = 'INSERT INTO trains SET ?';
    db.query(query, train, (err) => {
      if (err) {
        console.log('Error inserting train:', err);
        return;
      }
      console.log('Train inserted:', train.train_name);
      
      // Get the inserted train ID and create seats
      const getIdQuery = 'SELECT id FROM trains WHERE train_number = ?';
      db.query(getIdQuery, [train.train_number], (err, results) => {
        if (err) {
          console.log('Error getting train ID:', err);
          return;
        }
        
        const trainId = results[0].id;
        const seats = [];
        
        // Generate seats (e.g., A1, A2, B1, B2, etc.)
        const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
        const cols = Math.ceil(train.total_seats / rows.length);
        
        let seatNumber = 0;
        for (let row of rows) {
          for (let col = 1; col <= cols && seatNumber < train.total_seats; col++) {
            seats.push({
              train_id: trainId,
              seat_number: row + col,
              seat_class: 'Economy',
              price: train.price,
              is_booked: false
            });
            seatNumber++;
          }
        }
        
        // Insert seats
        seats.forEach((seat) => {
          const seatQuery = 'INSERT INTO seats SET ?';
          db.query(seatQuery, seat, (err) => {
            if (err) {
              console.log('Error inserting seat:', err);
            }
          });
        });
        
        console.log(`Created ${seats.length} seats for train ${train.train_name}`);
      });
    });
  });
  
  setTimeout(() => {
    db.end();
    console.log('Database seeding completed');
  }, 3000);
})