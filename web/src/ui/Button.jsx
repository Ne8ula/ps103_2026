import './ui.css';

/**
 * Button or link styled as a button.
 * variant: 'primary' | 'secondary' | 'ghost'   size: 'sm' | 'md' | 'lg'
 * Pass `href` to render an <a>. `icon` / `iconEnd` take a lucide-react component.
 */
export function Button({ variant = 'primary', size = 'md', href, icon: Icon, iconEnd: IconEnd, className = '', children, ...rest }) {
  const cls = `bm-btn bm-btn--${variant} bm-btn--${size} ${className}`.trim();
  const body = (
    <>
      {Icon && <Icon aria-hidden="true" className="bm-btn__icon" />}
      {children != null && <span>{children}</span>}
      {IconEnd && <IconEnd aria-hidden="true" className="bm-btn__icon" />}
    </>
  );
  if (href) return <a className={cls} href={href} {...rest}>{body}</a>;
  return <button type="button" className={cls} {...rest}>{body}</button>;
}
