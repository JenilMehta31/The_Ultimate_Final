USE railway_system;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(100) UNIQUE,
    password VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE trains (
    id INT AUTO_INCREMENT PRIMARY KEY,
    train_name VARCHAR(100),
    train_number VARCHAR(20) UNIQUE,
    source VARCHAR(50),
    destination VARCHAR(50),
    departure_time TIME,
    arrival_time TIME,
    duration VARCHAR(20),
    total_seats INT,
    price DECIMAL(10,2)
);

CREATE TABLE seats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    train_id INT,
    seat_number VARCHAR(5),
    seat_class VARCHAR(20),
    price DECIMAL(10,2),
    is_booked BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (train_id) REFERENCES trains(id)
);

CREATE TABLE bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    train_id INT,
    seat_ids TEXT,
    total_price DECIMAL(10,2),
    booking_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (train_id) REFERENCES trains(id)
);

CREATE TABLE payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT,
    method VARCHAR(50),
    amount DECIMAL(10,2),
    status VARCHAR(20),
    payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
