import { ArrowRight, Factory, HardHat } from 'lucide-react';

const ROLES = [
  { href: '#studio', icon: Factory, name: 'Studio', who: 'Training leads & owners', does: 'Turn manuals, SOPs and recordings into a reviewed course.' },
  { href: '#bench', icon: HardHat, name: 'Bench', who: 'Trainees on the floor', does: 'Follow a course step by step, flag issues, share work photos.' },
];

/** Entry: pick the demo flow that matches who you are. */
export function HomeView() {
  return (
    <div className="dm-home">
      <h1 className="dm-home__title">Which side of BenchMate?</h1>
      <div className="dm-home__grid">
        {ROLES.map(({ href, icon: Icon, name, who, does }) => (
          <a key={name} href={href} className="dm-role">
            <Icon aria-hidden="true" className="dm-role__icon" />
            <span className="dm-role__who">{who}</span>
            <span className="dm-role__name">{name}</span>
            <span className="dm-role__does">{does}</span>
            <span className="dm-role__go">Open {name} <ArrowRight aria-hidden="true" /></span>
          </a>
        ))}
      </div>
      {import.meta.env.VITE_PUBLIC_DEMO==='true' && import.meta.env.VITE_INVITED_STUDIO_URL &&
        <a href={import.meta.env.VITE_INVITED_STUDIO_URL}>Open invited workspace</a>}
    </div>
  );
}
