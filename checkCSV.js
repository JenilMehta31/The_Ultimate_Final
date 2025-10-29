// checkCSV.js - Check your trains.csv structure
const fs = require('fs');

const csvFile = process.argv[2] || 'trains.csv';

if (!fs.existsSync(csvFile)) {
  console.log('❌ CSV file not found!');
  console.log('Usage: node checkCSV.js <path_to_csv>');
  console.log('Example: node checkCSV.js trains.csv');
  process.exit(1);
}

console.log('\n📋 ANALYZING CSV FILE\n================================\n');

const content = fs.readFileSync(csvFile, 'utf-8');
const lines = content.split('\n');

console.log(`📊 Total lines: ${lines.length}`);
console.log(`📊 Total trains (approx): ${lines.length - 1}\n`);

// Show header
console.log('📝 CSV Header (first line):');
console.log(lines[0]);
console.log('\n');

// Show first 5 data rows
console.log('📝 First 5 Data Rows:\n');
for (let i = 1; i <= Math.min(5, lines.length - 1); i++) {
  console.log(`Row ${i}: ${lines[i]}`);
}

console.log('\n================================');
console.log('🔍 ANALYSIS:\n');

// Parse header
const header = lines[0].split(',');
console.log(`✅ Columns found: ${header.length}`);
console.log('   Column names:');
header.forEach((col, idx) => {
  console.log(`   ${idx}: ${col.trim()}`);
});

console.log('\n================================');
console.log('❓ DOES YOUR CSV HAVE INTERMEDIATE STATIONS?\n');
console.log('Check if ONE train appears MULTIPLE times with different stations.');
console.log('\nExample of CSV WITH intermediate stations:');
console.log('12345,EXPRESS,MUMBAI,1,08:00');
console.log('12345,EXPRESS,PUNE,2,10:30');
console.log('12345,EXPRESS,NASHIK,3,13:00');
console.log('^^ Same train number (12345) appears 3 times\n');

console.log('Example of CSV WITHOUT intermediate stations:');
console.log('12345,EXPRESS,MUMBAI,PUNE,08:00,10:30');
console.log('12345,EXPRESS,NASHIK,SURAT,12:00,15:00');
console.log('^^ Different rows are different trains\n');

// Check for duplicate train numbers (indicates intermediate stations)
const trainNumbers = new Map();
for (let i = 1; i < Math.min(100, lines.length); i++) {
  if (!lines[i]) continue;
  const cols = lines[i].split(',');
  const trainNo = cols[0]?.trim();
  if (trainNo) {
    trainNumbers.set(trainNo, (trainNumbers.get(trainNo) || 0) + 1);
  }
}

const duplicates = Array.from(trainNumbers.entries()).filter(([_, count]) => count > 1);

if (duplicates.length > 0) {
  console.log('✅ FOUND DUPLICATE TRAIN NUMBERS!');
  console.log('   Your CSV likely has intermediate stations.\n');
  console.log('   Examples:');
  duplicates.slice(0, 5).forEach(([train, count]) => {
    console.log(`   - Train ${train}: ${count} rows`);
  });
  console.log('\n💡 You can use the advanced import script!');
} else {
  console.log('⚠️  NO DUPLICATE TRAIN NUMBERS FOUND');
  console.log('   Your CSV likely has ONE row per train (source → destination only)');
  console.log('\n💡 With this format, you can only book:');
  console.log('   - Full journey (source to destination)');
  console.log('   - NOT intermediate segments');
  console.log('\n   To enable intermediate booking, you need CSV with ALL stops.');
}

console.log('\n================================\n');