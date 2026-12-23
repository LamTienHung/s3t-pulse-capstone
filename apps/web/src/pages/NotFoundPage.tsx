import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <>
      <h1>Page not found</h1>
      <p>This address does not match any page of S3T Pulse.</p>
      <p>
        <Link to="/">Back to the home page</Link>
      </p>
    </>
  );
}