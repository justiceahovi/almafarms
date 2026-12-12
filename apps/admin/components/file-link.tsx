import styles from './file-link.module.css';

interface FileLinkProps {
  file: { link: string; contentType: string };
  label: string;
}

/** A private photo or PDF. The link in it works for a few minutes, for one staff member. */
export function FileLink({ file: { link, contentType }, label }: FileLinkProps) {
  return (
    <a href={`/documents/${link}`} target="_blank" rel="noreferrer" className={styles.link}>
      {contentType.startsWith('image/') ? (
        // Private and shown once, so it must not go through the image optimiser's cache.
        <img src={`/documents/${link}`} alt={label} className={styles.file} />
      ) : (
        <span className={styles.file}>Download PDF</span>
      )}
      {label}
    </a>
  );
}
