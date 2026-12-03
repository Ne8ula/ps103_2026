import './ui.css';

/** Centered, gutter-padded content column. */
export function Container({ as: Tag = 'div', wide = false, className = '', children, ...rest }) {
  return <Tag className={`bm-container ${wide ? 'bm-container--wide' : ''} ${className}`.trim()} {...rest}>{children}</Tag>;
}

/** Page section with vertical rhythm and an optional heading block. tone: 'plain' | 'surface' | 'ink' */
export function Section({ id, tone = 'plain', eyebrow, title, lead, align = 'start', className = '', children }) {
  return (
    <section id={id} className={`bm-section bm-section--${tone} ${className}`.trim()}>
      <Container>
        {(eyebrow || title || lead) && (
          <header className={`bm-section__head bm-section__head--${align}`}>
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            {title && <h2>{title}</h2>}
            {lead && <p className="bm-section__lead">{lead}</p>}
          </header>
        )}
        {children}
      </Container>
    </section>
  );
}

/** Small uppercase label above a heading. */
export function Eyebrow({ children, className = '' }) {
  return <span className={`bm-eyebrow ${className}`.trim()}>{children}</span>;
}

/** Surface card. `interactive` adds hover lift (use with as="a" or as="button"). */
export function Card({ as: Tag = 'div', interactive = false, padded = true, className = '', children, ...rest }) {
  return (
    <Tag className={`bm-card ${interactive ? 'bm-card--interactive' : ''} ${padded ? 'bm-card--padded' : ''} ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}

/** Small status label. tone: 'neutral' | 'blue' | 'lime' | 'ok' | 'warn' | 'crit' */
export function Badge({ tone = 'neutral', icon: Icon, children, className = '' }) {
  return (
    <span className={`bm-badge bm-badge--${tone} ${className}`.trim()}>
      {Icon && <Icon aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Big number + label. */
export function Stat({ value, label, tone = 'ink' }) {
  return (
    <div className={`bm-stat bm-stat--${tone}`}>
      <span className="bm-stat__value">{value}</span>
      <span className="bm-stat__label">{label}</span>
    </div>
  );
}
