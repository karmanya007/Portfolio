/** The torn-paper top of a section: a ridge, and the shadow it casts. */
export default function Edge({ seed }: { seed: number }) {
  const y = (x: number, o: number) =>
    34 + o + 13 * Math.sin(x / 190 + seed) + 8 * Math.sin(x / 83 + seed * 2.3) + 3 * Math.sin(x / 31 + seed * 4.1);
  const path = (o: number) => {
    let d = 'M0 81';
    for (let x = 0; x <= 1440; x += 16) d += `L${x} ${y(x, o).toFixed(1)}`;
    return d + 'L1440 81Z';
  };
  return (
    <svg className="edge" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
      <path d={path(-9)} opacity=".16" className="cast" />
      <path d={path(-4)} opacity=".2" className="cast" />
      <path d={path(0)} />
    </svg>
  );
}
