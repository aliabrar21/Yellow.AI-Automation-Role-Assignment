require('dotenv').config();
const fs = require('fs').promises;

// Constants
const ORDERS_FILE_PATH = './orders.json';
const WEATHER_API_URL = 'https://api.openweathermap.org/data/2.5/weather';
const DELAY_CONDITIONS = ['Rain', 'Snow', 'Extreme'];

/**
 * 5. AI Feature: Apology Message Generator
 * Generates an apology message for delayed orders due to weather.
 * 
 * @param {string} customer - The customer's full name.
 * @param {string} city - The city where the order is being shipped.
 * @param {string} weather - The specific weather condition causing the delay.
 * @returns {string} The formatted apology message.
 */
function generateApologyMessage(customer, city, weather) {
    return `Hi ${customer}, your order to ${city} is delayed due to heavy ${weather.toLowerCase()}. We appreciate your patience!`;
}

/**
 * Fetches the current weather condition for a given city from OpenWeatherMap.
 * 
 * @param {string} city - The name of the city.
 * @returns {Promise<string|null>} The main weather condition or null if fetching fails.
 */
async function fetchWeatherForCity(city) {
    try {
        if (!process.env.API_KEY || process.env.API_KEY === 'your_openweathermap_api_key_here') {
            // Mocking the API response if no valid API key is present for demonstration
            console.log(`[Mock API] Fetching weather for ${city}...`);
            await new Promise(resolve => setTimeout(resolve, 500)); // Simulate network delay
            
            if (city === 'New York') return 'Rain';
            if (city === 'Mumbai') return 'Clear';
            if (city === 'London') return 'Snow';
            if (city === 'InvalidCity123') throw new Error('City not found');
            
            return 'Clear';
        }

        const url = `${WEATHER_API_URL}?q=${city}&appid=${process.env.API_KEY}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        // OpenWeatherMap returns weather conditions in a 'weather' array
        if (data.weather && data.weather.length > 0) {
            return data.weather[0].main;
        }
        
        return null;
    } catch (error) {
        // 6. Error Handling: Handles invalid cities, logs error clearly, doesn't crash
        console.error(`❌ Error fetching weather for ${city}: ${error.message}`);
        return null;
    }
}

/**
 * Main execution function to process orders and check weather delays.
 */
async function processOrders() {
    try {
        console.log('📦 Loading orders...');
        const ordersData = await fs.readFile(ORDERS_FILE_PATH, 'utf-8');
        const orders = JSON.parse(ordersData);

        console.log(`\n☁️  Fetching weather for ${orders.length} cities concurrently...`);
        
        // 3. Parallel Fetching: Promise.all() for all cities concurrently
        const weatherPromises = orders.map(order => fetchWeatherForCity(order.city));
        const weatherResults = await Promise.all(weatherPromises);
        
        let hasChanges = false;
        const apologyMessages = [];
        
        console.log('\n📊 Processing results:\n----------------------');
        
        // Process each order with its corresponding weather result
        orders.forEach((order, index) => {
            const weatherCondition = weatherResults[index];
            
            if (weatherCondition) {
                // 4. Business Logic ("Golden Flow")
                if (DELAY_CONDITIONS.includes(weatherCondition)) {
                    order.status = 'Delayed';
                    hasChanges = true;
                    
                    const message = generateApologyMessage(order.customer, order.city, weatherCondition);
                    apologyMessages.push(message);
                    
                    console.log(`⚠️  ${order.city}: ${weatherCondition} -> Delayed`);
                } else {
                    console.log(`✅ ${order.city}: ${weatherCondition} -> Clear`);
                }
            } else {
                console.log(`⚠️  ${order.city}: Weather data unavailable -> Skipped`);
            }
        });

        // 7. Output: Update orders.json with new statuses
        if (hasChanges) {
            await fs.writeFile(ORDERS_FILE_PATH, JSON.stringify(orders, null, 2), 'utf-8');
            console.log('\n💾 orders.json successfully updated with new statuses.');
        } else {
            console.log('\n💾 No delays detected. orders.json remains unchanged.');
        }

        // 7. Output: Print all apology messages in console
        if (apologyMessages.length > 0) {
            console.log('\n📬 Apology Messages to Send:\n----------------------------');
            apologyMessages.forEach(msg => console.log(msg));
        }

    } catch (error) {
        console.error('\n🚨 Critical Application Error:', error.message);
    }
}

// Execute the final script
processOrders();
