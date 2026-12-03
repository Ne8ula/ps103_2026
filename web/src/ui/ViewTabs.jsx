import './media.css';

/**
 * Primary view switcher (hash or page links). Stays visible on every screen size.
 * items: [{ id, href, label, icon? }]   current: id of the active item
 */
export function ViewTabs({ items, current, label = 'Views' }) {
  return (
    <nav className="bm-viewtabs" aria-label={label}>
      <div className="bm-viewtabs__inner">
        {items.map(({ id, href, label: text, icon: Icon }) => (
          <a key={id} href={href} className="bm-viewtabs__tab" aria-current={id === current ? 'page' : undefined}>
            {Icon && <Icon aria-hidden="true" />}
            <span>{text}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
