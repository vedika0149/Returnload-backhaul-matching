import { Link, Navigate } from 'react-router-dom';
import { getHomeRouteForRole, useAuth } from '../../context/AuthContext';

export default function HomePage() {
  const { user, loading } = useAuth();

  if (loading) {
    return <main className="container">Loading session...</main>;
  }

  if (user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  return (
    <main className="container">
      <h1>ReturnLoad</h1>
      <p>
        Small trucks often return empty after a delivery. ReturnLoad matches a
        driver&apos;s planned return trip with compatible goods along the route,
        helping drivers earn on the way back and businesses ship affordably.
      </p>

      <div className="row-gap" style={{ marginTop: '20px' }}>
        <Link to="/login">
          <button type="button">Log In</button>
        </Link>
        <Link to="/signup">
          <button type="button" className="btn-secondary">
            Sign Up
          </button>
        </Link>
      </div>
    </main>
  );
}
