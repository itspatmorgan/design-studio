// Echo's link preview: the homepage's own headline and product shot, composed for the picture a shared link shows.
import { cn } from '#studio/runtime';
import { EchoMark, ProductShot } from './product-shot';
import site from './site.module.css';
import styles from './preview.module.css';

export function LinkPreview({ tone }: { tone: 'light' | 'cobalt' }) {
  return (
    <div className={cn(site.page, styles.card, tone === 'cobalt' ? styles.cobalt : styles.light)}>
      <div className={styles.copy}>
        <span className={styles.brand}><EchoMark className={styles.mark} />Echo</span>
        <h1 className={styles.title}>Hear every customer.<br />{tone === 'light' && <span className={site.accent}>Build what matters.</span>}</h1>
      </div>
      <div className={styles.shot}><ProductShot /></div>
    </div>
  );
}
