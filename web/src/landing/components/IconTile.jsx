/** Square icon tile used by every landing card so icons share one treatment. tone: 'plain' | 'lime' | 'ink' */
export function IconTile({ icon: Icon, tone = 'plain', size = 'md' }) {
  return (
    <span className={`lp-icon lp-icon--${tone} lp-icon--${size}`} aria-hidden="true">
      <Icon strokeWidth={1.75} />
    </span>
  );
}
