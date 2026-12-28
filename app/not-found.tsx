import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="short">
      <h1>Nothing here</h1>
      <p>This page does not exist, or no longer does.</p>
      <p><Link href="/">Go to the front page</Link></p>
    </main>
  );
}
