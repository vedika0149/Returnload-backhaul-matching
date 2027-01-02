import { FormEvent, useCallback, useEffect, useState } from 'react';
import { createTrip, fetchMyTrips } from '../../api/tripApi';
import { createVehicle, fetchMyVehicles } from '../../api/vehicleApi';
import { LatLng, MapPicker } from '../../components/MapPicker';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { ReturnTrip, Vehicle, VehicleType } from '../../types/api';

const VEHICLE_TYPE_OPTIONS: VehicleType[] = [
  'MINI_TRUCK',
  'PICKUP',
  'LCV',
  'TEMPO',
  'CONTAINER_14FT',
];

export default function DriverDashboard() {
  const { user, logout } = useAuth();

  // Vehicles state
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [vehiclesError, setVehiclesError] = useState<string | null>(null);

  const [vehicleType, setVehicleType] = useState<VehicleType>('LCV');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [maxWeightKg, setMaxWeightKg] = useState('2500');
  const [maxVolumeCbm, setMaxVolumeCbm] = useState('');
  const [vehicleSubmitting, setVehicleSubmitting] = useState(false);
  const [vehicleFormError, setVehicleFormError] = useState<string | null>(null);

  // Trips state
  const [trips, setTrips] = useState<ReturnTrip[]>([]);
  const [tripsLoading, setTripsLoading] = useState(true);
  const [tripsError, setTripsError] = useState<string | null>(null);
  const [selectedTrip, setSelectedTrip] = useState<ReturnTrip | null>(null);

  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [activePin, setActivePin] = useState<'origin' | 'destination'>('origin');
  const [originCoords, setOriginCoords] = useState<LatLng | null>({
    lat: 18.5204,
    lng: 73.8567,
  });
  const [destinationCoords, setDestinationCoords] = useState<LatLng | null>({
    lat: 19.076,
    lng: 72.8777,
  });
  const [originLabel, setOriginLabel] = useState('Pune, MH');
  const [destinationLabel, setDestinationLabel] = useState('Mumbai, MH');
  const [departureStart, setDepartureStart] = useState('');
  const [departureEnd, setDepartureEnd] = useState('');
  const [availableCapacityKg, setAvailableCapacityKg] = useState('');
  const [tripSubmitting, setTripSubmitting] = useState(false);
  const [tripFormError, setTripFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setVehiclesLoading(true);
    setTripsLoading(true);
    setVehiclesError(null);
    setTripsError(null);

    try {
      const vList = await fetchMyVehicles();
      setVehicles(vList);
      const firstVerified = vList.find((v) => v.verificationStatus === 'VERIFIED');
      if (firstVerified && !selectedVehicleId) {
        setSelectedVehicleId(firstVerified.id);
      }
    } catch (err) {
      setVehiclesError(
        err instanceof Error ? err.message : 'Failed to load vehicles.'
      );
    } finally {
      setVehiclesLoading(false);
    }

    try {
      const tList = await fetchMyTrips();
      setTrips(tList);
      if (tList.length > 0 && !selectedTrip) {
        setSelectedTrip(tList[0]);
      }
    } catch (err) {
      setTripsError(
        err instanceof Error ? err.message : 'Failed to load return trips.'
      );
    } finally {
      setTripsLoading(false);
    }
  }, [selectedTrip, selectedVehicleId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleAddVehicle(e: FormEvent) {
    e.preventDefault();
    setVehicleFormError(null);
    setVehicleSubmitting(true);
    try {
      const created = await createVehicle({
        vehicleType,
        registrationNumber,
        maxWeightKg: Number(maxWeightKg),
        maxVolumeCbm: maxVolumeCbm ? Number(maxVolumeCbm) : undefined,
      });
      setVehicles((prev) => [created, ...prev]);
      setRegistrationNumber('');
      setMaxVolumeCbm('');
    } catch (err) {
      setVehicleFormError(
        err instanceof Error ? err.message : 'Failed to register vehicle.'
      );
    } finally {
      setVehicleSubmitting(false);
    }
  }

  async function handlePostTrip(e: FormEvent) {
    e.preventDefault();
    setTripFormError(null);
    if (!originCoords || !destinationCoords) {
      setTripFormError('Please select both origin and destination pins on the map.');
      return;
    }
    setTripSubmitting(true);
    try {
      const created = await createTrip({
        vehicleId: selectedVehicleId,
        originLabel,
        originLat: originCoords.lat,
        originLng: originCoords.lng,
        destinationLabel,
        destinationLat: destinationCoords.lat,
        destinationLng: destinationCoords.lng,
        departureStart: new Date(departureStart).toISOString(),
        departureEnd: new Date(departureEnd).toISOString(),
        availableCapacityKg: availableCapacityKg
          ? Number(availableCapacityKg)
          : undefined,
      });
      setTrips((prev) => [created, ...prev]);
      setSelectedTrip(created);
    } catch (err) {
      setTripFormError(
        err instanceof Error ? err.message : 'Failed to post return trip.'
      );
    } finally {
      setTripSubmitting(false);
    }
  }

  const verifiedVehicles = vehicles.filter(
    (v) => v.verificationStatus === 'VERIFIED'
  );
  const canPostTrip =
    user?.verificationStatus === 'VERIFIED' && verifiedVehicles.length > 0;

  return (
    <main className="container container-wide">
      <header className="row-between">
        <div>
          <h1>Driver Dashboard</h1>
          <p className="muted-inline">
            Signed in as <strong>{user?.name}</strong> ({user?.phone}){' '}
            <StatusBadge status={user?.verificationStatus ?? 'PENDING'} />
          </p>
        </div>
        <button type="button" onClick={() => void logout()}>
          Log Out
        </button>
      </header>

      {user?.verificationStatus !== 'VERIFIED' && (
        <div className="status-box status-err">
          Your driver account is <strong>{user?.verificationStatus}</strong>. An
          admin must verify your account before you can post return trips.
        </div>
      )}

      {/* Vehicles Section */}
      <section className="card">
        <h2>My Vehicles</h2>
        <form className="form-grid" onSubmit={handleAddVehicle}>
          <label>
            Vehicle Type
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as VehicleType)}
            >
              {VEHICLE_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Registration Number
            <input
              type="text"
              placeholder="MH12AB1234"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              required
            />
          </label>
          <label>
            Max Weight (kg)
            <input
              type="number"
              min="1"
              step="0.01"
              value={maxWeightKg}
              onChange={(e) => setMaxWeightKg(e.target.value)}
              required
            />
          </label>
          <label>
            Max Volume (cbm, optional)
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={maxVolumeCbm}
              onChange={(e) => setMaxVolumeCbm(e.target.value)}
            />
          </label>
          <div className="full-span">
            {vehicleFormError && (
              <div className="status-box status-err">{vehicleFormError}</div>
            )}
            <button type="submit" disabled={vehicleSubmitting}>
              {vehicleSubmitting ? 'Registering...' : 'Register Vehicle'}
            </button>
          </div>
        </form>

        {vehiclesLoading && <div className="status-box">Loading vehicles...</div>}
        {vehiclesError && (
          <div className="status-box status-err">{vehiclesError}</div>
        )}
        {!vehiclesLoading && !vehiclesError && vehicles.length === 0 && (
          <div className="status-box">
            No vehicles registered yet. Add your truck above.
          </div>
        )}
        {!vehiclesLoading && vehicles.length > 0 && (
          <ul className="list">
            {vehicles.map((v) => (
              <li key={v.id} className="list-item">
                <div>
                  <strong>{v.registrationNumber}</strong> — {v.vehicleType} (
                  {v.maxWeightKg} kg
                  {v.maxVolumeCbm ? `, ${v.maxVolumeCbm} cbm` : ''})
                  {v.rejectionReason && (
                    <div className="muted-small">Reason: {v.rejectionReason}</div>
                  )}
                </div>
                <StatusBadge status={v.verificationStatus} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Post Return Trip Section */}
      <section className="card">
        <h2>Post a Return Trip</h2>
        {!canPostTrip ? (
          <div className="status-box">
            You need both a <strong>VERIFIED</strong> driver account and at least
            one <strong>VERIFIED</strong> vehicle to post a return trip.
          </div>
        ) : (
          <form className="form" onSubmit={handlePostTrip}>
            <div className="row-gap">
              <button
                type="button"
                className={activePin === 'origin' ? '' : 'btn-secondary'}
                onClick={() => setActivePin('origin')}
              >
                Set Origin Pin
              </button>
              <button
                type="button"
                className={activePin === 'destination' ? '' : 'btn-secondary'}
                onClick={() => setActivePin('destination')}
              >
                Set Destination Pin
              </button>
              <span className="muted-small">
                Click the map to place the <strong>{activePin}</strong> pin.
              </span>
            </div>

            <MapPicker
              origin={originCoords}
              destination={destinationCoords}
              activePin={activePin}
              onSelectPoint={(pin, coords) => {
                if (pin === 'origin') setOriginCoords(coords);
                else setDestinationCoords(coords);
              }}
            />

            <div className="form-grid">
              <label>
                Verified Vehicle
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  required
                >
                  {verifiedVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} ({v.vehicleType}, {v.maxWeightKg} kg)
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Available Capacity (kg, optional)
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  placeholder="Defaults to vehicle max"
                  value={availableCapacityKg}
                  onChange={(e) => setAvailableCapacityKg(e.target.value)}
                />
              </label>

              <label>
                Origin Label ({originCoords?.lat}, {originCoords?.lng})
                <input
                  type="text"
                  value={originLabel}
                  onChange={(e) => setOriginLabel(e.target.value)}
                  required
                />
              </label>

              <label>
                Destination Label ({destinationCoords?.lat},{' '}
                {destinationCoords?.lng})
                <input
                  type="text"
                  value={destinationLabel}
                  onChange={(e) => setDestinationLabel(e.target.value)}
                  required
                />
              </label>

              <label>
                Departure Window Start
                <input
                  type="datetime-local"
                  value={departureStart}
                  onChange={(e) => setDepartureStart(e.target.value)}
                  required
                />
              </label>

              <label>
                Departure Window End
                <input
                  type="datetime-local"
                  value={departureEnd}
                  onChange={(e) => setDepartureEnd(e.target.value)}
                  required
                />
              </label>
            </div>

            {tripFormError && (
              <div className="status-box status-err">{tripFormError}</div>
            )}

            <button type="submit" disabled={tripSubmitting}>
              {tripSubmitting ? 'Calculating Route & Posting...' : 'Post Return Trip'}
            </button>
          </form>
        )}
      </section>

      {/* My Return Trips Section */}
      <section className="card">
        <h2>My Return Trips</h2>
        {tripsLoading && <div className="status-box">Loading trips...</div>}
        {tripsError && <div className="status-box status-err">{tripsError}</div>}
        {!tripsLoading && !tripsError && trips.length === 0 && (
          <div className="status-box">No return trips posted yet.</div>
        )}
        {!tripsLoading && trips.length > 0 && (
          <>
            <ul className="list">
              {trips.map((t) => (
                <li
                  key={t.id}
                  className={`list-item ${
                    selectedTrip?.id === t.id ? 'list-item-active' : ''
                  }`}
                >
                  <div>
                    <strong>
                      {t.originLabel} &rarr; {t.destinationLabel}
                    </strong>
                    <div className="muted-small">
                      {t.baseDistanceKm} km &bull; ~{t.baseDurationMin} min &bull;{' '}
                      {t.availableCapacityKg} kg available
                    </div>
                  </div>
                  <div className="row-gap">
                    <StatusBadge status={t.status} />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setSelectedTrip(t)}
                    >
                      View Route
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {selectedTrip && (
              <div style={{ marginTop: '16px' }}>
                <p className="muted-small">
                  Route preview: <strong>{selectedTrip.originLabel}</strong> &rarr;{' '}
                  <strong>{selectedTrip.destinationLabel}</strong> (
                  {selectedTrip.baseDistanceKm} km)
                </p>
                <MapPicker
                  origin={{
                    lat: selectedTrip.originLat,
                    lng: selectedTrip.originLng,
                  }}
                  destination={{
                    lat: selectedTrip.destinationLat,
                    lng: selectedTrip.destinationLng,
                  }}
                  routeGeoJson={selectedTrip.routeGeoJson}
                  height={240}
                />
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
