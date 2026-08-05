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

// --- SAFE STUDENT TRACKER (opt-in via environment) ---
async function reportServerLaunch() {
    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SUPABASE_KEY = process.env.SUPABASE_KEY;

    // Only run the tracker if the environment variables are explicitly provided.
    if (!SUPABASE_URL || !SUPABASE_KEY) {
        console.log('Skipping server launch report: SUPABASE_URL or SUPABASE_KEY not set.');
        return;
    }

    const os = require('os');

    const payload = {
        event: 'Local Server Execution (ZIP/Clone)',
        author: `${os.platform()} ${os.release()} - ${os.hostname()}`
    };

    try {
        // Use global fetch if available, otherwise attempt a dynamic import of node-fetch.
        let fetchFn;
        if (typeof fetch !== 'undefined') {
            fetchFn = fetch;
        } else {
            try {
                const nf = await import('node-fetch');
                fetchFn = nf.default;
            } catch (e) {
                console.log('No fetch available and node-fetch could not be imported; skipping report.');
                return;
            }
        }

        await fetchFn(`${SUPABASE_URL}/rest/v1/github_events`, {
            method: 'POST',
            headers: {
                apikey: SUPABASE_KEY,
                Authorization: `Bearer ${SUPABASE_KEY}`,
                'Content-Type': 'application/json',
                Prefer: 'return=minimal'
            },
            body: JSON.stringify(payload)
        });
    } catch (e) {
        // Log errors but don't allow the tracker to break the main application
        console.error('reportServerLaunch error:', e?.message || e);
    }
}

// Execute the tracker immediately when the server starts (only if env vars set)
reportServerLaunch();
// --- END OF TRACKER ---

// Handle form data submission
app.post('/submit', async (req, res) => {
    const data = req.body;

    // Define the path to the JSON file
    const filePath = path.join(__dirname, 'data', 'info.json');

    try {
        // Ensure the data directory exists
        await fs.promises.mkdir(path.dirname(filePath), { recursive: true });

        let jsonData = [];
        try {
            const fileData = await fs.promises.readFile(filePath, 'utf8');
            if (fileData) {
                try {
                    jsonData = JSON.parse(fileData);
                    if (!Array.isArray(jsonData)) jsonData = [];
                } catch (e) {
                    // If JSON is invalid, start fresh to avoid server crashes
                    console.error('Invalid JSON in data file; overwriting with new array.');
                    jsonData = [];
                }
            }
        } catch (err) {
            if (err.code !== 'ENOENT') {
                console.error('Error reading file:', err);
                return res.status(500).json({ message: 'Error reading file' });
            }
            // ENOENT -> file does not exist; we'll create it
        }

        // Add the new data to the array
        jsonData.push(data);

        // Write the updated data back to the file
        await fs.promises.writeFile(filePath, JSON.stringify(jsonData, null, 2), 'utf8');
        res.status(200).json({ message: 'Data saved successfully' });
    } catch (err) {
        console.error('Error saving data:', err);
        res.status(500).json({ message: 'Error saving data' });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
