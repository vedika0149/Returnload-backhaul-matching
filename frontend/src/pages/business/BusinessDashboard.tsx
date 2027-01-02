import { useAuth } from '../../context/AuthContext';

export default function BusinessDashboard() {
  const { user, logout } = useAuth();

  return (
    <main className="container">
      <header className="row-between">
        <h1>Business Dashboard</h1>
        <button type="button" onClick={() => void logout()}>
          Log Out
        </button>
      </header>
      <p>
        Signed in as <strong>{user?.name}</strong> ({user?.phone})
      </p>
      <div className="status-box">
        Verification status: <strong>{user?.verificationStatus}</strong>
      </div>
    </main>
  );
}
