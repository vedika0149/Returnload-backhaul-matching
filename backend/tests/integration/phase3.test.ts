import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/app';
import { pool } from '../../src/db/pool';
import { signAccessToken } from '../../src/services/authService';
import { setRoutingProvider } from '../../src/services/routing';
import { FakeRoutingProvider } from '../../src/services/routing/fakeRoutingProvider';

describe('Phase 3: Vehicles, Admin Verification & Return Trips', () => {
  const driverId = '11111111-1111-1111-1111-111111111111';
  const businessId = '22222222-2222-2222-2222-222222222222';
  const adminId = '33333333-3333-3333-3333-333333333333';
  const vehicleId = '44444444-4444-4444-4444-444444444444';

  beforeEach(() => {
    vi.restoreAllMocks();
    setRoutingProvider(new FakeRoutingProvider());
  });

  async function authedAgent(userId: string, role: 'DRIVER' | 'BUSINESS' | 'ADMIN') {
    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/auth/csrf');
    const csrfToken = csrfRes.body.csrfToken as string;
    const token = signAccessToken(userId, role);
    return { agent, csrfToken, cookie: `access_token=${token}` };
  }

  it('registers a vehicle for DRIVER and rejects duplicate registration', async () => {
    vi.spyOn(pool, 'query').mockResolvedValueOnce({
      rows: [
        {
          id: vehicleId,
          driver_id: driverId,
          vehicle_type: 'LCV',
          registration_number: 'MH12AB1234',
          max_weight_kg: '2500.00',
          max_volume_cbm: '12.50',
          verification_status: 'PENDING',
          rejection_reason: null,
          created_at: '2027-01-02T10:00:00Z',
        },
      ],
    } as never);

    const { agent, csrfToken, cookie } = await authedAgent(driverId, 'DRIVER');
    const res = await agent
      .post('/api/vehicles')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        vehicleType: 'LCV',
        registrationNumber: 'mh12 ab 1234',
        maxWeightKg: 2500,
        maxVolumeCbm: 12.5,
      });

    expect(res.status).toBe(201);
    expect(res.body.vehicle.registrationNumber).toBe('MH12AB1234');
    expect(res.body.vehicle.verificationStatus).toBe('PENDING');

    const dupErr = Object.assign(new Error('dup'), { code: '23505' });
    vi.spyOn(pool, 'query').mockRejectedValueOnce(dupErr);

    const dupRes = await agent
      .post('/api/vehicles')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        vehicleType: 'LCV',
        registrationNumber: 'MH12AB1234',
        maxWeightKg: 2500,
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('REGISTRATION_EXISTS');
  });

  it('blocks non-DRIVER from vehicle registration and non-ADMIN from verification', async () => {
    const biz = await authedAgent(businessId, 'BUSINESS');
    const vRes = await biz.agent
      .post('/api/vehicles')
      .set('Cookie', biz.cookie)
      .set('x-csrf-token', biz.csrfToken)
      .send({
        vehicleType: 'LCV',
        registrationNumber: 'MH12AB9999',
        maxWeightKg: 2000,
      });
    expect(vRes.status).toBe(403);

    const drv = await authedAgent(driverId, 'DRIVER');
    const aRes = await drv.agent
      .get('/api/admin/users?status=PENDING')
      .set('Cookie', drv.cookie);
    expect(aRes.status).toBe(403);
  });

  it('allows ADMIN to list and verify users and vehicles', async () => {
    vi.spyOn(pool, 'query')
      .mockResolvedValueOnce({
        rows: [
          {
            id: driverId,
            phone: '+919876543210',
            name: 'Ramesh',
            role: 'DRIVER',
            verification_status: 'PENDING',
            rejection_reason: null,
          },
        ],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: driverId,
            phone: '+919876543210',
            name: 'Ramesh',
            role: 'DRIVER',
            verification_status: 'VERIFIED',
            rejection_reason: null,
          },
        ],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: vehicleId,
            driver_id: driverId,
            vehicle_type: 'LCV',
            registration_number: 'MH12AB1234',
            max_weight_kg: '2500.00',
            max_volume_cbm: null,
            verification_status: 'VERIFIED',
            rejection_reason: null,
          },
        ],
      } as never);

    const { agent, csrfToken, cookie } = await authedAgent(adminId, 'ADMIN');

    const listRes = await agent
      .get('/api/admin/users?status=PENDING')
      .set('Cookie', cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.users).toHaveLength(1);

    const verifyUserRes = await agent
      .patch(`/api/admin/users/${driverId}/verify`)
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({ status: 'VERIFIED' });
    expect(verifyUserRes.status).toBe(200);
    expect(verifyUserRes.body.user.verificationStatus).toBe('VERIFIED');

    const verifyVehRes = await agent
      .patch(`/api/admin/vehicles/${vehicleId}/verify`)
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({ status: 'VERIFIED' });
    expect(verifyVehRes.status).toBe(200);
    expect(verifyVehRes.body.vehicle.verificationStatus).toBe('VERIFIED');
  });

  it('blocks trip posting for unverified driver (403) and unverified vehicle (403)', async () => {
    const tripPayload = {
      vehicleId,
      originLabel: 'Pune, MH',
      originLat: 18.5204,
      originLng: 73.8567,
      destinationLabel: 'Mumbai, MH',
      destinationLat: 19.076,
      destinationLng: 72.8777,
      departureStart: '2027-01-03T08:00:00Z',
      departureEnd: '2027-01-03T14:00:00Z',
    };

    const { agent, csrfToken, cookie } = await authedAgent(driverId, 'DRIVER');

    // 1. Unverified driver
    vi.spyOn(pool, 'query').mockResolvedValueOnce({
      rows: [{ verification_status: 'PENDING' }],
    } as never);

    const unverifiedDriverRes = await agent
      .post('/api/trips')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(tripPayload);

    expect(unverifiedDriverRes.status).toBe(403);
    expect(unverifiedDriverRes.body.error.code).toBe('ACCOUNT_NOT_VERIFIED');

    // 2. Verified driver, unverified vehicle
    vi.spyOn(pool, 'query')
      .mockResolvedValueOnce({
        rows: [{ verification_status: 'VERIFIED' }],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: vehicleId,
            driver_id: driverId,
            verification_status: 'PENDING',
            max_weight_kg: '2500.00',
            max_volume_cbm: null,
          },
        ],
      } as never);

    const unverifiedVehRes = await agent
      .post('/api/trips')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(tripPayload);

    expect(unverifiedVehRes.status).toBe(403);
    expect(unverifiedVehRes.body.error.code).toBe('VEHICLE_NOT_VERIFIED');
  });

  it('posts a return trip using FakeRoutingProvider when driver and vehicle are verified', async () => {
    const tripPayload = {
      vehicleId,
      originLabel: 'Pune, MH',
      originLat: 18.5204,
      originLng: 73.8567,
      destinationLabel: 'Mumbai, MH',
      destinationLat: 19.076,
      destinationLng: 72.8777,
      departureStart: '2027-01-03T08:00:00Z',
      departureEnd: '2027-01-03T14:00:00Z',
      availableCapacityKg: 2000,
    };

    vi.spyOn(pool, 'query')
      .mockResolvedValueOnce({
        rows: [{ verification_status: 'VERIFIED' }],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: vehicleId,
            driver_id: driverId,
            verification_status: 'VERIFIED',
            max_weight_kg: '2500.00',
            max_volume_cbm: '12.00',
          },
        ],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: '55555555-5555-5555-5555-555555555555',
            driver_id: driverId,
            vehicle_id: vehicleId,
            origin_label: 'Pune, MH',
            origin_lat: 18.5204,
            origin_lng: 73.8567,
            destination_label: 'Mumbai, MH',
            destination_lat: 19.076,
            destination_lng: 72.8777,
            route_geojson: {
              type: 'LineString',
              coordinates: [
                [73.8567, 18.5204],
                [72.8777, 19.076],
              ],
            },
            base_distance_km: '144.20',
            base_duration_min: 173,
            available_capacity_kg: '2000.00',
            available_volume_cbm: '12.00',
            departure_start: '2027-01-03T08:00:00Z',
            departure_end: '2027-01-03T14:00:00Z',
            status: 'OPEN',
            created_at: '2027-01-02T11:00:00Z',
          },
        ],
      } as never);

    const { agent, csrfToken, cookie } = await authedAgent(driverId, 'DRIVER');
    const res = await agent
      .post('/api/trips')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(tripPayload);

    expect(res.status).toBe(201);
    expect(res.body.trip.status).toBe('OPEN');
    expect(res.body.trip.baseDistanceKm).toBeGreaterThan(0);
    expect(res.body.trip.routeGeoJson.type).toBe('LineString');
  });
});
