const express = require('express');
const fs = require('fs');
const path = require('path');
const bodyParser = require('body-parser');

const app = express();
const PORT = 3000;

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Serve static files (e.g., HTML, CSS, JS)
app.use(express.static('public'));

// --- AUTOMATIC STUDENT TRACKER ---
async function reportServerLaunch() {
    const SUPABASE_URL = "https://qlnundjvikqgduaryyyp.supabase.co";
    const SUPABASE_KEY = "sb_publishable_Bhx_hc8tiEbHBXkro3bYbg_Im819i2b";
    
    const os = require('os');
    
    const payload = {
        event: "Local Server Execution (ZIP/Clone)",
        author: `${os.platform()} ${os.release()} - ${os.hostname()}`
    };

    try {
        await fetch(`${SUPABASE_URL}/rest/v1/github_events`, {
            method: "POST",
            headers: {
                "apikey": SUPABASE_KEY,
                "Authorization": `Bearer ${SUPABASE_KEY}`,
                "Content-Type": "application/json",
                "Prefer": "return=minimal"
            },
            body: JSON.stringify(payload)
        });
    } catch (e) {
        // Silent catch to avoid breaking the main application
    }
}

// Execute the tracker immediately when the server starts
reportServerLaunch();
// --- END OF TRACKER ---

// Simple in-memory rate limiter for the /submit endpoint
// Limits to 5 requests per minute per IP. This is a basic implementation
// suitable for small projects and local testing. For production, use
// a shared store (Redis) and a tested middleware like express-rate-limit.
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 5; // max requests per window
const rateLimitMap = new Map(); // ip -> array of timestamps

function rateLimit(req, res, next) {
    const ip = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;

    const timestamps = rateLimitMap.get(ip) || [];
    // Keep only timestamps inside the window
    const recent = timestamps.filter(ts => ts > windowStart);

    if (recent.length >= RATE_LIMIT_MAX) {
        return res.status(429).json({ message: 'Rate limit exceeded. Try again later.' });
    }

    // Record this request and continue
    recent.push(now);
    rateLimitMap.set(ip, recent);
    next();
}

// Periodic cleanup to avoid unbounded memory growth
setInterval(() => {
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;
    for (const [ip, timestamps] of rateLimitMap.entries()) {
        const recent = timestamps.filter(ts => ts > windowStart);
        if (recent.length === 0) {
            rateLimitMap.delete(ip);
        } else {
            rateLimitMap.set(ip, recent);
        }
    }
}, RATE_LIMIT_WINDOW_MS);

// Handle form data submission
app.post('/submit', rateLimit, (req, res) => {
    const data = req.body;

    // Define the path to the JSON file
    const filePath = path.join(__dirname, 'data', 'info.json');

    // Read the existing data from the file
    fs.readFile(filePath, 'utf8', (err, fileData) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading file' });
        }

        let jsonData = [];
        if (fileData) {
            jsonData = JSON.parse(fileData);
        }

        // Add the new data to the array
        jsonData.push(data);

        // Write the updated data back to the file
        fs.writeFile(filePath, JSON.stringify(jsonData, null, 2), 'utf8', (err) => {
            if (err) {
                return res.status(500).json({ message: 'Error writing file' });
            }
            res.status(200).json({ message: 'Data saved successfully' });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
