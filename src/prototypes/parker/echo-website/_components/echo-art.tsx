// Echo's launch picture: its mark, a dot with widening arcs, grown to fill the frame, with the customers it hears from on
// the arcs. It has no words, so it works beside any headline. The arcs open to the right in a wide frame and upward in a
// tall one, so each format gets its own layout of the same drawing.
import CompanyLogo from './CompanyLogo';
import site from './site.module.css';

const ARCS = [230, 385, 540, 695, 850];
const SPREAD = 52;
// Who is on which arc, and where along it: 0 is the middle, −1 and 1 are its ends.
const CUSTOMERS: { company: string; arc: number; at: number }[] = [
  { company: 'Arcadia Bank', arc: 0, at: 0.35 },
  { company: 'Kestrel Health', arc: 1, at: -0.5 },
  { company: 'Northwind Labs', arc: 2, at: 0.05 },
  { company: 'Brightline', arc: 1, at: 0.6 },
  { company: 'Tandem', arc: 3, at: -0.36 },
  { company: 'Fieldnote', arc: 3, at: 0.34 },
  { company: 'Orbit Freight', arc: 4, at: -0.08 },
];

export function EchoArt({ width, height }: { width: number; height: number }) {
  const tall = height > width;
  const x = tall ? width / 2 : 190;
  const y = tall ? height - 230 : height / 2;
  const turn = tall ? -90 : 0;
  const on = (radius: number, degrees: number) => {
    const angle = ((degrees + turn) * Math.PI) / 180;
    return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
  };
  return (
    <div className={site.page} style={{ position: 'relative', width, height, overflow: 'hidden', background: 'radial-gradient(90% 90% at 15% 0%, rgb(255 255 255 / 0.18), transparent 70%), var(--band)' }}>
      <svg width={width} height={height} fill="none" stroke="#fff" strokeWidth="40" strokeLinecap="round" aria-hidden="true">
        <circle cx={x} cy={y} r="96" fill="#fff" stroke="none" />
        {ARCS.map((radius, i) => {
          const from = on(radius, -SPREAD);
          const to = on(radius, SPREAD);
          return <path key={radius} d={`M${from.x} ${from.y}A${radius} ${radius} 0 0 1 ${to.x} ${to.y}`} opacity={0.62 - i * 0.12} />;
        })}
      </svg>
      {CUSTOMERS.map(({ company, arc, at }) => {
        const place = on(ARCS[arc]!, at * SPREAD);
        return (
          <span key={company} style={{ position: 'absolute', left: place.x - 52, top: place.y - 52, borderRadius: 30, background: '#fff', padding: 8, boxShadow: '0 16px 40px rgb(10 20 80 / 0.28)' }}>
            <CompanyLogo company={company} className={site.launchLogo} />
          </span>
        );
      })}
    </div>
  );
}
