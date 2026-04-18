import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Loader2 } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Circle } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from '../api';

// Fix Leaflet default icon paths broken by bundlers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const hospitalIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const userIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

export default function MapCard() {
  const [hospitals, setHospitals] = useState([]);
  const [userPos, setUserPos] = useState(null);
  const [status, setStatus] = useState('locating'); // locating | loading | ready | error

  useEffect(() => {
    if (!navigator.geolocation) {
      // Default to Hyderabad
      loadHospitals(17.385, 78.4867);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => loadHospitals(pos.coords.latitude, pos.coords.longitude),
      () => loadHospitals(17.385, 78.4867), // fallback
      { timeout: 8000 }
    );
  }, []);

  const loadHospitals = async (lat, lon) => {
    setUserPos([lat, lon]);
    setStatus('loading');
    try {
      const res = await api.getHospitals(lat, lon, 5000);
      setHospitals(res.hospitals || []);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  };

  return (
    <motion.div
      className="glass-card p-6 h-full flex flex-col"
      whileHover={{ scale: 1.02 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <MapPin className="w-6 h-6 text-primary" />
          <h3 className="text-xl font-semibold text-white">Nearby Hospitals</h3>
        </div>
        {status === 'ready' && (
          <span className="text-xs text-gray-400 font-mono">{hospitals.length} found</span>
        )}
      </div>

      <div className="flex-1 rounded-xl overflow-hidden border border-white/10 min-h-[250px] relative">
        {(status === 'locating' || status === 'loading') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10 gap-3">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <span className="text-sm text-gray-300">
              {status === 'locating' ? 'Getting your location...' : 'Fetching nearby hospitals...'}
            </span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10 gap-2">
            <MapPin className="w-8 h-8 text-highRisk" />
            <span className="text-sm text-gray-300">Could not load hospitals</span>
          </div>
        )}

        {userPos && (
          <MapContainer
            center={userPos}
            zoom={13}
            style={{ height: '100%', width: '100%', minHeight: '250px' }}
            className="z-0"
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            />

            {/* User location */}
            <Marker position={userPos} icon={userIcon}>
              <Popup>Your Location</Popup>
            </Marker>
            <Circle center={userPos} radius={5000} pathOptions={{ color: '#0ea5e9', fillOpacity: 0.05 }} />

            {/* Hospitals */}
            {hospitals.map((h, i) => (
              <Marker key={i} position={[h.lat, h.lon]} icon={hospitalIcon}>
                <Popup>
                  <div className="text-sm">
                    <strong>{h.name}</strong><br />
                    {h.distance_km} km away<br />
                    {h.phone !== 'N/A' && <>📞 {h.phone}<br /></>}
                    {h.emergency === 'yes' && <span style={{ color: 'red' }}>🚨 Emergency</span>}
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        )}
      </div>

      {/* Hospital list */}
      {status === 'ready' && hospitals.length > 0 && (
        <div className="mt-3 space-y-1 max-h-28 overflow-y-auto">
          {hospitals.slice(0, 4).map((h, i) => (
            <div key={i} className="flex items-center justify-between text-xs px-2 py-1.5 bg-white/5 rounded-lg border border-white/5">
              <span className="text-gray-300 truncate max-w-[160px]">{h.name}</span>
              <span className="text-primary font-mono shrink-0 ml-2">{h.distance_km} km</span>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
