import { useCallback, useEffect, useState } from 'react';
import {
  fetchUsersForAdmin,
  fetchVehiclesForAdmin,
  verifyUser,
  verifyVehicle,
} from '../../api/adminApi';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { AdminVehicleView, User, VerificationStatus } from '../../types/api';

type FilterValue = VerificationStatus | 'ALL';

export default function AdminDashboard() {
  const { user, logout } = useAuth();

  const [filter, setFilter] = useState<FilterValue>('PENDING');
  const [users, setUsers] = useState<User[]>([]);
  const [vehicles, setVehicles] = useState<AdminVehicleView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadQueues = useCallback(async () => {
    setLoading(true);
    setError(null);
    const statusParam = filter === 'ALL' ? undefined : filter;
    try {
      const [uList, vList] = await Promise.all([
        fetchUsersForAdmin(statusParam),
        fetchVehiclesForAdmin(statusParam),
      ]);
      setUsers(uList);
      setVehicles(vList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load verification queues.'
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadQueues();
  }, [loadQueues]);

  async function handleUserDecision(
    userId: string,
    status: 'VERIFIED' | 'REJECTED'
  ) {
    setActionError(null);
    try {
      await verifyUser(
        userId,
        status,
        status === 'REJECTED' ? 'Rejected by admin' : undefined
      );
      await loadQueues();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update user.'
      );
    }
  }

  async function handleVehicleDecision(
    vehicleId: string,
    status: 'VERIFIED' | 'REJECTED'
  ) {
    setActionError(null);
    try {
      await verifyVehicle(
        vehicleId,
        status,
        status === 'REJECTED' ? 'Rejected by admin' : undefined
      );
      await loadQueues();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update vehicle.'
      );
    }
  }

  return (
    <main className="container container-wide">
      <header className="row-between">
        <div>
          <h1>Admin Dashboard</h1>
          <p className="muted-inline">
            Signed in as <strong>{user?.name}</strong> ({user?.phone}){' '}
            <StatusBadge status="ADMIN" />
          </p>
        </div>
        <button type="button" onClick={() => void logout()}>
          Log Out
        </button>
      </header>

      <div className="row-gap" style={{ marginTop: '16px' }}>
        {(['PENDING', 'VERIFIED', 'REJECTED', 'ALL'] as FilterValue[]).map(
          (tab) => (
            <button
              key={tab}
              type="button"
              className={filter === tab ? '' : 'btn-secondary'}
              onClick={() => setFilter(tab)}
            >
              {tab}
            </button>
          )
        )}
      </div>

      {actionError && (
        <div className="status-box status-err">{actionError}</div>
      )}
      {loading && <div className="status-box">Loading verification queues...</div>}
      {error && <div className="status-box status-err">{error}</div>}

      {!loading && !error && (
        <>
          <section className="card">
            <h2>Users ({users.length})</h2>
            {users.length === 0 ? (
              <div className="status-box">
                No {filter.toLowerCase()} users found.
              </div>
            ) : (
              <ul className="list">
                {users.map((u) => (
                  <li key={u.id} className="list-item">
                    <div>
                      <strong>{u.name}</strong> ({u.phone}) &bull; {u.role}
                      <div style={{ marginTop: '4px' }}>
                        <StatusBadge status={u.verificationStatus} />
                      </div>
                    </div>
                    <div className="row-gap">
                      {u.verificationStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => void handleUserDecision(u.id, 'VERIFIED')}
                        >
                          Verify
                        </button>
                      )}
                      {u.verificationStatus !== 'REJECTED' && (
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={() => void handleUserDecision(u.id, 'REJECTED')}
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2>Vehicles ({vehicles.length})</h2>
            {vehicles.length === 0 ? (
              <div className="status-box">
                No {filter.toLowerCase()} vehicles found.
              </div>
            ) : (
              <ul className="list">
                {vehicles.map((v) => (
                  <li key={v.id} className="list-item">
                    <div>
                      <strong>{v.registrationNumber}</strong> ({v.vehicleType},{' '}
                      {v.maxWeightKg} kg)
                      <div className="muted-small">
                        Driver: {v.driverName} ({v.driverPhone})
                      </div>
                      <div style={{ marginTop: '4px' }}>
                        <StatusBadge status={v.verificationStatus} />
                      </div>
                    </div>
                    <div className="row-gap">
                      {v.verificationStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleVehicleDecision(v.id, 'VERIFIED')
                          }
                        >
                          Verify
                        </button>
                      )}
                      {v.verificationStatus !== 'REJECTED' && (
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={() =>
                            void handleVehicleDecision(v.id, 'REJECTED')
                          }
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
