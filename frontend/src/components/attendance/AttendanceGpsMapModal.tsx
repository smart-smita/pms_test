import React from 'react';
import { Modal } from '../common/Modal';
import { Badge } from '../common/Badge';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix default Leaflet marker icon paths in Vite
const inIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const outIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

interface AttendanceGpsMapModalProps {
  log: any | null;
  onClose: () => void;
}

export const AttendanceGpsMapModal: React.FC<AttendanceGpsMapModalProps> = ({ log, onClose }) => {
  if (!log) return null;

  const hasIn = log.in_latitude != null && log.in_longitude != null && (Number(log.in_latitude) !== 0 || Number(log.in_longitude) !== 0);
  const hasOut = log.out_latitude != null && log.out_longitude != null && (Number(log.out_latitude) !== 0 || Number(log.out_longitude) !== 0);

  const centerLat = hasIn ? Number(log.in_latitude) : hasOut ? Number(log.out_latitude) : 25.2048;
  const centerLng = hasIn ? Number(log.in_longitude) : hasOut ? Number(log.out_longitude) : 55.2708;

  return (
    <Modal isOpen={!!log} onClose={onClose} title={`GPS Attendance Map — ${log.employee_name || 'Staff'}`} size="lg">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', fontSize: '0.8rem' }}>
          <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <strong style={{ color: '#10b981' }}>Punch In Location</strong>
              <Badge variant={log.in_status === 'inside' ? 'success' : 'warning'}>{log.in_status || 'inside'}</Badge>
            </div>
            <div>Coords: {hasIn ? `${Number(log.in_latitude).toFixed(6)}, ${Number(log.in_longitude).toFixed(6)}` : 'Not available'}</div>
            <div>Accuracy: {log.in_accuracy_meters != null ? `±${log.in_accuracy_meters}m` : '-'} • Dist: {log.in_distance_meters != null ? `${log.in_distance_meters}m` : '-'}</div>
            <div style={{ color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{log.in_address || '-'}</div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <strong style={{ color: '#ef4444' }}>Punch Out Location</strong>
              <Badge variant={log.out_status === 'inside' ? 'success' : 'warning'}>{log.out_status || (log.check_out_time ? 'inside' : 'pending')}</Badge>
            </div>
            <div>Coords: {hasOut ? `${Number(log.out_latitude).toFixed(6)}, ${Number(log.out_longitude).toFixed(6)}` : 'Not checked out / Unavailable'}</div>
            <div>Accuracy: {log.out_accuracy_meters != null ? `±${log.out_accuracy_meters}m` : '-'} • Dist: {log.out_distance_meters != null ? `${log.out_distance_meters}m` : '-'}</div>
            <div style={{ color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{log.out_address || '-'}</div>
          </div>
        </div>

        {hasIn || hasOut ? (
          <div style={{ height: '380px', width: '100%', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
            <MapContainer center={[centerLat, centerLng]} zoom={15} style={{ height: '100%', width: '100%' }}>
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {hasIn && (
                <Marker position={[Number(log.in_latitude), Number(log.in_longitude)]} icon={inIcon}>
                  <Popup>
                    <strong>Punch In</strong><br />
                    {log.employee_name}<br />
                    {log.in_address || ''}
                  </Popup>
                </Marker>
              )}
              {hasOut && (
                <Marker position={[Number(log.out_latitude), Number(log.out_longitude)]} icon={outIcon}>
                  <Popup>
                    <strong>Punch Out</strong><br />
                    {log.employee_name}<br />
                    {log.out_address || ''}
                  </Popup>
                </Marker>
              )}
            </MapContainer>
          </div>
        ) : (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
            No GPS coordinates recorded for this attendance log.
          </div>
        )}
      </div>
    </Modal>
  );
};

