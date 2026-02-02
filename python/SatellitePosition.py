import sys
import json
from datetime import datetime
import pytz
from skyfield.api import load, EarthSatellite, wgs84
import math

# โหลดข้อมูลจาก stdin
input_data = json.load(sys.stdin)

if 'satellites' not in input_data:
    print("Error: missing 'satellites' key in input JSON", file=sys.stderr)
    sys.exit(1)

tle_list = input_data['satellites']
latitude = float(input_data['lat'])
longitude = float(input_data['lon'])
timezone_str = input_data.get('timezone', 'UTC')

# ตั้งเวลาเป็นเวลาปัจจุบัน (now)
ts = load.timescale()
local_tz = pytz.timezone(timezone_str)
utc_now = datetime.utcnow().replace(tzinfo=pytz.UTC)
local_now = utc_now.astimezone(local_tz)
t = ts.from_datetime(utc_now)

all_satellite_data = []

for sat_info in tle_list:
    name = sat_info['name']
    tle1 = sat_info['tle1']
    tle2 = sat_info['tle2']
    satellite = EarthSatellite(tle1, tle2, name, ts)

    difference = satellite - wgs84.latlon(latitude, longitude)
    topocentric = difference.at(t)
    alt, az, distance = topocentric.altaz()

    omm = {
        "OBJECT_NAME": name,
        "OBJECT_ID": satellite.model.satnum,
        "EPOCH": satellite.epoch.utc_iso(),
        "MEAN_MOTION": float(satellite.model.no_kozai),
        "ECCENTRICITY": float(satellite.model.ecco),
        "INCLINATION": round(satellite.model.inclo * 180 / math.pi, 4),
        "RA_OF_ASC_NODE": round(satellite.model.nodeo * 180 / math.pi, 4),
        "ARG_OF_PERICENTER": round(satellite.model.argpo * 180 / math.pi, 4),
        "MEAN_ANOMALY": round(satellite.model.mo * 180 / math.pi, 4),
        "BSTAR": float(satellite.model.bstar),
        "MEAN_MOTION_DOT": float(satellite.model.ndot),
        "MEAN_MOTION_DDOT": float(satellite.model.nddot)
    }

    all_satellite_data.append({
        "name": name,
        "altitude": round(alt.degrees, 6),
        "azimuth": round(az.degrees, 6),
        "distance_km": round(distance.km, 3),
        "omm": omm
    })

output = {
    "latitude": latitude,
    "longitude": longitude,
    "timezone": timezone_str,
    "utc_time": utc_now.strftime("%Y-%m-%d %H:%M:%S UTC"),
    "local_time": local_now.strftime("%Y-%m-%d %H:%M:%S %Z"),
    "satellites": all_satellite_data
}

print(json.dumps(output, ensure_ascii=False, indent=2))

with open('python/star_position.json', 'w', encoding='utf-8') as f:
    json.dump(output, f, ensure_ascii=False, indent=2)
