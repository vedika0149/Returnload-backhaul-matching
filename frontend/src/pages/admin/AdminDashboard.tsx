import { useAuth } from '../../context/AuthContext';

export default function AdminDashboard() {
  const { user, logout } = useAuth();

  return (
    <main className="container">
      <header className="row-between">
        <h1>Admin Dashboard</h1>
        <button type="button" onClick={() => void logout()}>
          Log Out
        </button>
      </header>
      <p>
        Signed in as <strong>{user?.name}</strong> ({user?.phone})
      </p>
      <div className="status-box status-ok">Role: ADMIN</div>
    </main>
  );
}
