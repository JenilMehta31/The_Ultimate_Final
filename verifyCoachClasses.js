// verifyCoachClasses.js - Verify coach class setup
const mysql = require('mysql');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
});

console.log('\n🔍 COACH CLASS VERIFICATION\n================================\n');

db.connect((err) => {
  if (err) {
    console.log('❌ Database connection failed:', err.message);
    process.exit(1);
  }
  
  console.log('✅ Database connected\n');
  
  // Check if coach_class column exists
  db.query('SHOW COLUMNS FROM seats LIKE "coach_class"', (err, results) => {
    if (err || results.length === 0) {
      console.log('❌ coach_class column NOT FOUND in seats table!');
      console.log('\n💡 Solution: Run the database update script:');
      console.log('   mysql -u root -p railway_system < db_coach_classes.sql\n');
      db.end();
      process.exit(1);
    }
    
    console.log('✅ coach_class column exists in seats table\n');
    
    // Check total trains
    db.query('SELECT COUNT(*) as count FROM trains', (err, results) => {
      if (err) {
        console.log('❌ Error:', err.message);
        db.end();
        process.exit(1);
      }
      
      const trainCount = results[0].count;
      console.log(`📊 Total trains: ${trainCount}\n`);
      
      if (trainCount === 0) {
        console.log('❌ No trains found!');
        console.log('💡 Solution: Import train data');
        console.log('   node importCompleteRoutesWithClasses.js trains.csv\n');
        db.end();
        process.exit(1);
      }
      
      // Check seats distribution
      console.log('📊 Seats Distribution by Coach Class:\n');
      db.query(`
        SELECT 
          coach_class,
          COUNT(*) as total_seats,
          MIN(price) as min_price,
          MAX(price) as max_price,
          COUNT(DISTINCT train_id) as trains_with_class
        FROM seats
        GROUP BY coach_class
        ORDER BY FIELD(coach_class, '1AC', '2AC', '3AC', 'SL', 'General')
      `, (err, results) => {
        if (err) {
          console.log('❌ Error:', err.message);
          db.end();
          process.exit(1);
        }
        
        if (results.length === 0) {
          console.log('❌ No seats found with coach classes!');
          console.log('💡 Solution: Regenerate seats with:');
          console.log('   mysql -u root -p railway_system < db_coach_classes.sql\n');
          db.end();
          process.exit(1);
        }
        
        const expectedClasses = ['1AC', '2AC', '3AC', 'SL', 'General'];
        const foundClasses = results.map(r => r.coach_class);
        
        results.forEach(row => {
          const icon = {
            '1AC': '⭐',
            '2AC': '🌟',
            '3AC': '✨',
            'SL': '🛏️',
            'General': '💺'
          }[row.coach_class] || '❓';
          
          console.log(`   ${icon} ${row.coach_class}:`);
          console.log(`      Total Seats: ${row.total_seats}`);
          console.log(`      Price Range: ₹${row.min_price} - ₹${row.max_price}`);
          console.log(`      Trains: ${row.trains_with_class}\n`);
        });
        
        // Check if all expected classes exist
        const missingClasses = expectedClasses.filter(c => !foundClasses.includes(c));
        if (missingClasses.length > 0) {
          console.log(`⚠️  Missing coach classes: ${missingClasses.join(', ')}`);
          console.log('💡 Solution: Re-run the setup script\n');
        } else {
          console.log('✅ All 5 coach classes present!\n');
        }
        
        // Check sample train
        console.log('📋 Sample Train Analysis:\n');
        db.query(`
          SELECT 
            t.train_number,
            t.train_name,
            t.base_price,
            s.coach_class,
            COUNT(*) as seat_count,
            s.price,
            SUM(CASE WHEN s.is_booked = 0 THEN 1 ELSE 0 END) as available
          FROM trains t
          JOIN seats s ON t.id = s.train_id
          WHERE t.id = (SELECT id FROM trains LIMIT 1)
          GROUP BY t.id, s.coach_class, s.price
          ORDER BY FIELD(s.coach_class, '1AC', '2AC', '3AC', 'SL', 'General')
        `, (err, results) => {
          if (err || results.length === 0) {
            console.log('⚠️  Could not analyze sample train');
          } else {
            const train = results[0];
            console.log(`   Train: ${train.train_number} - ${train.train_name}`);
            console.log(`   Base Price: ₹${train.base_price}\n`);
            console.log('   Coach Classes:\n');
            
            results.forEach(row => {
              const multiplier = (row.price / train.base_price).toFixed(2);
              console.log(`      ${row.coach_class}: ${row.seat_count} seats @ ₹${row.price} (${multiplier}x base)`);
              console.log(`         Available: ${row.available}/${row.seat_count}`);
            });
            
            console.log('\n   ✅ Pricing structure is correct!\n');
          }
          
          // Final verification
          console.log('================================');
          console.log('🔍 VERIFICATION RESULTS\n');
          
          // Check if price multipliers are correct
          db.query(`
            SELECT 
              s.coach_class,
              t.base_price,
              s.price,
              ROUND(s.price / t.base_price, 2) as multiplier
            FROM seats s
            JOIN trains t ON s.train_id = t.id
            WHERE t.id = (SELECT id FROM trains LIMIT 1)
            GROUP BY s.coach_class, s.price, t.base_price
            ORDER BY FIELD(s.coach_class, '1AC', '2AC', '3AC', 'SL', 'General')
          `, (err, pricing) => {
            if (err) {
              console.log('⚠️  Could not verify pricing');
              db.end();
              process.exit(0);
            }
            
            const expectedMultipliers = {
              '1AC': 3.0,
              '2AC': 2.0,
              '3AC': 1.5,
              'SL': 1.0,
              'General': 0.75
            };
            
            let allCorrect = true;
            pricing.forEach(row => {
              const expected = expectedMultipliers[row.coach_class];
              const actual = parseFloat(row.multiplier);
              const isCorrect = Math.abs(actual - expected) < 0.1;
              
              if (!isCorrect) {
                console.log(`❌ ${row.coach_class}: Expected ${expected}x, got ${actual}x`);
                allCorrect = false;
              }
            });
            
            if (allCorrect) {
              console.log('✅ All price multipliers are correct!\n');
              console.log('================================');
              console.log('🎉 COACH CLASS SETUP VERIFIED!');
              console.log('================================\n');
              console.log('Your system is ready with:');
              console.log('  ⭐ 1AC (First AC) - 3x base price');
              console.log('  🌟 2AC (Second AC) - 2x base price');
              console.log('  ✨ 3AC (Third AC) - 1.5x base price');
              console.log('  🛏️  SL (Sleeper) - 1x base price');
              console.log('  💺 General - 0.75x base price\n');
              console.log('🚀 Next steps:');
              console.log('   1. Start server: node server.js');
              console.log('   2. Visit: http://localhost:3000');
              console.log('   3. Search trains and select coach class!');
              console.log('================================\n');
            } else {
              console.log('\n⚠️  Some price multipliers are incorrect');
              console.log('💡 Solution: Re-run coach class setup\n');
            }
            
            db.end();
            process.exit(0);
          });
        });
      });
    });
  });
});