document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('satelliteForm');
  const tableHeader = document.getElementById('tableHeader');
  const tableBody = document.querySelector('#altitudeTable tbody');

  const dateInput = document.querySelector('input[name="date"]');
  const today = new Date().toISOString().split('T')[0];
  dateInput.value = today;
  dateInput.min = today;

  let intervalId = null;
  let headerInitialized = false;
  let dataRow = null;

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    if (intervalId) clearInterval(intervalId);
    
    const formData = new FormData(form);
    const lat = formData.get('lat');
    const lon = formData.get('lon');
    const date = formData.get('date');
    const tleRaw = formData.get('tleTextarea');

    const tleLines = tleRaw.split('\n').map(l => l.trim()).filter(l => l);
    const satellites = [];

    for (let i = 0; i < tleLines.length; i += 3) {
      if (tleLines[i + 1] && tleLines[i + 2]) {
        satellites.push({
          name: tleLines[i],
          tle1: tleLines[i + 1],
          tle2: tleLines[i + 2]
        });
      }
    }

    if (satellites.length === 0) {
      alert('กรุณากรอกข้อมูล TLE ให้ถูกต้อง (ชื่อ + 2 บรรทัด)');
      return;
    }

    const payload = { lat, lon, date, satellites };

    async function fetchAndUpdate() {
      try {
        const response = await fetch('/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) throw new Error(`Server error: ${response.statusText}`);
        const result = await response.json();

        console.log('✅ Received result:', result);

        // สร้างหัวตารางครั้งเดียว
        if (!headerInitialized) {
          tableHeader.innerHTML = '<th>ID</th><th>Time (UTC / Local)</th>';
          result.satellites.forEach(() => {
            const thAlt = document.createElement('th');
            thAlt.textContent = 'Altitude';
            tableHeader.appendChild(thAlt);

            const thAzi = document.createElement('th');
            thAzi.textContent = 'Azimuth';
            tableHeader.appendChild(thAzi);

            const thDist = document.createElement('th');
            thDist.textContent = 'Distance (km)';
            tableHeader.appendChild(thDist);
          });
          headerInitialized = true;
        }

        const utcTime = result.utc_time?.substring(11, 19) || '--:--:--';
        const localTime = result.local_time?.substring(11, 19) || '--:--:--';

        const cells = [`1`, `${utcTime} / ${localTime}`];
        result.satellites.forEach(sat => {
          const altitudeVal = sat.altitude || 0;
          const azimuthVal = sat.azimuth || 0;
          const distanceVal = sat.distance_km || 0;
          cells.push(altitudeVal.toFixed(2));
          cells.push(azimuthVal.toFixed(2));
          cells.push(distanceVal.toFixed(2));
        });

        if (!dataRow) {
          dataRow = document.createElement('tr');
          cells.forEach(text => {
            const td = document.createElement('td');
            td.textContent = text;
            dataRow.appendChild(td);
          });
          tableBody.innerHTML = '';
          tableBody.appendChild(dataRow);
        } else {
          cells.forEach((text, idx) => {
            dataRow.cells[idx].textContent = text;
          });
        }

      } catch (error) {
        console.error('❌ Error:', error.message);
      }
    }

    fetchAndUpdate();
    intervalId = setInterval(fetchAndUpdate, 1000);
  });
});