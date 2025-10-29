-- Complete Schema Fix for Railway System
-- Run this BEFORE importing the CSV

USE railway_system;

-- Step 1: Ensure trains table has correct structure
ALTER TABLE trains 
ADD COLUMN IF NOT EXISTS base_price DECIMAL(10,2) DEFAULT 500 AFTER total_seats;

ALTER TABLE trains 
ADD COLUMN IF NOT EXISTS departure_date DATE DEFAULT (CURDATE()) AFTER train_name;

-- Step 2: Ensure train_routes table exists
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Step 3: Ensure seat_bookings table exists
CREATE TABLE IF NOT EXISTS seat_bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  seat_id INT NOT NULL,
  booking_id INT,
  from_station_order INT NOT NULL,
  to_station_order INT NOT NULL,
  FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE CASCADE,
  INDEX idx_seat_booking (seat_id, from_station_order, to_station_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Step 4: Update bookings table
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS from_station VARCHAR(100) AFTER train_id,
ADD COLUMN IF NOT EXISTS to_station VARCHAR(100) AFTER from_station,
ADD COLUMN IF NOT EXISTS from_station_order INT AFTER to_station,
ADD COLUMN IF NOT EXISTS to_station_order INT AFTER from_station_order,
ADD COLUMN IF NOT EXISTS journey_date DATE AFTER booking_date,
ADD COLUMN IF NOT EXISTS total_amount DECIMAL(10,2) DEFAULT 0 AFTER journey_date;

USE railway_system;
UPDATE trains SET departure_date = DATE_ADD(CURDATE(), INTERVAL FLOOR(RAND() * 60) DAY);
-- Step 5: Verify structure
SELECT '========================================' AS '';
SELECT 'SCHEMA VERIFICATION' AS '';
SELECT '========================================' AS '';

SELECT 'trains table columns:' AS '';
DESCRIBE trains;

SELECT '' AS '';
SELECT 'train_routes table columns:' AS '';
DESCRIBE train_routes;

SELECT '' AS '';
SELECT 'bookings table columns:' AS '';
DESCRIBE bookings;

SELECT '' AS '';
SELECT '========================================' AS '';
SELECT 'Schema is ready! Now run:' AS '';
SELECT 'node importCompleteRoutes.js trains.csv' AS '';
SELECT '========================================' AS '';

SELECT count(*) from trains;

SELECT 
    b.id as booking_id,
    b.status,
    b.booking_date,
    b.journey_date,
    b.total_amount,
    u.email as passenger,
    t.train_number,
    t.train_name,
    b.from_station,
    b.to_station
FROM bookings b
JOIN users u ON b.user_id = u.id
JOIN trains t ON b.train_id = t.id
ORDER BY b.booking_date DESC
LIMIT 10;




-- Add coach_class column to seats table and update structure
USE railway_system;

-- Step 1: Add coach_class column if it doesn't exist
ALTER TABLE seats 
ADD COLUMN IF NOT EXISTS coach_class VARCHAR(20) DEFAULT 'SL' AFTER seat_number;

-- Step 2: Update existing seats to have proper coach classes
-- This will distribute seats across different classes

-- Step 3: Create a procedure to regenerate seats with proper coach classes
DELIMITER $$

DROP PROCEDURE IF EXISTS regenerate_seats_with_classes$$

CREATE PROCEDURE regenerate_seats_with_classes()
BEGIN
    DECLARE done INT DEFAULT FALSE;
    DECLARE train_id_var INT;
    DECLARE base_price_var DECIMAL(10,2);
    
    DECLARE train_cursor CURSOR FOR 
        SELECT id, base_price FROM trains;
    
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
    
    -- Delete existing seats
    DELETE FROM seat_bookings;
    DELETE FROM seats;
    
    OPEN train_cursor;
    
    train_loop: LOOP
        FETCH train_cursor INTO train_id_var, base_price_var;
        
        IF done THEN
            LEAVE train_loop;
        END IF;
        
        -- Generate seats for each coach class
        -- 1AC: 10 seats (A1-A10) - 3x base price
        CALL create_seats_for_class(train_id_var, '1AC', 1, 10, base_price_var * 3);
        
        -- 2AC: 20 seats (B1-B20) - 2x base price
        CALL create_seats_for_class(train_id_var, '2AC', 1, 20, base_price_var * 2);
        
        -- 3AC: 30 seats (C1-C30) - 1.5x base price
        CALL create_seats_for_class(train_id_var, '3AC', 1, 30, base_price_var * 1.5);
        
        -- SL: 30 seats (D1-D30) - 1x base price
        CALL create_seats_for_class(train_id_var, 'SL', 1, 30, base_price_var * 1);
        
        -- General: 10 seats (E1-E10) - 0.75x base price
        CALL create_seats_for_class(train_id_var, 'General', 1, 10, base_price_var * 0.75);
        
    END LOOP;
    
    CLOSE train_cursor;
END$$

DROP PROCEDURE IF EXISTS create_seats_for_class$$

CREATE PROCEDURE create_seats_for_class(
    IN p_train_id INT,
    IN p_class VARCHAR(20),
    IN p_start_num INT,
    IN p_end_num INT,
    IN p_price DECIMAL(10,2)
)
BEGIN
    DECLARE counter INT DEFAULT p_start_num;
    DECLARE seat_prefix VARCHAR(1);
    
    -- Determine seat prefix based on class
    SET seat_prefix = CASE p_class
        WHEN '1AC' THEN 'A'
        WHEN '2AC' THEN 'B'
        WHEN '3AC' THEN 'C'
        WHEN 'SL' THEN 'D'
        WHEN 'General' THEN 'E'
        ELSE 'X'
    END;
    
    WHILE counter <= p_end_num DO
        INSERT INTO seats (train_id, seat_number, coach_class, seat_class, base_price, price, is_booked)
        VALUES (
            p_train_id,
            CONCAT(seat_prefix, counter),
            p_class,
            p_class,
            p_price,
            p_price,
            FALSE
        );
        
        SET counter = counter + 1;
    END WHILE;
END$$

DELIMITER ;

-- Execute the procedure to regenerate all seats
CALL regenerate_seats_with_classes();

-- Verify the results
SELECT 
    t.train_number,
    t.train_name,
    s.coach_class,
    COUNT(*) as seat_count,
    MIN(s.price) as min_price,
    MAX(s.price) as max_price
FROM trains t
JOIN seats s ON t.id = s.train_id
GROUP BY t.id, s.coach_class
ORDER BY t.train_number, 
    FIELD(s.coach_class, '1AC', '2AC', '3AC', 'SL', 'General');

SELECT '======================================' AS '';
SELECT 'Seats regenerated with coach classes!' AS '';
SELECT '======================================' AS '';

SELECT coach_class, COUNT(*) as count, price
FROM seats
WHERE train_id = 1
GROUP BY coach_class, price
ORDER BY FIELD(coach_class, '1AC', '2AC', '3AC', 'SL', 'General');

-- Class-wise occupancy
SELECT 
    s.coach_class,
    COUNT(*) as total_seats,
    SUM(CASE WHEN s.is_booked THEN 1 ELSE 0 END) as booked,
    ROUND(SUM(CASE WHEN s.is_booked THEN 1 ELSE 0 END) / COUNT(*) * 100, 2) as occupancy_pct
FROM seats s
GROUP BY s.coach_class;


SELECT 
    b.id as booking_id,
    b.status,
    b.booking_date,
    b.journey_date,
    b.total_amount,
    u.email as passenger,
    t.train_number,
    t.train_name,
    b.from_station,
    b.to_station,
    GROUP_CONCAT(DISTINCT s.coach_class) as coach_class,
    GROUP_CONCAT(s.seat_number ORDER BY s.seat_number SEPARATOR ', ') as seat_numbers,
    COUNT(DISTINCT sb.seat_id) as seats_count
FROM bookings b
JOIN users u ON b.user_id = u.id
JOIN trains t ON b.train_id = t.id
LEFT JOIN seat_bookings sb ON sb.booking_id = b.id
LEFT JOIN seats s ON s.id = sb.seat_id
GROUP BY b.id
ORDER BY b.booking_date DESC
LIMIT 10;

SET SQL_SAFE_UPDATES = 0;

-- Free up seats from old pending bookings
DELETE sb FROM seat_bookings sb
JOIN bookings b ON sb.booking_id = b.id
WHERE b.status = 'pending'
AND b.booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE);

