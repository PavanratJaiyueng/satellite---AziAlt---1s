const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const geoTz = require('geo-tz/all');

const app = express();
app.use(express.static(path.join(__dirname, '../frontend')));
app.use(express.json());

const pythonScriptPath = path.join(__dirname, '../python/SatellitePosition.py');

function isValidDate(dateString) {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateString);
}

app.post('/calculate', (req, res) => {
  console.log('📥 Received request body:', req.body);

  let { lat, lon, date, satellites } = req.body;

  try {
    lat = parseFloat(lat);
    lon = parseFloat(lon);

    // ตรวจสอบ lat/lon ว่าต้องอยู่ในช่วงจริง
    if (isNaN(lat) || lat < -90 || lat > 90) {
      return res.status(400).json({ error: 'Invalid latitude. Must be a number between -90 and 90.' });
    }
    if (isNaN(lon) || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Invalid longitude. Must be a number between -180 and 180.' });
    }

    // ตรวจสอบรูปแบบวันที่
    if (!date || !isValidDate(date)) {
      return res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.' });
    }

    // ตรวจสอบ satellites ว่าต้องเป็น array และไม่ว่าง
    if (!Array.isArray(satellites) || satellites.length === 0) {
      return res.status(400).json({ error: 'satellites must be a non-empty array' });
    }

    // ตรวจสอบ format เบื้องต้นของ TLE
    for (const sat of satellites) {
      if (!sat.name || !sat.tle1 || !sat.tle2) {
        return res.status(400).json({ error: 'Each satellite must have name, tle1, and tle2' });
      }
    }

    // หาค่า timezone จาก lat/lon
    let timezone = 'UTC';
    try {
      const [foundTimezone] = geoTz.find(lat, lon);
      if (foundTimezone) timezone = foundTimezone;
    } catch (error) {
      console.error('🕓 Error finding timezone:', error);
    }

    const dataToPython = {
      satellites,
      lat,
      lon,
      date,
      timezone
    };

    console.log('📤 Sending data to Python:', dataToPython);

    const py = spawn('python', [pythonScriptPath]);

    let outputData = '';
    let errorOutput = '';

    py.stdout.on('data', (data) => {
      outputData += data.toString();
    });

    py.stderr.on('data', (data) => {
      errorOutput += data.toString();
      console.error('🐍 Python error:', data.toString());
    });

    py.on('error', (err) => {
      console.error('❌ Failed to start Python process:', err);
      return res.status(500).send('Failed to start Python process');
    });

    py.on('close', (code) => {
      if (errorOutput) {
        // กรณี error จาก python ให้ส่ง status 400 ถ้าเป็น error input
        return res.status(400).send(`Python Error: ${errorOutput}`);
      }
      try {
        const jsonData = JSON.parse(outputData);
        res.json(jsonData);
      } catch (parseError) {
        console.error('❗ Error parsing Python output:', parseError);
        res.status(500).send('Error parsing Python output JSON');
      }
    });

    py.stdin.write(JSON.stringify(dataToPython));
    py.stdin.end();

  } catch (err) {
    console.error('🧨 Unexpected server error:', err);
    res.status(500).json({ error: 'Unexpected error occurred' });
  }
});

app.listen(8000, () => {
  console.log('🚀 Server is running at http://localhost:8000');
});