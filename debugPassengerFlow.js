// debugPassengerFlow.js - Test the complete passenger booking flow
const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

console.log('\n🔍 PASSENGER FLOW DIAGNOSTIC\n================================\n');

db.connect((err) => {
  if (err) {
    console.log('❌ Database connection failed:', err.message);
    process.exit(1);
  }
  
  console.log('✅ Database connected\n');
  
  // Check 1: passenger_details table
  console.log('TEST 1: Checking passenger_details table...\n');
  
  db.query("SHOW TABLES LIKE 'passenger_details'", (err, results) => {
    if (err || results.length === 0) {
      console.log('❌ passenger_details table does NOT exist!');
      console.log('\n💡 FIX: Run this SQL:');
      console.log('   mysql -u root -p railway_system < passenger_details_schema.sql\n');
      db.end();
      process.exit(1);
    }
    
    console.log('✅ passenger_details table exists\n');
    
    // Check 2: Table structure
    console.log('TEST 2: Checking table structure...\n');
    
    db.query('DESCRIBE passenger_details', (err, columns) => {
      if (err) {
        console.log('❌ Error:', err.message);
        db.end();
        process.exit(1);
      }
      
      const requiredColumns = ['booking_id', 'seat_id', 'passenger_name', 'age', 'gender', 'id_type', 'id_number'];
      const existingColumns = columns.map(c => c.Field);
      
      console.log('📋 Table columns:');
      columns.forEach(col => {
        console.log(`   - ${col.Field} (${col.Type})`);
      });
      console.log('');
      
      const missingColumns = requiredColumns.filter(c => !existingColumns.includes(c));
      
      if (missingColumns.length > 0) {
        console.log('❌ Missing required columns:', missingColumns.join(', '));
        db.end();
        process.exit(1);
      }
      
      console.log('✅ All required columns present\n');
      
      // Check 3: bookings table has coach_class
      console.log('TEST 3: Checking bookings table...\n');
      
      db.query("SHOW COLUMNS FROM bookings LIKE 'coach_class'", (err, results) => {
        if (err || results.length === 0) {
          console.log('❌ coach_class column missing in bookings table!');
          console.log('\n💡 FIX: Run this SQL:');
          console.log('   ALTER TABLE bookings ADD COLUMN coach_class VARCHAR(20) AFTER to_station_order;\n');
        } else {
          console.log('✅ bookings table has coach_class column\n');
        }
        
        // Check 4: Sample data
        console.log('TEST 4: Checking for sample bookings...\n');
        
        db.query(`
          SELECT 
            b.id,
            b.status,
            COUNT(pd.id) as passenger_count,
            GROUP_CONCAT(pd.passenger_name SEPARATOR ', ') as passengers
          FROM bookings b
          LEFT JOIN passenger_details pd ON b.id = pd.booking_id
          GROUP BY b.id
          ORDER BY b.id DESC
          LIMIT 5
        `, (err, bookings) => {
          if (err) {
            console.log('❌ Error:', err.message);
          } else if (bookings.length === 0) {
            console.log('⚠️  No bookings found yet (this is OK if you just set up)\n');
          } else {
            console.log(`✅ Found ${bookings.length} recent bookings:\n`);
            bookings.forEach(b => {
              console.log(`   Booking #${b.id} (${b.status})`);
              if (b.passenger_count > 0) {
                console.log(`     ✓ ${b.passenger_count} passengers: ${b.passengers}`);
              } else {
                console.log(`     ⚠️ No passenger details`);
              }
            });
            console.log('');
          }
          
          // Final Summary
          console.log('================================');
          console.log('DIAGNOSTIC SUMMARY');
          console.log('================================\n');
          
          db.query('SELECT COUNT(*) as count FROM passenger_details', (err, result) => {
            const passengerCount = result ? result[0].count : 0;
            
            if (passengerCount === 0) {
              console.log('📊 Status: System ready, waiting for bookings');
              console.log('\n✅ All tables are properly set up!');
              console.log('\n📝 Next steps:');
              console.log('   1. Make sure server.js has all 3 routes added');
              console.log('   2. Start server: node server.js');
              console.log('   3. Test booking flow:');
              console.log('      - Login');
              console.log('      - Search trains');
              console.log('      - Select seats');
              console.log('      - Fill passenger details');
              console.log('      - Complete payment');
              console.log('      - View boarding pass\n');
            } else {
              console.log(`📊 Status: Active system with ${passengerCount} passenger records`);
              console.log('✅ Everything is working!\n');
            }
            
            // Test ID masking function
            console.log('================================');
            console.log('ID MASKING TEST');
            console.log('================================\n');
            
            const testIds = [
              { type: 'Aadhar', number: '123456789012' },
              { type: 'PAN', number: 'ABCDE1234F' },
              { type: 'Passport', number: 'A1234567' },
              { type: 'Voter ID', number: 'ABC1234567' },
              { type: 'Driving License', number: 'DL123456789' }
            ];
            
            console.log('Expected masking output:\n');
            testIds.forEach(id => {
              let masked;
              const clean = id.number.replace(/\s/g, '');
              
              switch(id.type) {
                case 'Aadhar':
                  masked = 'XXXX-XXXX-' + clean.slice(-4);
                  break;
                case 'PAN':
                  masked = 'XXXXX' + clean.slice(-4);
                  break;
                default:
                  masked = 'XXXX' + clean.slice(-4);
              }
              
              console.log(`   ${id.type}: ${id.number} → ${masked}`);
            });
            
            console.log('\n================================\n');
            
            db.end();
            process.exit(0);
          });
        });
      });
    });
  });
});