-- Mark old pending bookings as expired
UPDATE bookings 
SET status = 'expired'
WHERE status = 'pending'
AND booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE);

-- Enable MySQL event scheduler
SET GLOBAL event_scheduler = ON;

-- Create auto-cleanup event (runs every 5 minutes)
DELIMITER $$

CREATE EVENT IF NOT EXISTS auto_cleanup_expired_bookings
ON SCHEDULE EVERY 5 MINUTE
DO
BEGIN
    -- Delete seat locks from expired bookings
    DELETE sb FROM seat_bookings sb
    JOIN bookings b ON sb.booking_id = b.id
    WHERE b.status = 'pending'
    AND b.booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE);

    -- Mark bookings as expired
    UPDATE bookings 
    SET status = 'expired'
    WHERE status = 'pending'
    AND booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE);
END$$

DELIMITER ;

-- Check event scheduler is ON
SHOW VARIABLES LIKE 'event_scheduler';

-- Check event exists
SHOW EVENTS;


CREATE TABLE IF NOT EXISTS passenger_details (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  seat_id INT NOT NULL,
  passenger_name VARCHAR(100) NOT NULL,
  age INT NOT NULL,
  gender ENUM('Male', 'Female', 'Other') NOT NULL,
  berth_preference ENUM('Lower', 'Middle', 'Upper', 'Side Lower', 'Side Upper', 'No Preference') DEFAULT 'No Preference',
  meal_preference ENUM('Veg', 'Non-Veg', 'None') DEFAULT 'None',
  aadhar_number VARCHAR(12) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE CASCADE,
  INDEX idx_booking (booking_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE bookings ADD COLUMN coach_class VARCHAR(20) DEFAULT NULL;

-- SQL Schema for Passenger Details Table

CREATE TABLE IF NOT EXISTS passengers (
  id INT PRIMARY KEY AUTO_INCREMENT,
  booking_id INT NOT NULL,
  seat_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  age INT NOT NULL,
  gender ENUM('Male', 'Female', 'Other') NOT NULL,
  email VARCHAR(100),
  mobile VARCHAR(15) NOT NULL,
  address TEXT,
  id_proof_type ENUM('Aadhar', 'PAN', 'Passport', 'Driving License', 'Voter ID') NOT NULL,
  id_proof_number VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (seat_id) REFERENCES seats(id),
  INDEX idx_booking (booking_id),
  INDEX idx_seat (seat_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Add passenger_count column to bookings table
ALTER TABLE bookings 
ADD COLUMN passenger_details_completed BOOLEAN DEFAULT FALSE AFTER total_amount;


SELECT 
    s.seat_number,
    s.coach_class,
    b.status,
    b.booking_date,
    TIMESTAMPDIFF(MINUTE, b.booking_date, NOW()) as age_minutes
FROM seats s
JOIN seat_bookings sb ON sb.seat_id = s.id
JOIN bookings b ON b.id = sb.booking_id
WHERE s.train_id = 1
AND b.status = 'pending'
ORDER BY s.seat_number;

-- Add passenger_details table to store passenger information
USE railway_system;

drop table passenger_details;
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
  FOREIGN KEY (seat_id) REFERENCES seats(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Also update bookings table to store coach class if not exists
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS coach_class VARCHAR(20) AFTER to_station_order;

-- Verify the table
DESCRIBE passenger_details;

SELECT 'Passenger details table created successfully!' as Status;


-- Create passengers table
CREATE TABLE IF NOT EXISTS passengers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL,
    seat_id INT NOT NULL,
    passenger_name VARCHAR(100) NOT NULL,
    age INT NOT NULL,
    gender ENUM('Male', 'Female', 'Other') NOT NULL,
    berth_preference ENUM('Lower', 'Middle', 'Upper', 'Side Lower', 'Side Upper', 'No Preference') DEFAULT 'No Preference',
    meal_preference ENUM('Vegetarian', 'Non-Vegetarian', 'Jain', 'No Meal') DEFAULT 'No Meal',
    aadhar_number VARCHAR(12) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    FOREIGN KEY (seat_id) REFERENCES seats(id),
    INDEX idx_booking (booking_id),
    INDEX idx_seat (seat_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DESC passengers;
SELECT * FROM passengers LIMIT 5;
drop table passengers;

USE railway_system;

drop table passenger_details;
-- Create passenger_details table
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Add coach_class to bookings if not exists
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS coach_class VARCHAR(20) AFTER to_station_order;

select * from bookings;

USE railway_system;

SELECT 
    b.id AS booking_id,
    u.email AS user_email,
    t.train_number,
    t.train_name,
    b.from_station,
    b.to_station,
    b.journey_date,
    b.booking_date,
    b.status AS booking_status,
    b.total_amount,
    
    -- Seat & coach info
    GROUP_CONCAT(DISTINCT s.seat_number ORDER BY s.seat_number SEPARATOR ', ') AS seat_numbers,
    GROUP_CONCAT(DISTINCT s.coach_class ORDER BY s.coach_class SEPARATOR ', ') AS coach_classes,
    
    -- Passenger info
    GROUP_CONCAT(DISTINCT pd.passenger_name ORDER BY pd.id SEPARATOR ', ') AS passenger_names,
    GROUP_CONCAT(DISTINCT CONCAT(pd.age, ' (', pd.gender, ')') ORDER BY pd.id SEPARATOR ', ') AS passenger_details,
    GROUP_CONCAT(DISTINCT CONCAT(pd.berth_preference, ' / ', pd.meal_preference) ORDER BY pd.id SEPARATOR ', ') AS preferences,
    GROUP_CONCAT(DISTINCT CONCAT(pd.id_type, ': ', pd.id_number) ORDER BY pd.id SEPARATOR ', ') AS id_proofs,
    
    -- Payment info
    pay.payment_method,
    pay.amount AS payment_amount,
    pay.status AS payment_status,

    b.created_at

FROM bookings AS b
JOIN users AS u ON b.user_id = u.id
JOIN trains AS t ON b.train_id = t.id
LEFT JOIN seat_bookings AS sb ON sb.booking_id = b.id
LEFT JOIN seats AS s ON s.id = sb.seat_id
LEFT JOIN passenger_details AS pd ON pd.booking_id = b.id AND pd.seat_id = s.id
LEFT JOIN payments AS pay ON pay.booking_id = b.id

GROUP BY b.id
ORDER BY b.booking_date DESC;




UPDATE bookings AS b
SET passenger_details_completed = 1
WHERE EXISTS (
  SELECT 1 FROM passenger_details AS pd
  WHERE pd.booking_id = b.id
);

ALTER TABLE bookings 
ADD COLUMN base_amount DECIMAL(10,2) DEFAULT 0 AFTER total_amount,
ADD COLUMN meal_amount DECIMAL(10,2) DEFAULT 0 AFTER base_amount;

set sql_safe_updates = 0;
-- Update existing bookings to set base_amount = total_amount and meal_amount = 0
UPDATE bookings 
SET base_amount = total_amount, 
    meal_amount = 0 
WHERE base_amount IS NULL OR base_amount = 0;

SELECT 
    status,
    COUNT(*) AS total_bookings,
    SUM(total_amount) AS total_amount,
    MIN(booking_date) AS oldest_booking,
    MAX(booking_date) AS newest_booking
FROM bookings
GROUP BY status
ORDER BY 
    FIELD(status, 'confirmed', 'pending', 'expired', 'cancelled');
    
-- Run this SQL command to add GST column to bookings table

ALTER TABLE bookings 
ADD COLUMN gst_amount DECIMAL(10, 2) DEFAULT 0.00 AFTER meal_amount;

-- Verify the column was added
DESCRIBE bookings;

-- Optional: Update existing bookings to calculate GST for AC classes
UPDATE bookings 
SET gst_amount = ROUND(base_amount * 0.05, 2)
WHERE coach_class IN ('1AC', '2AC', '3AC') 
AND gst_amount = 0;
