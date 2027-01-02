import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getHomeRouteForRole, useAuth } from '../../context/AuthContext';

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'DRIVER' | 'BUSINESS'>('DRIVER');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await signup({ name, phone, password, role });
      navigate(getHomeRouteForRole(user.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-up failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="container">
      <h1>ReturnLoad — Sign Up</h1>
      <form className="form" onSubmit={handleSubmit}>
        <label>
          Full Name / Business Name
          <input
            type="text"
            placeholder="Ramesh Kumar"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>

        <label>
          Phone Number
          <input
            type="tel"
            placeholder="+919876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </label>

        <label>
          Password (min 8 characters)
          <input
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <label>
          Account Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'DRIVER' | 'BUSINESS')}
          >
            <option value="DRIVER">Driver</option>
            <option value="BUSINESS">Business</option>
          </select>
        </label>

        {error && <div className="status-box status-err">{error}</div>}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="muted">
        Already registered? <Link to="/login">Log in</Link>
      </p>
    </main>
  );
}
