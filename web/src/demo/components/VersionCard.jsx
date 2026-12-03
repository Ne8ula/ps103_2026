import { Card, Badge } from '../../ui';

/** One of the three versions being compared. */
export function VersionCard({ label, title, stats, highlight = false, action }) {
  return (
    <Card className={`dm-version ${highlight ? 'is-highlight' : ''}`}>
      <div className="dm-version__top">
        <Badge tone={highlight ? 'lime' : 'neutral'}>{label}</Badge>
      </div>
      <h3>{title}</h3>
      <dl className="dm-facts">
        {stats.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      {action}
    </Card>
  );
}
