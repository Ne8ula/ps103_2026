import { Card } from '../../ui';
import { IconTile } from './IconTile.jsx';

/** Card with an icon, a short label and one line of text. `index` shows a mono counter (e.g. "01"). */
export function FeatureCard({ icon, label, text, index, as = 'li' }) {
  return (
    <Card as={as} className="lp-feature">
      <div className="lp-feature__top">
        <IconTile icon={icon} />
        {index != null && <span className="lp-feature__index mono">{String(index).padStart(2, '0')}</span>}
      </div>
      <h3 className="lp-feature__label">{label}</h3>
      <p className="lp-feature__text">{text}</p>
    </Card>
  );
}
