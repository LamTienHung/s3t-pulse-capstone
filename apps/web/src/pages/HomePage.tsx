import { Link } from 'react-router';

// Landing page: the two storylines of S3T Pulse
export function HomePage() {
  return (
    <>
      <h1>S3T Pulse — Verified Civic &amp; Media Hub</h1>
      <p className="page-intro">
        One place for verified community evidence and live football crisis tracking, built across Labs 1–6.
      </p>

      <ul className="track-grid">
        <li>
          <article className="track-card">
            <h2>Track A · #JusticeForHimassTanVuu</h2>
            <p>Community evidence posts and handcam reels with signed direct uploads, stories and live updates.</p>
            <p>
              <Link to="/feed">Open the evidence feed</Link>
            </p>
            <p>
              <Link to="/reels">Watch the reels</Link>
            </p>
            <p>
              <Link to="/dossiers">Read the evidence dossiers</Link>
            </p>
          </article>
        </li>
        <li>
          <article className="track-card">
            <h2>Track B · Man Dan FC Crisis Tracker</h2>
            <p>Losing streak, second-from-bottom table and matchday fan reactions.</p>
            <Link to="/streak">Open the Man Dan FC tracker</Link>
          </article>
        </li>
      </ul>
    </>
  );
}