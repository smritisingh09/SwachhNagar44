import { useEffect } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import type { LatLngBoundsExpression } from 'leaflet'
import 'leaflet/dist/leaflet.css'

export type MapComplaint = {
  id: string
  complaint_number: string
  category: string
  description: string
  severity: string
  status: string
  latitude: number
  longitude: number
  created_at: string
  viewId?: string
}

type GarbageMapProps = {
  complaints: MapComplaint[]
  zoom?: number
  viewBasePath: string
  onStatusChange?: () => void
}

function FitComplaints({ complaints }: { complaints: MapComplaint[] }) {
  const map = useMap()
  useEffect(() => {
    if (complaints.length === 1) {
      map.setView([complaints[0].latitude, complaints[0].longitude], 14)
      return
    }
    if (complaints.length > 1) {
      const bounds: LatLngBoundsExpression = complaints.map((complaint) => [complaint.latitude, complaint.longitude])
      map.fitBounds(bounds, { padding: [28, 28] })
    }
  }, [complaints, map])
  return null
}

function statusColor(status: string) {
  if (status === 'in_progress') return '#d88b20'
  if (status === 'completed' || status === 'resolved') return '#1a7a4a'
  if (status === 'rejected') return '#d04e40'
  if (status === 'assigned') return '#1e3a5f'
  return '#7b8f74'
}

export function GarbageMap({ complaints, zoom = 2, viewBasePath }: GarbageMapProps) {
  const validComplaints = complaints.filter((complaint) => Number.isFinite(complaint.latitude) && Number.isFinite(complaint.longitude) && complaint.latitude >= -90 && complaint.latitude <= 90 && complaint.longitude >= -180 && complaint.longitude <= 180)
  const center: [number, number] = validComplaints.length ? [validComplaints[0].latitude, validComplaints[0].longitude] : [0, 0]
  return (
    <div className="map-shell">
      <MapContainer center={center} zoom={validComplaints.length ? zoom : 2} scrollWheelZoom className="complaint-map" style={{ height: '500px', width: '100%' }}>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitComplaints complaints={validComplaints} />
        {validComplaints.map((complaint) => (
          <CircleMarker
            center={[complaint.latitude, complaint.longitude]}
            radius={8}
            pathOptions={{ color: statusColor(complaint.status), fillOpacity: 0.78 }}
            key={complaint.id}
          >
            <Popup>
              <strong>Complaint: {complaint.complaint_number}</strong><br />
              Category: {complaint.category}<br />
              Description: {complaint.description}<br />
              Severity: {complaint.severity}<br />
              Status: {complaint.status.replaceAll('_', ' ')}<br />
              Reported: {new Date(complaint.created_at).toLocaleString()}<br />
              Location: {complaint.latitude}, {complaint.longitude}<br />
              <a href={`${viewBasePath}/${complaint.viewId ?? complaint.id}`}>View Complaint</a>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
